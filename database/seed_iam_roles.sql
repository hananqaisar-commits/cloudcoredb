-- Run once before registering accounts. The procedures look for these role names.
SET @next_role_id = (SELECT COALESCE(MAX(pk_roleid), 0) + 1 FROM iam_roles);

INSERT INTO iam_roles (pk_roleid, role_name)
SELECT @next_role_id, 'User'
WHERE NOT EXISTS (
    SELECT 1 FROM iam_roles WHERE LOWER(role_name) = 'user'
);

SET @next_role_id = (SELECT COALESCE(MAX(pk_roleid), 0) + 1 FROM iam_roles);

INSERT INTO iam_roles (pk_roleid, role_name)
SELECT @next_role_id, 'Admin'
WHERE NOT EXISTS (
    SELECT 1 FROM iam_roles WHERE LOWER(role_name) = 'admin'
);
