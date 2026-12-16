DROP PROCEDURE IF EXISTS sp_remove_role_from_user;

DELIMITER //

CREATE PROCEDURE sp_remove_role_from_user(
    IN p_user_id INT,
    IN p_role_id INT
)
BEGIN
    DELETE FROM iam_user_roles
    WHERE fk_userid = p_user_id
      AND fk_roleid = p_role_id;
END //

DELIMITER ;
