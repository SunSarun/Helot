"""Client conversations and private conversations between staff accounts."""

import base64
from datetime import datetime, timezone
import re
from uuid import uuid4

from .database import SQLITE, get_connection, lock_writes
from .access import ROLE_PERMISSIONS, USER, allows
from .repository import _attachment, _record_activity, _token_hash

THREAD_SELECT = """
    SELECT t.*, c.company_name, m.created_at AS last_message_at,
           m.body AS last_message, m.file_name AS last_file, m.sender_name
    FROM chat_threads t JOIN clients c ON c.id = t.client_id
    LEFT JOIN chat_messages m ON m.created_seq = (
        SELECT created_seq FROM chat_messages WHERE thread_id = t.id ORDER BY created_seq DESC LIMIT 1
    )
"""
STAFF_THREAD_SELECT = """
    SELECT t.*, peer.id AS peer_id, peer.name AS peer_name, peer.status AS peer_status,
           peer.role AS peer_role, m.created_at AS last_message_at,
           m.body AS last_message, m.file_name AS last_file, m.sender_name
    FROM staff_chat_threads t
    JOIN users peer ON peer.id = CASE WHEN t.first_user_id = ? THEN t.second_user_id ELSE t.first_user_id END
    LEFT JOIN staff_chat_messages m ON m.created_seq = (
        SELECT created_seq FROM staff_chat_messages WHERE thread_id = t.id ORDER BY created_seq DESC LIMIT 1
    )
    WHERE (t.first_user_id = ? OR t.second_user_id = ?)
"""
STAFF_ROLES = tuple(role for role in ROLE_PERMISSIONS if allows(role, "internalChat"))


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


def _message_columns(internal):
    sender = "sender_id" if internal else "sender_type"
    return f"id, sender_name, {sender}, body, created_at, file_name, created_seq"


def _message(row, viewer=None):
    result = {
        "id": row["id"],
        "senderName": row["sender_name"],
        "body": row["body"],
        "createdAt": row["created_at"],
        "fileName": row["file_name"],
    }
    if viewer is None:
        result["senderType"] = row["sender_type"]
    else:
        result["own"] = row["sender_id"] == viewer
    return result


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
        return {"thread": _thread(row), **_read_messages(conn, thread_id, before)}


def _read_messages(conn, thread_id, before, viewer=None):
    table = "staff_chat_messages" if viewer is not None else "chat_messages"
    condition = "AND created_seq < ?" if before is not None else ""
    params = (thread_id, before) if before is not None else (thread_id,)
    messages = conn.execute(f"""
        SELECT {_message_columns(viewer is not None)} FROM {table} WHERE thread_id = ? {condition}
        ORDER BY created_seq DESC LIMIT 101
    """, params).fetchall()
    return {
        "messages": [_message(message, viewer) for message in reversed(messages[:100])],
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
    with get_connection() as conn:
        row = _visible_thread(conn, thread_id, client_ids, lock=True)
        if row is None:
            return None
        blocked = "This conversation is archived. An agent can reopen it." if row["archived_at"] else ""
        return _store_message(conn, thread_id, payload, user, blocked=blocked)


def _store_message(conn, thread_id, payload, user, *, internal=False, blocked=""):
    body = payload.get("body", "").strip()
    if len(body) > 5000 or "\x00" in body:
        raise ValueError("Use up to 5,000 characters per message.")
    request_id = payload.get("requestId", uuid4().hex)
    if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}", request_id):
        raise ValueError("Enter a valid message request ID.")
    message_key = f"{thread_id}:{user['id']}:{request_id}"
    message_id = f"MSG-{_token_hash(message_key)}"
    table = "staff_chat_messages" if internal else "chat_messages"
    fields = _message_columns(internal)
    viewer = user["id"] if internal else None
    existing = conn.execute(f"SELECT {fields} FROM {table} WHERE id = ?", (message_id,)).fetchone()
    if existing:
        return _message(existing, viewer)
    if blocked:
        raise ValueError(blocked)
    attachment = _attachment(payload)
    if not body and attachment is None:
        raise ValueError("Enter a message or choose an attachment.")
    name, content = attachment if attachment else ("", None)
    sender_field = "sender_id" if internal else "sender_type"
    sender = user["id"] if internal else ("customer" if user["role"] == USER else "staff")
    conn.execute(f"""
        INSERT INTO {table} (id, thread_id, sender_name, {sender_field}, body, created_at, file_name, file_content)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (message_id, thread_id, user["name"], sender, body, _timestamp(), name, content))
    return _message(conn.execute(f"SELECT {fields} FROM {table} WHERE id = ?", (message_id,)).fetchone(), viewer)


def get_attachment(thread_id, message_id, client_ids):
    with get_connection(snapshot=True) as conn:
        if _visible_thread(conn, thread_id, client_ids) is not None:
            return _read_attachment(conn, thread_id, message_id)


def _read_attachment(conn, thread_id, message_id, *, internal=False):
    table = "staff_chat_messages" if internal else "chat_messages"
    row = conn.execute(f"""
        SELECT file_name, file_content FROM {table} WHERE id = ? AND thread_id = ?
    """, (message_id, thread_id)).fetchone()
    if row and row["file_content"] is not None:
        return {"fileName": row["file_name"], "fileData": base64.b64encode(row["file_content"]).decode("ascii")}


def _staff_thread(row):
    return {
        "id": row["id"],
        "recipientName": row["peer_name"],
        "canSend": row["peer_status"] == "Active" and allows(row["peer_role"], "internalChat"),
        "lastMessageAt": row["last_message_at"] or row["created_at"],
        "lastMessage": (row["last_message"] or row["last_file"] or "")[:160],
    }


def staff_inbox(user_id):
    roles = ", ".join("?" for _ in STAFF_ROLES)
    with get_connection(snapshot=True) as conn:
        rows = conn.execute(
            STAFF_THREAD_SELECT + " ORDER BY COALESCE(m.created_at, t.created_at) DESC, t.id DESC",
            (user_id, user_id, user_id),
        )
        threads = [_staff_thread(row) for row in rows]
        members = [
            dict(row)
            for row in conn.execute(f"""
                SELECT id, name, department FROM users
                WHERE id <> ? AND status = 'Active' AND role IN ({roles})
                ORDER BY lower(name), id
            """, (user_id, *STAFF_ROLES))
        ]
    return {"threads": threads, "members": members}


def open_staff_thread(user_id, recipient_id):
    if not isinstance(recipient_id, str) or not recipient_id or recipient_id == user_id:
        return None
    first, second = sorted((user_id, recipient_id))
    with get_connection() as conn:
        peer = conn.execute("SELECT status, role FROM users WHERE id = ?", (recipient_id,)).fetchone()
        if not peer or peer["status"] != "Active" or not allows(peer["role"], "internalChat"):
            return None
        conn.execute("""
            INSERT INTO staff_chat_threads (id, first_user_id, second_user_id, created_at)
            VALUES (?, ?, ?, ?) ON CONFLICT (first_user_id, second_user_id) DO NOTHING
        """, (f"INT-{uuid4().hex}", first, second, _timestamp()))
        row = conn.execute(
            STAFF_THREAD_SELECT + " AND t.first_user_id = ? AND t.second_user_id = ?",
            (user_id, user_id, user_id, first, second),
        ).fetchone()
        return _staff_thread(row)


def _staff_thread_row(conn, thread_id, user_id, *, lock=False):
    suffix = ""
    if lock:
        if SQLITE:
            lock_writes(conn, "staff_chat_threads")
        else:
            suffix = " FOR NO KEY UPDATE OF t"
    return conn.execute(
        STAFF_THREAD_SELECT + " AND t.id = ?" + suffix, (user_id, user_id, user_id, thread_id),
    ).fetchone()


def read_staff_thread(thread_id, user_id, before):
    with get_connection(snapshot=True) as conn:
        row = _staff_thread_row(conn, thread_id, user_id)
        if row:
            return {"thread": _staff_thread(row), **_read_messages(conn, thread_id, before, viewer=user_id)}


def send_staff_message(thread_id, payload, user):
    with get_connection() as conn:
        row = _staff_thread_row(conn, thread_id, user["id"], lock=True)
        if row:
            blocked = "" if _staff_thread(row)["canSend"] else "This team member is no longer available."
            return _store_message(conn, thread_id, payload, user, internal=True, blocked=blocked)


def get_staff_attachment(thread_id, message_id, user_id):
    with get_connection(snapshot=True) as conn:
        if _staff_thread_row(conn, thread_id, user_id):
            return _read_attachment(conn, thread_id, message_id, internal=True)
