-- First create the admin account through the frontend with admin@gmail.com.
-- Signup assigns the normal User role; this changes that account to Admin.
SET @admin_user_id = (
    SELECT pk_user_id FROM iam_users WHERE email = 'admin@gmail.com' LIMIT 1
);
SET @admin_role_id = (
    SELECT pk_roleid FROM iam_roles WHERE LOWER(role_name) = 'admin' LIMIT 1
);

START TRANSACTION;

DELETE FROM iam_user_roles
WHERE fk_userid = @admin_user_id;

INSERT INTO iam_user_roles (fk_userid, fk_roleid)
SELECT @admin_user_id, @admin_role_id
WHERE @admin_user_id IS NOT NULL AND @admin_role_id IS NOT NULL;

COMMIT;

SELECT @admin_user_id AS admin_user_id, @admin_role_id AS admin_role_id;
