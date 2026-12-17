DROP PROCEDURE IF EXISTS sp_update_user_password_by_id;
DELIMITER //
CREATE PROCEDURE sp_update_user_password_by_id(
    IN p_user_id INT,
    IN p_updated_password VARCHAR(180)
)
BEGIN
    IF p_updated_password IS NULL THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PASSWORD_REQUIRED';
    END IF;
    UPDATE iam_users
    SET password_hashed = p_updated_password
    WHERE pk_user_id = p_user_id;
    IF ROW_COUNT() = 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
    END IF;
END //
DELIMITER ;
