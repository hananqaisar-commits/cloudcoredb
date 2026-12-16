CREATE DATABASE IF NOT EXISTS dataBaseProject;
USE dataBaseProject;

create table login_attempted_emails (
    pk_attempt_id int primary key,
    attempted_emails varchar(46)
);

create table login_attempts(
pk_attempt_id int,
user_id int,
date_time datetime
);
alter table login_attempts 
add primary key (pk_attempt_id);

alter table login_attempted_emails add constraint fk_login_attempted_emails foreign key (pk_attempt_id) references login_attempts (pk_attempt_id);

-- ==== --

create table iam_roles (pk_roleid int primary key, role_name varchar(32));


create table iam_users (
    pk_user_id int,
    first_name varchar(26) not null,
    middle_name varchar(26), -- optional middle name
    last_name varchar(26) not null,
    user_name varchar(40) not null,
    age int not null, -- calculated fromm the entered DOB
    email varchar(34) not null,
    password_hashed varchar(180) not null,
    created_at datetime not null, -- store time of creation
    constraint pk_users primary key (pk_user_id),
    constraint unique_email unique (email),
    constraint check_email check (email like '%@%')
);

create table iam_user_roles (
    fk_userid int not null,
    fk_roleid int not null,
    constraint pk_user_roles primary key (fk_userid, fk_roleid),
    constraint fk_userid foreign key (fk_userid) references iam_users (pk_user_id) on delete cascade on update cascade,
    constraint fk_iam_users_roleid foreign key (fk_roleid) references iam_roles (pk_roleid) on delete cascade on update cascade
);

create table iam_sessions (
    pk_session_id int auto_increment,
    fk_user_id int not null,
    created_at datetime not null,
    constraint pk_sessions primary key (pk_session_id),
    constraint fk_sessions_user foreign key (fk_user_id) references iam_users (pk_user_id) on delete cascade on update cascade
);


create table iam_users_address (
    pk_user_id int primary key,
    house_no varchar(30),
    street_no varchar(20),
    floor_no varchar(20),
    zipcode int ,
    city varchar(100)
);
alter table iam_users_address 
add constraint fk_iam_users_address
foreign key (pk_user_id)
references iam_users(pk_user_id)
on delete cascade
on update cascade;





-- ===INFRA== --


create table regions (
    id int auto_increment,
    name varchar(50) not null,
    country varchar(50) not null default 'Pakistan',
    status varchar(10) not null default 'active',
    created_at timestamp not null default CURRENT_TIMESTAMP,
    constraint pk_reg primary key (id),
    constraint unq_reg unique (name),
    constraint ck_reg_status check (status in ('active', 'inactive'))
);





create table availability_zones (
    id int auto_increment,
    region_id int not null,
    name varchar(20) not null,
    status varchar(10) not null,
    created_at timestamp not null default current_timestamp,
    constraint pk_availability_zones primary key (id),
    constraint fk_rg_zone foreign key (region_id) references regions (id),
    constraint unq_av_zone_rgn_id unique (region_id, name),
    constraint ck_av_zone check (status in ('active', 'inactive'))
);



CREATE TABLE racks (
    id int AUTO_INCREMENT,
    availability_zone_id int NOT NULL,
    name VARCHAR(20) NOT NULL,
    total_units int NOT NULL DEFAULT 42,
    status VARCHAR(10) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_racks PRIMARY KEY (id),
    CONSTRAINT fk_racks_availability_zone_id foreign key (availability_zone_id) REFERENCES availability_zones (id) ON DELETE RESTRICT,
    CONSTRAINT uq_racks_availability_zone_id_name UNIQUE (availability_zone_id, name),
    CONSTRAINT ck_racks_total_units CHECK (total_units > 0),
    CONSTRAINT ck_racks_status CHECK (status IN ('active', 'inactive'))
);





CREATE TABLE servers (
    id int AUTO_INCREMENT,
    fk_rack_id int NOT NULL,
    hostname VARCHAR(50) NOT NULL,
    total_cpu int NOT NULL,
    total_ram_gb int NOT NULL,
    total_disk_gb int NOT NULL,
    used_cpu int NOT NULL DEFAULT 0,
    used_ram_gb int NOT NULL DEFAULT 0,
    used_disk_gb int NOT NULL DEFAULT 0,
    status VARCHAR(15) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_servers PRIMARY KEY (id),
    CONSTRAINT fk_servers_rack_id FOREIGN KEY (fk_rack_id) REFERENCES racks (id) ON DELETE RESTRICT,
    CONSTRAINT uq_servers_hostname UNIQUE (hostname),
    CONSTRAINT ck_servers_total_cpu CHECK (total_cpu > 0),
    CONSTRAINT ck_servers_total_ram_gb CHECK (total_ram_gb > 0),
    CONSTRAINT ck_servers_total_disk_gb CHECK (total_disk_gb > 0),
    CONSTRAINT ck_servers_used_cpu CHECK (
        used_cpu >= 0
        AND used_cpu <= total_cpu
    ),
    CONSTRAINT ck_servers_used_ram_gb CHECK (
        used_ram_gb >= 0
        AND used_ram_gb <= total_ram_gb
    ),
    CONSTRAINT ck_servers_used_disk_gb CHECK (
        used_disk_gb >= 0
        AND used_disk_gb <= total_disk_gb
    ),
    CONSTRAINT ck_servers_status CHECK (status IN ('active', 'maintenance', 'offline')),
    INDEX ix_servers_rack_id (fk_rack_id),
    INDEX ix_servers_status (status)
);













-- ==Resources=----


create table flavors (
    id int auto_increment primary key,
    name varchar(30) not null unique,
    cpu int not null,
    ram_gb int not null,
    disk_gb int not null,
    is_active bool default true,
    created_at timestamp default current_timestamp -- by default current time
);

create table images (
    id int auto_increment primary key,
    name varchar(50) not null unique,
    os_family varchar(20),
    os_version varchar(20),
    min_disk_gb int,
    is_active boolean default true,
    created_at timestamp default current_timestamp
);




create table projects (
    id int auto_increment primary key,
    user_id int not null,
    name varchar(50) not null,
    status varchar(20) default 'active',
    created_at timestamp default current_timestamp,
    updated_at timestamp default current_timestamp on update current_timestamp,
    constraint fk_projects_user_id foreign key (user_id) references iam_users (pk_user_id),
    constraint uq_projects_user_id_name unique (user_id, name) -- to make sure that 1 user cannit create multiple same name orojects
);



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
    constraint ck_max_vms check (max_vms > 0),
    constraint ck_max_cpu check (max_cpu > 0),
    constraint ck_max_ram_gb check (max_ram_gb > 0),
    constraint ck_max_disk_gb check (max_disk_gb > 0)
);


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



-- ==Billing= --


CREATE TABLE pricing (
    id INT AUTO_INCREMENT PRIMARY KEY,
    item_type VARCHAR(10),
    flavor_id INT,
    volume_type VARCHAR(10),
    region_id INT NOT NULL,
    purchase_type VARCHAR(10),
    price_per_hour DECIMAL(10,4),
    valid_from_date DATE NOT NULL,
    valid_to_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pricing_flavor_id FOREIGN KEY (flavor_id) REFERENCES flavors(id),
    CONSTRAINT fk_pricing_region_id FOREIGN KEY (region_id) REFERENCES regions(id),
    CONSTRAINT ck_pricing_item_type CHECK (item_type IN ('vm', 'volume')),
    CONSTRAINT ck_pricing_item_columns CHECK (
        (item_type = 'vm' AND flavor_id IS NOT NULL AND purchase_type IS NOT NULL)
        OR (item_type = 'volume' AND volume_type IS NOT NULL)
    ),
    CONSTRAINT ck_pricing_price_per_hour CHECK (price_per_hour > 0)
);

CREATE TABLE tax_rates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    region_id INT NOT NULL,
    name VARCHAR(50),
    percent DECIMAL(5,2),
    valid_from_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tax_rates_region_id FOREIGN KEY (region_id) REFERENCES regions(id),
    CONSTRAINT ck_tax_rates_percent CHECK (percent BETWEEN 0 AND 100),
    CONSTRAINT uq_tax_rates_region_id_valid_from_date UNIQUE (region_id, valid_from_date)
);




CREATE TABLE payment_methods (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    method_type VARCHAR(20),
    last_four CHAR(4) NOT NULL,
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payment_methods_user_id FOREIGN KEY (user_id) REFERENCES iam_users(pk_user_id),
    CONSTRAINT ck_payment_methods_method_type CHECK (method_type IN ('card', 'bank_transfer', 'wallet'))
);






CREATE TABLE coupons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(30) NOT NULL,
    discount_percent INT,
    expires_date DATE NOT NULL,
    max_uses INT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_coupons_code UNIQUE (code),
    CONSTRAINT ck_coupons_discount_percent CHECK (discount_percent BETWEEN 1 AND 100),
    CONSTRAINT ck_coupons_max_uses CHECK (max_uses > 0)
);




CREATE TABLE invoices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    period_start_date DATE,
    period_end_date DATE,
    subtotal_amount DECIMAL(12,2),
    discount_amount DECIMAL(12,2) DEFAULT 0,
    tax_amount DECIMAL(12,2) DEFAULT 0,
    total_amount DECIMAL(12,2),
    status VARCHAR(10) DEFAULT 'unpaid',
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    due_date DATE,
    paid_at TIMESTAMP NULL,
    CONSTRAINT fk_invoices_project_id FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT uq_invoices_project_id_period_start_date UNIQUE (project_id, period_start_date),
    CONSTRAINT ck_invoices_total_amount CHECK (total_amount = subtotal_amount - discount_amount + tax_amount),
    CONSTRAINT ck_invoices_status CHECK (status IN ('unpaid', 'paid', 'overdue')),
    INDEX ix_invoices_status_due_date (status, due_date)
);


CREATE TABLE invoice_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT NOT NULL,
    vm_id INT,
    volume_id INT,
    description VARCHAR(100),
    quantity DECIMAL(12,2),
    unit_price DECIMAL(10,4),
    gross_amount DECIMAL(12,2),
    discount_amount DECIMAL(12,2) DEFAULT 0,
    tax_percent DECIMAL(5,2),
    tax_amount DECIMAL(12,2) DEFAULT 0,
    line_amount DECIMAL(12,2),
    CONSTRAINT fk_invoice_items_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices(id),
    CONSTRAINT fk_invoice_items_vm_id FOREIGN KEY (vm_id) REFERENCES vms(id),
    CONSTRAINT fk_invoice_items_volume_id FOREIGN KEY (volume_id) REFERENCES vm_event_logs(id),
    CONSTRAINT ck_invoice_items_target CHECK (
        (vm_id IS NOT NULL AND volume_id IS NULL)
        OR (vm_id IS NULL AND volume_id IS NOT NULL)
    ),
    CONSTRAINT ck_invoice_items_line_amount CHECK (line_amount = gross_amount - discount_amount + tax_amount)
);



CREATE TABLE usage_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    vm_id INT,
    volume_id INT,
    item_type VARCHAR(10),
    hour_start_at TIMESTAMP NOT NULL,
    quantity DECIMAL(12,2),
    unit_price DECIMAL(10,4),
    amount DECIMAL(16,4),
    invoice_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usage_log_project_id FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT fk_usage_log_vm_id FOREIGN KEY (vm_id) REFERENCES vms(id),
    CONSTRAINT fk_usage_log_volume_id FOREIGN KEY (volume_id) REFERENCES vm_event_logs(id),
    CONSTRAINT fk_usage_log_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices(id),
    CONSTRAINT uq_usage_log_vm_id_hour_start_at UNIQUE (vm_id, hour_start_at),
    CONSTRAINT uq_usage_log_volume_id_hour_start_at UNIQUE (volume_id, hour_start_at),
    INDEX ix_usage_log_project_id_invoice_id (project_id, invoice_id)
);




CREATE TABLE payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT NOT NULL,
    payment_method_id INT NOT NULL,
    amount DECIMAL(12,2),
    status VARCHAR(10),
    failure_reason VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payments_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices(id),
    CONSTRAINT fk_payments_payment_method_id FOREIGN KEY (payment_method_id) REFERENCES payment_methods(id),
    CONSTRAINT ck_payments_amount CHECK (amount > 0),
    CONSTRAINT ck_payments_status CHECK (status IN ('success', 'failed'))
);


CREATE TABLE coupon_redemptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coupon_id INT NOT NULL,
    user_id INT NOT NULL,
    project_id INT NOT NULL,
    invoice_id INT,
    redeemed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_coupon_redemptions_coupon_id FOREIGN KEY (coupon_id) REFERENCES coupons(id),
    CONSTRAINT fk_coupon_redemptions_user_id FOREIGN KEY (user_id) REFERENCES iam_users(pk_user_id),
    CONSTRAINT fk_coupon_redemptions_project_id FOREIGN KEY (project_id) REFERENCES projects(id),
    CONSTRAINT fk_coupon_redemptions_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices(id),
    CONSTRAINT uq_coupon_redemptions_coupon_id_user_id UNIQUE (coupon_id, user_id)
);


CREATE TABLE alert_thresholds (
    id              INT NOT NULL AUTO_INCREMENT,
    resource_type   VARCHAR(10) NOT NULL,
    warning_percent INT NOT NULL,
    critical_percent INT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_alert_thresholds PRIMARY KEY (id),
    CONSTRAINT uq_alert_thresholds_resource_type UNIQUE (resource_type),
    CONSTRAINT ck_alert_thresholds_resource_type CHECK (resource_type IN ('cpu', 'ram', 'disk')),
    CONSTRAINT ck_alert_thresholds_percent CHECK (
        warning_percent BETWEEN 1 AND 100
        AND critical_percent BETWEEN 1 AND 100
        AND critical_percent > warning_percent
    )
);

CREATE TABLE alerts (
    id            INT NOT NULL AUTO_INCREMENT,
    server_id     INT NOT NULL,
    resource_type VARCHAR(10) NOT NULL,
    usage_percent DECIMAL(5,2) NOT NULL,
    severity      VARCHAR(10) NOT NULL,
    status        VARCHAR(10) NOT NULL DEFAULT 'open',
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at   TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT pk_alerts PRIMARY KEY (id),
    CONSTRAINT fk_alerts_server_id FOREIGN KEY (server_id) REFERENCES servers (id),
    CONSTRAINT ck_alerts_resource_type CHECK (resource_type IN ('cpu', 'ram', 'disk')),
    CONSTRAINT ck_alerts_severity CHECK (severity IN ('warning', 'critical')),
    CONSTRAINT ck_alerts_status CHECK (status IN ('open', 'resolved')),
    CONSTRAINT ck_alerts_resolved_at CHECK (
        (status = 'open' AND resolved_at IS NULL)
        OR (status = 'resolved' AND resolved_at IS NOT NULL)
    ),
    INDEX ix_alerts_server_id_status (server_id, status)
);

CREATE TABLE notifications (
    id         INT NOT NULL AUTO_INCREMENT,
    alert_id   INT NOT NULL,
    user_id    INT NOT NULL,
    message    VARCHAR(255) NOT NULL,
    is_read    TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notifications PRIMARY KEY (id),
    CONSTRAINT fk_notifications_alert_id FOREIGN KEY (alert_id) REFERENCES alerts (id),
    CONSTRAINT fk_notifications_user_id  FOREIGN KEY (user_id)  REFERENCES iam_users (pk_user_id)
);
