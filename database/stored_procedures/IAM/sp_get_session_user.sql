DROP PROCEDURE IF EXISTS sp_get_session_user;
DELIMITER //
CREATE PROCEDURE sp_get_session_user(IN p_token_hash CHAR(64))
BEGIN
    SELECT u.pk_user_id AS user_id, u.user_name,
           EXISTS (
               SELECT 1 FROM iam_user_roles ur
               JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
               WHERE ur.fk_userid = u.pk_user_id
                 AND LOWER(r.role_name) IN ('admin', 'administrator')
           ) AS is_admin
    FROM iam_sessions s
    JOIN iam_users u ON u.pk_user_id = s.fk_user_id
    WHERE s.token_hash = p_token_hash
      AND s.expires_at > UTC_TIMESTAMP()
    LIMIT 1;
END //
DELIMITER ;
