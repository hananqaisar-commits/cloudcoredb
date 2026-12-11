create table iam_user_roles (
    fk_userid int not null,
    fk_roleid int not null,
    constraint pk_user_roles primary key (fk_userid, fk_roleid),
    constraint fk_userid foreign key (fk_userid) references iam_users (pk_user_id) on delete cascade on update cascade,
    constraint fk_iam_users_roleid foreign key (fk_roleid) references iam_roles (pk_roleid) on delete cascade on update cascade
);