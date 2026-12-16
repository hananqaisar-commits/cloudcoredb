delimiter / /
create procedure sp_get_all_users () begin
select
    u.pk_user_id,
    u.username,
    u.first_name,
    u.middle_name,
    u.last_name,
    u.email,
    u.hashed_password,
    u.created_at
from
    iam_users u;

end / / delimiter