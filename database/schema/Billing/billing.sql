use cloudcoredb;

CREATE TABLE pricing (
    id INT AUTO_INCREMENT PRIMARY KEY,
    item_type VARCHAR(10),
    flavor_id INT,
    volume_type VARCHAR(10),
    region_id INT NOT NULL,
    purchase_type VARCHAR(10),
    price_per_hour DECIMAL(10, 4),
    valid_from_date DATE NOT NULL,
    valid_to_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pricing_flavor_id FOREIGN KEY (flavor_id) REFERENCES flavors (id),
    CONSTRAINT fk_pricing_region_id FOREIGN KEY (region_id) REFERENCES regions (id),
    CONSTRAINT ck_pricing_item_type CHECK (item_type IN ('vm', 'volume')),
    CONSTRAINT ck_pricing_item_columns CHECK (
        (
            item_type = 'vm'
            AND flavor_id IS NOT NULL
            AND purchase_type IS NOT NULL
        )
        OR (
            item_type = 'volume'
            AND volume_type IS NOT NULL
        )
    ),
    CONSTRAINT ck_pricing_price_per_hour CHECK (price_per_hour > 0)
);

CREATE TABLE tax_rates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    region_id INT NOT NULL,
    name VARCHAR(50),
    percent DECIMAL(5, 2),
    valid_from_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tax_rates_region_id FOREIGN KEY (region_id) REFERENCES regions (id),
    CONSTRAINT ck_tax_rates_percent CHECK (percent BETWEEN 0 AND 100),
    CONSTRAINT uq_tax_rates_region_id_valid_from_date UNIQUE (region_id, valid_from_date)
);

CREATE TABLE payment_methods (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    method_type VARCHAR(20),
    last_four CHAR(4) NOT NULL,
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payment_methods_user_id FOREIGN KEY (user_id) REFERENCES iam_users (pk_user_id),
    CONSTRAINT ck_payment_methods_method_type CHECK (
        method_type IN ('card', 'bank_transfer', 'wallet')
    )
);

CREATE TABLE coupons (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(30) NOT NULL,
    discount_percent INT,
    expires_date DATE NOT NULL,
    max_uses INT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_coupons_code UNIQUE (code),
    CONSTRAINT ck_coupons_discount_percent CHECK (discount_percent BETWEEN 1 AND 100),
    CONSTRAINT ck_coupons_max_uses CHECK (max_uses > 0)
);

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

CREATE TABLE payments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    invoice_id INT NOT NULL,
    payment_method_id INT NOT NULL,
    amount DECIMAL(12, 2),
    status VARCHAR(10),
    failure_reason VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payments_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices (id),
    CONSTRAINT fk_payments_payment_method_id FOREIGN KEY (payment_method_id) REFERENCES payment_methods (id),
    CONSTRAINT ck_payments_amount CHECK (amount > 0),
    CONSTRAINT ck_payments_status CHECK (status IN ('success', 'failed'))
);

CREATE TABLE coupon_redemptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coupon_id INT NOT NULL,
    user_id INT NOT NULL,
    project_id INT NOT NULL,
    invoice_id INT,
    redeemed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_coupon_redemptions_coupon_id FOREIGN KEY (coupon_id) REFERENCES coupons (id),
    CONSTRAINT fk_coupon_redemptions_user_id FOREIGN KEY (user_id) REFERENCES iam_users (pk_user_id),
    CONSTRAINT fk_coupon_redemptions_project_id FOREIGN KEY (project_id) REFERENCES projects (id),
    CONSTRAINT fk_coupon_redemptions_invoice_id FOREIGN KEY (invoice_id) REFERENCES invoices (id),
    CONSTRAINT uq_coupon_redemptions_coupon_id_user_id UNIQUE (coupon_id, user_id)
);