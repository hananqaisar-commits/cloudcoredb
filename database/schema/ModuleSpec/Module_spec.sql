use dataBaseProject;

CREATE TABLE alert_thresholds (
    id              INT NOT NULL AUTO_INCREMENT,
    resource_type   VARCHAR(10) NOT NULL,
    warning_percent INT NOT NULL,
    critical_percent INT NOT NULL,
    created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT pk_alert_thresholds PRIMARY KEY (id),
    CONSTRAINT uq_alert_thresholds_resource_type UNIQUE (resource_type),
    CONSTRAINT ck_alert_thresholds_resource_type CHECK (resource_type IN ('cpu', 'ram', 'disk')),
    CONSTRAINT ck_alert_thresholds_percent CHECK (
        warning_percent BETWEEN 1 AND 100
        AND critical_percent BETWEEN 1 AND 100
        AND critical_percent > warning_percent
    )
);

CREATE TABLE alerts (
    id            INT NOT NULL AUTO_INCREMENT,
    server_id     INT NOT NULL,
    resource_type VARCHAR(10) NOT NULL,
    usage_percent DECIMAL(5,2) NOT NULL,
    severity      VARCHAR(10) NOT NULL,
    status        VARCHAR(10) NOT NULL DEFAULT 'open',
    created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at   TIMESTAMP NULL DEFAULT NULL,
    CONSTRAINT pk_alerts PRIMARY KEY (id),
    CONSTRAINT fk_alerts_server_id FOREIGN KEY (server_id) REFERENCES servers (id),
    CONSTRAINT ck_alerts_resource_type CHECK (resource_type IN ('cpu', 'ram', 'disk')),
    CONSTRAINT ck_alerts_severity CHECK (severity IN ('warning', 'critical')),
    CONSTRAINT ck_alerts_status CHECK (status IN ('open', 'resolved')),
    CONSTRAINT ck_alerts_resolved_at CHECK (
        (status = 'open' AND resolved_at IS NULL)
        OR (status = 'resolved' AND resolved_at IS NOT NULL)
    ),
    INDEX ix_alerts_server_id_status (server_id, status)
);

CREATE TABLE notifications (
    id         INT NOT NULL AUTO_INCREMENT,
    alert_id   INT NOT NULL,
    user_id    INT NOT NULL,
    message    VARCHAR(255) NOT NULL,
    is_read    TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_notifications PRIMARY KEY (id),
    CONSTRAINT fk_notifications_alert_id FOREIGN KEY (alert_id) REFERENCES alerts (id),
    CONSTRAINT fk_notifications_user_id  FOREIGN KEY (user_id)  REFERENCES iam_users (pk_user_id)
);