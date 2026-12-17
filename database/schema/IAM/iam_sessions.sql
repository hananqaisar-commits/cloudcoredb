create table iam_sessions (
    pk_session_id int auto_increment,
    fk_user_id int not null,
    created_at datetime not null,
    token_hash char(64) not null,
    expires_at datetime not null,
    constraint pk_sessions primary key (pk_session_id),
    constraint uq_iam_sessions_token_hash unique (token_hash),
    index ix_iam_sessions_expires_at (expires_at),
    constraint fk_sessions_user foreign key (fk_user_id) references iam_users (pk_user_id) on delete cascade on update cascade
);
