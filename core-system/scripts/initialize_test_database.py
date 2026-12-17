"""Initialize the SQLite test schema and the accounts in database/seeds/sqlite.sql."""

from crm.config import DATABASE
from crm.database import init_db


def main() -> None:
    if DATABASE.mode != "test":
        raise SystemExit("Select test mode to load the local review accounts.")
    init_db()
    print(f"SQLite test database ready at {DATABASE.sqlite_path}.")


if __name__ == "__main__":
    main()
