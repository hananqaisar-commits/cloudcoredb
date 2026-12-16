USE luckyshrub_db;

CREATE TABLE usage_log (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    vm_id INT,
    volume_id INT,
    item_type VARCHAR(10),
    hour_start_at TIMESTAMP NOT NULL,
    quantity DECIMAL(12, 2),
    unit_price DECIMAL(10, 4),
    amount DECIMAL(16, 4),
    invoice_id INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usage_log_project_id FOREIGN KEY (project_id) REFERENCES projects (id),
    CONSTRAINT fk_usage_log_vm_id FOREIGN KEY (vm_id) REFERENCES vms (id),
    CONSTRAINT fk_usage_log_volume_id FOREIGN KEY (volume_id) REFERENCES volumes (id),
    CONSTRAINT fk_usage_log_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices (id),
    CONSTRAINT uq_usage_log_vm_id_hour_start_at UNIQUE (vm_id, hour_start_at),
    CONSTRAINT uq_usage_log_volume_id_hour_start_at UNIQUE (volume_id, hour_start_at),
    INDEX ix_usage_log_project_id_invoice_id (project_id, invoice_id)
);
