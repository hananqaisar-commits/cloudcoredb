DROP PROCEDURE IF EXISTS sp_delete_user;

DELIMITER //

CREATE PROCEDURE sp_delete_user(IN p_user_id INT)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM iam_users WHERE pk_user_id = p_user_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'NOT_FOUND';
    ELSEIF EXISTS (SELECT 1 FROM projects WHERE user_id = p_user_id) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'USER_HAS_PROJECTS';
    ELSE
        DELETE FROM iam_users WHERE pk_user_id = p_user_id;
    END IF;
END //

DELIMITER ;
