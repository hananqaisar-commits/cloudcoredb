create table login_attempts (
    pk_attempt_id int,
    user_id int,
    date_time datetime
);

alter table login_attempts add primary key (pk_attempt_id)