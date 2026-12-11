create table iam_sessions (
    pk_session_id int auto_increment,
    fk_user_id int not null,
    created_at datetime not null,
    constraint pk_sessions primary key (pk_session_id),
    constraint fk_sessions_user foreign key (fk_user_id) references iam_users (pk_user_id) on delete cascade on update cascade
);