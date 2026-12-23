"""Client conversations and private conversations between staff accounts."""

from datetime import datetime, timezone
import re
from uuid import uuid4

from . import files, photos, telegram_alerts
from .database import get_connection, lock_writes
from .access import ROLE_PERMISSIONS, USER, allows
from .repository import _attachment, _record_activity, _token_hash

THREAD_SELECT = """
    SELECT t.*, c.company_name, m.created_at AS last_message_at,
           m.body AS last_message, m.file_name AS last_file, m.sender_name
    FROM chat_threads t JOIN clients c ON c.id = t.client_id AND c.deleted_at IS NULL
    LEFT JOIN chat_messages m ON m.created_seq = (
        SELECT created_seq FROM chat_messages WHERE thread_id = t.id AND deleted_at IS NULL
        ORDER BY created_seq DESC LIMIT 1
    )
"""
STAFF_THREAD_SELECT = """
    SELECT t.*, peer.id AS peer_id, peer.name AS peer_name, peer.status AS peer_status,
           peer.role AS peer_role, pm.client_id AS peer_client_id, m.created_at AS last_message_at,
           m.body AS last_message, m.file_name AS last_file, m.sender_name
    FROM staff_chat_threads t
    JOIN users peer ON peer.id = CASE WHEN t.first_user_id = ? THEN t.second_user_id ELSE t.first_user_id END
    LEFT JOIN portal_memberships pm ON pm.user_id = peer.id
    LEFT JOIN staff_chat_messages m ON m.created_seq = (
        SELECT created_seq FROM staff_chat_messages WHERE thread_id = t.id AND deleted_at IS NULL
        ORDER BY created_seq DESC LIMIT 1
    )
    WHERE (t.first_user_id = ? OR t.second_user_id = ?)
"""
STAFF_ROLES = tuple(role for role in ROLE_PERMISSIONS if allows(role, "internalChat"))


def _timestamp():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


ENDED = "This conversation has ended. Start a new conversation to continue."
# Optional topic of a conversation, shown under the client's or colleague's name.
MAX_SUBJECT = 120
# An open conversation that has no messages yet is reused instead of opening another one.
EMPTY_THREAD = "NOT EXISTS (SELECT 1 FROM {table} WHERE thread_id = t.id AND deleted_at IS NULL)"


def _subject(value):
    if value is None:
        return ""
    subject = value.strip() if isinstance(value, str) else None
    if subject is None or len(subject) > MAX_SUBJECT or any(ord(char) < 32 or ord(char) == 127 for char in subject):
        raise ValueError("Use up to 120 characters on one line for the topic.")
    return subject


def _thread(row):
    return {
        "id": row["id"],
        "clientId": row["client_id"],
        "clientName": row["company_name"],
        "subject": row["subject"],
        "createdAt": row["created_at"],
        "archivedAt": row["archived_at"],
        "endedBy": row["ended_by"],
        "lastMessageAt": row["last_message_at"] or row["created_at"],
        "lastMessage": (row["last_message"] or row["last_file"] or "")[:160],
        "senderName": row["sender_name"] or "",
    }


SNIPPET_LENGTH = 160


def _tables(internal):
    prefix = "staff_" if internal else ""
    return f"{prefix}chat_messages", f"{prefix}chat_message_replies", f"{prefix}chat_drafts"


def _message_select(internal):
    messages, replies, _ = _tables(internal)
    sender = "m.sender_id AS sender_id" if internal else "m.sender_type AS sender_type, m.sender_user_id AS sender_id"
    sender_column = "m.sender_id" if internal else "m.sender_user_id"
    return f"""
        SELECT m.id AS id, m.sender_name AS sender_name, {sender}, m.body AS body, m.deleted_at AS deleted_at,
               left(md5(ph.image_data), 12) AS sender_photo,
               m.created_at AS created_at, m.file_name AS file_name, m.created_seq AS created_seq,
               COALESCE(m.file_bytes, octet_length(m.file_content)) AS file_bytes,
               o.id AS reply_id, o.sender_name AS reply_sender, o.body AS reply_body, o.file_name AS reply_file
        FROM {messages} m
        LEFT JOIN {replies} r ON r.message_id = m.id
        LEFT JOIN {messages} o ON o.id = r.reply_to_id AND o.deleted_at IS NULL
        LEFT JOIN user_profile_photos ph ON ph.user_id = {sender_column}
    """


def _quoted(row):
    if not row["reply_id"]:
        return None
    return {
        "id": row["reply_id"],
        "senderName": row["reply_sender"],
        "body": row["reply_body"][:SNIPPET_LENGTH],
        "fileName": row["reply_file"],
    }


def _message(row, viewer=None, user_id=None):
    """``viewer`` marks one-to-one chats (``own``); ``user_id`` decides ``canDelete`` in either chat."""
    user_id = viewer if user_id is None else user_id
    result = {
        "id": row["id"],
        "senderName": row["sender_name"],
        "senderPhoto": photos.url("users", row["sender_id"], row["sender_photo"]) if row["sender_id"] else "",
        "body": row["body"],
        "createdAt": row["created_at"],
        "fileName": row["file_name"],
        "fileBytes": row["file_bytes"] or 0,
        "replyTo": _quoted(row),
        "canDelete": bool(user_id) and row["sender_id"] == user_id,
    }
    if viewer is None:
        result["senderType"] = row["sender_type"]
    else:
        result["own"] = row["sender_id"] == viewer
    return result


def _reply_target(conn, thread_id, payload, internal):
    reply_to = payload.get("replyToId") or ""
    if not reply_to:
        return ""
    messages = _tables(internal)[0]
    # Message IDs are MSG- plus a SHA-256 digest. Checking the format also keeps NUL bytes out of PostgreSQL.
    if not isinstance(reply_to, str) or not re.fullmatch(r"MSG-[0-9a-f]{64}", reply_to) or not conn.execute(
        f"SELECT id FROM {messages} WHERE id = ? AND thread_id = ? AND deleted_at IS NULL", (reply_to, thread_id),
    ).fetchone():
        raise ValueError("The message you are replying to is not in this conversation.")
    return reply_to


def _drafts_by_thread(conn, user_id, internal):
    drafts = _tables(internal)[2]
    return {
        row["thread_id"]: (row["body"].strip() or "…")[:SNIPPET_LENGTH]
        for row in conn.execute(f"SELECT thread_id, body FROM {drafts} WHERE user_id = ?", (user_id,))
    }


def _read_draft(conn, thread_id, user_id, internal):
    messages, _, drafts = _tables(internal)
    row = conn.execute(f"""
        SELECT d.body AS body, d.updated_at AS updated_at, o.id AS reply_id, o.sender_name AS reply_sender,
               o.body AS reply_body, o.file_name AS reply_file
        FROM {drafts} d
        LEFT JOIN {messages} o ON o.id = d.reply_to_id AND o.thread_id = d.thread_id AND o.deleted_at IS NULL
        WHERE d.user_id = ? AND d.thread_id = ?
    """, (user_id, thread_id)).fetchone()
    return {"body": row["body"], "replyTo": _quoted(row), "updatedAt": row["updated_at"]} if row else None


def _save_draft(conn, thread_id, user_id, payload, internal):
    body = payload.get("body", "")
    if not isinstance(body, str) or len(body) > 5000 or "\x00" in body:
        raise ValueError("Use up to 5,000 characters per message.")
    reply_to = _reply_target(conn, thread_id, payload, internal)
    drafts = _tables(internal)[2]
    if not body.strip() and not reply_to:
        conn.execute(f"DELETE FROM {drafts} WHERE user_id = ? AND thread_id = ?", (user_id, thread_id))
        return {"draft": None}
    conn.execute(f"""
        INSERT INTO {drafts} (user_id, thread_id, body, reply_to_id, updated_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (user_id, thread_id) DO UPDATE
        SET body = excluded.body, reply_to_id = excluded.reply_to_id, updated_at = excluded.updated_at
    """, (user_id, thread_id, body, reply_to, _timestamp()))
    return {"draft": _read_draft(conn, thread_id, user_id, internal)}


def _visible_thread(conn, thread_id, client_ids, *, lock=False):
    suffix = " FOR NO KEY UPDATE OF t" if lock else ""
    row = conn.execute(THREAD_SELECT + " WHERE t.id = ?" + suffix, (thread_id,)).fetchone()
    return row if row and (client_ids is None or row["client_id"] in client_ids) else None


def list_threads(client_ids, user_id):
    if client_ids is not None and not client_ids:
        return []
    filter_clause = ""
    params = ()
    if client_ids is not None:
        params = tuple(client_ids)
        filter_clause = " WHERE t.client_id IN (" + ", ".join("?" for _ in params) + ")"
    with get_connection() as conn:
        drafts = _drafts_by_thread(conn, user_id, False)
        return [{**_thread(row), "draft": drafts.get(row["id"], "")} for row in conn.execute(
            THREAD_SELECT + filter_clause + " ORDER BY COALESCE(m.created_at, t.created_at) DESC, t.id DESC", params,
        )]


def open_thread(client_id, client_ids, *, subject=None, fresh=False, user=None):
    """Open a conversation with a client.

    Without ``fresh`` this returns the client's latest open conversation, starting one only
    when none is open. With ``fresh`` (New chat) it starts a new conversation, unless an
    open one with the same topic has no messages yet, so a repeated click opens one.
    """
    if not isinstance(client_id, str) or not client_id or (client_ids is not None and client_id not in client_ids):
        return None
    subject = _subject(subject)
    with get_connection() as conn:
        client = conn.execute("SELECT company_name FROM clients WHERE id = ? AND deleted_at IS NULL", (client_id,)).fetchone()
        if not client:
            return None
        # Two requests at once must not both start a conversation.
        lock_writes(conn, "chat_threads")
        reuse = " AND t.subject = ? AND " + EMPTY_THREAD.format(table="chat_messages") if fresh else ""
        existing = conn.execute(
            THREAD_SELECT + f" WHERE t.client_id = ? AND t.archived_at = ''{reuse} ORDER BY t.created_at DESC, t.id DESC LIMIT 1",
            (client_id, subject) if fresh else (client_id,),
        ).fetchone()
        if existing:
            return _thread(existing)
        thread_id = f"CHT-{uuid4().hex}"
        conn.execute(
            "INSERT INTO chat_threads (id, client_id, created_at, subject) VALUES (?, ?, ?, ?)",
            (thread_id, client_id, _timestamp(), subject),
        )
        if fresh and user:
            _record_activity(conn, user["name"], "started a new client conversation", client["company_name"], client_id)
        return _thread(conn.execute(THREAD_SELECT + " WHERE t.id = ?", (thread_id,)).fetchone())


def read_thread(thread_id, client_ids, before, user_id):
    with get_connection(snapshot=True) as conn:
        row = _visible_thread(conn, thread_id, client_ids)
        if row is None:
            return None
        waiting = telegram_alerts.waiting(conn, user_id, thread_id)
        result = {
            "thread": _thread(row), **_read_messages(conn, thread_id, before, user_id=user_id),
            "draft": _read_draft(conn, thread_id, user_id, False),
        }
    if waiting:
        telegram_alerts.seen(user_id, thread_id)
    return result


def save_draft(thread_id, client_ids, payload, user):
    with get_connection() as conn:
        if _visible_thread(conn, thread_id, client_ids) is None:
            return None
        return _save_draft(conn, thread_id, user["id"], payload, False)


def _read_messages(conn, thread_id, before, viewer=None, user_id=None):
    condition = "AND m.created_seq < ?" if before is not None else ""
    params = (thread_id, before) if before is not None else (thread_id,)
    messages = conn.execute(
        _message_select(viewer is not None)
        + f" WHERE m.thread_id = ? AND m.deleted_at IS NULL {condition} ORDER BY m.created_seq DESC LIMIT 101",
        params,
    ).fetchall()
    return {
        "messages": [_message(message, viewer, user_id) for message in reversed(messages[:100])],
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
            conn.execute(
                "UPDATE chat_threads SET archived_at = ?, ended_by = ? WHERE id = ?",
                (_timestamp() if archived else "", user["name"] if archived else "", thread_id),
            )
            activity = "ended a client conversation" if archived else "reopened a client conversation"
            _record_activity(conn, user["name"], activity, row["company_name"], row["client_id"])
            row = _visible_thread(conn, thread_id, client_ids)
        return _thread(row)


def send_message(thread_id, client_ids, payload, user):
    with get_connection() as conn:
        row = _visible_thread(conn, thread_id, client_ids, lock=True)
        if row is None:
            return None
        def alert():
            if user["role"] == USER:
                telegram_alerts.staff(conn, "communicationsManage", row["client_id"], "client_message", f"/communications?thread={thread_id}",
                                      topic=thread_id, name=user["name"], client=row["company_name"])
            else:
                telegram_alerts.company(conn, row["client_id"], "message", f"/portal/messages?thread={thread_id}",
                                        topic=thread_id, name=user["name"])
        return _store_message(conn, thread_id, payload, user, blocked=ENDED if row["archived_at"] else "", alert=alert)


def _store_message(conn, thread_id, payload, user, *, alert, internal=False, blocked=""):
    """Save a message once per request ID. ``alert`` tells the other side when it is new."""
    body = payload.get("body", "").strip()
    if len(body) > 5000 or "\x00" in body:
        raise ValueError("Use up to 5,000 characters per message.")
    request_id = payload.get("requestId", uuid4().hex)
    if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9-]{16,64}", request_id):
        raise ValueError("Enter a valid message request ID.")
    message_key = f"{thread_id}:{user['id']}:{request_id}"
    message_id = f"MSG-{_token_hash(message_key)}"
    table, replies, drafts = _tables(internal)
    select = _message_select(internal) + " WHERE m.id = ?"
    viewer = user["id"] if internal else None
    existing = conn.execute(select, (message_id,)).fetchone()
    if existing:
        if existing["deleted_at"]:
            raise ValueError("This message was deleted.")
        return _message(existing, viewer, user["id"])
    if blocked:
        raise ValueError(blocked)
    reply_to = _reply_target(conn, thread_id, payload, internal)
    attachment = _attachment(payload)
    if not body and attachment is None:
        raise ValueError("Enter a message or choose an attachment.")
    stored = files.claim(conn, attachment) if attachment else None
    name, key, size = (stored.name, stored.key, stored.size) if stored else ("", "", None)
    sender_field = "sender_id" if internal else "sender_type"
    sender = user["id"] if internal else ("customer" if user["role"] == USER else "staff")
    author = "" if internal else ", sender_user_id"
    conn.execute(f"""
        INSERT INTO {table} (id, thread_id, sender_name, {sender_field}, body, created_at, file_name, file_key, file_bytes{author})
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?{", ?" if author else ""})
    """, (message_id, thread_id, user["name"], sender, body, _timestamp(), name, key, size, *(() if internal else (user["id"],))))
    if reply_to:
        conn.execute(f"INSERT INTO {replies} (message_id, reply_to_id) VALUES (?, ?)", (message_id, reply_to))
    alert()
    # Sending replaces the sender's saved draft for this conversation.
    conn.execute(f"DELETE FROM {drafts} WHERE user_id = ? AND thread_id = ?", (user["id"], thread_id))
    return _message(conn.execute(select, (message_id,)).fetchone(), viewer, user["id"])


def get_attachment(thread_id, message_id, client_ids):
    with get_connection(snapshot=True) as conn:
        if _visible_thread(conn, thread_id, client_ids) is not None:
            return _read_attachment(conn, thread_id, message_id)


def _read_attachment(conn, thread_id, message_id, *, internal=False):
    table = "staff_chat_messages" if internal else "chat_messages"
    row = conn.execute(f"""
        SELECT file_name, file_content, file_key FROM {table} WHERE id = ? AND thread_id = ? AND deleted_at IS NULL
    """, (message_id, thread_id)).fetchone()
    if row and row["file_name"]:
        return files.body(row["file_name"], row["file_key"], row["file_content"])


def _delete_message(conn, thread_id, message_id, user, internal):
    """Mark the caller's own message deleted. The row and its file stay in the database."""
    table = _tables(internal)[0]
    author = "sender_id" if internal else "sender_user_id"
    deleted = conn.execute(f"""
        UPDATE {table} SET deleted_at = ?, deleted_by = ?
        WHERE id = ? AND thread_id = ? AND {author} = ? AND deleted_at IS NULL
    """, (_timestamp(), user["name"], message_id, thread_id, user["id"]))
    return True if deleted.rowcount else None


def delete_message(thread_id, message_id, client_ids, user):
    with get_connection() as conn:
        if _visible_thread(conn, thread_id, client_ids, lock=True) is not None:
            return _delete_message(conn, thread_id, message_id, user, False)


def delete_customer_message(client_id, message_id, user):
    """Delete a file message from the portal's My files list: the sender's own messages only."""
    with get_connection() as conn:
        # The company may have several conversations; find the one holding this message.
        row = conn.execute("""
            SELECT t.id FROM chat_messages m JOIN chat_threads t ON t.id = m.thread_id
            WHERE m.id = ? AND t.client_id = ? FOR NO KEY UPDATE OF t
        """, (message_id, client_id)).fetchone()
        if row:
            return _delete_message(conn, row["id"], message_id, user, False)


def delete_staff_message(thread_id, message_id, user):
    with get_connection() as conn:
        if _staff_thread_row(conn, thread_id, user["id"], lock=True):
            return _delete_message(conn, thread_id, message_id, user, True)


# One-to-one conversations use the staff_chat tables for two groups that never mix:
# staff with staff (``company`` is None), and portal users of one company with each
# other (``company`` is that client id). Staff and customers talk in the company chat.
def _eligible_peer(role, status, peer_company, company):
    if status != "Active":
        return False
    if company is None:
        return allows(role, "internalChat")
    return role == USER and peer_company == company


def _staff_thread(row, company=None):
    return {
        "id": row["id"],
        "recipientId": row["peer_id"],
        "recipientName": row["peer_name"],
        "subject": row["subject"],
        "createdAt": row["created_at"],
        "archivedAt": row["archived_at"],
        "endedBy": row["ended_by"],
        "canSend": _eligible_peer(row["peer_role"], row["peer_status"], row["peer_client_id"], company),
        "lastMessageAt": row["last_message_at"] or row["created_at"],
        "lastMessage": (row["last_message"] or row["last_file"] or "")[:160],
    }


def staff_inbox(user_id, company=None):
    roles = ", ".join("?" for _ in STAFF_ROLES)
    with get_connection(snapshot=True) as conn:
        rows = conn.execute(
            STAFF_THREAD_SELECT + " ORDER BY COALESCE(m.created_at, t.created_at) DESC, t.id DESC",
            (user_id, user_id, user_id),
        )
        drafts = _drafts_by_thread(conn, user_id, True)
        threads = [{**_staff_thread(row, company), "draft": drafts.get(row["id"], "")} for row in rows]
        if company is None:
            members = conn.execute(f"""
                SELECT id, name, department FROM users
                WHERE id <> ? AND status = 'Active' AND role IN ({roles})
                ORDER BY lower(name), id
            """, (user_id, *STAFF_ROLES))
        else:
            members = conn.execute("""
                SELECT u.id, u.name, '' AS department FROM users u
                JOIN portal_memberships m ON m.user_id = u.id
                WHERE m.client_id = ? AND u.id <> ? AND u.status = 'Active' AND u.role = ?
                ORDER BY lower(u.name), u.id
            """, (company, user_id, USER))
        members = [dict(row) for row in members]
    return {"threads": threads, "members": members}


def open_staff_thread(user_id, recipient_id, company=None, *, subject=None, fresh=False):
    """Open a one-to-one conversation; ``fresh`` works as in ``open_thread``."""
    if not isinstance(recipient_id, str) or not recipient_id or recipient_id == user_id:
        return None
    subject = _subject(subject)
    first, second = sorted((user_id, recipient_id))
    with get_connection() as conn:
        peer = conn.execute("""
            SELECT u.status, u.role, m.client_id FROM users u
            LEFT JOIN portal_memberships m ON m.user_id = u.id WHERE u.id = ?
        """, (recipient_id,)).fetchone()
        if not peer or not _eligible_peer(peer["role"], peer["status"], peer["client_id"], company):
            return None
        lock_writes(conn, "staff_chat_threads")
        reuse = " AND t.subject = ? AND " + EMPTY_THREAD.format(table="staff_chat_messages") if fresh else ""
        row = conn.execute(
            STAFF_THREAD_SELECT + f" AND t.first_user_id = ? AND t.second_user_id = ? AND t.archived_at = ''{reuse}"
            " ORDER BY t.created_at DESC, t.id DESC LIMIT 1",
            (user_id, user_id, user_id, first, second, *((subject,) if fresh else ())),
        ).fetchone()
        if row is None:
            thread_id = f"INT-{uuid4().hex}"
            conn.execute("""
                INSERT INTO staff_chat_threads (id, first_user_id, second_user_id, created_at, subject)
                VALUES (?, ?, ?, ?, ?)
            """, (thread_id, first, second, _timestamp(), subject))
            row = _staff_thread_row(conn, thread_id, user_id)
        return _staff_thread(row, company)


def update_staff_archive(thread_id, archived, user):
    """End or reopen a staff conversation. Either participant may do either."""
    if not isinstance(archived, bool):
        raise ValueError("Choose whether to end the conversation.")
    with get_connection() as conn:
        row = _staff_thread_row(conn, thread_id, user["id"], lock=True)
        if row is None:
            return None
        if archived != bool(row["archived_at"]):
            conn.execute(
                "UPDATE staff_chat_threads SET archived_at = ?, ended_by = ? WHERE id = ?",
                (_timestamp() if archived else "", user["name"] if archived else "", thread_id),
            )
            row = _staff_thread_row(conn, thread_id, user["id"])
        return _staff_thread(row)


def _staff_thread_row(conn, thread_id, user_id, *, lock=False):
    suffix = " FOR NO KEY UPDATE OF t" if lock else ""
    return conn.execute(
        STAFF_THREAD_SELECT + " AND t.id = ?" + suffix, (user_id, user_id, user_id, thread_id),
    ).fetchone()


def read_staff_thread(thread_id, user_id, before, company=None):
    with get_connection(snapshot=True) as conn:
        row = _staff_thread_row(conn, thread_id, user_id)
        if not row:
            return None
        waiting = telegram_alerts.waiting(conn, user_id, thread_id)
        result = {
            "thread": _staff_thread(row, company), **_read_messages(conn, thread_id, before, viewer=user_id),
            "draft": _read_draft(conn, thread_id, user_id, True),
        }
    if waiting:
        telegram_alerts.seen(user_id, thread_id)
    return result


def save_staff_draft(thread_id, payload, user):
    with get_connection() as conn:
        if _staff_thread_row(conn, thread_id, user["id"]):
            return _save_draft(conn, thread_id, user["id"], payload, True)


def send_staff_message(thread_id, payload, user, company=None):
    with get_connection() as conn:
        row = _staff_thread_row(conn, thread_id, user["id"], lock=True)
        if row:
            unavailable = "This team member is no longer available." if company is None else "This colleague is no longer available."
            blocked = ENDED if row["archived_at"] else "" if _staff_thread(row, company)["canSend"] else unavailable
            path = "/communications?view=internal" if company is None else "/portal/messages?view=colleagues"
            return _store_message(conn, thread_id, payload, user, internal=True, blocked=blocked, alert=lambda: telegram_alerts.person(
                conn, row["peer_id"], "message", f"{path}&thread={thread_id}", topic=thread_id, name=user["name"]))


def get_staff_attachment(thread_id, message_id, user_id):
    with get_connection(snapshot=True) as conn:
        if _staff_thread_row(conn, thread_id, user_id):
            return _read_attachment(conn, thread_id, message_id, internal=True)
