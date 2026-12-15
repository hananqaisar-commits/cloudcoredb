create table flavors (
    id int auto_increment primary key,
    name varchar(30) not null unique,
    cpu int not null,
    ram_gb int not null,
    disk_gb int not null,
    is_active bool default true,
    created_at timestamp default current_timestamp -- by default current time
);