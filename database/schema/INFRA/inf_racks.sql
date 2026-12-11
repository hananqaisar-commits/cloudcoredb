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

INSERT INTO
    racks (availability_zone_id, name)
VALUES
    (1, 'r-01'),
    (1, 'r-02'),
    (1, 'r-03'),
    (1, 'r-04'),
    (2, 'r-01'),
    (2, 'r-02'),
    (2, 'r-03'),
    (2, 'r-04'),
    (3, 'r-01'),
    (3, 'r-02'),
    (3, 'r-03'),
    (3, 'r-04'),
    (4, 'r-01'),
    (4, 'r-02'),
    (4, 'r-03'),
    (4, 'r-04'),
    (5, 'r-01'),
    (5, 'r-02'),
    (5, 'r-03'),
    (5, 'r-04'),
    (6, 'r-01'),
    (6, 'r-02'),
    (6, 'r-03'),
    (6, 'r-04');