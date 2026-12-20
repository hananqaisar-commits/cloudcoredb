DROP PROCEDURE IF EXISTS sp_update_user;

DELIMITER //

CREATE PROCEDURE sp_update_user(
    IN p_user_id INT,
    IN p_first_name VARCHAR(100),
    IN p_middle_name VARCHAR(100),
    IN p_last_name VARCHAR(100)
)
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM iam_users u
        WHERE u.pk_user_id = p_user_id
    )
    THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'User not found';

    ELSE
        UPDATE iam_users
        SET
            first_name = COALESCE(p_first_name, first_name),
            middle_name = COALESCE(p_middle_name, middle_name),
            last_name = COALESCE(p_last_name, last_name)
        WHERE pk_user_id = p_user_id;

    END IF;
END //

DELIMITER ;
