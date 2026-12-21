"""Select a company contact without reassigning anyone's messages, invites or campaign history.

The primary contact's portal login (``client_contacts.portal_user_id`` on the primary contact's
row) is the company admin: in the portal only they can hand the role to a colleague
(``repository.company_admin``).
"""
from uuid import uuid4

from .database import get_connection, lock_writes
from .repository import _record_activity, company_admin, full_date


def _people(conn, client_id, *, lock=False):
    contacts = conn.execute("""
        SELECT * FROM company_contacts WHERE client_id = ? AND archived = 0 ORDER BY is_primary DESC, (portal_user_id IS NOT NULL) DESC,
                 (id = 'primary-' || client_id) DESC, name, id
    """, (client_id,)).fetchall()
    accounts = conn.execute("""
        SELECT u.id, u.name, u.email, COALESCE(s.phone, '') AS phone FROM users u
        JOIN portal_memberships m ON m.user_id = u.id
        LEFT JOIN user_settings s ON s.user_id = u.id
        WHERE m.client_id = ? AND u.role = 'User' AND u.status = 'Active' AND u.deleted_at IS NULL
        ORDER BY u.name, u.id
    """ + (" FOR SHARE OF m, u" if lock else ""), (client_id,)).fetchall()
    # Some legacy companies also saved their original primary as an ordinary
    # contact. Present that person once, keeping the original booking identity.
    people = {}
    for c in contacts:
        key = (c["name"].strip().casefold(), c["email"].strip().casefold()) if c["email"] else c["id"]
        people.setdefault(key, c)
    return list(people.values()), accounts


def _matched(account, contacts, accounts):
    linked = next((c for c in contacts if c["portal_user_id"] == account["id"]), None)
    if linked:
        return linked
    available = [c for c in contacts if not c["portal_user_id"]]
    by_email = [c for c in available if c["email"].strip().casefold() == account["email"].casefold()]
    if by_email:
        return by_email[0] if len(by_email) == 1 else None
    # Older portal users may sign in with a different address from their contact.
    # Only use a unique name when the contact's email doesn't belong to another member.
    name = account["name"].strip().casefold()
    if sum(a["name"].strip().casefold() == name for a in accounts) != 1:
        return None
    member_emails = {a["email"].casefold() for a in accounts}
    by_name = [c for c in available if c["name"].strip().casefold() == name and c["email"].strip().casefold() not in member_emails]
    return by_name[0] if len(by_name) == 1 else None


def _is_admin(conn, client_id, user):
    admin = company_admin(conn, client_id)
    return bool(admin) and admin["id"] == user["id"]


def _link_primary(conn, client, account_id):
    """Link the company's current primary contact to a login, which makes that login the company admin.

    A primary contact that was never switched lives only on the client record; it is saved
    under its existing ``primary-<client id>`` ID first, so its history stays attached.
    """
    if client["primary_contact_id"]:
        conn.execute("UPDATE client_contacts SET portal_user_id = ? WHERE id = ?", (account_id, client["primary_contact_id"]))
        return
    contact_id = f"primary-{client['id']}"
    conn.execute("""
        INSERT INTO client_contacts (id, client_id, name, phone, email, portal_user_id) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone, email = EXCLUDED.email,
            portal_user_id = EXCLUDED.portal_user_id, archived = 0, deleted_at = NULL, deleted_by = ''
    """, (contact_id, client["id"], client["contact_person"], client["phone"], client["email"], account_id))
    conn.execute("UPDATE clients SET primary_contact_id = ? WHERE id = ?", (contact_id, client["id"]))


def link_new_login(conn, client_id, account_id, name, email):
    """Make a login that staff just created for the company's primary contact its admin.

    Only while the company has no admin, and only when the invitation names the primary contact:
    the same email address, or the same name when no other login at the company has that name.
    Staff typed these details, so they are trusted; later changes by the person are not.
    """
    client = conn.execute("SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (client_id,)).fetchone()
    if not client or not client["contact_person"].strip() or company_admin(conn, client_id):
        return False
    same_email = bool(client["email"].strip()) and email.strip().casefold() == client["email"].strip().casefold()
    same_name = name.strip().casefold() == client["contact_person"].strip().casefold()
    if not same_email:
        if not same_name or conn.execute("""
            SELECT 1 FROM users u JOIN portal_memberships m ON m.user_id = u.id
            WHERE m.client_id = ? AND u.id <> ? AND u.deleted_at IS NULL AND lower(trim(u.name)) = lower(trim(?))
        """, (client_id, account_id, name)).fetchone():
            return False
    _link_primary(conn, client, account_id)
    return True


def backfill_admins(conn):
    """Once, at the release that added company admins: link each primary contact to the login
    that already counted as them (``_matched``), so existing companies keep their admin."""
    clients = conn.execute("""
        SELECT c.* FROM clients c WHERE c.deleted_at IS NULL
          AND EXISTS (SELECT 1 FROM portal_memberships m WHERE m.client_id = c.id)
        ORDER BY c.id FOR UPDATE
    """).fetchall()
    linked = 0
    for client in clients:
        if company_admin(conn, client["id"]):
            continue
        contacts, accounts = _people(conn, client["id"])
        primary = next((c for c in contacts if c["is_primary"]), None)
        if not primary or primary["portal_user_id"]:
            continue
        logins = [a for a in accounts if (_matched(a, contacts, accounts) or {}).get("id") == primary["id"]]
        if len(logins) == 1:
            _link_primary(conn, client, logins[0]["id"])
            linked += 1
    return linked


def choices(client_id, portal, user):
    with get_connection(snapshot=True) as conn:
        if portal and not _is_admin(conn, client_id, user):
            return None
        contacts, accounts = _people(conn, client_id)
    options = []
    matched = set()
    for account in accounts:
        contact = _matched(account, contacts, accounts)
        if contact:
            matched.add(contact["id"])
            # The admin already is the primary contact. A login that only matches the primary
            # contact by email or name stays a choice, so staff can make it the admin.
            if contact["is_primary"] and contact["portal_user_id"] == account["id"]:
                continue
        options.append({"userId": account["id"], "name": account["name"]})
    if not portal:
        options.extend({"contactId": c["id"], "name": c["name"]} for c in contacts if not c["is_primary"] and c["id"] not in matched)
    return {"people": options}


def switch(client_id, payload, user, portal):
    with get_connection() as conn:
        lock_writes(conn, "client_contacts")
        client = conn.execute("SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (client_id,)).fetchone()
        if not client:
            return False
        contacts, accounts = _people(conn, client_id, lock=True)
        # In the portal only the company admin hands the role on (checked again under the lock).
        if portal and not _is_admin(conn, client_id, user):
            return False
        account = None
        if payload.get("userId"):
            account = next((a for a in accounts if a["id"] == payload["userId"]), None)
            if not account:
                return False
            target = _matched(account, contacts, accounts)
        elif not portal:
            target = next((c for c in contacts if c["id"] == payload.get("contactId")), None)
            if not target:
                return False
        else:
            return False
        if target and target["is_primary"]:
            if account and target["portal_user_id"] != account["id"]:
                # The primary contact's own login, matched by email or name: link it.
                _link_primary(conn, client, account["id"])
                _record_activity(conn, user["name"], "made the primary contact the company admin:", target["name"], client_id)
            return True

        # Preserve the outgoing person's original ID (including its historical Telegram links).
        previous = next((c for c in contacts if c["is_primary"]), None)
        if previous:
            conn.execute("""
                INSERT INTO client_contacts (id, client_id, name, phone, email) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, phone = EXCLUDED.phone, email = EXCLUDED.email
            """, (previous["id"], client_id, previous["name"], previous["phone"], previous["email"]))

        if target:
            contact_id = target["id"]
            if account:
                conn.execute("UPDATE client_contacts SET portal_user_id = ? WHERE id = ?", (account["id"], contact_id))
        else:
            target = account
            contact_id = f"CT-{uuid4().hex}"
            conn.execute("""
                INSERT INTO client_contacts (id, client_id, portal_user_id, name, email, phone) VALUES (?, ?, ?, ?, ?, ?)
            """, (contact_id, client_id, account["id"], account["name"], account["email"], account["phone"]))
        conn.execute("""
            UPDATE clients SET primary_contact_id = ?, contact_person = ?, email = ?, phone = ?, last_activity = ? WHERE id = ?
        """, (contact_id, target["name"], target["email"], target["phone"], full_date(), client_id))
        _record_activity(conn, user["name"], "changed the primary contact to", target["name"], client_id)
        return True
