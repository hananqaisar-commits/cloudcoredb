create table vms (
    id int auto_increment,
    project_id int not null,
    name varchar(50) not null,
    flavor_id int not null,
    image_id int not null,
    server_id int not null,
    placement_group_id int,
    status varchar(20) default 'running',
    created_at timestamp default current_timestamp,
    updated_at timestamp default current_timestamp on update current_timestamp,
    terminated_at timestamp null,
    constraint pk_vms primary key (id),
    constraint fk_vms_project_id foreign key (project_id) references projects (id),
    constraint fk_vms_flavor_id foreign key (flavor_id) references flavors (id),
    constraint fk_vms_image_id foreign key (image_id) references images (id),
    constraint fk_vms_server_id foreign key (server_id) references servers (id),
    constraint fk_vms_placement_group_id foreign key (placement_group_id) references placement_groups (id),
    constraint ck_vms_status check (
        status in (
            'running',
            'stopped',
            'suspended',
            'terminated',
            'evicted'
        )
    ),
    constraint ck_vms_terminated_at check (
        (
            status in ('terminated', 'evicted')
            and terminated_at is not null -- terminated_at is not null mean vm terminated
        )
        or (
            status not in ('terminated', 'evicted')
            and terminated_at is null -- here is opposite  to that mean vm is not terminated till now
        )
    ),
    index ix_vms_server_id_status (server_id, status) -- index is liya to make retrival fast lookup
);