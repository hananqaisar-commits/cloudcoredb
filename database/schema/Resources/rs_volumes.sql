USE luckyshrub_db;

CREATE TABLE volumes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    name VARCHAR(50) NOT NULL,
    size_gb INT NOT NULL,
    volume_type VARCHAR(10) NOT NULL DEFAULT 'standard',
    status VARCHAR(15) NOT NULL DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_volumes_project_id FOREIGN KEY (project_id) REFERENCES projects (id)
);
