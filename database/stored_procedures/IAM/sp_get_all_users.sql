DROP PROCEDURE IF EXISTS sp_get_all_users;

DELIMITER //

CREATE PROCEDURE sp_get_all_users()
BEGIN
    SELECT
        u.pk_user_id,
        u.first_name,
        u.middle_name,
        u.last_name,
        u.user_name,
        u.email,
        u.created_at,
        r.pk_roleid,
        r.role_name
    FROM iam_users u
    LEFT JOIN iam_user_roles ur ON ur.fk_userid = u.pk_user_id
    LEFT JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
    ORDER BY u.pk_user_id, r.role_name;
END //

DELIMITER ;
