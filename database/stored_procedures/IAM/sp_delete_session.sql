DROP PROCEDURE IF EXISTS sp_delete_session;
DELIMITER //
CREATE PROCEDURE sp_delete_session(IN p_token_hash CHAR(64))
BEGIN
    DELETE FROM iam_sessions WHERE token_hash = p_token_hash;
END //
DELIMITER ;
