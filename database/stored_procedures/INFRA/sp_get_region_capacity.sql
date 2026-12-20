DROP PROCEDURE IF EXISTS sp_get_region_capacity;

DELIMITER //

CREATE PROCEDURE sp_get_region_capacity()
BEGIN
    SELECT r.id AS region_id, r.name AS region_name,
           COALESCE(SUM(s.used_cpu), 0) AS reserved_cpu,
           COALESCE(SUM(s.total_cpu), 0) AS total_cpu,
           COALESCE(SUM(s.used_ram_gb), 0) AS reserved_ram_gb,
           COALESCE(SUM(s.total_ram_gb), 0) AS total_ram_gb,
           COALESCE(SUM(s.used_disk_gb), 0) AS reserved_disk_gb,
           COALESCE(SUM(s.total_disk_gb), 0) AS total_disk_gb
    FROM regions r
    LEFT JOIN availability_zones z ON z.region_id = r.id
    LEFT JOIN racks rk ON rk.availability_zone_id = z.id
    LEFT JOIN servers s ON s.rack_id = rk.id
    GROUP BY r.id, r.name
    ORDER BY r.name;
END //

DELIMITER ;
