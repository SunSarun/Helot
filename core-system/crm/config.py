"""Read PostgreSQL connection settings."""

from dataclasses import dataclass, field
import os
from pathlib import Path
import tomllib

from .environment import getenv

CORE_DIR = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class DatabaseConfig:
    postgres_dsn: str = field(default="", repr=False)


def load_database_config() -> DatabaseConfig:
    config_path = Path(getenv("HELOT_DB_CONFIG") or CORE_DIR / "config.toml").expanduser().resolve()
    with config_path.open("rb") as file:
        settings = tomllib.load(file)["database"]

    dsn_env = settings["production"]["dsn_env"]
    dsn = getenv(dsn_env, "").strip()
    if not dsn and not all(os.getenv(key) for key in ("PGHOST", "PGDATABASE", "PGUSER", "PGPASSWORD")):
        raise RuntimeError(f"Set {dsn_env} or configure the PostgreSQL connection environment variables.")
    return DatabaseConfig(postgres_dsn=dsn)


DATABASE = load_database_config()
