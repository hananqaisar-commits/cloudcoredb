
create table iam_user_roles (
    fk_roleid int not null,
    fk_userid int not null,
    role_name varchar(32)
);

alter table iam_user_roles add constraint fk_iam_users_roleid foreign key (fk_roleid) references iam_roles (pk_roleid);
alter table iam_user_roles add constraint fk_userid foreign key (fk_userid) references iam_users (pk_user_id)