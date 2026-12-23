"""Files: personal folders, team folders, client folders, and sharing across the workspace.

Every staff member has **My files** (space ``user:<id>``), each staff role has a team folder
(``role:<Role>``), **All staff** (``team``) belongs to every staff member, and every client
company has a folder (``client:<id>``). A file or folder can be shared with a person, a staff
role, all staff, or a client company; client companies only ever view and download, from the
portal's Files.

Access is worked out on every request from the item and its parent folders:

- My files: the owner does everything. Nobody else sees them unless they are shared,
  except that Administrators reach the files of a deleted account.
- Team folders: members view, upload and create folders. People rename, delete and share
  what they added; Administrators manage everything in team folders and see every role folder.
- Client folders: staff who work with the client (the companies they see elsewhere in the
  workspace) use it like a team folder. The company sees everything in it from the portal, view
  only, so it is never shared with another company. Beside it, **Sent by the client** lists the
  company's checklist uploads (for roles that see documents) and message attachments (for roles
  that see its conversations), read only.
- **Invoices and receipts**: for billing staff, the invoices and receipts of their clients that
  someone exported or shared, all together and in each client's folder. They come from
  crm/billing_files.py, which prints them from the live records.
- Shares: ``view`` opens and downloads; ``edit`` also uploads and creates folders inside, and
  people rename or delete what they added. Only the owner shares further. Sharing a folder
  shares everything inside it.
- **Links**: whoever may share a file can make a link that opens it for anyone, without signing in,
  until it expires or is stopped (crm/receipt_links.py). **Shared by link** lists the working ones.
  Folders have no links. A link opens nothing once its file, or a folder above it, is deleted.

Nothing is removed. Deleting marks the item, and everything inside a deleted folder
disappears with it; a removed share is marked too, so who had access stays on record.
Folders never move, so a parent chain cannot loop.
"""

from dataclasses import dataclass
from datetime import datetime, timezone
from uuid import uuid4

from . import billing_files, files, receipt_links, telegram_alerts
from .access import ADMIN, AGENT, FINANCE, MANAGER
from .database import get_connection
from .repository import _record_activity, customer_files, get_customer_file

STAFF_ROLES = (ADMIN, MANAGER, AGENT, FINANCE)
ROLE_LABELS = {ADMIN: "Administrators", MANAGER: "Managers", AGENT: "Agents", FINANCE: "Finance"}
TEAM = "team"
LINKS = "links"       # what the viewer shared, or may stop sharing, by link
CLIENTS = "clients"   # the place listing the folders of the clients a staff member works with
CLIENT = "client:"    # a client company's folder: space and place 'client:<client id>'
SENT = "sent:"        # what a client sent us, read only: place 'sent:<client id>'
BILLING = "billing"   # exported and shared invoices and receipts; one client's: place 'billing:<client id>'
BILLING_LABEL = "Invoices and receipts"
MAX_DEPTH = 20
MAX_SHARES = 100
LEVELS = {"": 0, "view": 1, "edit": 2}
SHARE_TYPES = ("user", "role", "staff", "client")


class NotFound(LookupError):
    """The item does not exist, is deleted, or the viewer cannot see it (always a 404)."""


class Forbidden(PermissionError):
    """The viewer can see the item but not make this change (a 403)."""


@dataclass(frozen=True)
class Viewer:
    id: str
    name: str
    role: str
    client_id: str = ""  # a portal account's company
    # Staff: the client companies they work with, and whether their role sees those clients'
    # checklist uploads (documents) and conversation attachments elsewhere in the workspace.
    client_ids: frozenset = frozenset()
    sees_documents: bool = False
    sees_messages: bool = False
    sees_billing: bool = False

    @property
    def staff(self) -> bool:
        return self.role in STAFF_ROLES

    @property
    def admin(self) -> bool:
        return self.role == ADMIN


@dataclass(frozen=True)
class Rights:
    edit: bool = False    # add files and folders inside
    manage: bool = False  # rename and delete
    share: bool = False   # change who it is shared with
    space: str = ""       # 'own' or 'edit' when reached through My files or a team folder


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def clean_name(value) -> str:
    name = value.strip() if isinstance(value, str) else ""
    if (not name or len(name) > 255 or name in (".", "..") or "/" in name or "\\" in name
            or any(ord(char) < 32 or char == "\x7f" for char in name)):
        raise ValueError("Enter a name up to 255 characters, without slashes.")
    return name


def _chain(conn, item_id: str) -> list:
    """The item first, then each parent folder up to the top of its space."""
    if not isinstance(item_id, str) or not item_id:
        return []
    return conn.execute("""
        WITH RECURSIVE chain AS (
            SELECT d.*, 0 AS depth FROM drive_items d WHERE d.id = ?
            UNION ALL
            SELECT d.*, c.depth + 1 FROM drive_items d JOIN chain c ON d.id = c.parent_id WHERE c.depth < 64
        )
        SELECT * FROM chain ORDER BY depth
    """, (item_id,)).fetchall()


def _shares(conn, ids) -> dict:
    """Active shares by item, without people or companies that were deleted."""
    ids = list(dict.fromkeys(ids))
    if not ids:
        return {}
    marks = ", ".join("?" for _ in ids)
    result = {}
    for row in conn.execute(f"""
        SELECT s.*, c.company_name AS client_name, u.name AS user_name
        FROM drive_shares s
        LEFT JOIN clients c ON s.target_type = 'client' AND c.id = s.target_id
        LEFT JOIN users u ON s.target_type = 'user' AND u.id = s.target_id
        WHERE s.item_id IN ({marks}) AND s.removed_at IS NULL
          AND (s.target_type <> 'client' OR (c.id IS NOT NULL AND c.deleted_at IS NULL))
          AND (s.target_type <> 'user' OR (u.id IS NOT NULL AND u.deleted_at IS NULL))
        ORDER BY s.created_at,
                 CASE s.target_type WHEN 'user' THEN 1 WHEN 'role' THEN 2 WHEN 'staff' THEN 3 ELSE 4 END,
                 lower(coalesce(u.name, c.company_name, s.target_id)), s.id
    """, tuple(ids)):
        result.setdefault(row["item_id"], []).append(row)
    return result


def _matches(viewer: Viewer, share) -> str:
    kind, target = share["target_type"], share["target_id"]
    if viewer.staff:
        if (kind == "user" and target == viewer.id) or (kind == "role" and target == viewer.role) or kind == "staff":
            return share["access"]
        return ""
    # Client companies only view, whatever a stored row says.
    return "view" if kind == "client" and viewer.client_id and target == viewer.client_id else ""


def _share_level(viewer, rows, shares) -> int:
    return max((LEVELS[_matches(viewer, share)] for row in rows for share in shares.get(row["id"], ())), default=0)


def _owner_gone(conn, space: str) -> bool:
    row = conn.execute("SELECT deleted_at FROM users WHERE id = ?", (space[5:],)).fetchone()
    return not row or bool(row["deleted_at"])


def _space_level(conn, viewer: Viewer, space: str) -> str:
    """'own' (My files, or a deleted account's files for an Administrator), 'edit' (team member, or
    staff who work with the client of a client folder), 'view' (a company in its own folder) or ''."""
    if not space:
        return ""
    if space.startswith(CLIENT):
        client_id = space[len(CLIENT):]
        if viewer.staff:
            return "edit" if client_id in viewer.client_ids else ""
        return "view" if viewer.client_id and client_id == viewer.client_id else ""
    if not viewer.staff:
        return ""
    if space == f"user:{viewer.id}":
        return "own"
    if space.startswith("user:"):
        return "own" if viewer.admin and _owner_gone(conn, space) else ""
    if space == TEAM:
        return "edit"
    if space.startswith("role:") and space[5:] in STAFF_ROLES:
        return "edit" if viewer.admin or space[5:] == viewer.role else ""
    return ""


def _decide(viewer: Viewer, item, space_level: str, level: int) -> Rights | None:
    if space_level == "own":
        return Rights(edit=True, manage=True, share=True, space="own")
    level = max(level, LEVELS[space_level])
    if not level:
        return None
    edit = level == LEVELS["edit"]
    mine = item["created_by"] == viewer.id
    team = space_level == "edit"
    return Rights(edit=edit, manage=edit and (mine or (team and viewer.admin)),
                  share=team and (mine or viewer.admin), space=space_level)


def _gone(conn, chain) -> bool:
    """Deleted, inside a deleted folder, or in the folder of a deleted client: hidden from everyone."""
    if not chain or any(row["deleted_at"] for row in chain):
        return True
    space = chain[0]["space"]
    return space.startswith(CLIENT) and not conn.execute(
        "SELECT id FROM clients WHERE id = ? AND deleted_at IS NULL", (space[len(CLIENT):],)).fetchone()


def _rights(conn, viewer: Viewer, chain, shares=None) -> Rights | None:
    if _gone(conn, chain):
        return None
    if shares is None:
        shares = _shares(conn, [row["id"] for row in chain])
    return _decide(viewer, chain[0], _space_level(conn, viewer, chain[0]["space"]), _share_level(viewer, chain, shares))


def _people(conn, ids) -> dict:
    ids = sorted({value for value in ids if value})
    if not ids:
        return {}
    marks = ", ".join("?" for _ in ids)
    return {row["id"]: row["name"] for row in conn.execute(f"SELECT id, name FROM users WHERE id IN ({marks})", tuple(ids))}


def _share_json(share, inherited=False) -> dict:
    kind, target = share["target_type"], share["target_id"]
    label = {"user": share["user_name"] or "", "role": ROLE_LABELS.get(target, target),
             "staff": "All staff", "client": share["client_name"] or ""}[kind]
    return {"type": kind, "id": target, "label": label, "access": share["access"], **({"inherited": True} if inherited else {})}


def _item_json(row, rights: Rights, people: dict, shares: dict, viewer: Viewer, links: dict | None = None) -> dict:
    data = {
        "id": row["id"],
        "kind": row["kind"],
        "name": row["name"],
        "size": files.size_label(row["byte_size"]) if row["kind"] == "file" else "",
        "bytes": int(row["byte_size"]),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "addedBy": people.get(row["created_by"], ""),
        "canEdit": rights.edit,
        "canManage": rights.manage,
        "canShare": rights.share,
    }
    if row["kind"] == "folder":
        data["itemCount"] = int(row["item_count"] or 0)
    elif rights.share:
        data["link"] = (links or {}).get(row["id"])  # only for people who may stop it
    # Who else has an item is shown to staff only; client companies never see it.
    if viewer.staff:
        data["sharedWith"] = [_share_json(share) for share in shares.get(row["id"], ())]
        if row["space"].startswith(CLIENT):
            data["clientFolder"] = True  # its company sees it already; shared with colleagues only
    return data


NEWEST = "d.kind = 'file', d.updated_at DESC, d.created_seq DESC"  # folders first, then files, each newest first
CHILD_COUNT = "(SELECT COUNT(*) FROM drive_items c WHERE c.parent_id = d.id AND c.deleted_at IS NULL) AS item_count"


def _place_id(viewer: Viewer, space: str) -> str:
    return "mine" if space == f"user:{viewer.id}" else space


def _place_space(viewer: Viewer, place: str) -> str:
    if place == "mine":
        return f"user:{viewer.id}" if viewer.staff else ""
    if place == TEAM or place.startswith(("role:", "user:", CLIENT)):
        return place
    return ""


def places(conn, viewer: Viewer) -> list:
    if not viewer.staff:
        return [{"id": "shared", "label": "Shared with you"}]
    result = [
        {"id": "mine", "label": "My files"},
        {"id": "shared", "label": "Shared with me"},
        {"id": LINKS, "label": "Shared by link"},
        {"id": CLIENTS, "label": "Clients"},
        *([{"id": BILLING, "label": BILLING_LABEL}] if viewer.sees_billing else []),
        {"id": TEAM, "label": "All staff", "team": True},
    ]
    result += [{"id": f"role:{role}", "label": ROLE_LABELS[role], "team": True}
               for role in (STAFF_ROLES if viewer.admin else (viewer.role,))]
    if viewer.admin:
        # A deleted account's files stay reachable, so nothing is lost when someone leaves.
        result += [{"id": f"user:{row['id']}", "label": row["name"], "formerMember": True} for row in conn.execute("""
            SELECT DISTINCT u.id, u.name FROM drive_items d JOIN users u ON d.space = 'user:' || u.id
            WHERE d.deleted_at IS NULL AND u.deleted_at IS NOT NULL ORDER BY u.name, u.id
        """)]
    return result


def _place_label(conn, viewer: Viewer, space: str) -> str:
    if space == f"user:{viewer.id}":
        return "My files"
    if space == TEAM:
        return "All staff"
    if space.startswith("role:"):
        return ROLE_LABELS.get(space[5:], space[5:])
    if space.startswith(CLIENT):
        return _client_name(conn, space[len(CLIENT):])
    return _people(conn, [space[5:]]).get(space[5:], "")


def _client_name(conn, client_id: str) -> str:
    row = conn.execute("SELECT company_name FROM clients WHERE id = ?", (client_id,)).fetchone()
    return row["company_name"] if row else ""


def _top_path(conn, viewer: Viewer, space: str) -> list:
    """The path to the top of a space. A company reaches its own folder through Shared with you."""
    if not viewer.staff:
        return [{"place": "shared", "label": "Shared with you"}]
    if space.startswith(CLIENT):
        return [{"place": CLIENTS, "label": "Clients"},
                {"place": space, "label": _place_label(conn, viewer, space), "plain": True}]
    crumb = {"place": _place_id(viewer, space), "label": _place_label(conn, viewer, space)}
    # A former member's name is shown as written, never translated.
    return [{**crumb, "plain": True} if space.startswith("user:") and crumb["place"] != "mine" else crumb]


def _client_reach(conn, space: str) -> list:
    """A client folder reaches its company, view only: shown to staff like a share from above."""
    if not space.startswith(CLIENT):
        return []
    client_id = space[len(CLIENT):]
    return [{"type": "client", "id": client_id, "label": _client_name(conn, client_id), "access": "view", "inherited": True}]


def _top_rows(conn, space: str) -> list:
    return conn.execute(f"""
        SELECT d.*, {CHILD_COUNT} FROM drive_items d WHERE d.space = ? AND d.parent_id IS NULL AND d.deleted_at IS NULL
        ORDER BY {NEWEST}
    """, (space,)).fetchall()


def _virtual(item_id: str, name: str, place: str, **extra) -> dict:
    """A read-only entry that opens another place: a client folder, or what a client sent."""
    return {"id": item_id, "kind": "folder", "name": name, "place": place, "size": "", "bytes": 0,
            "createdAt": "", "updatedAt": "", "addedBy": "", "canEdit": False, "canManage": False,
            "canShare": False, "sharedWith": [], **extra}


def _sees_sent(viewer: Viewer) -> bool:
    return viewer.sees_documents or viewer.sees_messages


def _client_folders(conn, viewer: Viewer) -> list:
    """The folder of every client the staff member works with, by company name."""
    ids = sorted(viewer.client_ids)
    if not ids:
        return []
    marks = ", ".join("?" for _ in ids)
    rows = conn.execute(f"""
        SELECT c.id, c.code, c.company_name, COUNT(d.id) AS item_count
        FROM clients c
        LEFT JOIN drive_items d ON d.space = 'client:' || c.id AND d.parent_id IS NULL AND d.deleted_at IS NULL
        WHERE c.id IN ({marks}) AND c.deleted_at IS NULL
        GROUP BY c.id, c.code, c.company_name
        ORDER BY lower(c.company_name), c.id
    """, tuple(ids)).fetchall()
    # The count matches what opening the folder shows: Sent by the client, and Invoices and receipts, included.
    billed = billing_files.counts(conn, ids) if viewer.sees_billing else {}
    extra = 1 if _sees_sent(viewer) else 0
    return [_virtual(f"{CLIENT}{row['id']}", row["company_name"], f"{CLIENT}{row['id']}", client=True,
                     code=row["code"], itemCount=int(row["item_count"]) + extra + (row["id"] in billed)) for row in rows]


def _sent(conn, viewer: Viewer, client_id: str) -> list | None:
    """What the client sent us, as far as the viewer's role sees it elsewhere; None without access."""
    kinds = {kind for kind, seen in (("document", viewer.sees_documents), ("message", viewer.sees_messages)) if seen}
    if not viewer.staff or client_id not in viewer.client_ids or not kinds:
        return None
    return [{
        "id": f"{item['kind']}:{item['id']}", "kind": "file", "name": item["fileName"], "size": item["fileSize"],
        "bytes": item["bytes"], "createdAt": item["uploadedAt"], "updatedAt": item["uploadedAt"],
        "addedBy": item["uploadedBy"], "source": item["kind"], "title": item["title"], "serviceName": item["serviceName"],
        "download": f"/drive/sent/{client_id}/{item['kind']}/{item['id']}",
        "canEdit": False, "canManage": False, "canShare": False, "sharedWith": [],
    } for item in customer_files(conn, client_id) if item["kind"] in kinds]


def sent_file(viewer: Viewer, client_id: str, kind: str, file_id: str):
    """Download one file the client sent, for staff whose role sees that kind of file for this client."""
    seen = {"document": viewer.sees_documents, "message": viewer.sees_messages}
    if not viewer.staff or client_id not in viewer.client_ids or not seen.get(kind):
        return None
    return get_customer_file(client_id, kind, file_id)


def _listing(conn, viewer: Viewer, rows, inherited: int, space_level: str) -> list:
    shares = _shares(conn, [row["id"] for row in rows])
    people = _people(conn, [row["created_by"] for row in rows])
    links = receipt_links.working_files(conn, [row["id"] for row in rows]) if viewer.staff else {}
    items = []
    for row in rows:
        rights = _decide(viewer, row, space_level, max(inherited, _share_level(viewer, [row], shares)))
        if rights:
            items.append(_item_json(row, rights, people, shares, viewer, links))
    return items


def _linked(conn, viewer: Viewer) -> list:
    """Files with a working link that the viewer may stop, newest link first. Billing staff also get the
    invoices and receipts of their clients that have one."""
    links = receipt_links.working_files(conn)
    rows = conn.execute("""
        SELECT d.* FROM drive_items d WHERE d.id = ANY(?) AND (? OR d.space = ? OR d.created_by = ?)
    """, (list(links), viewer.admin, f"user:{viewer.id}", viewer.id)).fetchall()
    people = _people(conn, [row["created_by"] for row in rows])
    items = []
    for row in rows:
        chain = _chain(conn, row["id"])
        shares = _shares(conn, [step["id"] for step in chain])
        rights = _rights(conn, viewer, chain, shares)
        if rights and rights.share:
            items.append(_item_json(row, rights, people, shares, viewer, links))
    if viewer.sees_billing:
        items += [item for item in billing_files.listing(viewer.client_ids) if item["billing"]["link"]]
    return sorted(items, key=lambda item: (item.get("link") or item["billing"]["link"])["createdAt"], reverse=True)


def _shared_with(conn, viewer: Viewer) -> list:
    """The top items shared with the viewer that they do not already reach through their own folders."""
    if viewer.staff:
        condition, params = ("(s.target_type = 'user' AND s.target_id = ?) OR (s.target_type = 'role' AND s.target_id = ?)"
                             " OR s.target_type = 'staff'"), (viewer.id, viewer.role)
    elif viewer.client_id:
        condition, params = "s.target_type = 'client' AND s.target_id = ?", (viewer.client_id,)
    else:
        return []
    found = {}
    for row in conn.execute(f"""
        SELECT s.item_id, s.created_by, s.created_at FROM drive_shares s
        WHERE s.removed_at IS NULL AND ({condition}) ORDER BY s.created_at DESC, s.id
    """, params):
        found.setdefault(row["item_id"], row)
    items = []
    for item_id, share in found.items():
        chain = _chain(conn, item_id)
        if _gone(conn, chain) or _space_level(conn, viewer, chain[0]["space"]):
            continue
        shares = _shares(conn, [row["id"] for row in chain])
        if not _share_level(viewer, chain[:1], shares) or _share_level(viewer, chain[1:], shares):
            continue  # shown inside the shared folder above it instead
        row = conn.execute(f"SELECT d.*, {CHILD_COUNT} FROM drive_items d WHERE d.id = ?", (item_id,)).fetchone()
        rights = _decide(viewer, row, "", _share_level(viewer, chain, shares))
        people = _people(conn, [row["created_by"], share["created_by"]])
        items.append({**_item_json(row, rights, people, shares, viewer),
                      "sharedBy": people.get(share["created_by"], ""), "sharedAt": share["created_at"]})
    return items


def browse(viewer: Viewer, place: str = "", folder_id: str = "") -> dict | None:
    """One place (My files, Shared with me, Shared by link, a team folder, Clients, a client's folder, what a client sent,
    or invoices and receipts) or one folder, with what the viewer may do there."""
    with get_connection(snapshot=True) as conn:
        result = {"places": places(conn, viewer), "sharedWith": [], "canEdit": False}
        if folder_id:
            chain = _chain(conn, folder_id)
            if not chain or chain[0]["kind"] != "folder":
                return None
            shares = _shares(conn, [row["id"] for row in chain])
            rights = _rights(conn, viewer, chain, shares)
            if rights is None:
                return None
            space = chain[0]["space"]
            if rights.space:
                path = _top_path(conn, viewer, space) + [{"id": row["id"], "name": row["name"]} for row in reversed(chain)]
                place = _place_id(viewer, space) if viewer.staff else "shared"
            else:
                # Reached through a share: the path starts at the highest folder shared with the viewer.
                top = max(index for index, row in enumerate(chain) if _share_level(viewer, [row], shares))
                path = [{"place": "shared", "label": "Shared with me" if viewer.staff else "Shared with you"}]
                path += [{"id": row["id"], "name": row["name"]} for row in reversed(chain[:top + 1])]
                place = "shared"
            rows = conn.execute(f"""
                SELECT d.*, {CHILD_COUNT} FROM drive_items d WHERE d.parent_id = ? AND d.deleted_at IS NULL
                ORDER BY {NEWEST}
            """, (folder_id,)).fetchall()
            items = _listing(conn, viewer, rows, _share_level(viewer, chain, shares), rights.space)
            if viewer.staff:
                result["sharedWith"] = _client_reach(conn, space) + [
                    _share_json(share, index > 0) for index, row in enumerate(chain) for share in shares.get(row["id"], ())]
            return {**result, "place": place, "folderId": folder_id, "path": path, "items": items,
                    "canEdit": rights.edit, "canShare": rights.share}
        if place == "shared":
            label = "Shared with me" if viewer.staff else "Shared with you"
            items = _shared_with(conn, viewer)
            if not viewer.staff:
                # The company's own folder and what was shared with it from other folders, in one list.
                items = _listing(conn, viewer, _top_rows(conn, f"{CLIENT}{viewer.client_id}"), 0, "view") + items
                items.sort(key=lambda item: item.get("sharedAt") or item["updatedAt"], reverse=True)
                items.sort(key=lambda item: item["kind"] == "file")
            return {**result, "place": "shared", "folderId": "", "path": [{"place": "shared", "label": label}],
                    "items": items}
        if not viewer.staff:
            return None
        if place == LINKS:
            return {**result, "place": LINKS, "folderId": "", "path": [{"place": LINKS, "label": "Shared by link"}],
                    "items": _linked(conn, viewer)}
        if place == CLIENTS:
            return {**result, "place": CLIENTS, "folderId": "", "path": [{"place": CLIENTS, "label": "Clients"}],
                    "items": _client_folders(conn, viewer)}
        if place.startswith(SENT):
            client_id = place[len(SENT):]
            sent = _sent(conn, viewer, client_id)
            if sent is None:
                return None
            return {**result, "place": place, "folderId": "", "items": sent,
                    "path": _top_path(conn, viewer, f"{CLIENT}{client_id}") + [{"place": place, "label": "Sent by the client"}]}
        if place.partition(":")[0] == BILLING:
            client_id = place.partition(":")[2]
            if not viewer.sees_billing or (client_id and client_id not in viewer.client_ids):
                return None
            path = [*(_top_path(conn, viewer, f"{CLIENT}{client_id}") if client_id else ()), {"place": place, "label": BILLING_LABEL}]
            return {**result, "place": place, "folderId": "", "path": path,
                    "items": billing_files.listing([client_id] if client_id else viewer.client_ids)}
        space = _place_space(viewer, place)
        level = _space_level(conn, viewer, space)
        if not level:
            return None
        items = _listing(conn, viewer, _top_rows(conn, space), 0, level)
        if space.startswith(CLIENT):
            client_id = space[len(CLIENT):]
            billed = billing_files.counts(conn, [client_id]).get(client_id) if viewer.sees_billing else 0
            if billed:
                items = [_virtual(f"{BILLING}:{client_id}", BILLING_LABEL, f"{BILLING}:{client_id}", translate=True, itemCount=billed)] + items
            sent = _sent(conn, viewer, client_id)
            if sent is not None:
                items = [_virtual(f"{SENT}{client_id}", "Sent by the client", f"{SENT}{client_id}",
                                  translate=True, sent=True, itemCount=len(sent))] + items
            result["sharedWith"] = _client_reach(conn, space)
        return {**result, "place": _place_id(viewer, space), "folderId": "", "path": _top_path(conn, viewer, space),
                "items": items, "canEdit": level in ("own", "edit")}


def _target(conn, viewer: Viewer, payload: dict) -> tuple:
    """The space and parent folder a new item goes into, after checking the viewer may add there."""
    parent_id = payload.get("parentId") or ""
    if parent_id:
        if not isinstance(parent_id, str):
            raise ValueError("Invalid request fields.")
        chain = _chain(conn, parent_id)
        rights = _rights(conn, viewer, chain) if chain and chain[0]["kind"] == "folder" else None
        if rights is None:
            raise NotFound()
        if not rights.edit:
            raise Forbidden("You can view this folder but not add to it.")
        if len(chain) >= MAX_DEPTH:
            raise ValueError("Folders can be nested up to 20 levels deep.")
        # Hold the folder so it cannot be deleted while something is added to it.
        if not conn.execute("SELECT id FROM drive_items WHERE id = ? AND deleted_at IS NULL FOR SHARE", (parent_id,)).fetchone():
            raise NotFound()
        return chain[0]["space"], parent_id
    place = payload.get("place") or ""
    space = _place_space(viewer, place) if isinstance(place, str) else ""
    level = _space_level(conn, viewer, space)
    if not level:
        raise NotFound()
    if level not in ("own", "edit"):
        raise Forbidden("You can view this folder but not add to it.")
    return space, None


def _for_client(conn, viewer: Viewer, space: str, action: str, name: str) -> None:
    """What reaches a client through its folder is recorded on that client's activity, like a share."""
    if space.startswith(CLIENT):
        client_id = space[len(CLIENT):]
        _record_activity(conn, viewer.name, action, f"{_client_name(conn, client_id)} · {name}", client_id)


def _insert(conn, viewer: Viewer, space: str, parent_id, kind: str, name: str, key: str = "", size: int = 0) -> str:
    item_id = f"DRV-{uuid4().hex}"
    now = _now()
    conn.execute("""
        INSERT INTO drive_items (id, kind, parent_id, space, name, storage_key, byte_size, created_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (item_id, kind, parent_id, space, name, key, size, viewer.id, now, now))
    return item_id


def create_folder(viewer: Viewer, payload: dict) -> dict:
    name = clean_name(payload.get("name"))
    with get_connection() as conn:
        space, parent_id = _target(conn, viewer, payload)
        item_id = _insert(conn, viewer, space, parent_id, "folder", name)
        _for_client(conn, viewer, space, "added a folder for", name)
        return {"id": item_id}


def add_file(viewer: Viewer, payload: dict) -> dict:
    upload_id = payload.get("uploadId")
    if not isinstance(upload_id, str) or not upload_id:
        raise ValueError("Choose a file to upload.")
    with get_connection() as conn:
        space, parent_id = _target(conn, viewer, payload)
        stored = files.claim(conn, files.Attachment(upload_id=upload_id, uploader=viewer.id))
        item_id = _insert(conn, viewer, space, parent_id, "file", stored.name, stored.key, stored.size)
        _for_client(conn, viewer, space, "added a file for", stored.name)
        return {"id": item_id}


def _managed(conn, viewer: Viewer, item_id: str, verb: str):
    chain = _chain(conn, item_id)
    rights = _rights(conn, viewer, chain)
    if rights is None:
        raise NotFound()
    if not rights.manage:
        raise Forbidden(f"Only the person who added this, or the folder's owner, can {verb} it.")
    if not conn.execute("SELECT id FROM drive_items WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (item_id,)).fetchone():
        raise NotFound()
    return chain[0]


def rename(viewer: Viewer, item_id: str, payload: dict) -> dict:
    name = clean_name(payload.get("name"))
    with get_connection() as conn:
        _managed(conn, viewer, item_id, "rename")
        conn.execute("UPDATE drive_items SET name = ?, updated_at = ? WHERE id = ?", (name, _now(), item_id))
        return {"id": item_id}


def delete(viewer: Viewer, item_id: str) -> dict:
    with get_connection() as conn:
        item = _managed(conn, viewer, item_id, "delete")
        conn.execute("UPDATE drive_items SET deleted_at = ?, deleted_by = ? WHERE id = ?", (_now(), viewer.id, item_id))
        _for_client(conn, viewer, item["space"], f"removed a {item['kind']} for", item["name"])
        return {"id": item_id, "deleted": True}


def download(viewer: Viewer, item_id: str):
    with get_connection(snapshot=True) as conn:
        chain = _chain(conn, item_id)
        if not chain or chain[0]["kind"] != "file" or _rights(conn, viewer, chain) is None:
            return None
        return files.body(chain[0]["name"], chain[0]["storage_key"], None)


def linkable(viewer: Viewer, item_id: str) -> tuple:
    """A file the viewer may share by link: the client whose folder it is in, or '', and its name for History."""
    with get_connection(snapshot=True) as conn:
        item = _shared_item(conn, viewer, item_id)[0][0]
        if item["kind"] != "file":
            raise ValueError("Only files can be shared by link.")
        client_id = item["space"][len(CLIENT):] if item["space"].startswith(CLIENT) else ""
        return client_id, f"{_client_name(conn, client_id)} · {item['name']}" if client_id else item["name"]


def public_file(token: str) -> tuple | None:
    """The file a working link opens, as it is named now: what its page shows, and the file itself."""
    with get_connection(snapshot=True) as conn:
        link = receipt_links.opened_file(conn, token)
        chain = _chain(conn, link["item_id"]) if link else []
        if _gone(conn, chain):
            return None
        item = chain[0]
    # Named fields only: who added it and where it is kept stay inside.
    view = {"file": {"name": item["name"], "size": files.size_label(item["byte_size"]), "bytes": int(item["byte_size"]),
                     "createdAt": item["created_at"]}, "expiresAt": link["expires_at"]}
    return view, files.body(item["name"], item["storage_key"], None)


def share_targets(viewer: Viewer, clients: list) -> dict:
    """People, roles and client companies this staff member can share with."""
    marks = ", ".join("?" for _ in STAFF_ROLES)
    with get_connection(snapshot=True) as conn:
        people = conn.execute(f"""
            SELECT id, name, role FROM users WHERE deleted_at IS NULL AND role IN ({marks}) AND id <> ?
            ORDER BY lower(name), id
        """, (*STAFF_ROLES, viewer.id)).fetchall()
    return {
        "people": [{"id": row["id"], "label": row["name"], "role": row["role"]} for row in people],
        "roles": [{"id": role, "label": ROLE_LABELS[role]} for role in STAFF_ROLES],
        "clients": [{"id": client["id"], "label": client["companyName"]}
                    for client in sorted(clients, key=lambda client: client["companyName"].casefold())],
    }


def _shared_item(conn, viewer: Viewer, item_id: str):
    chain = _chain(conn, item_id)
    shares = _shares(conn, [row["id"] for row in chain])
    rights = _rights(conn, viewer, chain, shares)
    if rights is None:
        raise NotFound()
    if not rights.share:
        raise Forbidden("Only the owner can change who this is shared with.")
    return chain, shares


def _share_lists(conn, chain, shares) -> dict:
    return {"shares": [_share_json(share) for share in shares.get(chain[0]["id"], ())],
            "inherited": _client_reach(conn, chain[0]["space"]) + [
                _share_json(share, True) for row in chain[1:] for share in shares.get(row["id"], ())]}


def get_shares(viewer: Viewer, item_id: str) -> dict:
    with get_connection(snapshot=True) as conn:
        chain, shares = _shared_item(conn, viewer, item_id)
        return {"item": {"id": chain[0]["id"], "name": chain[0]["name"], "kind": chain[0]["kind"]}, **_share_lists(conn, chain, shares)}


def _wanted(payload: dict) -> dict:
    entries = payload.get("shares")
    if not isinstance(entries, list) or len(entries) > MAX_SHARES:
        raise ValueError("Share with up to 100 people, roles or companies.")
    wanted = {}
    for entry in entries:
        if not isinstance(entry, dict):
            raise ValueError("Invalid request fields.")
        kind, target, level = entry.get("type"), entry.get("id") or "", entry.get("access")
        if kind not in SHARE_TYPES or not isinstance(target, str) or level not in ("view", "edit"):
            raise ValueError("Choose who to share with and whether they can view or edit.")
        target = "" if kind == "staff" else target
        if kind == "client" and level != "view":
            raise ValueError("Client companies can only view shared files.")
        if kind == "role" and target not in STAFF_ROLES:
            raise ValueError("Choose a staff role to share with.")
        if kind in ("user", "client") and not target:
            raise ValueError("Choose who to share with and whether they can view or edit.")
        if (kind, target) in wanted:
            raise ValueError("Each person, role or company can be added once.")
        wanted[(kind, target)] = level
    return wanted


def set_shares(viewer: Viewer, item_id: str, payload: dict, visible_client_ids: set) -> dict:
    """Replace who an item is shared with. Removed or changed shares are marked, never deleted."""
    wanted = _wanted(payload)
    with get_connection() as conn:
        chain, _ = _shared_item(conn, viewer, item_id)
        item = chain[0]
        companies = {target for kind, target in wanted if kind == "client"}
        if companies and item["space"].startswith(CLIENT):
            # Its own company sees it already, and another company must never see it.
            raise ValueError("Everything in a client folder already reaches that client. Share it with colleagues only.")
        people = [target for kind, target in wanted if kind == "user"]
        if viewer.id in people:
            raise ValueError("You already have access to this.")
        if people:
            marks = ", ".join("?" for _ in people)
            found = conn.execute(f"""
                SELECT COUNT(*) AS total FROM users WHERE id IN ({marks}) AND deleted_at IS NULL
                  AND role IN ({", ".join("?" for _ in STAFF_ROLES)})
            """, (*people, *STAFF_ROLES)).fetchone()["total"]
            if found != len(people):
                raise ValueError("Choose people from your team to share with.")
        if companies - visible_client_ids:
            raise ValueError("Choose client companies you work with.")
        names = {}
        if companies:
            marks = ", ".join("?" for _ in companies)
            names = {row["id"]: row["company_name"] for row in conn.execute(
                f"SELECT id, company_name FROM clients WHERE id IN ({marks}) AND deleted_at IS NULL", tuple(companies))}
            if len(names) != len(companies):
                raise ValueError("Choose client companies you work with.")
        # Serialize share changes on this item.
        if not conn.execute("SELECT id FROM drive_items WHERE id = ? AND deleted_at IS NULL FOR UPDATE", (item_id,)).fetchone():
            raise NotFound()
        current = {(row["target_type"], row["target_id"]): row for row in conn.execute(
            "SELECT * FROM drive_shares WHERE item_id = ? AND removed_at IS NULL", (item_id,))}
        now = _now()
        for key, row in current.items():
            if wanted.get(key) != row["access"]:
                conn.execute("UPDATE drive_shares SET removed_at = ?, removed_by = ? WHERE id = ?", (now, viewer.id, row["id"]))
        for (kind, target), level in wanted.items():
            if current.get((kind, target)) is None or current[(kind, target)]["access"] != level:
                conn.execute("""
                    INSERT INTO drive_shares (id, item_id, target_type, target_id, access, created_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (f"SHR-{uuid4().hex}", item_id, kind, target, level, viewer.id, now))
        # What reaches a client company is recorded on that client's activity.
        noun = "folder" if item["kind"] == "folder" else "file"
        before = {target for kind, target in current if kind == "client"}
        for client_id in sorted(companies - before):
            _record_activity(conn, viewer.name, f"shared a {noun} with", f"{names[client_id]} · {item['name']}", client_id)
            telegram_alerts.company(conn, client_id, "file_shared", "/portal/files", file=item["name"])
        for (kind, target), _ in wanted.items():
            if kind == "user" and (kind, target) not in current:
                telegram_alerts.person(conn, target, "file_shared", "/files?place=shared", file=item["name"])
        if before - companies:
            gone = {row["id"]: row["company_name"] for row in conn.execute(
                f"SELECT id, company_name FROM clients WHERE id IN ({', '.join('?' for _ in before - companies)})",
                tuple(before - companies))}
            for client_id in sorted(before - companies):
                _record_activity(conn, viewer.name, f"stopped sharing a {noun} with",
                                 f"{gone.get(client_id, client_id)} · {item['name']}", client_id)
        chain = _chain(conn, item_id)
        return _share_lists(conn, chain, _shares(conn, [row["id"] for row in chain]))
