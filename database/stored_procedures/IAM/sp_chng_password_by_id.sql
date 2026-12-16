delimiter / / create procedure sp_update_user_password_by_id (
    in p_user_id int,
    in p_updated_password varchar(100)
) begin if p_updated_password is null then signal sqlstate '45000'
set
    message_text = 'updated password not provided';

elseif p_user_id is null then signal sqlstate '45000'
set
    message_text = 'User id not provided';

elseif not exists (
    select
        1
    from
        iam_users u
    where
        u.pk_user_id = p_user_id
) then signal sqlstate '45000'
set
    message_text = 'User not found';

else
update iam_users u
set
    u.password_hashed = p_updated_password
where
    u.pk_user_id = p_user_id;

end if;

end / / delimiter