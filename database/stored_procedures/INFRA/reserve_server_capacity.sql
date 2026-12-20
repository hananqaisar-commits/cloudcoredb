DROP PROCEDURE IF EXISTS reserve_server_capacity;

DELIMITER //
CREATE PROCEDURE reserve_server_capacity (
    IN p_server_id int,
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

IF v_found = false then SIGNAL SQLSTATE '45000'
SET
    MESSAGE_TEXT = 'NOT_FOUND';

END IF;

IF v_status <> 'active' THEN SIGNAL SQLSTATE '45000' -- 2nd time create error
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

END //
DELIMITER ;
