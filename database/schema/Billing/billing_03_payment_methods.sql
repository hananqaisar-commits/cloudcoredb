USE luckyshrub_db;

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
