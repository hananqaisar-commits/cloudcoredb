"""Install the procedures needed by the current dashboard and VM screens."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.database.connection import get_connection
from database.install_database import read_statements


ROOT = Path(__file__).resolve().parent
FILES = (
    "stored_procedures/IAM/sp_create_session.sql",
    "stored_procedures/IAM/sp_get_session_user.sql",
    "stored_procedures/IAM/sp_delete_session.sql",
    "stored_procedures/IAM/sp_get_all_roles.sql",
    "stored_procedures/IAM/sp_get_all_users.sql",
    "stored_procedures/IAM/sp_create_user.sql",
    "stored_procedures/IAM/sp_update_user.sql",
    "stored_procedures/IAM/sp_chng_password_by_id.sql",
    "stored_procedures/IAM/sp_delete_user.sql",
    "stored_procedures/INFRA/sp_count_servers.sql",
    "stored_procedures/INFRA/sp_get_region_capacity.sql",
    "stored_procedures/INFRA/reserve_server_capacity.sql",
    "stored_procedures/INFRA/sp_release_server_capacity.sql",
    "stored_procedures/Resources/project_procedures.sql",
    "stored_procedures/Resources/resource_procedures.sql",
    "stored_procedures/Resources/sp_get_recent_activity.sql",
    "stored_procedures/Resources/sp_get_all_volumes.sql",
    "schema/Resources/seed_catalog.sql",
    "schema/INFRA/seed_data.sql",
    "stored_procedures/BILLING/billing_procedures.sql",
)


def install():
    connection = get_connection()
    cursor = connection.cursor()
    try:
        cursor.execute(
            """SELECT COUNT(*) FROM information_schema.COLUMNS
               WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'iam_sessions'
                 AND COLUMN_NAME = 'token_hash'"""
        )
        if cursor.fetchone()[0] == 0:
            cursor.execute(
                "ALTER TABLE iam_sessions ADD COLUMN token_hash CHAR(64) NULL, "
                "ADD COLUMN expires_at DATETIME NULL"
            )
            cursor.execute(
                "CREATE UNIQUE INDEX uq_iam_sessions_token_hash "
                "ON iam_sessions (token_hash)"
            )
            cursor.execute(
                "CREATE INDEX ix_iam_sessions_expires_at "
                "ON iam_sessions (expires_at)"
            )
            cursor.execute("DELETE FROM iam_sessions")
            cursor.execute(
                "ALTER TABLE iam_sessions MODIFY token_hash CHAR(64) NOT NULL, "
                "MODIFY expires_at DATETIME NOT NULL"
            )

        for relative_path in FILES:
            for statement in read_statements(ROOT / relative_path):
                cursor.execute(statement)
        cursor.callproc("seed_billing")
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()
        connection.close()


if __name__ == "__main__":
    install()
    print("Dashboard and VM stored procedures installed.")
