import os
from pathlib import Path
import mysql.connector
from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).resolve().parents[2] / ".env")

def get_connection():
    url = os.getenv("CLOUDCOREDB_DATABASE_URL")
    if url:
        from backend.database.postgres import connect
        return connect(url)

    prefix = "CLOUDCOREDB_"
    values = {
        "host": os.getenv(prefix + "DB_HOST", os.getenv("DB_HOST", "127.0.0.1")),
        "user": os.getenv(prefix + "DB_USER", os.getenv("DB_USER")),
        "password": os.getenv(prefix + "DB_PASSWORD", os.getenv("DB_PASSWORD")),
        "database": os.getenv(prefix + "DB_NAME", os.getenv("DB_NAME")),
        "port": int(os.getenv(prefix + "DB_PORT", os.getenv("DB_PORT", "3306"))),
    }
    missing = [key for key in ("user", "password", "database") if not values[key]]
    if missing:
        raise RuntimeError(
            "Database configuration is incomplete. Set CLOUDCOREDB_DB_USER, "
            "CLOUDCOREDB_DB_PASSWORD, and CLOUDCOREDB_DB_NAME."
        )
    return mysql.connector.connect(**values)
