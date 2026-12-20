"""Install once into a new, private schema. Never reset existing user data."""
import os
from pathlib import Path

import psycopg


def install():
    url = os.environ["CLOUDCOREDB_DATABASE_URL"]
    with psycopg.connect(url, connect_timeout=15, prepare_threshold=None) as connection:
        connection.execute("select pg_advisory_xact_lock(41892305)")
        if connection.execute("select to_regclass('cloudcoredb.iam_users')").fetchone()[0]:
            connection.execute("select 1 from cloudcoredb.iam_users limit 0")
            return
        # A restricted login can use an empty schema provisioned by the project owner.
        if not connection.execute("select to_regnamespace('cloudcoredb')").fetchone()[0]:
            connection.execute("create schema cloudcoredb")
        for path in sorted(Path(__file__).parent.glob("[0-9]*.sql")):
            connection.execute(path.read_text(encoding="utf-8"))
        connection.execute("revoke execute on all functions in schema cloudcoredb from public")


if __name__ == "__main__":
    install()
