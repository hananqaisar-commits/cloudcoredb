create table project_quotas (
    id int auto_increment,
    project_id int not null,
    max_vms int not null,
    max_cpu int not null,
    max_ram_gb int not null,
    max_disk_gb int not null,
    updated_at timestamp default current_timestamp() on update current_timestamp,
    constraint pk_project_quota_id primary key (id),
    constraint fk_project_quota_id foreign key (project_id) references projects (id),
    constraint uq_project_quotas_project_id unique (project_id),
    constraint ck_max_vms check (max_vms > 0),
    constraint ck_max_cpu check (max_cpu > 0),
    constraint ck_max_ram_gb check (max_ram_gb > 0),
    constraint ck_max_disk_gb check (max_disk_gb > 0)
)
