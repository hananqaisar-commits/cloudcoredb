from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.database.connection import get_connection


DATABASE_DIR = Path(__file__).resolve().parent
IAM_PROCEDURES = DATABASE_DIR / "stored_procedures" / "IAM"
PROCEDURES = (
    "sp_create_user.sql",
    "sp_get_user_by_email.sql",
    "sp_user_by_id.sql",
    "sp_get_user_roles.sql",
    "sp_get_all_roles.sql",
    "sp_get_all_users.sql",
    "sp_assign_role_to_user.sql",
    "sp_remove_role_from_user.sql",
    "sp_update_user.sql",
    "sp_chng_password_by_id.sql",
    "sp_chng_password_by_email.sql",
    "sp_create_session.sql",
    "sp_get_session_user.sql",
    "sp_delete_session.sql",
)


def read_statements(path):
    delimiter = ";"
    pending = ""

    for line in path.read_text(encoding="utf-8").splitlines(keepends=True):
        stripped = line.strip()
        if stripped.upper().startswith("DELIMITER "):
            delimiter = stripped.split(None, 1)[1]
            continue

        pending += line
        while delimiter in pending:
            statement, pending = pending.split(delimiter, 1)
            if statement.strip():
                yield statement.strip()

    if pending.strip() and not pending.strip().startswith("--"):
        raise ValueError(f"Incomplete SQL statement in {path}")


def install_iam_procedures():
    connection = get_connection()
    cursor = connection.cursor()
    try:
        for name in PROCEDURES:
            for statement in read_statements(IAM_PROCEDURES / name):
                cursor.execute(statement)

        for statement in read_statements(DATABASE_DIR / "seed_iam_roles.sql"):
            cursor.execute(statement)

        cursor.execute(
            """
            INSERT IGNORE INTO iam_user_roles (fk_userid, fk_roleid)
            SELECT u.pk_user_id, r.pk_roleid
            FROM iam_users u
            CROSS JOIN iam_roles r
            WHERE LOWER(r.role_name) = 'user'
              AND NOT EXISTS (
                  SELECT 1
                  FROM iam_user_roles ur
                  WHERE ur.fk_userid = u.pk_user_id
              )
            """
        )
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()
        connection.close()


if __name__ == "__main__":
    install_iam_procedures()
    print("IAM procedures installed; roleless accounts received the User role.")
