DROP PROCEDURE IF EXISTS sp_get_all_volumes;

DELIMITER //

CREATE PROCEDURE sp_get_all_volumes(IN p_user_id INT)
BEGIN
    SELECT v.id AS volume_id, v.project_id, p.name AS project_name,
           v.name AS volume_name, v.size_gb, v.volume_type, v.status, v.created_at
    FROM volumes v
    JOIN projects p ON p.id = v.project_id
    WHERE p.user_id = p_user_id
       OR EXISTS (
           SELECT 1 FROM iam_user_roles ur
           JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
           WHERE ur.fk_userid = p_user_id
             AND LOWER(r.role_name) IN ('admin', 'administrator')
       )
    ORDER BY v.created_at DESC, v.id DESC;
END //

DELIMITER ;
