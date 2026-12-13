create table vm_event_logs (
    id int auto_increment,
    vm_id int not null,
    event_type varchar(20) not null,
    old_status varchar(20) null,
    new_status varchar(20) not null,
    details varchar(255),
    created_at timestamp default current_timestamp,
    constraint pk_vm_events primary key (id),
    constraint fk_vm_events_vm_id foreign key (vm_id) references vms (id)
);