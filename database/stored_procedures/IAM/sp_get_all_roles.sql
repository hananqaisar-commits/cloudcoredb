delimiter / /
create procedure sp_get_all_roles () begin
select
    u.name,
    r.role_name
from
    iam_users_roles ur
    join iam_users u on u.pk_user_id = ur.fk_userid
    join iam_roles r on r.roleid = ur.fk_roleid;

end / / delimiter