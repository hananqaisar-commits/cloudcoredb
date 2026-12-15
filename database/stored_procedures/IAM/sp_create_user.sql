delimiter / /
create procedure sp_create_user (
    in p_first_name varchar(30),
    in p_middle_name varchar(30),
    in p_last_name varchar(30),
    in p_user_name varchar(30),
    in p_hash_password varchar(220),
    in p_age int,
    in p_email varchar(54),
    out p_is_created bool
) begin
insert into
    iam_users (
        first_name,
        middle_name,
        last_name,
        user_name,
        age,
        email,
        password_hashed,
        created_at
    )
values
    (
        p_first_name,
        p_middle_name,
        p_last_name,
        p_user_name,
        p_age,
        p_email,
        p_hash_password,
        CURRENT_TIMESTAMP()
    );

set
    p_is_created = true;

end / / delimiter;