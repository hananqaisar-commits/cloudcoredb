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

INSERT INTO
    availability_zones (region_id, name, status)
VALUES
    (
        (
            SELECT
                id
            FROM
                regions
            WHERE
                name = 'Lahore'
        ),
        'lhr-az1',
        'active'
    ),
    (
        (
            SELECT
                id
            FROM
                regions
            WHERE
                name = 'Lahore'
        ),
        'lhr-az2',
        'active'
    ),
    (
        (
            SELECT
                id
            FROM
                regions
            WHERE
                name = 'Islamabad'
        ),
        'isb-az1',
        'active'
    ),
    (
        (
            SELECT
                id
            FROM
                regions
            WHERE
                name = 'Islamabad'
        ),
        'isb-az2',
        'active'
    ),
    (
        (
            SELECT
                id
            FROM
                regions
            WHERE
                name = 'Karachi'
        ),
        'khi-az1',
        'active'
    ),
    (
        (
            SELECT
                id
            FROM
                regions
            WHERE
                name = 'Karachi'
        ),
        'khi-az2',
        'active'
    );