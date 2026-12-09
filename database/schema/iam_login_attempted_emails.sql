create table login_attempted_emails (
    pk_attempt_id int primary key,
    attempted_emails varchar(46)
);

alter table login_attempted_emails add constraint fk_login_attempted_emails foreign key (pk_attempt_id) references login_attempts (pk_attempt_id)