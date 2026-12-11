create table regions (
    id int auto_increment,
    name varchar(50) not null,
    country varchar(50) not null default 'Pakistan',
    status varchar(10) not null default 'active',
    created_at timestamp not null default CURRENT_TIMESTAMP,
    constraint pk_reg primary key (id),
    constraint unq_reg unique (name),
    constraint ck_reg_status check (status in ('active', 'inactive'))
);

INSERT INTO
    regions (name)
VALUES
    ('Lahore'),
    ('Islamabad'),
    ('Karachi');