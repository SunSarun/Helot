"""Provision an administrator in the configured production database."""

import argparse
from getpass import getpass
from uuid import uuid4

from crm.config import DATABASE
from crm.database import get_connection, init_db, lock_writes
from crm.repository import hash_password


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    args = parser.parse_args()

    if DATABASE.mode != "production":
        parser.error("Select production mode to provision a production administrator.")

    name = args.name.strip()
    email = args.email.strip().lower()
    local_part, separator, domain = email.partition("@")
    if not name or not separator or not local_part or not domain or "@" in domain or any(ch.isspace() for ch in email):
        parser.error("Enter a name and a valid work email address.")

    password = getpass("Administrator password: ")
    if not 12 <= len(password) <= 256:
        parser.error("Use a password with 12 to 256 characters.")
    if getpass("Confirm administrator password: ") != password:
        parser.error("The passwords do not match.")
    password_hash = hash_password(password)

    init_db()
    with get_connection() as connection:
        lock_writes(connection, "users")
        if connection.execute("SELECT 1 FROM users WHERE lower(email) = ?", (email,)).fetchone():
            parser.error("A workspace member already uses this email address.")
        connection.execute(
            """
            INSERT INTO users (
                id, initials, name, email, department, role, status,
                assigned_clients, last_login, password_hash
            ) VALUES (?, ?, ?, ?, 'Management', 'Administrator', 'Active', 'All Clients', '', ?)
            """,
            (f"USR-{uuid4().hex}", "".join(word[0].upper() for word in name.split()[:2]), name, email, password_hash),
        )
    print(f"Created production administrator {email}.")


if __name__ == "__main__":
    main()
