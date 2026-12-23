"""Two-step sign-in with Google Authenticator or another app that makes time-based codes (TOTP, RFC 6238).

Staff need it (`required`); clients may turn it on in Settings. Once someone's password is right, `begin`
answers with a `Step` instead of a session: enter the code the app shows, or, for staff without an app yet,
set one up. `finish` takes that code and signs them in. No session exists before that, so no way in skips it.

The app's secret is made from a random seed in the database and a key in a file outside it, so a copy of the
database alone cannot make codes. Back the file up with the database: without it no code can be checked, and
everyone has to be reset (`reset`, or scripts/reset_two_step.py).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import re
import secrets
import time
import unicodedata
from dataclasses import dataclass, field
from typing import Any
from urllib.parse import quote

import segno

from . import access
from .database import get_connection, lock_writes
from .secret_files import read_secret, secret_path, store_secret

LOGGER = logging.getLogger(__name__)
ISSUER = "Shalom CRM"  # What the app calls the account, beside the person's email.
PERIOD = 30
CODE_MINUTES, SETUP_MINUTES = 10, 30
# Wrong codes in a row: from the fifth on, each doubles the wait before the next try, from a minute to an hour.
FREE_TRIES, FIRST_WAIT, LONGEST_WAIT = 5, 60, 60 * 60
RECOVERY_CODES, RECOVERY_LENGTH = 10, 10
RECOVERY_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # Nothing that reads like another: no 0 or O, no 1, I or L.
KEY_LOCK = 410921507323  # An advisory lock beside the schema's (database.init_db).

SETTINGS = "settings"  # A set-up started in Settings, by someone already signed in.


class SignInAgain(Exception):
    """The code came too late, or the account changed since the password was typed."""

    def __init__(self):
        super().__init__("This sign-in has expired. Sign in again.")


class TooManyCodes(ValueError):
    def __init__(self, seconds: int):
        self.minutes = -(-seconds // 60)
        unit = "minute" if self.minutes == 1 else "minutes"
        super().__init__(f"Too many wrong codes. Try again in {self.minutes} {unit}, or use a recovery code.")


@dataclass
class Step:
    """What a sign-in still needs: a code, or with `app` (see `_app`) an authenticator app and its first code."""

    challenge: str
    app: dict[str, Any] = field(default_factory=dict)

    def answer(self) -> dict[str, Any]:
        """The API's answer. `error` is for a page from before two-step sign-in, which shows only that."""
        return {
            "error": "Your account uses two-step sign-in. Reload this page, then sign in again.",
            "twoStep": {"step": "setup" if self.app else "code", "challenge": self.challenge, **self.app},
        }


def required(role: str) -> bool:
    return access.normalize_role(role) != access.USER


def enabled(conn, user_id: str) -> bool:
    return conn.execute("SELECT 1 FROM user_two_step WHERE user_id = ?", (user_id,)).fetchone() is not None


# --- Codes and their secrets -------------------------------------------------------------------------------


def _key(conn=None) -> bytes:
    """The key every secret is made with, or b"" when there is none. With `conn`, one is made if needed."""
    path = secret_path("HELOT_TWO_STEP_KEY_FILE", "two-step-key")
    key = read_secret(path)
    if not key and conn:
        # Two people setting up at the same moment, in two processes, must not make a key each.
        conn.execute("SELECT pg_advisory_xact_lock(?)", (KEY_LOCK,))
        key = read_secret(path)
        if not key:
            key = secrets.token_hex(32)
            store_secret(path, key)
    return key.encode()


def _key_id(key: bytes) -> str:
    return hashlib.sha256(key).hexdigest()[:16]


def _derive(key: bytes, use: str, user_id: str, value: str) -> bytes:
    return hmac.new(key, f"{use}:{user_id}:{value}".encode(), hashlib.sha256).digest()


def _secret(key: bytes, user_id: str, seed: str) -> bytes:
    return _derive(key, "totp", user_id, seed)[:20]


def _code(secret: bytes, step: int) -> str:
    digest = hmac.new(secret, step.to_bytes(8, "big"), hashlib.sha1).digest()
    start = digest[-1] & 15
    return f"{(int.from_bytes(digest[start:start + 4], 'big') & 0x7FFFFFFF) % 1_000_000:06d}"


def _step_of(secret: bytes, typed: str) -> int | None:
    """The time step whose code was typed. One step either way counts, for a phone whose clock is a little off."""
    now = int(time.time()) // PERIOD
    return next((step for step in (now, now - 1, now + 1) if hmac.compare_digest(_code(secret, step), typed)), None)


def _typed(value: Any) -> str:
    """A code as it is compared: no spaces or dashes, capitals, and 0-9 for the digits of other scripts (១២៣)."""
    if not isinstance(value, str) or len(value) > 40:
        return ""
    plain = "".join(str(unicodedata.decimal(letter, letter)) for letter in value.upper() if letter.isalnum())
    return plain if plain.isascii() else ""


def _app(conn, user, seed: str) -> dict[str, Any]:
    """What the person puts in their authenticator app: a QR code to scan, or the same key to type."""
    key = base64.b32encode(_secret(_key(conn), user["id"], seed)).decode()
    label = f"{quote(ISSUER)}:{quote(user['email'], safe='')}"
    uri = f"otpauth://totp/{label}?secret={key}&issuer={quote(ISSUER)}"
    # Drawn here: the secret must not reach an outside QR service. Each run of dark squares is one rectangle.
    rows = segno.make(uri, error="m", micro=False).matrix
    path = "".join(
        f"M{run.start()} {y}h{len(run[0])}v1h-{len(run[0])}z"
        for y, row in enumerate(rows) for run in re.finditer("1+", "".join(map(str, row)))
    )
    return {"account": user["email"], "key": key, "uri": uri, "qr": {"size": len(rows), "path": path}}


# --- Signing in --------------------------------------------------------------------------------------------


def _challenge(conn, user_id: str, purpose: str, seed: str = "", telegram: dict[str, Any] | None = None) -> str:
    token, now = secrets.token_urlsafe(32), int(time.time())
    conn.execute("DELETE FROM two_step_challenges WHERE expires_at <= ?", (now,))
    conn.execute("""
        INSERT INTO two_step_challenges (token_hash, user_id, purpose, seed, telegram_user_id, telegram_name, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (_hash(token), user_id, purpose, seed, telegram["id"] if telegram else 0, telegram["firstName"] if telegram else "",
          now + 60 * (SETUP_MINUTES if seed else CODE_MINUTES)))
    return token


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _pending(conn, challenge: Any):
    if not isinstance(challenge, str):
        return None
    return conn.execute("""
        SELECT c.* FROM two_step_challenges c JOIN users u ON u.id = c.user_id
        WHERE c.token_hash = ? AND c.expires_at > ? AND u.status = 'Active'
    """, (_hash(challenge), int(time.time()))).fetchone()


def begin(conn, user, purpose: str, telegram: dict[str, Any] | None = None) -> Step | None:
    """What someone whose password is right still has to do before they are signed in, or None for nothing.

    `purpose` is "password", or "link" or "telegram" for a sign-in in the Telegram Mini App by `telegram`.
    """
    if enabled(conn, user["id"]):
        return Step(_challenge(conn, user["id"], purpose, telegram=telegram))
    if required(user["role"]):
        seed = secrets.token_hex(32)
        return Step(_challenge(conn, user["id"], purpose, seed, telegram), _app(conn, user, seed))
    return None


def finish(challenge: Any, code: Any, previous_session: str) -> tuple[tuple, bool, list[str] | None]:
    """Sign someone in with the code `begin` asked for.

    Returns repository._signed_in's answer, whether this is the Telegram Mini App, and their recovery codes when
    this set up their app.
    """
    from . import repository, telegram_app  # Both use this module.

    with get_connection() as conn:
        lock_writes(conn, "users")
        step = _pending(conn, challenge)
        if not step or step["purpose"] == SETTINGS:
            raise SignInAgain
        user_id, recovery_codes, refusal = step["user_id"], None, None
        if step["seed"]:
            if enabled(conn, user_id):
                raise SignInAgain  # A password alone never replaces an app.
            recovery_codes = _turn_on(conn, user_id, step["seed"], code)
        else:
            refusal = _use_code(conn, user_id, code)
        if not refusal:
            if step["purpose"] == "telegram":
                linked = telegram_app.linked_account(conn, step["telegram_user_id"])
                if not linked or linked["id"] != user_id:
                    raise SignInAgain
            elif step["purpose"] == "link":
                telegram_app.attach(conn, {"id": step["telegram_user_id"], "firstName": step["telegram_name"]}, user_id)
            conn.execute("DELETE FROM two_step_challenges WHERE token_hash = ?", (step["token_hash"],))
            login = repository._signed_in(conn, user_id, previous_session)
    if refusal:
        raise refusal  # Only now, so the count of wrong codes is saved.
    return login, step["purpose"] != "password", recovery_codes


def _use_code(conn, user_id: str, code: Any) -> ValueError | None:
    """Take a code from the app, or a recovery code; each works once. What is wrong with it is returned, not
    raised: the caller raises it after its transaction, or the count of wrong codes would be lost with it."""
    own = conn.execute("SELECT * FROM user_two_step WHERE user_id = ?", (user_id,)).fetchone()
    if not own:
        return ValueError("Two-step sign-in is not on for this account.")
    key = _key()
    if _key_id(key) != own["key_id"]:
        LOGGER.error("Two-step sign-in codes cannot be checked: HELOT_TWO_STEP_KEY_FILE is missing or not the key they were "
                     "set up with. Restore that file, or reset the accounts with scripts.reset_two_step.")
        return ValueError("Your code could not be checked. Ask an administrator to reset your two-step sign-in.")
    typed, now = _typed(code), int(time.time())
    if len(typed) == RECOVERY_LENGTH:
        # Too many to guess, so these are not counted, and they still work while codes from the app have to wait.
        if not conn.execute("DELETE FROM user_recovery_codes WHERE user_id = ? AND code_hash = ? RETURNING user_id",
                            (user_id, _derive(key, "recovery", user_id, typed).hex())).fetchone():
            return ValueError("That recovery code is not right, or it was already used.")
        conn.execute("UPDATE user_two_step SET failures = 0, locked_until = 0 WHERE user_id = ?", (user_id,))
        return None
    if own["locked_until"] > now:
        return TooManyCodes(own["locked_until"] - now)
    if not re.fullmatch(r"\d{6}", typed):
        return ValueError("Enter the 6-digit code from your authenticator app.")
    step = _step_of(_secret(key, user_id, own["seed"]), typed)
    if step and step > own["last_step"]:
        conn.execute("UPDATE user_two_step SET last_step = ?, failures = 0, locked_until = 0 WHERE user_id = ?", (step, user_id))
        return None
    if step:
        return ValueError("That code was already used. Wait for the next one.")
    failures = own["failures"] + 1
    wait = min(FIRST_WAIT * 2 ** (failures - FREE_TRIES), LONGEST_WAIT) if failures >= FREE_TRIES else 0
    conn.execute("UPDATE user_two_step SET failures = ?, locked_until = ? WHERE user_id = ?", (failures, now + wait, user_id))
    return TooManyCodes(wait) if wait else ValueError("That code is not right. Enter the newest one from your app.")


def _turn_on(conn, user_id: str, seed: str, code: Any, session: str = "") -> list[str]:
    """Keep the app that shows `code` as this account's only one, and return its new recovery codes.

    Every session from before ends, except `session`, and so does every other set-up or sign-in under way.
    """
    from .repository import end_sessions, full_date

    key = _key()
    step = _step_of(_secret(key, user_id, seed), _typed(code))
    if not step:
        raise ValueError("That code is not right. Enter the newest one from your app, and check that your phone sets its time automatically.")
    conn.execute("""
        INSERT INTO user_two_step (user_id, seed, key_id, enabled_at, last_step) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET seed = excluded.seed, key_id = excluded.key_id,
            enabled_at = excluded.enabled_at, last_step = excluded.last_step, failures = 0, locked_until = 0
    """, (user_id, seed, _key_id(key), full_date(), step))
    end_sessions(conn, user_id, keep=session)
    return _new_recovery_codes(conn, user_id, key)


def _new_recovery_codes(conn, user_id: str, key: bytes) -> list[str]:
    """Replace the recovery codes. They can be read only now: what is stored is a hash."""
    codes = ["".join(secrets.choice(RECOVERY_LETTERS) for _ in range(RECOVERY_LENGTH)) for _ in range(RECOVERY_CODES)]
    conn.execute("DELETE FROM user_recovery_codes WHERE user_id = ?", (user_id,))
    for code in codes:
        conn.execute("INSERT INTO user_recovery_codes (user_id, code_hash) VALUES (?, ?)",
                     (user_id, _derive(key, "recovery", user_id, code).hex()))
    half = RECOVERY_LENGTH // 2
    return [f"{code[:half]}-{code[half:]}" for code in codes]


# --- Settings, for someone signed in -----------------------------------------------------------------------


def _status(conn, user) -> dict[str, Any]:
    own = conn.execute("""
        SELECT enabled_at, (SELECT count(*) FROM user_recovery_codes c WHERE c.user_id = s.user_id) AS codes
        FROM user_two_step s WHERE user_id = ?
    """, (user["id"],)).fetchone()
    return {"required": required(user["role"]), "enabled": bool(own), "since": own["enabled_at"] if own else "",
            "recoveryCodesLeft": own["codes"] if own else 0}


def status(user) -> dict[str, Any]:
    with get_connection() as conn:
        return _status(conn, user)


def start_setup(user, payload: dict[str, Any]) -> dict[str, Any]:
    """A new app for the account: its key, and the challenge that `confirm_setup` takes with the first code.

    The first one needs the password. Replacing one needs a code from it, so an open session is not enough.
    """
    from .repository import _confirm_password

    refusal = None
    with get_connection() as conn:
        lock_writes(conn, "users")
        if enabled(conn, user["id"]):
            refusal = _use_code(conn, user["id"], payload.get("code"))
        else:
            account = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
            _confirm_password(account, payload.get("currentPassword") or "")
        if not refusal:
            seed = secrets.token_hex(32)
            answer = {"challenge": _challenge(conn, user["id"], SETTINGS, seed), **_app(conn, user, seed)}
    if refusal:
        raise refusal
    return answer


def confirm_setup(user, challenge: Any, code: Any, session: str) -> dict[str, Any]:
    """Use the new app from now on. Other sessions end: they were opened without it."""
    with get_connection() as conn:
        lock_writes(conn, "users")
        step = _pending(conn, challenge)
        if not step or step["purpose"] != SETTINGS or step["user_id"] != user["id"]:
            raise ValueError("This set-up has expired. Start it again.")
        codes = _turn_on(conn, user["id"], step["seed"], code, session)
        return {**_status(conn, user), "recoveryCodes": codes}


def renew_recovery_codes(user, code: Any) -> dict[str, Any]:
    with get_connection() as conn:
        lock_writes(conn, "users")
        refusal = _use_code(conn, user["id"], code)
        if not refusal:
            codes = _new_recovery_codes(conn, user["id"], _key())
            answer = {**_status(conn, user), "recoveryCodes": codes}
    if refusal:
        raise refusal
    return answer


def turn_off(user, code: Any) -> dict[str, Any]:
    if required(user["role"]):
        raise ValueError("Your role needs two-step sign-in, so it stays on.")
    with get_connection() as conn:
        lock_writes(conn, "users")
        refusal = _use_code(conn, user["id"], code)
        if not refusal:
            _forget(conn, user["id"])
            answer = _status(conn, user)
    if refusal:
        raise refusal
    return answer


def _forget(conn, user_id: str) -> bool:
    for table in ("user_recovery_codes", "two_step_challenges"):
        conn.execute(f"DELETE FROM {table} WHERE user_id = ?", (user_id,))
    return conn.execute("DELETE FROM user_two_step WHERE user_id = ? RETURNING user_id", (user_id,)).fetchone() is not None


def reset(user_id: str, actor: str) -> bool:
    """For someone who lost their phone and recovery codes. It signs them out, and staff set up a new app at
    their next sign-in. False when they have none to reset."""
    from .repository import _record_activity, end_sessions

    with get_connection() as conn:
        lock_writes(conn, "users")
        if not _forget(conn, user_id):
            return False
        end_sessions(conn, user_id)
        name = conn.execute("SELECT name FROM users WHERE id = ?", (user_id,)).fetchone()["name"]
        _record_activity(conn, actor, "reset two-step sign-in for", name)
        return True
