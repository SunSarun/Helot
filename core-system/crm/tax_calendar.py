"""Read and replace the published Cambodian government tax calendar."""

import json

SOURCE_URL = "https://www.tax.gov.kh/en/upcoming-date"


def list_deadlines():
    from .database import get_connection

    with get_connection() as connection:
        rows = connection.execute("""
            SELECT id, title, due_date, synced_at FROM government_tax_deadlines
            ORDER BY due_date, title, id
        """).fetchall()
    return {
        "sourceUrl": SOURCE_URL,
        "syncedAt": rows[0]["synced_at"].isoformat() if rows else None,
        "deadlines": [
            {"id": row["id"], "title": row["title"], "dueDate": row["due_date"].isoformat()}
            for row in rows
        ],
    }


def replace_deadlines(deadlines, fetched_at):
    """Publish one complete snapshot. A failed transaction leaves the previous one readable."""
    from .database import get_connection, lock_writes

    if not deadlines:
        raise ValueError("The GDT snapshot is empty.")
    with get_connection() as connection:
        lock_writes(connection, "government_tax_deadlines")
        current = connection.execute("SELECT max(synced_at) AS synced_at FROM government_tax_deadlines").fetchone()
        if current["synced_at"] and current["synced_at"] >= fetched_at:
            return False
        connection.execute("DELETE FROM government_tax_deadlines")
        connection.execute("""
            INSERT INTO government_tax_deadlines (id, title, due_date, synced_at)
            SELECT id, title, due_date, ? FROM jsonb_to_recordset(?::jsonb)
            AS deadline(id text, title text, due_date date)
        """, (fetched_at, json.dumps(deadlines)))
    return True
