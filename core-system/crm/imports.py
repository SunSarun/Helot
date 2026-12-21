"""Spreadsheet imports for clients, contacts, services and tasks.

The browser reads the Excel or CSV file and sends its rows as text. Each row is checked with the
same rules as the matching form. A row that matches a record that already exists, or an earlier
row of the same file, is skipped and reported; nothing existing is ever changed. A check
(`commit` false) writes nothing. An import checks every row again under table locks and adds the
ready rows in one transaction, so either all of them are saved or none are.

Row messages use {0}-style placeholders. A parameter shaped {"t": text} (or {"t": [texts]}) is a
fixed label the browser translates, {"date": "20 Dec 2026"} is shown in the reader's date format,
and any other parameter is spreadsheet data shown as written.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Any

from . import campaigns
from . import repository as repo
from .database import get_connection, lock_writes
from .telegram import USERNAME_PATTERN

MAX_ROWS = 2000
CLIENT_STATUSES = ("Active", "Pending", "Inactive")
SERVICE_STATUSES = ("Active", "Pending", "Completed")
TASK_STATUSES = ("Not Started", "In Progress", "Review", "Completed")
TASK_PRIORITIES = ("Normal", "High")

# The permission each import needs: the same one as adding that record by hand.
PERMISSIONS = {
    "clients": "clientsEdit",
    "contacts": "contactsManage",
    "engagements": "contractsManage",
    "tasks": "tasksAssign",
}

# Field key -> (label used in messages, longest value accepted).
FIELDS: dict[str, dict[str, tuple[str, int]]] = {
    "clients": {
        "id": ("Client ID", 64),
        "companyName": ("Company name", 200),
        "registrationNumber": ("Registration number", 100),
        "businessType": ("Business type", 120),
        "taxVatTin": ("Tax / VAT TIN", 100),
        "contactPerson": ("Contact person", 160),
        "phone": ("Phone", 80),
        "email": ("Contact email", 254),
        "companyEmail": ("Company email", 254),
        "address": ("Address", 1000),
        "primaryService": ("Primary service", 120),
        "status": ("Status", 40),
        "assignedManager": ("Agent", 160),
        "notes": ("Notes", 4000),
    },
    "contacts": {
        "id": ("Contact ID", 80),
        "name": ("Name", 160),
        "clientId": ("Client ID", 64),
        "client": ("Client", 200),
        "jobTitle": ("Job title", 160),
        "email": ("Email", 254),
        "phone": ("Phone", 80),
        "telegramUsername": ("Telegram username", 33),
        "notes": ("Notes", 2000),
    },
    "engagements": {
        "id": ("Service ID", 64),
        "clientId": ("Client ID", 64),
        "client": ("Client", 200),
        "service": ("Service", 120),
        "owners": ("Agents", 1000),
        "contractStart": ("Start date", 40),
        "contractEnd": ("End date", 40),
        "status": ("Status", 40),
        "fee": ("Fee", 40),
    },
    "tasks": {
        "id": ("Task ID", 64),
        "title": ("Title", 200),
        "clientId": ("Client ID", 64),
        "client": ("Client", 200),
        "serviceName": ("Service", 120),
        "assignee": ("Assignee", 160),
        "dueDate": ("Due date", 40),
        "priority": ("Priority", 40),
        "status": ("Status", 40),
        "notes": ("Notes", 4000),
    },
}
MULTILINE = {"address", "notes"}
OPTIONS = {
    "clients": {"startService": True},
    "engagements": {"generateChecklist": True, "billCompleted": False},
}
LOCKS = {
    "clients": ("clients",),
    "contacts": ("client_contacts",),
    "engagements": ("engagements",),
    "tasks": ("tasks",),
}


class Problem(ValueError):
    """A row that cannot be imported."""

    def __init__(self, message: str, *params: Any):
        super().__init__(message)
        self.message = message
        self.params = list(params)


class Skipped(Problem):
    """A row that is already in the CRM."""


def tr(value: str | list[str]) -> dict:
    """A fixed label (or list of labels) that the browser translates."""
    return {"t": value}


@dataclass
class Prepared:
    payload: dict
    label: str
    facts: dict = field(default_factory=dict)


@dataclass
class Context:
    kind: str
    actor: str
    clients: list[dict]
    services: list[dict]
    staff: dict[str, str]
    existing: dict = field(default_factory=dict)
    seen: dict = field(default_factory=dict)

    def client_index(self):
        by_id, by_name, by_reg = {}, {}, {}
        for client in self.clients:
            by_id[client["id"].upper()] = client
            by_id[client["code"].upper()] = client
            by_name.setdefault(_key(client["companyName"]), []).append(client)
            if client["registrationNumber"]:
                by_reg.setdefault(_reg_key(client["registrationNumber"]), []).append(client)
        return by_id, by_name, by_reg


def _key(value: str) -> str:
    return " ".join(value.split()).casefold()


def _reg_key(value: str) -> str:
    return re.sub(r"[\s./-]+", "", value).upper()


def _rows(kind: str, payload: dict) -> list[tuple[int, dict[str, str]]]:
    rows = payload.get("rows")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Choose a file with at least one row to import.")
    if len(rows) > MAX_ROWS:
        raise ValueError("Import up to 2,000 rows at a time.")
    fields = FIELDS[kind]
    clean = []
    for item in rows:
        if not isinstance(item, dict) or type(item.get("row")) is not int or not isinstance(item.get("values"), dict):
            raise ValueError("The import rows are not valid.")
        values = {}
        for key, value in item["values"].items():
            if key not in fields:
                continue
            if value is None:
                value = ""
            if not isinstance(value, str):
                raise ValueError("The import rows are not valid.")
            if key in MULTILINE:
                value = value.replace("\r\n", "\n").replace("\r", "\n").strip()
            else:
                value = " ".join(value.split())
            values[key] = value
        clean.append((item["row"], values))
    return clean


def _options(kind: str, payload: dict) -> dict[str, bool]:
    given = payload.get("options", {})
    if not isinstance(given, dict):
        raise ValueError("The import options are not valid.")
    options = dict(OPTIONS.get(kind, {}))
    for key, value in given.items():
        if key not in options or not isinstance(value, bool):
            raise ValueError("The import options are not valid.")
        options[key] = value
    return options


def _check_lengths(kind: str, values: dict[str, str]) -> None:
    for key, value in values.items():
        label, limit = FIELDS[kind][key]
        if len(value) > limit:
            raise Problem("{0} can be up to {1} characters.", tr(label), limit)
        if any(ord(char) < 32 and char not in "\n\t" for char in value):
            raise Problem("{0} contains characters that cannot be saved.", tr(label))


def _required(kind: str, values: dict[str, str], keys: tuple[str, ...]) -> None:
    missing = [FIELDS[kind][key][0] for key in keys if not values.get(key)]
    if missing:
        raise Problem("Fill in {0}.", tr(missing))


def _choice(values: dict[str, str], key: str, choices: tuple[str, ...], default: str, label: str) -> str:
    value = values.get(key, "")
    if not value:
        return default
    for choice in choices:
        if choice.casefold() == value.casefold():
            return choice
    # The accepted values are typed in English, so they are shown untranslated.
    raise Problem("{0} must be one of: {1}.", tr(label), ", ".join(choices))


MONTH_FORMATS = ("%d %b %Y", "%d %B %Y", "%b %d %Y", "%B %d %Y", "%d-%b-%Y", "%d-%B-%Y")


def _date(values: dict[str, str], key: str, label: str) -> date | None:
    """Read ISO dates, day/month/year dates and dates such as 20 Dec 2026."""
    text = " ".join(values.get(key, "").replace(",", " ").split())
    if not text:
        return None
    parsed = None
    iso = re.fullmatch(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ][0-9:.]+Z?)?", text)
    day_first = re.fullmatch(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", text)
    try:
        if iso:
            parsed = date(int(iso[1]), int(iso[2]), int(iso[3]))
        elif day_first:
            parsed = date(int(day_first[3]), int(day_first[2]), int(day_first[1]))
        else:
            for pattern in MONTH_FORMATS:
                try:
                    parsed = datetime.strptime(text, pattern).date()
                    break
                except ValueError:
                    continue
    except ValueError:
        parsed = None
    if not parsed or not 1900 <= parsed.year <= 2200:
        raise Problem("Enter {0} as a date, like 2026-12-20 or 20/12/2026.", tr(label))
    return parsed


def _email(value: str, label: str) -> str:
    if value and not campaigns.EMAIL.fullmatch(value):
        raise Problem("Enter a valid email address in {0}.", tr(label))
    return value


def _staff(value: str, ctx: Context) -> str:
    name = ctx.staff.get(_key(value))
    if not name:
        raise Problem("{0} is not an active team member.", value)
    return name


def _service(value: str, ctx: Context) -> dict:
    wanted = _key(value)
    for service in ctx.services:
        if wanted in {_key(service["name"]), _key(service["shortName"]), _key(service["id"])}:
            return service
    raise Problem("There is no service type called {0}.", value)


def _client_ref(values: dict[str, str], ctx: Context, required: bool) -> dict | None:
    by_id, by_name, by_reg = ctx.existing["client_index"]
    if values.get("clientId"):
        client = by_id.get(values["clientId"].upper())
        if not client:
            raise Problem("No client you can see has the ID {0}.", values["clientId"])
        return client
    if values.get("client"):
        matches = by_name.get(_key(values["client"])) or by_reg.get(_reg_key(values["client"])) or []
        if len(matches) > 1:
            raise Problem("More than one client is called {0}. Add a Client ID column instead.", values["client"])
        if not matches:
            raise Problem("No client you can see is called {0}.", values["client"])
        return matches[0]
    if required:
        raise Problem("Fill in {0}.", tr(["Client"]))
    return None


# Clients ------------------------------------------------------------------------------------------

def _client_context(conn, ctx: Context) -> None:
    rows = conn.execute("""
        SELECT id, company_name, registration_number FROM clients WHERE deleted_at IS NULL
    """).fetchall()
    # Clients this person cannot open still count as existing, but their names are not shown.
    visible = {client["id"] for client in ctx.clients}
    ids, by_name, by_reg = {}, {}, {}
    for row in rows:
        shown = (row["company_name"], row["id"]) if row["id"] in visible else None
        ids[row["id"].upper()] = shown
        by_name.setdefault(_key(row["company_name"]), shown)
        if row["registration_number"]:
            by_reg.setdefault(_reg_key(row["registration_number"]), shown)
    ctx.existing.update(ids=ids, names=by_name, regs=by_reg)


def _client_existing(values: dict[str, str], ctx: Context):
    keys = (("ids", values.get("id", "").upper()), ("regs", _reg_key(values.get("registrationNumber", ""))),
            ("names", _key(values.get("companyName", ""))))
    for index, key in keys:
        if key and key in ctx.existing[index]:
            shown = ctx.existing[index][key]
            if shown:
                return "Already in the CRM as {0} ({1}).", list(shown)
            return "A client with this name or registration number is already in the CRM.", []
    return None


def _prepare_client(values: dict[str, str], ctx: Context) -> Prepared:
    _required("clients", values, ("companyName", "registrationNumber", "contactPerson", "phone", "email"))
    _email(values["email"], "Contact email")
    _email(values.get("companyEmail", ""), "Company email")
    # Without a primary service, create_client picks the same default as the Register New Client form.
    service = _service(values["primaryService"], ctx)["name"] if values.get("primaryService") else ""
    owner = _staff(values["assignedManager"], ctx) if values.get("assignedManager") else ctx.actor
    payload = {
        "companyName": values["companyName"],
        "registrationNumber": values["registrationNumber"],
        "businessType": values.get("businessType", ""),
        "taxVatTin": values.get("taxVatTin", ""),
        "contactPerson": values["contactPerson"],
        "phone": values["phone"],
        "email": values["email"],
        "companyEmail": values.get("companyEmail", ""),
        "address": values.get("address", ""),
        "primaryService": service,
        "status": _choice(values, "status", CLIENT_STATUSES, "Active", "Status"),
        "assignedManager": owner,
        "notes": values.get("notes", ""),
    }
    return Prepared(payload, values["companyName"], {
        "id": values.get("id", "").upper(),
        "name": _key(values["companyName"]),
        "reg": _reg_key(values["registrationNumber"]),
    })


def _client_duplicate(prepared: Prepared, ctx: Context, row: int):
    facts = prepared.facts
    keys = [("reg", facts["reg"]), ("name", facts["name"])]
    for key in keys:
        if key[1] and key in ctx.seen:
            return "Same company as row {0}.", [ctx.seen[key]]
    for key in keys:
        if key[1]:
            ctx.seen[key] = row
    return None


def _create_client(conn, prepared: Prepared, ctx: Context, options: dict) -> None:
    repo.create_client({**prepared.payload, "actor": ctx.actor}, connection=conn, start_service=options["startService"])


# Contacts -----------------------------------------------------------------------------------------

def _contact_context(conn, ctx: Context) -> None:
    by_id = {client["id"]: client for client in ctx.clients}
    emails, names = {}, {}
    for client in ctx.clients:
        if client["email"]:
            emails.setdefault(_key(client["email"]), (client["contactPerson"] or client["email"], client["companyName"]))
        if client["contactPerson"]:
            names.setdefault((client["id"], _key(client["contactPerson"])), (client["contactPerson"], client["companyName"]))
    ids = set()
    for row in conn.execute("SELECT id, client_id, name, email FROM client_contacts WHERE deleted_at IS NULL"):
        client = by_id.get(row["client_id"])
        if not client:
            continue
        ids.add(row["id"].upper())
        if row["email"]:
            emails.setdefault(_key(row["email"]), (row["name"], client["companyName"]))
        names.setdefault((client["id"], _key(row["name"])), (row["name"], client["companyName"]))
    ctx.existing.update(ids=ids, emails=emails, names=names)


def _contact_existing(values: dict[str, str], ctx: Context):
    if values.get("id") and values["id"].upper() in ctx.existing["ids"]:
        return "Already in the CRM.", []
    found = values.get("email") and ctx.existing["emails"].get(_key(values["email"]))
    return ("{0} is already a contact at {1}.", list(found)) if found else None


def _prepare_contact(values: dict[str, str], ctx: Context) -> Prepared:
    _required("contacts", values, ("name",))
    client = _client_ref(values, ctx, required=True)
    telegram = values.get("telegramUsername", "").removeprefix("@")
    if not (values.get("email") or values.get("phone") or telegram):
        raise Problem("Add an email address, phone number, or Telegram username.")
    _email(values.get("email", ""), "Email")
    if telegram and not USERNAME_PATTERN.fullmatch(telegram):
        raise Problem("Enter a valid Telegram username.")
    payload = {
        "clientId": client["id"],
        "name": values["name"],
        "jobTitle": values.get("jobTitle", ""),
        "email": values.get("email", ""),
        "phone": values.get("phone", ""),
        "telegramUsername": telegram,
        "notes": values.get("notes", ""),
    }
    return Prepared(payload, f"{values['name']} · {client['companyName']}", {
        "id": values.get("id", "").upper(),
        "email": _key(values.get("email", "")),
        "name": (client["id"], _key(values["name"])),
    })


def _contact_duplicate(prepared: Prepared, ctx: Context, row: int):
    facts = prepared.facts
    key = ("email", facts["email"]) if facts["email"] else ("name", facts["name"])
    found = ctx.existing["emails" if facts["email"] else "names"].get(key[1])
    if found:
        return "{0} is already a contact at {1}.", list(found)
    if key in ctx.seen:
        return "Same contact as row {0}.", [ctx.seen[key]]
    ctx.seen[key] = row
    return None


def _create_contact(conn, prepared: Prepared, ctx: Context, options: dict) -> None:
    campaigns.save_contact(prepared.payload, ctx.clients, connection=conn)


# Services (engagements) ---------------------------------------------------------------------------

def _engagement_context(conn, ctx: Context) -> None:
    visible = {client["id"] for client in ctx.clients}
    ids, existing = set(), {}
    for row in conn.execute("""
        SELECT id, client_id, service_id, contract_start, status FROM engagements WHERE deleted_at IS NULL
    """):
        if row["client_id"] not in visible:
            continue
        ids.add(row["id"].upper())
        existing.setdefault((row["client_id"], row["service_id"]), []).append(
            (repo.parse_date(row["contract_start"]), row["status"])
        )
    ctx.existing.update(ids=ids, engagements=existing)


def _owners(value: str, ctx: Context) -> list[str]:
    names = []
    for part in re.split(r"[;,\n]", value):
        if part.strip():
            name = _staff(part.strip(), ctx)
            if name not in names:
                names.append(name)
    if len(names) > repo.MAX_ENGAGEMENT_OWNERS:
        raise Problem("A service can have at most 10 agents.")
    return names


def _known_id(values: dict[str, str], ctx: Context):
    return ("Already in the CRM.", []) if values.get("id") and values["id"].upper() in ctx.existing["ids"] else None


def _prepare_engagement(values: dict[str, str], ctx: Context) -> Prepared:
    client = _client_ref(values, ctx, required=True)
    _required("engagements", values, ("service",))
    service = _service(values["service"], ctx)
    owners = _owners(values.get("owners", ""), ctx)
    start = _date(values, "contractStart", "Start date") or repo.today()
    end = _date(values, "contractEnd", "End date") or start + timedelta(days=365)
    if end < start:
        raise Problem("The end date must be on or after the start date.")
    status = _choice(values, "status", SERVICE_STATUSES, "Active", "Status")
    payload = {
        "clientId": client["id"],
        "serviceId": service["id"],
        "contractStart": start.isoformat(),
        "contractEnd": end.isoformat(),
        "status": status,
    }
    if owners:
        payload["owners"] = owners
    if values.get("fee"):
        payload["fee"] = values["fee"]
    return Prepared(payload, f"{service['name']} · {client['companyName']}", {
        "id": values.get("id", "").upper(),
        "pair": (client["id"], service["id"]),
        "start": start,
        "open": status != "Completed",
        "client": client["companyName"],
        "service": service["name"],
    })


def _engagement_duplicate(prepared: Prepared, ctx: Context, row: int):
    facts = prepared.facts

    def clash(start, is_open):
        return start == facts["start"] or (is_open and facts["open"])

    for start, status in ctx.existing["engagements"].get(facts["pair"], []):
        if clash(start, status != "Completed"):
            if status != "Completed" and facts["open"]:
                return "{0} already has an open {1} service.", [facts["client"], tr(facts["service"])]
            return "{0} already has {1} starting {2}.", [facts["client"], tr(facts["service"]), {"date": repo.full_date(start)}]
    for earlier_row, start, is_open in ctx.seen.get(facts["pair"], []):
        if clash(start, is_open):
            return "Same service as row {0}.", [earlier_row]
    ctx.seen.setdefault(facts["pair"], []).append((row, facts["start"], facts["open"]))
    return None


def _create_engagement(conn, prepared: Prepared, ctx: Context, options: dict) -> None:
    payload = {
        **prepared.payload,
        "actor": ctx.actor,
        # A finished service has nothing left to collect.
        "generateChecklist": options["generateChecklist"] and prepared.payload["status"] != "Completed",
    }
    repo.create_engagement(payload, connection=conn, stamp_completion=options["billCompleted"])


# Tasks --------------------------------------------------------------------------------------------

def _task_context(conn, ctx: Context) -> None:
    visible = {client["id"] for client in ctx.clients} | {""}
    ids, existing = set(), {}
    for row in conn.execute("""
        SELECT id, client_id, title, due_full_date FROM tasks WHERE deleted_at IS NULL
    """):
        if row["client_id"] not in visible:
            continue
        ids.add(row["id"].upper())
        existing.setdefault((row["client_id"], _key(row["title"]), repo.parse_date(row["due_full_date"])), True)
    ctx.existing.update(ids=ids, tasks=existing)


def _prepare_task(values: dict[str, str], ctx: Context) -> Prepared:
    _required("tasks", values, ("title", "assignee", "dueDate"))
    client = _client_ref(values, ctx, required=False)
    assignee = _staff(values["assignee"], ctx)
    due = _date(values, "dueDate", "Due date")
    payload = {
        "title": values["title"],
        "clientId": client["id"] if client else "",
        "serviceName": _service(values["serviceName"], ctx)["name"] if values.get("serviceName") else "",
        "assignee": assignee,
        "dueDate": due.isoformat(),
        "priority": _choice(values, "priority", TASK_PRIORITIES, "Normal", "Priority"),
        "status": _choice(values, "status", TASK_STATUSES, "Not Started", "Status"),
        "notes": values.get("notes", ""),
    }
    company = client["companyName"] if client else ""
    return Prepared(payload, f"{values['title']} · {company}" if company else values["title"], {
        "id": values.get("id", "").upper(),
        "key": (client["id"] if client else "", _key(values["title"]), due),
        "client": company,
        "due": due,
    })


def _task_duplicate(prepared: Prepared, ctx: Context, row: int):
    facts = prepared.facts
    if facts["key"] in ctx.existing["tasks"]:
        owner = facts["client"] or tr("Internal")
        return "{0} already has this task, due {1}.", [owner, {"date": repo.full_date(facts["due"])}]
    if facts["key"] in ctx.seen:
        return "Same task as row {0}.", [ctx.seen[facts["key"]]]
    ctx.seen[facts["key"]] = row
    return None


def _create_task(conn, prepared: Prepared, ctx: Context, options: dict) -> None:
    repo.create_task({**prepared.payload, "actor": ctx.actor}, connection=conn)


# load existing records, find a row that is already in the CRM before checking it,
# check and prepare a row, find a duplicate among existing records and earlier rows, create.
KINDS = {
    "clients": (_client_context, _client_existing, _prepare_client, _client_duplicate, _create_client),
    "contacts": (_contact_context, _contact_existing, _prepare_contact, _contact_duplicate, _create_contact),
    "engagements": (_engagement_context, _known_id, _prepare_engagement, _engagement_duplicate, _create_engagement),
    "tasks": (_task_context, _known_id, _prepare_task, _task_duplicate, _create_task),
}


def run(kind: str, payload: dict, actor: str, visible_client_ids: set[str]) -> dict:
    """Check (and with `commit`, import) spreadsheet rows. Returns one result per row."""
    load, existing, prepare, duplicate, create = KINDS[kind]
    rows = _rows(kind, payload)
    options = _options(kind, payload)
    commit = payload.get("commit", False)
    if not isinstance(commit, bool):
        raise ValueError("The import options are not valid.")
    with get_connection() as conn:
        if commit:
            for table in LOCKS[kind]:
                lock_writes(conn, table)
        clients = [client for client in repo.list_clients(conn) if client["id"] in visible_client_ids]
        staff = {
            _key(row["name"]): row["name"]
            for row in conn.execute("SELECT name FROM users WHERE status = 'Active' AND role NOT IN ('User', 'Customer')")
        }
        ctx = Context(kind, actor, clients, repo.list_services(conn), staff)
        ctx.existing["client_index"] = ctx.client_index()
        load(conn, ctx)

        results, ready = [], []
        for number, values in rows:
            result = {"row": number, "label": "", "status": "error", "message": "", "params": []}
            try:
                _check_lengths(kind, values)
                # A row already in the CRM is skipped even when it would not pass the checks.
                found = existing(values, ctx)
                if found:
                    raise Skipped(found[0], *found[1])
                prepared = prepare(values, ctx)
                result["label"] = prepared.label
                found = duplicate(prepared, ctx, number)
                if found:
                    result.update(status="duplicate", message=found[0], params=found[1])
                else:
                    result["status"] = "ready"
                    ready.append(prepared)
            except Skipped as skipped:
                result.update(status="duplicate", message=skipped.message, params=skipped.params,
                              label=next((values[key] for key in ("companyName", "name", "title", "service") if values.get(key)), ""))
            except Problem as problem:
                result.update(message=problem.message, params=problem.params)
                if not result["label"]:
                    result["label"] = next((values[key] for key in ("companyName", "name", "title", "service") if values.get(key)), "")
            results.append(result)

        if commit:
            for prepared in ready:
                create(conn, prepared, ctx, options)
    counts = {status: sum(item["status"] == status for item in results) for status in ("ready", "duplicate", "error")}
    return {"rows": results, "counts": counts, "imported": len(ready) if commit else 0}
