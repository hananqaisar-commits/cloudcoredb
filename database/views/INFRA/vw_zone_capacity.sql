CREATE VIEW vw_zone_capacity AS
SELECT
    'availability_zone' AS scope_type,
    r.id AS region_id,
    r.name AS region_name,
    az.id AS availability_zone_id,
    az.name AS zone_name,
    COALESCE(SUM(s.total_cpu), 0) AS total_cpu,
    COALESCE(SUM(s.used_cpu), 0) AS used_cpu,
    COALESCE(SUM(s.total_cpu - s.used_cpu), 0) AS free_cpu,
    COALESCE(SUM(s.total_ram_gb), 0) AS total_ram_gb,
    COALESCE(SUM(s.used_ram_gb), 0) AS used_ram_gb,
    COALESCE(SUM(s.total_ram_gb - s.used_ram_gb), 0) AS free_ram_gb,
    COALESCE(SUM(s.total_disk_gb), 0) AS total_disk_gb,
    COALESCE(SUM(s.used_disk_gb), 0) AS used_disk_gb,
    COALESCE(SUM(s.total_disk_gb - s.used_disk_gb), 0) AS free_disk_gb
FROM
    regions r
    JOIN availability_zones az ON r.id = az.region_id
    LEFT JOIN racks rk ON az.id = rk.availability_zone_id
    LEFT JOIN servers s ON rk.id = s.rack_id
GROUP BY
    r.id,
    r.name,
    az.id,
    az.name
UNION ALL
SELECT
    'region' AS scope_type,
    r.id AS region_id,
    r.name AS region_name,
    NULL AS availability_zone_id,
    NULL AS zone_name,
    COALESCE(SUM(s.total_cpu), 0) AS total_cpu,
    COALESCE(SUM(s.used_cpu), 0) AS used_cpu,
    COALESCE(SUM(s.total_cpu - s.used_cpu), 0) AS free_cpu,
    COALESCE(SUM(s.total_ram_gb), 0) AS total_ram_gb,
    COALESCE(SUM(s.used_ram_gb), 0) AS used_ram_gb,
    COALESCE(SUM(s.total_ram_gb - s.used_ram_gb), 0) AS free_ram_gb,
    COALESCE(SUM(s.total_disk_gb), 0) AS total_disk_gb,
    COALESCE(SUM(s.used_disk_gb), 0) AS used_disk_gb,
    COALESCE(SUM(s.total_disk_gb - s.used_disk_gb), 0) AS free_disk_gb
FROM
    regions r
    LEFT JOIN availability_zones az ON r.id = az.region_id
    LEFT JOIN racks rk ON az.id = rk.availability_zone_id
    LEFT JOIN servers s ON rk.id = s.rack_id
GROUP BY
    r.id,
    r.name;