"""Read PostgreSQL connection settings from the environment (the project-root .env under Compose)."""

from dataclasses import dataclass, field
import os
from pathlib import Path

from .environment import getenv

CORE_DIR = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class DatabaseConfig:
    postgres_dsn: str = field(default="", repr=False)


def load_database_config() -> DatabaseConfig:
    """`HELOT_DATABASE_URL`, or libpq's own `PGHOST`, `PGDATABASE`, `PGUSER` and `PGPASSWORD` when it is empty."""
    dsn = getenv("HELOT_DATABASE_URL", "").strip()
    if not dsn and not all(os.getenv(key) for key in ("PGHOST", "PGDATABASE", "PGUSER", "PGPASSWORD")):
        raise RuntimeError("Set HELOT_DATABASE_URL or configure the PostgreSQL connection environment variables.")
    return DatabaseConfig(postgres_dsn=dsn)


DATABASE = load_database_config()
