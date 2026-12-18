"""Select the test or production database when the API starts."""

from dataclasses import dataclass, field
import os
from pathlib import Path
import tomllib

CORE_DIR = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class DatabaseConfig:
    mode: str
    sqlite_path: Path | None = None
    postgres_dsn: str = field(default="", repr=False)


def load_database_config() -> DatabaseConfig:
    config_path = Path(os.environ.get("SHALOM_DB_CONFIG") or CORE_DIR / "config.toml").expanduser().resolve()
    with config_path.open("rb") as file:
        settings = tomllib.load(file)["database"]

    mode = os.getenv("SHALOM_DB_MODE") or settings["mode"]
    if mode == "test":
        override = os.getenv("SHALOM_DB_PATH")
        sqlite_path = Path(override) if override else config_path.parent / settings["test"]["sqlite_path"]
        return DatabaseConfig(mode, sqlite_path=sqlite_path.expanduser().resolve())
    if mode == "production":
        dsn_env = settings["production"]["dsn_env"]
        dsn = os.getenv(dsn_env, "").strip()
        if not dsn and not all(os.getenv(key) for key in ("PGHOST", "PGDATABASE", "PGUSER", "PGPASSWORD")):
            raise RuntimeError(f"Set {dsn_env} or configure the PostgreSQL connection environment variables.")
        return DatabaseConfig(mode, postgres_dsn=dsn)
    raise ValueError("Database mode must be 'test' or 'production'.")


DATABASE = load_database_config()
