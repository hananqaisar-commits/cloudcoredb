drop procedure if exists allocate_vm;
drop procedure if exists update_vm;
drop procedure if exists delete_vm;
drop procedure if exists sp_get_all_vms;
drop procedure if exists suspend_project_vms;
drop procedure if exists resume_project_vms;
drop procedure if exists terminate_project_vms;

-- Existing deployed infrastructure schema names this column rack_id.

delimiter //

create procedure allocate_vm(
    in p_user_id int,
    in p_project_id int,
    in p_name varchar(50),
    in p_flavor_id int,
    in p_image_id int,
    in p_region_id int,
    out p_vm_id int
)
begin
    declare v_cpu int default null;
    declare v_ram_gb int default null;
    declare v_disk_gb int default null;
    declare v_min_disk_gb int default null;
    declare v_server_id int default null;
    declare v_vm_count int default 0;
    declare v_used_cpu int default 0;
    declare v_used_ram_gb int default 0;
    declare v_used_disk_gb int default 0;
    declare v_is_admin bool default false;
    declare v_project_id int default null;
    declare exit handler for sqlexception
    begin
        rollback;
        resignal;
    end;
    declare continue handler for not found set v_server_id = null;

    set v_is_admin = exists (
        select 1
        from iam_user_roles ur
        join iam_roles r on r.pk_roleid = ur.fk_roleid
        where ur.fk_userid = p_user_id
          and lower(r.role_name) in ('admin', 'administrator')
    );

    select id into v_project_id from projects where id = p_project_id for update;

    if v_project_id is null
       or (v_is_admin = false and not exists (
           select 1 from projects where id = p_project_id and user_id = p_user_id
       )) then
        signal sqlstate '45000' set message_text = 'project not found';
    end if;

    if p_name is null or trim(p_name) = '' then
        signal sqlstate '45000' set message_text = 'vm name is required';
    end if;

    select cpu, ram_gb, disk_gb into v_cpu, v_ram_gb, v_disk_gb
    from flavors where id = p_flavor_id and is_active = true;

    if v_cpu is null then
        signal sqlstate '45000' set message_text = 'flavor not found';
    end if;

    select min_disk_gb into v_min_disk_gb
    from images where id = p_image_id and is_active = true;

    if v_min_disk_gb is null then
        signal sqlstate '45000' set message_text = 'image not found';
    end if;

    if v_disk_gb < v_min_disk_gb then
        signal sqlstate '45000' set message_text = 'flavor disk is too small for this image';
    end if;

    if exists (select 1 from project_quotas where project_id = p_project_id) then
        select count(*) into v_vm_count from vms
        where project_id = p_project_id and status not in ('terminated', 'evicted');

        select coalesce(sum(f.cpu), 0), coalesce(sum(f.ram_gb), 0), coalesce(sum(f.disk_gb), 0)
        into v_used_cpu, v_used_ram_gb, v_used_disk_gb
        from vms v join flavors f on f.id = v.flavor_id
        where v.project_id = p_project_id and v.status not in ('terminated', 'evicted');

        if exists (
            select 1 from project_quotas q
            where q.project_id = p_project_id
              and (v_vm_count + 1 > q.max_vms
                or v_used_cpu + v_cpu > q.max_cpu
                or v_used_ram_gb + v_ram_gb > q.max_ram_gb
                or v_used_disk_gb + v_disk_gb > q.max_disk_gb)
        ) then
            signal sqlstate '45000' set message_text = 'project quota exceeded';
        end if;
    end if;

    select s.id into v_server_id
    from servers s
    join racks rk on rk.id = s.rack_id
    join availability_zones z on z.id = rk.availability_zone_id
    where z.region_id = p_region_id
      and z.status = 'active'
      and rk.status = 'active'
      and s.status = 'active'
      and s.total_cpu - s.used_cpu >= v_cpu
      and s.total_ram_gb - s.used_ram_gb >= v_ram_gb
      and s.total_disk_gb - s.used_disk_gb >= v_disk_gb
    order by (s.total_cpu - s.used_cpu), s.id
    limit 1 for update;

    if v_server_id is null then
        signal sqlstate '45000' set message_text = 'no server capacity in this region';
    end if;

    call reserve_server_capacity(v_server_id, v_cpu, v_ram_gb, v_disk_gb);

    insert into vms (project_id, name, flavor_id, image_id, server_id, status)
    values (p_project_id, trim(p_name), p_flavor_id, p_image_id, v_server_id, 'running');

    set p_vm_id = last_insert_id();

    insert into vm_event_logs (vm_id, event_type, old_status, new_status, details)
    values (p_vm_id, 'allocated', null, 'running', 'vm allocated');

end //

create procedure update_vm(
    in p_user_id int,
    in p_vm_id int,
    in p_name varchar(50),
    in p_flavor_id int,
    in p_image_id int,
    in p_region_id int
)
begin
    declare v_project_id int default null;
    declare v_old_server_id int default null;
    declare v_old_flavor_id int default null;
    declare v_old_status varchar(20) default null;
    declare v_cpu int default null;
    declare v_ram_gb int default null;
    declare v_disk_gb int default null;
    declare v_old_cpu int default null;
    declare v_old_ram_gb int default null;
    declare v_old_disk_gb int default null;
    declare v_min_disk_gb int default null;
    declare v_server_id int default null;
    declare v_vm_count int default 0;
    declare v_used_cpu int default 0;
    declare v_used_ram_gb int default 0;
    declare v_used_disk_gb int default 0;
    declare v_is_admin bool default false;
    declare exit handler for sqlexception
    begin
        rollback;
        resignal;
    end;
    declare continue handler for not found set v_server_id = null;

    start transaction;

    set v_is_admin = exists (
        select 1 from iam_user_roles ur
        join iam_roles r on r.pk_roleid = ur.fk_roleid
        where ur.fk_userid = p_user_id
          and lower(r.role_name) in ('admin', 'administrator')
    );

    if not exists (select 1 from vms where id = p_vm_id and status not in ('terminated', 'evicted')) then
        signal sqlstate '45000' set message_text = 'vm not found';
    end if;

    select v.project_id, v.server_id, v.flavor_id, v.status,
           old_f.cpu, old_f.ram_gb, old_f.disk_gb
    into v_project_id, v_old_server_id, v_old_flavor_id, v_old_status,
         v_old_cpu, v_old_ram_gb, v_old_disk_gb
    from vms v join flavors old_f on old_f.id = v.flavor_id
    where v.id = p_vm_id for update;

    if v_is_admin = false and not exists (
        select 1 from projects where id = v_project_id and user_id = p_user_id
    ) then
        signal sqlstate '45000' set message_text = 'permission denied';
    end if;

    if p_name is null or trim(p_name) = '' then
        signal sqlstate '45000' set message_text = 'vm name is required';
    end if;

    select cpu, ram_gb, disk_gb into v_cpu, v_ram_gb, v_disk_gb
    from flavors where id = p_flavor_id and is_active = true;
    if v_cpu is null then
        signal sqlstate '45000' set message_text = 'flavor not found';
    end if;

    select min_disk_gb into v_min_disk_gb
    from images where id = p_image_id and is_active = true;
    if v_min_disk_gb is null then
        signal sqlstate '45000' set message_text = 'image not found';
    end if;
    if v_disk_gb < v_min_disk_gb then
        signal sqlstate '45000' set message_text = 'flavor disk is too small for this image';
    end if;

    if exists (select 1 from project_quotas where project_id = v_project_id) then
        select count(*) into v_vm_count from vms
        where project_id = v_project_id and id <> p_vm_id
          and status not in ('terminated', 'evicted');

        select coalesce(sum(f.cpu), 0), coalesce(sum(f.ram_gb), 0), coalesce(sum(f.disk_gb), 0)
        into v_used_cpu, v_used_ram_gb, v_used_disk_gb
        from vms v join flavors f on f.id = v.flavor_id
        where v.project_id = v_project_id and v.id <> p_vm_id
          and v.status not in ('terminated', 'evicted');

        if exists (
            select 1 from project_quotas q
            where q.project_id = v_project_id
              and (v_vm_count + 1 > q.max_vms
                or v_used_cpu + v_cpu > q.max_cpu
                or v_used_ram_gb + v_ram_gb > q.max_ram_gb
                or v_used_disk_gb + v_disk_gb > q.max_disk_gb)
        ) then
            signal sqlstate '45000' set message_text = 'project quota exceeded';
        end if;
    end if;

    call release_server_capacity(v_old_server_id, v_old_cpu, v_old_ram_gb, v_old_disk_gb);

    select s.id into v_server_id
    from servers s
    join racks rk on rk.id = s.rack_id
    join availability_zones z on z.id = rk.availability_zone_id
    where z.region_id = p_region_id
      and z.status = 'active'
      and rk.status = 'active'
      and s.status = 'active'
      and s.total_cpu - s.used_cpu >= v_cpu
      and s.total_ram_gb - s.used_ram_gb >= v_ram_gb
      and s.total_disk_gb - s.used_disk_gb >= v_disk_gb
    order by (s.total_cpu - s.used_cpu), s.id
    limit 1 for update;

    if v_server_id is null then
        signal sqlstate '45000' set message_text = 'no server capacity in this region';
    end if;

    call reserve_server_capacity(v_server_id, v_cpu, v_ram_gb, v_disk_gb);

    update vms
    set name = trim(p_name), flavor_id = p_flavor_id,
        image_id = p_image_id, server_id = v_server_id
    where id = p_vm_id;

    insert into vm_event_logs (vm_id, event_type, old_status, new_status, details)
    values (p_vm_id, 'updated', v_old_status, v_old_status, 'vm settings updated');

    commit;
end //

create procedure delete_vm(
    in p_user_id int,
    in p_vm_id int
)
begin
    declare v_project_id int default null;
    declare v_server_id int default null;
    declare v_flavor_id int default null;
    declare v_old_status varchar(20) default null;
    declare v_cpu int default null;
    declare v_ram_gb int default null;
    declare v_disk_gb int default null;
    declare v_is_admin bool default false;
    declare exit handler for sqlexception
    begin
        rollback;
        resignal;
    end;
    declare continue handler for not found set v_server_id = null;

    start transaction;

    set v_is_admin = exists (
        select 1 from iam_user_roles ur
        join iam_roles r on r.pk_roleid = ur.fk_roleid
        where ur.fk_userid = p_user_id
          and lower(r.role_name) in ('admin', 'administrator')
    );

    if not exists (select 1 from vms where id = p_vm_id and status not in ('terminated', 'evicted')) then
        signal sqlstate '45000' set message_text = 'vm not found';
    end if;

    select v.project_id, v.server_id, v.flavor_id, v.status,
           f.cpu, f.ram_gb, f.disk_gb
    into v_project_id, v_server_id, v_flavor_id, v_old_status,
         v_cpu, v_ram_gb, v_disk_gb
    from vms v join flavors f on f.id = v.flavor_id
    where v.id = p_vm_id for update;

    if v_is_admin = false and not exists (
        select 1 from projects where id = v_project_id and user_id = p_user_id
    ) then
        signal sqlstate '45000' set message_text = 'permission denied';
    end if;

    call release_server_capacity(v_server_id, v_cpu, v_ram_gb, v_disk_gb);

    update vms
    set status = 'terminated', terminated_at = current_timestamp
    where id = p_vm_id;

    insert into vm_event_logs (vm_id, event_type, old_status, new_status, details)
    values (p_vm_id, 'deleted', v_old_status, 'terminated', 'vm deleted and capacity released');

    commit;
end //

create procedure sp_get_all_vms(in p_user_id int)
begin
    select v.id, v.project_id, p.name as project_name, p.user_id,
           v.name, v.flavor_id, f.name as flavor_name, f.cpu, f.ram_gb, f.disk_gb,
           v.image_id, i.name as image_name, i.os_family, i.os_version,
           v.server_id, s.hostname, r.id as region_id, r.name as region_name,
           v.status, v.created_at, v.updated_at, v.terminated_at
    from vms v
    join projects p on p.id = v.project_id
    join flavors f on f.id = v.flavor_id
    join images i on i.id = v.image_id
    join servers s on s.id = v.server_id
    join racks rk on rk.id = s.rack_id
    join availability_zones z on z.id = rk.availability_zone_id
    join regions r on r.id = z.region_id
    where v.status not in ('terminated', 'evicted')
      and (p.user_id = p_user_id
       or exists (
           select 1 from iam_user_roles ur
           join iam_roles role_row on role_row.pk_roleid = ur.fk_roleid
           where ur.fk_userid = p_user_id
             and lower(role_row.role_name) in ('admin', 'administrator')
       ))
    order by v.created_at desc, v.id desc;
end //

-- Billing lifecycle helpers operate inside the caller's transaction.
create procedure suspend_project_vms(in p_project_id int)
begin
    insert into vm_event_logs (vm_id, event_type, old_status, new_status, details)
    select id, 'suspended', status, 'suspended', 'suspended for overdue billing'
    from vms
    where project_id = p_project_id and status = 'running';

    update vms
    set status = 'suspended'
    where project_id = p_project_id and status = 'running';
end //

create procedure resume_project_vms(in p_project_id int)
begin
    insert into vm_event_logs (vm_id, event_type, old_status, new_status, details)
    select id, 'resumed', status, 'running', 'resumed after billing payment'
    from vms
    where project_id = p_project_id and status = 'suspended';

    update vms
    set status = 'running'
    where project_id = p_project_id and status = 'suspended';
end //

create procedure terminate_project_vms(in p_project_id int)
begin
    declare v_done boolean default false;
    declare v_vm_id int;
    declare v_server_id int;
    declare v_cpu int;
    declare v_ram_gb int;
    declare v_disk_gb int;
    declare v_old_status varchar(20);
    declare vm_cursor cursor for
        select v.id, v.server_id, f.cpu, f.ram_gb, f.disk_gb, v.status
        from vms v
        join flavors f on f.id = v.flavor_id
        where v.project_id = p_project_id
          and v.status not in ('terminated', 'evicted')
        order by v.id
        for update;
    declare continue handler for not found set v_done = true;

    open vm_cursor;
    vm_loop: loop
        fetch vm_cursor into v_vm_id, v_server_id, v_cpu, v_ram_gb, v_disk_gb, v_old_status;
        if v_done then
            leave vm_loop;
        end if;

        call release_server_capacity(v_server_id, v_cpu, v_ram_gb, v_disk_gb);
        update vms
        set status = 'terminated', terminated_at = utc_timestamp()
        where id = v_vm_id;
        insert into vm_event_logs (vm_id, event_type, old_status, new_status, details)
        values (v_vm_id, 'terminated', v_old_status, 'terminated', 'terminated for overdue billing');
    end loop;
    close vm_cursor;
end //

delimiter ;
