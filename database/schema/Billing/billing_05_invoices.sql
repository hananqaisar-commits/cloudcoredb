USE luckyshrub_db;

CREATE TABLE invoices (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT NOT NULL,
    period_start_date DATE,
    period_end_date DATE,
    subtotal_amount DECIMAL(12, 2),
    discount_amount DECIMAL(12, 2) DEFAULT 0,
    tax_amount DECIMAL(12, 2) DEFAULT 0,
    total_amount DECIMAL(12, 2),
    status VARCHAR(10) DEFAULT 'unpaid',
    issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    due_date DATE,
    paid_at TIMESTAMP NULL,
    CONSTRAINT fk_invoices_project_id FOREIGN KEY (project_id) REFERENCES projects (id),
    CONSTRAINT uq_invoices_project_id_period_start_date UNIQUE (project_id, period_start_date),
    CONSTRAINT ck_invoices_total_amount CHECK (
        total_amount = subtotal_amount - discount_amount + tax_amount
    ),
    CONSTRAINT ck_invoices_status CHECK (status IN ('unpaid', 'paid', 'overdue')),
    INDEX ix_invoices_status_due_date (status, due_date)
);
