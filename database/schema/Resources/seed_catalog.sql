INSERT INTO flavors (name, cpu, ram_gb, disk_gb, is_active)
VALUES
    ('small', 1, 2, 20, TRUE),
    ('medium', 2, 4, 40, TRUE),
    ('large', 4, 8, 80, TRUE),
    ('xlarge', 8, 16, 160, TRUE)
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO images (name, os_family, os_version, min_disk_gb, is_active)
VALUES
    ('Ubuntu 24.04', 'Ubuntu', '24.04', 10, TRUE),
    ('Debian 12', 'Debian', '12', 10, TRUE),
    ('Rocky Linux 9', 'Rocky Linux', '9', 10, TRUE)
ON DUPLICATE KEY UPDATE name = VALUES(name);
