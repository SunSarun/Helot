"""Open CRM transactions and initialize the configured SQL schema."""

import threading
from contextlib import contextmanager

from psycopg import DataError, Error, IntegrityError, connect
from psycopg.rows import dict_row

from .access import migrate_roles
from .config import CORE_DIR, DATABASE

SQL_DIR = CORE_DIR.parent / "database"
INTEGRITY_ERRORS = (IntegrityError,)
# A value no column can hold, such as a NUL character or a number that is too large.
VALUE_ERRORS = (DataError,)
CONNECTION_ERRORS = (Error,)


class PostgresConnection:
    """Translate the repository’s positional placeholders for psycopg."""

    def __init__(self, connection):
        self.connection = connection

    def execute(self, statement, parameters=None):
        if parameters is None:
            return self.connection.execute(statement)
        return self.connection.execute(statement.replace("?", "%s"), parameters)


@contextmanager
def get_connection(*, snapshot: bool = False):
    with connect(DATABASE.postgres_dsn, row_factory=dict_row, connect_timeout=5) as connection:
        if snapshot:
            connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        yield PostgresConnection(connection)


def lock_writes(connection, table: str) -> None:
    """Serialize writes that rely on a prior read in the same transaction."""
    connection.execute(f"LOCK TABLE {table} IN SHARE ROW EXCLUSIVE MODE")


_probe_lock = threading.Lock()
_probe = {"thread": None, "ready": False}


def _run_probe() -> None:
    try:
        with get_connection() as connection:
            connection.execute("SELECT 1").fetchone()
        _probe["ready"] = True
    except CONNECTION_ERRORS:
        _probe["ready"] = False


def healthy(wait: float = 2.0) -> bool:
    """Says whether the database answers, within about `wait` seconds.

    When the database host is gone, a name lookup alone can take several seconds, longer
    than the browser waits for /api/health. The probe runs in a thread, and only one runs at a
    time, so frequent health checks never pile up connection attempts. A probe still running
    after `wait` counts as not ready.
    """
    with _probe_lock:
        thread = _probe["thread"]
        if thread is None or not thread.is_alive():
            thread = threading.Thread(target=_run_probe, name="database-health", daemon=True)
            _probe["thread"] = thread
            thread.start()
    thread.join(wait)
    return not thread.is_alive() and _probe["ready"]


def init_db() -> None:
    with get_connection() as connection:
        # Serialize schema setup across Gunicorn workers on first startup.
        connection.execute("SELECT pg_advisory_xact_lock(410921507322)")
        connection.execute((SQL_DIR / "schema" / "postgresql.sql").read_text(encoding="utf-8"))
        migrate_roles(connection)
        _apply_data_migrations(connection)


def _apply_data_migrations(connection) -> None:
    """Run each one-time data step once, in the transaction that records it in data_migrations.

    A step that fails rolls back with its record, so the next start tries it again.
    """
    from . import billing_files, primary_contacts, repository, telegram_alerts, telegram_chat  # the repository imports this module

    steps = {
        # Company admins: keep each existing company's primary contact login as its admin.
        "company-admins": primary_contacts.backfill_admins,
        # Palette tokens: stored avatar and badge colours move from hex classes to token names.
        "palette-tokens": repository.use_palette_tokens,
        # Accounts already linked to the Telegram Mini App start with notifications on.
        "telegram-alerts": telegram_alerts.start_for_linked_accounts,
        # Invoices and receipts with a working share link are listed in Files.
        "billing-files": billing_files.add_shared,
        # Telegram conversations from before starts were recorded show when they began.
        "telegram-starts": telegram_chat.mark_starts,
    }
    for name, step in steps.items():
        if connection.execute(
            "INSERT INTO data_migrations (name) VALUES (?) ON CONFLICT (name) DO NOTHING RETURNING name", (name,)
        ).fetchone():
            step(connection)
