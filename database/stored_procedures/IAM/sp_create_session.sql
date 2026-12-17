DROP PROCEDURE IF EXISTS sp_create_session;
DELIMITER //
CREATE PROCEDURE sp_create_session(
    IN p_user_id INT,
    IN p_token_hash CHAR(64),
    IN p_expires_at DATETIME
)
BEGIN
    DELETE FROM iam_sessions WHERE expires_at <= UTC_TIMESTAMP();
    INSERT INTO iam_sessions (fk_user_id, created_at, token_hash, expires_at)
    VALUES (p_user_id, UTC_TIMESTAMP(), p_token_hash, p_expires_at);
END //
DELIMITER ;
