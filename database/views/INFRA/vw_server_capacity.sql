CREATE VIEW vw_server_capacity AS
SELECT
    s.id AS server_id,
    s.hostname,
    r.name AS region_name,
    az.name AS zone_name,
    s.status,
    (s.total_cpu - s.used_cpu) AS free_cpu,
    (s.total_ram_gb - s.used_ram_gb) AS free_ram_gb,
    (s.total_disk_gb - s.used_disk_gb) AS free_disk_gb,
    round((s.used_cpu / s.total_cpu) * 100, 2) AS cpu_usage_percent,
    round((s.used_ram_gb / s.total_ram_gb) * 100, 2) AS ram_usage_percent,
    round((s.used_disk_gb / s.total_disk_gb) * 100, 2) AS disk_usage_percent
FROM
    servers s
    JOIN racks rk ON s.rack_id = rk.id
    JOIN availability_zones az ON rk.availability_zone_id = az.id
    JOIN regions r ON az.region_id = r.id;

SELECT
    *
FROM
    vw_server_capacity;