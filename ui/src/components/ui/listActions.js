import { requestWorkspace } from '../../lib/workspaceApi';
import { driveApi, itemPath } from '../../lib/drive';
import { savedDocument } from '../../lib/billingDocuments';

const statuses = {
  clients: ['clientsEdit', 'Active', 'Pending', 'Inactive'],
  engagements: ['contractsManage', 'Active', 'Pending', 'Completed'],
  tasks: ['tasksManage', 'Not Started', 'In Progress', 'Review', 'Completed'],
  documents: ['confidentialDocs', 'Received', 'Pending', 'Missing'],
  reservations: ['reservationsManage', 'New', 'Contacted', 'Scheduled', 'Closed'],
  communications: ['communicationsManage', 'Completed'],
  users: ['userAdmin', 'Active', 'Inactive'],
};

// Each operation goes through the same permission and validation checks as a single edit.
export function listActions(kind, permissions, user) {
  const actions = [];
  const path = (row) => `/${kind === 'drafts' ? 'invoices' : kind}/${encodeURIComponent(row.id)}`;
  const editable = (row) => {
    if (kind === 'users') return row.id !== user.id;
    if (kind === 'contacts') return !row.primary;
    if (kind === 'tasks') return permissions.tasksAssign || row.assignee === user.name;
    return true;
  };
  const [permission, ...choices] = statuses[kind] ?? [];
  if (permissions[permission]) {
    for (const status of choices) {
      actions.push({
        status,
        eligible: (row) => editable(row) && row.status !== status &&
          !(kind === 'users' && row.status === 'Invited') &&
          !(kind === 'reservations' && (row.status === 'Converted' || (status === 'Scheduled' && !row.appointmentDate))),
        run: (row) => requestWorkspace(path(row), 'PATCH', { status }),
      });
    }
  }
  if ((kind === 'contacts' && permissions.contactsManage) || (kind === 'campaigns' && permissions.campaignsManage)) {
    for (const archived of [true, false]) {
      actions.push({
        label: archived ? 'Archive' : 'Restore',
        eligible: (row) => editable(row) && Boolean(row.archived) !== archived,
        run: (row) => requestWorkspace(path(row), 'PATCH', kind === 'contacts' ? { archived } : { action: archived ? 'archive' : 'restore' }),
      });
    }
  }
  const removable = ['clients', 'engagements', 'documents', 'tasks', 'communications', 'contacts', 'campaigns'];
  if ((removable.includes(kind) && permissions.recordsDelete) ||
      (kind === 'users' && permissions.userAdmin) || (kind === 'drafts' && permissions.billingManage)) {
    actions.push({
      label: 'Delete', danger: true, eligible: editable,
      run: (row) => requestWorkspace(path(row) + '/delete', 'POST'),
    });
  }
  if (kind === 'requests' && user.role === 'User') {
    for (const action of ['cancel', 'delete']) {
      actions.push({
        label: action === 'cancel' ? 'Cancel request' : 'Delete',
        danger: true, eligible: (row) => action === 'delete' || row.status === 'Pending',
        run: (row) => requestWorkspace(`/portal/service-requests/${encodeURIComponent(row.id)}/${action}`, 'POST'),
      });
    }
  }
  if (kind === 'archive') {
    for (const [type, module, status] of [
      ['Client', 'clients', 'Active'], ['Service', 'engagements', 'Active'],
      ['Task', 'tasks', 'In Progress'], ['Consultation', 'reservations', 'New'],
    ]) {
      if (permissions[statuses[module][0]]) actions.push({
        type, status, eligible: (row) => row.type === type && row.status !== 'Converted',
        run: (row) => requestWorkspace(`/${module}/${encodeURIComponent(row.id)}`, 'PATCH', { status }),
      });
    }
  }
  if ((kind === '/chat' && permissions.communicationsManage) || (kind === '/internal-chat' && permissions.internalChat)) {
    for (const archived of [true, false]) {
      actions.push({
        label: archived ? 'End conversation' : 'Reopen conversation',
        eligible: (row) => Boolean(row.archivedAt) !== archived && !row.draft,
        run: (row) => requestWorkspace(`${kind}/${encodeURIComponent(row.id)}`, 'PATCH', { archived }),
      });
    }
  }
  if (kind === 'drive') actions.push({
    label: 'Delete', danger: true, eligible: (row) => row.canManage,
    run: (row) => driveApi.remove(row),
  });
  // Files → Shared by link: the files stay, only their links stop.
  if (kind === 'file-links') actions.push({
    label: 'Stop sharing', danger: true, eligible: () => true,
    run: (row) => requestWorkspace(`${row.billing ? savedDocument(row).basePath : itemPath(row.id)}/link/stop`, 'POST'),
  });
  if (kind === 'links') actions.push({
    label: 'Stop sharing', danger: true, eligible: () => true,
    run: (row) => requestWorkspace(`/settings/receipt-links/${encodeURIComponent(row.id)}/stop`, 'POST'),
  });
  return actions;
}
