"""Install or replace all CloudCoreDB procedures on an already initialized schema."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.database.connection import get_connection
from database.install_database import PROCEDURE_FILES, ROOT, read_statements


def install():
    connection = get_connection()
    cursor = None
    try:
        cursor = connection.cursor()
        for relative_path in PROCEDURE_FILES:
            for statement in read_statements(ROOT / relative_path):
                cursor.execute(statement)
        cursor.callproc("seed_billing")
        for result in cursor.stored_results():
            result.close()
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor:
            cursor.close()
        connection.close()


if __name__ == "__main__":
    install()
    print("CloudCoreDB stored procedures installed.")
