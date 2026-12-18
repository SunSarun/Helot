"""Client-scoped conversations shared by customer and staff workspaces."""

import base64
from datetime import datetime, timezone
import re
from uuid import uuid4

from .database import SQLITE, get_connection, lock_writes
from .access import USER
from .repository import _attachment, _record_activity, _token_hash

THREAD_SELECT = """
    SELECT t.*, c.company_name, m.created_at AS last_message_at,
           m.body AS last_message, m.file_name AS last_file, m.sender_name
    FROM chat_threads t JOIN clients c ON c.id = t.client_id
    LEFT JOIN chat_messages m ON m.created_seq = (
        SELECT created_seq FROM chat_messages WHERE thread_id = t.id ORDER BY created_seq DESC LIMIT 1
    )
"""
MESSAGE_FIELDS = "id, sender_name, sender_type, body, created_at, file_name, created_seq"


def _timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _thread(row):
    return {
        "id": row["id"],
        "clientId": row["client_id"],
        "clientName": row["company_name"],
        "archivedAt": row["archived_at"],
        "lastMessageAt": row["last_message_at"] or row["created_at"],
        "lastMessage": (row["last_message"] or row["last_file"] or "")[:160],
        "senderName": row["sender_name"] or "",
    }


def _message(row):
    return {
        "id": row["id"],
        "senderName": row["sender_name"],
        "senderType": row["sender_type"],
        "body": row["body"],
        "createdAt": row["created_at"],
        "fileName": row["file_name"],
    }


def _visible_thread(conn, thread_id, client_ids, *, lock=False):
    suffix = ""
    if lock:
        if SQLITE:
            lock_writes(conn, "chat_threads")
        else:
            suffix = " FOR NO KEY UPDATE OF t"
    row = conn.execute(THREAD_SELECT + " WHERE t.id = ?" + suffix, (thread_id,)).fetchone()
    return row if row and (client_ids is None or row["client_id"] in client_ids) else None


def list_threads(client_ids):
    if client_ids is not None and not client_ids:
        return []
    filter_clause = ""
    params = ()
    if client_ids is not None:
        params = tuple(client_ids)
        filter_clause = " WHERE t.client_id IN (" + ", ".join("?" for _ in params) + ")"
    with get_connection() as conn:
        return [_thread(row) for row in conn.execute(
            THREAD_SELECT + filter_clause + " ORDER BY COALESCE(m.created_at, t.created_at) DESC, t.id DESC", params,
        )]


def open_thread(client_id, client_ids):
    if not isinstance(client_id, str) or not client_id or (client_ids is not None and client_id not in client_ids):
        return None
    with get_connection() as conn:
        if not conn.execute("SELECT id FROM clients WHERE id = ?", (client_id,)).fetchone():
            return None
        thread_id = f"CHT-{uuid4().hex}"
        conn.execute("""
            INSERT INTO chat_threads (id, client_id, created_at) VALUES (?, ?, ?)
            ON CONFLICT (client_id) DO NOTHING
        """, (thread_id, client_id, _timestamp()))
        return _thread(conn.execute(THREAD_SELECT + " WHERE t.client_id = ?", (client_id,)).fetchone())


def read_thread(thread_id, client_ids, before):
    with get_connection(snapshot=True) as conn:
        row = _visible_thread(conn, thread_id, client_ids)
        if row is None:
            return None
        condition = "AND created_seq < ?" if before is not None else ""
        params = (thread_id, before) if before is not None else (thread_id,)
        messages = conn.execute(f"""
            SELECT {MESSAGE_FIELDS} FROM chat_messages WHERE thread_id = ? {condition}
            ORDER BY created_seq DESC LIMIT 101
        """, params).fetchall()
        return {
            "thread": _thread(row),
            "messages": [_message(message) for message in reversed(messages[:100])],
            "nextBefore": messages[99]["created_seq"] if len(messages) > 100 else None,
        }


def update_archive(thread_id, client_ids, archived, user):
    if not isinstance(archived, bool):
        raise ValueError("Choose whether to archive the conversation.")
    with get_connection() as conn:
        row = _visible_thread(conn, thread_id, client_ids, lock=True)
        if row is None:
            return None
        if archived != bool(row["archived_at"]):
            conn.execute("UPDATE chat_threads SET archived_at = ? WHERE id = ?", (_timestamp() if archived else "", thread_id))
            activity = "archived a client conversation" if archived else "reopened a client conversation"
            _record_activity(conn, user["name"], activity, row["company_name"], row["client_id"])
            row = _visible_thread(conn, thread_id, client_ids)
        return _thread(row)


def send_message(thread_id, client_ids, payload, user):
    body = payload.get("body", "").strip()
    if len(body) > 5000 or "\x00" in body:
        raise ValueError("Use up to 5,000 characters per message.")
    request_id = payload.get("requestId", uuid4().hex)
    if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}", request_id):
        raise ValueError("Enter a valid message request ID.")
    message_key = f"{thread_id}:{user['id']}:{request_id}"
    message_id = f"MSG-{_token_hash(message_key)}"
    with get_connection() as conn:
        row = _visible_thread(conn, thread_id, client_ids, lock=True)
        if row is None:
            return None
        existing = conn.execute(f"SELECT {MESSAGE_FIELDS} FROM chat_messages WHERE id = ?", (message_id,)).fetchone()
        if existing:
            return _message(existing)
        if row["archived_at"]:
            raise ValueError("This conversation is archived. An agent can reopen it.")
        attachment = _attachment(payload)
        if not body and attachment is None:
            raise ValueError("Enter a message or choose an attachment.")
        name, content = attachment if attachment else ("", None)
        sender_type = "customer" if user["role"] == USER else "staff"
        conn.execute("""
            INSERT INTO chat_messages (id, thread_id, sender_name, sender_type, body, created_at, file_name, file_content)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (message_id, thread_id, user["name"], sender_type, body, _timestamp(), name, content))
        return _message(conn.execute(f"SELECT {MESSAGE_FIELDS} FROM chat_messages WHERE id = ?", (message_id,)).fetchone())


def get_attachment(thread_id, message_id, client_ids):
    with get_connection(snapshot=True) as conn:
        if _visible_thread(conn, thread_id, client_ids) is None:
            return None
        row = conn.execute("""
            SELECT file_name, file_content FROM chat_messages WHERE id = ? AND thread_id = ?
        """, (message_id, thread_id)).fetchone()
        if row and row["file_content"] is not None:
            return {"fileName": row["file_name"], "fileData": base64.b64encode(row["file_content"]).decode("ascii")}
