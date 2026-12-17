DROP PROCEDURE IF EXISTS sp_create_project;
DROP PROCEDURE IF EXISTS sp_get_projects;
DELIMITER //
CREATE PROCEDURE sp_create_project(IN p_user_id INT, IN p_name VARCHAR(50))
BEGIN
    DECLARE v_project_id INT;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION BEGIN ROLLBACK; RESIGNAL; END;
    START TRANSACTION;
    IF p_name IS NULL OR TRIM(p_name) = '' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'PROJECT_NAME_REQUIRED';
    END IF;
    INSERT INTO projects (user_id, name, status)
    VALUES (p_user_id, TRIM(p_name), 'active');
    SET v_project_id = LAST_INSERT_ID();
    COMMIT;
    SELECT v_project_id AS project_id;
END //

CREATE PROCEDURE sp_get_projects(IN p_user_id INT)
BEGIN
    SELECT p.id, p.user_id, p.name, p.status, p.created_at
    FROM projects p
    WHERE p.user_id = p_user_id
       OR EXISTS (
           SELECT 1 FROM iam_user_roles ur
           JOIN iam_roles r ON r.pk_roleid = ur.fk_roleid
           WHERE ur.fk_userid = p_user_id
             AND LOWER(r.role_name) IN ('admin', 'administrator')
       )
    ORDER BY p.name;
END //
DELIMITER ;
