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
        WHERE ur.fk_userid = p_admin_id AND LOWER(r.role_name) IN ('admin', 'administrator')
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
END  //

CREATE PROCEDURE record_usage_for_hour(IN p_hour DATETIME, IN p_vm_id INT)
BEGIN
    DECLARE v_hour DATETIME;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    SET v_hour = DATE_FORMAT(p_hour, '%Y-%m-%d %H:00:00');

    IF EXISTS (
        SELECT 1 FROM vms v
        JOIN servers s ON s.id = v.server_id
        JOIN racks rk ON rk.id = s.rack_id
        JOIN availability_zones z ON z.id = rk.availability_zone_id
        LEFT JOIN pricing p ON p.item_type = 'vm'
             AND p.flavor_id = v.flavor_id
             AND p.region_id = z.region_id
             AND p.purchase_type = 'on_demand'
             AND p.valid_to_date IS NULL AND p.valid_from_date <= DATE(v_hour)
        WHERE v.status = 'running' AND (p_vm_id IS NULL OR v.id = p_vm_id) AND p.id IS NULL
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
    JOIN racks rk ON rk.id = s.rack_id
    JOIN availability_zones z ON z.id = rk.availability_zone_id
    JOIN pricing p ON p.item_type = 'vm'
         AND p.flavor_id = v.flavor_id
         AND p.region_id = z.region_id
         AND p.purchase_type = 'on_demand'
         AND p.valid_to_date IS NULL AND p.valid_from_date <= DATE(v_hour)
    WHERE v.status = 'running' AND (p_vm_id IS NULL OR v.id = p_vm_id)
      AND NOT EXISTS (
          SELECT 1 FROM usage_log u
          WHERE u.vm_id = v.id AND u.hour_start_at = v_hour
      );

END //



CREATE PROCEDURE generate_invoice(
    IN p_project_id INT,
    IN p_period_start DATE,
    IN p_vm_id INT,
    OUT p_invoice_id INT
)
BEGIN
    DECLARE v_start DATE;
    DECLARE v_next DATE;
    DECLARE v_redemption_id INT;
    DECLARE v_project_id INT;
    DECLARE v_coupon_percent INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

    SET v_start = DATE_FORMAT(p_period_start, '%Y-%m-01');
    SET v_next = v_start + INTERVAL 1 MONTH;

    SELECT id INTO v_project_id FROM projects WHERE id = p_project_id FOR UPDATE;
    IF v_project_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
    END IF;

    IF p_vm_id IS NULL AND EXISTS (SELECT 1 FROM invoices
               WHERE project_id = p_project_id AND period_start_date = v_start) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INVOICE_EXISTS';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM usage_log
                   WHERE project_id = p_project_id AND invoice_id IS NULL
                     AND hour_start_at >= v_start AND hour_start_at < v_next
                     AND (p_vm_id IS NULL OR vm_id = p_vm_id)) THEN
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
    JOIN racks rk ON rk.id = s.rack_id
    JOIN availability_zones z ON z.id = rk.availability_zone_id
    JOIN regions r ON r.id = z.region_id
    WHERE u.project_id = p_project_id AND u.invoice_id IS NULL
      AND u.hour_start_at >= v_start AND u.hour_start_at < v_next
      AND (p_vm_id IS NULL OR u.vm_id = p_vm_id)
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
    SELECT p_project_id, IF(p_vm_id IS NULL, v_start, NULL),
           IF(p_vm_id IS NULL, v_next - INTERVAL 1 DAY, UTC_DATE()),
           SUM(gross_amount), SUM(discount_amount), SUM(tax_amount), SUM(line_amount),
           IF(SUM(line_amount) = 0, 'paid', 'unpaid'),
           UTC_TIMESTAMP(), UTC_DATE() + INTERVAL 15 DAY
    FROM tmp_items;

    SET p_invoice_id = LAST_INSERT_ID();
    UPDATE invoices SET paid_at = UTC_TIMESTAMP()
    WHERE id = p_invoice_id AND status = 'paid';

    INSERT INTO invoice_items (invoice_id, vm_id, description, quantity, unit_price,
                               gross_amount, discount_amount, tax_percent,
                               tax_amount, line_amount)
    SELECT p_invoice_id, vm_id, description, quantity, unit_price,
           gross_amount, discount_amount, tax_percent, tax_amount, line_amount
    FROM tmp_items;

    UPDATE usage_log SET invoice_id = p_invoice_id
    WHERE project_id = p_project_id AND invoice_id IS NULL
      AND hour_start_at >= v_start AND hour_start_at < v_next
                     AND (p_vm_id IS NULL OR vm_id = p_vm_id);

    UPDATE coupon_redemptions SET invoice_id = p_invoice_id
    WHERE id = v_redemption_id;

    DROP TEMPORARY TABLE tmp_items;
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
        CALL generate_invoice(v_project_id, v_start, NULL, v_invoice_id);
    END LOOP;
END //



CREATE PROCEDURE apply_coupon(
    IN p_user_id INT,
    IN p_project_id INT,
    IN p_code VARCHAR(30)
)
BEGIN
    DECLARE v_coupon_id INT;
    DECLARE v_project_id INT;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;

    SELECT id INTO v_project_id FROM projects
    WHERE id = p_project_id AND user_id = p_user_id FOR UPDATE;
    IF v_project_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PERMISSION_DENIED';
    END IF;

    -- FOR UPDATE stops two users taking the last use at the same time
    SELECT id INTO v_coupon_id FROM coupons WHERE code = UPPER(TRIM(p_code)) FOR UPDATE;

    IF v_coupon_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'COUPON_NOT_FOUND';
    END IF;
    IF EXISTS (SELECT 1 FROM coupons WHERE id = v_coupon_id AND is_active = FALSE) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'COUPON_INACTIVE';
    END IF;
    IF EXISTS (SELECT 1 FROM coupons WHERE id = v_coupon_id AND expires_date < UTC_DATE()) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'COUPON_EXPIRED';
    END IF;
    IF EXISTS (SELECT 1 FROM coupon_redemptions
               WHERE coupon_id = v_coupon_id AND user_id = p_user_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'COUPON_ALREADY_USED';
    END IF;
    IF (SELECT COUNT(*) FROM coupon_redemptions WHERE coupon_id = v_coupon_id)
       >= (SELECT max_uses FROM coupons WHERE id = v_coupon_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'COUPON_LIMIT_REACHED';
    END IF;

    IF EXISTS (SELECT 1 FROM coupon_redemptions
               WHERE project_id = p_project_id AND invoice_id IS NULL) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PROJECT_COUPON_PENDING';
    END IF;

    INSERT INTO coupon_redemptions (coupon_id, user_id, project_id)
    VALUES (v_coupon_id, p_user_id, p_project_id);

END //

-- till here

CREATE PROCEDURE create_coupon(
    IN p_admin_id INT,
    IN p_code VARCHAR(30),
    IN p_percent INT,
    IN p_expires_date DATE,
    IN p_max_uses INT
)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM iam_user_roles ur
                   JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
                   WHERE ur.fk_userid = p_admin_id
                     AND LOWER(r.role_name) IN ('admin', 'administrator')) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PERMISSION_DENIED';
    END IF;

    IF p_code IS NULL OR TRIM(p_code) = ''
       OR p_percent IS NULL OR p_percent NOT BETWEEN 1 AND 100
       OR p_expires_date IS NULL OR p_expires_date < UTC_DATE()
       OR p_max_uses IS NULL OR p_max_uses <= 0
       OR EXISTS (SELECT 1 FROM coupons WHERE code = UPPER(p_code)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INVALID_COUPON';
    END IF;

    INSERT INTO coupons (code, discount_percent, expires_date, max_uses)
    VALUES (UPPER(p_code), p_percent, p_expires_date, p_max_uses);

    COMMIT;
END //

-- 7. Save a payment method. The first one becomes the default
CREATE PROCEDURE add_payment_method(
    IN p_user_id INT,
    IN p_method_type VARCHAR(20),
    IN p_last_four VARCHAR(20),
    IN p_make_default BOOLEAN
)
BEGIN
    DECLARE v_default BOOLEAN;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;

    IF p_method_type IS NULL
       OR p_method_type NOT IN ('card', 'bank_transfer', 'wallet')
       OR p_last_four IS NULL
       OR p_last_four NOT REGEXP '^[0-9]{4}$' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INVALID_PAYMENT_METHOD';
    END IF;

    SET v_default = IFNULL(p_make_default, FALSE)
        OR NOT EXISTS (SELECT 1 FROM payment_methods WHERE user_id = p_user_id);

    IF v_default THEN
        UPDATE payment_methods SET is_default = FALSE WHERE user_id = p_user_id;
    END IF;

    INSERT INTO payment_methods (user_id, method_type, last_four, is_default)
    VALUES (p_user_id, p_method_type, p_last_four, v_default);

    COMMIT;
END //

-- 8. Make one method the only default
CREATE PROCEDURE set_default_payment_method(IN p_user_id INT, IN p_method_id INT)
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;

    IF NOT EXISTS (SELECT 1 FROM payment_methods WHERE id = p_method_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM payment_methods
                   WHERE id = p_method_id AND user_id = p_user_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PERMISSION_DENIED';
    END IF;

    -- true for the chosen row, false for all the others
    UPDATE payment_methods SET is_default = (id = p_method_id)
    WHERE user_id = p_user_id;

    COMMIT;
END //

-- 9. Simulated payment: a method ending 0000 always fails
CREATE PROCEDURE pay_invoice(IN p_user_id INT, IN p_invoice_id INT, IN p_method_id INT)
BEGIN
    DECLARE v_project_id INT;
    DECLARE v_status VARCHAR(10);
    DECLARE v_total DECIMAL(12,2);
    DECLARE v_last_four CHAR(4);
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;

    -- lock the invoice so it cannot be paid twice at once
    SET v_project_id = (SELECT project_id FROM invoices WHERE id = p_invoice_id FOR UPDATE);
    IF v_project_id IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'INVOICE_NOT_FOUND';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM projects
                   WHERE id = v_project_id AND user_id = p_user_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PERMISSION_DENIED';
    END IF;

    SET v_status = (SELECT status FROM invoices WHERE id = p_invoice_id);
    SET v_total = (SELECT total_amount FROM invoices WHERE id = p_invoice_id);
    IF v_status = 'paid' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'ALREADY_PAID';
    END IF;

    SET v_last_four = (SELECT last_four FROM payment_methods
                       WHERE id = p_method_id AND user_id = p_user_id);
    IF v_last_four IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PAYMENT_METHOD_INVALID';
    END IF;

    IF v_last_four = '0000' AND v_total > 0 THEN
        INSERT INTO payments (invoice_id, payment_method_id, amount, status, failure_reason)
        VALUES (p_invoice_id, p_method_id, v_total, 'failed', 'Simulated payment failure');
    ELSE
        -- a 100% coupon gives a 0 total, which payments does not allow
        IF v_total > 0 THEN
            INSERT INTO payments (invoice_id, payment_method_id, amount, status)
            VALUES (p_invoice_id, p_method_id, v_total, 'success');
        END IF;

        UPDATE invoices SET status = 'paid', paid_at = UTC_TIMESTAMP()
        WHERE id = p_invoice_id;

        IF EXISTS (SELECT 1 FROM vms
                   WHERE project_id = v_project_id AND status = 'suspended')
           AND NOT EXISTS (SELECT 1 FROM invoices
                           WHERE project_id = v_project_id AND status = 'overdue') THEN
            CALL resume_project_vms(v_project_id);
        END IF;
    END IF;

    COMMIT;
END //

-- 10. Overdue policy: suspend at once, terminate after 15 days
CREATE PROCEDURE mark_overdue_invoices()
BEGIN
    DECLARE v_project_id INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;

    project_loop: LOOP
        SET v_project_id = (
            SELECT MIN(project_id) FROM invoices
            WHERE project_id > v_project_id
              AND status IN ('unpaid', 'overdue')
              AND due_date < UTC_DATE());
        IF v_project_id IS NULL THEN
            LEAVE project_loop;
        END IF;

        UPDATE invoices SET status = 'overdue'
        WHERE project_id = v_project_id AND status = 'unpaid'
          AND due_date < UTC_DATE();

        IF EXISTS (SELECT 1 FROM invoices
                   WHERE project_id = v_project_id AND status = 'overdue'
                     AND DATEDIFF(UTC_DATE(), due_date) >= 15) THEN
            CALL terminate_project_vms(v_project_id);
        ELSE
            CALL suspend_project_vms(v_project_id);
        END IF;
    END LOOP;

    COMMIT;
END //

-- 11. Demo helper: usage rows for the last N days
CREATE PROCEDURE generate_demo_usage(IN p_days INT)
BEGIN
    DECLARE v_now DATETIME;
    DECLARE v_hour DATETIME;

    SET v_now = DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%d %H:00:00');
    SET v_hour = v_now - INTERVAL p_days DAY;

    WHILE v_hour < v_now DO
        CALL record_usage_for_hour(v_hour, NULL);
        SET v_hour = v_hour + INTERVAL 1 HOUR;
    END WHILE;
END //

-- 12. Seed data (safe to run twice)
--     Needs regions Lahore, Karachi, Islamabad and flavors small, medium, large, xlarge
CREATE PROCEDURE seed_billing()
BEGIN
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;

    -- VM prices: Lahore price x region factor
    INSERT INTO pricing (item_type, flavor_id, region_id, purchase_type,
                         price_per_hour, valid_from_date)
    SELECT 'vm', f.id, r.id, b.purchase_type, b.price * m.factor, '2026-01-01'
    FROM (SELECT 'small' AS flavor, 'on_demand' AS purchase_type, 0.05 AS price
          UNION ALL SELECT 'small',  'spot',      0.02
          UNION ALL SELECT 'medium', 'on_demand', 0.10
          UNION ALL SELECT 'medium', 'spot',      0.04
          UNION ALL SELECT 'large',  'on_demand', 0.20
          UNION ALL SELECT 'large',  'spot',      0.08
          UNION ALL SELECT 'xlarge', 'on_demand', 0.40
          UNION ALL SELECT 'xlarge', 'spot',      0.16) AS b
    JOIN flavors f ON f.name = b.flavor
    JOIN (SELECT 'Lahore' AS region, 1.00 AS factor
          UNION ALL SELECT 'Karachi',   1.05
          UNION ALL SELECT 'Islamabad', 1.10) AS m
    JOIN regions r ON r.name = m.region
    WHERE NOT EXISTS (SELECT 1 FROM pricing p
                      WHERE p.flavor_id = f.id AND p.region_id = r.id
                        AND p.purchase_type = b.purchase_type
                        AND p.valid_to_date IS NULL);

    -- volume prices: same in every region
    INSERT INTO pricing (item_type, volume_type, region_id, price_per_hour, valid_from_date)
    SELECT 'volume', t.volume_type, r.id, t.price, '2026-01-01'
    FROM (SELECT 'ssd' AS volume_type, 0.0002 AS price
          UNION ALL SELECT 'hdd', 0.0001) AS t
    JOIN regions r ON r.name IN ('Lahore', 'Karachi', 'Islamabad')
    WHERE NOT EXISTS (SELECT 1 FROM pricing p
                      WHERE p.volume_type = t.volume_type AND p.region_id = r.id
                        AND p.valid_to_date IS NULL);

    INSERT INTO tax_rates (region_id, name, percent, valid_from_date)
    SELECT r.id, CONCAT(r.name, ' services tax'), t.percent, '2026-01-01'
    FROM (SELECT 'Lahore' AS region, 16 AS percent
          UNION ALL SELECT 'Karachi',   13
          UNION ALL SELECT 'Islamabad', 15) AS t
    JOIN regions r ON r.name = t.region
    WHERE NOT EXISTS (SELECT 1 FROM tax_rates x
                      WHERE x.region_id = r.id AND x.valid_from_date = '2026-01-01');

    INSERT IGNORE INTO coupons (code, discount_percent, expires_date, max_uses)
    VALUES ('WELCOME10', 10, '2027-12-31', 100),
           ('EXPIRED5',   5, '2026-01-01', 100),
           ('ONCE50',    50, '2027-12-31', 1),
           ('ADMIN0',    25, '2027-12-31', 100),
           ('ADMIN1',    50, '2027-12-31', 100),
           ('ADMIN3',   100, '2027-12-31', 100);

    COMMIT;
END //

DELIMITER ;
