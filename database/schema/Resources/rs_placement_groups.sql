create table placement_groups (
    id int auto_increment,
    project_id int not null,
    name varchar(50) not null,
    strategy varchar(10) default 'pack',
    created_at timestamp default current_timestamp,
    constraint pk_placement_groups primary key (id),
    constraint fk_placement_groups_project_id foreign key (project_id) references projects (id),
    constraint uq_placement_groups_project_id_name unique (project_id, name),
    constraint ck_placement_groups_strategy check (strategy in ('spread', 'pack'))
);