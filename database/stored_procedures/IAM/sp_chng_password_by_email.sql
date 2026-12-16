delimiter / /
create procedure sp_update_user_password_by_email (
    in p_email varchar(100),
    in p_updated_password varchar(100)
) begin if p_updated_password is null then signal sqlstate '45000'
set
    message_text = 'updated password not provided';

elseif p_email is null then signal sqlstate '45000'
set
    message_text = 'email is not provided';

elseif not exists (
    select
        1
    from
        iam_users u
    where
        u.email = p_email
) then signal sqlstate '45000'
set
    message_text = 'email not found';

else
update iam_users u
set
    u.password_hashed = p_updated_password
where
    u.email = p_email;

end if;

end / / delimiter