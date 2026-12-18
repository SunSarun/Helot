"""Open CRM transactions and initialize the configured SQL schema."""

from contextlib import closing, contextmanager
import sqlite3

from .access import migrate_roles
from .config import CORE_DIR, DATABASE

SQL_DIR = CORE_DIR.parent / "database"
SQLITE = DATABASE.mode == "test"
ROW_ORDER = "rowid" if SQLITE else "created_seq"
INTEGRITY_ERRORS: tuple[type[Exception], ...] = (sqlite3.IntegrityError,)
CONNECTION_ERRORS: tuple[type[Exception], ...] = (sqlite3.Error,)

if not SQLITE:
    try:
        from psycopg import Error, IntegrityError, connect
        from psycopg.rows import dict_row
    except ModuleNotFoundError as exc:
        raise RuntimeError("Install the API requirements before using PostgreSQL.") from exc
    INTEGRITY_ERRORS = (IntegrityError,)
    CONNECTION_ERRORS = (Error,)


class PostgresConnection:
    """Use the same positional parameters as the SQLite repository queries."""

    def __init__(self, connection):
        self.connection = connection

    def execute(self, statement, parameters=None):
        if parameters is None:
            return self.connection.execute(statement)
        return self.connection.execute(statement.replace("?", "%s"), parameters)


@contextmanager
def get_connection(*, snapshot: bool = False):
    if not SQLITE:
        with connect(DATABASE.postgres_dsn, row_factory=dict_row, connect_timeout=5) as connection:
            if snapshot:
                connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            yield PostgresConnection(connection)
        return

    with closing(sqlite3.connect(DATABASE.sqlite_path, timeout=15)) as connection:
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        with connection:
            if snapshot:
                connection.execute("BEGIN")
            yield connection


def lock_writes(connection, table: str) -> None:
    """Serialize writes that rely on a prior read in the same transaction."""
    if SQLITE:
        connection.execute("BEGIN IMMEDIATE")
    else:
        connection.execute(f"LOCK TABLE {table} IN SHARE ROW EXCLUSIVE MODE")


def healthy() -> bool:
    try:
        with get_connection() as connection:
            connection.execute("SELECT 1").fetchone()
    except CONNECTION_ERRORS:
        return False
    return True


def init_db() -> None:
    if not SQLITE:
        with get_connection() as connection:
            # Serialize schema setup across Gunicorn workers on first startup.
            connection.execute("SELECT pg_advisory_xact_lock(410921507322)")
            connection.execute((SQL_DIR / "schema" / "postgresql.sql").read_text(encoding="utf-8"))
            migrate_roles(connection)
        return

    assert DATABASE.sqlite_path is not None
    DATABASE.sqlite_path.parent.mkdir(parents=True, exist_ok=True)
    with get_connection() as connection:
        connection.executescript((SQL_DIR / "schema" / "sqlite.sql").read_text(encoding="utf-8"))
        lock_writes(connection, "users")
        # Upgrade existing copies of the test database from before password login.
        columns = {row["name"] for row in connection.execute("PRAGMA table_info(users)")}
        if "password_hash" not in columns:
            connection.execute("ALTER TABLE users ADD COLUMN password_hash TEXT NOT NULL DEFAULT ''")
        migrate_roles(connection)
        seed = connection.execute("SELECT value FROM crm_metadata WHERE key = 'test_fixture'").fetchone()

    if seed is None:
        with get_connection() as connection:
            connection.executescript((SQL_DIR / "seeds" / "sqlite.sql").read_text(encoding="utf-8"))
