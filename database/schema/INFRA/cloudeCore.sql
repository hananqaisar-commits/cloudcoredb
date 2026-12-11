DELIMITER / /
CREATE PROCEDURE reserve_server_capacity (
    IN p_server_id BIGINT UNSIGNED,
    IN p_cpu INT,
    IN p_ram_gb INT,
    IN p_disk_gb INT
) BEGIN DECLARE v_found BOOLEAN DEFAULT TRUE;

DECLARE v_status VARCHAR(15);

DECLARE v_total_cpu INT UNSIGNED;

DECLARE v_used_cpu INT UNSIGNED;

DECLARE v_total_ram INT UNSIGNED;

DECLARE v_used_ram INT UNSIGNED;

DECLARE v_total_disk INT UNSIGNED;

DECLARE v_used_disk INT UNSIGNED;

DECLARE CONTINUE
HANDLER FOR NOT FOUND
SET
    v_found = FALSE;

SELECT
    status,
    total_cpu,
    used_cpu,
    total_ram_gb,
    used_ram_gb,
    total_disk_gb,
    used_disk_gb INTO v_status,
    v_total_cpu,
    v_used_cpu,
    v_total_ram,
    v_used_ram,
    v_total_disk,
    v_used_disk
FROM
    servers
WHERE
    id = p_server_id FOR
UPDATE;

IF v_found = FALSE THEN SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'NOT_FOUND';

END IF;

IF v_status <> 'active' THEN SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'SERVER_NOT_ACTIVE';

END IF;

IF p_cpu <= 0
OR p_ram_gb <= 0
OR p_disk_gb <= 0
OR p_cpu > (v_total_cpu - v_used_cpu)
OR p_ram_gb > (v_total_ram - v_used_ram)
OR p_disk_gb > (v_total_disk - v_used_disk) THEN SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'NO_CAPACITY';

END IF;

UPDATE servers
SET
    used_cpu = used_cpu + p_cpu,
    used_ram_gb = used_ram_gb + p_ram_gb,
    used_disk_gb = used_disk_gb + p_disk_gb
WHERE
    id = p_server_id;

END / / DELIMITER;

DELIMITER / /
DROP PROCEDURE IF EXISTS release_server_capacity;

DELIMITER / /
CREATE PROCEDURE release_server_capacity (
    IN p_server_id BIGINT UNSIGNED,
    IN p_cpu INT,
    IN p_ram_gb INT,
    IN p_disk_gb INT
) BEGIN DECLARE v_found BOOLEAN DEFAULT TRUE;

DECLARE v_used_cpu INT UNSIGNED;

DECLARE v_used_ram INT UNSIGNED;

DECLARE v_used_disk INT UNSIGNED;

DECLARE CONTINUE
HANDLER FOR NOT FOUND
SET
    v_found = FALSE;

SELECT
    used_cpu,
    used_ram_gb,
    used_disk_gb INTO v_used_cpu,
    v_used_ram,
    v_used_disk
FROM
    servers
WHERE
    id = p_server_id FOR
UPDATE;

IF v_found = FALSE THEN SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'NOT_FOUND';

END IF;

IF p_cpu < 0
OR p_ram_gb < 0
OR p_disk_gb < 0
OR (
    p_cpu = 0
    AND p_ram_gb = 0
    AND p_disk_gb = 0
)
OR p_cpu > v_used_cpu
OR p_ram_gb > v_used_ram
OR p_disk_gb > v_used_disk THEN SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'INVALID_RELEASE';

END IF;

UPDATE servers
SET
    used_cpu = used_cpu - p_cpu,
    used_ram_gb = used_ram_gb - p_ram_gb,
    used_disk_gb = used_disk_gb - p_disk_gb
WHERE
    id = p_server_id;

END / / DELIMITER;

DELIMITER / /
CREATE PROCEDURE set_server_status (
    IN p_server_id BIGINT UNSIGNED,
    IN p_new_status VARCHAR(15)
) BEGIN DECLARE v_found BOOLEAN DEFAULT TRUE;

DECLARE v_server_id BIGINT UNSIGNED;

DECLARE CONTINUE
HANDLER FOR NOT FOUND
SET
    v_found = FALSE;

SELECT
    id INTO v_server_id
FROM
    servers
WHERE
    id = p_server_id FOR
UPDATE;

IF v_found = FALSE THEN SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'NOT_FOUND';

END IF;

IF p_new_status NOT IN ('active', 'maintenance', 'offline')
OR p_new_status IS NULL THEN SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'INVALID_STATUS';

END IF;

UPDATE servers
SET
    status = p_new_status,
    updated_at = CURRENT_TIMESTAMP
WHERE
    id = p_server_id;

END / / DELIMITER;

DROP PROCEDURE IF EXISTS seed_infrastructure;

DELIMITER / /
CREATE PROCEDURE seed_infrastructure () BEGIN DECLARE v_region_no INT DEFAULT 1;

DECLARE v_zone_no INT;

DECLARE v_rack_no INT;

DECLARE v_server_no INT;

DECLARE v_region_id BIGINT UNSIGNED;

DECLARE v_zone_id BIGINT UNSIGNED;

DECLARE v_rack_id BIGINT UNSIGNED;

DECLARE v_region_name VARCHAR(50);

DECLARE v_zone_code VARCHAR(3);

DECLARE v_zone_name VARCHAR(20);

DECLARE v_hostname VARCHAR(50);

DECLARE v_cpu INT;

DECLARE v_ram INT;

DECLARE v_disk INT;

WHILE v_region_no <= 3 DO IF v_region_no = 1 THEN
SET
    v_region_name = 'Lahore';

SET
    v_zone_code = 'lhr';

ELSEIF v_region_no = 2 THEN
SET
    v_region_name = 'Islamabad';

SET
    v_zone_code = 'isb';

ELSE
SET
    v_region_name = 'Karachi';

SET
    v_zone_code = 'khi';

END IF;

INSERT INTO
    regions (name, country, status)
VALUES
    (v_region_name, 'Pakistan', 'active');

SET
    v_region_id = LAST_INSERT_ID();

SET
    v_zone_no = 1;

WHILE v_zone_no <= 2 DO
SET
    v_zone_name = CONCAT(v_zone_code, '-az', v_zone_no);

INSERT INTO
    availability_zones (region_id, name, status)
VALUES
    (v_region_id, v_zone_name, 'active');

SET
    v_zone_id = LAST_INSERT_ID();

SET
    v_rack_no = 1;

WHILE v_rack_no <= 4 DO
INSERT INTO
    racks (availability_zone_id, name, total_units, status)
VALUES
    (
        v_zone_id,
        CONCAT('r-', LPAD(v_rack_no, 2, '0')),
        42,
        'active'
    );

SET
    v_rack_id = LAST_INSERT_ID();

SET
    v_server_no = 1;

WHILE v_server_no <= 10 DO IF v_server_no <= 5 THEN
SET
    v_cpu = 64;

SET
    v_ram = 256;

SET
    v_disk = 4000;

ELSE
SET
    v_cpu = 128;

SET
    v_ram = 512;

SET
    v_disk = 8000;

END IF;

SET
    v_hostname = CONCAT(
        v_zone_code,
        v_zone_no,
        '-r',
        LPAD(v_rack_no, 2, '0'),
        '-s',
        LPAD(v_server_no, 2, '0')
    );

INSERT INTO
    servers (
        rack_id,
        hostname,
        total_cpu,
        total_ram_gb,
        total_disk_gb,
        used_cpu,
        used_ram_gb,
        used_disk_gb,
        status
    )
VALUES
    (
        v_rack_id,
        v_hostname,
        v_cpu,
        v_ram,
        v_disk,
        0,
        0,
        0,
        'active'
    );

SET
    v_server_no = v_server_no + 1;

END
WHILE;

SET
    v_rack_no = v_rack_no + 1;

END
WHILE;

SET
    v_zone_no = v_zone_no + 1;

END
WHILE;

SET
    v_region_no = v_region_no + 1;

END
WHILE;

END / / DELIMITER;

SHOW PROCEDURE STATUS
WHERE
    Db = 'CloudCore';

USE CloudCore;

SELECT
    (
        SELECT
            COUNT(*)
        FROM
            regions
    ) AS regions,
    (
        SELECT
            COUNT(*)
        FROM
            availability_zones
    ) AS zones,
    (
        SELECT
            COUNT(*)
        FROM
            racks
    ) AS racks,
    (
        SELECT
            COUNT(*)
        FROM
            servers
    ) AS servers;