USE dataBaseProject;

CREATE OR REPLACE VIEW vw_server_capacity AS
SELECT id AS server_id, hostname, status, 'cpu' AS resource_type,
       used_cpu AS used_capacity, total_cpu AS total_capacity,
       ROUND(used_cpu * 100 / total_cpu, 2) AS usage_percent
FROM servers
UNION ALL
SELECT id, hostname, status, 'ram',
       used_ram_gb, total_ram_gb,
       ROUND(used_ram_gb * 100 / total_ram_gb, 2)
FROM servers
UNION ALL
SELECT id, hostname, status, 'disk',
       used_disk_gb, total_disk_gb,
       ROUND(used_disk_gb * 100 / total_disk_gb, 2)
FROM servers;

CREATE OR REPLACE VIEW vw_open_alerts AS
SELECT a.id AS alert_id,
       s.hostname,
       r.name AS region,
       z.name AS zone,
       a.resource_type,
       a.severity,
       a.usage_percent,
       a.created_at
FROM alerts a
JOIN servers s             ON s.id = a.server_id
JOIN racks k               ON k.id = s.fk_rack_id
JOIN availability_zones z  ON z.id = k.availability_zone_id
JOIN regions r             ON r.id = z.region_id
WHERE a.status = 'open';

CREATE OR REPLACE VIEW vw_unread_notifications AS
SELECT n.id AS notification_id,
       n.user_id,
       n.message,
       n.created_at,
       a.id AS alert_id,
       s.hostname,
       a.resource_type,
       a.severity,
       a.usage_percent,
       a.status AS alert_status
FROM notifications n
JOIN alerts a  ON a.id = n.alert_id
JOIN servers s ON s.id = a.server_id
WHERE n.is_read = 0;

DROP PROCEDURE IF EXISTS evaluate_server_capacity;
DROP PROCEDURE IF EXISTS mark_notification_read;

DELIMITER $$

CREATE PROCEDURE evaluate_server_capacity()
BEGIN
    DECLARE v_done      INT DEFAULT 0;
    DECLARE v_server_id INT;
    DECLARE v_hostname  VARCHAR(50);
    DECLARE v_i         INT;
    DECLARE v_res       VARCHAR(10);
    DECLARE v_usage     DECIMAL(5,2);
    DECLARE v_warn      INT;
    DECLARE v_crit      INT;
    DECLARE v_alert_id  INT;
    DECLARE v_sev       VARCHAR(10);
    DECLARE v_notify    TINYINT;
    DECLARE v_new_sev   VARCHAR(10);

    DECLARE cur_servers CURSOR FOR
        SELECT id, hostname FROM servers WHERE status = 'active';
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET v_done = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        ROLLBACK;
        RESIGNAL;
    END;

    OPEN cur_servers;
    server_loop: LOOP
        FETCH cur_servers INTO v_server_id, v_hostname;
        IF v_done = 1 THEN
            LEAVE server_loop;
        END IF;

        START TRANSACTION;

        SELECT id INTO v_server_id FROM servers WHERE id = v_server_id FOR UPDATE;

        SET v_i = 1;
        WHILE v_i <= 3 DO
            SET v_res = ELT(v_i, 'cpu', 'ram', 'disk');
            SET v_notify = 0;

            SELECT MAX(usage_percent) INTO v_usage
              FROM vw_server_capacity
             WHERE server_id = v_server_id AND resource_type = v_res;

            SELECT MAX(warning_percent), MAX(critical_percent) INTO v_warn, v_crit
              FROM alert_thresholds
             WHERE resource_type = v_res;

            SELECT MAX(id) INTO v_alert_id
              FROM alerts
             WHERE server_id = v_server_id AND resource_type = v_res AND status = 'open';

            SET v_sev = NULL;
            IF v_alert_id IS NOT NULL THEN
                SELECT severity INTO v_sev FROM alerts WHERE id = v_alert_id;
            END IF;

            IF v_usage IS NOT NULL AND v_warn IS NOT NULL AND v_crit IS NOT NULL THEN
                IF v_usage >= v_crit AND v_alert_id IS NULL THEN
                    INSERT INTO alerts (server_id, resource_type, usage_percent, severity)
                    VALUES (v_server_id, v_res, v_usage, 'critical');
                    SET v_alert_id = LAST_INSERT_ID();
                    SET v_new_sev  = 'critical';
                    SET v_notify   = 1;

                ELSEIF v_usage >= v_crit AND v_sev = 'warning' THEN
                    UPDATE alerts
                       SET severity = 'critical', usage_percent = v_usage
                     WHERE id = v_alert_id;
                    SET v_new_sev = 'critical';
                    SET v_notify  = 1;

                ELSEIF v_usage >= v_warn AND v_usage < v_crit AND v_alert_id IS NULL THEN
                    INSERT INTO alerts (server_id, resource_type, usage_percent, severity)
                    VALUES (v_server_id, v_res, v_usage, 'warning');
                    SET v_alert_id = LAST_INSERT_ID();
                    SET v_new_sev  = 'warning';
                    SET v_notify   = 1;

                ELSEIF v_usage < v_warn - 5 AND v_alert_id IS NOT NULL THEN
                    UPDATE alerts
                       SET status = 'resolved', resolved_at = UTC_TIMESTAMP()
                     WHERE id = v_alert_id;
                END IF;
            END IF;

            IF v_notify = 1 THEN
                INSERT INTO notifications (alert_id, user_id, message)
                SELECT v_alert_id, ur.fk_userid,
                       CONCAT('Server ', v_hostname, ' ', UPPER(v_res), ' is at ',
                              ROUND(v_usage), ' percent (', v_new_sev, ')')
                  FROM iam_user_roles ur
                  JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
                 WHERE r.role_name = 'admin';
            END IF;

            SET v_i = v_i + 1;
        END WHILE;

        COMMIT;
    END LOOP;
    CLOSE cur_servers;
END$$



CREATE PROCEDURE mark_notification_read(IN p_notification_id INT, IN p_user_id INT)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM notifications
                    WHERE id = p_notification_id AND user_id = p_user_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
    END IF;
    UPDATE notifications SET is_read = 1 WHERE id = p_notification_id;
END$$

DELIMITER ;

SET GLOBAL event_scheduler = ON;

DROP EVENT IF EXISTS evt_check_server_capacity;
CREATE EVENT evt_check_server_capacity
    ON SCHEDULE EVERY 1 MINUTE
    DO CALL evaluate_server_capacity();

-- INSERT INTO iam_roles (pk_roleid, role_name) VALUES (10, 'user');
-- INSERT INTO iam_users (pk_user_id, first_name, last_name, user_name, age, email, password_hashed, created_at)
-- VALUES (10, 'Test', 'User', 'testuser', 25, 'user@example.com', 'dummy_hash', NOW());
-- INSERT INTO iam_user_roles (fk_userid, fk_roleid) VALUES (10, 10);

-- 1
UPDATE servers SET used_cpu = 51 WHERE hostname = 'test-srv-01';
CALL evaluate_server_capacity();
SELECT COUNT(*) FROM alerts;
UPDATE servers SET used_cpu = 52 WHERE hostname = 'test-srv-01';
CALL evaluate_server_capacity();
SELECT COUNT(*), MAX(severity) FROM alerts;

-- 2
CALL evaluate_server_capacity();
CALL evaluate_server_capacity();
SELECT (SELECT COUNT(*) FROM alerts WHERE status = 'open'),
       (SELECT COUNT(*) FROM notifications),
       (SELECT COUNT(*) FROM iam_user_roles ur JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
         WHERE r.role_name = 'admin');

-- 3
UPDATE servers SET used_cpu = 59 WHERE hostname = 'test-srv-01';
CALL evaluate_server_capacity();
SELECT COUNT(*), MAX(severity),
       (SELECT COUNT(*) FROM notifications)
  FROM alerts WHERE status = 'open';

-- 4
UPDATE servers SET used_cpu = 50 WHERE hostname = 'test-srv-01';
CALL evaluate_server_capacity();
SELECT COUNT(*) FROM alerts WHERE status = 'open';
UPDATE servers SET used_cpu = 47 WHERE hostname = 'test-srv-01';
CALL evaluate_server_capacity();
SELECT status, resolved_at FROM alerts;

-- 9
UPDATE servers SET used_cpu = 55 WHERE hostname = 'test-srv-01';
CALL evaluate_server_capacity();
SELECT id, severity, status FROM alerts ORDER BY id;

-- 5
-- INSERT INTO servers (fk_rack_id, hostname, total_cpu, total_ram_gb, total_disk_gb, used_cpu, status)
-- VALUES (1, 'test-srv-02', 64, 256, 2000, 60, 'maintenance');
CALL evaluate_server_capacity();
SELECT COUNT(*) FROM alerts
 WHERE server_id = (SELECT id FROM servers WHERE hostname = 'test-srv-02');
UPDATE servers SET status = 'offline' WHERE hostname = 'test-srv-02';
CALL evaluate_server_capacity();
SELECT COUNT(*) FROM alerts
 WHERE server_id = (SELECT id FROM servers WHERE hostname = 'test-srv-02');

-- 6
SELECT COUNT(*) FROM notifications WHERE user_id = 2;

UPDATE servers SET used_cpu = 0 WHERE hostname = 'test-srv-01';
CALL evaluate_server_capacity();

SET SQL_SAFE_UPDATES = 1;

-- 7
CALL mark_notification_read((SELECT MIN(id) FROM notifications), 2);

-- 8
INSERT INTO alert_thresholds (resource_type, warning_percent, critical_percent) VALUES ('cpu', 90, 90);
