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
