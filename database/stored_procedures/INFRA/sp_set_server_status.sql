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