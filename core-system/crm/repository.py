"""Persistence operations for the CRM workspace."""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import re
import secrets
import time
from contextlib import nullcontext
from datetime import date, datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from uuid import uuid4
from zoneinfo import ZoneInfo
from typing import Any, Mapping

from . import access, cache, files, photos, profile_requests, service_requests, telegram_alerts, two_step
from .database import get_connection, lock_writes
from .billing_allocations import decorate_invoice
from .telegram import USERNAME_PATTERN

# Avatar and badge colours, sent to the UI as class names. They are palette tokens from
# ui/src/index.css, which keeps them generated with @source inline: plum by default, teal as the
# alternate. Older versions stored hex classes instead; see use_palette_tokens.
PLUM_BG, PLUM_TEXT = "bg-brand-soft", "text-brand-text"
TEAL_BG, TEAL_TEXT = "bg-teal-soft", "text-teal"

SERVICE_CATALOG = [
    {
        "id": "srv-mt",
        "code": "MT",
        "name": "Monthly Tax Compliance",
        "shortName": "Tax Compliance",
        "cycle": "Recurring",
        "frequencyLabel": "Recurring • Monthly",
        "category": "Tax compliance",
        "badgeBg": PLUM_BG,
        "badgeText": PLUM_TEXT,
        "defaultFee": 450,
        "requiredDocs": [
            "Monthly sales records",
            "Expense documents",
            "Purchase records",
            "Withholding tax summary",
        ],
    },
    {
        "id": "srv-ai",
        "code": "AI",
        "name": "Annual Tax on Income Declaration",
        "shortName": "Annual Tax on Income",
        "cycle": "Annual",
        "frequencyLabel": "Annual filing",
        "category": "Tax compliance",
        "badgeBg": TEAL_BG,
        "badgeText": TEAL_TEXT,
        "defaultFee": 1200,
        "requiredDocs": [
            "Audited financial statements",
            "Fixed asset register",
            "Annual payroll summary",
        ],
    },
    {
        "id": "srv-bk",
        "code": "BK",
        "name": "Bookkeeping",
        "shortName": "Bookkeeping",
        "cycle": "Ongoing",
        "frequencyLabel": "Ongoing engagement",
        "category": "Bookkeeping",
        "badgeBg": PLUM_BG,
        "badgeText": PLUM_TEXT,
        "defaultFee": 600,
        "requiredDocs": ["Bank statement", "Cash receipts", "Vendor invoices"],
    },
    {
        "id": "srv-ta",
        "code": "TA",
        "name": "Tax Audit & Assessment",
        "shortName": "Tax Audit & Assessment",
        "cycle": "As required",
        "frequencyLabel": "As required",
        "category": "Tax advisory",
        "badgeBg": TEAL_BG,
        "badgeText": TEAL_TEXT,
        "defaultFee": 2500,
        "requiredDocs": [
            "Previous tax assessment",
            "General ledger export",
            "Tax audit notice letter",
        ],
    },
    {
        "id": "srv-tr",
        "code": "TR",
        "name": "Tax Review & Advisory",
        "shortName": "Tax Advisory",
        "cycle": "As required",
        "frequencyLabel": "As required",
        "category": "Tax advisory",
        "badgeBg": PLUM_BG,
        "badgeText": PLUM_TEXT,
        "defaultFee": 950,
        "requiredDocs": [
            "Previous tax assessment",
            "Commercial contracts",
            "Cross-border payment summary",
        ],
    },
    {
        "id": "srv-cr",
        "code": "CR",
        "name": "Company Registration",
        "shortName": "Company Reg.",
        "cycle": "One-time",
        "frequencyLabel": "One-time registration",
        "category": "Company registration",
        "badgeBg": TEAL_BG,
        "badgeText": TEAL_TEXT,
        "defaultFee": 1100,
        "requiredDocs": [
            "Director identity document",
            "Shareholder resolution",
            "Registered office lease agreement",
        ],
    },
    {
        "id": "srv-mf",
        "code": "MF",
        "name": "Annual MOC Filing",
        "shortName": "MOC Filing",
        "cycle": "Annual",
        "frequencyLabel": "Annual filing",
        "category": "MOC & licenses",
        "badgeBg": PLUM_BG,
        "badgeText": PLUM_TEXT,
        "defaultFee": 400,
        "requiredDocs": [
            "Director identity document",
            "Updated company extract",
            "Annual declaration form",
        ],
    },
    {
        "id": "srv-bl",
        "code": "BL",
        "name": "Business License Registration",
        "shortName": "Business License",
        "cycle": "One-time",
        "frequencyLabel": "One-time licensing",
        "category": "MOC & licenses",
        "badgeBg": TEAL_BG,
        "badgeText": TEAL_TEXT,
        "defaultFee": 850,
        "requiredDocs": [
            "Patent tax certificate",
            "Ministry application form",
            "Premises floor plan",
        ],
    },
]

def _legacy_password_hash(password: str) -> str:
    # This fixed prefix is part of historical stored passwords, not the project name.
    return hashlib.sha256(f"shalom-crm::{password}".encode("utf-8")).hexdigest()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600_000)
    return f"{salt}:{digest.hex()}"


def _valid_password(password: str, stored: str) -> bool:
    if ":" not in stored:
        return hmac.compare_digest(stored, _legacy_password_hash(password)) if stored else False
    salt, digest = stored.split(":", 1)
    derived = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 600_000)
    return hmac.compare_digest(digest, derived.hex())


TZ = ZoneInfo("Asia/Phnom_Penh")
# How long a sign-in can last, in hours. Settings offers the same (ui/src/pages/SignInExpirySettings.jsx).
SESSION_HOURS = (1, 4, 8, 12, 24, 3 * 24, 7 * 24, 14 * 24, 30 * 24)
MAX_FILE_BYTES = 10 * 1024 * 1024
STAGE_STATUSES = {"Not Started", "In Progress", "Completed"}
DEFAULT_STAGES = (
    ("collection", "Collect documents"),
    ("preparation", "Prepare service work"),
    ("review", "Review work"),
    ("delivery", "Submit or deliver"),
)
RESERVATION_STATUSES = {"New", "Contacted", "Scheduled", "Converted", "Closed"}


def today() -> date:
    return datetime.now(TZ).date()


def parse_date(value: str) -> date | None:
    if not value or value == "—":
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        try:
            return datetime.strptime(value, "%d %b %Y").date()
        except ValueError:
            return None


def full_date(day: date | None = None) -> str:
    return (day or today()).strftime("%d %b %Y")


def dated(value: str | None, default: date) -> date:
    parsed = parse_date(value) if value else default
    if not parsed:
        raise ValueError("Enter a valid date.")
    return parsed


def cents(value: Any) -> int:
    try:
        amount = Decimal(str(value))
        if not amount.is_finite() or amount <= 0 or amount > 100_000_000:
            raise ValueError()
        rounded = amount.quantize(Decimal("0.01"))
        if amount != rounded:
            raise ValueError()
        return int(rounded * 100)
    except (ValueError, InvalidOperation):
        raise ValueError("Enter a positive amount with up to two decimal places.") from None


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _initials(name: str) -> str:
    parts = [p for p in (name or "").strip().split() if p]
    if not parts:
        return "SS"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[1][0]).upper()


def _row_to_client(r: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "code": r["code"],
        "initials": r["initials"],
        "profileInitials": r["profile_initials"],
        "avatarBg": r["avatar_bg"],
        "avatarText": r["avatar_text"],
        "companyName": r["company_name"],
        "registrationNumber": r["registration_number"],
        "businessType": r["business_type"],
        "industry": r["industry"],
        "taxVatTin": r["tax_vat_tin"],
        "contactPerson": r["contact_person"],
        "phone": r["phone"],
        "email": r["email"],
        "companyEmail": r["company_email"],
        "address": r["address"],
        "primaryService": r["primary_service"],
        "status": r["status"],
        "isNewThisMonth": bool((created := parse_date(r["created_on"])) and created.strftime("%Y-%m") == today().strftime("%Y-%m")),
        "createdOn": r["created_on"],
        "lastActivity": r["last_activity"],
        "assignedManager": r["assigned_manager"],
        "notes": r["notes"],
    }


def _row_to_engagement(r: Mapping[str, Any], saved_stages=()) -> dict[str, Any]:
    existing = {stage["stage_id"]: stage for stage in saved_stages}
    stages = []
    for stage_id, label in DEFAULT_STAGES:
        stage = existing.get(stage_id)
        stages.append({
            "id": stage_id,
            "label": label,
            "status": stage["status"] if stage else "Completed" if r["status"] == "Completed" else "Not Started",
            "dueDate": stage["due_date"] if stage else "",
            "customerNote": stage["customer_note"] if stage else "",
            "completedAt": stage["completed_at"] if stage else "",
        })
    return {
        "id": r["id"],
        "clientId": r["client_id"],
        "clientName": r["client_name"],
        "serviceId": r["service_id"],
        "serviceName": r["service_name"],
        "serviceShort": r["service_short"],
        "cycleLabel": r["cycle_label"],
        "owner": r["owner"],
        "owners": _engagement_owners(r),
        "contractStart": r["contract_start"],
        "contractEnd": r["contract_end"],
        "expiringSoon": bool(r["status"] != "Completed" and (end := parse_date(r["contract_end"])) and today() <= end <= today() + timedelta(days=30)),
        "status": r["status"],
        "fee": r["fee"],
        "progress": {
            "percent": round(100 * sum(stage["status"] == "Completed" for stage in stages) / len(stages)),
            "stages": stages,
        },
    }


def _engagements(conn, client_id=None):
    where = "WHERE e.deleted_at IS NULL" + (" AND e.client_id = ?" if client_id else "")
    params = (client_id,) if client_id else ()
    stage_rows = conn.execute(f"""
        SELECT s.* FROM engagement_stages s JOIN engagements e ON e.id = s.engagement_id {where}
    """, params)
    stages = {}
    for stage in stage_rows:
        stages.setdefault(stage["engagement_id"], []).append(stage)
    return [
        _row_to_engagement(row, stages.get(row["id"], ()))
        for row in conn.execute(f"SELECT * FROM engagements e {where} ORDER BY created_seq DESC", params)
    ]


def _row_to_document(r: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "clientId": r["client_id"],
        "clientName": r["client_name"],
        "serviceName": r["service_name"],
        "documentName": r["document_name"],
        "fileName": r["file_name"],
        "fileSize": r["file_size"],
        "receivedDate": r["received_date"],
        "dueDate": r["due_date"],
        "status": r["status"],
        "uploadedBy": r["uploaded_by"],
        "notes": r["notes"],
    }


def _row_to_task(r: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "title": r["title"],
        "clientId": r["client_id"],
        "clientName": r["client_name"],
        "serviceName": r["service_name"],
        "assignee": r["assignee"],
        "assigneeInitials": r["assignee_initials"],
        "dueDate": r["due_date"],
        "dueFullDate": r["due_full_date"],
        "priority": r["priority"],
        "status": r["status"],
        "isOverdue": bool(r["status"] != "Completed" and (due := parse_date(r["due_full_date"])) and due < today()),
        "reminderSentAt": r["reminder_sent_at"],
        "notes": r["notes"],
    }


def _row_to_comm(r: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "clientId": r["client_id"],
        "clientName": r["client_name"],
        "badgeLetter": r["badge_letter"],
        "badgeBg": r["badge_bg"],
        "badgeText": r["badge_text"],
        "channel": r["channel"],
        "summary": r["summary"],
        "meetingNotes": r["meeting_notes"],
        "pendingRequest": r["pending_request"],
        "employee": r["employee"],
        "date": r["date"],
        "followUpDate": r["follow_up_date"],
        "followUpFullDate": r["follow_up_full_date"],
        "isToday": parse_date(r["follow_up_full_date"]) == today(),
        "status": r["status"],
        "statusType": r["status_type"],
        "calendarTask": r["calendar_task"],
        "reminderEnabled": bool(r["reminder_enabled"]),
    }


def _row_to_user(r: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "initials": r["initials"],
        "name": r["name"],
        "email": r["email"],
        "department": r["department"],
        "role": access.normalize_role(r["role"]),
        "status": r["status"],
        "assignedClients": r["assigned_clients"],
        "lastLogin": r["last_login"],
    }


def _row_to_activity(r: Mapping[str, Any]) -> dict[str, Any]:
    return {
        "id": r["id"],
        "initials": r["initials"],
        "avatarBg": r["avatar_bg"],
        "avatarText": r["avatar_text"],
        "text": r["text"],
        "target": r["target"],
        "time": r["time"],
        "clientId": r["client_id"],
        "actor": r.get("actor") or "",
    }


def _record_activity(
    conn,
    actor: str,
    action_text: str,
    target: str,
    client_id: str = "",
) -> None:
    act_id = f"ACT-{uuid4().hex}"
    conn.execute(
        """
        INSERT INTO activities (id, initials, avatar_bg, avatar_text, text, target, time, client_id, actor)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            act_id,
            _initials(actor),
            PLUM_BG,
            PLUM_TEXT,
            f"{actor.split()[0]} {action_text}",
            target,
            full_date(),
            client_id,
            actor,
        ),
    )


def use_palette_tokens(conn):
    """Once, at the release that moved the UI to palette tokens: rename the hex colour classes that
    older versions stored for avatars and badges, which the UI no longer generates. Teal and amber
    keep their colour; anything else becomes plum."""
    known = {"bg-[#E6F4F2]": TEAL_BG, "text-[#0F6B66]": TEAL_TEXT, "bg-[#FDF2DC]": "bg-warning-soft", "text-[#9A6314]": "text-warning"}
    tokens = {PLUM_BG, PLUM_TEXT, *known.values()}
    for table, columns in (("clients", ("avatar_bg", "avatar_text")), ("activities", ("avatar_bg", "avatar_text")),
                           ("communications", ("badge_bg", "badge_text"))):
        for column in columns:
            plum = PLUM_BG if column.endswith("_bg") else PLUM_TEXT
            for old, new in known.items():
                conn.execute(f"UPDATE {table} SET {column} = ? WHERE {column} = ?", (new, old))
            conn.execute(f"UPDATE {table} SET {column} = ? WHERE NOT ({column} = ANY(?))", (plum, sorted(tokens)))


SERVICE_CYCLES = {
    "One-time": "One-time",
    "Recurring": "Recurring • Monthly",
    "Annual": "Annual filing",
    "Ongoing": "Ongoing engagement",
    "As required": "As required",
}


def list_services(connection=None) -> list[dict[str, Any]]:
    built_in = {service["id"]: service for service in SERVICE_CATALOG}
    with (nullcontext(connection) if connection is not None else get_connection()) as conn:
        catalog = dict(built_in)
        for row in conn.execute("SELECT * FROM service_types ORDER BY lower(name), id"):
            original = built_in.get(row["id"], {})
            same_name = original.get("name") == row["name"]
            same_cycle = original.get("cycle") == row["cycle"]
            catalog[row["id"]] = {
                **original,
                "id": row["id"],
                "name": row["name"],
                "shortName": original["shortName"] if same_name else row["name"],
                "code": original["code"] if same_name else _initials(row["name"]),
                "cycle": row["cycle"],
                "frequencyLabel": original["frequencyLabel"] if same_cycle else SERVICE_CYCLES[row["cycle"]],
                "category": original.get("category", ""),
                "badgeBg": original.get("badgeBg", PLUM_BG),
                "badgeText": original.get("badgeText", PLUM_TEXT),
                "defaultFee": row["default_fee_cents"] / 100,
                "requiredDocs": json.loads(row["required_docs"]),
            }
    return list(catalog.values())


def _service_fee(service: dict[str, Any]) -> str:
    return f"${service['defaultFee']:.2f}".removesuffix(".00")


def _service_type_fields(payload: dict[str, Any]) -> tuple[str, str, int, list[str]]:
    name = payload.get("name", "")
    cycle = payload.get("cycle")
    documents = payload.get("requiredDocs", [])
    fee = str(payload.get("defaultFee", "0")).strip() or "0"
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 120 or any(ord(char) < 32 for char in name):
        raise ValueError("Enter a service name of up to 120 characters.")
    name = " ".join(name.split())
    if not isinstance(cycle, str) or cycle not in SERVICE_CYCLES:
        raise ValueError("Choose a valid service cycle.")
    if not re.fullmatch(r"[0-9]{1,6}(?:\.[0-9]{1,2})?", fee):
        raise ValueError("Enter a default fee from 0 to 999,999.99 USD.")
    if not isinstance(documents, list) or len(documents) > 20 or any(
        not isinstance(doc, str) or not 1 <= len(doc.strip()) <= 120 or any(ord(char) < 32 for char in doc)
        for doc in documents
    ):
        raise ValueError("Use up to 20 document names of up to 120 characters each.")
    documents = [doc.strip() for doc in documents]
    if len({doc.casefold() for doc in documents}) != len(documents):
        raise ValueError("List each required document once.")
    return name, cycle, int(Decimal(fee) * 100), documents


def _snapshot_service_checklist(conn, service, engagement_id=None):
    field, value = ("id", engagement_id) if engagement_id else ("service_id", service["id"])
    conn.execute(f"""
        INSERT INTO engagement_service_checklists (engagement_id, required_docs)
        SELECT id, ? FROM engagements WHERE {field} = ?
        ON CONFLICT (engagement_id) DO NOTHING
    """, (json.dumps(service["requiredDocs"], ensure_ascii=False), value))


def save_service_type(payload: dict[str, Any], service_id: str | None = None) -> bool:
    with get_connection() as conn:
        lock_writes(conn, "service_types")
        catalog = list_services(conn)
        existing = next((service for service in catalog if service["id"] == service_id), None)
        if service_id is not None and existing is None:
            return False
        name, cycle, fee_cents, documents = _service_type_fields({**(existing or {}), **payload})
        normalized = name.casefold()
        if any(
            normalized == " ".join(service[key].split()).casefold()
            for service in [*catalog, *SERVICE_CATALOG] if service["id"] != service_id
            for key in ("name", "shortName")
        ):
            raise ValueError("A service type with this name already exists.")
        if existing:
            if (name, cycle, fee_cents, documents) == (
                existing["name"], existing["cycle"], round(existing["defaultFee"] * 100), existing["requiredDocs"],
            ):
                return True
            _snapshot_service_checklist(conn, existing)
        conn.execute(
            """
            INSERT INTO service_types (id, name, cycle, default_fee_cents, required_docs) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (id) DO UPDATE SET name = excluded.name, cycle = excluded.cycle,
                default_fee_cents = excluded.default_fee_cents, required_docs = excluded.required_docs
            """,
            (service_id or f"srv-{uuid4().hex}", name, cycle, fee_cents, json.dumps(documents, ensure_ascii=False)),
        )
        action = "updated a service type" if existing else "added a service type"
        _record_activity(conn, payload["actor"], action, name)
        return True


def get_bootstrap() -> dict[str, Any]:
    day = today()
    with get_connection(snapshot=True) as conn:
        cache_key, cached = cache.read_workspace(conn, day.isoformat())
        if cached is not None:
            return cached
        clients = [_row_to_client(r) for r in conn.execute(
            "SELECT * FROM clients WHERE deleted_at IS NULL ORDER BY created_seq DESC"
        )]
        # Records of a deleted client are hidden with it. Tasks may have no client.
        live = {client["id"] for client in clients} | {""}
        engagements = [item for item in _engagements(conn) if item["clientId"] in live]
        documents = [
            {**_row_to_document(r), "hasAttachment": bool(r["has_attachment"]), "clientSubmitted": bool(r["client_submitted"])}
            for r in conn.execute("""
                SELECT d.*, f.document_id IS NOT NULL AS has_attachment,
                       s.document_id IS NOT NULL AS client_submitted
                FROM documents d LEFT JOIN document_files f ON f.document_id = d.id
                LEFT JOIN document_submissions s ON s.document_id = d.id
                WHERE d.deleted_at IS NULL
                ORDER BY d.created_seq DESC
            """)
            if r["client_id"] in live
        ]
        tasks = [_row_to_task(r) for r in conn.execute(
            "SELECT * FROM tasks WHERE deleted_at IS NULL ORDER BY created_seq DESC"
        ) if (r["client_id"] or "") in live]
        communications = [_row_to_comm(r) for r in conn.execute(
            "SELECT * FROM communications WHERE deleted_at IS NULL ORDER BY created_seq DESC"
        ) if r["client_id"] in live]
        logos = photos.client_versions(conn)
        for client in clients:
            client["logo"] = photos.url("clients", client["id"], logos.get(client["id"]))
        portraits = photos.user_versions(conn)
        users = [
            {**_row_to_user(r), "customerClientId": r["customer_client_id"] or "",
             "photo": photos.url("users", r["id"], portraits.get(r["id"])),
             "companyAdmin": bool(r["company_admin"]), "twoStep": r["two_step"]}
            for r in conn.execute("""
                SELECT u.*, m.client_id AS customer_client_id, k.id IS NOT NULL AS company_admin,
                       s.user_id IS NOT NULL AS two_step FROM users u
                LEFT JOIN user_two_step s ON s.user_id = u.id
                LEFT JOIN portal_memberships m ON m.user_id = u.id
                LEFT JOIN clients c ON c.id = m.client_id
                LEFT JOIN client_contacts k ON k.id = c.primary_contact_id AND k.portal_user_id = u.id AND k.deleted_at IS NULL
                WHERE u.deleted_at IS NULL ORDER BY u.created_seq ASC
            """)
        ]
        activities = [
            _row_to_activity(r)
            for r in conn.execute("SELECT * FROM activities ORDER BY created_seq DESC LIMIT 12")
        ]

        inv_rows = conn.execute("SELECT * FROM invoices WHERE deleted_at IS NULL ORDER BY created_seq DESC").fetchall()
        task_titles = {task["id"]: task["title"] for task in tasks}
        lines_by_inv: dict[str, list[dict[str, Any]]] = {}
        for line in conn.execute("SELECT * FROM invoice_lines ORDER BY invoice_id, position"):
            lines_by_inv.setdefault(line["invoice_id"], []).append({
                "id": line["id"], "description": line["description"], "amount": float(line["amount"]), "engagementId": line["engagement_id"],
            })
        pay_rows = conn.execute("SELECT * FROM payments ORDER BY created_seq DESC").fetchall()
        pay_by_inv: dict[str, list[dict[str, Any]]] = {}
        for position, p in enumerate(pay_rows):
            pay_by_inv.setdefault(p["invoice_id"], []).append(
                {
                    "id": p["id"],
                    "date": p["date"],
                    "amount": float(p["amount"]),
                    "method": p["method"],
                    "reference": p["reference"],
                    "paymentType": p["payment_type"],
                    "receiptNumber": f"RCT-{p['id'].removeprefix('PAY-')}",
                    "isPreview": bool(p["is_preview"]),
                    "batchId": p["batch_id"],
                    "position": position,  # 0 is the payment recorded last
                }
            )
        invoices = [
            {
                "id": inv["id"],
                "clientId": inv["client_id"],
                "clientName": inv["client_name"],
                "serviceName": inv["service_name"],
                "issuedDate": inv["issued_date"],
                "issuedFullDate": inv["issued_full_date"],
                "dueDate": inv["due_date"],
                "dueFullDate": inv["due_full_date"],
                "total": float(inv["total"]),
                "paidAmount": float(inv["paid_amount"]),
                "balance": float(inv["balance"]),
                "status": ("Partial" if inv["paid_amount"] else "Unpaid") if inv["status"] == "Overdue" else inv["status"],
                "isOverdue": bool(inv["status"] != "Draft" and inv["balance"] > 0 and (due := parse_date(inv["due_full_date"])) and due < today()),
                "payments": pay_by_inv.get(inv["id"], []),
                "taskId": inv["task_id"],
                "taskTitle": task_titles.get(inv["task_id"], ""),
                # Invoices from before line items show their service as the single line.
                "lines": lines_by_inv.get(inv["id"]) or [{"description": inv["service_name"], "amount": float(inv["total"]), "engagementId": ""}],
                "subtotal": float(inv["subtotal"] if inv["subtotal"] is not None else inv["total"]),
                "vatRate": float(inv["vat_rate"]),
                "vatAmount": float(inv["vat_amount"]),
            }
            for inv in inv_rows
            if inv["client_id"] in live
        ]

        invoices = [decorate_invoice(invoice) for invoice in invoices]

        workspace = {
            "clients": clients,
            "services": list_services(conn),
            "engagements": engagements,
            "documents": documents,
            "tasks": tasks,
            "communications": communications,
            "invoices": invoices,
            "unbilledServices": _unbilled_services(conn, live),
            "users": users,
            "activities": activities,
            "serviceRequests": service_requests.list_requests(conn),
            "profileRequests": profile_requests.list_pending(conn),
        }
    if cache_key and today() == day:
        cache.store_workspace(cache_key, workspace)
    return workspace


def list_activity_history(*, include_billing: bool, before: int | None) -> dict[str, Any]:
    conditions = []
    params = []
    if before is not None:
        conditions.append("created_seq < ?")
        params.append(before)
    if not include_billing:
        conditions.append("lower(text) NOT LIKE ? AND lower(text) NOT LIKE ?")
        params.extend(("%payment%", "%invoice%"))
    where = "WHERE " + " AND ".join(conditions) if conditions else ""
    with get_connection() as conn:
        rows = conn.execute(f"SELECT * FROM activities {where} ORDER BY created_seq DESC LIMIT 101", params).fetchall()
    return {
        "activities": [_row_to_activity(row) for row in rows[:100]],
        "nextBefore": rows[99]["created_seq"] if len(rows) > 100 else None,
    }


def list_clients(connection=None) -> list[dict[str, Any]]:
    with (nullcontext(connection) if connection is not None else get_connection()) as conn:
        return [_row_to_client(r) for r in conn.execute(
            "SELECT * FROM clients WHERE deleted_at IS NULL ORDER BY created_seq DESC"
        )]


def has_unique_staff_name(name: str) -> bool:
    with get_connection() as conn:
        row = conn.execute("""
            SELECT COUNT(*) AS total FROM users WHERE name = ? AND role NOT IN ('Customer', 'User')
        """, (name,)).fetchone()
        return row["total"] == 1


def create_client(payload: dict[str, Any], connection=None, *, start_service: bool = True) -> dict[str, Any]:
    """Add a client. With `start_service` (the form always) it also starts the initial service and its checklist."""
    with (nullcontext(connection) if connection else get_connection()) as conn:
        if not connection:
            lock_writes(conn, "clients")
        latest = conn.execute(
            "SELECT MAX(CAST(substr(id, 4) AS INTEGER)) AS number FROM clients WHERE id LIKE ?",
            ("CL-%",),
        ).fetchone()["number"]
        count = (latest or 0) + 1
        cid = f"CL-{count:03d}"
        code = f"CL-{count:04d}"
        company_name = (payload.get("companyName") or "").strip()
        if not company_name:
            raise ValueError("Enter a company name.")

        primary_srv_input = payload.get("primaryService") or "Monthly Tax Compliance"
        original = next((s for s in SERVICE_CATALOG if primary_srv_input in (s["name"], s["shortName"])), None)
        catalog = list_services(conn)
        srv = next(
            (s for s in catalog if primary_srv_input in (s["name"], s["shortName"]) or (original and s["id"] == original["id"])),
            catalog[0],
        )
        initials = _initials(company_name)
        avatar_bg, avatar_text = (TEAL_BG, TEAL_TEXT) if count % 2 == 0 else (PLUM_BG, PLUM_TEXT)
        status = payload.get("status") or "Active"
        manager = payload.get("assignedManager", payload.get("actor")) or ""

        conn.execute(
            """
            INSERT INTO clients VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
            """,
            (
                cid,
                code,
                initials,
                initials,
                avatar_bg,
                avatar_text,
                company_name,
                (payload.get("registrationNumber") or "").strip(),
                (payload.get("businessType") or "Private Limited Company").strip(),
                (payload.get("industry") or payload.get("businessType") or "General Business").strip(),
                (payload.get("taxVatTin") or "").strip(),
                (payload.get("contactPerson") or "").strip(),
                (payload.get("phone") or "").strip(),
                (payload.get("email") or "").strip(),
                (payload.get("companyEmail") or payload.get("email") or "").strip(),
                (payload.get("address") or "").strip(),
                srv["shortName"],
                status,
                1,
                full_date(),
                full_date(),
                manager,
                (payload.get("notes") or "").strip(),
            ),
        )

        ts = uuid4().hex
        eng_id = f"ENG-{ts}"
        if not start_service:
            _record_activity(conn, payload["actor"], "added a new client", company_name, cid)
            return _row_to_client(conn.execute("SELECT * FROM clients WHERE id = ?", (cid,)).fetchone())
        conn.execute(
            "INSERT INTO engagements VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                eng_id,
                cid,
                company_name,
                srv["id"],
                srv["name"],
                srv["shortName"],
                srv["frequencyLabel"],
                manager,
                full_date(),
                payload.get("contractEnd") or full_date(today() + timedelta(days=365)),
                0,
                "Pending" if status == "Pending" else "Active",
                _service_fee(srv),
            ),
        )

        _snapshot_service_checklist(conn, srv, eng_id)
        for idx, doc_title in enumerate(srv["requiredDocs"]):
            conn.execute(
                "INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    f"DOC-{ts}-{idx}",
                    cid,
                    company_name,
                    srv["shortName"],
                    doc_title,
                    "",
                    "",
                    "—",
                    full_date(today() + timedelta(days=7)),
                    "Missing",
                    "",
                    f"Required for {srv['name']}",
                ),
            )

        _record_activity(conn, payload["actor"], "added a new client", company_name, cid)
        row = conn.execute("SELECT * FROM clients WHERE id = ?", (cid,)).fetchone()
        return _row_to_client(row)


def update_client(client_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = apply_client_update(conn, client_id, updates)
        if row is None:
            return None
        _record_activity(
            conn,
            updates["actor"],
            "updated client profile",
            row["company_name"],
            client_id,
        )
        return _row_to_client(row)


CLIENT_COLUMNS = {
    "companyName": "company_name",
    "registrationNumber": "registration_number",
    "businessType": "business_type",
    "industry": "industry",
    "taxVatTin": "tax_vat_tin",
    "contactPerson": "contact_person",
    "phone": "phone",
    "email": "email",
    "companyEmail": "company_email",
    "address": "address",
    "primaryService": "primary_service",
    "status": "status",
    "assignedManager": "assigned_manager",
    "notes": "notes",
}


def apply_client_update(conn, client_id: str, updates: dict[str, Any]):
    """Write client fields inside the caller's transaction and carry a new company name to its records."""
    existing = conn.execute("SELECT * FROM clients WHERE id = ?", (client_id,)).fetchone()
    if not existing:
        return None

    sets = ["last_activity = ?"]
    vals: list[Any] = [full_date()]
    for k, col in CLIENT_COLUMNS.items():
        if k in updates and updates[k] is not None:
            sets.append(f"{col} = ?")
            vals.append(updates[k])
    if "companyName" in updates and updates["companyName"]:
        ini = _initials(updates["companyName"])
        sets.extend(["initials = ?", "profile_initials = ?"])
        vals.extend([ini, ini])

    vals.append(client_id)
    conn.execute(f"UPDATE clients SET {', '.join(sets)} WHERE id = ?", vals)
    row = conn.execute("SELECT * FROM clients WHERE id = ?", (client_id,)).fetchone()
    if row["company_name"] != existing["company_name"]:
        for table in ("engagements", "documents", "tasks", "communications", "invoices"):
            conn.execute(f"UPDATE {table} SET client_name = ? WHERE client_id = ?", (row["company_name"], client_id))
        for user in conn.execute("SELECT id, assigned_clients FROM users").fetchall():
            assignments = [name.strip() for name in user["assigned_clients"].split(",")]
            if existing["company_name"] in assignments:
                ids = [client_id if name == existing["company_name"] else name for name in assignments]
                conn.execute("UPDATE users SET assigned_clients = ? WHERE id = ?", (", ".join(ids), user["id"]))
    return row


def create_engagement(payload: dict[str, Any], connection=None, *, stamp_completion: bool = True) -> dict[str, Any]:
    """Assign a service. Without `stamp_completion`, a service added as Completed stays out of Ready to bill."""
    with (nullcontext(connection) if connection else get_connection()) as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        service_id = payload.get("serviceId", SERVICE_CATALOG[0]["id"])
        srv = next((s for s in list_services(conn) if s["id"] == service_id), None)
        if srv is None:
            raise ValueError("Choose a valid service type.")
        ts = uuid4().hex
        eng_id = f"ENG-{ts}"
        if "owners" in payload:
            owners = _owner_names(conn, payload["owners"])
        else:
            owners = [payload.get("owner") or client["assigned_manager"] or payload["actor"]]
        start = dated(payload.get("contractStart"), today())
        end = dated(payload.get("contractEnd"), start + timedelta(days=365))
        if end < start:
            raise ValueError("The end date must be on or after the start date.")

        conn.execute(
            "INSERT INTO engagements (id, client_id, client_name, service_id, service_name, service_short, "
            "cycle_label, owner, owners, contract_start, contract_end, expiring_soon, status, fee) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                eng_id,
                client["id"],
                client["company_name"],
                srv["id"],
                srv["name"],
                srv["shortName"],
                srv["frequencyLabel"],
                ", ".join(owners),
                json.dumps(owners),
                full_date(start),
                full_date(end),
                1 if payload.get("expiringSoon") else 0,
                payload.get("status") or "Active",
                payload.get("fee") or _service_fee(srv),
            ),
        )

        if payload.get("requestId"):
            service_requests.approve(conn, payload["requestId"], client["id"], eng_id,
                                     payload.get("actor") or "", payload.get("requestResponse") or "")
        if (payload.get("status") or "Active") == "Completed" and stamp_completion:
            _stamp_completion(conn, eng_id)
        _snapshot_service_checklist(conn, srv, eng_id)
        if payload.get("generateChecklist", True):
            for idx, doc_title in enumerate(srv["requiredDocs"]):
                conn.execute(
                    "INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        f"DOC-{ts}-{idx}",
                        client["id"],
                        client["company_name"],
                        srv["shortName"],
                        doc_title,
                        "",
                        "",
                        "—",
                        full_date(today() + timedelta(days=7)),
                        "Missing",
                        "",
                        f"Auto-generated for {srv['name']}",
                    ),
                )

        conn.execute("UPDATE clients SET last_activity = ? WHERE id = ?", (full_date(), client["id"]))
        _record_activity(
            conn,
            payload["actor"],
            f"assigned {srv['shortName']}",
            client["company_name"],
            client["id"],
        )
        if connection is None:  # an import adds past work, which is not news
            telegram_alerts.company(conn, client["id"], "service_started", f"/portal/services/{eng_id}", service=srv["name"])
        row = conn.execute("SELECT * FROM engagements WHERE id = ?", (eng_id,)).fetchone()
        return _row_to_engagement(row)


def update_engagement(eng_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = _lock_engagement(conn, eng_id)
        if not row:
            return None
        start = dated(updates.get("contractStart"), parse_date(row["contract_start"]) or today())
        end = parse_date(row["contract_end"])
        if "contractEnd" in updates:
            end = dated(updates["contractEnd"], today()) if updates["contractEnd"] else None
        if end and end < start:
            raise ValueError("The end date must be on or after the start date.")
        status = updates.get("status", row["status"])
        if status != row["status"]:
            stages = _engagement_stages(conn, row)
            if status == "Completed":
                for stage in stages:
                    _save_stage(conn, eng_id, stage, "Completed")
            elif row["status"] == "Completed":
                for stage in stages:
                    _save_stage(conn, eng_id, stage, "Not Started" if stage["id"] == "delivery" else "Completed")
        owners = _engagement_owners(row)
        if "owners" in updates:
            owners = _owner_names(conn, updates["owners"], keep=owners)
        elif updates.get("owner"):
            owners = [updates["owner"]]
        conn.execute(
            "UPDATE engagements SET status = ?, owner = ?, owners = ?, contract_start = ?, contract_end = ?, fee = ? WHERE id = ?",
            (status, ", ".join(owners), json.dumps(owners),
             full_date(start), full_date(end) if end else "—", updates.get("fee", row["fee"]), eng_id),
        )
        if status == "Completed" and row["status"] != "Completed":
            _stamp_completion(conn, eng_id)
        if status != row["status"]:
            _alert_service(conn, row, status, updates["actor"])
        row = conn.execute("SELECT * FROM engagements WHERE id = ?", (eng_id,)).fetchone()
        _record_activity(conn, updates["actor"], "updated a service engagement", row["service_name"], row["client_id"])
        return _row_to_engagement(row, _saved_stages(conn, eng_id))


MAX_ENGAGEMENT_OWNERS = 10


def _engagement_owners(row) -> list[str]:
    saved = row.get("owners") or ""
    if saved:
        try:
            names = json.loads(saved)
        except ValueError:
            names = None
        if isinstance(names, list) and all(isinstance(name, str) for name in names) and names:
            return names
    return [row["owner"]] if row["owner"] else []


def _owner_names(conn, value, keep=()) -> list[str]:
    """Validate an owner list: active staff names, or names that already own the record."""
    if not isinstance(value, list):
        raise ValueError("Choose at least one agent.")
    names = []
    for item in value:
        name = item.strip() if isinstance(item, str) else ""
        if not name:
            raise ValueError("Choose at least one agent.")
        if name not in names:
            names.append(name)
    if not names:
        raise ValueError("Choose at least one agent.")
    if len(names) > MAX_ENGAGEMENT_OWNERS:
        raise ValueError("A service can have at most 10 agents.")
    staff = {
        row["name"] for row in conn.execute(
            "SELECT name FROM users WHERE status = 'Active' AND role NOT IN ('User', 'Customer')"
        ).fetchall()
    }
    if any(name not in staff and name not in keep for name in names):
        raise ValueError("Choose agents from the active staff list.")
    return names


def _stamp_completion(conn, engagement_id: str) -> None:
    """Marks a new completion of a service. Each completion can be billed once."""
    stamp = datetime.now(timezone.utc).isoformat(timespec="milliseconds")
    conn.execute("UPDATE engagements SET completed_on = ? WHERE id = ?", (stamp, engagement_id))


def _alert_service(conn, row, status, actor) -> None:
    """Tell the client their service moved on, and billing staff when it is finished."""
    finished = status == "Completed"
    telegram_alerts.company(conn, row["client_id"], "service_finished" if finished else "service_updated",
                            f"/portal/services/{row['id']}", topic=row["id"], service=row["service_name"])
    if finished:
        telegram_alerts.staff(conn, "billingManage", row["client_id"], "ready_to_bill", f"/billing?bill={row['client_id']}",
                              actor=actor, service=row["service_name"], client=row["client_name"])


def _lock_engagement(conn, engagement_id):
    return conn.execute("SELECT * FROM engagements WHERE id = ? FOR NO KEY UPDATE", (engagement_id,)).fetchone()


def _saved_stages(conn, engagement_id):
    return conn.execute("SELECT * FROM engagement_stages WHERE engagement_id = ?", (engagement_id,)).fetchall()


def _engagement_stages(conn, row):
    return _row_to_engagement(row, _saved_stages(conn, row["id"]))["progress"]["stages"]


def _save_stage(conn, engagement_id, stage, status):
    completed = ""
    if status == "Completed":
        completed = stage["completedAt"] if stage["status"] == "Completed" else today().isoformat()
    conn.execute("""
        INSERT INTO engagement_stages (engagement_id, stage_id, status, due_date, customer_note, completed_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (engagement_id, stage_id) DO UPDATE SET status = excluded.status,
            due_date = excluded.due_date, customer_note = excluded.customer_note, completed_at = excluded.completed_at
    """, (engagement_id, stage["id"], status, stage["dueDate"], stage["customerNote"], completed))


def _optional_iso_date(value: str) -> str:
    if value == "":
        return value
    try:
        parsed = date.fromisoformat(value)
        if parsed.isoformat() == value:
            return value
    except (ValueError, TypeError):
        pass
    raise ValueError("Enter a valid date.")


def update_engagement_progress(eng_id: str, updates: dict[str, Any]) -> bool:
    with get_connection() as conn:
        row = _lock_engagement(conn, eng_id)
        if not row:
            return False
        stages = _engagement_stages(conn, row)
        stage = next((stage for stage in stages if stage["id"] == updates.get("stageId")), None)
        if stage is None:
            raise ValueError("Select a valid service milestone.")
        status = updates.get("status", stage["status"])
        if status not in STAGE_STATUSES:
            raise ValueError("Select a valid milestone status.")
        due_date = _optional_iso_date(updates.get("dueDate", stage["dueDate"]))
        note = updates.get("customerNote", stage["customerNote"]).strip()
        if len(note) > 1000:
            raise ValueError("Keep the note to the client to 1,000 characters or fewer.")
        if (status, due_date, note) == (stage["status"], stage["dueDate"], stage["customerNote"]):
            return True
        _save_stage(conn, eng_id, {**stage, "dueDate": due_date, "customerNote": note}, status)
        stage["status"] = status
        engagement_status = row["status"]
        if all(item["status"] == "Completed" for item in stages):
            engagement_status = "Completed"
        elif status == "In Progress" or row["status"] == "Completed" or (status == "Completed" and row["status"] == "Pending"):
            engagement_status = "Active"
        if engagement_status != row["status"]:
            if row["status"] == "Completed":
                for other_stage in stages:
                    if other_stage["id"] != stage["id"]:
                        _save_stage(conn, eng_id, other_stage, other_stage["status"])
            conn.execute("UPDATE engagements SET status = ? WHERE id = ?", (engagement_status, eng_id))
            if engagement_status == "Completed":
                _stamp_completion(conn, eng_id)
        conn.execute("UPDATE clients SET last_activity = ? WHERE id = ?", (full_date(), row["client_id"]))
        _record_activity(conn, updates["actor"], "updated a service milestone", f"{row['service_name']} · {stage['label']}", row["client_id"])
        if engagement_status == "Completed" and row["status"] == "Completed":
            _alert_service(conn, row, "Active", updates["actor"])  # a date or note on finished work: not billed again
        else:
            _alert_service(conn, row, engagement_status, updates["actor"])
        return True


def _attachment(payload: dict[str, Any]) -> files.Attachment | None:
    """The file a request names: ``uploadId`` from POST /api/uploads, or small base64 ``fileData``.

    ``uploaderId`` is set by the API from the session, so an upload is attached only by its sender.
    """
    upload_id = payload.get("uploadId")
    if upload_id:
        if not isinstance(upload_id, str) or not re.fullmatch(r"UPL-[0-9a-f]{32}", upload_id):
            raise ValueError("The uploaded file was not found. Upload it again.")
        return files.Attachment(upload_id=upload_id, uploader=str(payload.get("uploaderId") or ""))
    if "fileData" not in payload:
        return None
    name = files.clean_name(payload.get("fileName"))
    try:
        content = base64.b64decode(payload["fileData"], validate=True)
    except (ValueError, TypeError, binascii.Error):
        raise ValueError("The attachment could not be read.") from None
    if not 0 < len(content) <= MAX_FILE_BYTES:
        raise ValueError("Attachments must be between 1 byte and 10 MB.")
    return files.Attachment(name=name, content=content)


_file_size = files.size_label


def _store_attachment(conn, document_id: str, attachment: files.Attachment | None, customer_uploaded_at: str = ""):
    if attachment:
        stored = files.claim(conn, attachment)
        conn.execute(
            "UPDATE documents SET file_name = ?, file_size = ?, customer_uploaded_at = ? WHERE id = ?",
            (stored.name, _file_size(stored.size), customer_uploaded_at, document_id),
        )
        # The file itself is on disk; content stays empty. A replaced file keeps its own disk copy.
        conn.execute(
            """
            INSERT INTO document_files (document_id, content, storage_key, byte_size) VALUES (?, '', ?, ?)
            ON CONFLICT (document_id) DO UPDATE
            SET content = excluded.content, storage_key = excluded.storage_key, byte_size = excluded.byte_size
            """,
            (document_id, stored.key, stored.size),
        )


def get_attachment(document_id: str):
    with get_connection() as conn:
        row = conn.execute("""
            SELECT d.file_name, f.content, f.storage_key FROM document_files f
            JOIN documents d ON d.id = f.document_id WHERE d.id = ?
        """, (document_id,)).fetchone()
        return files.body(row["file_name"], row["storage_key"], row["content"]) if row else None


def create_document(payload: dict[str, Any]) -> dict[str, Any]:
    attachment = _attachment(payload)
    with get_connection() as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        doc_name = (payload.get("documentName") or "").strip()
        if not doc_name:
            raise ValueError("Enter a document title.")
        status = payload.get("status") or "Received"
        is_received = status == "Received"
        doc_id = f"DOC-{uuid4().hex}"
        actor = payload["actor"]

        conn.execute(
            "INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                doc_id,
                client["id"],
                client["company_name"],
                payload.get("serviceName") or client["primary_service"],
                doc_name,
                "",
                "",
                full_date(dated(payload.get("receivedDate"), today())) if is_received else "—",
                full_date(dated(payload.get("dueDate"), today() + timedelta(days=7))),
                status,
                actor if is_received else "",
                (payload.get("notes") or "").strip(),
            ),
        )
        _store_attachment(conn, doc_id, attachment)
        _record_activity(
            conn,
            actor,
            "uploaded a document" if attachment else "added a document record",
            client["company_name"],
            client["id"],
        )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return _row_to_document(row)


def update_document(doc_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    attachment = _attachment(updates)
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        if not existing:
            return None
        # Only a document the client uploaded: others may be staff records the portal does not show.
        reviewed = not attachment and updates.get("status") in {"Received", "Missing"} and conn.execute(
            "SELECT 1 FROM document_submissions WHERE document_id = ?", (doc_id,)).fetchone()
        if reviewed:
            telegram_alerts.company(conn, existing["client_id"], "document_accepted" if updates["status"] == "Received" else "document_returned",
                                    "/portal/documents", document=existing["document_name"])

        next_status = updates.get("status", existing["status"])
        next_received = (
            full_date(dated(updates.get("receivedDate"), parse_date(existing["received_date"]) or today()))
            if next_status == "Received"
            else "—"
        )
        # Verifying an existing file keeps its uploader, such as a portal customer.
        keeps_uploader = not attachment and existing["file_name"] and existing["uploaded_by"]
        next_uploaded_by = (
            updates.get("uploadedBy")
            or (existing["uploaded_by"] if keeps_uploader else updates.get("actor"))
            or existing["uploaded_by"]
            if next_status == "Received"
            else existing["uploaded_by"]
        )
        conn.execute(
            """
            UPDATE documents
            SET status = ?, received_date = ?, uploaded_by = ?,
                notes = COALESCE(?, notes)
            WHERE id = ?
            """,
            (
                next_status,
                next_received,
                next_uploaded_by,
                updates.get("notes"),
                doc_id,
            ),
        )
        _store_attachment(conn, doc_id, attachment)
        if attachment or updates.get("status") in {"Received", "Missing"}:
            # Staff reviewed the customer's upload or replaced the file themselves.
            conn.execute("DELETE FROM document_submissions WHERE document_id = ?", (doc_id,))
        if updates.get("status") == "Received":
            _record_activity(
                conn,
                updates["actor"],
                "verified document",
                existing["client_name"],
                existing["client_id"],
            )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return _row_to_document(row)


def submit_customer_document(doc_id: str, client_id: str, payload: dict[str, Any]) -> bool:
    """Store a file a portal customer uploaded for one of their checklist items.

    The item returns to Pending so staff review the file before marking it Received.
    """
    attachment = _attachment(payload)
    if not attachment:
        raise ValueError("Choose a file to upload.")
    actor = payload.get("actor") or "Client"
    with get_connection() as conn:
        # Hold the documents lock so a concurrent staff verification cannot be overwritten.
        lock_writes(conn, "documents")
        existing = conn.execute(
            "SELECT * FROM documents WHERE id = ? AND client_id = ?", (doc_id, client_id)
        ).fetchone()
        if not existing:
            return False
        updated = conn.execute(
            """
            UPDATE documents SET status = 'Pending', received_date = '—', uploaded_by = ?
            WHERE id = ? AND client_id = ? AND status <> 'Received'
            """,
            (actor, doc_id, client_id),
        )
        if not updated.rowcount:
            raise ValueError("This document has already been received. Message your team to send a new version.")
        _store_attachment(conn, doc_id, attachment, datetime.now(ZoneInfo("UTC")).isoformat(timespec="milliseconds"))
        conn.execute(
            """
            INSERT INTO document_submissions (document_id, submitted_at) VALUES (?, ?)
            ON CONFLICT (document_id) DO UPDATE SET submitted_at = excluded.submitted_at
            """,
            (doc_id, full_date()),
        )
        conn.execute("UPDATE clients SET last_activity = ? WHERE id = ?", (full_date(), client_id))
        _record_activity(
            conn,
            actor,
            "uploaded a requested document",
            f"{existing['client_name']} · {existing['document_name']}",
            client_id,
        )
        telegram_alerts.staff(conn, "confidentialDocs", client_id, "document_uploaded", f"/documents?record={doc_id}",
                              client=existing["client_name"], document=existing["document_name"])
        return True


def _fee_value(text: Any) -> Decimal:
    """Reads an engagement fee such as "$1,200" or "450.50"; anything else counts as no fee."""
    try:
        amount = Decimal(str(text).replace("$", "").replace(",", "").strip())
    except (ArithmeticError, ValueError):
        return Decimal(0)
    return amount.quantize(Decimal("0.01")) if amount.is_finite() and 0 < amount <= 100_000_000 else Decimal(0)


def create_task(payload: dict[str, Any], connection=None) -> dict[str, Any]:
    with (nullcontext(connection) if connection else get_connection()) as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL", (payload.get("clientId"),)).fetchone()
        title = (payload.get("title") or "").strip()
        if not title:
            raise ValueError("Enter a task title.")
        assignee = payload.get("assignee")
        if not conn.execute("""
            SELECT 1 FROM users WHERE name = ? AND status = 'Active' AND role NOT IN ('User', 'Customer')
        """, (assignee,)).fetchone():
            raise ValueError("Select an active team member.")
        due = dated(payload.get("dueFullDate") or payload.get("dueDate"), today() + timedelta(days=7))
        task_id = f"TSK-{uuid4().hex}"
        client_name = client["company_name"] if client else (payload.get("clientName") or "Internal")
        client_id = client["id"] if client else ""

        conn.execute(
            "INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                task_id,
                title,
                client_id,
                client_name,
                payload.get("serviceName") or (client["primary_service"] if client else "General"),
                assignee,
                _initials(assignee),
                due.strftime("%d %b"),
                full_date(due),
                payload.get("priority") or "Normal",
                payload.get("status") or "Not Started",
                1 if payload.get("isOverdue") else 0,
                "",
                (payload.get("notes") or "").strip(),
            ),
        )
        _record_activity(conn, payload["actor"], "assigned a new task", client_name, client_id)
        if connection is None and payload.get("status") != "Completed":
            _alert_task(conn, "task_assigned", task_id, payload.get("actor") or "")
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        return _row_to_task(row)


def _alert_task(conn, kind, task_id, actor) -> None:
    task = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    telegram_alerts.colleague(conn, task["assignee"], kind, f"/tasks?record={task_id}", actor=actor,
                              task=task["title"], client=task["client_name"], due=task["due_full_date"])


def update_task(task_id: str, updates: dict[str, Any], *, expected_assignee: str | None = None) -> dict[str, Any] | None:
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM tasks WHERE id = ? FOR NO KEY UPDATE", (task_id,)).fetchone()
        if not existing or (expected_assignee is not None and expected_assignee != existing["assignee"]):
            return None

        next_status = updates.get("status", existing["status"])
        next_overdue = 0 if next_status == "Completed" else (1 if updates.get("isOverdue", existing["is_overdue"]) else 0)
        next_assignee = updates.get("assignee", existing["assignee"])
        if next_assignee != existing["assignee"] and not conn.execute(
            "SELECT 1 FROM users WHERE name = ? AND status = 'Active' AND role NOT IN ('User', 'Customer')", (next_assignee,)
        ).fetchone():
            raise ValueError("Select an active team member.")
        due = dated(updates["dueDate"], today()) if updates.get("dueDate") else parse_date(existing["due_full_date"])

        conn.execute(
            """
            UPDATE tasks
            SET status = ?, is_overdue = ?, assignee = ?, assignee_initials = ?,
                due_date = ?, due_full_date = ?, title = ?, service_name = ?,
                priority = COALESCE(?, priority),
                reminder_sent_at = COALESCE(?, reminder_sent_at),
                notes = COALESCE(?, notes)
            WHERE id = ?
            """,
            (
                next_status,
                next_overdue,
                next_assignee,
                _initials(next_assignee),
                due.strftime("%d %b") if due else existing["due_date"],
                full_date(due) if due else existing["due_full_date"],
                updates.get("title", existing["title"]),
                updates.get("serviceName", existing["service_name"]),
                updates.get("priority"),
                updates.get("reminderSentAt"),
                updates.get("notes"),
                task_id,
            ),
        )
        if next_status != "Completed":
            if next_assignee != existing["assignee"]:
                _alert_task(conn, "task_assigned", task_id, updates.get("actor") or "")
            elif updates.get("reminderSentAt"):
                _alert_task(conn, "task_reminder", task_id, updates.get("actor") or "")
        if updates.get("status") == "Completed":
            _record_activity(
                conn,
                updates["actor"],
                "completed a task",
                existing["client_name"],
                existing["client_id"],
            )
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        return _row_to_task(row)


def create_communication(payload: dict[str, Any], connection=None) -> dict[str, Any]:
    with (nullcontext(connection) if connection else get_connection()) as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        summary = (payload.get("summary") or "").strip()
        if not summary:
            raise ValueError("Enter a summary.")

        channel = payload.get("channel") or "Phone Call"
        follow_day = dated(payload["followUpDate"], today()) if payload.get("followUpDate") else None
        follow_up = follow_day.strftime("%d %b") if follow_day else ""
        status_type = payload.get("statusType") or ("followup" if follow_up else "completed")
        if status_type == "followup" and not follow_day:
            raise ValueError("Choose a date for the follow-up.")
        status_label = (
            f"Follow-up {follow_up}"
            if status_type == "followup"
            else ("Awaiting reply" if status_type == "awaiting" else "Completed")
        )
        badge_letter = "E" if channel == "Email" else ("M" if channel == "Client Meeting" else "C")
        badge_bg, badge_text = (TEAL_BG, TEAL_TEXT) if status_type == "awaiting" else (PLUM_BG, PLUM_TEXT)
        comm_id = f"COM-{uuid4().hex}"
        actor = payload.get("employee") or payload["actor"]

        conn.execute(
            """
            INSERT INTO communications VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
            """,
            (
                comm_id,
                client["id"],
                client["company_name"],
                badge_letter,
                badge_bg,
                badge_text,
                channel,
                summary,
                (payload.get("meetingNotes") or summary).strip(),
                (payload.get("pendingRequest") or "").strip(),
                actor,
                full_date(),
                follow_up,
                full_date(follow_day) if follow_day else "",
                int(follow_day == today()),
                status_label,
                status_type,
                (payload.get("calendarTask") or summary).strip(),
                1 if payload.get("reminderEnabled") else 0,
            ),
        )
        conn.execute("UPDATE clients SET last_activity = ? WHERE id = ?", (full_date(), client["id"]))
        _record_activity(conn, actor, "logged a client interaction", client["company_name"], client["id"])
        row = conn.execute("SELECT * FROM communications WHERE id = ?", (comm_id,)).fetchone()
        return _row_to_comm(row)


def update_communication(comm_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection() as conn:
        if not conn.execute("SELECT 1 FROM communications WHERE id = ?", (comm_id,)).fetchone():
            return None
        if updates.get("statusType") == "completed" or updates.get("status") == "Completed":
            conn.execute(
                "UPDATE communications SET status = 'Completed', status_type = 'completed', reminder_enabled = 0 WHERE id = ?",
                (comm_id,),
            )
        elif "reminderEnabled" in updates:
            conn.execute("""
                UPDATE communications SET reminder_enabled = ?
                WHERE id = ? AND status_type != 'completed' AND follow_up_full_date != ''
            """, (int(bool(updates["reminderEnabled"])), comm_id))
        row = conn.execute("SELECT * FROM communications WHERE id = ?", (comm_id,)).fetchone()
        return _row_to_comm(row)


VAT_RATE = Decimal("10")
MAX_INVOICE_LINES = 50


def _completion_label(stamp: str) -> str:
    try:
        return full_date(datetime.fromisoformat(stamp).astimezone(TZ).date())
    except ValueError:
        return ""


def _unbilled_services(conn, live: set[str]) -> list[dict[str, Any]]:
    """Completed services whose latest completion is not on a live invoice line yet."""
    rows = conn.execute(
        """
        SELECT e.id, e.client_id, e.client_name, e.service_name, e.cycle_label, e.fee, e.completed_on,
               (SELECT string_agg(DISTINCT l.invoice_id, ', ') FROM invoice_lines l
                WHERE l.engagement_id = e.id) AS billed_before
        FROM engagements e
        WHERE e.status = 'Completed' AND e.completed_on <> '' AND e.deleted_at IS NULL
          AND NOT EXISTS (
              SELECT 1 FROM invoice_lines l
              WHERE l.engagement_id = e.id AND l.completion_key = e.completed_on
          )
        ORDER BY e.completed_on
        """
    ).fetchall()
    return [
        {
            "id": row["id"],
            "clientId": row["client_id"],
            "clientName": row["client_name"],
            "serviceName": row["service_name"],
            "cycleLabel": row["cycle_label"],
            "fee": float(_fee_value(row["fee"])),
            "completedOn": row["completed_on"],
            "completedDate": _completion_label(row["completed_on"]),
            "billedBefore": row["billed_before"] or "",
        }
        for row in rows
        if row["client_id"] in live
    ]


def _line_amount(value: Any) -> Decimal:
    try:
        return Decimal(cents(value)) / 100
    except ValueError:
        # The message is a fixed sentence so the web app can translate it.
        raise ValueError("Enter a positive amount with up to two decimals for each line.") from None


def _invoice_lines(conn, client: Mapping[str, Any], payload: dict[str, Any]) -> list[dict[str, Any]]:
    """The lines of a new bill: completed services of this client, plus optional extra lines."""
    raw = payload.get("lines")
    if raw is None:
        # Older clients send one amount for one service.
        name = (payload.get("serviceName") or client["primary_service"] or "Services").strip()
        return [{"description": name, "service": name, "amount": _line_amount(payload.get("total")),
                 "engagement_id": "", "completion_key": ""}]
    if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_INVOICE_LINES:
        raise ValueError("Add between 1 and 50 lines to the bill.")
    lines, seen = [], set()
    for item in raw:
        if not isinstance(item, dict):
            raise ValueError("Add between 1 and 50 lines to the bill.")
        engagement_id = item.get("engagementId") or ""
        if engagement_id:
            if engagement_id in seen:
                raise ValueError("Each service can appear only once on a bill.")
            seen.add(engagement_id)
            service = conn.execute(
                "SELECT * FROM engagements WHERE id = ? AND client_id = ? AND deleted_at IS NULL FOR NO KEY UPDATE",
                (engagement_id, client["id"]),
            ).fetchone()
            if not service or service["status"] != "Completed" or not service["completed_on"]:
                raise ValueError("Only this client's completed services can be billed.")
            if conn.execute(
                "SELECT 1 FROM invoice_lines WHERE engagement_id = ? AND completion_key = ?",
                (engagement_id, service["completed_on"]),
            ).fetchone():
                raise ValueError("This service was already billed. Refresh to see what is left to bill.")
            amount = _line_amount(item.get("amount", _fee_value(service["fee"])))
            completed = _completion_label(service["completed_on"])
            lines.append({
                "description": f"{service['service_name']} — completed {completed}" if completed else service["service_name"],
                "service": service["service_name"], "amount": amount,
                "engagement_id": engagement_id, "completion_key": service["completed_on"],
            })
        else:
            description = item.get("description")
            if not isinstance(description, str) or not 1 <= len(description.strip()) <= 200 or any(ord(c) < 32 for c in description):
                raise ValueError("Describe each extra line in up to 200 characters.")
            description = " ".join(description.split())
            lines.append({"description": description, "service": "", "amount": _line_amount(item.get("amount")),
                          "engagement_id": "", "completion_key": ""})
    return lines


def create_invoice(payload: dict[str, Any]) -> dict[str, Any]:
    """Issues a bill. Lines sum to the subtotal; optional VAT (10%) is added on top."""
    with get_connection() as conn:
        lock_writes(conn, "invoices")
        client = conn.execute("SELECT * FROM clients WHERE id = ? AND deleted_at IS NULL", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        lines = _invoice_lines(conn, client, payload)
        subtotal = sum((line["amount"] for line in lines), Decimal(0))
        vat_rate = VAT_RATE if payload.get("vat") is True else Decimal(0)
        vat_amount = (subtotal * vat_rate / 100).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        total = subtotal + vat_amount
        if total > 100_000_000:
            raise ValueError("The bill total is too large.")
        due = dated(payload.get("dueDate"), today() + timedelta(days=15))
        if due < today():
            raise ValueError("Choose a due date from today onward.")
        prefix = f"INV-{today().year}-"
        latest = conn.execute(
            "SELECT MAX(CAST(substr(id, ?) AS INTEGER)) AS number FROM invoices WHERE id LIKE ?",
            (len(prefix) + 1, prefix + "%"),
        ).fetchone()["number"]
        inv_id = f"{prefix}{(latest or 0) + 1:03d}"
        services = list(dict.fromkeys(line["service"] for line in lines if line["service"]))
        service_name = (", ".join(services) or lines[0]["description"])[:200]
        conn.execute(
            """
            INSERT INTO invoices (id, client_id, client_name, service_name, issued_date, issued_full_date,
                                  due_date, due_full_date, total, paid_amount, balance, status,
                                  subtotal, vat_rate, vat_amount)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'Unpaid', ?, ?, ?)
            """,
            (inv_id, client["id"], client["company_name"], service_name, today().strftime("%d %b"), full_date(),
             due.strftime("%d %b"), full_date(due), total, total, subtotal, vat_rate, vat_amount),
        )
        for position, line in enumerate(lines, 1):
            conn.execute(
                """
                INSERT INTO invoice_lines (id, invoice_id, position, description, amount, engagement_id, completion_key)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (f"LIN-{uuid4().hex}", inv_id, position, line["description"], line["amount"],
                 line["engagement_id"], line["completion_key"]),
            )
        _record_activity(conn, payload["actor"], f"issued invoice {inv_id}", client["company_name"], client["id"])
        _alert_invoice(conn, client["id"], inv_id, total, due)
        return {"id": inv_id, "total": float(total)}


def _alert_invoice(conn, client_id, number, total, due) -> None:
    telegram_alerts.company(conn, client_id, "invoice_issued", "/portal/invoices", invoice=number, amount=f"${total:,.2f}", due=full_date(due))


def issue_invoice(invoice_id: str, payload: dict[str, Any]) -> str | None:
    """Turns a reviewed draft into an unpaid invoice with the next invoice number."""
    with get_connection() as conn:
        lock_writes(conn, "invoices")
        inv = conn.execute(
            "SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (invoice_id,)
        ).fetchone()
        if not inv:
            return None
        if inv["status"] != "Draft":
            raise ValueError("This invoice was already issued.")
        try:
            total = cents(payload.get("total")) / 100
        except ValueError:
            raise ValueError("Enter an amount greater than zero.") from None
        due = dated(payload.get("dueDate"), today() + timedelta(days=15))
        if due < today():
            raise ValueError("Choose a due date from today onward.")
        prefix = f"INV-{today().year}-"
        latest = conn.execute(
            "SELECT MAX(CAST(substr(id, ?) AS INTEGER)) AS number FROM invoices WHERE id LIKE ?",
            (len(prefix) + 1, prefix + "%"),
        ).fetchone()["number"]
        number = f"{prefix}{(latest or 0) + 1:03d}"
        conn.execute(
            """
            UPDATE invoices
            SET id = ?, issued_date = ?, issued_full_date = ?, due_date = ?, due_full_date = ?,
                total = ?, paid_amount = 0, balance = ?, status = 'Unpaid'
            WHERE id = ?
            """,
            (number, today().strftime("%d %b"), full_date(), due.strftime("%d %b"), full_date(due),
             total, total, invoice_id),
        )
        _record_activity(conn, payload["actor"], f"issued invoice {number}", inv["client_name"], inv["client_id"])
        _alert_invoice(conn, inv["client_id"], number, total, due)
        return number


def record_payment(invoice_id: str, payload: dict[str, Any], *, client_id: str | None = None, user_id: str = "") -> dict[str, Any] | None:
    with get_connection() as conn:
        lock_writes(conn, "invoices")
        inv = conn.execute("SELECT * FROM invoices WHERE id = ? AND deleted_at IS NULL", (invoice_id,)).fetchone()
        if not inv or (client_id is not None and inv["client_id"] != client_id):
            return None
        if inv["status"] == "Draft":
            raise ValueError("Issue this draft invoice before recording a payment.")
        payment_type = payload.get("paymentType") or ""
        if payment_type not in ("", "Full", "Partial") or (client_id is not None and payment_type not in ("Full", "Partial")):
            raise ValueError("Choose a full or partial payment.")
        request_id = payload.get("requestId", "") if client_id is not None else ""
        if not isinstance(request_id, str) or (request_id and (not re.fullmatch(r"[A-Za-z0-9_-]{16,80}", request_id) or not user_id)):
            raise ValueError("The payment request is invalid. Reopen the payment form.")
        if client_id is not None and payment_type == "Partial" and not request_id:
            raise ValueError("A partial preview payment needs a request ID. Reopen the payment form.")
        if request_id:
            previous = conn.execute("SELECT * FROM payments WHERE recorded_by = ? AND portal_request_id = ?", (user_id, request_id)).fetchone()
            if previous:
                if previous["invoice_id"] != invoice_id or previous["payment_type"] != (payment_type or "Full") or (payment_type == "Partial" and cents(payload.get("amount")) != round(previous["amount"] * 100)):
                    raise ValueError("This payment request was already used for a different payment.")
                return {"id": invoice_id}
        available = round(inv["balance"] * 100)
        if available <= 0:
            if client_id is not None:
                # Retried or concurrent preview clicks must not add a second payment.
                return {"id": inv["id"]}
            raise ValueError("This invoice is already paid in full.")
        # A full payment settles the balance; a partial payment must leave some of it open.
        amount = available if payment_type == "Full" else cents(payload.get("amount"))
        if amount > available:
            raise ValueError("The payment exceeds the outstanding balance.")
        if payment_type == "Partial" and amount == available:
            raise ValueError("A partial payment must be less than the balance. Choose Full payment to settle it.")
        payment_type = payment_type or ("Full" if amount == available else "Partial")
        paid_on = dated(payload.get("date"), today())
        if paid_on > today():
            raise ValueError("The payment date cannot be in the future.")
        applied = amount / 100
        next_paid = (round(inv["paid_amount"] * 100) + amount) / 100
        next_balance = (available - amount) / 100
        next_status = "Paid" if next_balance == 0 else "Partial"
        pay_id = f"PAY-{uuid4().hex}"
        ref = f"REF-{int(time.time()) % 90000 + 10000}"

        conn.execute(
            "INSERT INTO payments (id, invoice_id, date, amount, method, reference, payment_type, is_preview, portal_request_id, recorded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (pay_id, invoice_id, full_date(paid_on), applied, payload.get("method") or "ABA Bank Transfer", ref, payment_type, int(client_id is not None), request_id, user_id if client_id is not None else ""),
        )
        conn.execute(
            "UPDATE invoices SET paid_amount = ?, balance = ?, status = ? WHERE id = ?",
            (next_paid, next_balance, next_status, invoice_id),
        )
        _record_activity(
            conn,
            payload["actor"],
            f"recorded a ${applied:,.2f} {payment_type.lower()} {'preview ' if client_id is not None else ''}payment",
            inv["client_name"],
            inv["client_id"],
        )
        if client_id is None:
            telegram_alerts.company(conn, inv["client_id"], "payment_received", "/portal/invoices", amount=f"${applied:,.2f}", invoice=invoice_id)
        else:
            telegram_alerts.staff(conn, "billingManage", client_id, "preview_payment", f"/billing?record={invoice_id}",
                                  amount=f"${applied:,.2f}", invoice=invoice_id, client=inv["client_name"])
        updated = conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
        pays = conn.execute("SELECT * FROM payments WHERE invoice_id = ? ORDER BY created_seq DESC", (invoice_id,)).fetchall()
        return {
            "id": updated["id"],
            "clientId": updated["client_id"],
            "clientName": updated["client_name"],
            "serviceName": updated["service_name"],
            "issuedDate": updated["issued_date"],
            "issuedFullDate": updated["issued_full_date"],
            "dueDate": updated["due_date"],
            "dueFullDate": updated["due_full_date"],
            "total": float(updated["total"]),
            "paidAmount": float(updated["paid_amount"]),
            "balance": float(updated["balance"]),
            "status": updated["status"],
            "payments": [
                {
                    "id": p["id"],
                    "date": p["date"],
                    "amount": float(p["amount"]),
                    "method": p["method"],
                    "reference": p["reference"],
                }
                for p in pays
            ],
        }


def _oldest_due_first(inv) -> tuple:
    # Matches the Billing page: earliest due date first, undated last, then invoice number.
    return (parse_date(inv["due_full_date"]) or date.max, inv["id"])


def record_client_payment(client_id: str, payload: dict[str, Any]) -> list[str] | None:
    """Record one payment across a company's open invoices, oldest due date first.

    Issued invoices are never merged or rewritten: each invoice the money reaches gets its own
    payment row, and the rows share one reference and batch ID so they read as one payment.
    """
    ids = payload.get("invoiceIds")
    if not isinstance(ids, list) or len(ids) < 2 or len(ids) > 200 or not all(isinstance(item, str) for item in ids) or len(set(ids)) != len(ids):
        raise ValueError("Choose the open invoices to pay.")
    payment_type = payload.get("paymentType")
    if payment_type not in ("Full", "Partial"):
        raise ValueError("Choose a full or partial payment.")
    paid_on = dated(payload.get("date"), today())
    if paid_on > today():
        raise ValueError("The payment date cannot be in the future.")
    with get_connection() as conn:
        lock_writes(conn, "invoices")
        marks = ", ".join("?" for _ in ids)
        rows = conn.execute(
            f"SELECT * FROM invoices WHERE client_id = ? AND deleted_at IS NULL AND id IN ({marks})", (client_id, *ids),
        ).fetchall()
        if len(rows) != len(ids):
            return None
        if any(inv["status"] == "Draft" or round(inv["balance"] * 100) <= 0 for inv in rows):
            raise ValueError("These invoices changed since you opened them. Reopen the combined invoice.")
        rows = sorted(rows, key=_oldest_due_first)
        available = sum(round(inv["balance"] * 100) for inv in rows)
        amount = available if payment_type == "Full" else cents(payload.get("amount"))
        if amount > available:
            raise ValueError("The payment exceeds the outstanding balance.")
        if payment_type == "Partial" and amount == available:
            raise ValueError("A partial payment must be less than the balance. Choose Full payment to settle it.")
        method = payload.get("method") or "ABA Bank Transfer"
        reference = f"REF-{int(time.time()) % 90000 + 10000}"
        batch = f"BATCH-{uuid4().hex}"
        remaining, paid = amount, []
        for inv in rows:
            if remaining <= 0:
                break
            balance = round(inv["balance"] * 100)
            applied = min(balance, remaining)
            remaining -= applied
            conn.execute(
                "INSERT INTO payments (id, invoice_id, date, amount, method, reference, payment_type, batch_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (f"PAY-{uuid4().hex}", inv["id"], full_date(paid_on), applied / 100, method, reference,
                 "Full" if applied == balance else "Partial", batch),
            )
            conn.execute(
                "UPDATE invoices SET paid_amount = ?, balance = ?, status = ? WHERE id = ?",
                ((round(inv["paid_amount"] * 100) + applied) / 100, (balance - applied) / 100,
                 "Paid" if applied == balance else "Partial", inv["id"]),
            )
            paid.append(inv["id"])
        _record_activity(
            conn, payload["actor"],
            f"recorded a ${amount / 100:,.2f} {payment_type.lower()} payment across {len(paid)} invoices",
            rows[0]["client_name"], client_id,
        )
        telegram_alerts.company(conn, client_id, "payment_received", "/portal/invoices", amount=f"${amount / 100:,.2f}", invoice=", ".join(paid))
        return paid


def record_signed_documents(actor: str, records: list[tuple]) -> None:
    """Note in History each invoice and receipt someone signed as a PDF."""
    with get_connection() as conn:
        for invoice, payment, _ in records:
            _record_activity(conn, actor, "signed a payment receipt PDF" if payment else "signed an invoice PDF",
                             payment["receiptNumber"] if payment else invoice["id"], invoice["clientId"])


def create_invitation(payload: dict[str, Any]) -> dict[str, Any]:
    with get_connection() as conn:
        lock_writes(conn, "users")
        name = (payload.get("name") or "").strip()
        email = (payload.get("email") or "").strip().lower()
        if not name or "@" not in email:
            raise ValueError("Enter a name and a work email address.")
        taken = conn.execute("SELECT deleted_at FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if taken:
            raise ValueError("This email belongs to a deleted account. Use a different email address."
                             if taken["deleted_at"] else "A workspace member already uses this email address.")
        role = access.normalize_role(payload.get("role"))
        if role not in access.ROLE_PERMISSIONS:
            raise ValueError("Select a valid access role.")
        customer_client_id = payload.get("customerClientId", "")
        if role == access.USER and not conn.execute("SELECT 1 FROM clients WHERE id = ? AND deleted_at IS NULL", (customer_client_id,)).fetchone():
            raise ValueError("Select the client company for this customer account.")
        if role != access.USER and conn.execute("""
            SELECT 1 FROM users WHERE name = ? AND role NOT IN ('Customer', 'User')
        """, (name,)).fetchone():
            raise ValueError("A staff account already uses this name. Enter a distinct staff name.")
        uid = f"USR-{uuid4().hex}"
        conn.execute(
            "INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (uid, _initials(name), name, email, "Client Portal" if role == access.USER else payload.get("department") or "Client Services",
             role, "Invited", "" if role == access.USER else payload.get("assignedClients", ""), "Awaiting acceptance", ""),
        )
        if role == access.USER:
            conn.execute("INSERT INTO portal_memberships (user_id, client_id) VALUES (?, ?)", (uid, customer_client_id))
            from . import primary_contacts  # it imports this module
            primary_contacts.link_new_login(conn, customer_client_id, uid, name, email)
        _record_activity(conn, payload["actor"], "created a workspace invitation for", name)
        token = _make_invitation(conn, uid)
        return {"user": _row_to_user(conn.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()), "token": token}


def _make_invitation(conn, user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute(
        """
        INSERT INTO invitations (user_id, token_hash, expires_at) VALUES (?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, expires_at = excluded.expires_at
        """,
        (user_id, _token_hash(token), int(time.time()) + 7 * 86400),
    )
    return token


def renew_invitation(user_id: str) -> str:
    with get_connection() as conn:
        lock_writes(conn, "users")
        user = conn.execute("SELECT status FROM users WHERE id = ?", (user_id,)).fetchone()
        if not user or user["status"] != "Invited":
            raise ValueError("This member has no pending invitation.")
        return _make_invitation(conn, user_id)


def accept_invitation(token: str, password: str, previous_session: str) -> tuple | two_step.Step:
    if not 8 <= len(password) <= 256:
        raise ValueError("Use a password with 8 to 256 characters.")
    password_hash = hash_password(password)
    with get_connection() as conn:
        lock_writes(conn, "users")
        user = conn.execute("""
            SELECT u.* FROM invitations i JOIN users u ON u.id = i.user_id
            WHERE i.token_hash = ? AND i.expires_at > ? AND u.status = 'Invited'
        """, (_token_hash(token), int(time.time()))).fetchone()
        if not user:
            raise ValueError("This invitation is invalid or has expired.")
        conn.execute("UPDATE users SET password_hash = ?, status = 'Active', last_login = '' WHERE id = ?",
                     (password_hash, user["id"]))
        conn.execute("DELETE FROM invitations WHERE user_id = ?", (user["id"],))
        return two_step.begin(conn, user, "password") or _signed_in(conn, user["id"], previous_session)


def authenticate_user(email: str, password: str, previous_session: str, telegram: dict | None = None) -> tuple | two_step.Step | None:
    """`_signed_in`'s answer, None for a wrong password, or what two-step sign-in still needs.

    `telegram` is the Telegram account to link once they are signed in (telegram_app.link).
    """
    if not email or not 1 <= len(password) <= 256:
        return None
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE lower(email) = ? AND status = 'Active'",
                           (email.strip().lower(),)).fetchone()
        if not row or not _valid_password(password, row["password_hash"]):
            return None
        stored = row["password_hash"]
        if ":" not in stored:
            stored = hash_password(password)
        # Nothing may have changed while the password was checked, two-step sign-in included.
        updated = conn.execute("""
            UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ? AND email = ? AND status = 'Active'
        """, (stored, row["id"], row["password_hash"], row["email"]))
        if not updated.rowcount:
            return None
        return two_step.begin(conn, row, "link" if telegram else "password", telegram) or _signed_in(conn, row["id"], previous_session)


def _signed_in(conn, user_id: str, previous_session: str) -> tuple:
    """Open a session: (user, its token, how many seconds it lasts)."""
    token = secrets.token_urlsafe(32)
    timestamp = int(time.time())
    # Writing to users first makes this wait for a change of session_settings under way (save_session_settings).
    user = _row_to_user(conn.execute("UPDATE users SET last_login = ? WHERE id = ? RETURNING *",
                                     (datetime.now(TZ).strftime("%d %b %Y, %H:%M"), user_id)).fetchone())
    seconds = 3600 * _session_hours(conn)["clientHours" if user["role"] == access.USER else "staffHours"]
    conn.execute("DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?", (timestamp, _token_hash(previous_session)))
    conn.execute("INSERT INTO sessions VALUES (?, ?, ?)", (_token_hash(token), user_id, timestamp + seconds))
    return user, token, seconds


def _session_hours(conn) -> dict[str, int]:
    row = conn.execute("SELECT staff_hours, client_hours FROM session_settings WHERE singleton").fetchone()
    return {"staffHours": row["staff_hours"], "clientHours": row["client_hours"]}


def session_settings() -> dict[str, int]:
    """How many hours staff and clients stay signed in, counted from their sign-in."""
    with get_connection(snapshot=True) as conn:
        return _session_hours(conn)


def save_session_settings(payload: dict[str, Any], actor: str) -> dict[str, int]:
    """Change how long sign-ins last.

    Nobody signed in now keeps more time than that, so a shorter one counts for them too. A longer one starts at
    their next sign-in: their browser drops the session cookie at the time it was given.
    """
    hours = {key: payload.get(key) for key in ("staffHours", "clientHours")}
    if any(type(value) is not int or value not in SESSION_HOURS for value in hours.values()):
        raise ValueError("Choose how long a sign-in lasts.")
    with get_connection() as conn:
        lock_writes(conn, "users")
        if hours == _session_hours(conn):
            return hours
        conn.execute("UPDATE session_settings SET staff_hours = ?, client_hours = ? WHERE singleton",
                     (hours["staffHours"], hours["clientHours"]))
        staff_end, client_end = (int(time.time()) + 3600 * hours[key] for key in ("staffHours", "clientHours"))
        conn.execute("""
            UPDATE sessions s SET expires_at = LEAST(s.expires_at, CASE WHEN u.role IN ('Customer', 'User') THEN ? ELSE ? END)
            FROM users u WHERE u.id = s.user_id
        """, (client_end, staff_end))
        _record_activity(conn, actor, "changed sign-in expiry to",
                         f"{_duration(hours['staffHours'])} for staff, {_duration(hours['clientHours'])} for clients")
    return hours


def _duration(hours: int) -> str:
    count, unit = (hours, "hour") if hours % 24 else (hours // 24, "day")
    return f"{count} {unit}{'' if count == 1 else 's'}"


def end_sessions(conn, user_id: str, keep: str = "") -> None:
    """Sign someone out everywhere, except in the session whose token is `keep`. A sign-in still waiting for its
    code (crm/two_step.py) ends too."""
    conn.execute("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", (user_id, _token_hash(keep)))
    conn.execute("DELETE FROM two_step_challenges WHERE user_id = ?", (user_id,))


PROFILE_FIELDS = {
    "fullName": ("full_name", 160),
    "jobTitle": ("job_title", 120),
    "organization": ("organization", 160),
    "contactEmail": ("contact_email", 254),
    "streetAddress": ("street_address", 200),
    "city": ("city", 100),
    "province": ("province", 100),
    "postalCode": ("postal_code", 24),
    "country": ("country", 100),
}
# What an Administrator fills in for someone in User accounts, beside their name and sign-in email.
ACCOUNT_DETAILS = ("displayName", "phone", "language", "theme", *(key for key in PROFILE_FIELDS if key != "fullName"))
ACCOUNT_NAME_LENGTH = 120


def _save_photo(conn, user_id: str, data: str) -> None:
    """Set someone's profile picture, or remove it when `data` is empty."""
    if data:
        conn.execute("""
            INSERT INTO user_profile_photos (user_id, image_data) VALUES (?, ?)
            ON CONFLICT (user_id) DO UPDATE SET image_data = excluded.image_data
        """, (user_id, photos.process(data)))
    else:
        conn.execute("DELETE FROM user_profile_photos WHERE user_id = ?", (user_id,))


def _confirm_password(user, password: str) -> None:
    if not 1 <= len(password) <= 256 or not _valid_password(password, user["password_hash"]):
        raise ValueError("Check your current password.")


def update_client_logo(client_id: str, data: str, actor: str) -> bool:
    """Set or remove a client's logo and note it in the activity log."""
    with get_connection() as conn:
        client = conn.execute(
            "SELECT company_name FROM clients WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (client_id,)
        ).fetchone()
        if not client:
            return False
        photos.save_logo(conn, client_id, data)
        _record_activity(conn, actor, "updated the company logo" if data else "removed the company logo",
                         client["company_name"], client_id)
        return True


def _settings(conn, user_id, name):
    row = conn.execute("SELECT * FROM user_settings WHERE user_id = ?", (user_id,)).fetchone()
    profile = conn.execute("SELECT * FROM user_profile_details WHERE user_id = ?", (user_id,)).fetchone()
    settings = {
        "displayName": (row["display_name"] if row else "") or name,
        "phone": row["phone"] if row else "",
        "language": row["language"] if row else "",
        "theme": row["theme"] if row else "system",
    }
    settings.update({key: (profile[column] if profile else "") for key, (column, _) in PROFILE_FIELDS.items()})
    settings["fullName"] = settings["fullName"] or name
    return settings


def _check_details(settings, changed) -> None:
    """Refuse changed profile details that are too long, hold control characters, or are not a choice we offer."""
    name = settings["displayName"]
    if "displayName" in changed and (not 1 <= len(name) <= 100 or any(ord(char) < 32 for char in name)):
        raise ValueError("Enter a display name of up to 100 characters.")
    if settings["language"] not in {"", "en", "km", "zh-CN"} or settings["theme"] not in {"system", "light", "dark"}:
        raise ValueError("Choose a supported language and appearance.")
    for key in changed & PROFILE_FIELDS.keys():
        value = settings[key]
        if len(value) > PROFILE_FIELDS[key][1] or any(ord(char) < 32 for char in value):
            raise ValueError("Check the length and format of your profile details.")
    if "contactEmail" in changed and settings["contactEmail"] and not _valid_account_email(settings["contactEmail"]):
        raise ValueError("Enter a valid contact email address.")
    if len(settings["phone"]) > 40 or any(ord(char) < 32 for char in settings["phone"]):
        raise ValueError("Enter a phone number of up to 40 characters.")


def _save_settings(conn, user_id, settings, *, profile: bool) -> None:
    conn.execute("""
        INSERT INTO user_settings (user_id, display_name, phone, language, theme) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (user_id) DO UPDATE SET display_name = excluded.display_name,
            phone = excluded.phone, language = excluded.language, theme = excluded.theme
    """, (user_id, settings["displayName"], settings["phone"], settings["language"], settings["theme"]))
    if profile:
        columns = [column for column, _ in PROFILE_FIELDS.values()]
        conn.execute(f"""
            INSERT INTO user_profile_details (user_id, {", ".join(columns)}) VALUES (?, {", ".join("?" for _ in columns)})
            ON CONFLICT (user_id) DO UPDATE SET {", ".join(f"{column} = excluded.{column}" for column in columns)}
        """, (user_id, *(settings[key] for key in PROFILE_FIELDS)))


def user_with_settings(user):
    with get_connection() as conn:
        settings = _settings(conn, user["id"], user["name"])
        photo = conn.execute("SELECT image_data FROM user_profile_photos WHERE user_id = ?", (user["id"],)).fetchone()
        two_step_on = two_step.enabled(conn, user["id"])
    settings["profilePhoto"] = f"data:image/webp;base64,{photo['image_data']}" if photo else ""
    return {**user, "settings": settings, "initials": _initials(settings["displayName"]), "twoStep": two_step_on}


def update_own_settings(token: str, changes: dict) -> dict | None:
    fields = {"displayName", "phone", "language", "theme", "email", "currentPassword", "newPassword", "profilePhoto"} | PROFILE_FIELDS.keys()
    with get_connection() as conn:
        lock_writes(conn, "users")
        user = session_account(conn, token)
        if not user:
            return None
        if not changes or changes.keys() - fields or not all(isinstance(value, str) for value in changes.values()):
            raise ValueError("Invalid account settings.")
        if "profilePhoto" in changes:
            _save_photo(conn, user["id"], changes["profilePhoto"])
            if len(changes) == 1:
                return _row_to_user(user)
        settings = _settings(conn, user["id"], user["name"])
        settings.update({key: changes[key].strip() for key in settings if key in changes})
        _check_details(settings, changes.keys())
        if "fullName" in changes and not settings["fullName"]:
            raise ValueError("Enter your full name.")
        email = changes["email"].strip().lower() if "email" in changes else user["email"]
        password_change = "newPassword" in changes
        if email != user["email"] or password_change:
            _confirm_password(user, changes.get("currentPassword", ""))
            if email != user["email"]:
                if not _valid_account_email(email):
                    raise ValueError("Enter a valid email address.")
                if conn.execute("SELECT 1 FROM users WHERE lower(email) = ? AND id <> ?", (email, user["id"])).fetchone():
                    raise ValueError("A workspace member already uses this email address.")
            stored = user["password_hash"]
            if password_change:
                if not 8 <= len(changes["newPassword"]) <= 256:
                    raise ValueError("Use a password with 8 to 256 characters.")
                stored = hash_password(changes["newPassword"])
            conn.execute("UPDATE users SET email = ?, password_hash = ? WHERE id = ?", (email, stored, user["id"]))
            end_sessions(conn, user["id"], keep=token)
        _save_settings(conn, user["id"], settings, profile=bool(changes.keys() & PROFILE_FIELDS.keys()))
        return {**_row_to_user(user), "email": email}


def _valid_account_email(value: str) -> bool:
    return len(value) <= 254 and bool(re.fullmatch(r"[^@\s\x00-\x1f]+@[^@\s\x00-\x1f]+", value))


def session_account(conn, token: str):
    """The account signed in with this session token and when that ends (`expires_at`), or None."""
    return conn.execute("""
        SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'Active'
    """, (_token_hash(token), int(time.time()))).fetchone()


def session_user(token: str) -> dict[str, Any] | None:
    if not token:
        return None
    with get_connection() as conn:
        row = session_account(conn, token)
        return _row_to_user(row) if row else None


def delete_session(token: str) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))


def create_reservation(payload: dict[str, Any]) -> dict[str, Any]:
    full_name = (payload.get("fullName") or f"{payload.get('firstName', '')} {payload.get('lastName', '')}").strip()
    email = (payload.get("email") or payload.get("resEmail") or "").strip()
    phone = (payload.get("phoneNumber") or "").strip()
    service_interest = (payload.get("serviceInterest") or "Monthly Tax Compliance").strip()
    company_name = (payload.get("companyName") or "").strip()
    if not full_name or "@" not in email or not phone or not company_name:
        raise ValueError("Enter your name, email address, phone number, and company name.")

    profession = (payload.get("profession") or "Not specified").strip()
    message = (payload.get("message") or "").strip()
    # Optional, and only what the visitor typed: staff see it, but it never links a chat to the contact.
    telegram_username = (payload.get("telegramUsername") or "").strip().removeprefix("@")
    if telegram_username and not USERNAME_PATTERN.fullmatch(telegram_username):
        raise ValueError("Enter a valid Telegram username.")
    if any(len(value) > 255 for value in (full_name, email, phone, company_name, profession, service_interest)) or len(message) > 4000:
        raise ValueError("Shorten your answers and send the form again.")
    # The form's language, so updates to this person can start in it.
    language = payload.get("language") if payload.get("language") in ("en", "km", "zh-CN") else ""
    ref_num = uuid4().hex[:10].upper()
    res_id = f"VSP-{ref_num}"

    with get_connection() as conn:
        lock_writes(conn, "clients")
        default_owner = conn.execute(
            "SELECT name FROM users WHERE role = 'Administrator' AND status = 'Active' ORDER BY created_seq LIMIT 1"
        ).fetchone()
        owner = default_owner["name"] if default_owner else ""
        created_client = create_client(
            {
                "companyName": company_name,
                "businessType": profession if profession != "Not specified" else "Consultation Lead",
                "contactPerson": full_name,
                "phone": phone,
                "email": email,
                "primaryService": service_interest,
                "status": "Pending",
                "assignedManager": owner,
                "notes": f"Portal Reservation ({res_id}): {message or service_interest}",
                "actor": full_name,
            },
            conn,
        )
        conn.execute(
            """INSERT INTO reservations (id, full_name, email, phone_number, company_name, profession,
               service_interest, message, client_id, created_at, language, telegram_username)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (res_id, full_name, email, phone, company_name, profession, service_interest,
             message, created_client["id"], full_date(), language, telegram_username),
        )
        create_communication(
            {
                "clientId": created_client["id"],
                "channel": "Portal Reservation",
                "summary": f"Consultation reservation: {service_interest}",
                "meetingNotes": message or f"Submitted consultation reservation ({res_id}) via portal.",
                "pendingRequest": f"Schedule consultation for {service_interest}",
                "employee": owner or full_name,
                "followUpDate": (today() + timedelta(days=1)).isoformat(),
                "statusType": "followup",
                "reminderEnabled": bool(owner),
            },
            conn,
        )

        telegram_alerts.staff(conn, "reservationsManage", created_client["id"], "consultation", f"/reservations?record={res_id}",
                              client=company_name, name=full_name, service=service_interest)
        return _reservation_row(_reservations(conn, "r.id = ?", (res_id,))[0])


def _reservation_row(row):
    return {
        "id": row["id"],
        "referenceId": f"#{row['id']}",
        "fullName": row["full_name"],
        "email": row["email"],
        "phoneNumber": row["phone_number"],
        "telegramUsername": row["telegram_username"],
        "companyName": row["company_name"],
        "profession": row["profession"],
        "serviceInterest": row["service_interest"],
        "message": row["message"],
        "clientId": row["client_id"],
        "createdAt": row["created_at"],
        "status": row["status"] or "New",
        "appointmentDate": row["appointment_date"] or "",
        "notes": row["notes"] or "",
        "language": row["language"] or "",
        # The latest update sent to the person (consultation_messages), or None.
        "lastMessage": {
            "channel": row["last_message_channel"], "status": row["last_message_status"], "createdAt": row["last_message_at"],
        } if row["last_message_channel"] else None,
    }


def _reservations(conn, condition="", params=()):
    where = f"WHERE {condition}" if condition else ""
    return conn.execute(f"""
        SELECT r.*, u.status, u.appointment_date, u.notes,
               m.channel AS last_message_channel, m.status AS last_message_status, m.created_at AS last_message_at
        FROM reservations r
        LEFT JOIN reservation_updates u ON u.reservation_id = r.id
        LEFT JOIN LATERAL (
            SELECT channel, status, created_at FROM reservation_messages
            WHERE reservation_id = r.id ORDER BY created_seq DESC LIMIT 1
        ) m ON TRUE
        {where} ORDER BY r.created_seq DESC
    """, params).fetchall()


def list_reservations() -> list[dict[str, Any]]:
    with get_connection() as conn:
        return [_reservation_row(row) for row in _reservations(conn)]


def company_admin(conn, client_id: str):
    """The company admin: the portal login linked to the company's primary contact, or None.

    Only the stored link counts (``client_contacts.portal_user_id`` on the row that
    ``clients.primary_contact_id`` names), never a matching name or email: portal users can
    change their own sign-in email. Returns the account's ``id``, ``name`` and ``status``.
    """
    return conn.execute("""
        SELECT u.id, u.name, u.status FROM clients c
        JOIN client_contacts k ON k.id = c.primary_contact_id AND k.deleted_at IS NULL
        JOIN users u ON u.id = k.portal_user_id AND u.deleted_at IS NULL
        JOIN portal_memberships m ON m.user_id = u.id AND m.client_id = c.id
        WHERE c.id = ? AND c.deleted_at IS NULL
    """, (client_id,)).fetchone()


def is_company_admin(client_id: str, user_id: str) -> bool:
    with get_connection() as conn:
        admin = company_admin(conn, client_id)
        return bool(admin) and admin["id"] == user_id


def customer_client_id(user_id: str) -> str:
    with get_connection() as conn:
        row = conn.execute("""
            SELECT m.client_id FROM portal_memberships m JOIN clients c ON c.id = m.client_id
            WHERE m.user_id = ? AND c.deleted_at IS NULL
        """, (user_id,)).fetchone()
        return row["client_id"] if row else ""


def list_customer_files(client_id: str, user_id: str = "") -> list[dict[str, Any]]:
    """Every file the company's portal users uploaded (see ``customer_files``)."""
    with get_connection(snapshot=True) as conn:
        return customer_files(conn, client_id, user_id)


def customer_files(conn, client_id: str, user_id: str = "") -> list[dict[str, Any]]:
    """Every file the company's portal users uploaded: checklist documents and message attachments.

    A checklist file counts while it is still the customer's upload. Rows saved before
    ``customer_uploaded_at`` existed (NULL) are matched by the uploader's name.
    ``canDelete``: a checklist upload until staff review it; a message file for its sender.
    Staff see the same list as **Sent by the client** in the company's folder in Files.
    """
    members = [row["name"] for row in conn.execute("""
        SELECT u.name FROM portal_memberships m JOIN users u ON u.id = m.user_id WHERE m.client_id = ?
    """, (client_id,))]
    files = []
    for row in conn.execute("""
        SELECT d.id, d.document_name, d.service_name, d.file_name, d.file_size, d.status,
               d.received_date, d.uploaded_by, d.customer_uploaded_at,
               COALESCE(f.byte_size, octet_length(f.content)) AS bytes,
               s.document_id IS NOT NULL AS awaiting_review
        FROM documents d JOIN document_files f ON f.document_id = d.id
        LEFT JOIN document_submissions s ON s.document_id = d.id
        WHERE d.client_id = ? AND d.file_name <> '' AND d.deleted_at IS NULL
          AND (d.customer_uploaded_at <> '' OR (d.customer_uploaded_at IS NULL AND d.uploaded_by = ANY(?)))
    """, (client_id, members)):
        files.append({
            "id": row["id"], "kind": "document", "fileName": row["file_name"], "fileSize": row["file_size"],
            "bytes": int(row["bytes"] or 0),
            "title": row["document_name"], "serviceName": row["service_name"], "status": row["status"],
            "uploadedBy": row["uploaded_by"],
            "uploadedAt": row["customer_uploaded_at"] or (row["received_date"] if row["received_date"] != "—" else ""),
            "canDelete": bool(row["awaiting_review"] and row["status"] == "Pending" and row["customer_uploaded_at"]),
        })
    for row in conn.execute("""
        SELECT m.id, m.file_name, COALESCE(m.file_bytes, octet_length(m.file_content)) AS size,
               m.sender_name, m.created_at, m.sender_user_id
        FROM chat_messages m JOIN chat_threads t ON t.id = m.thread_id
        WHERE t.client_id = ? AND m.sender_type = 'customer' AND m.file_name <> '' AND (m.file_content IS NOT NULL OR m.file_key <> '')
          AND m.deleted_at IS NULL
    """, (client_id,)):
        files.append({
            "id": row["id"], "kind": "message", "fileName": row["file_name"], "fileSize": _file_size(row["size"]),
            "bytes": int(row["size"] or 0),
            "title": "", "serviceName": "", "status": "", "uploadedBy": row["sender_name"],
            "uploadedAt": row["created_at"],
            "canDelete": bool(user_id) and row["sender_user_id"] == user_id,
        })
    files.sort(key=lambda item: _upload_sort_key(item["uploadedAt"]), reverse=True)
    return files


def _upload_sort_key(value: str) -> str:
    parsed = parse_date(value) if value and "T" not in value else None
    return parsed.isoformat() if parsed else value or ""


def get_customer_file(client_id: str, kind: str, file_id: str) -> dict[str, str] | None:
    if not any(item["kind"] == kind and item["id"] == file_id for item in list_customer_files(client_id)):
        return None
    with get_connection() as conn:
        if kind == "document":
            row = conn.execute("""
                SELECT d.file_name, f.content, f.storage_key AS file_key FROM documents d
                JOIN document_files f ON f.document_id = d.id
                WHERE d.id = ? AND d.client_id = ?
            """, (file_id, client_id)).fetchone()
            content = row and row["content"]
        else:
            row = conn.execute("""
                SELECT m.file_name, m.file_content, m.file_key FROM chat_messages m JOIN chat_threads t ON t.id = m.thread_id
                WHERE m.id = ? AND t.client_id = ? AND m.sender_type = 'customer'
            """, (file_id, client_id)).fetchone()
            content = row and row["file_content"]
        return files.body(row["file_name"], row["file_key"], content) if row else None


def get_customer_workspace(user: dict[str, Any]) -> dict[str, Any]:
    result = {key: [] for key in ("clients", "engagements", "documents", "tasks", "communications", "invoices", "users", "activities", "reservations", "serviceRequests")}
    # Admin: the login of the company's primary contact; they manage colleagues and company details.
    user["companyRole"] = "User"
    result["user"] = user
    result["services"] = []
    with get_connection(snapshot=True) as conn:
        company = conn.execute("""
            SELECT c.* FROM portal_memberships m
            JOIN clients c ON c.id = m.client_id WHERE m.user_id = ? AND c.deleted_at IS NULL
        """, (user["id"],)).fetchone()
        if not company:
            return result
        client_id = company["id"]
        logo = photos.url("clients", client_id, photos.client_versions(conn).get(client_id))
        result["clients"] = [{"id": client_id, "code": company["code"], "companyName": company["company_name"], "logo": logo}]
        admin = company_admin(conn, client_id)
        if admin and admin["id"] == user["id"]:
            user["companyRole"] = "Admin"
        # The company's own details for portal Settings, and its change request waiting for staff (or the last answer).
        # adminName: who to ask for changes; empty while the company has no admin who can sign in.
        result["company"] = {**profile_requests.company_profile(company), "logo": logo,
                             "adminName": admin["name"] if admin and admin["status"] != "Inactive" else ""}
        request = profile_requests.latest(conn, client_id)
        result["profileRequest"] = request and {
            key: request[key] for key in ("id", "changes", "status", "requestedBy", "requestedAt", "decidedAt", "response")
        }
        engagement_fields = ("id", "clientId", "clientName", "serviceId", "serviceName", "serviceShort", "cycleLabel", "contractStart", "contractEnd", "status", "progress")
        engagements = _engagements(conn, client_id)
        result["engagements"] = [{key: record[key] for key in engagement_fields} for record in engagements]
        requirements = {}
        generated = {}
        catalog = {service["id"]: service for service in list_services(conn)}
        saved_checklists = {
            row["engagement_id"]: json.loads(row["required_docs"])
            for row in conn.execute("""
                SELECT c.engagement_id, c.required_docs FROM engagement_service_checklists c
                JOIN engagements e ON e.id = c.engagement_id WHERE e.client_id = ?
            """, (client_id,))
        }
        for engagement in engagements:
            service = catalog.get(engagement["serviceId"], {})
            checklist = saved_checklists.get(engagement["id"], service.get("requiredDocs", []))
            for index, label in enumerate(checklist):
                for service_name in {engagement["serviceName"], engagement["serviceShort"]}:
                    requirements[(service_name, label)] = engagement["serviceName"]
                generated[f"DOC-{engagement['id'].removeprefix('ENG-')}-{index}"] = engagement["id"]
        rows = conn.execute("""
            SELECT d.id, d.service_name, d.document_name, d.due_date, d.received_date, d.status,
                   d.file_name, f.document_id IS NOT NULL AS has_attachment,
                   s.document_id IS NOT NULL AS submitted
            FROM documents d LEFT JOIN document_files f ON f.document_id = d.id
            LEFT JOIN document_submissions s ON s.document_id = d.id
            WHERE d.client_id = ? AND d.deleted_at IS NULL
        """, (client_id,))
        for row in rows:
            service_name = requirements.get((row["service_name"], row["document_name"]))
            if service_name:
                result["documents"].append({
                    "id": row["id"], "clientId": client_id, "clientName": company["company_name"],
                    "engagementId": generated.get(row["id"], ""), "serviceName": service_name,
                    "documentName": row["document_name"], "dueDate": row["due_date"],
                    "receivedDate": row["received_date"], "status": row["status"],
                    "hasAttachment": bool(row["has_attachment"]),
                    "submitted": bool(row["submitted"]) and row["status"] != "Received",
                    "fileName": row["file_name"] if row["submitted"] and row["has_attachment"] else "",
                })
        # The catalog a customer can request from, without internal fees.
        result["services"] = [
            {key: service[key] for key in ("id", "name", "shortName", "code", "cycle", "badgeBg", "badgeText", "requiredDocs")}
            for service in catalog.values()
        ]
        result["serviceRequests"] = [
            {key: record[key] for key in ("id", "serviceId", "serviceName", "note", "status", "requestedAt", "decidedAt", "response", "engagementId")}
            for record in service_requests.list_requests(conn, client_id)
        ]
        result["reservations"] = [
            {key: record[key] for key in ("id", "status", "appointmentDate", "serviceInterest")}
            for row in _reservations(conn, "r.client_id = ?", (client_id,))
            for record in [_reservation_row(row)]
        ]
    return result


def update_reservation(reservation_id: str, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection() as conn:
        lock_writes(conn, "clients")
        rows = _reservations(conn, "r.id = ?", (reservation_id,))
        if not rows:
            return None
        reservation = _reservation_row(rows[0])
        status = payload.get("status", reservation["status"])
        if status not in RESERVATION_STATUSES:
            raise ValueError("Select a valid reservation status.")
        if reservation["status"] == "Converted" and status != "Converted":
            raise ValueError("A converted request stays converted.")
        appointment = _optional_iso_date(payload.get("appointmentDate", reservation["appointmentDate"]))
        if status == "Scheduled" and not appointment:
            raise ValueError("Choose a date for the scheduled consultation.")
        notes = payload.get("notes", reservation["notes"]).strip()
        if len(notes) > 4000:
            raise ValueError("Keep the notes to 4,000 characters or fewer.")
        if (status, appointment, notes) == (reservation["status"], reservation["appointmentDate"], reservation["notes"]):
            return reservation
        client_id = reservation["clientId"]
        if status == "Converted" and reservation["status"] != "Converted":
            if not conn.execute("SELECT 1 FROM clients WHERE id = ?", (client_id,)).fetchone():
                raise ValueError("Link a client to this request before converting it.")
            conn.execute("UPDATE clients SET status = 'Active', last_activity = ? WHERE id = ?", (full_date(), client_id))
        if status in {"Scheduled", "Converted", "Closed"}:
            conn.execute("""
                UPDATE communications SET status = 'Completed', status_type = 'completed', reminder_enabled = 0
                WHERE client_id = ? AND channel = 'Portal Reservation'
            """, (client_id,))
        conn.execute("""
            INSERT INTO reservation_updates (reservation_id, status, appointment_date, notes) VALUES (?, ?, ?, ?)
            ON CONFLICT (reservation_id) DO UPDATE SET status = excluded.status,
                appointment_date = excluded.appointment_date, notes = excluded.notes
        """, (reservation_id, status, appointment, notes))
        _record_activity(conn, payload["actor"], f"updated consultation reservation ({status})", reservation["companyName"], client_id)
        return {**reservation, "status": status, "appointmentDate": appointment, "notes": notes}


def account_details(user_id: str, name: str) -> dict[str, str]:
    """Someone's profile and preferences, for the Administrator editing their account."""
    with get_connection() as conn:
        settings = _settings(conn, user_id, name)
        return {key: settings[key] for key in ACCOUNT_DETAILS}


def _move_staff_work(conn, old: str, new: str) -> None:
    """Carry what names a staff member to their new name: clients they manage, tasks, services and notes.

    Those records point to staff by name, and an Agent sees only the work under theirs. History, messages,
    reports and signatures keep the name of the time. A name two staff accounts share says nothing about
    whose work it is, so that work stays for someone to reassign.
    """
    if conn.execute("SELECT 1 FROM users WHERE name = ? AND role NOT IN ('Customer', 'User')", (old,)).fetchone():
        return
    conn.execute("UPDATE clients SET assigned_manager = ? WHERE assigned_manager = ?", (new, old))
    conn.execute("UPDATE tasks SET assignee = ?, assignee_initials = ? WHERE assignee = ?", (new, _initials(new), old))
    conn.execute("UPDATE communications SET employee = ? WHERE employee = ?", (new, old))
    for row in conn.execute("SELECT id, owner, owners FROM engagements WHERE position(? IN owner) > 0 FOR UPDATE", (old,)).fetchall():
        owners = [new if name == old else name for name in _engagement_owners(row)]
        conn.execute("UPDATE engagements SET owner = ?, owners = ? WHERE id = ?", (", ".join(owners), json.dumps(owners), row["id"]))


def _update_account(conn, user, role: str, updates: dict[str, Any], own_session: str = "") -> None:
    """The person's name, sign-in email, password, picture, profile and preferences.

    Fields sent unchanged change nothing. `own_session` is the token of an Administrator editing their own
    account: as in Settings, a new email or password then needs the current one and ends their other sessions.
    """
    keys = ("name", "email", "profilePhoto", "newPassword", "currentPassword", *ACCOUNT_DETAILS)
    changes = {key: updates[key] for key in keys if key in updates}
    if not all(isinstance(value, str) for value in changes.values()):
        raise ValueError("Invalid account settings.")
    user_id, name, email = user["id"], user["name"], user["email"]
    new_name = " ".join(changes.pop("name", name).split())
    new_email = changes.pop("email", email).strip().lower()
    photo, password = changes.pop("profilePhoto", None), changes.pop("newPassword", "")
    current_password = changes.pop("currentPassword", "")
    if own_session and (password or new_email != email.lower()):
        _confirm_password(user, current_password)
        end_sessions(conn, user_id, keep=own_session)
    settings = _settings(conn, user_id, name)
    details = {key: value.strip() for key, value in changes.items() if value.strip() != settings[key]}
    renamed = new_name != " ".join(name.split())
    if renamed:
        if not 1 <= len(new_name) <= ACCOUNT_NAME_LENGTH or any(ord(char) < 32 for char in new_name):
            raise ValueError("Enter a name of up to 120 characters.")
        if role != access.USER and conn.execute("""
            SELECT 1 FROM users WHERE name = ? AND id <> ? AND role NOT IN ('Customer', 'User')
        """, (new_name, user_id)).fetchone():
            raise ValueError("A staff account already uses this name. Enter a distinct staff name.")
        conn.execute("UPDATE users SET name = ?, initials = ? WHERE id = ?", (new_name, _initials(new_name), user_id))
        # Their own profile shows the new name too. A display name they chose stays.
        settings["fullName"] = new_name
        if settings["displayName"] == name:
            settings["displayName"] = new_name[:100]
        if role != access.USER:
            _move_staff_work(conn, name, new_name)
    if new_email != email.lower():
        if not _valid_account_email(new_email):
            raise ValueError("Enter a valid email address.")
        taken = conn.execute("SELECT deleted_at FROM users WHERE lower(email) = ? AND id <> ?", (new_email, user_id)).fetchone()
        if taken:
            raise ValueError("This email belongs to a deleted account. Use a different email address."
                             if taken["deleted_at"] else "A workspace member already uses this email address.")
        conn.execute("UPDATE users SET email = ? WHERE id = ?", (new_email, user_id))
        # The invitation link went to the old address, which may be someone else's.
        conn.execute("DELETE FROM invitations WHERE user_id = ?", (user_id,))
    if details or renamed:
        settings.update(details)
        _check_details(settings, details.keys())
        _save_settings(conn, user_id, settings, profile=True)
    if photo is not None:
        _save_photo(conn, user_id, photo)
    if details or renamed or new_email != email.lower() or photo is not None:
        _record_activity(conn, updates["actor"], "updated the account of", new_name)
    if password:
        if not user["password_hash"]:
            raise ValueError("They choose their password when they accept the invitation.")
        if not 8 <= len(password) <= 256:
            raise ValueError("Use a password with 8 to 256 characters.")
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(password), user_id))
        if not own_session:
            end_sessions(conn, user_id)
        _record_activity(conn, updates["actor"], "set a new password for", new_name)


def update_user(user_id: str, updates: dict[str, Any], own_session: str = "") -> dict[str, Any] | None:
    with get_connection() as conn:
        lock_writes(conn, "users")
        existing = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not existing:
            return None
        existing_role = access.normalize_role(existing["role"])
        role = access.normalize_role(updates.get("role", existing_role))
        if role != existing_role and access.USER in (existing_role, role):
            raise ValueError("Customer accounts require a separate invitation linked to a client company.")
        if role == access.USER and "customerClientId" in updates:
            membership = conn.execute("SELECT client_id FROM portal_memberships WHERE user_id = ?", (user_id,)).fetchone()
            if updates["customerClientId"] != (membership["client_id"] if membership else ""):
                raise ValueError("Customer accounts are linked to the company in their original invitation.")
        status = updates.get("status", existing["status"])
        if status == "Active" and existing["status"] == "Inactive" and not existing["password_hash"]:
            raise ValueError("Restore the invitation so the member can set a password.")
        if status != "Active":
            end_sessions(conn, user_id)
        if status == "Inactive":
            conn.execute("DELETE FROM invitations WHERE user_id = ?", (user_id,))
        for key, col in (("role", "role"), ("department", "department"), ("status", "status"), ("assignedClients", "assigned_clients")):
            if key in updates and updates[key] is not None and (role != access.USER or key == "status"):
                value = role if key == "role" else updates[key]
                conn.execute(f"UPDATE users SET {col} = ? WHERE id = ?", (value, user_id))
        _update_account(conn, existing, role, updates, own_session)
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _row_to_user(row)
