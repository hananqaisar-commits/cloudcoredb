delimiter / /
create procedure sp_create_user (
    in p_first_name varchar(26),
    in p_middle_name varchar(30),
    in p_last_name varchar(30),
    in p_user_name varchar(30),
    in p_hash_password varchar(220),
    in p_age int,
    in p_email varchar(54),
    out p_is_created bool
) begin
insert into
    iam_users
set
    age = p_age,
set
    first_name = p_first_name,
    end desc iam_users