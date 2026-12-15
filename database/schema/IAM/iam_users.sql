create table iam_users (
    pk_user_id int auto_increment,
    first_name varchar(26) not null,
    middle_name varchar(26), -- optional middle name
    last_name varchar(26) not null,
    user_name varchar(40) not null,
    age int not null, -- calculated fromm the entered DOB
    email varchar(34) not null,
    password_hashed varchar(180) not null,
    created_at datetime not null, -- store time of creation
    constraint pk_users primary key (pk_user_id),
    constraint unique_email unique (email),
    constraint check_email check (email like '%@%')
);

desc iam_users