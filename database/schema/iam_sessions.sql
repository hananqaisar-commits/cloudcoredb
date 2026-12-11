create table iam_sessions (
    pk_session_id int primary key,
    fk_user_id int not null,
    created_at timestamp default CURRENT_TIMESTAMP()
)
alter table iam_sessions add constraint fk_iam_sessions foreign key (fk_user_id) references iam_users (pk_user_id)