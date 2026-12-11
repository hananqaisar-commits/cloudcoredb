DELIMITER / /
create procedure sp_get_user_email (in p_email varchar(44)) begin
select
    u.pk_user_id,
    u.user_name,
    u.password_hashed
from
    iam_users u
where
    u.email = p_email;

end / / DELIMITER