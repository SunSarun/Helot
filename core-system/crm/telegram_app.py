"""Telegram Mini App: verify Telegram's signed launch data and link Telegram accounts to CRM accounts."""

import hashlib
import hmac
import json
import re
import time
from urllib.parse import parse_qsl, urlsplit

from . import repository, telegram, telegram_alerts, two_step
from .database import get_connection, lock_writes

MAX_INIT_DATA = 4096
# Launch data is signed once when the app opens. Reject copies older than a day.
MAX_AGE = 24 * 60 * 60
MAX_URL = 400
RELAUNCH = "Close the app and open it again from the Telegram bot."


def verify_init_data(init_data):
    """Return the Telegram user from launch data signed with the bot token, or raise ValueError.
    See https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app"""
    token = telegram.current_token()
    if not token:
        raise ValueError("The Telegram bot is not set up yet. Ask your administrator to connect it in Settings.")
    if not isinstance(init_data, str) or not init_data or len(init_data) > MAX_INIT_DATA:
        raise ValueError("Open this app from the Telegram bot.")
    try:
        pairs = parse_qsl(init_data, keep_blank_values=True, strict_parsing=True)
    except ValueError:
        raise ValueError(RELAUNCH) from None
    fields = dict(pairs)
    received = fields.pop("hash", "")
    if len(fields) + 1 != len(pairs) or not re.fullmatch(r"[0-9a-f]{64}", received):
        raise ValueError(RELAUNCH)
    check = "\n".join(f"{key}={value}" for key, value in sorted(fields.items()))
    secret = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    expected = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, received):
        raise ValueError(RELAUNCH)
    try:
        signed_at = int(fields.get("auth_date", ""))
        user = json.loads(fields.get("user", ""))
    except ValueError:
        raise ValueError(RELAUNCH) from None
    if not -60 <= time.time() - signed_at <= MAX_AGE:
        raise ValueError(RELAUNCH)
    if not isinstance(user, dict) or type(user.get("id")) is not int or user["id"] <= 0:
        raise ValueError(RELAUNCH)
    first_name = user.get("first_name")
    return {"id": user["id"], "firstName": first_name[:64] if isinstance(first_name, str) else ""}


def linked_account(conn, telegram_user_id):
    """The CRM account this Telegram account opens, or None."""
    return conn.execute("""
        SELECT u.* FROM telegram_app_links l JOIN users u ON u.id = l.user_id
        WHERE l.telegram_user_id = ? AND u.status = 'Active'
    """, (telegram_user_id,)).fetchone()


def sign_in(init_data, previous_session):
    """Open the CRM account linked to this Telegram account, without its password.
    Returns repository._signed_in's answer, the code two-step sign-in needs first (two_step.Step), or
    (None, telegram_user) for someone who has to sign in with their password (`link`)."""
    telegram_user = verify_init_data(init_data)
    with get_connection() as conn:
        user = linked_account(conn, telegram_user["id"])
        if not user:
            return None, telegram_user
        two_step_on = two_step.enabled(conn, user["id"])
        if two_step_on or two_step.required(user["role"]):
            # The app is opened many times a day: a session it already has goes on, as in a browser.
            current = repository.session_account(conn, previous_session)
            if current and current["id"] == user["id"]:
                return repository._row_to_user(current), previous_session, current["expires_at"] - int(time.time())
        if not two_step_on and two_step.required(user["role"]):
            return None, telegram_user  # Setting up their authenticator app takes the password too.
        return two_step.begin(conn, user, "telegram", telegram_user) or repository._signed_in(conn, user["id"], previous_session)


def link(init_data, email, password, previous_session):
    """Check the CRM password, then link this Telegram account to that CRM account and sign in.
    Returns repository._signed_in's answer, None for a wrong password, or a two_step.Step, which links them once
    it is done."""
    telegram_user = verify_init_data(init_data)
    login = repository.authenticate_user(email, password, previous_session, telegram_user)
    if isinstance(login, tuple):
        with get_connection() as conn:
            attach(conn, telegram_user, login[0]["id"])
    return login


def attach(conn, telegram_user, user_id):
    """Link a Telegram account to a CRM account. Each has at most one of the other."""
    lock_writes(conn, "telegram_app_links")
    conn.execute("DELETE FROM telegram_app_links WHERE telegram_user_id = ? OR user_id = ?", (telegram_user["id"], user_id))
    conn.execute("INSERT INTO telegram_app_links (telegram_user_id, user_id, linked_at) VALUES (?, ?, ?)",
                 (telegram_user["id"], user_id, repository.full_date()))
    # A private chat has the person's own ID. Their notifications go there, unless they turned them off.
    telegram_alerts.attach(conn, user_id, str(telegram_user["id"]), telegram_user["firstName"])


def unlink(user_id):
    with get_connection() as conn:
        row = conn.execute("DELETE FROM telegram_app_links WHERE user_id = ? RETURNING telegram_user_id", (user_id,)).fetchone()
        if row:
            telegram_alerts.detach(conn, user_id, str(row["telegram_user_id"]))


def _saved_url():
    with get_connection(snapshot=True) as conn:
        row = conn.execute("SELECT url FROM telegram_app_settings WHERE singleton").fetchone()
        return row["url"] if row else ""


def app_url(base):
    return f"{base}/tg"


def get_settings():
    with get_connection(snapshot=True) as conn:
        row = conn.execute("SELECT url FROM telegram_app_settings WHERE singleton").fetchone()
        linked = conn.execute("""
            SELECT count(*) AS total FROM telegram_app_links l JOIN users u ON u.id = l.user_id WHERE u.status = 'Active'
        """).fetchone()["total"]
    base = row["url"] if row else ""
    return {"publicUrl": base, "appUrl": app_url(base) if base else "", "linkedAccounts": linked}


def _public_url(value):
    if not isinstance(value, str):
        raise ValueError("Enter the CRM's public address, starting with https://.")
    value = value.strip().rstrip("/")
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError:
        raise ValueError("Enter the CRM's public address, starting with https://.") from None
    host = (parts.hostname or "").lower()
    if (parts.scheme != "https" or not host or parts.username or parts.password or parts.query or parts.fragment
            or len(value) > MAX_URL or re.search(r"[\s\x00-\x1f<>\"'\\]", value)):
        raise ValueError("Enter the CRM's public address, starting with https://.")
    if host == "localhost" or host.endswith(".localhost") or "." not in host or re.fullmatch(r"[0-9.]+|.*:.*", host):
        raise ValueError("Telegram opens Mini Apps only from a public domain name, not localhost or an IP address.")
    netloc = host if port in (None, 443) else f"{host}:{port}"
    return f"https://{netloc}{parts.path}"


def _menu_button(token, button):
    try:
        telegram.call(token, "setChatMenuButton", {"menu_button": button})
    except telegram.TelegramError as error:
        if error.kind == "unauthorized":
            raise ValueError("Telegram rejected the saved bot token. Save a new token, then try again.") from None
        if error.kind == "invalid":
            raise ValueError("Telegram did not accept this address for the Mini App. Check that it is a public HTTPS address.") from None
        raise ValueError("Telegram could not be reached. Try again shortly.") from None


def save_settings(payload):
    base = _public_url(payload.get("publicUrl"))
    token = telegram.current_token()
    if not token:
        raise ValueError("Save the Telegram bot token before setting up the Mini App.")
    _menu_button(token, {"type": "web_app", "text": "Open CRM", "web_app": {"url": app_url(base)}})
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO telegram_app_settings (singleton, url) VALUES (TRUE, ?)
            ON CONFLICT (singleton) DO UPDATE SET url = EXCLUDED.url
        """, (base,))
    return get_settings()


def clear_settings():
    token = telegram.current_token()
    if token and _saved_url():
        _menu_button(token, {"type": "default"})
    with get_connection() as conn:
        conn.execute("DELETE FROM telegram_app_settings")
    return get_settings()
