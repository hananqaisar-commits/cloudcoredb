DROP PROCEDURE IF EXISTS sp_get_all_roles;

DELIMITER //

CREATE PROCEDURE sp_get_all_roles()
BEGIN
    SELECT pk_roleid, role_name
    FROM iam_roles
    ORDER BY role_name;
END //

DELIMITER ;
