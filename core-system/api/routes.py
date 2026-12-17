"""CRM routes, authentication, and role-scoped responses."""

from __future__ import annotations

import json
import logging
import os
import re
from http.cookies import SimpleCookie

from crm import repository as db
from crm.config import DATABASE
from crm.database import INTEGRITY_ERRORS

LOGGER = logging.getLogger(__name__)
COOKIE_NAME = "shalom_session"
ADMIN = "Administrator"
MANAGER = "Manager"
SERVICE = "Service Employee"
FINANCE = "Finance Employee"
MANAGEMENT = {ADMIN, MANAGER}
MODULES = {
    "clients": db.ROLES,
    "engagements": MANAGEMENT | {SERVICE},
    "documents": MANAGEMENT,
    "tasks": MANAGEMENT | {SERVICE},
    "communications": MANAGEMENT | {SERVICE},
    "invoices": {ADMIN, FINANCE},
    "users": {ADMIN},
}

def _cookie(token: str, age: int, secure: bool) -> str:
    value = f"{COOKIE_NAME}={token}; Max-Age={age}; Path=/; HttpOnly; SameSite=Lax"
    return f"{value}; Secure" if secure or os.getenv("SHALOM_SECURE_COOKIE") == "1" else value


def _session_token(raw_cookie: str) -> str:
    cookies = SimpleCookie()
    cookies.load(raw_cookie)
    return cookies[COOKIE_NAME].value if COOKIE_NAME in cookies else ""


def _access_snapshot(user: dict) -> dict:
    snapshot = db.get_bootstrap()
    role = user["role"]
    full_access = role in MANAGEMENT
    assigned = {value.strip().casefold() for value in user["assignedClients"].split(",") if value.strip()}
    clients = [
        client for client in snapshot["clients"]
        if full_access
        or {client["id"].casefold(), client["code"].casefold(), client["companyName"].casefold()} & assigned
        or (role == SERVICE and client["assignedManager"] == user["name"])
    ]
    client_ids = {client["id"] for client in clients}
    if not full_access:
        for client in clients:
            for field in ("registrationNumber", "taxVatTin", "notes"):
                client[field] = ""

    result = {
        "user": user,
        "clients": clients,
        "services": snapshot["services"],
        "activities": snapshot["activities"] if full_access else [],
        "users": snapshot["users"] if role == ADMIN else [],
    }
    if role == MANAGER:
        result["users"] = [
            {key: member[key] for key in ("id", "name", "status", "department")}
            for member in snapshot["users"]
        ]
    for module in ("engagements", "documents", "tasks", "communications", "invoices"):
        records = snapshot[module] if role in MODULES[module] else []
        if not full_access:
            records = [
                record for record in records
                if (record["clientId"] in client_ids or (module == "tasks" and not record["clientId"]))
                and (module != "tasks" or record["assignee"] == user["name"])
            ]
        result[module] = records
    if role == MANAGER:
        # Managers can see task ownership and workload without financial activity.
        result["activities"] = [item for item in result["activities"] if "payment" not in item["text"] and "invoice" not in item["text"]]
    return result


def response(status: int, data: dict, headers: dict | None = None) -> tuple:
    return status, data, {"Cache-Control": "no-store", **(headers or {})}


def _require_choice(payload: dict, key: str, values: set) -> None:
    if key in payload and payload[key] not in values:
        raise ValueError(f"Select a valid {key}.")


def _route(method: str, path: str, payload: dict, token: str, secure: bool) -> tuple:
    if method == "GET" and path in ("/", "/api/health"):
        return response(200, {"status": "ok", "service": "shalom-crm", "databaseMode": DATABASE.mode})

    if method == "POST" and path in ("/api/auth/login", "/api/auth/accept"):
        if path.endswith("/login"):
            user = db.authenticate_user(payload.get("email", ""), payload.get("password", ""))
            if not user:
                return response(401, {"error": "Invalid email or password."})
        else:
            user = db.accept_invitation(payload.get("token", ""), payload.get("password", ""))
        if token:
            db.delete_session(token)
        return response(200, _access_snapshot(user), {
            "Set-Cookie": _cookie(db.create_session(user["id"]), db.SESSION_AGE, secure),
        })

    if method == "POST" and path == "/api/auth/logout":
        db.delete_session(token)
        return response(200, {}, {"Set-Cookie": _cookie("", 0, secure)})

    if method == "POST" and path == "/api/reservations":
        return response(201, {"reservation": db.create_reservation(payload)})

    user = db.session_user(token)
    if not user:
        return response(401, {"error": "Sign in to access the workspace."})
    role = user["role"]
    payload["actor"] = user["name"]

    if method == "GET" and path == "/api/bootstrap":
        return response(200, _access_snapshot(user))
    if method == "GET" and path == "/api/services":
        return response(200, {"services": db.SERVICE_CATALOG})
    if method == "GET" and path == "/api/reservations" and role in MANAGEMENT:
        return response(200, {"reservations": db.list_reservations()})

    match = re.fullmatch(r"/api/([a-z]+)(?:/([\w-]+)(?:/([a-z]+))?)?", path)
    if not match or match[1] not in MODULES:
        return response(404, {"error": "Record or page not found."})
    module, record_id, action = match.groups()
    if role not in MODULES[module]:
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

    if module == "communications" and role == SERVICE:
        payload["employee"] = user["name"]
    if "clientId" in payload and payload["clientId"] and payload["clientId"] not in {item["id"] for item in visible["clients"]}:
        return response(404, {"error": "Client not found."})
    if role not in MANAGEMENT and (module == "clients" or (module == "tasks" and (
        not record or any(key in payload for key in ("assignee", "priority", "reminderSentAt", "dueDate", "title", "serviceName"))
    ))):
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
    _require_choice(payload, "role", db.ROLES)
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
        if module == "tasks" and action == "remind" and role in MANAGEMENT:
            if record["status"] == "Completed":
                raise ValueError("This task is already complete.")
            db.update_task(record_id, {"reminderSentAt": db.full_date()})
            return response(200, _access_snapshot(user))
        if module == "users" and action == "invitation":
            return response(200, {"token": db.renew_invitation(record_id)})
    if method in ("PATCH", "PUT") and record_id and not action and module != "invoices":
        if module == "users":
            if record_id == user["id"] and (
                payload.get("role", ADMIN) != ADMIN or payload.get("status", "Active") != "Active"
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
        return _route(method, path, payload, _session_token(cookie), secure)
    except (ValueError, TypeError, AttributeError) as exc:
        message = str(exc) if isinstance(exc, ValueError) else "Invalid request fields."
        return response(400, {"error": message})
    except INTEGRITY_ERRORS:
        return response(409, {"error": "The change conflicts with an existing record."})
    except Exception:
        LOGGER.exception("CRM request failed")
        return response(500, {"error": "The workspace could not process the request."})
