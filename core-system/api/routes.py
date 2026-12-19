"""CRM routes, authentication, and role-scoped responses."""

from __future__ import annotations

import json
import logging
import os
import re
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlsplit

from crm import access, cache, chat, database
from crm import repository as db
from crm.config import DATABASE
from crm.database import INTEGRITY_ERRORS

from . import campaign_routes

LOGGER = logging.getLogger(__name__)
COOKIE_NAME = "shalom_session"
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


def _cookie(token: str, age: int, secure: bool) -> str:
    value = f"{COOKIE_NAME}={token}; Max-Age={age}; Path=/; HttpOnly; SameSite=Lax"
    return f"{value}; Secure" if secure or os.getenv("SHALOM_SECURE_COOKIE") == "1" else value


def _session_token(raw_cookie: str) -> str:
    cookies = SimpleCookie()
    cookies.load(raw_cookie)
    return cookies[COOKIE_NAME].value if COOKIE_NAME in cookies else ""


def _agent_assignment_name(user: dict) -> str | None:
    if user["role"] == access.AGENT and db.has_unique_staff_name(user["name"]):
        return user["name"]
    return None


def _visible_clients(user: dict, clients: list[dict], agent_name: str | None = None) -> list[dict]:
    if access.allows(user["role"], "clientsAll"):
        return clients
    assigned = {value.strip().casefold() for value in user["assignedClients"].split(",") if value.strip()}
    return [
        client for client in clients
        if {client["id"].casefold(), client["code"].casefold(), client["companyName"].casefold()} & assigned
        or (agent_name is not None and client["assignedManager"] == agent_name)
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
            {key: member[key] for key in ("id", "name", "status", "department")}
            for member in snapshot["users"] if member["role"] != access.USER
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
            return response(200, {"threads": chat.list_threads(client_ids)})
        if method == "POST":
            return _resource_or_missing(chat.open_thread(payload.get("clientId"), client_ids), "thread")
    match = re.fullmatch(r"/api/chat/([\w-]+)(?:/(messages)(?:/([\w-]+)/attachment)?)?", path)
    if match:
        thread_id, messages, message_id = match.groups()
        if method == "GET" and message_id:
            file = chat.get_attachment(thread_id, message_id, client_ids)
            return response(200, file) if file else response(404, {"error": "Attachment not found."})
        if method == "POST" and messages and not message_id:
            return _resource_or_missing(chat.send_message(thread_id, client_ids, payload, user), "message")
        if method == "GET" and not messages:
            detail = chat.read_thread(thread_id, client_ids, _before_cursor(query))
            return response(200, detail) if detail else response(404, {"error": "Conversation not found."})
        if method == "PATCH" and not messages and access.allows(role, "communicationsManage"):
            return _resource_or_missing(chat.update_archive(thread_id, client_ids, payload.get("archived"), user), "thread")
    return response(404, {"error": "Conversation or page not found."})


def _staff_chat_route(method, path, query, payload, user):
    if not access.allows(user["role"], "internalChat"):
        return response(403, {"error": "Your role does not have access to this area."})
    user_id = user["id"]
    if path == "/api/internal-chat":
        if method == "GET":
            return response(200, chat.staff_inbox(user_id))
        if method == "POST":
            return _resource_or_missing(chat.open_staff_thread(user_id, payload.get("recipientId")), "thread")
    match = re.fullmatch(r"/api/internal-chat/([\w-]+)(?:/(messages)(?:/([\w-]+)/attachment)?)?", path)
    if match:
        thread_id, messages, message_id = match.groups()
        if method == "GET" and message_id:
            file = chat.get_staff_attachment(thread_id, message_id, user_id)
            return response(200, file) if file else response(404, {"error": "Attachment not found."})
        if method == "POST" and messages and not message_id:
            return _resource_or_missing(chat.send_staff_message(thread_id, payload, user), "message")
        if method == "GET" and not messages:
            detail = chat.read_staff_thread(thread_id, user_id, _before_cursor(query))
            return response(200, detail) if detail else response(404, {"error": "Conversation not found."})
    return response(404, {"error": "Conversation or page not found."})


def _route(method: str, path: str, query: dict, payload: dict, token: str, secure: bool) -> tuple:
    if method == "GET" and path in ("/", "/api/health"):
        database_ready = database.healthy()
        return response(200 if database_ready else 503, {
            "status": "ok" if database_ready else "unavailable",
            "service": "shalom-crm",
            "databaseMode": DATABASE.mode,
            "cacheStatus": cache.status(),
        })

    if method == "POST" and path in ("/api/auth/login", "/api/auth/accept"):
        if path.endswith("/login"):
            login = db.authenticate_user(payload.get("email", ""), payload.get("password", ""), token)
            if not login:
                return response(401, {"error": "Invalid email or password."})
        else:
            login = db.accept_invitation(payload.get("token", ""), payload.get("password", ""), token)
        user, new_token = login
        return response(200, _access_snapshot(user), {
            "Set-Cookie": _cookie(new_token, db.SESSION_AGE, secure),
        })

    if method == "POST" and path == "/api/auth/logout":
        db.delete_session(token)
        return response(200, {}, {"Set-Cookie": _cookie("", 0, secure)})

    if method == "POST" and path == "/api/reservations":
        return response(201, {"reservation": db.create_reservation(payload)})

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

    if method == "GET" and path == "/api/bootstrap":
        return response(200, _access_snapshot(user))
    if path == "/api/chat" or path.startswith("/api/chat/"):
        return _chat_route(method, path, query, payload, user)
    if path == "/api/internal-chat" or path.startswith("/api/internal-chat/"):
        return _staff_chat_route(method, path, query, payload, user)
    if not access.allows(role, "clientsView"):
        return response(403, {"error": "Your role does not have access to this area."})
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
        return response(200, {module: visible[module]} if not record_id else {module.rstrip("s"): record})
    if method == "GET" and module == "documents" and action == "attachment":
        file = db.get_attachment(record_id)
        return response(200, file) if file else response(404, {"error": "This record has no stored attachment."})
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
        if not limited_task_editor or payload.keys() - {"actor", "status", "notes"}:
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
                        raise ValueError("Complete the company registration and contact fields.")
            create(payload)
            return response(201, _access_snapshot(user))
        if module == "invoices" and action == "payments":
            db.record_payment(record_id, payload)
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
                raise ValueError("The member must accept their invitation to activate their account.")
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
        else:
            update(record_id, payload)
        return response(200, _access_snapshot(user))
    return response(404, {"error": "Record or page not found."})


def dispatch(method: str, path: str, content_type: str, raw: bytes, cookie: str, secure: bool) -> tuple:
    try:
        if method not in ("GET", "HEAD") and content_type.split(";", 1)[0] != "application/json":
            return response(415, {"error": "Send an application/json request."})
        payload = json.loads(raw) if raw else {}
        if not isinstance(payload, dict):
            return response(400, {"error": "The request must contain a JSON object."})
        url = urlsplit(path)
        return _route(method, url.path, parse_qs(url.query, max_num_fields=20), payload, _session_token(cookie), secure)
    except (ValueError, TypeError, AttributeError) as exc:
        message = str(exc) if isinstance(exc, ValueError) else "Invalid request fields."
        return response(400, {"error": message})
    except INTEGRITY_ERRORS:
        return response(409, {"error": "The change conflicts with an existing record."})
    except Exception:
        LOGGER.exception("CRM request failed")
        return response(500, {"error": "The workspace could not process the request."})
