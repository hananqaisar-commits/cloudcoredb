DELIMITER / /
create procedure sp_get_user_role (in p_user_id int) begin
select
    u.pk_user_id,
    u.user_name,
    r.role_name,
    u.created_at
from
    iam_users u
    join iam_user_roles ur on ur.fk_userid = u.pk_user_id
    join iam_roles r on r.pk_roleid = ur.fk_roleid
where
    u.pk_user_id = p_user_id;

end / / DELIMITER;