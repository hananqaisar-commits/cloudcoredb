USE luckyshrub_db;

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
