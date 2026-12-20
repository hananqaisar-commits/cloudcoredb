create view server_regions as
select s.id as server_id, r.id as region_id, r.name as region_name,
       r.status='active' and z.status='active' and k.status='active' as available
from servers s join racks k on k.id=s.rack_id
join availability_zones z on z.id=k.availability_zone_id
join regions r on r.id=z.region_id;

create function sp_count_servers() returns bigint language sql stable
return (select count(*) from servers);

create function sp_get_region_capacity()
returns table(region_id int,region_name text,reserved_cpu bigint,total_cpu bigint,
              reserved_ram_gb bigint,total_ram_gb bigint,reserved_disk_gb bigint,total_disk_gb bigint)
language sql stable
begin atomic
    select r.id,r.name,coalesce(sum(s.used_cpu),0),coalesce(sum(s.total_cpu),0),
           coalesce(sum(s.used_ram_gb),0),coalesce(sum(s.total_ram_gb),0),
           coalesce(sum(s.used_disk_gb),0),coalesce(sum(s.total_disk_gb),0)
    from regions r left join server_regions sr on r.id=sr.region_id
    left join servers s on s.id=sr.server_id group by r.id order by r.name;
end;

create function set_server_status(sid int,new_status text) returns void language sql
begin atomic
    update servers set status=new_status,updated_at=now() where id=sid;
end;

create function reserve_server_capacity(sid int,cores int,ram int,disk int)
returns void language plpgsql as $body$
begin
    update servers set used_cpu=used_cpu+cores,used_ram_gb=used_ram_gb+ram,
        used_disk_gb=used_disk_gb+disk,updated_at=now()
    where id=sid and status='active' and used_cpu+cores<=total_cpu
        and used_ram_gb+ram<=total_ram_gb and used_disk_gb+disk<=total_disk_gb;
    if not found then raise exception 'NO_CAPACITY'; end if;
end
$body$;

create function release_server_capacity(sid int,cores int,ram int,disk int)
returns void language sql
begin atomic
    update servers set used_cpu=used_cpu-cores,used_ram_gb=used_ram_gb-ram,
        used_disk_gb=used_disk_gb-disk,updated_at=now() where id=sid;
end;

create function sp_create_project(uid int,project_name text) returns int language sql
begin atomic
    insert into projects(user_id,name) values(uid,trim(project_name)) returning id;
end;

create function sp_get_projects(uid int) returns setof projects language sql stable
begin atomic
    select * from projects where user_id=uid or is_admin(uid) order by name;
end;

create function sp_get_all_volumes(uid int) returns table(volume_id int,project_id int,
    project_name text,volume_name text,size_gb int,volume_type text,status text,created_at timestamptz)
language sql stable
begin atomic
    select v.id,v.project_id,p.name,v.name,v.size_gb,v.volume_type,v.status,v.created_at
    from volumes v join projects p on p.id=v.project_id
    where p.user_id=uid or is_admin(uid) order by v.id desc;
end;

create view vm_details as
select v.id,v.project_id,p.name as project_name,p.user_id,v.name,v.flavor_id,
       f.name as flavor_name,f.cpu,f.ram_gb,f.disk_gb,v.image_id,i.name as image_name,
       i.os_family,i.os_version,v.server_id,s.hostname,sr.region_id,sr.region_name,
       v.status,v.created_at,v.updated_at,v.terminated_at
from vms v join projects p on p.id=v.project_id join flavors f on f.id=v.flavor_id
join images i on i.id=v.image_id join servers s on s.id=v.server_id
join server_regions sr on sr.server_id=s.id;

create function sp_get_all_vms(uid int) returns setof vm_details language sql stable
begin atomic
    select * from vm_details where terminated_at is null and (user_id=uid or is_admin(uid))
    order by id desc;
end;

create function sp_get_recent_activity() returns table(created_at timestamptz,event_type text,
    vm_name text,region text,new_status text) language sql stable
begin atomic
    select e.created_at,e.event_type,v.name,v.region_name,e.new_status
    from vm_event_logs e join vm_details v on v.id=e.vm_id order by e.created_at desc,e.id desc;
end;

-- Serialize allocations within a project so concurrent requests cannot exceed quotas.
create function place_vm(uid int,pid int,fid int,img int,rid int,previous_id int)
returns int language plpgsql as $body$
declare
    f flavors;
    q project_quotas;
    sid int;
begin
    perform 1 from projects where id=pid and status='active' and (user_id=uid or is_admin(uid)) for update;
    if not found then raise exception 'PERMISSION_DENIED'; end if;
    select * into f from flavors where id=fid and is_active;
    if not found then raise exception 'INVALID_FLAVOR'; end if;
    perform 1 from images where id=img and is_active and min_disk_gb<=f.disk_gb;
    if not found then raise exception 'INVALID_IMAGE'; end if;

    select * into q from project_quotas where project_id=pid;
    if found and exists (
        select 1 from vm_details v where v.project_id=pid and v.terminated_at is null
        and v.id is distinct from previous_id
        having count(*)+1 > q.max_vms or coalesce(sum(v.cpu),0)+f.cpu > q.max_cpu
            or coalesce(sum(v.ram_gb),0)+f.ram_gb > q.max_ram_gb
            or coalesce(sum(v.disk_gb),0)+f.disk_gb > q.max_disk_gb
    ) then raise exception 'QUOTA_EXCEEDED'; end if;

    select s.id into sid from servers s join server_regions sr on sr.server_id=s.id
    where sr.region_id=rid and sr.available and s.status='active'
      and s.used_cpu+f.cpu<=s.total_cpu and s.used_ram_gb+f.ram_gb<=s.total_ram_gb
      and s.used_disk_gb+f.disk_gb<=s.total_disk_gb
    order by s.used_cpu,s.id limit 1 for update of s;
    if not found then raise exception 'NO_CAPACITY'; end if;
    perform reserve_server_capacity(sid,f.cpu,f.ram_gb,f.disk_gb);
    return sid;
end
$body$;

create function allocate_vm(uid int,pid int,vm_name text,fid int,img int,rid int)
returns int language plpgsql as $body$
declare sid int; vid int;
begin
    sid := place_vm(uid,pid,fid,img,rid,null);
    insert into vms(project_id,name,flavor_id,image_id,server_id,status)
    values(pid,trim(vm_name),fid,img,sid,'running') returning id into vid;
    insert into vm_event_logs(vm_id,event_type,new_status) values(vid,'allocated','running');
    return vid;
end
$body$;

create function release_vm(uid int,vid int) returns vms language plpgsql as $body$
declare v vms; f flavors;
begin
    select * into v from vms where id=vid and terminated_at is null for update;
    if not found then raise exception 'VM NOT FOUND'; end if;
    perform 1 from projects where id=v.project_id and (user_id=uid or is_admin(uid)) for update;
    if not found then raise exception 'PERMISSION_DENIED'; end if;
    select * into f from flavors where id=v.flavor_id;
    perform release_server_capacity(v.server_id,f.cpu,f.ram_gb,f.disk_gb);
    return v;
end
$body$;

create function update_vm(uid int,vid int,vm_name text,fid int,img int,rid int)
returns void language plpgsql as $body$
declare v vms; sid int;
begin
    v := release_vm(uid,vid);
    sid := place_vm(uid,v.project_id,fid,img,rid,vid);
    update vms set name=trim(vm_name),flavor_id=fid,image_id=img,server_id=sid,updated_at=now()
    where id=vid;
    insert into vm_event_logs(vm_id,event_type,old_status,new_status) values(vid,'updated',v.status,v.status);
end
$body$;

create function delete_vm(uid int,vid int) returns void language plpgsql as $body$
declare v vms;
begin
    v := release_vm(uid,vid);
    update vms set status='terminated',terminated_at=now(),updated_at=now() where id=vid;
    insert into vm_event_logs(vm_id,event_type,old_status,new_status) values(vid,'deleted',v.status,'terminated');
end
$body$;
