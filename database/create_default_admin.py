from getpass import getpass
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from backend.core.security import password_hash
from backend.database.connection import get_connection
from database.install_iam_procedures import install_iam_procedures


def read_procedure_rows(cursor, procedure, values):
    cursor.callproc(procedure, values)
    for result in cursor.stored_results():
        rows = result.fetchall()
        result.close()
        return rows
    return []


def main():
    password = getpass("Admin password (enter the password you chose): ")
    confirm = getpass("Confirm admin password: ")
    if password != confirm:
        raise SystemExit("Passwords did not match.")
    if len(password) < 8:
        raise SystemExit("Password must be at least 8 characters.")
    hashed_password = password_hash(password)

    install_iam_procedures()
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        connection.start_transaction()

        roles = read_procedure_rows(cursor, "sp_get_all_roles", ())
        role_ids = {str(row[1]).strip().lower(): row[0] for row in roles}
        user_role_id = role_ids.get("user")
        admin_role_id = role_ids.get("admin") or role_ids.get("administrator")
        if user_role_id is None or admin_role_id is None:
            raise RuntimeError("Run database/seed_iam_roles.sql and install the IAM procedures first.")

        existing = read_procedure_rows(cursor, "sp_get_user_email", ("admin@gmail.com",))
        if existing:
            user_id = existing[0][0]
            cursor.callproc("sp_update_user_password_by_email", ("admin@gmail.com", hashed_password))
            print("The existing admin email was updated using the email password procedure.")
        else:
            result = cursor.callproc("sp_create_user", (
                "Admin", None, "Admin", "admin", hashed_password,
                18, "admin@gmail.com", False
            ))
            if not result[7]:
                raise RuntimeError("The admin user was not created.")
            created = read_procedure_rows(cursor, "sp_get_user_email", ("admin@gmail.com",))
            if not created:
                raise RuntimeError("Could not find the newly created admin user.")
            user_id = created[0][0]

        cursor.callproc("sp_update_user", (user_id, "Admin", None, "Admin"))

        read_procedure_rows(cursor, "sp_remove_role_from_user", (user_id, user_role_id))
        user_roles = read_procedure_rows(cursor, "sp_get_user_role", (user_id,))
        has_admin = any(str(row[2]).strip().lower() in ("admin", "administrator") for row in user_roles)
        if not has_admin:
            read_procedure_rows(cursor, "sp_assign_role_to_user", (user_id, admin_role_id))

        connection.commit()
        print("Admin account is ready: email admin@gmail.com. New accounts use username admin.")
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


if __name__ == "__main__":
    main()
