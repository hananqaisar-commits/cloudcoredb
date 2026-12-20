drop procedure if exists sp_get_recent_activity;

delimiter //
create procedure sp_get_recent_activity()
begin
    select e.created_at, e.event_type, v.name as vm_name,
           r.name as region, e.new_status
    from vm_event_logs e
    join vms v on v.id = e.vm_id
    join servers s on s.id = v.server_id
    join racks k on k.id = s.rack_id
    join availability_zones z on z.id = k.availability_zone_id
    join regions r on r.id = z.region_id
    order by e.created_at desc, e.id desc;
end //
delimiter ;
