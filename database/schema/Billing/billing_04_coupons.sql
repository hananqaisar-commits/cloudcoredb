USE luckyshrub_db;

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
