"""Stalwart mailbox server: workspace SMTP identity, a login check, and SMTP delivery."""

import re
import smtplib
import ssl
from contextlib import contextmanager
from email.message import EmailMessage
from email.utils import formatdate, make_msgid

from .database import get_connection
from .environment import getenv

EMAIL = re.compile(r"[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+")
SEND_TIMEOUT = 20


class SendRefused(Exception):
    """The mailbox server refused the login, certificate or sender, so no further message can be sent."""


def _connection_settings():
    return {
        "host": getenv("HELOT_STALWART_SMTP_HOST", "stalwart").strip(),
        "port": getenv("HELOT_STALWART_SMTP_PORT", "465").strip(),
        "security": getenv("HELOT_STALWART_SMTP_SECURITY", "tls").strip(),
        "passwordConfigured": bool(getenv("HELOT_STALWART_SMTP_PASSWORD")),
    }


def get_settings():
    with get_connection() as conn:
        row = conn.execute(
            "SELECT username, sender_email FROM stalwart_email_settings WHERE singleton"
        ).fetchone()
    return {
        **_connection_settings(),
        "username": row["username"] if row else "",
        "senderEmail": row["sender_email"] if row else "",
    }


def save_settings(payload):
    username = payload.get("username")
    sender = payload.get("senderEmail")
    if not isinstance(username, str) or not username.isascii() or not username.isprintable():
        raise ValueError("Enter a valid SMTP username.")
    username = username.strip()
    if not username or len(username) > 254:
        raise ValueError("Enter a valid SMTP username.")
    if not isinstance(sender, str) or not EMAIL.fullmatch(sender.strip()) or len(sender.strip()) > 254:
        raise ValueError("Enter a valid sender email address.")
    sender = sender.strip()
    with get_connection() as conn:
        conn.execute("""
            INSERT INTO stalwart_email_settings (singleton, username, sender_email)
            VALUES (true, ?, ?)
            ON CONFLICT (singleton) DO UPDATE
            SET username = excluded.username, sender_email = excluded.sender_email
        """, (username, sender))
    return {**_connection_settings(), "username": username, "senderEmail": sender}


def clear_settings():
    with get_connection() as conn:
        conn.execute("DELETE FROM stalwart_email_settings WHERE singleton")
    return {**_connection_settings(), "username": "", "senderEmail": ""}


def ready(settings=None):
    settings = settings or get_settings()
    return bool(settings["username"] and settings["senderEmail"] and settings["passwordConfigured"])


@contextmanager
def _smtp_session(host, port, security, context, timeout=6):
    if security == "tls":
        with smtplib.SMTP_SSL(host, port, timeout=timeout, context=context) as connection:
            yield connection
    else:
        with smtplib.SMTP(host, port, timeout=timeout) as connection:
            connection.ehlo()
            connection.starttls(context=context)
            connection.ehlo()
            yield connection


def _server(settings):
    """Validate the server environment and return host, port, security, and TLS context."""
    host, security = settings["host"], settings["security"]
    port = settings["port"]
    if not host or not port.isascii() or not port.isdecimal() or len(port) > 5:
        raise ValueError("Set a valid Stalwart SMTP host and port on the server.")
    port = int(port)
    if not 1 <= port <= 65535:
        raise ValueError("Set a valid Stalwart SMTP host and port on the server.")
    if security not in {"tls", "starttls"}:
        raise ValueError("Set Stalwart SMTP security to TLS or STARTTLS on the server.")
    context = ssl.create_default_context()
    ca_pem = getenv("HELOT_STALWART_SMTP_CA_PEM", "").strip()
    if ca_pem:
        try:
            context.load_verify_locations(cadata=ca_pem)
        except (ssl.SSLError, ValueError):
            raise SendRefused("The configured Stalwart CA certificate is invalid.") from None
    return host, port, security, context


def check_connection():
    settings = get_settings()
    if not settings["username"]:
        raise ValueError("Save the Stalwart SMTP settings before checking the connection.")
    password = getenv("HELOT_STALWART_SMTP_PASSWORD", "")
    if not password:
        raise ValueError("Set the Stalwart SMTP password on the server first.")
    try:
        host, port, security, context = _server(settings)
    except SendRefused as exc:
        return 502, {"error": str(exc)}
    try:
        with _smtp_session(host, port, security, context) as connection:
            connection.login(settings["username"], password)
    except smtplib.SMTPAuthenticationError:
        return 502, {"error": "Stalwart rejected the SMTP login. Check the mailbox username and password."}
    except ssl.SSLCertVerificationError:
        return 502, {"error": "The Stalwart SMTP certificate could not be verified. Check the host name and trusted CA."}
    except (OSError, UnicodeError):
        return 502, {"error": "Could not connect to Stalwart SMTP. Check the listener, port, and TLS settings."}
    return 200, {"authenticated": True}


def sending_config():
    """Return what is needed to send, or explain which setting is missing."""
    settings = get_settings()
    if not settings["username"] or not settings["senderEmail"]:
        raise ValueError("Save the SMTP username and sender email under Mailbox server (Stalwart) in Settings before sending.")
    password = getenv("HELOT_STALWART_SMTP_PASSWORD", "")
    if not password:
        raise ValueError("Set the Stalwart SMTP password on the server before sending.")
    try:
        host, port, security, context = _server(settings)
    except SendRefused as exc:
        raise ValueError(str(exc)) from None
    return {
        "host": host, "port": port, "security": security, "context": context,
        "username": settings["username"], "password": password, "sender": settings["senderEmail"],
    }


class _Session:
    """One authenticated SMTP session reused for a whole campaign, reopened after a disconnect."""

    def __init__(self, config):
        self.config = config
        self.stack = None
        self.connection = None

    def _open(self):
        from contextlib import ExitStack

        config = self.config
        stack = ExitStack()
        try:
            connection = stack.enter_context(_smtp_session(
                config["host"], config["port"], config["security"], config["context"], SEND_TIMEOUT,
            ))
            connection.login(config["username"], config["password"])
        except smtplib.SMTPAuthenticationError:
            stack.close()
            raise SendRefused("Stalwart rejected the SMTP login. Check the mailbox username and password.") from None
        except ssl.SSLCertVerificationError:
            stack.close()
            raise SendRefused("The Stalwart SMTP certificate could not be verified. Check the host name and trusted CA.") from None
        except (OSError, UnicodeError, smtplib.SMTPException):
            stack.close()
            raise SendRefused("Could not connect to Stalwart SMTP. Check the listener, port, and TLS settings.") from None
        self.stack, self.connection = stack, connection

    def close(self):
        if self.stack:
            try:
                self.stack.close()
            except (OSError, smtplib.SMTPException):
                pass
        self.stack = self.connection = None

    def send(self, to, subject, text):
        if self.connection is None:
            self._open()
        sender = self.config["sender"]
        message = EmailMessage()
        message["From"] = sender
        message["To"] = to
        message["Subject"] = subject
        message["Date"] = formatdate(localtime=False)
        message["Message-ID"] = make_msgid(domain=sender.rpartition("@")[2] or None)
        message.set_content(text)
        try:
            refused = self.connection.send_message(message, from_addr=sender, to_addrs=[to])
        except smtplib.SMTPSenderRefused:
            raise SendRefused("Stalwart refused the sender address. Check the sender email is allowed for this mailbox.") from None
        except (smtplib.SMTPRecipientsRefused, smtplib.SMTPDataError, smtplib.SMTPResponseException):
            return "failed"
        except (OSError, smtplib.SMTPServerDisconnected):
            # The message may not have been accepted; leave it pending and reconnect for the next one.
            self.close()
            return "failed"
        return "failed" if refused else "sent"


@contextmanager
def sender(config):
    session = _Session(config)
    try:
        yield session.send
    finally:
        session.close()
