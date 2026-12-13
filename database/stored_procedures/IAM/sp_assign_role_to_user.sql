DELIMITER / /
create procedure sp_assign_role_to_user (in p_user_id int, in p_role_id int) begin
insert into
    iam_user_roles (fk_roleid, fk_userid)
values
    (p_role_id, p_user_id);

end / / DELIMITER;

desc iam_user_roles