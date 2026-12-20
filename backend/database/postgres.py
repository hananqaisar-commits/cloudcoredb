"""Expose the repository's procedure interface over PostgreSQL functions."""
import psycopg
from psycopg import sql
from psycopg.rows import dict_row, tuple_row


class ProcedureCursor(psycopg.Cursor):
    def callproc(self, name, args=()):
        # The MySQL versions return their last parameter as an OUT value.
        has_output = name in {"sp_create_user", "allocate_vm", "generate_invoice"}
        params = args[:-1] if has_output else args
        query = sql.SQL("select * from cloudcoredb.{}({})").format(
            sql.Identifier(name), sql.SQL(", ").join(sql.Placeholder() for _ in params)
        )
        # Repositories close each result independently of the calling cursor.
        self._result = self.connection.cursor(row_factory=self.row_factory)
        self._result.execute(query, params)
        if has_output:
            return (*params, self._result.fetchone()[0])
        return args

    def stored_results(self):
        yield self._result


class PostgresConnection(psycopg.Connection):
    def cursor(self, *, dictionary=False, **kwargs):
        kwargs.setdefault("row_factory", dict_row if dictionary else tuple_row)
        return super().cursor(**kwargs)

    def start_transaction(self):
        # Psycopg opens a transaction for the first statement automatically.
        if self.autocommit:
            raise RuntimeError("VM checkout needs a transaction")


def connect(url):
    connection = PostgresConnection.connect(
        url, connect_timeout=10, prepare_threshold=None, cursor_factory=ProcedureCursor
    )
    # Transaction-local settings also work with Supabase's transaction pooler.
    connection.execute("set local search_path = cloudcoredb, pg_catalog")
    connection.execute("set local time zone 'UTC'")
    return connection
