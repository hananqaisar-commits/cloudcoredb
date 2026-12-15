create table images (
    id int auto_increment primary key,
    name varchar(50) not null unique,
    os_family varchar(20),
    os_version varchar(20),
    min_disk_gb int,
    is_active boolean default true,
    created_at timestamp default current_timestamp
);