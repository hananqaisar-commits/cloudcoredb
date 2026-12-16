DROP PROCEDURE IF EXISTS sp_update_user_password_by_email;

DELIMITER //

CREATE PROCEDURE sp_update_user_password_by_email(
    IN p_email VARCHAR(100),
    IN p_updated_password VARCHAR(100)
)
BEGIN
    IF p_updated_password IS NULL THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'updated password not provided';
    ELSEIF p_email IS NULL THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'email is not provided';
    ELSEIF NOT EXISTS (
        SELECT 1 FROM iam_users WHERE email = p_email
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'email not found';
    ELSE
        UPDATE iam_users
        SET password_hashed = p_updated_password
        WHERE email = p_email;
    END IF;
END //

DELIMITER ;
