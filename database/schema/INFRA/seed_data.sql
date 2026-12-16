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