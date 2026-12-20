-- Keep application data outside the schemas exposed by the Supabase Data API.
create schema cloudcoredb;
revoke all on schema cloudcoredb from public;
set local search_path = cloudcoredb, pg_catalog;

create table iam_users (
    pk_user_id int generated always as identity primary key,
    first_name text not null, middle_name text, last_name text not null,
    user_name text not null, password_hashed text not null,
    age int not null check (age > 0), email text not null,
    created_at timestamptz default now()
);
create unique index user_email on iam_users(lower(email));
create unique index username on iam_users(lower(user_name));
create table iam_roles (pk_roleid int primary key, role_name text unique not null);
insert into iam_roles values (1,'User'), (2,'Admin');
create table iam_user_roles (
    fk_userid int references iam_users on delete cascade,
    fk_roleid int references iam_roles,
    created_at timestamptz default now(),
    primary key (fk_userid, fk_roleid)
);
create table iam_sessions (
    token_hash text primary key,
    fk_user_id int not null references iam_users on delete cascade,
    expires_at timestamp not null
);

create table regions (
    id int generated always as identity primary key,
    name text unique not null, country text default 'Pakistan',
    status text default 'active', created_at timestamptz default now()
);
create table availability_zones (
    id int generated always as identity primary key,
    region_id int not null references regions, name text unique not null,
    status text default 'active', created_at timestamptz default now()
);
create table racks (
    id int generated always as identity primary key,
    availability_zone_id int not null references availability_zones,
    name text not null, total_units int default 42,
    status text default 'active', created_at timestamptz default now(),
    unique(availability_zone_id, name)
);
create table servers (
    id int generated always as identity primary key,
    rack_id int not null references racks, hostname text unique not null,
    total_cpu int not null, total_ram_gb int not null, total_disk_gb int not null,
    used_cpu int not null default 0 check (used_cpu between 0 and total_cpu),
    used_ram_gb int not null default 0 check (used_ram_gb between 0 and total_ram_gb),
    used_disk_gb int not null default 0 check (used_disk_gb between 0 and total_disk_gb),
    status text default 'active' check (status in ('active','maintenance','offline')),
    created_at timestamptz default now(), updated_at timestamptz default now()
);
insert into regions(name) values ('Lahore'), ('Islamabad'), ('Karachi');
insert into availability_zones(region_id,name)
select id, prefix || '-az' || n from regions
join (values ('Lahore','lhr'),('Islamabad','isb'),('Karachi','khi')) as codes(name,prefix) using(name)
cross join generate_series(1,2) n;
insert into racks(availability_zone_id,name)
select id, 'r-0' || n from availability_zones cross join generate_series(1,4) n;
insert into servers(rack_id, hostname, total_cpu, total_ram_gb, total_disk_gb)
select k.id, z.name || '-' || k.name || '-s' || lpad(n::text,2,'0'),
       case when n<=5 then 64 else 128 end, case when n<=5 then 256 else 512 end,
       case when n<=5 then 4000 else 8000 end
from racks k join availability_zones z on z.id=k.availability_zone_id cross join generate_series(1,10) n;

create table projects (
    id int generated always as identity primary key,
    user_id int not null references iam_users, name text not null check (trim(name)<>''),
    status text default 'active', created_at timestamptz default now(), unique(user_id,name)
);
create table project_quotas (
    project_id int primary key references projects, max_vms int not null, max_cpu int not null,
    max_ram_gb int not null, max_disk_gb int not null
);
create table flavors (
    id int generated always as identity primary key, name text unique not null,
    cpu int not null, ram_gb int not null, disk_gb int not null, is_active boolean default true
);
create table images (
    id int generated always as identity primary key, name text unique not null,
    os_family text, os_version text, min_disk_gb int not null, is_active boolean default true
);
insert into flavors(name,cpu,ram_gb,disk_gb) values
('small',1,2,20), ('medium',2,4,40), ('large',4,8,80), ('xlarge',8,16,160);
insert into images(name,os_family,os_version,min_disk_gb) values
('Ubuntu 24.04','Ubuntu','24.04',10), ('Debian 12','Debian','12',10), ('Rocky Linux 9','Rocky Linux','9',10);
create table vms (
    id int generated always as identity primary key, project_id int not null references projects,
    name text not null check (trim(name)<>''), flavor_id int not null references flavors,
    image_id int not null references images, server_id int not null references servers,
    status text not null, created_at timestamptz default now(), updated_at timestamptz default now(),
    terminated_at timestamptz
);
create unique index active_vm_name on vms(project_id,lower(name)) where terminated_at is null;
create table vm_event_logs (
    id int generated always as identity primary key, vm_id int not null references vms,
    event_type text not null, old_status text, new_status text not null, created_at timestamptz default now()
);
create table volumes (
    id int generated always as identity primary key, project_id int not null references projects,
    name text not null, size_gb int not null, volume_type text, status text, created_at timestamptz default now()
);
