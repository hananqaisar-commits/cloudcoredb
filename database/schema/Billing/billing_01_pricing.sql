USE luckyshrub_db;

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
