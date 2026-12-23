"""Turn off two-step sign-in for someone who lost their phone and recovery codes. Staff set it up again when they
next sign in. An Administrator can do the same in User accounts; this is for when no Administrator can sign in."""

import argparse

from crm import two_step
from crm.database import get_connection


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True, help="the address they sign in with")
    email = parser.parse_args().email.strip().lower()
    with get_connection() as connection:
        account = connection.execute("SELECT id, name FROM users WHERE lower(email) = ?", (email,)).fetchone()
    if not account:
        parser.error("No account uses this email address.")
    if not two_step.reset(account["id"], "Server command"):
        parser.error(f"{account['name']} does not use two-step sign-in.")
    print(f"Reset two-step sign-in for {account['name']}. They are signed out everywhere and sign in with their password.")


if __name__ == "__main__":
    main()
