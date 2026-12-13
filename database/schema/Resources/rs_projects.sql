create table projects (
    id int auto_increment primary key,
    user_id int not null,
    name varchar(50) not null,
    status varchar(20) default 'active',
    created_at timestamp default current_timestamp,
    updated_at timestamp default current_timestamp on update current_timestamp,
    constraint fk_projects_user_id foreign key (user_id) references iam_users (pk_user_id),
    constraint uq_projects_user_id_name unique (user_id, name) -- to make sure that 1 user cannit create multiple same name orojects
);