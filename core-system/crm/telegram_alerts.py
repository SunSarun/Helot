"""Telegram notifications: the bot tells each person about updates that concern them.

Every account, staff or client, has at most one chat (``telegram_alerts``). It is connected from
Settings with a one-time link to the bot, or by linking the Telegram Mini App, and the person turns
the notifications on or off in Settings, or with /stop and /start in the bot.

The functions that change records call ``staff``, ``colleague``, ``person`` or ``company`` inside
their own transaction, so a change that fails notifies nobody. Those only add rows to
``telegram_alert_queue``, and only for people who are connected and switched on. The bot worker
(``scripts/telegram_bot.py``) sends them with ``run_forever``. A notification names the record but
never quotes a message, a note or a file, because it leaves the CRM.
"""

import hashlib
import json
import logging
import secrets
import time
from urllib.parse import quote

from . import access, telegram
from .database import get_connection

LOGGER = logging.getLogger(__name__)
LINK_MINUTES = 15
CHECK_SECONDS = 3
BATCH = 20
MAX_ATTEMPTS = 5
# Updates that waited longer than this (the bot was off) are dropped instead of arriving in a flood.
MAX_AGE_HOURS = 12
# Kinds that wait a little. Several updates to one ``topic`` meanwhile become one notification, and
# opening the conversation in the CRM cancels it (``seen``).
WAIT_SECONDS = {"message": 20, "client_message": 20, "telegram_message": 20, "service_updated": 60, "service_finished": 60}

# News of a message. People can switch these off and keep the rest (user_settings.message_alerts).
MESSAGES = ("message", "client_message", "telegram_message")
# Notifications with amounts, for people who may see invoices.
BILLS = ("invoice_issued", "payment_received")

LANGUAGES = ("en", "km", "zh-CN")
TEXT = {
    # To staff.
    "task_assigned": ("New task for you: {task}\n{client} · due {due}", "កិច្ចការថ្មីសម្រាប់អ្នក៖ {task}\n{client} · ផុតកំណត់ {due}", "您有新任务：{task}\n{client} · 截止 {due}"),
    "task_reminder": ("Task reminder: {task}\n{client} · due {due}", "រំលឹកកិច្ចការ៖ {task}\n{client} · ផុតកំណត់ {due}", "任务提醒：{task}\n{client} · 截止 {due}"),
    "consultation": ("New consultation request: {client}\n{name} · {service}", "សំណើប្រឹក្សាថ្មី៖ {client}\n{name} · {service}", "新的咨询请求：{client}\n{name} · {service}"),
    "service_requested": ("{client} requested a service: {service}", "{client} បានស្នើសេវាកម្ម៖ {service}", "{client} 申请了服务：{service}"),
    "details_requested": ("{client} asked to change its company details.", "{client} បានស្នើកែប្រែព័ត៌មានក្រុមហ៊ុន។", "{client} 申请修改公司信息。"),
    "document_uploaded": ("{client} uploaded a document: {document}", "{client} បានផ្ទុកឡើងឯកសារ៖ {document}", "{client} 上传了文件：{document}"),
    "preview_payment": ("Preview payment of {amount} on {invoice}\n{client} · no money was charged", "ការទូទាត់សាកល្បង {amount} លើ {invoice}\n{client} · មិនបានកាត់ប្រាក់ទេ", "{invoice} 的预览付款 {amount}\n{client} · 未实际扣款"),
    "ready_to_bill": ("Ready to bill: {service}\n{client}", "រួចរាល់សម្រាប់ចេញវិក្កយបត្រ៖ {service}\n{client}", "可以开票：{service}\n{client}"),
    "telegram_message": ("New Telegram message from {name}", "សារ Telegram ថ្មីពី {name}", "来自 {name} 的新 Telegram 消息"),
    "client_message": ("New message from {name}\n{client}", "សារថ្មីពី {name}\n{client}", "来自 {name} 的新消息\n{client}"),
    # To staff and clients.
    "message": ("New message from {name}", "សារថ្មីពី {name}", "来自 {name} 的新消息"),
    # To the client's portal accounts.
    "invoice_issued": ("New invoice {invoice}\nTotal {amount} · due {due}", "វិក្កយបត្រថ្មី {invoice}\nសរុប {amount} · ផុតកំណត់ {due}", "新发票 {invoice}\n总额 {amount} · 截止 {due}"),
    "payment_received": ("Payment received: {amount}\n{invoice}", "បានទទួលការទូទាត់៖ {amount}\n{invoice}", "已收到付款：{amount}\n{invoice}"),
    "report_shared": ("New report: {report}", "របាយការណ៍ថ្មី៖ {report}", "新报告：{report}"),
    "service_started": ("New service: {service}", "សេវាកម្មថ្មី៖ {service}", "新服务：{service}"),
    "service_updated": ("Your service was updated: {service}", "សេវាកម្មរបស់អ្នកមានការធ្វើបច្ចុប្បន្នភាព៖ {service}", "您的服务有更新：{service}"),
    "service_finished": ("Your service is finished: {service}", "សេវាកម្មរបស់អ្នកបានបញ្ចប់៖ {service}", "您的服务已完成：{service}"),
    "service_declined": ("Your request for {service} was answered.", "សំណើរបស់អ្នកសម្រាប់ {service} ត្រូវបានឆ្លើយតប។", "您对 {service} 的申请已有答复。"),
    "details_approved": ("Your company detail changes were approved.", "ការកែប្រែព័ត៌មានក្រុមហ៊ុនរបស់អ្នកត្រូវបានអនុម័ត។", "您的公司信息修改已获批准。"),
    "details_declined": ("Your company detail changes were declined.", "ការកែប្រែព័ត៌មានក្រុមហ៊ុនរបស់អ្នកត្រូវបានបដិសេធ។", "您的公司信息修改被拒绝。"),
    "document_accepted": ("Your document was accepted: {document}", "ឯកសាររបស់អ្នកត្រូវបានទទួលយក៖ {document}", "您的文件已通过：{document}"),
    "document_returned": ("Please upload this document again: {document}", "សូមផ្ទុកឡើងឯកសារនេះម្តងទៀត៖ {document}", "请重新上传此文件：{document}"),
    "file_shared": ("Shared with you in Files: {file}", "បានចែករំលែកជាមួយអ្នកក្នុងឯកសារ៖ {file}", "“文件”中有新的共享内容：{file}"),
    # From the bot itself.
    "connected": ("Hello {name}. CRM notifications will arrive here. Turn them off in Settings, or send /stop.", "សួស្តី {name}។ ការជូនដំណឹងពី CRM នឹងមកដល់ទីនេះ។ បិទវានៅក្នុងការកំណត់ ឬផ្ញើ /stop។", "您好，{name}。CRM 通知将发送到这里。您可以在设置中关闭，或发送 /stop。"),
    "turned_on": ("CRM notifications are on. Turn them off in Settings, or send /stop.", "ការជូនដំណឹងពី CRM ត្រូវបានបើក។ បិទវានៅក្នុងការកំណត់ ឬផ្ញើ /stop។", "CRM 通知已开启。您可以在设置中关闭，或发送 /stop。"),
    "open": ("Open", "បើក", "打开"),
}


def text(kind, language, **details):
    column = LANGUAGES.index(language) if language in LANGUAGES else 0
    if details.get("due"):
        details["due"] = _date(details["due"], language)
    return TEXT[kind][column].format(**details)


def _date(value, language):
    from .repository import parse_date
    day = parse_date(value)
    if not day or language not in ("km", "zh-CN"):
        return value
    return f"{day.year}年{day.month}月{day.day}日" if language == "zh-CN" else day.strftime("%d/%m/%Y")


# --- Who hears about an update -------------------------------------------------------------------

READY = "a.enabled AND a.chat_id <> '' AND u.status = 'Active' AND u.deleted_at IS NULL"
WANTS_MESSAGES = "NOT EXISTS (SELECT 1 FROM user_settings w WHERE w.user_id = u.id AND NOT w.message_alerts)"


def _wants(kind):
    return f"{READY} AND {WANTS_MESSAGES}" if kind in MESSAGES else READY


def _queue(conn, user_ids, kind, path, topic, details):
    if not user_ids:
        return
    details = json.dumps({key: str(value)[:200] for key, value in details.items()}, ensure_ascii=False)
    for user_id in user_ids:
        conn.execute("""
            INSERT INTO telegram_alert_queue (user_id, kind, details, path, topic, send_at)
            VALUES (?, ?, ?, ?, ?, now() + make_interval(secs => ?))
            ON CONFLICT (user_id, topic) WHERE topic <> '' AND attempts = 0
            DO UPDATE SET kind = excluded.kind, details = excluded.details, path = excluded.path
        """, (user_id, kind, details, path, topic, WAIT_SECONDS.get(kind, 0)))


def staff(conn, permission, client_id, kind, path, *, actor="", topic="", skip_chat="", **details):
    """Everyone on the team who has ``permission`` and sees the client, except ``actor`` (a name).

    An empty ``client_id`` (nobody's record yet) reaches only people who see every client.
    """
    people = [row for row in conn.execute(f"""
        SELECT u.id, u.name, u.role, u.assigned_clients, a.chat_id,
               (SELECT COUNT(*) FROM users o WHERE o.name = u.name AND o.role NOT IN ('Customer', 'User')) = 1 AS unique_name
        FROM telegram_alerts a JOIN users u ON u.id = a.user_id WHERE {_wants(kind)}
    """).fetchall() if access.allows(row["role"], permission) and row["name"] != actor and row["chat_id"] != skip_chat]
    if not people:
        return
    client = conn.execute(
        "SELECT id, code, company_name, assigned_manager FROM clients WHERE id = ? AND deleted_at IS NULL", (client_id or "",),
    ).fetchone()
    _queue(conn, [
        person["id"] for person in people
        if access.allows(person["role"], "clientsAll") or (client and access.sees_client(
            person["assigned_clients"], access.agent_name(person["role"], person["name"], person["unique_name"]),
            client["id"], client["code"], client["company_name"], client["assigned_manager"]))
    ], kind, path, topic, details)


def colleague(conn, name, kind, path, *, actor="", **details):
    """The team member a record is assigned to. Records keep only the name, so it must be one person's."""
    if name == actor:
        return
    rows = conn.execute("""
        SELECT id FROM users WHERE name = ? AND status = 'Active' AND deleted_at IS NULL AND role NOT IN ('Customer', 'User')
    """, (name,)).fetchall()
    if len(rows) == 1:
        person(conn, rows[0]["id"], kind, path, **details)


def person(conn, user_id, kind, path, *, topic="", **details):
    rows = conn.execute(
        f"SELECT u.id FROM telegram_alerts a JOIN users u ON u.id = a.user_id WHERE {_wants(kind)} AND u.id = ?", (user_id,)).fetchall()
    _queue(conn, [row["id"] for row in rows], kind, path, topic, details)


def company(conn, client_id, kind, path, *, topic="", **details):
    """The client's portal accounts."""
    rows = conn.execute(f"""
        SELECT u.id FROM telegram_alerts a JOIN users u ON u.id = a.user_id
        JOIN portal_memberships m ON m.user_id = u.id JOIN clients c ON c.id = m.client_id AND c.deleted_at IS NULL
        WHERE {_wants(kind)} AND m.client_id = ? AND u.role IN ('Customer', 'User')
    """, (client_id,)).fetchall()
    _queue(conn, [row["id"] for row in rows], kind, path, topic, details)


def seen(user_id, topic):
    """The person has the conversation open, so a notification still waiting is not needed."""
    with get_connection() as conn:
        conn.execute("DELETE FROM telegram_alert_queue WHERE user_id = ? AND topic = ? AND attempts = 0", (user_id, topic))


def waiting(conn, user_id, topic):
    return conn.execute(
        "SELECT 1 FROM telegram_alert_queue WHERE user_id = ? AND topic = ? AND attempts = 0", (user_id, topic)).fetchone() is not None


# --- The connection between an account and a chat ------------------------------------------------

def _hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def settings(user_id):
    with get_connection(snapshot=True) as conn:
        row = conn.execute("SELECT * FROM telegram_alerts WHERE user_id = ?", (user_id,)).fetchone()
        messages = wants_messages(conn, user_id)
    connected = bool(row and row["chat_id"])
    return {
        "available": bool(telegram.current_token()),
        "connected": connected,
        "enabled": connected and row["enabled"],
        "telegramName": row["telegram_name"] if connected else "",
        "messages": messages,
    }


def wants_messages(conn, user_id):
    return conn.execute("SELECT 1 FROM user_settings WHERE user_id = ? AND NOT message_alerts", (user_id,)).fetchone() is None


def set_messages(user_id, wanted):
    """Whether to tell this person about new messages, in the CRM (telegram_chat.unread) and on Telegram."""
    if not isinstance(wanted, bool):
        raise ValueError("Choose whether to receive notifications.")
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO user_settings (user_id, message_alerts) VALUES (?, ?)
            ON CONFLICT (user_id) DO UPDATE SET message_alerts = excluded.message_alerts
        """, (user_id, wanted))
        if not wanted:
            conn.execute("DELETE FROM telegram_alert_queue WHERE user_id = ? AND kind = ANY(?)", (user_id, list(MESSAGES)))
    return settings(user_id)


def connect_link(user_id):
    """A link that connects whoever opens it to this account's notifications: once, for 15 minutes."""
    from . import telegram_bot
    if not telegram.current_token():
        raise ValueError("The Telegram bot is not set up yet. Ask your administrator to connect it in Settings.")
    username = telegram_bot.bot_username()
    token = secrets.token_urlsafe(24)
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO telegram_alert_links (user_id, token_hash, expires_at) VALUES (?, ?, ?)
            ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at
        """, (user_id, _hash(token), int(time.time()) + LINK_MINUTES * 60))
    return {"link": f"https://t.me/{username}?start={token}", "minutes": LINK_MINUTES}


def attach(conn, user_id, chat_id, name, *, turn_on=False):
    """Send this account's notifications to this chat, and no other account's."""
    conn.execute("UPDATE telegram_alerts SET chat_id = '', telegram_name = '' WHERE chat_id = ? AND user_id <> ?", (chat_id, user_id))
    conn.execute("""
        INSERT INTO telegram_alerts (user_id, chat_id, telegram_name) VALUES (?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET chat_id = excluded.chat_id, telegram_name = excluded.telegram_name,
            enabled = telegram_alerts.enabled OR ?
    """, (user_id, chat_id, name[:128], turn_on))


def start_for_linked_accounts(conn):
    conn.execute("""
        INSERT INTO telegram_alerts (user_id, chat_id) SELECT user_id, telegram_user_id::text FROM telegram_app_links ON CONFLICT DO NOTHING
    """)


def accept_link(conn, token, chat_id, name):
    """Connect a chat that pressed Start on a link from Settings. Returns the reply, or None for any other link."""
    row = conn.execute("""
        DELETE FROM telegram_alert_links l USING users u
        WHERE l.token_hash = ? AND l.expires_at > ? AND u.id = l.user_id AND u.status = 'Active' AND u.deleted_at IS NULL
        RETURNING u.id, u.name
    """, (_hash(token), int(time.time()))).fetchone()
    if not row:
        return None
    attach(conn, row["id"], chat_id, name, turn_on=True)
    return text("connected", _language(conn, row["id"]), name=row["name"])


def detach(conn, user_id, chat_id=None):
    """Forget the account's chat (only if it is ``chat_id``, when given). The on/off choice is kept."""
    done = conn.execute("""
        UPDATE telegram_alerts SET chat_id = '', telegram_name = '' WHERE user_id = ? AND (?::text IS NULL OR chat_id = ?) RETURNING user_id
    """, (user_id, chat_id, chat_id)).fetchone()
    if done:
        conn.execute("DELETE FROM telegram_alert_queue WHERE user_id = ?", (user_id,))


def disconnect(user_id):
    with get_connection() as conn:
        detach(conn, user_id)
    return settings(user_id)


def _language(conn, user_id):
    row = conn.execute("SELECT language FROM user_settings WHERE user_id = ?", (user_id,)).fetchone()
    return row["language"] if row else ""


def set_enabled(user_id, enabled):
    if not isinstance(enabled, bool):
        raise ValueError("Choose whether to receive notifications.")
    with get_connection(snapshot=True) as conn:
        row = conn.execute("SELECT * FROM telegram_alerts WHERE user_id = ? AND chat_id <> ''", (user_id,)).fetchone()
        language = _language(conn, user_id)
    if not row:
        raise ValueError("Connect Telegram first.")
    if enabled and not row["enabled"]:
        # Say so in the chat. This also finds out now, not at the next update, that the bot is blocked there.
        token = telegram.current_token()
        if not token:
            raise ValueError("The Telegram bot is not set up yet. Ask your administrator to connect it in Settings.")
        try:
            telegram.call(token, "sendMessage", {"chat_id": row["chat_id"], "text": text("turned_on", language)})
        except telegram.TelegramError as error:
            if error.kind in ("blocked", "invalid"):
                raise ValueError("Telegram did not deliver a test message. Open the bot, press Start, then try again.") from None
            raise ValueError("Telegram could not be reached. Try again shortly.") from None
    with get_connection() as conn:
        if enabled and not row["enabled"]:
            from . import telegram_chat
            telegram_chat.record(conn, row["chat_id"], "bot", text("turned_on", language), status="Sent")
        conn.execute("UPDATE telegram_alerts SET enabled = ? WHERE user_id = ?", (enabled, user_id))
        if not enabled:
            conn.execute("DELETE FROM telegram_alert_queue WHERE user_id = ?", (user_id,))
    return settings(user_id)


def chat_account(conn, chat_id):
    """The account whose notifications go to this chat: ``id``, ``role``, ``enabled``, ``language``. Or None."""
    return conn.execute("""
        SELECT u.id, u.role, a.enabled, COALESCE(s.language, '') AS language
        FROM telegram_alerts a JOIN users u ON u.id = a.user_id LEFT JOIN user_settings s ON s.user_id = u.id
        WHERE a.chat_id = ? AND u.status = 'Active' AND u.deleted_at IS NULL
    """, (chat_id,)).fetchone()


def switch_chat(conn, chat_id, enabled):
    """/start and /stop in the bot, and a person blocking it."""
    row = conn.execute("UPDATE telegram_alerts SET enabled = ? WHERE chat_id = ? RETURNING user_id", (enabled, chat_id)).fetchone()
    if row and not enabled:
        conn.execute("DELETE FROM telegram_alert_queue WHERE user_id = ?", (row["user_id"],))


# --- Sending (the bot worker) --------------------------------------------------------------------

def _claim():
    """Take the notifications that are due. A claimed one comes back after a while (2, 8, 18, 32 minutes)
    unless it is finished, so a failed or interrupted send is tried again."""
    with get_connection() as conn:
        conn.execute("""
            DELETE FROM telegram_alert_queue WHERE attempts >= ? AND send_at <= now()
               OR created_at < now() - make_interval(hours => ?)
        """, (MAX_ATTEMPTS, MAX_AGE_HOURS))
        rows = conn.execute("""
            UPDATE telegram_alert_queue
            SET attempts = attempts + 1, send_at = now() + make_interval(mins => 2 * (attempts + 1) * (attempts + 1))
            WHERE id IN (SELECT id FROM telegram_alert_queue WHERE send_at <= now() ORDER BY id LIMIT ? FOR UPDATE SKIP LOCKED)
            RETURNING id
        """, (BATCH,)).fetchall()
        if not rows:
            return [], ""
        # Read the chat and the switch now, not when the update happened.
        due = conn.execute(f"""
            SELECT q.*, COALESCE(a.chat_id, '') AS chat_id, COALESCE({READY}, FALSE) AS ready, COALESCE(s.language, '') AS language
            FROM telegram_alert_queue q JOIN users u ON u.id = q.user_id
            LEFT JOIN telegram_alerts a ON a.user_id = u.id LEFT JOIN user_settings s ON s.user_id = u.id
            WHERE q.id = ANY(?) ORDER BY q.id
        """, ([row["id"] for row in rows],)).fetchall()
        app = conn.execute("SELECT url FROM telegram_app_settings WHERE singleton").fetchone()
        return due, app["url"] if app else ""


def _finish(alert_id):
    with get_connection() as conn:
        conn.execute("DELETE FROM telegram_alert_queue WHERE id = ?", (alert_id,))


def _keep(alert):
    """Show a notification in the conversation staff have with this chat (telegram_chat).

    Only one to a portal account of the company the chat belongs to: a colleague's notifications can name
    other clients. Who wrote a portal message stays private, because colleagues message each other there.
    """
    from . import telegram_chat
    details = json.loads(alert["details"])
    if alert["kind"] == "message":
        details["name"] = "…"
    with get_connection() as conn:
        if conn.execute("""
            SELECT 1 FROM portal_memberships m JOIN users u ON u.id = m.user_id AND u.role IN ('Customer', 'User')
            JOIN telegram_subscribers s ON s.chat_id = ? LEFT JOIN company_contacts c ON c.id = s.contact_id
            WHERE m.user_id = ? AND (c.client_id IS NULL OR c.client_id = m.client_id)
        """, (alert["chat_id"], alert["user_id"])).fetchone():
            telegram_chat.record(conn, alert["chat_id"], "bill" if alert["kind"] in BILLS else "notification",
                                 text(alert["kind"], alert["language"], **details), status="Sent")


def _message(alert, app_url):
    message = {"chat_id": alert["chat_id"], "text": text(alert["kind"], alert["language"], **json.loads(alert["details"]))}
    if app_url:
        # The Mini App signs a linked account in and opens this page (pages/TelegramMiniApp.jsx).
        address = f"{app_url}/tg?to={quote(alert['path'], safe='')}"
        message["reply_markup"] = {"inline_keyboard": [[{"text": text("open", alert["language"]), "web_app": {"url": address}}]]}
    return message


def deliver_due(token):
    """Send what is due. Returns how many were sent; raises TelegramError when the bot itself cannot send now."""
    from . import telegram_bot
    due, app_url = _claim()
    sent = 0
    stopped = set()
    for alert in due:
        if not alert["ready"] or alert["chat_id"] in stopped:
            _finish(alert["id"])
            continue
        message = _message(alert, app_url)
        try:
            try:
                telegram.call(token, "sendMessage", message)
            except telegram.TelegramError as error:
                if error.kind != "invalid" or "reply_markup" not in message:
                    raise
                # Telegram refused the button's address: the news matters more than the button.
                telegram.call(token, "sendMessage", {key: message[key] for key in ("chat_id", "text")})
            sent += 1
            _finish(alert["id"])
            _keep(alert)
        except telegram.TelegramError as error:
            if error.kind == "blocked":
                stopped.add(alert["chat_id"])
                telegram_bot.mark_stopped(alert["chat_id"])
            elif error.kind == "invalid":
                LOGGER.warning("Telegram refused a notification (%s).", alert["kind"])
                _finish(alert["id"])
            else:
                # Rate limited, unreachable or a bad token: this one and the rest of the batch try again later.
                raise
    return sent


def run_forever():
    """Send queued notifications. Several copies may run: each notification is claimed by one."""
    while True:
        wait = CHECK_SECONDS
        try:
            token = telegram.current_token()
            if token:
                deliver_due(token)
            else:
                wait = 15
        except telegram.TelegramError as error:
            LOGGER.warning("Telegram notifications paused: %s", error.kind)
            wait = min(max(error.retry_after, 15), 300)
        except Exception:
            LOGGER.exception("Telegram notifications stopped unexpectedly; restarting.")
            wait = 15
        time.sleep(wait)
