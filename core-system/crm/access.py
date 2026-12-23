"""Role definitions shared by the API and the workspace UI."""

ADMIN = "Administrator"
MANAGER = "Manager"
AGENT = "Agent"
FINANCE = "Finance Employee"
USER = "User"

AGENT_PERMISSIONS = {"clientsView", "servicesManage", "tasksManage", "communicationsManage", "internalChat"}
MANAGEMENT_PERMISSIONS = AGENT_PERMISSIONS | {
    "clientsAll", "clientsEdit", "confidentialDocs", "contractsManage", "tasksAssign",
    "contactsManage", "campaignsManage", "reservationsManage", "historyView", "reportsExport",
    # Soft-delete clients, services, documents, tasks, interactions, contacts and campaigns.
    "recordsDelete",
}
ROLE_PERMISSIONS = {
    ADMIN: MANAGEMENT_PERMISSIONS | {"billingManage", "userAdmin"},
    MANAGER: MANAGEMENT_PERMISSIONS,
    AGENT: AGENT_PERMISSIONS,
    FINANCE: {"clientsView", "billingManage", "reportsExport", "internalChat"},
    USER: {"portalAccess"},
}

LEGACY_ROLES = {"Service Employee": AGENT, "Customer": USER}


def normalize_role(role):
    return LEGACY_ROLES.get(role, role) if isinstance(role, str) else role


def permissions(role):
    return {key: True for key in sorted(ROLE_PERMISSIONS.get(normalize_role(role), ()))}


def allows(role, permission):
    return permission in ROLE_PERMISSIONS.get(normalize_role(role), ())


def agent_name(role, name, unique):
    """An Agent also works for the clients they manage. Those name the manager, so only a unique name counts."""
    return name if normalize_role(role) == AGENT and unique else None


def sees_client(assigned_clients, agent, client_id, code, company_name, manager):
    """Whether someone without ``clientsAll`` works with this client. ``agent`` comes from ``agent_name``."""
    assigned = {value.strip().casefold() for value in assigned_clients.split(",") if value.strip()}
    return bool({client_id.casefold(), code.casefold(), company_name.casefold()} & assigned) or (agent is not None and manager == agent)


def migrate_roles(connection):
    for legacy, current in LEGACY_ROLES.items():
        connection.execute("UPDATE users SET role = ? WHERE role = ?", (current, legacy))
