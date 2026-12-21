"""Store Telegram credentials and send authorized campaign messages."""

import json
import re
import time
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.request import Request, build_opener

from .provider_http import NoRedirects
from .environment import getenv
from .secret_files import read_secret, remove_secret, secret_path, store_secret

TOKEN_PATTERN = re.compile(r"[0-9]+:[A-Za-z0-9_-]+")
USERNAME_PATTERN = re.compile(r"[A-Za-z0-9][A-Za-z0-9_]{0,31}")
MAX_RESPONSE_BYTES = 64 * 1024


def _token_path():
    return secret_path("HELOT_TELEGRAM_TOKEN_FILE", "telegram-token")


def _saved_token():
    return read_secret(_token_path(), 256)


def _environment_token():
    return getenv("HELOT_TELEGRAM_BOT_TOKEN", "").strip()


def get_settings():
    saved = bool(_saved_token())
    return {"tokenConfigured": saved or bool(_environment_token()), "tokenSaved": saved}


def _store_token(token):
    store_secret(_token_path(), token)


def save_token(payload):
    value = payload.get("token")
    if not isinstance(value, str):
        raise ValueError("Enter a valid Telegram bot token.")
    token = value.strip()
    status, result = _verify(token)
    if status != 200:
        return status, result
    _store_token(token)
    return 200, {"tokenConfigured": True, "tokenSaved": True, **result}


def clear_token():
    remove_secret(_token_path())
    return get_settings()


def check_connection():
    token = _saved_token() or _environment_token()
    if not token:
        raise ValueError("Paste and save your Telegram bot token first.")
    return _verify(token)


def _verify(token):
    if len(token) > 256 or not TOKEN_PATTERN.fullmatch(token):
        raise ValueError("The Telegram bot token has an invalid format.")

    # Telegram authenticates with the token in the path. Keep this request and
    # any provider error details out of API responses and application logs.
    request = Request(f"https://api.telegram.org/bot{token}/getMe", headers={"Accept": "application/json"})
    try:
        with build_opener(NoRedirects()).open(request, timeout=8) as response:
            raw = response.read(MAX_RESPONSE_BYTES + 1)
        if len(raw) > MAX_RESPONSE_BYTES:
            raise ValueError()
        data = json.loads(raw)
        if not isinstance(data, dict) or data.get("ok") is not True or not isinstance(data.get("result"), dict):
            raise ValueError()
        bot = data["result"]
        bot_id = bot.get("id")
        if bot.get("is_bot") is not True or type(bot_id) is not int or bot_id < 1:
            raise ValueError()
        usernames = bot.get("active_usernames")
        candidates = [bot.get("username"), *(usernames if isinstance(usernames, list) else [])]
        username = next(
            (value for value in candidates if isinstance(value, str) and USERNAME_PATTERN.fullmatch(value)),
            None,
        )
    except HTTPError as exc:
        with exc:
            if exc.code in (401, 403, 404):
                return 502, {"error": "Telegram did not accept the bot token."}
        return 502, {"error": "Could not verify the Telegram bot. Try again later."}
    except (OSError, ValueError, HTTPException):
        return 502, {"error": "Could not verify the Telegram bot. Try again later."}

    return 200, {"botId": str(bot_id), "username": username}


class TelegramError(Exception):
    """A Bot API failure, classified so callers can react without seeing provider details."""

    def __init__(self, kind, retry_after=0):
        super().__init__(kind)
        self.kind = kind  # unauthorized, blocked, conflict, rate_limited, invalid, unavailable
        self.retry_after = retry_after


def current_token():
    """The saved token, or the environment fallback, when it has a valid format."""
    token = _saved_token() or _environment_token()
    return token if len(token) <= 256 and TOKEN_PATTERN.fullmatch(token) else ""


def _parse(raw, limit):
    if len(raw) > limit:
        raise ValueError("response too large")
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("unexpected response")
    return data


def call(token, method, payload=None, *, timeout=10, max_bytes=MAX_RESPONSE_BYTES):
    """Call one Bot API method and return its result. The token never leaves this function."""
    request = Request(
        f"https://api.telegram.org/bot{token}/{method}",
        data=json.dumps(payload or {}).encode("utf-8"),
        headers={"Accept": "application/json", "Content-Type": "application/json"},
    )
    try:
        with build_opener(NoRedirects()).open(request, timeout=timeout) as response:
            data = _parse(response.read(max_bytes + 1), max_bytes)
    except HTTPError as exc:
        with exc:
            try:
                data = _parse(exc.read(MAX_RESPONSE_BYTES + 1), MAX_RESPONSE_BYTES)
            except (OSError, ValueError, HTTPException):
                data = {}
        parameters = data.get("parameters") if isinstance(data.get("parameters"), dict) else {}
        retry_after = parameters.get("retry_after")
        kind = {401: "unauthorized", 404: "unauthorized", 403: "blocked", 409: "conflict", 429: "rate_limited", 400: "invalid"}.get(exc.code, "unavailable")
        raise TelegramError(kind, retry_after if type(retry_after) is int and retry_after > 0 else 1) from None
    except (OSError, ValueError, HTTPException):
        raise TelegramError("unavailable") from None
    if data.get("ok") is not True or "result" not in data:
        raise TelegramError("unavailable")
    return data["result"]


def _utf16_length(text):
    return len(text.encode("utf-16-le")) // 2


def message_chunks(text, limit=4096):
    """Split text at line or word breaks into parts within Telegram's 4096 UTF-16 unit limit."""
    text = text.strip()
    while text:
        if _utf16_length(text) <= limit:
            yield text
            return
        end = limit
        while _utf16_length(text[:end]) > limit:
            end -= max(1, (_utf16_length(text[:end]) - limit) // 2)
        cut = text.rfind("\n", 0, end + 1)
        if cut < end // 2:
            cut = text.rfind(" ", 0, end + 1)
        if cut < end // 2:
            cut = end
        yield text[:cut].rstrip()
        text = text[cut:].lstrip()


def send_message(chat_id, text):
    """Send a message to an opted-in chat. Returns "sent", "blocked" (the person stopped the bot)
    or "failed". Raises TelegramError("unauthorized") when the bot token stops working."""
    token = current_token()
    if not token:
        raise ValueError("Configure the Telegram bot in Settings before sending.")
    if not isinstance(chat_id, str) or not re.fullmatch(r"-?[0-9]{1,20}", chat_id):
        return "failed"
    for part in message_chunks(text):
        for attempt in range(3):
            try:
                call(token, "sendMessage", {"chat_id": chat_id, "text": part})
                break
            except TelegramError as error:
                if error.kind == "unauthorized":
                    raise
                if error.kind == "blocked":
                    return "blocked"
                if error.kind == "rate_limited" and attempt < 2:
                    time.sleep(min(error.retry_after, 30))
                    continue
                return "failed"
    return "sent"
