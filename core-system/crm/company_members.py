"""Colleagues in the client portal (Settings → Colleagues).

Everyone at a company sees who else can sign in to its portal. The company admin, the login
of the company's primary contact (``repository.company_admin``), invites colleagues with a
one-time link, makes new links, and turns a colleague's sign-in off or back on. Colleagues
are users: portal access like any other login, without these controls or company details.
"""
from __future__ import annotations

from typing import Any
from uuid import uuid4

from . import access, photos
from .database import get_connection, lock_writes
from .repository import _initials, _make_invitation, _record_activity, _valid_account_email, company_admin

# Portal logins per company, counting invited and turned-off ones; staff can delete old ones.
MAX_MEMBERS = 50
NAME_LENGTH = 120
STATUS_ORDER = {"Active": 0, "Invited": 1, "Inactive": 2}


class NotAdmin(Exception):
    """Only the company admin may change colleagues."""


def _require_admin(conn, client_id: str, user: dict[str, Any]) -> None:
    # Holds off a primary contact switch (which locks the company row) until this change commits.
    conn.execute("SELECT 1 FROM clients WHERE id = ? FOR SHARE", (client_id,))
    admin = company_admin(conn, client_id)
    if not admin or admin["id"] != user["id"]:
        raise NotAdmin()


def _rows(conn, client_id: str, member_id: str | None = None, *, lock: bool = False):
    return conn.execute(f"""
        SELECT u.id, u.initials, u.name, u.email, u.status, u.last_login, u.password_hash <> '' AS has_password
        FROM users u JOIN portal_memberships m ON m.user_id = u.id
        WHERE m.client_id = ? AND u.deleted_at IS NULL AND u.role = ?{" AND u.id = ?" if member_id else ""}
        ORDER BY u.created_seq{" FOR UPDATE OF u" if lock else ""}
    """, (client_id, access.USER, member_id) if member_id else (client_id, access.USER)).fetchall()


def _member(conn, client_id: str, member_id: str):
    rows = _rows(conn, client_id, member_id, lock=True)
    if not rows:
        raise LookupError(member_id)
    return rows[0]


def _person(row, admin_id: str | None, viewer: dict[str, Any], manage: bool, versions: dict[str, str]) -> dict[str, Any]:
    person = {
        "id": row["id"], "initials": row["initials"], "name": row["name"], "email": row["email"],
        "status": row["status"], "role": "Admin" if row["id"] == admin_id else "User",
        "photo": photos.url("users", row["id"], versions.get(row["id"])), "you": row["id"] == viewer["id"],
    }
    if manage:
        person["lastLogin"] = row["last_login"]
    return person


def members(client_id: str, viewer: dict[str, Any]) -> dict[str, Any]:
    """The company's portal logins. The admin also sees turned-off logins and last sign-ins."""
    with get_connection(snapshot=True) as conn:
        admin = company_admin(conn, client_id)
        rows = _rows(conn, client_id)
        versions = photos.user_versions(conn)
    admin_id = admin["id"] if admin else None
    manage = admin_id == viewer["id"]
    people = [_person(row, admin_id, viewer, manage, versions) for row in rows if manage or row["status"] != "Inactive"]
    people.sort(key=lambda item: (item["role"] != "Admin", STATUS_ORDER.get(item["status"], 3), item["name"].casefold()))
    return {
        "members": people, "canManage": manage, "limit": MAX_MEMBERS,
        "adminName": admin["name"] if admin and admin["status"] != "Inactive" else "",
    }


def _text(payload: dict[str, Any], key: str) -> str:
    value = payload.get(key)
    if not isinstance(value, str):
        raise ValueError("Enter your colleague’s name and work email.")
    return value


def invite(client_id: str, user: dict[str, Any], payload: dict[str, Any]) -> dict[str, Any]:
    """Create a portal login for a colleague and return it with its one-time invitation token."""
    name = " ".join(_text(payload, "name").split())
    email = _text(payload, "email").strip().lower()
    if not name or len(name) > NAME_LENGTH:
        raise ValueError("Enter your colleague’s name, up to 120 characters.")
    if not _valid_account_email(email) or "." not in email.rpartition("@")[2]:
        raise ValueError("Enter a valid work email address.")
    with get_connection() as conn:
        lock_writes(conn, "users")
        _require_admin(conn, client_id, user)
        # The same answer whether the address belongs to staff, another company or a deleted login.
        if conn.execute("SELECT 1 FROM users WHERE lower(email) = ?", (email,)).fetchone():
            raise ValueError("This email address can’t be invited. Use another address, or ask our team for help.")
        if len(_rows(conn, client_id)) >= MAX_MEMBERS:
            raise ValueError("Your company has reached the limit of 50 portal logins. Ask our team for help.")
        member_id = f"USR-{uuid4().hex}"
        conn.execute("""
            INSERT INTO users (id, initials, name, email, department, role, status, assigned_clients, last_login, password_hash)
            VALUES (?, ?, ?, ?, 'Client Portal', ?, 'Invited', '', 'Awaiting acceptance', '')
        """, (member_id, _initials(name), name, email, access.USER))
        conn.execute("INSERT INTO portal_memberships (user_id, client_id) VALUES (?, ?)", (member_id, client_id))
        token = _make_invitation(conn, member_id)
        _record_activity(conn, user["name"], "invited colleague", name, client_id)
        row = _member(conn, client_id, member_id)
        return {"member": _person(row, user["id"], user, True, {}), "token": token}


def renew(client_id: str, user: dict[str, Any], member_id: str) -> str:
    """A new one-time link for a colleague who has not accepted yet; the old link stops working."""
    with get_connection() as conn:
        lock_writes(conn, "users")
        _require_admin(conn, client_id, user)
        member = _member(conn, client_id, member_id)
        if member["status"] != "Invited":
            raise ValueError("This colleague has no pending invitation.")
        token = _make_invitation(conn, member_id)
        _record_activity(conn, user["name"], "made a new portal invitation link for", member["name"], client_id)
        return token


def set_status(client_id: str, user: dict[str, Any], member_id: str, status) -> dict[str, Any]:
    """Turn a colleague's sign-in off (Inactive) or back on (Active).

    Turning it off signs them out and cancels a pending invitation. Someone who never set a
    password is invited again instead, so the answer then carries a new invitation token.
    """
    if status not in ("Active", "Inactive"):
        raise ValueError("Choose whether this colleague can sign in.")
    with get_connection() as conn:
        lock_writes(conn, "users")
        _require_admin(conn, client_id, user)
        member = _member(conn, client_id, member_id)
        if member["id"] == user["id"]:
            raise ValueError("You can’t turn off your own sign-in.")
        token = None
        if status == "Inactive" and member["status"] != "Inactive":
            conn.execute("UPDATE users SET status = 'Inactive' WHERE id = ?", (member_id,))
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (member_id,))
            conn.execute("DELETE FROM invitations WHERE user_id = ?", (member_id,))
            _record_activity(conn, user["name"], "turned off portal sign-in for", member["name"], client_id)
        elif status == "Active" and member["status"] == "Invited":
            raise ValueError("Your colleague needs to accept their invitation first.")
        elif status == "Active" and member["status"] == "Inactive":
            if member["has_password"]:
                conn.execute("UPDATE users SET status = 'Active' WHERE id = ?", (member_id,))
            else:
                conn.execute("UPDATE users SET status = 'Invited', last_login = 'Awaiting acceptance' WHERE id = ?", (member_id,))
                token = _make_invitation(conn, member_id)
            _record_activity(conn, user["name"], "turned portal sign-in back on for", member["name"], client_id)
        row = _member(conn, client_id, member_id)
        return {"member": _person(row, user["id"], user, True, {}), "token": token}
