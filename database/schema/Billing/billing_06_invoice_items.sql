USE luckyshrub_db;

CREATE TABLE invoice_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT NOT NULL,
    vm_id INT,
    volume_id INT,
    description VARCHAR(100),
    quantity DECIMAL(12, 2),
    unit_price DECIMAL(10, 4),
    gross_amount DECIMAL(12, 2),
    discount_amount DECIMAL(12, 2) DEFAULT 0,
    tax_percent DECIMAL(5, 2),
    tax_amount DECIMAL(12, 2) DEFAULT 0,
    line_amount DECIMAL(12, 2),
    CONSTRAINT fk_invoice_items_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices (id),
    CONSTRAINT fk_invoice_items_vm_id FOREIGN KEY (vm_id) REFERENCES vms (id),
    CONSTRAINT fk_invoice_items_volume_id FOREIGN KEY (volume_id) REFERENCES volumes (id),
    CONSTRAINT ck_invoice_items_target CHECK (
        (
            vm_id IS NOT NULL
            AND volume_id IS NULL
        )
        OR (
            vm_id IS NULL
            AND volume_id IS NOT NULL
        )
    ),
    CONSTRAINT ck_invoice_items_line_amount CHECK (
        line_amount = gross_amount - discount_amount + tax_amount
    )
);
