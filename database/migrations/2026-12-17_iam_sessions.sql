-- Apply once to an existing database before deploying the session-authenticated API.
ALTER TABLE iam_sessions
    ADD COLUMN token_hash CHAR(64) NULL,
    ADD COLUMN expires_at DATETIME NULL;

CREATE UNIQUE INDEX uq_iam_sessions_token_hash ON iam_sessions (token_hash);
CREATE INDEX ix_iam_sessions_expires_at ON iam_sessions (expires_at);

-- Existing sessions cannot be authenticated by the new API. Remove them before
-- making the new columns mandatory; users must sign in again after deployment.
DELETE FROM iam_sessions;
ALTER TABLE iam_sessions
    MODIFY token_hash CHAR(64) NOT NULL,
    MODIFY expires_at DATETIME NOT NULL;
