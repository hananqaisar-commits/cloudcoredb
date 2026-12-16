USE luckyshrub_db;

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
