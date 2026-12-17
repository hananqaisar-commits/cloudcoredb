-- Add a small, repeatable server inventory after regions, zones, and racks exist.
INSERT INTO servers (
    fk_rack_id, hostname, total_cpu, total_ram_gb, total_disk_gb,
    used_cpu, used_ram_gb, used_disk_gb, status
)
SELECT rk.id,
       CONCAT(SUBSTRING_INDEX(z.name, '-', 1),
              SUBSTRING_INDEX(z.name, 'az', -1), '-', rk.name,
              '-s', LPAD(n.server_no, 2, '0')),
       IF(n.server_no <= 5, 64, 128),
       IF(n.server_no <= 5, 256, 512),
       IF(n.server_no <= 5, 4000, 8000),
       0, 0, 0, 'active'
FROM racks rk
JOIN availability_zones z ON z.id = rk.availability_zone_id
CROSS JOIN (
    SELECT 1 AS server_no UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5
    UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10
) n
WHERE NOT EXISTS (
    SELECT 1 FROM servers s
    WHERE s.hostname = CONCAT(SUBSTRING_INDEX(z.name, '-', 1),
                              SUBSTRING_INDEX(z.name, 'az', -1), '-', rk.name,
                              '-s', LPAD(n.server_no, 2, '0'))
);
