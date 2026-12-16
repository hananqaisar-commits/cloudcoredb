DROP PROCEDURE IF EXISTS sp_create_user;

DELIMITER //

CREATE PROCEDURE sp_create_user(
    IN p_first_name VARCHAR(26),
    IN p_middle_name VARCHAR(26),
    IN p_last_name VARCHAR(26),
    IN p_user_name VARCHAR(40),
    IN p_hash_password VARCHAR(180),
    IN p_age INT,
    IN p_email VARCHAR(34),
    OUT p_is_created BOOL
)
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM iam_roles WHERE role_name = 'User'
    ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'User role is missing';
    END IF;

    INSERT INTO iam_users (
        first_name,
        middle_name,
        last_name,
        user_name,
        age,
        email,
        password_hashed,
        created_at
    )
    VALUES (
        p_first_name,
        p_middle_name,
        p_last_name,
        p_user_name,
        p_age,
        p_email,
        p_hash_password,
        CURRENT_TIMESTAMP()
    );

    INSERT INTO iam_user_roles (fk_userid, fk_roleid)
    SELECT LAST_INSERT_ID(), pk_roleid
    FROM iam_roles
    WHERE role_name = 'User';

    SET p_is_created = TRUE;
END //

DELIMITER ;
