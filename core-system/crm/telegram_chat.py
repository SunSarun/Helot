"""Private text conversations with subscribers of the configured Telegram bot."""

from . import contact_messages, telegram, telegram_bot
from .database import get_connection


def receive(conn, chat_id, message, update_id):
    """Store once in the same transaction as the bot's polling offset."""
    text = message.get("text") or message.get("caption")
    if not isinstance(text, str) or not text.strip() or type(update_id) is not int:
        return
    conn.execute("""
        INSERT INTO telegram_chat_messages (bot_id, chat_id, client_id, request_id, body, status, created_at)
        SELECT b.bot_id, s.chat_id, c.client_id, ?, ?, 'Received', COALESCE(to_timestamp(?), now())
        FROM telegram_subscribers s CROSS JOIN telegram_bot_state b
        LEFT JOIN company_contacts c ON c.id = s.contact_id
        WHERE s.chat_id = ? AND b.singleton
        ON CONFLICT DO NOTHING
    """, (str(update_id), text, message.get("date"), chat_id))


def _subscribers(conn, clients, chat_id=None):
    # None grants access to unmatched subscribers for managers. An empty client list grants none.
    return conn.execute("""
        SELECT s.chat_id, s.display_name, s.username, s.status, s.contact_id,
               c.name, c.client_id, c.archived, company.company_name
        FROM telegram_subscribers s
        LEFT JOIN company_contacts c ON c.id = s.contact_id
        LEFT JOIN clients company ON company.id = c.client_id
        WHERE (?::text IS NULL OR s.chat_id = ?)
          AND (s.contact_id IS NULL OR c.id IS NOT NULL)
          AND (? OR (c.client_id = ANY(?) AND c.archived = 0))
        ORDER BY s.updated_at DESC, s.chat_id
    """, (chat_id, chat_id, clients is None, clients or [])).fetchall()


def _message(row):
    return {"id": str(row["id"]), "text": row["body"], "sender": row["sender_name"],
            "status": row["status"], "error": row["error"], "at": row["created_at"].isoformat()}


def inbox(clients, selected):
    with get_connection(snapshot=True) as conn:
        status = telegram_bot.status(conn)
        bot_id = telegram_bot._state(conn)["bot_id"]
        subscribers = _subscribers(conn, clients)
        by_id = {row["chat_id"]: row for row in subscribers}
        if selected and selected not in by_id:
            return None
        # Agents see only messages recorded for the subscriber's current company.
        last = {row["chat_id"]: row for row in conn.execute("""
            SELECT DISTINCT ON (m.chat_id) m.* FROM telegram_chat_messages m
            JOIN telegram_subscribers s ON s.chat_id = m.chat_id
            LEFT JOIN company_contacts c ON c.id = s.contact_id
            WHERE m.bot_id = ? AND m.chat_id = ANY(?) AND (? OR m.client_id = c.client_id)
            ORDER BY m.chat_id, m.id DESC
        """, (bot_id, list(by_id), clients is None))}
        threads = []
        for row in subscribers:
            latest = last.get(row["chat_id"])
            threads.append({
                "id": row["chat_id"], "name": row["name"] or row["display_name"] or row["username"] or row["chat_id"],
                "company": row["company_name"] or "", "username": row["username"],
                "active": row["status"] == "Active" and not row["archived"],
                "contactId": row["contact_id"], "last": latest["body"][:100] if latest else "",
            })
        threads.sort(key=lambda item: last.get(item["id"], {}).get("id", 0), reverse=True)
        messages = []
        if selected:
            rows = conn.execute("""
                SELECT * FROM telegram_chat_messages WHERE bot_id = ? AND chat_id = ?
                  AND (? OR client_id = ?) ORDER BY id DESC LIMIT 200
            """, (bot_id, selected, clients is None, by_id[selected]["client_id"])).fetchall()
            messages = [_message(row) for row in reversed(rows)]
        return {"threads": threads, "messages": messages, "configured": status["tokenConfigured"],
                "listening": status["listening"], "bot": status["botUsername"], "botId": bot_id}


def send(clients, chat_id, user, payload):
    _, request_id, _, text = contact_messages.validate({**payload, "channel": "Telegram", "subject": ""})
    token = telegram.current_token()
    if not token:
        raise ValueError("The Telegram bot is not configured. Ask an administrator to update Telegram settings.")
    bot_id = telegram_bot._bot_id(token)
    with get_connection() as conn:
        conn.execute("SELECT chat_id FROM telegram_subscribers WHERE chat_id = ? FOR UPDATE", (chat_id,))
        rows = _subscribers(conn, clients, chat_id)
        if not rows or rows[0]["contact_id"] != payload.get("contactId"):
            return None
        target = rows[0]
        if target["status"] != "Active" or target["archived"]:
            raise ValueError("This Telegram chat is inactive.")
        if bot_id != payload.get("botId") or bot_id != telegram_bot._state(conn)["bot_id"]:
            raise ValueError("Refresh the Telegram conversation before sending.")
        args = (bot_id, user["id"], request_id)
        row = conn.execute("""
            INSERT INTO telegram_chat_messages (bot_id, sender_id, request_id, chat_id, client_id, sender_name, body, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Sending') ON CONFLICT DO NOTHING RETURNING *
        """, (*args, chat_id, target["client_id"], user["name"], text)).fetchone()
        if not row:
            previous = conn.execute("""
                SELECT * FROM telegram_chat_messages WHERE bot_id = ? AND sender_id = ? AND request_id = ?
            """, args).fetchone()
            if (previous["chat_id"], previous["body"], previous["client_id"]) != (chat_id, text, target["client_id"]):
                raise ValueError("This send request was already used for a different message.")
            return _message(previous)
    outcome, error = contact_messages.deliver("Telegram", chat_id, "", text, token=token,
                                              blocked="This Telegram chat is inactive.")
    with get_connection() as conn:
        saved = conn.execute("UPDATE telegram_chat_messages SET status = ?, error = ? WHERE id = ? RETURNING *",
                             (outcome, error, row["id"])).fetchone()
        return _message(saved)
