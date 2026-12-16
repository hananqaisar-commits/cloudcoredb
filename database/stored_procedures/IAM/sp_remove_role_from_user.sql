delimiter / /
create procedure sp_remove_role_from_user (in p_user_id int, in p_role_id int) begin
delete from iam_users_roles
where
    fk_user_id = p_user_id
    and fk_role_id = p_role_id;

end / / delimiter;