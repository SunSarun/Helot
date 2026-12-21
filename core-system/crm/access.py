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


def migrate_roles(connection):
    for legacy, current in LEGACY_ROLES.items():
        connection.execute("UPDATE users SET role = ? WHERE role = ?", (current, legacy))
