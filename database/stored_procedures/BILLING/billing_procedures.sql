USE dataBaseProject;

DROP PROCEDURE IF EXISTS set_price;
DROP PROCEDURE IF EXISTS record_usage_for_hour;
DROP PROCEDURE IF EXISTS generate_invoice;
DROP PROCEDURE IF EXISTS generate_monthly_invoices;
DROP PROCEDURE IF EXISTS apply_coupon;
DROP PROCEDURE IF EXISTS create_coupon;
DROP PROCEDURE IF EXISTS add_payment_method;
DROP PROCEDURE IF EXISTS set_default_payment_method;
DROP PROCEDURE IF EXISTS pay_invoice;
DROP PROCEDURE IF EXISTS mark_overdue_invoices;
DROP PROCEDURE IF EXISTS generate_demo_usage;
DROP PROCEDURE IF EXISTS seed_billing;

DELIMITER //

CREATE PROCEDURE set_price(
    IN p_admin_id INT,
    IN p_item_type VARCHAR(10),
    IN p_flavor_id INT,
    IN p_volume_type VARCHAR(10),
    IN p_region_id INT,
    IN p_purchase_type VARCHAR(10),
    IN p_price DECIMAL(10,4)
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION 
    BEGIN 
        ROLLBACK; 
        RESIGNAL; 
    END;

    START TRANSACTION;

    IF NOT EXISTS (
        SELECT 1 FROM iam_user_roles ur
        JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
        WHERE ur.fk_userid = p_admin_id AND r.role_name = 'admin'
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PERMISSION_DENIED';
    END IF;

    IF p_price IS NULL OR p_price <= 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INVALID_PRICE';
    END IF;

    UPDATE pricing
    SET valid_to_date = UTC_DATE() - INTERVAL 1 DAY
    WHERE item_type = p_item_type
      AND flavor_id <=> p_flavor_id
      AND volume_type <=> p_volume_type
      AND region_id = p_region_id
      AND purchase_type <=> p_purchase_type
      AND valid_to_date IS NULL;

    INSERT INTO pricing (
        item_type, flavor_id, volume_type, region_id,
        purchase_type, price_per_hour, valid_from_date
    )
    VALUES (
        p_item_type, p_flavor_id, p_volume_type, p_region_id,
        p_purchase_type, p_price, UTC_DATE()
    );

    COMMIT;
END //

CREATE PROCEDURE record_usage_for_hour(IN p_hour DATETIME)
BEGIN
    DECLARE v_hour DATETIME;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION 
    BEGIN 
        ROLLBACK; 
        RESIGNAL; 
    END;

    SET v_hour = DATE_FORMAT(p_hour, '%Y-%m-%d %H:00:00');
    START TRANSACTION;

    IF EXISTS (
        SELECT 1 FROM vms v
        JOIN servers s ON s.id = v.server_id
        JOIN racks rk ON rk.id = s.fk_rack_id
        JOIN availability_zones z ON z.id = rk.availability_zone_id
        LEFT JOIN pricing p ON p.item_type = 'vm'
             AND p.flavor_id = v.flavor_id
             AND p.region_id = z.region_id
             AND p.purchase_type = 'on_demand'
             AND p.valid_to_date IS NULL
        WHERE v.status = 'running' AND p.id IS NULL
    ) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PRICE_NOT_FOUND';
    END IF;

    INSERT INTO usage_log (
        project_id, vm_id, item_type, hour_start_at,
        quantity, unit_price, amount
    )
    SELECT v.project_id, v.id, 'vm', v_hour, 1, p.price_per_hour, p.price_per_hour
    FROM vms v
    JOIN servers s ON s.id = v.server_id
    JOIN racks rk ON rk.id = s.fk_rack_id
    JOIN availability_zones z ON z.id = rk.availability_zone_id
    JOIN pricing p ON p.item_type = 'vm'
         AND p.flavor_id = v.flavor_id
         AND p.region_id = z.region_id
         AND p.purchase_type = 'on_demand'
         AND p.valid_to_date IS NULL
    WHERE v.status = 'running'
      AND NOT EXISTS (
          SELECT 1 FROM usage_log u
          WHERE u.vm_id = v.id AND u.hour_start_at = v_hour
      );

    COMMIT;
END //



CREATE PROCEDURE generate_invoice(
    IN p_project_id INT,
    IN p_period_start DATE,
    OUT p_invoice_id INT
)
BEGIN
    DECLARE v_start DATE;
    DECLARE v_next DATE;
    DECLARE v_redemption_id INT;
    DECLARE v_coupon_percent INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

    SET v_start = DATE_FORMAT(p_period_start, '%Y-%m-01');
    SET v_next = v_start + INTERVAL 1 MONTH;
    START TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM projects WHERE id = p_project_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
    END IF;

    IF EXISTS (SELECT 1 FROM invoices
               WHERE project_id = p_project_id AND period_start_date = v_start) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INVOICE_EXISTS';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM usage_log
                   WHERE project_id = p_project_id AND invoice_id IS NULL
                     AND hour_start_at >= v_start AND hour_start_at < v_next) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NO_USAGE';
    END IF;

    -- pending coupon of this project, if any
    SET v_redemption_id = (SELECT MIN(id) FROM coupon_redemptions
                           WHERE project_id = p_project_id AND invoice_id IS NULL);
    IF v_redemption_id IS NOT NULL THEN
        SET v_coupon_percent = (SELECT c.discount_percent
                                FROM coupon_redemptions cr
                                JOIN coupons c ON c.id = cr.coupon_id
                                WHERE cr.id = v_redemption_id);
    END IF;

    -- build the items first, because the invoice needs their totals
    -- (grouped by price too, so a mid-month price change stays correct)
    DROP TEMPORARY TABLE IF EXISTS tmp_items;
    CREATE TEMPORARY TABLE tmp_items AS
    SELECT u.vm_id,
           LEFT(CONCAT(v.name, ' (', f.name, ', on_demand, ', r.name, ')'), 100) AS description,
           SUM(u.quantity) AS quantity,
           u.unit_price,
           ROUND(SUM(u.quantity) * u.unit_price, 2) AS gross_amount,
           CAST(0 AS DECIMAL(12,2)) AS discount_amount,
           (SELECT t.percent FROM tax_rates t
            WHERE t.region_id = r.id AND t.valid_from_date <= UTC_DATE()
            ORDER BY t.valid_from_date DESC LIMIT 1) AS tax_percent,
           CAST(0 AS DECIMAL(12,2)) AS tax_amount,
           CAST(0 AS DECIMAL(12,2)) AS line_amount
    FROM usage_log u
    JOIN vms v ON v.id = u.vm_id
    JOIN flavors f ON f.id = v.flavor_id
    JOIN servers s ON s.id = v.server_id
    JOIN racks rk ON rk.id = s.fk_rack_id
    JOIN availability_zones z ON z.id = rk.availability_zone_id
    JOIN regions r ON r.id = z.region_id
    WHERE u.project_id = p_project_id AND u.invoice_id IS NULL
      AND u.hour_start_at >= v_start AND u.hour_start_at < v_next
    GROUP BY u.vm_id, u.unit_price, v.name, f.name, r.id, r.name;

    -- a region without a tax rate must not be billed with 0 tax
    IF EXISTS (SELECT 1 FROM tmp_items WHERE tax_percent IS NULL) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PRICE_NOT_FOUND';
    END IF;

    -- MySQL applies these left to right, so each line can use the one before
    UPDATE tmp_items
    SET discount_amount = ROUND(gross_amount * v_coupon_percent / 100, 2),
        tax_amount = ROUND((gross_amount - discount_amount) * tax_percent / 100, 2),
        line_amount = gross_amount - discount_amount + tax_amount;

    INSERT INTO invoices (project_id, period_start_date, period_end_date,
                          subtotal_amount, discount_amount, tax_amount, total_amount,
                          status, issued_at, due_date)
    SELECT p_project_id, v_start, v_next - INTERVAL 1 DAY,
           SUM(gross_amount), SUM(discount_amount), SUM(tax_amount), SUM(line_amount),
           'unpaid', UTC_TIMESTAMP(), UTC_DATE() + INTERVAL 15 DAY
    FROM tmp_items;

    SET p_invoice_id = LAST_INSERT_ID();

    INSERT INTO invoice_items (invoice_id, vm_id, description, quantity, unit_price,
                               gross_amount, discount_amount, tax_percent,
                               tax_amount, line_amount)
    SELECT p_invoice_id, vm_id, description, quantity, unit_price,
           gross_amount, discount_amount, tax_percent, tax_amount, line_amount
    FROM tmp_items;

    UPDATE usage_log SET invoice_id = p_invoice_id
    WHERE project_id = p_project_id AND invoice_id IS NULL
      AND hour_start_at >= v_start AND hour_start_at < v_next;

    UPDATE coupon_redemptions SET invoice_id = p_invoice_id
    WHERE id = v_redemption_id;

    DROP TEMPORARY TABLE tmp_items;
    COMMIT;
END //

CREATE PROCEDURE generate_monthly_invoices(IN p_period_start DATE)
BEGIN
    DECLARE v_start DATE;
    DECLARE v_project_id INT DEFAULT 0;
    DECLARE v_invoice_id INT;

    SET v_start = DATE_FORMAT(p_period_start, '%Y-%m-01');

    project_loop: LOOP
        -- next project id after the last one handled
        SET v_project_id = (
            SELECT MIN(u.project_id) FROM usage_log u
            WHERE u.project_id > v_project_id AND u.invoice_id IS NULL
              AND u.hour_start_at >= v_start
              AND u.hour_start_at < v_start + INTERVAL 1 MONTH
              AND NOT EXISTS (SELECT 1 FROM invoices i
                              WHERE i.project_id = u.project_id
                                AND i.period_start_date = v_start));
        IF v_project_id IS NULL THEN
            LEAVE project_loop;
        END IF;
        CALL generate_invoice(v_project_id, v_start, v_invoice_id);
    END LOOP;
END //

DELIMITER ;