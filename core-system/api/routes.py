"""CRM routes, authentication, and role-scoped responses."""

from __future__ import annotations

import json
import logging
import re
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, unquote, urlsplit

from crm import access, billing_documents, billing_files, cache, chat, client_delivery, company_members, consultation_messages, contact_messages, database, deletion, drive, export_documents, files, imports, photos, primary_contacts, profile_requests, receipt_links, service_requests, signatures, stalwart_settings, tax_calendar, telegram, telegram_alerts, telegram_app, telegram_bot, telegram_chat, two_step
from crm import repository as db
from crm.database import INTEGRITY_ERRORS, VALUE_ERRORS
from crm.environment import getenv

from . import campaign_routes

LOGGER = logging.getLogger(__name__)
# Company details, colleagues and the primary contact in the portal belong to the company admin.
ONLY_COMPANY_ADMIN = "Only your company admin can do this."
WRONG_PASSWORD = "Invalid email or password."
COOKIE_NAME = "helot_session"
LEGACY_COOKIE_NAME = "shalom_session"
MODULES = {
    "clients": "clientsView",
    "engagements": "servicesManage",
    "documents": "confidentialDocs",
    "tasks": "tasksManage",
    "communications": "communicationsManage",
    "invoices": "billingManage",
    "users": "userAdmin",
}

WRITE_MODULES = {
    **MODULES,
    "clients": "clientsEdit",
    "engagements": "contractsManage",
    "tasks": "tasksAssign",
}


def _cookie(token: str, age: int, secure: bool, embedded: bool = False) -> str:
    value = f"{COOKIE_NAME}={token}; Max-Age={age}; Path=/; HttpOnly"
    if not (secure or getenv("HELOT_SECURE_COOKIE") == "1"):
        return f"{value}; SameSite=Lax"
    # Telegram Web opens Mini Apps in an iframe. A partitioned SameSite=None cookie keeps that session
    # inside Telegram's frame. Writes still need a JSON body, which other sites cannot send without CORS.
    return f"{value}; SameSite=None; Secure; Partitioned" if embedded else f"{value}; SameSite=Lax; Secure"


def _session_token(raw_cookie: str) -> str:
    cookies = SimpleCookie()
    cookies.load(raw_cookie)
    name = COOKIE_NAME if COOKIE_NAME in cookies else LEGACY_COOKIE_NAME
    return cookies[name].value if name in cookies else ""


def _agent_assignment_name(user: dict) -> str | None:
    return access.agent_name(user["role"], user["name"], user["role"] == access.AGENT and db.has_unique_staff_name(user["name"]))


def _visible_clients(user: dict, clients: list[dict], agent_name: str | None = None) -> list[dict]:
    if access.allows(user["role"], "clientsAll"):
        return clients
    return [
        client for client in clients
        if access.sees_client(user["assignedClients"], agent_name, client["id"], client["code"], client["companyName"], client["assignedManager"])
    ]


def _access_snapshot(user: dict) -> dict:
    user = db.user_with_settings(user)
    role = user["role"]
    user["permissions"] = access.permissions(role)
    if access.allows(role, "portalAccess"):
        return db.get_customer_workspace(user)
    snapshot = db.get_bootstrap()
    full_access = access.allows(role, "clientsAll")
    agent_name = _agent_assignment_name(user)
    clients = _visible_clients(user, snapshot["clients"], agent_name) if access.allows(role, "clientsView") else []
    client_ids = {client["id"] for client in clients}
    if not full_access:
        for client in clients:
            for field in ("registrationNumber", "taxVatTin", "notes"):
                client[field] = ""

    result = {
        "user": user,
        "clients": clients,
        "services": snapshot["services"],
        "activities": snapshot["activities"] if access.allows(role, "historyView") else [],
        "users": snapshot["users"] if access.allows(role, "userAdmin") else [],
    }
    if role == access.MANAGER:
        result["users"] = [
            {key: member[key] for key in ("id", "name", "status", "department", "photo")}
            for member in snapshot["users"] if member["role"] != access.USER
        ]
    # Staff pictures by account name, for task assignees, service agents and the activity feed.
    result["staffPhotos"] = {
        member["name"]: member["photo"]
        for member in snapshot["users"] if member["role"] != access.USER and member["photo"]
    }
    # Portal accounts of the companies this person can see, for the client Users tab.
    result["portalAccounts"] = [
        {
            "id": member["id"], "initials": member["initials"], "name": member["name"], "email": member["email"],
            "status": member["status"], "lastLogin": member["lastLogin"], "clientId": member["customerClientId"],
            "photo": member["photo"], "companyAdmin": member["companyAdmin"],
        }
        for member in snapshot["users"]
        if member["role"] == access.USER and member["customerClientId"] in client_ids
    ]
    for module in ("engagements", "documents", "tasks", "communications", "invoices"):
        records = snapshot[module] if access.allows(role, MODULES[module]) else []
        if not full_access:
            records = [
                record for record in records
                if (record["clientId"] in client_ids or (module == "tasks" and not record["clientId"]))
                and (module != "tasks" or record["assignee"] == agent_name)
            ]
        if module == "engagements" and not access.allows(role, "contractsManage"):
            records = [{**record, "fee": ""} for record in records]
        result[module] = records
    # Requests from the portal go to the people who can assign services.
    result["serviceRequests"] = [
        item for item in snapshot.get("serviceRequests", [])
        if access.allows(role, "contractsManage") and (full_access or item["clientId"] in client_ids)
    ]
    # Company detail changes from the portal go to the people who can edit client profiles.
    result["profileRequests"] = [
        item for item in snapshot.get("profileRequests", [])
        if access.allows(role, "clientsEdit") and (full_access or item["clientId"] in client_ids)
    ]
    # Completed services waiting to be billed, for the people who issue bills.
    result["unbilledServices"] = [
        item for item in snapshot.get("unbilledServices", [])
        if access.allows(role, "billingManage") and (full_access or item["clientId"] in client_ids)
    ]
    # New messages to the Telegram bot, for the client's agents, Managers and Administrators.
    result["telegramUnread"] = telegram_chat.unread(user["id"], None if full_access else list(client_ids)) \
        if access.allows(role, "communicationsManage") else []
    if access.allows(role, "userAdmin"):
        result["rolePermissions"] = {name: access.permissions(name) for name in access.ROLE_PERMISSIONS}
    if access.allows(role, "historyView") and not access.allows(role, "billingManage"):
        # Managers can see task ownership and workload without financial activity.
        result["activities"] = [item for item in result["activities"] if "payment" not in item["text"].lower() and "invoice" not in item["text"].lower()]
    return result


def response(status: int, data: dict, headers: dict | None = None) -> tuple:
    return status, data, {"Cache-Control": "no-store", **(headers or {})}


def _require_choice(payload: dict, key: str, values: set) -> None:
    if key in payload and payload[key] not in values:
        raise ValueError(f"Select a valid {key}.")


def _before_cursor(query: dict) -> int | None:
    before = query.get("before", [""])[0]
    if not before:
        return None
    if not re.fullmatch(r"[0-9]{1,19}", before) or not 0 < int(before) < 2**63:
        raise ValueError("Invalid history cursor.")
    return int(before)


def _file(file, missing):
    """A stored file, streamed by the server layer (api/server.py) as a forced download."""
    return (200, file, {"Cache-Control": "private, no-store"}) if file else response(404, {"error": missing})


# Invoices, receipts and files opened from a shared link: never indexed, and the link never leaks to another site.
PUBLIC_HEADERS = {"X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer"}
# The invoice PDF or a receipt PDF, and its share link (/link, /link/stop), after the invoice's path.
BILLING_DOCUMENT = r"/(?:document|receipts/([\w-]+))(?:/(link)(?:/(stop))?)?"


def _billing_document(method, client_id, invoice_id, payment_id, link, stop, user):
    """An invoice or receipt PDF, or its share link, for one of the company's issued invoices.

    The portal reaches this for its own company and billing staff for clients they can see.
    """
    record = client_delivery.billing_record(client_id, invoice_id, payment_id)
    if not record:
        return response(404, {"error": "Record not found."})
    invoice, payment, _ = record
    if not link:
        if method != "GET":
            return response(404, {"error": "Record or page not found."})
        document = billing_documents.documents_file([record])
        if access.allows(user["role"], "billingManage"):
            billing_files.save([record], user)
        return _file(document, "Record not found.")
    kind, shared_id, number = ("receipt", payment["id"], payment["receiptNumber"]) if payment else ("invoice", invoice["id"], invoice["id"])
    if method == "GET" and not stop:
        return response(200, {"link": receipt_links.current(kind, shared_id, user)})
    if method == "POST" and not stop:
        shared = receipt_links.share(kind, shared_id, client_id, number, user)
        billing_files.save([record], user)
        return response(200, {"link": shared})
    if method == "POST":
        receipt_links.stop(kind, shared_id, client_id, number, user)
        return response(200, {"link": None})
    return response(404, {"error": "Record or page not found."})


def _billing_documents(payload, user):
    """Invoices and receipts chosen in Billing as one PDF, signed by the person exporting when they ask, and listed in Files."""
    chosen = payload.get("documents")
    if not isinstance(chosen, list) or not 1 <= len(chosen) <= billing_documents.MAX_DOCUMENTS or not all(
            isinstance(item, dict) and isinstance(item.get("invoiceId"), str) and isinstance(item.get("paymentId"), (str, type(None)))
            for item in chosen):
        raise ValueError("Choose between 1 and 30 invoices or receipts.")
    wanted = [(item["invoiceId"], item.get("paymentId") or None) for item in chosen]
    visible = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
    owners = {invoice_id: client_delivery.invoice_client(invoice_id) for invoice_id, _ in wanted}
    if not set(owners.values()) <= visible:
        return response(404, {"error": "Record not found."})
    found = {}
    for client_id in set(owners.values()):
        pairs = [pair for pair in wanted if owners[pair[0]] == client_id]
        records = client_delivery.billing_records(client_id, pairs)
        if records is None:
            return response(404, {"error": "Record not found."})
        found.update(zip(pairs, records))
    records = [found[pair] for pair in wanted]
    signature = signatures.sign(user, payload.get("signature"))
    document = billing_documents.documents_file(records, signature)
    billing_files.save(records, user, signature)
    if signature:
        db.record_signed_documents(user["name"], records)
    return _file(document, "Record not found.")


def _shared_document(method, kind, token, pdf):
    """An invoice or receipt opened from a share link, without signing in: its details, or the PDF."""
    link = receipt_links.opened(kind, token) if method == "GET" else None
    record = link and client_delivery.billing_record(link["client_id"], link["invoice_id"], link["payment_id"])
    if not record:
        return response(404, {"error": f"This {kind} link is not available. It may have expired or been turned off."}, PUBLIC_HEADERS)
    signature = billing_files.signature(record)
    if pdf:
        return 200, billing_documents.documents_file([record], signature), {"Cache-Control": "private, no-store", **PUBLIC_HEADERS}
    return response(200, receipt_links.public_view(*record, link, signature), PUBLIC_HEADERS)


def _shared_file(method, token, download):
    """A file in Files opened from its share link, without signing in: its name and size, or the file."""
    found = drive.public_file(token) if method == "GET" else None
    if not found or not found[1]:
        return response(404, {"error": "This file link is not available. It may have expired or been turned off."}, PUBLIC_HEADERS)
    view, file = found
    return (200, file, {"Cache-Control": "private, no-store", **PUBLIC_HEADERS}) if download else response(200, view, PUBLIC_HEADERS)


def upload(stream, length: int, content_type: str, encoded_name: str, cookie: str) -> tuple:
    """POST /api/uploads: stream one raw file (up to 1 GiB) to disk and return its upload ID.

    The body is the file itself (application/octet-stream) and X-File-Name carries the
    URL-encoded name. That custom header also means a cross-site page cannot send this
    request without a CORS preflight, which the API never grants.
    """
    try:
        user = db.session_user(_session_token(cookie))
        if not user:
            return response(401, {"error": "Sign in to access the workspace."})
        if content_type.split(";", 1)[0].strip() != "application/octet-stream" or not encoded_name:
            return response(415, {"error": "Send the file as application/octet-stream with its name."})
        if not 0 < length <= files.MAX_UPLOAD_BYTES:
            return response(413, {"error": "Files must be between 1 byte and 1 GB."})
        return response(201, files.receive(database.get_connection, stream, length, unquote(encoded_name), user["id"]))
    except ValueError as exc:
        return response(400, {"error": str(exc)})
    except OSError:
        LOGGER.exception("Upload could not be stored")
        return response(500, {"error": "The file could not be saved on the server."})


def _drive_viewer(user) -> drive.Viewer:
    """Who is browsing Files: a portal account's company, or the clients a staff member works with."""
    role = access.normalize_role(user["role"])
    if role == access.USER:
        return drive.Viewer(user["id"], user["name"], role, db.customer_client_id(user["id"]))
    clients = _visible_clients(user, db.list_clients(), _agent_assignment_name(user)) if access.allows(role, "clientsView") else []
    return drive.Viewer(user["id"], user["name"], role, client_ids=frozenset(client["id"] for client in clients),
                        sees_documents=access.allows(role, "confidentialDocs"),
                        sees_messages=access.allows(role, "communicationsManage"),
                        sees_billing=access.allows(role, "billingManage"))


def _drive_sent(method, client_id, kind, file_id, user):
    """Download a file a client sent (Files → a client's folder → Sent by the client)."""
    viewer = _drive_viewer(user)
    if not viewer.staff:
        return response(403, {"error": "Your role does not have access to this area."})
    if method != "GET":
        return response(404, {"error": "Record or page not found."})
    return _file(drive.sent_file(viewer, client_id, kind, file_id), "File not found.")


def _drive_billing(method, file_id, action, user):
    """An invoice or receipt in Files (crm/billing_files.py): its PDF as the record stands now, or taking it out."""
    viewer = _drive_viewer(user)
    if not viewer.sees_billing:
        return response(403, {"error": "Your role does not have access to this area."})
    if method == "GET" and action == "download":
        return _file(billing_files.document(viewer.client_ids, file_id), "File not found.")
    if method == "POST" and action == "delete" and billing_files.remove(viewer.client_ids, file_id, user):
        return response(200, {"id": file_id, "deleted": True})
    return response(404, {"error": "File or folder not found."})


def _drive(method, kind, item_id, action, query, payload, user):
    """Files: My files, team folders, client folders and shared items (crm/drive.py). Portal accounts
    only view their company's folder and what is shared with their company."""
    viewer = _drive_viewer(user)
    if not viewer.staff and not viewer.client_id:
        return response(403, {"error": "Your role does not have access to this area."})
    missing = response(404, {"error": "File or folder not found."})
    try:
        if kind is None:
            if method != "GET":
                return response(404, {"error": "Record or page not found."})
            place, folder = query.get("place", [""])[0], query.get("folder", [""])[0]
            listing = drive.browse(viewer, place, folder)
            return response(200, listing) if listing else missing
        if kind == "items" and item_id and action == "download" and method == "GET":
            return _file(drive.download(viewer, item_id), "File not found.")
        if not viewer.staff:
            return response(403, {"error": "Your role does not allow that change."})
        if kind == "share-targets" and not item_id and method == "GET":
            clients = _visible_clients(user, db.list_clients(), _agent_assignment_name(user))
            return response(200, drive.share_targets(viewer, clients))
        if kind == "folders" and not item_id and method == "POST":
            return response(201, drive.create_folder(viewer, payload))
        if kind == "files" and not item_id and method == "POST":
            return response(201, drive.add_file(viewer, payload))
        if kind == "items" and item_id:
            if action is None and method == "PATCH":
                return response(200, drive.rename(viewer, item_id, payload))
            if action == "delete" and method == "POST":
                return response(200, drive.delete(viewer, item_id))
            if action in ("link", "link/stop"):
                client_id, name = drive.linkable(viewer, item_id)
                if method == "GET" and action == "link":
                    return response(200, {"link": receipt_links.current("file", item_id, user)})
                if method == "POST" and action == "link":
                    return response(200, {"link": receipt_links.share("file", item_id, client_id, name, user)})
                if method == "POST":
                    receipt_links.stop("file", item_id, client_id, name, user)
                    return response(200, {"link": None})
            if action == "shares" and method == "GET":
                return response(200, drive.get_shares(viewer, item_id))
            if action == "shares" and method == "PUT":
                return response(200, drive.set_shares(viewer, item_id, payload, set(viewer.client_ids)))
        return response(404, {"error": "Record or page not found."})
    except drive.NotFound:
        return missing
    except drive.Forbidden as exc:
        return response(403, {"error": str(exc)})


def _resource_or_missing(resource, key):
    return response(200, {key: resource}) if resource is not None else response(404, {"error": "Record not found."})


def _chat_route(method, path, query, payload, user):
    role = user["role"]
    if access.allows(role, "portalAccess"):
        client_id = db.customer_client_id(user["id"])
        client_ids = {client_id} if client_id else set()
    elif access.allows(role, "clientsAll"):
        client_ids = None
    elif access.allows(role, "communicationsManage"):
        client_ids = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
    else:
        return response(403, {"error": "Your role does not have access to this area."})

    if path == "/api/chat":
        if method == "GET":
            return response(200, {"threads": chat.list_threads(client_ids, user["id"])})
        if method == "POST":
            return _resource_or_missing(chat.open_thread(
                payload.get("clientId"), client_ids, subject=payload.get("subject"), fresh=payload.get("new") is True, user=user,
            ), "thread")
    draft = re.fullmatch(r"/api/chat/([\w-]+)/draft", path)
    if draft and method == "PUT":
        saved = chat.save_draft(draft[1], client_ids, payload, user)
        return response(200, saved) if saved is not None else response(404, {"error": "Conversation not found."})
    match = re.fullmatch(r"/api/chat/([\w-]+)(?:/(messages)(?:/([\w-]+)/(attachment|delete))?)?", path)
    if match:
        thread_id, messages, message_id, action = match.groups()
        if method == "POST" and action == "delete":
            deleted = chat.delete_message(thread_id, message_id, client_ids, user)
            return response(200, {"deleted": True}) if deleted else response(404, {"error": "Message not found."})
        if method == "GET" and action == "attachment":
            file = chat.get_attachment(thread_id, message_id, client_ids)
            return _file(file, "Attachment not found.")
        if method == "POST" and messages and not message_id:
            return _resource_or_missing(chat.send_message(thread_id, client_ids, payload, user), "message")
        if method == "GET" and not messages:
            detail = chat.read_thread(thread_id, client_ids, _before_cursor(query), user["id"])
            return response(200, detail) if detail else response(404, {"error": "Conversation not found."})
        if method == "PATCH" and not messages and access.allows(role, "communicationsManage"):
            return _resource_or_missing(chat.update_archive(thread_id, client_ids, payload.get("archived"), user), "thread")
    return response(404, {"error": "Conversation or page not found."})


def _staff_chat_route(method, path, query, payload, user):
    # Staff message staff; portal users message colleagues from their own company.
    company = None
    if not access.allows(user["role"], "internalChat"):
        company = db.customer_client_id(user["id"]) if access.allows(user["role"], "portalAccess") else ""
        if not company:
            return response(403, {"error": "Your role does not have access to this area."})
    user_id = user["id"]
    if path == "/api/internal-chat":
        if method == "GET":
            return response(200, chat.staff_inbox(user_id, company))
        if method == "POST":
            return _resource_or_missing(chat.open_staff_thread(
                user_id, payload.get("recipientId"), company, subject=payload.get("subject"), fresh=payload.get("new") is True,
            ), "thread")
    draft = re.fullmatch(r"/api/internal-chat/([\w-]+)/draft", path)
    if draft and method == "PUT":
        saved = chat.save_staff_draft(draft[1], payload, user)
        return response(200, saved) if saved is not None else response(404, {"error": "Conversation not found."})
    match = re.fullmatch(r"/api/internal-chat/([\w-]+)(?:/(messages)(?:/([\w-]+)/(attachment|delete))?)?", path)
    if match:
        thread_id, messages, message_id, action = match.groups()
        if method == "POST" and action == "delete":
            deleted = chat.delete_staff_message(thread_id, message_id, user)
            return response(200, {"deleted": True}) if deleted else response(404, {"error": "Message not found."})
        if method == "GET" and action == "attachment":
            file = chat.get_staff_attachment(thread_id, message_id, user_id)
            return _file(file, "Attachment not found.")
        if method == "POST" and messages and not message_id:
            return _resource_or_missing(chat.send_staff_message(thread_id, payload, user, company), "message")
        if method == "GET" and not messages:
            detail = chat.read_staff_thread(thread_id, user_id, _before_cursor(query), company)
            return response(200, detail) if detail else response(404, {"error": "Conversation not found."})
        # Staff end and reopen their own conversations; colleague chats in the portal stay open.
        if method == "PATCH" and not messages and company is None:
            return _resource_or_missing(chat.update_staff_archive(thread_id, payload.get("archived"), user), "thread")
    return response(404, {"error": "Conversation or page not found."})


def _portal_document_upload(method, document_id, payload, user):
    if not access.allows(user["role"], "portalAccess"):
        return response(403, {"error": "Your role does not have access to this area."})
    if method != "POST":
        return response(404, {"error": "Record or page not found."})
    visible = _access_snapshot(user)
    # Customers may only upload against checklist items shown in their own portal.
    if not visible["clients"] or not any(item["id"] == document_id for item in visible["documents"]):
        return response(404, {"error": "Record not found."})
    if not db.submit_customer_document(document_id, visible["clients"][0]["id"], payload):
        return response(404, {"error": "Record not found."})
    return response(200, _access_snapshot(user))


def _portal_service_request(method, request_id, action, payload, user):
    if not access.allows(user["role"], "portalAccess"):
        return response(403, {"error": "Your role does not have access to this area."})
    client_id = db.customer_client_id(user["id"])
    if method != "POST" or not client_id or bool(request_id) != bool(action):
        return response(404, {"error": "Record or page not found."})
    if request_id:
        done = (service_requests.cancel if action == "cancel" else deletion.delete_service_request)(user, client_id, request_id)
        if not done:
            return response(404, {"error": "Record not found."})
    else:
        service_requests.submit(user, client_id, payload, db.list_services(), db._record_activity)
    return response(200 if request_id else 201, _access_snapshot(user))


def _logo_payload(payload):
    if not isinstance(payload.get("logo"), str):
        raise ValueError("Invalid request fields.")
    return payload["logo"]


def _photo(method, kind, record_id, user):
    """GET /api/photos/{users|clients}/{id}: a picture the signed-in person may see.

    Staff pictures are visible to everyone signed in. A portal account's picture and a
    company logo follow company access: staff who can open that client, or people of
    that company in the portal.
    """
    if method != "GET":
        return response(404, {"error": "Record or page not found."})
    role = user["role"]
    company = db.customer_client_id(user["id"]) if access.allows(role, "portalAccess") else None

    def can_see(client_id):
        if company is not None:
            return bool(client_id) and client_id == company
        if not access.allows(role, "clientsView"):
            return False
        return access.allows(role, "clientsAll") or client_id in {
            client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))
        }

    image = photos.file_for(kind, record_id, can_see)
    if image is None:
        return response(404, {"error": "Picture not found."})
    return 200, files.FileBody(f"{kind[:-1]}-{record_id}.webp", content=image), {"Cache-Control": "private, max-age=86400"}


def _portal_company(method, action, payload, user):
    if not access.allows(user["role"], "portalAccess"):
        return response(403, {"error": "Your role does not have access to this area."})
    client_id = db.customer_client_id(user["id"])
    if method != ("POST" if action else "PATCH") or not client_id:
        return response(404, {"error": "Record or page not found."})
    if not db.is_company_admin(client_id, user["id"]):
        return response(403, {"error": ONLY_COMPANY_ADMIN})
    if action == "logo":
        db.update_client_logo(client_id, _logo_payload(payload), user["name"])
        return response(200, _access_snapshot(user))
    if action:
        if not profile_requests.cancel(user, client_id):
            return response(404, {"error": "Record not found."})
        return response(200, _access_snapshot(user))
    profile_requests.submit(user, client_id, payload, db._record_activity, db.apply_client_update)
    return response(200, _access_snapshot(user))


def _portal_colleagues(method, member_id, action, payload, user):
    """Portal Settings → Colleagues: everyone at the company sees the list; its admin changes it."""
    if not access.allows(user["role"], "portalAccess"):
        return response(403, {"error": "Your role does not have access to this area."})
    client_id = db.customer_client_id(user["id"])
    if not client_id:
        return response(404, {"error": "Record or page not found."})
    try:
        if not member_id and method == "GET":
            return response(200, company_members.members(client_id, user))
        if not member_id and method == "POST":
            return response(201, company_members.invite(client_id, user, payload))
        if member_id and action == "invitation" and method == "POST":
            return response(200, {"token": company_members.renew(client_id, user, member_id)})
        if member_id and not action and method == "PATCH":
            return response(200, company_members.set_status(client_id, user, member_id, payload.get("status")))
    except company_members.NotAdmin:
        return response(403, {"error": ONLY_COMPANY_ADMIN})
    except LookupError:
        return response(404, {"error": "Record not found."})
    return response(404, {"error": "Record or page not found."})


def _staff_profile_request(method, request_id, action, payload, user):
    if method != "POST":
        return response(404, {"error": "Record or page not found."})
    if not access.allows(user["role"], "clientsEdit"):
        return response(403, {"error": "Your role does not allow that change."})
    request = profile_requests.find(request_id)
    visible = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
    if not request or request["clientId"] not in visible:
        return response(404, {"error": "Record not found."})
    if not profile_requests.decide(request_id, action == "approve", payload, user["name"], db._record_activity, db.apply_client_update):
        return response(404, {"error": "Record not found."})
    return response(200, _access_snapshot(user))


def _staff_service_request(method, request_id, payload, user):
    if method != "POST":
        return response(404, {"error": "Record or page not found."})
    if not access.allows(user["role"], "contractsManage"):
        return response(403, {"error": "Your role does not allow that change."})
    request = service_requests.find(request_id)
    visible = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
    if not request or request["clientId"] not in visible:
        return response(404, {"error": "Record not found."})
    if not service_requests.decline(request_id, payload, user["name"], db._record_activity):
        return response(404, {"error": "Record not found."})
    return response(200, _access_snapshot(user))


def _signed_in(login, secure: bool, in_telegram: bool = False, **extra) -> tuple:
    """The workspace and its session cookie, or the code the sign-in still needs (crm/two_step.py).

    That is a 401 like a wrong password: nobody is signed in yet.
    """
    if isinstance(login, two_step.Step):
        return response(401, login.answer())
    user, token, seconds = login
    return response(200, {**_access_snapshot(user), **extra}, {
        "Set-Cookie": _cookie(token, seconds, secure, embedded=in_telegram),
    })


def _own_two_step(method, action, payload, user, token):
    """Someone's own two-step sign-in, in Settings."""
    if method == "GET" and not action:
        return response(200, two_step.status(user))
    if method == "POST" and action == "setup":
        return response(200, two_step.start_setup(user, payload))
    if method == "POST" and action == "confirm":
        return response(200, two_step.confirm_setup(user, payload.get("challenge"), payload.get("code"), token))
    if method == "POST" and action == "recovery-codes":
        return response(200, two_step.renew_recovery_codes(user, payload.get("code")))
    if method == "POST" and action == "off":
        return response(200, two_step.turn_off(user, payload.get("code")))
    return response(404, {"error": "Record or page not found."})


def _route(method: str, path: str, query: dict, payload: dict, token: str, secure: bool) -> tuple:
    if method == "GET" and path in ("/", "/api/health"):
        database_ready = database.healthy()
        return response(200 if database_ready else 503, {
            "status": "ok" if database_ready else "unavailable",
            "service": "helot-crm",
            "databaseMode": "production",
            "cacheStatus": cache.status(),
        })

    if method == "POST" and path == "/api/auth/login":
        login = db.authenticate_user(payload.get("email", ""), payload.get("password", ""), token)
        return _signed_in(login, secure) if login else response(401, {"error": WRONG_PASSWORD})
    if method == "POST" and path == "/api/auth/accept":
        return _signed_in(db.accept_invitation(payload.get("token", ""), payload.get("password", ""), token), secure)
    if method == "POST" and path == "/api/auth/two-step":
        login, in_telegram, recovery_codes = two_step.finish(payload.get("challenge"), payload.get("code"), token)
        return _signed_in(login, secure, in_telegram, recoveryCodes=recovery_codes)

    if method == "POST" and path == "/api/telegram/app/session":
        login = telegram_app.sign_in(payload.get("initData"), token)
        if isinstance(login, tuple) and login[0] is None:
            return response(200, {"linked": False, "firstName": login[1]["firstName"]})
        return _signed_in(login, secure, in_telegram=True, linked=True)
    if method == "POST" and path == "/api/telegram/app/link":
        login = telegram_app.link(payload.get("initData"), payload.get("email", ""), payload.get("password", ""), token)
        return _signed_in(login, secure, in_telegram=True, linked=True) if login else response(401, {"error": WRONG_PASSWORD})

    if method == "POST" and path == "/api/auth/logout":
        db.delete_session(token)
        return response(200, {}, {"Set-Cookie": _cookie("", 0, secure)})

    if method == "POST" and path == "/api/reservations":
        reservation = db.create_reservation(payload)
        return response(201, {"reservation": reservation, "telegramLink": _booking_telegram_link(reservation)})

    shared = re.fullmatch(r"/api/public/(invoice|receipt)s/([^/]+)(/pdf)?", path)
    if shared:
        return _shared_document(method, shared[1], shared[2], bool(shared[3]))

    shared_file = re.fullmatch(r"/api/public/files/([^/]+)(/download)?", path)
    if shared_file:
        return _shared_file(method, shared_file[1], bool(shared_file[2]))

    if method == "PATCH" and path == "/api/me/settings":
        if token:
            updated = db.update_own_settings(token, payload)
            if updated:
                return response(200, _access_snapshot(updated))
        return response(401, {"error": "Sign in to access the workspace."})

    user = db.session_user(token)
    if not user:
        return response(401, {"error": "Sign in to access the workspace."})
    role = user["role"]
    payload["actor"] = user["name"]
    # Uploads are attached only by the account that sent them (crm/files.claim).
    payload["uploaderId"] = user["id"]

    if method == "POST" and path == "/api/telegram/app/unlink":
        telegram_app.unlink(user["id"])
        db.delete_session(token)
        return response(200, {}, {"Set-Cookie": _cookie("", 0, secure, embedded=True)})

    own_two_step = re.fullmatch(r"/api/me/two-step(?:/(setup|confirm|recovery-codes|off))?", path)
    if own_two_step:
        return _own_two_step(method, own_two_step[1], payload, user, token)

    if path == "/api/me/telegram" and method == "GET":
        return response(200, telegram_alerts.settings(user["id"]))
    if path == "/api/me/telegram" and method == "PUT":
        if "messages" in payload:
            return response(200, telegram_alerts.set_messages(user["id"], payload["messages"]))
        return response(200, telegram_alerts.set_enabled(user["id"], payload.get("enabled")))
    if path == "/api/me/telegram/connect" and method == "POST":
        return response(200, telegram_alerts.connect_link(user["id"]))
    if path == "/api/me/telegram/disconnect" and method == "POST":
        return response(200, telegram_alerts.disconnect(user["id"]))

    if path in ("/api/me/signature", "/api/me/signature/remove"):
        # The signature someone keeps to sign exported PDFs. Client accounts do not sign.
        if access.allows(role, "portalAccess"):
            return response(403, {"error": "Your role does not have access to this area."})
        if method == "GET" and path == "/api/me/signature":
            return response(200, {"signature": signatures.saved(user["id"])})
        if method == "POST" and path.endswith("/remove"):
            signatures.forget(user["id"])
            return response(200, {"signature": None})
        return response(404, {"error": "Record or page not found."})

    if path == "/api/admin/sessions":
        if not access.allows(role, "userAdmin"):
            return response(403, {"error": "Your role does not have access to this area."})
        if method == "GET":
            return response(200, db.session_settings())
        if method == "PUT":
            return response(200, db.save_session_settings(payload, user["name"]))
        return response(404, {"error": "Record or page not found."})

    if path in ("/api/admin/telegram/app", "/api/admin/telegram/app/disconnect"):
        if not access.allows(role, "userAdmin"):
            return response(403, {"error": "Your role does not have access to this area."})
        if method == "GET" and path == "/api/admin/telegram/app":
            return response(200, telegram_app.get_settings())
        if method == "PUT" and path == "/api/admin/telegram/app":
            return response(200, telegram_app.save_settings(payload))
        if method == "POST" and path.endswith("/disconnect"):
            return response(200, telegram_app.clear_settings())
        return response(404, {"error": "Record or page not found."})

    if path in ("/api/admin/telegram", "/api/admin/telegram/check", "/api/admin/telegram/disconnect"):
        if not access.allows(role, "userAdmin"):
            return response(403, {"error": "Your role does not have access to this area."})
        if method == "GET" and path == "/api/admin/telegram":
            return response(200, {**telegram.get_settings(), "bot": telegram_bot.status()})
        if method == "PUT" and path == "/api/admin/telegram":
            status, result = telegram.save_token(payload)
            if status == 200:
                telegram_bot.remember_bot(result["botId"], result.get("username") or "")
            return response(status, result)
        if method == "POST" and path.endswith("/check"):
            status, result = telegram.check_connection()
            return response(status, result)
        if method == "POST" and path.endswith("/disconnect"):
            result = telegram.clear_token()
            if not result["tokenConfigured"]:
                telegram_bot.forget_bot()
            return response(200, result)
        return response(404, {"error": "Record or page not found."})

    email_route = re.fullmatch(r"/api/admin/email/stalwart(?:/(check|disconnect))?", path)
    if email_route:
        if not access.allows(role, "userAdmin"):
            return response(403, {"error": "Your role does not have access to this area."})
        action = email_route.group(1)
        settings = stalwart_settings
        if method == "GET" and action is None:
            return response(200, settings.get_settings())
        if method == "PUT" and action is None:
            return response(200, settings.save_settings(payload))
        if method == "POST" and action == "check":
            status, result = settings.check_connection()
            return response(status, result)
        if method == "POST" and action == "disconnect":
            return response(200, settings.clear_settings())
        return response(404, {"error": "Record or page not found."})

    if method == "GET" and path == "/api/bootstrap":
        return response(200, _access_snapshot(user))

    portal_billing = re.fullmatch(r"/api/portal/invoices/([\w-]+)" + BILLING_DOCUMENT, path)
    if portal_billing:
        if not access.allows(role, "portalAccess"):
            return response(403, {"error": "Your role does not have access to this area."})
        client_id = db.customer_client_id(user["id"])
        if not client_id:
            return response(404, {"error": "Record not found."})
        return _billing_document(method, client_id, portal_billing[1], *portal_billing.groups()[1:], user)

    portal_delivery = re.fullmatch(r"/api/portal/(reports|invoices)(?:/([\w-]+)/(attachment|pay)(?:/([\w-]+))?)?", path)
    if portal_delivery:
        if not access.allows(role, "portalAccess"):
            return response(403, {"error": "Your role does not have access to this area."})
        client_id = db.customer_client_id(user["id"])
        if not client_id:
            return response(404, {"error": "Record not found."})
        resource, record_id, action, payment_id = portal_delivery.groups()
        if resource == "reports":
            if method == "GET" and not record_id:
                return response(200, {"reports": client_delivery.list_reports(client_id)})
            if method == "GET" and action == "attachment" and not payment_id:
                return _file(client_delivery.report_attachment(record_id, {client_id}), "File not found.")
        else:
            preview = getenv("HELOT_PREVIEW_PAYMENTS") == "1"
            if method == "POST" and action == "pay" and not payment_id:
                if not preview:
                    return response(403, {"error": "Preview payments are disabled."})
                if payload.get("confirmPreview") is not True:
                    raise ValueError("Confirm that this is a preview payment. No money will be charged.")
                paid = db.record_payment(record_id, {
                    "actor": user["name"], "paymentType": payload.get("paymentType", "Full"),
                    "amount": payload.get("amount"), "requestId": payload.get("requestId", ""), "method": "Preview payment",
                }, client_id=client_id, user_id=user["id"])
                if paid is None:
                    return response(404, {"error": "Record not found."})
                return response(200, {"invoices": client_delivery.list_invoices(client_id), "previewPaymentsEnabled": preview})
            if method == "GET" and not record_id:
                return response(200, {"invoices": client_delivery.list_invoices(client_id), "previewPaymentsEnabled": preview})
        return response(404, {"error": "Record or page not found."})

    task_report = re.fullmatch(r"/api/tasks/([\w-]+)/report", path)
    staff_report_file = re.fullmatch(r"/api/task-reports/([\w-]+)/attachment", path)
    if task_report or staff_report_file:
        if not access.allows(role, "tasksManage"):
            return response(403, {"error": "Your role does not allow that change."})
        visible = _access_snapshot(user)
        client_ids = {client["id"] for client in visible["clients"]}
        if staff_report_file and method == "GET":
            return _file(client_delivery.report_attachment(staff_report_file[1], client_ids), "File not found.")
        if task_report:
            task = next((task for task in visible["tasks"] if task["id"] == task_report[1]), None)
            if not task or not task["clientId"]:
                return response(404, {"error": "Record not found."})
            managing = access.allows(role, "tasksAssign")
            if not managing and (task["assignee"] != user["name"] or not db.has_unique_staff_name(user["name"])):
                return response(403, {"error": "Only the assigned agent or a task manager can share this report."})
            if method == "GET":
                return response(200, {"report": client_delivery.task_report(task_report[1])})
            if method == "POST":
                report = client_delivery.publish_report(task_report[1], payload, user, client_ids, None if managing else user["name"])
                return _resource_or_missing(report, "report")
        return response(404, {"error": "Record or page not found."})
    if path == "/api/chat" or path.startswith("/api/chat/"):
        return _chat_route(method, path, query, payload, user)
    if path == "/api/internal-chat" or path.startswith("/api/internal-chat/"):
        return _staff_chat_route(method, path, query, payload, user)
    portal_document = re.fullmatch(r"/api/portal/documents/([\w-]+)", path)
    if portal_document:
        return _portal_document_upload(method, portal_document[1], payload, user)
    # Published GDT due dates are public, so the client portal calendar shows them too.
    if method == "GET" and path == "/api/calendar/tax-deadlines":
        if access.allows(role, "clientsView") or access.allows(role, "portalAccess"):
            return response(200, tax_calendar.list_deadlines())
        return response(403, {"error": "Your role does not have access to this area."})
    portal_files = re.fullmatch(r"/api/portal/files(?:/(document|message)/([\w-]+)(/delete)?)?", path)
    if portal_files:
        if not access.allows(role, "portalAccess"):
            return response(403, {"error": "Your role does not have access to this area."})
        client_id = db.customer_client_id(user["id"])
        if method != ("POST" if portal_files[3] else "GET") or not client_id:
            return response(404, {"error": "Record or page not found."})
        if portal_files[3]:
            kind, file_id = portal_files[1], portal_files[2]
            done = (deletion.delete_customer_upload(user, client_id, file_id) if kind == "document"
                    else chat.delete_customer_message(client_id, file_id, user))
            if not done:
                return response(404, {"error": "File not found."})
        if not portal_files[1] or portal_files[3]:
            return response(200, {"files": db.list_customer_files(client_id, user["id"])})
        return _file(db.get_customer_file(client_id, portal_files[1], portal_files[2]), "File not found.")
    photo = re.fullmatch(r"/api/photos/(users|clients)/([\w-]+)", path)
    if photo:
        return _photo(method, photo[1], photo[2], user)
    drive_sent = re.fullmatch(r"/api/drive/sent/([\w-]+)/(document|message)/([\w-]+)", path)
    if drive_sent:
        return _drive_sent(method, drive_sent[1], drive_sent[2], drive_sent[3], user)
    drive_billing = re.fullmatch(r"/api/drive/billing/([\w-]+)/(download|delete)", path)
    if drive_billing:
        return _drive_billing(method, drive_billing[1], drive_billing[2], user)
    drive_route = re.fullmatch(r"/api/drive(?:/(items|folders|files|share-targets)(?:/([\w-]+)(?:/(download|delete|shares|link(?:/stop)?))?)?)?", path)
    if drive_route:
        return _drive(method, drive_route[1], drive_route[2], drive_route[3], query, payload, user)
    primary = re.fullmatch(r"/api/(?:clients/([\w-]+)|portal/company)/primary-contact", path)
    if primary:
        portal = primary[1] is None
        if not access.allows(role, "portalAccess" if portal else "clientsEdit"):
            return response(403, {"error": "Your role does not allow that change."})
        if portal:
            client_id = db.customer_client_id(user["id"])
            if client_id and not db.is_company_admin(client_id, user["id"]):
                return response(403, {"error": ONLY_COMPANY_ADMIN})
        else:
            visible = {c["id"] for c in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
            client_id = primary[1] if primary[1] in visible else None
        if client_id:
            if method == "GET":
                people = primary_contacts.choices(client_id, portal, user)
                if people is not None:
                    return response(200, people)
            if method == "POST" and primary_contacts.switch(client_id, payload, user, portal):
                return response(200, _access_snapshot(user))
        return response(404, {"error": "Record not found."})
    settings = re.fullmatch(r"/api/settings/receipt-links(?:/([\w-]+)/(stop|preview))?", path)
    if settings:
        billing = access.allows(role, "billingManage")
        if not billing and not access.allows(role, "portalAccess"):
            return response(403, {"error": "Your role does not have access to this area."})
        staff_clients = [c["id"] for c in _visible_clients(user, db.list_clients())] if billing else []
        if billing and "clientId" in query:
            staff_clients = [cid for cid in staff_clients if cid == query["clientId"][0]]
        if settings[2] == "preview":
            if method != "GET":
                return response(404, {"error": "Record or page not found."})
            link = receipt_links.management(staff_clients, user, settings[1])
            record = link and client_delivery.billing_record(link["client_id"], link["invoice_id"], link["payment_id"])
            if not record:
                return response(404, {"error": "Record not found."})
            return response(200, receipt_links.public_view(*record, link, billing_files.signature(record)))
        if settings[1]:
            if method != "POST" or not receipt_links.stop_by_id(settings[1], staff_clients, user):
                return response(404, {"error": "Record not found."})
        elif method == "PUT":
            if not billing:
                return response(403, {"error": "Your role does not allow that change."})
            receipt_links.save_policy(payload)
        elif method != "GET":
            return response(404, {"error": "Record or page not found."})
        return response(200, receipt_links.management(staff_clients, user))
    portal_company = re.fullmatch(r"/api/portal/company(?:/(cancel-request|logo))?", path)
    if portal_company:
        return _portal_company(method, portal_company[1], payload, user)
    colleagues = re.fullmatch(r"/api/portal/colleagues(?:/([\w-]+)(?:/(invitation))?)?", path)
    if colleagues:
        return _portal_colleagues(method, colleagues[1], colleagues[2], payload, user)
    portal_request = re.fullmatch(r"/api/portal/service-requests(?:/([\w-]+)/(cancel|delete))?", path)
    if portal_request:
        return _portal_service_request(method, portal_request[1], portal_request[2], payload, user)
    if not access.allows(role, "clientsView"):
        return response(403, {"error": "Your role does not have access to this area."})
    import_route = re.fullmatch(r"/api/imports/(clients|contacts|engagements|tasks)", path)
    if import_route:
        # Spreadsheet import: check the rows, or with `commit` add the ready ones in one transaction.
        if method != "POST":
            return response(404, {"error": "Record or page not found."})
        if not access.allows(role, imports.PERMISSIONS[import_route[1]]):
            return response(403, {"error": "Your role does not allow that change."})
        visible = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
        return response(200, imports.run(import_route[1], payload, user["name"], visible))
    if path == "/api/exports/pdf":
        # The rows and columns chosen in the export window, printed as a PDF table.
        if method != "POST":
            return response(404, {"error": "Record or page not found."})
        if not access.allows(role, "reportsExport"):
            return response(403, {"error": "Your role does not have access to this area."})
        try:
            return _file(export_documents.export_pdf(payload, user), "Record not found.")
        except export_documents.ExportError as error:
            return response(400, {"error": str(error)})
    if path == "/api/invoices/documents/pdf":
        if method != "POST":
            return response(404, {"error": "Record or page not found."})
        if not access.allows(role, "billingManage"):
            return response(403, {"error": "Your role does not have access to this area."})
        return _billing_documents(payload, user)
    staff_billing = re.fullmatch(r"/api/invoices/([\w-]+)" + BILLING_DOCUMENT, path)
    if staff_billing:
        if not access.allows(role, "billingManage"):
            return response(403, {"error": "Your role does not have access to this area."})
        client_id = client_delivery.invoice_client(staff_billing[1])
        visible = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
        if client_id not in visible:
            return response(404, {"error": "Record not found."})
        return _billing_document(method, client_id, staff_billing[1], *staff_billing.groups()[1:], user)
    client_payment = re.fullmatch(r"/api/clients/([\w-]+)/payments", path)
    if client_payment:
        # One payment across a company's open invoices (Billing → combined invoice).
        if method != "POST":
            return response(404, {"error": "Record or page not found."})
        if not access.allows(role, "billingManage"):
            return response(403, {"error": "Your role does not allow that change."})
        client_id = client_payment.group(1)
        visible = _access_snapshot(user)
        if client_id not in {item["id"] for item in visible["clients"]}:
            return response(404, {"error": "Client not found."})
        if db.record_client_payment(client_id, payload) is None:
            return response(404, {"error": "Record not found."})
        return response(200, _access_snapshot(user))
    client_logo = re.fullmatch(r"/api/clients/([\w-]+)/logo", path)
    if client_logo:
        if method != "POST":
            return response(404, {"error": "Record or page not found."})
        if not access.allows(role, "clientsEdit"):
            return response(403, {"error": "Your role does not allow that change."})
        visible = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
        if client_logo[1] not in visible or not db.update_client_logo(client_logo[1], _logo_payload(payload), user["name"]):
            return response(404, {"error": "Client not found."})
        return response(200, _access_snapshot(user))
    two_step_reset = re.fullmatch(r"/api/users/([\w-]+)/two-step/reset", path)
    if two_step_reset and method == "POST":
        if not access.allows(role, "userAdmin"):
            return response(403, {"error": "Your role does not allow that change."})
        if two_step_reset[1] == user["id"]:
            raise ValueError("Change your own two-step sign-in in Settings.")
        if not two_step.reset(two_step_reset[1], user["name"]):
            return response(404, {"error": "Record not found."})
        return response(200, _access_snapshot(user))
    profile_request = re.fullmatch(r"/api/profile-requests/([\w-]+)/(approve|decline)", path)
    if profile_request:
        return _staff_profile_request(method, profile_request[1], profile_request[2], payload, user)
    staff_request = re.fullmatch(r"/api/service-requests/([\w-]+)/decline", path)
    if staff_request:
        return _staff_service_request(method, staff_request[1], payload, user)
    if path == "/api/services":
        if method == "GET":
            if access.allows(role, "servicesManage"):
                return response(200, {"services": db.list_services()})
            return response(403, {"error": "Your role does not have access to this area."})
        if method == "POST":
            if not access.allows(role, "contractsManage"):
                return response(403, {"error": "Your role does not allow that change."})
            db.save_service_type(payload)
            return response(201, _access_snapshot(user))
    service_type = re.fullmatch(r"/api/services/([\w-]+)", path)
    if method == "PATCH" and service_type:
        if not access.allows(role, "contractsManage"):
            return response(403, {"error": "Your role does not allow that change."})
        if not db.save_service_type(payload, service_type[1]):
            return response(404, {"error": "Record not found."})
        return response(200, _access_snapshot(user))
    if path == "/api/history" or path == "/api/reservations" or path.startswith("/api/reservations/"):
        permission = "historyView" if path == "/api/history" else "reservationsManage"
        if not access.allows(role, permission):
            return response(403, {"error": "Your role does not have access to this area."})
        if method == "GET" and path == "/api/history":
            return response(200, db.list_activity_history(include_billing=access.allows(role, "billingManage"), before=_before_cursor(query)))
        if method == "GET" and path == "/api/reservations":
            return response(200, {"reservations": db.list_reservations()})
        reservation = re.fullmatch(r"/api/reservations/([\w-]+)", path)
        if method == "PATCH" and reservation:
            return _resource_or_missing(db.update_reservation(reservation[1], payload), "reservation")
        # Updates for the person who booked: channels and sent history, send, and a send's result.
        booking_update = re.fullmatch(r"/api/reservations/([\w-]+)/messages(?:/([A-Za-z0-9_-]{16,80}))?", path)
        if booking_update:
            reservation_id, request_id = booking_update.groups()
            if method == "GET":
                result = (consultation_messages.status(reservation_id, request_id, user) if request_id
                          else consultation_messages.options(reservation_id))
                return _resource_or_missing(result, "message" if request_id else "options")
            if method == "POST" and not request_id:
                return _resource_or_missing(consultation_messages.send(reservation_id, payload, user), "message")
            return response(404, {"error": "Record or page not found."})
        invite = re.fullmatch(r"/api/reservations/([\w-]+)/telegram-link", path)
        if method == "POST" and invite:
            clients = _visible_clients(user, db.list_clients(), _agent_assignment_name(user))
            return _resource_or_missing(consultation_messages.invite_link(invite[1], clients), "invite")
    if re.match(r"/api/telegram(?:/|$)", path):
        return response(*campaign_routes.telegram_route(
            method, path, payload,
            lambda: _visible_clients(user, db.list_clients(), _agent_assignment_name(user)),
            access.allows(role, "campaignsManage") or access.allows(role, "contactsManage"),
        ))

    removed = re.fullmatch(r"/api/(contacts|campaigns)/([\w-]+)/delete", path)
    if removed:
        permission = "contactsManage" if removed[1] == "contacts" else "campaignsManage"
        if method != "POST":
            return response(404, {"error": "Record or page not found."})
        if not access.allows(role, permission) or not access.allows(role, "recordsDelete"):
            return response(403, {"error": "Your role does not allow that change."})
        if removed[1] == "contacts":
            visible_ids = {client["id"] for client in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))}
            done = deletion.delete_contact(removed[2], visible_ids, user["name"])
        else:
            done = deletion.delete_campaign(removed[2], user["name"])
        return response(200, {"deleted": True}) if done else response(404, {"error": "Record not found."})

    bot_chat = re.fullmatch(r"/api/telegram-chat(?:/([0-9]+))?", path)
    if bot_chat:
        if not access.allows(role, "communicationsManage"):
            return response(403, {"error": "Your role does not have access to this area."})
        clients = None
        if not access.allows(role, "clientsAll"):
            clients = [c["id"] for c in _visible_clients(user, db.list_clients(), _agent_assignment_name(user))]
        if method == "GET":
            result = telegram_chat.inbox(clients, bot_chat[1], user_id=user["id"], bills=access.allows(role, "billingManage"),
                                         before=query.get("before", [""])[0] if bot_chat[1] else "",
                                         reading=query.get("reading", [""])[0] == "1")
            if result is not None:
                return response(200, result)
        if method == "POST" and bot_chat[1]:
            return _resource_or_missing(telegram_chat.send(clients, bot_chat[1], user, payload), "message")
        return response(404, {"error": "Record not found."})
    contact_message = re.fullmatch(r"/api/contacts/([\w-]+)/messages(?:/([A-Za-z0-9_-]{16,80}))?", path)
    if contact_message:
        if not (access.allows(role, "communicationsManage") or access.allows(role, "billingManage")):
            return response(403, {"error": "Your role does not allow that change."})
        clients = _visible_clients(user, db.list_clients(), _agent_assignment_name(user))
        contact_id, request_id = contact_message.groups()
        if method == "GET":
            result = contact_messages.status(contact_id, request_id, user, clients) if request_id else contact_messages.options(contact_id, clients)
            return _resource_or_missing(result, "message" if request_id else "options")
        if method == "POST" and not request_id:
            return _resource_or_missing(contact_messages.send(contact_id, payload, user, clients), "message")
        return response(404, {"error": "Record or page not found."})

    if re.match(r"/api/(?:contacts|campaigns)(?:/|$)", path):
        permission = "contactsManage" if path.startswith("/api/contacts") else "campaignsManage"
        return response(*campaign_routes.route(
            method, path, payload, user["name"],
            lambda: _visible_clients(user, db.list_clients(), _agent_assignment_name(user)),
            access.allows(role, permission),
        ))

    match = re.fullmatch(r"/api/([a-z]+)(?:/([\w-]+)(?:/([a-z]+))?)?", path)
    if not match or match[1] not in MODULES:
        return response(404, {"error": "Record or page not found."})
    module, record_id, action = match.groups()
    if not access.allows(role, MODULES[module]):
        return response(403, {"error": "Your role does not have access to this area."})

    visible = _access_snapshot(user)
    record = next((item for item in visible[module] if item["id"] == record_id), None)
    if record_id and not record:
        return response(404, {"error": "Record not found."})
    if method == "GET" and not action:
        if module == "users" and record_id:
            record = {**record, "details": db.account_details(record_id, record["name"])}
        return response(200, {module: visible[module]} if not record_id else {module.rstrip("s"): record})
    if method == "POST" and record_id and action == "delete":
        if module == "users":
            if not access.allows(role, "userAdmin"):
                return response(403, {"error": "Your role does not allow that change."})
            if record_id == user["id"]:
                raise ValueError("You cannot delete your own account.")
            done = deletion.delete_user(record_id, user["name"])
        elif module in deletion.STAFF_RECORDS:
            if not access.allows(role, "recordsDelete"):
                return response(403, {"error": "Your role does not allow that change."})
            done = deletion.delete_record(module, record_id, user["name"])
        elif module == "invoices":
            if not access.allows(role, "billingManage"):
                return response(403, {"error": "Your role does not allow that change."})
            if record and record["status"] != "Draft":
                raise ValueError("Invoices are financial records and cannot be deleted.")
            done = deletion.discard_draft_invoice(record_id, user["name"])
        else:
            raise ValueError("Invoices are financial records and cannot be deleted.")
        return response(200, _access_snapshot(user)) if done else response(404, {"error": "Record not found."})
    if method == "GET" and module == "documents" and action == "attachment":
        return _file(db.get_attachment(record_id), "This record has no stored attachment.")
    if method == "PATCH" and module == "engagements" and record_id and action == "progress":
        if db.update_engagement_progress(record_id, payload):
            return response(200, _access_snapshot(user))
        return response(404, {"error": "Record not found."})

    if module == "communications" and not access.allows(role, "clientsAll"):
        payload["employee"] = user["name"]
    if "clientId" in payload and payload["clientId"] and payload["clientId"] not in {item["id"] for item in visible["clients"]}:
        return response(404, {"error": "Client not found."})
    own_task_update = method in {"PATCH", "PUT"} and module == "tasks" and record and not action
    limited_task_editor = own_task_update and not access.allows(role, "tasksAssign")
    if method in {"POST", "PATCH", "PUT"} and not access.allows(role, WRITE_MODULES[module]):
        if not limited_task_editor or payload.keys() - {"actor", "uploaderId", "status", "notes"}:
            return response(403, {"error": "Your role does not allow that change."})

    choices = {
        "clients": {"Active", "Pending", "Inactive"},
        "engagements": {"Active", "Pending", "Completed"},
        "documents": {"Received", "Pending", "Missing"},
        "tasks": {"Not Started", "In Progress", "Review", "Completed"},
        "users": {"Active", "Invited", "Inactive"},
    }
    if module in choices:
        _require_choice(payload, "status", choices[module])
    if module == "users" and "role" in payload:
        payload["role"] = access.normalize_role(payload["role"])
        _require_choice(payload, "role", set(access.ROLE_PERMISSIONS))
    _require_choice(payload, "statusType", {"completed", "awaiting", "followup"})

    if method == "POST":
        if not record_id:
            if module == "users":
                return response(201, db.create_invitation(payload))
            create = {
                "clients": db.create_client,
                "engagements": db.create_engagement,
                "documents": db.create_document,
                "tasks": db.create_task,
                "communications": db.create_communication,
                "invoices": db.create_invoice,
            }[module]
            if module == "clients":
                for key in ("companyName", "registrationNumber", "contactPerson", "phone", "email"):
                    if not isinstance(payload.get(key), str) or not payload[key].strip():
                        raise ValueError("Enter the company name, registration number, contact person, phone and contact email.")
            create(payload)
            return response(201, _access_snapshot(user))
        if module == "invoices" and action == "payments":
            if db.record_payment(record_id, payload) is None:
                return response(404, {"error": "Record not found."})
            return response(200, _access_snapshot(user))
        if module == "invoices" and action == "issue":
            if db.issue_invoice(record_id, payload) is None:
                return response(404, {"error": "Record not found."})
            return response(200, _access_snapshot(user))
        if module == "tasks" and action == "remind":
            if record["status"] == "Completed":
                raise ValueError("This task is already complete.")
            db.update_task(record_id, {"reminderSentAt": db.full_date()})
            return response(200, _access_snapshot(user))
        if module == "users" and action == "invitation":
            return response(200, {"token": db.renew_invitation(record_id)})
    if method in ("PATCH", "PUT") and record_id and not action and module != "invoices":
        if module == "users":
            if record_id == user["id"] and (
                payload.get("role", access.ADMIN) != access.ADMIN or payload.get("status", "Active") != "Active"
            ):
                raise ValueError("Your own administrator access must remain active.")
            if record["status"] == "Invited" and payload.get("status") == "Active":
                raise ValueError("Their account becomes active when they accept the invitation.")
        update = {
            "clients": db.update_client,
            "engagements": db.update_engagement,
            "documents": db.update_document,
            "tasks": db.update_task,
            "communications": db.update_communication,
            "users": db.update_user,
        }[module]
        if limited_task_editor:
            if db.update_task(record_id, payload, expected_assignee=user["name"]) is None:
                return response(404, {"error": "Record not found."})
        elif module == "users" and record_id == user["id"]:
            db.update_user(record_id, payload, own_session=token)
            user = db.session_user(token)  # Their own name or email may have just changed.
        else:
            update(record_id, payload)
        return response(200, _access_snapshot(user))
    return response(404, {"error": "Record or page not found."})


def _booking_telegram_link(reservation):
    """The "Get updates on Telegram" link for someone who just booked, or ''.

    The booking is already saved, so a Telegram problem never fails it.
    """
    if not reservation.get("clientId"):
        return ""
    try:
        return telegram_bot.booking_link(f"primary-{reservation['clientId']}")
    except Exception:
        LOGGER.warning("Could not prepare the Telegram link for a consultation booking.")
        return ""


def dispatch(method: str, path: str, content_type: str, raw: bytes, cookie: str, secure: bool) -> tuple:
    try:
        if method not in ("GET", "HEAD") and content_type.split(";", 1)[0] != "application/json":
            return response(415, {"error": "Send an application/json request."})
        payload = json.loads(raw) if raw else {}
        if not isinstance(payload, dict):
            return response(400, {"error": "The request must contain a JSON object."})
        url = urlsplit(path)
        return _route(method, url.path, parse_qs(url.query, max_num_fields=20), payload, _session_token(cookie), secure)
    except receipt_links.SharingDisabled as exc:
        return response(403, {"error": str(exc)})
    except two_step.SignInAgain as exc:
        return response(401, {"error": str(exc)})
    except two_step.TooManyCodes as exc:
        return response(429, {"error": str(exc), "minutes": exc.minutes})
    except (ValueError, TypeError, AttributeError) as exc:
        message = str(exc) if isinstance(exc, ValueError) else "Invalid request fields."
        return response(400, {"error": message})
    except VALUE_ERRORS:
        return response(400, {"error": "Invalid request fields."})
    except INTEGRITY_ERRORS:
        return response(409, {"error": "This conflicts with an existing record. Refresh and try again."})
    except Exception:
        LOGGER.exception("CRM request failed")
        return response(500, {"error": "The workspace could not process the request."})
