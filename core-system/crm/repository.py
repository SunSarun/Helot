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
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from io import BytesIO
from uuid import uuid4
from zoneinfo import ZoneInfo
from typing import Any, Mapping

from . import access, cache
from .database import ROW_ORDER, SQLITE, get_connection, lock_writes

SERVICE_CATALOG = [
    {
        "id": "srv-mt",
        "code": "MT",
        "name": "Monthly Tax Compliance",
        "shortName": "Tax Compliance",
        "cycle": "Recurring",
        "frequencyLabel": "Recurring • Monthly",
        "category": "Tax compliance",
        "badgeBg": "bg-[#F3ECF8]",
        "badgeText": "text-[#4F2170]",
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
        "badgeBg": "bg-[#E6F4F2]",
        "badgeText": "text-[#0F6B66]",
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
        "badgeBg": "bg-[#F3ECF8]",
        "badgeText": "text-[#4F2170]",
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
        "badgeBg": "bg-[#E6F4F2]",
        "badgeText": "text-[#0F6B66]",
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
        "badgeBg": "bg-[#F3ECF8]",
        "badgeText": "text-[#4F2170]",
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
        "badgeBg": "bg-[#E6F4F2]",
        "badgeText": "text-[#0F6B66]",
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
        "badgeBg": "bg-[#F3ECF8]",
        "badgeText": "text-[#4F2170]",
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
        "badgeBg": "bg-[#E6F4F2]",
        "badgeText": "text-[#0F6B66]",
        "defaultFee": 850,
        "requiredDocs": [
            "Patent tax certificate",
            "Ministry application form",
            "Premises floor plan",
        ],
    },
]

def _legacy_password_hash(password: str) -> str:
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
SESSION_AGE = 60 * 60 * 12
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
    where = "WHERE client_id = ?" if client_id else ""
    params = (client_id,) if client_id else ()
    stage_rows = conn.execute(f"""
        SELECT s.* FROM engagement_stages s JOIN engagements e ON e.id = s.engagement_id {where}
    """, params)
    stages = {}
    for stage in stage_rows:
        stages.setdefault(stage["engagement_id"], []).append(stage)
    return [
        _row_to_engagement(row, stages.get(row["id"], ()))
        for row in conn.execute(f"SELECT * FROM engagements {where} ORDER BY {ROW_ORDER} DESC", params)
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
    }


def _record_activity(
    conn,
    actor: str,
    action_text: str,
    target: str,
    client_id: str = "",
) -> None:
    act_id = f"ACT-{uuid4().hex}"
    first_name = (actor or "Dara").split()[0]
    conn.execute(
        """
        INSERT INTO activities (id, initials, avatar_bg, avatar_text, text, target, time, client_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            act_id,
            _initials(actor or "Dara R."),
            "bg-[#F3ECF8]",
            "text-[#4F2170]",
            f"{first_name} {action_text}",
            target,
            full_date(),
            client_id,
        ),
    )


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
                "badgeBg": original.get("badgeBg", "bg-[#F3ECF8]"),
                "badgeText": original.get("badgeText", "text-[#4F2170]"),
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
        clients = [_row_to_client(r) for r in conn.execute(f"SELECT * FROM clients ORDER BY {ROW_ORDER} DESC")]
        engagements = _engagements(conn)
        documents = [
            {**_row_to_document(r), "hasAttachment": bool(r["has_attachment"])}
            for r in conn.execute(f"""
                SELECT d.*, f.document_id IS NOT NULL AS has_attachment
                FROM documents d LEFT JOIN document_files f ON f.document_id = d.id
                ORDER BY d.{ROW_ORDER} DESC
            """)
        ]
        tasks = [_row_to_task(r) for r in conn.execute(f"SELECT * FROM tasks ORDER BY {ROW_ORDER} DESC")]
        communications = [_row_to_comm(r) for r in conn.execute(f"SELECT * FROM communications ORDER BY {ROW_ORDER} DESC")]
        users = [
            {**_row_to_user(r), "customerClientId": r["customer_client_id"] or ""}
            for r in conn.execute(f"""
                SELECT u.*, m.client_id AS customer_client_id FROM users u
                LEFT JOIN portal_memberships m ON m.user_id = u.id ORDER BY u.{ROW_ORDER} ASC
            """)
        ]
        activities = [
            _row_to_activity(r)
            for r in conn.execute("SELECT * FROM activities ORDER BY created_seq DESC LIMIT 12")
        ]

        inv_rows = conn.execute(f"SELECT * FROM invoices ORDER BY {ROW_ORDER} DESC").fetchall()
        pay_rows = conn.execute(f"SELECT * FROM payments ORDER BY {ROW_ORDER} DESC").fetchall()
        pay_by_inv: dict[str, list[dict[str, Any]]] = {}
        for p in pay_rows:
            pay_by_inv.setdefault(p["invoice_id"], []).append(
                {
                    "id": p["id"],
                    "date": p["date"],
                    "amount": float(p["amount"]),
                    "method": p["method"],
                    "reference": p["reference"],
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
                "isOverdue": bool(inv["balance"] > 0 and (due := parse_date(inv["due_full_date"])) and due < today()),
                "payments": pay_by_inv.get(inv["id"], []),
            }
            for inv in inv_rows
        ]

        workspace = {
            "clients": clients,
            "services": list_services(conn),
            "engagements": engagements,
            "documents": documents,
            "tasks": tasks,
            "communications": communications,
            "invoices": invoices,
            "users": users,
            "activities": activities,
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
        conditions.append("lower(text) NOT LIKE '%payment%' AND lower(text) NOT LIKE '%invoice%'")
    where = "WHERE " + " AND ".join(conditions) if conditions else ""
    with get_connection() as conn:
        rows = conn.execute(f"SELECT * FROM activities {where} ORDER BY created_seq DESC LIMIT 101", params).fetchall()
    return {
        "activities": [_row_to_activity(row) for row in rows[:100]],
        "nextBefore": rows[99]["created_seq"] if len(rows) > 100 else None,
    }


def list_clients() -> list[dict[str, Any]]:
    with get_connection() as conn:
        return [_row_to_client(r) for r in conn.execute(f"SELECT * FROM clients ORDER BY {ROW_ORDER} DESC")]


def has_unique_staff_name(name: str) -> bool:
    with get_connection() as conn:
        row = conn.execute("""
            SELECT COUNT(*) AS total FROM users WHERE name = ? AND role NOT IN ('Customer', 'User')
        """, (name,)).fetchone()
        return row["total"] == 1


def get_client(client_id: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM clients WHERE id = ?", (client_id,)).fetchone()
        return _row_to_client(row) if row else None


def create_client(payload: dict[str, Any], connection=None) -> dict[str, Any]:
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
            raise ValueError("companyName is required")

        primary_srv_input = payload.get("primaryService") or "Monthly Tax Compliance"
        original = next((s for s in SERVICE_CATALOG if primary_srv_input in (s["name"], s["shortName"])), None)
        catalog = list_services(conn)
        srv = next(
            (s for s in catalog if primary_srv_input in (s["name"], s["shortName"]) or (original and s["id"] == original["id"])),
            catalog[0],
        )
        initials = _initials(company_name)
        avatar_bg = "bg-[#E6F4F2]" if count % 2 == 0 else "bg-[#F3ECF8]"
        avatar_text = "text-[#0F6B66]" if count % 2 == 0 else "text-[#4F2170]"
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

        _record_activity(conn, payload.get("actor") or "Dara R.", "added a new client", company_name, cid)
        row = conn.execute("SELECT * FROM clients WHERE id = ?", (cid,)).fetchone()
        return _row_to_client(row)


def update_client(client_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    field_map = {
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
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM clients WHERE id = ?", (client_id,)).fetchone()
        if not existing:
            return None

        sets = ["last_activity = ?"]
        vals: list[Any] = [full_date()]
        for k, col in field_map.items():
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
        _record_activity(
            conn,
            updates.get("actor") or "Dara R.",
            "updated client profile",
            row["company_name"],
            client_id,
        )
        return _row_to_client(row)


def create_engagement(payload: dict[str, Any]) -> dict[str, Any]:
    with get_connection() as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ?", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        service_id = payload.get("serviceId", SERVICE_CATALOG[0]["id"])
        srv = next((s for s in list_services(conn) if s["id"] == service_id), None)
        if srv is None:
            raise ValueError("Choose a valid service type.")
        ts = uuid4().hex
        eng_id = f"ENG-{ts}"
        owner = payload.get("owner") or client["assigned_manager"] or payload["actor"]
        start = dated(payload.get("contractStart"), today())
        end = dated(payload.get("contractEnd"), start + timedelta(days=365))
        if end < start:
            raise ValueError("Contract end must be on or after the start date.")

        conn.execute(
            "INSERT INTO engagements VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                eng_id,
                client["id"],
                client["company_name"],
                srv["id"],
                srv["name"],
                srv["shortName"],
                srv["frequencyLabel"],
                owner,
                full_date(start),
                full_date(end),
                1 if payload.get("expiringSoon") else 0,
                payload.get("status") or "Active",
                payload.get("fee") or _service_fee(srv),
            ),
        )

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
            payload.get("actor") or "Dara R.",
            f"assigned {srv['shortName']}",
            client["company_name"],
            client["id"],
        )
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
            raise ValueError("Contract end must be on or after the start date.")
        status = updates.get("status", row["status"])
        if status != row["status"]:
            stages = _engagement_stages(conn, row)
            if status == "Completed":
                for stage in stages:
                    _save_stage(conn, eng_id, stage, "Completed")
            elif row["status"] == "Completed":
                for stage in stages:
                    _save_stage(conn, eng_id, stage, "Not Started" if stage["id"] == "delivery" else "Completed")
        conn.execute(
            "UPDATE engagements SET status = ?, owner = ?, contract_start = ?, contract_end = ?, fee = ? WHERE id = ?",
            (status, updates.get("owner", row["owner"]),
             full_date(start), full_date(end) if end else "—", updates.get("fee", row["fee"]), eng_id),
        )
        row = conn.execute("SELECT * FROM engagements WHERE id = ?", (eng_id,)).fetchone()
        _record_activity(conn, updates["actor"], "updated a service engagement", row["service_name"], row["client_id"])
        return _row_to_engagement(row, _saved_stages(conn, eng_id))


def _lock_engagement(conn, engagement_id):
    query = "SELECT * FROM engagements WHERE id = ?"
    if SQLITE:
        lock_writes(conn, "engagements")
    else:
        query += " FOR NO KEY UPDATE"
    return conn.execute(query, (engagement_id,)).fetchone()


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


def _optional_iso_date(value: str, label: str) -> str:
    if value == "":
        return value
    try:
        parsed = date.fromisoformat(value)
        if parsed.isoformat() == value:
            return value
    except (ValueError, TypeError):
        pass
    raise ValueError(f"Enter a valid {label}.")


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
        due_date = _optional_iso_date(updates.get("dueDate", stage["dueDate"]), "milestone due date")
        note = updates.get("customerNote", stage["customerNote"]).strip()
        if len(note) > 1000:
            raise ValueError("Keep the customer update to 1,000 characters or fewer.")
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
        conn.execute("UPDATE clients SET last_activity = ? WHERE id = ?", (full_date(), row["client_id"]))
        _record_activity(conn, updates["actor"], "updated a service milestone", f"{row['service_name']} · {stage['label']}", row["client_id"])
        return True


def _attachment(payload: dict[str, Any]) -> tuple[str, bytes] | None:
    if "fileData" not in payload:
        return None
    name = str(payload.get("fileName") or "").replace("\\", "/").rsplit("/", 1)[-1].strip()
    if not name or len(name) > 255 or any(ord(char) < 32 for char in name):
        raise ValueError("Choose a file with a valid filename.")
    try:
        content = base64.b64decode(payload["fileData"], validate=True)
    except (ValueError, TypeError, binascii.Error):
        raise ValueError("The attachment could not be read.") from None
    if not 0 < len(content) <= MAX_FILE_BYTES:
        raise ValueError("Attachments must be between 1 byte and 10 MB.")
    return name, content


def _store_attachment(conn, document_id: str, attachment: tuple[str, bytes] | None):
    if attachment:
        name, content = attachment
        size = f"{len(content) / 1024**2:.1f} MB" if len(content) >= 1024**2 else f"{max(1, round(len(content) / 1024))} KB"
        conn.execute("UPDATE documents SET file_name = ?, file_size = ? WHERE id = ?", (name, size, document_id))
        conn.execute(
            """
            INSERT INTO document_files (document_id, content) VALUES (?, ?)
            ON CONFLICT (document_id) DO UPDATE SET content = excluded.content
            """,
            (document_id, content),
        )


def get_attachment(document_id: str):
    with get_connection() as conn:
        row = conn.execute("""
            SELECT d.file_name, f.content FROM document_files f
            JOIN documents d ON d.id = f.document_id WHERE d.id = ?
        """, (document_id,)).fetchone()
        if row:
            return {"fileName": row["file_name"], "fileData": base64.b64encode(row["content"]).decode("ascii")}


def create_document(payload: dict[str, Any]) -> dict[str, Any]:
    attachment = _attachment(payload)
    with get_connection() as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ?", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        doc_name = (payload.get("documentName") or "").strip()
        if not doc_name:
            raise ValueError("documentName is required")
        status = payload.get("status") or "Received"
        is_received = status == "Received"
        doc_id = f"DOC-{uuid4().hex}"
        actor = payload.get("actor") or "Dara R."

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

        next_status = updates.get("status", existing["status"])
        next_received = (
            full_date(dated(updates.get("receivedDate"), parse_date(existing["received_date"]) or today()))
            if next_status == "Received"
            else "—"
        )
        next_uploaded_by = (
            updates.get("uploadedBy") or updates.get("actor") or existing["uploaded_by"] or "Dara R."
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
        if updates.get("status") == "Received":
            _record_activity(
                conn,
                updates.get("actor") or "Dara R.",
                "verified document",
                existing["client_name"],
                existing["client_id"],
            )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return _row_to_document(row)


def create_task(payload: dict[str, Any]) -> dict[str, Any]:
    with get_connection() as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ?", (payload.get("clientId"),)).fetchone()
        title = (payload.get("title") or "").strip()
        if not title:
            raise ValueError("title is required")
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
        _record_activity(conn, payload.get("actor") or "Dara R.", "assigned a new task", client_name, client_id)
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        return _row_to_task(row)


def update_task(task_id: str, updates: dict[str, Any], *, expected_assignee: str | None = None) -> dict[str, Any] | None:
    with get_connection() as conn:
        query = "SELECT * FROM tasks WHERE id = ?"
        if SQLITE:
            lock_writes(conn, "tasks")
        else:
            query += " FOR NO KEY UPDATE"
        existing = conn.execute(query, (task_id,)).fetchone()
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
        if updates.get("status") == "Completed":
            _record_activity(
                conn,
                updates.get("actor") or "Dara R.",
                "completed a task",
                existing["client_name"],
                existing["client_id"],
            )
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
        return _row_to_task(row)


def create_communication(payload: dict[str, Any], connection=None) -> dict[str, Any]:
    with (nullcontext(connection) if connection else get_connection()) as conn:
        client = conn.execute("SELECT * FROM clients WHERE id = ?", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        summary = (payload.get("summary") or "").strip()
        if not summary:
            raise ValueError("summary is required")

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
        badge_bg = "bg-[#E6F4F2]" if status_type == "awaiting" else "bg-[#F3ECF8]"
        badge_text = "text-[#0F6B66]" if status_type == "awaiting" else "text-[#4F2170]"
        comm_id = f"COM-{uuid4().hex}"
        actor = payload.get("employee") or payload.get("actor") or "Dara Sok"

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


def create_invoice(payload: dict[str, Any]) -> dict[str, Any]:
    with get_connection() as conn:
        lock_writes(conn, "invoices")
        client = conn.execute("SELECT * FROM clients WHERE id = ?", (payload.get("clientId"),)).fetchone()
        if not client:
            raise ValueError("Client not found")
        total = cents(payload.get("total")) / 100
        prefix = f"INV-{today().year}-"
        latest = conn.execute(
            "SELECT MAX(CAST(substr(id, ?) AS INTEGER)) AS number FROM invoices WHERE id LIKE ?",
            (len(prefix) + 1, prefix + "%"),
        ).fetchone()["number"]
        inv_id = f"{prefix}{(latest or 0) + 1:03d}"
        due = dated(payload.get("dueDate"), today() + timedelta(days=15))

        conn.execute(
            "INSERT INTO invoices VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                inv_id,
                client["id"],
                client["company_name"],
                payload.get("serviceName") or client["primary_service"],
                today().strftime("%d %b"),
                full_date(),
                due.strftime("%d %b"),
                full_date(due),
                total,
                0,
                total,
                "Unpaid",
            ),
        )
        _record_activity(
            conn,
            payload.get("actor") or "Dara R.",
            f"issued invoice {inv_id}",
            client["company_name"],
            client["id"],
        )
        inv = conn.execute("SELECT * FROM invoices WHERE id = ?", (inv_id,)).fetchone()
        return {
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
            "status": inv["status"],
            "payments": [],
        }


def record_payment(invoice_id: str, payload: dict[str, Any]) -> dict[str, Any] | None:
    with get_connection() as conn:
        lock_writes(conn, "invoices")
        inv = conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
        if not inv:
            return None
        amount = cents(payload.get("amount"))
        available = round(inv["balance"] * 100)
        if amount > available:
            raise ValueError("The payment exceeds the outstanding balance.")
        applied = amount / 100
        next_paid = (round(inv["paid_amount"] * 100) + amount) / 100
        next_balance = (available - amount) / 100
        next_status = "Paid" if next_balance == 0 else "Partial"
        pay_id = f"PAY-{uuid4().hex}"
        ref = f"REF-{int(time.time()) % 90000 + 10000}"

        conn.execute(
            "INSERT INTO payments VALUES (?, ?, ?, ?, ?, ?)",
            (
                pay_id,
                invoice_id,
                full_date(dated(payload.get("date"), today())),
                applied,
                payload.get("method") or "ABA Bank Transfer",
                ref,
            ),
        )
        conn.execute(
            "UPDATE invoices SET paid_amount = ?, balance = ?, status = ? WHERE id = ?",
            (next_paid, next_balance, next_status, invoice_id),
        )
        _record_activity(
            conn,
            payload.get("actor") or "Dara R.",
            f"recorded ${applied:,.2f} payment",
            inv["client_name"],
            inv["client_id"],
        )
        updated = conn.execute("SELECT * FROM invoices WHERE id = ?", (invoice_id,)).fetchone()
        pays = conn.execute(f"SELECT * FROM payments WHERE invoice_id = ? ORDER BY {ROW_ORDER} DESC", (invoice_id,)).fetchall()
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


def create_invitation(payload: dict[str, Any]) -> dict[str, Any]:
    with get_connection() as conn:
        lock_writes(conn, "users")
        name = (payload.get("name") or "").strip()
        email = (payload.get("email") or "").strip().lower()
        if not name or "@" not in email:
            raise ValueError("Enter a name and a work email address.")
        if conn.execute("SELECT 1 FROM users WHERE lower(email) = ?", (email,)).fetchone():
            raise ValueError("A workspace member already uses this email address.")
        role = access.normalize_role(payload.get("role"))
        if role not in access.ROLE_PERMISSIONS:
            raise ValueError("Select a valid access role.")
        customer_client_id = payload.get("customerClientId", "")
        if role == access.USER and not conn.execute("SELECT 1 FROM clients WHERE id = ?", (customer_client_id,)).fetchone():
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


def accept_invitation(token: str, password: str, previous_session: str) -> tuple:
    if not 12 <= len(password) <= 256:
        raise ValueError("Use a password with 12 to 256 characters.")
    password_hash = hash_password(password)
    with get_connection() as conn:
        lock_writes(conn, "users")
        user = conn.execute("""
            SELECT u.* FROM invitations i JOIN users u ON u.id = i.user_id
            WHERE i.token_hash = ? AND i.expires_at > ? AND u.status = 'Invited'
        """, (_token_hash(token), int(time.time()))).fetchone()
        if not user:
            raise ValueError("This invitation is invalid or has expired.")
        conn.execute("UPDATE users SET password_hash = ?, status = 'Active', last_login = ? WHERE id = ?",
                     (password_hash, full_date(), user["id"]))
        conn.execute("DELETE FROM invitations WHERE user_id = ?", (user["id"],))
        return _signed_in(conn, user["id"], previous_session)


def authenticate_user(email: str, password: str, previous_session: str) -> tuple | None:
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
        now = datetime.now(TZ).strftime("%d %b %Y, %H:%M")
        updated = conn.execute("""
            UPDATE users SET last_login = ?, password_hash = ?
            WHERE id = ? AND password_hash = ? AND email = ? AND status = 'Active'
        """, (now, stored, row["id"], row["password_hash"], row["email"]))
        if not updated.rowcount:
            return None
        return _signed_in(conn, row["id"], previous_session)


def _signed_in(conn, user_id: str, previous_session: str) -> tuple:
    token = secrets.token_urlsafe(32)
    timestamp = int(time.time())
    conn.execute("DELETE FROM sessions WHERE expires_at <= ? OR token_hash = ?", (timestamp, _token_hash(previous_session)))
    conn.execute("INSERT INTO sessions VALUES (?, ?, ?)", (_token_hash(token), user_id, timestamp + SESSION_AGE))
    user = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    return _row_to_user(user), token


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
MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024


def _profile_photo(data: str) -> str:
    try:
        from PIL import Image, ImageOps
    except ModuleNotFoundError as exc:
        raise ValueError("Profile picture uploads are unavailable.") from exc

    size_error = "Choose a profile picture up to 5 MB."
    image_error = "Choose a valid JPG, PNG, or WebP image."
    if len(data) > 4 * ((MAX_PROFILE_PHOTO_BYTES + 2) // 3):
        raise ValueError(size_error)
    try:
        original = base64.b64decode(data, validate=True)
    except (ValueError, binascii.Error) as exc:
        raise ValueError(image_error) from exc
    if len(original) > MAX_PROFILE_PHOTO_BYTES:
        raise ValueError(size_error)
    try:
        with Image.open(BytesIO(original), formats=("JPEG", "PNG", "WEBP")) as source:
            if source.width * source.height > 20_000_000:
                raise ValueError("Choose a picture with up to 20 megapixels.")
            ImageOps.exif_transpose(source, in_place=True)
            portrait = ImageOps.fit(source.convert("RGBA"), (256, 256), Image.Resampling.LANCZOS)
            output = BytesIO()
            portrait.save(output, format="WEBP", quality=84)
    except Image.DecompressionBombError as exc:
        raise ValueError("Choose a picture with up to 20 megapixels.") from exc
    except (OSError, SyntaxError) as exc:
        raise ValueError(image_error) from exc
    return base64.b64encode(output.getvalue()).decode("ascii")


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


def user_with_settings(user):
    with get_connection() as conn:
        settings = _settings(conn, user["id"], user["name"])
        photo = conn.execute("SELECT image_data FROM user_profile_photos WHERE user_id = ?", (user["id"],)).fetchone()
    settings["profilePhoto"] = f"data:image/webp;base64,{photo['image_data']}" if photo else ""
    return {**user, "settings": settings, "initials": _initials(settings["displayName"])}


def update_own_settings(token: str, changes: dict) -> dict | None:
    fields = {"displayName", "phone", "language", "theme", "email", "currentPassword", "newPassword", "profilePhoto"} | PROFILE_FIELDS.keys()
    with get_connection() as conn:
        lock_writes(conn, "users")
        session = _token_hash(token)
        user = conn.execute("""
            SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'Active'
        """, (session, int(time.time()))).fetchone()
        if not user:
            return None
        if not changes or changes.keys() - fields or not all(isinstance(value, str) for value in changes.values()):
            raise ValueError("Invalid account settings.")
        if "profilePhoto" in changes:
            if changes["profilePhoto"]:
                photo_data = _profile_photo(changes["profilePhoto"])
                conn.execute("""
                    INSERT INTO user_profile_photos (user_id, image_data) VALUES (?, ?)
                    ON CONFLICT (user_id) DO UPDATE SET image_data = excluded.image_data
                """, (user["id"], photo_data))
            else:
                conn.execute("DELETE FROM user_profile_photos WHERE user_id = ?", (user["id"],))
            if len(changes) == 1:
                return _row_to_user(user)
        settings = _settings(conn, user["id"], user["name"])
        settings.update({key: changes[key].strip() for key in settings if key in changes})
        for key in changes.keys() & PROFILE_FIELDS.keys():
            value = settings[key]
            if len(value) > PROFILE_FIELDS[key][1] or any(ord(char) < 32 for char in value):
                raise ValueError("Check the length and format of your profile details.")
        if "fullName" in changes and not settings["fullName"]:
            raise ValueError("Enter your full name.")
        if "contactEmail" in changes and settings["contactEmail"] and not _valid_account_email(settings["contactEmail"]):
            raise ValueError("Enter a valid contact email address.")
        if "displayName" in changes and (
            not 1 <= len(settings["displayName"]) <= 100 or any(ord(c) < 32 for c in settings["displayName"])
        ):
            raise ValueError("Enter a display name of up to 100 characters.")
        if len(settings["phone"]) > 40 or any(ord(c) < 32 for c in settings["phone"]):
            raise ValueError("Enter a phone number of up to 40 characters.")
        if settings["language"] not in {"", "en", "km", "zh-CN"} or settings["theme"] not in {"system", "light", "dark"}:
            raise ValueError("Choose a supported language and appearance.")
        email = changes["email"].strip().lower() if "email" in changes else user["email"]
        password_change = "newPassword" in changes
        if email != user["email"] or password_change:
            password = changes.get("currentPassword", "")
            if not 1 <= len(password) <= 256 or not _valid_password(password, user["password_hash"]):
                raise ValueError("Check your current password.")
            if email != user["email"]:
                if not _valid_account_email(email):
                    raise ValueError("Enter a valid email address.")
                if conn.execute("SELECT 1 FROM users WHERE lower(email) = ? AND id <> ?", (email, user["id"])).fetchone():
                    raise ValueError("A workspace member already uses this email address.")
            stored = user["password_hash"]
            if password_change:
                if not 12 <= len(changes["newPassword"]) <= 256:
                    raise ValueError("Use a password with 12 to 256 characters.")
                stored = hash_password(changes["newPassword"])
            conn.execute("UPDATE users SET email = ?, password_hash = ? WHERE id = ?", (email, stored, user["id"]))
            conn.execute("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", (user["id"], session))
        conn.execute("""
            INSERT INTO user_settings (user_id, display_name, phone, language, theme) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (user_id) DO UPDATE SET display_name = excluded.display_name,
                phone = excluded.phone, language = excluded.language, theme = excluded.theme
        """, (user["id"], settings["displayName"], settings["phone"], settings["language"], settings["theme"]))
        if changes.keys() & PROFILE_FIELDS.keys():
            conn.execute("""
                INSERT INTO user_profile_details (user_id, full_name, job_title, organization, contact_email,
                    street_address, city, province, postal_code, country)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (user_id) DO UPDATE SET full_name = excluded.full_name,
                    job_title = excluded.job_title, organization = excluded.organization,
                    contact_email = excluded.contact_email, street_address = excluded.street_address,
                    city = excluded.city, province = excluded.province,
                    postal_code = excluded.postal_code, country = excluded.country
            """, (user["id"], settings["fullName"], settings["jobTitle"], settings["organization"],
                  settings["contactEmail"], settings["streetAddress"], settings["city"], settings["province"],
                  settings["postalCode"], settings["country"]))
        return {**_row_to_user(user), "email": email}


def _valid_account_email(value: str) -> bool:
    return len(value) <= 254 and bool(re.fullmatch(r"[^@\s\x00-\x1f]+@[^@\s\x00-\x1f]+", value))


def session_user(token: str) -> dict[str, Any] | None:
    if not token:
        return None
    with get_connection() as conn:
        row = conn.execute("""
            SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'Active'
        """, (_token_hash(token), int(time.time()))).fetchone()
        return _row_to_user(row) if row else None


def delete_session(token: str) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_token_hash(token),))


def create_reservation(payload: dict[str, Any]) -> dict[str, Any]:
    full_name = (payload.get("fullName") or f"{payload.get('firstName', '')} {payload.get('lastName', '')}").strip()
    email = (payload.get("email") or payload.get("resEmail") or "").strip()
    phone = (payload.get("phoneNumber") or "").strip()
    service_interest = (payload.get("serviceInterest") or "Monthly Tax Compliance").strip()
    if not full_name or "@" not in email or not phone:
        raise ValueError("Enter your name, email address, and phone number.")

    company_name = (payload.get("companyName") or "").strip() or f"{full_name} Business"
    profession = (payload.get("profession") or "Not specified").strip()
    message = (payload.get("message") or "").strip()
    if any(len(value) > 255 for value in (full_name, email, phone, company_name, profession, service_interest)) or len(message) > 4000:
        raise ValueError("Shorten the reservation details and submit again.")
    ref_num = uuid4().hex[:10].upper()
    res_id = f"VSP-{ref_num}"

    with get_connection() as conn:
        lock_writes(conn, "clients")
        default_owner = conn.execute(
            f"SELECT name FROM users WHERE role = 'Administrator' AND status = 'Active' ORDER BY {ROW_ORDER} LIMIT 1"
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
               service_interest, message, client_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (res_id, full_name, email, phone, company_name, profession, service_interest,
             message, created_client["id"], full_date()),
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

        return _reservation_row(_reservations(conn, "r.id = ?", (res_id,))[0])


def _reservation_row(row):
    return {
        "id": row["id"],
        "referenceId": f"#{row['id']}",
        "fullName": row["full_name"],
        "email": row["email"],
        "phoneNumber": row["phone_number"],
        "companyName": row["company_name"],
        "profession": row["profession"],
        "serviceInterest": row["service_interest"],
        "message": row["message"],
        "clientId": row["client_id"],
        "createdAt": row["created_at"],
        "status": row["status"] or "New",
        "appointmentDate": row["appointment_date"] or "",
        "notes": row["notes"] or "",
    }


def _reservations(conn, condition="", params=()):
    where = f"WHERE {condition}" if condition else ""
    return conn.execute(f"""
        SELECT r.*, u.status, u.appointment_date, u.notes FROM reservations r
        LEFT JOIN reservation_updates u ON u.reservation_id = r.id
        {where} ORDER BY r.{ROW_ORDER} DESC
    """, params).fetchall()


def list_reservations() -> list[dict[str, Any]]:
    with get_connection() as conn:
        return [_reservation_row(row) for row in _reservations(conn)]


def customer_client_id(user_id: str) -> str:
    with get_connection() as conn:
        row = conn.execute("SELECT client_id FROM portal_memberships WHERE user_id = ?", (user_id,)).fetchone()
        return row["client_id"] if row else ""


def get_customer_workspace(user: dict[str, Any]) -> dict[str, Any]:
    result = {key: [] for key in ("clients", "engagements", "documents", "tasks", "communications", "invoices", "users", "activities", "reservations")}
    result["user"] = user
    result["services"] = []
    with get_connection(snapshot=True) as conn:
        company = conn.execute("""
            SELECT c.id, c.code, c.company_name FROM portal_memberships m
            JOIN clients c ON c.id = m.client_id WHERE m.user_id = ?
        """, (user["id"],)).fetchone()
        if not company:
            return result
        client_id = company["id"]
        result["clients"] = [{"id": client_id, "code": company["code"], "companyName": company["company_name"]}]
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
            SELECT id, service_name, document_name, due_date, received_date, status
            FROM documents WHERE client_id = ?
        """, (client_id,))
        for row in rows:
            service_name = requirements.get((row["service_name"], row["document_name"]))
            if service_name:
                result["documents"].append({
                    "id": row["id"], "clientId": client_id, "clientName": company["company_name"],
                    "engagementId": generated.get(row["id"], ""), "serviceName": service_name,
                    "documentName": row["document_name"], "dueDate": row["due_date"],
                    "receivedDate": row["received_date"], "status": row["status"],
                    "hasAttachment": False,
                })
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
            raise ValueError("Converted reservations retain their conversion status.")
        appointment = _optional_iso_date(payload.get("appointmentDate", reservation["appointmentDate"]), "appointment date")
        if status == "Scheduled" and not appointment:
            raise ValueError("Choose a date for the scheduled consultation.")
        notes = payload.get("notes", reservation["notes"]).strip()
        if len(notes) > 4000:
            raise ValueError("Keep reservation notes to 4,000 characters or fewer.")
        if (status, appointment, notes) == (reservation["status"], reservation["appointmentDate"], reservation["notes"]):
            return reservation
        client_id = reservation["clientId"]
        if status == "Converted" and reservation["status"] != "Converted":
            if not conn.execute("SELECT 1 FROM clients WHERE id = ?", (client_id,)).fetchone():
                raise ValueError("The reservation requires a linked client before conversion.")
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


def update_user(user_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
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
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
        if status == "Inactive":
            conn.execute("DELETE FROM invitations WHERE user_id = ?", (user_id,))
        for key, col in (("role", "role"), ("department", "department"), ("status", "status"), ("assignedClients", "assigned_clients")):
            if key in updates and updates[key] is not None and (role != access.USER or key == "status"):
                value = role if key == "role" else updates[key]
                conn.execute(f"UPDATE users SET {col} = ? WHERE id = ?", (value, user_id))
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _row_to_user(row)
