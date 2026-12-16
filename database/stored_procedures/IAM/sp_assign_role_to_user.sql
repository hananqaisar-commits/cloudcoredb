DROP PROCEDURE IF EXISTS sp_assign_role_to_user;

DELIMITER //

CREATE PROCEDURE sp_assign_role_to_user(
    IN p_user_id INT,
    IN p_role_id INT
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM iam_users WHERE pk_user_id = p_user_id
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'User not found';
    ELSEIF NOT EXISTS (
        SELECT 1 FROM iam_roles WHERE pk_roleid = p_role_id
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Role not found';
    ELSE
        INSERT IGNORE INTO iam_user_roles (fk_userid, fk_roleid)
        VALUES (p_user_id, p_role_id);
    END IF;
END //

DELIMITER ;
