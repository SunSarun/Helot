import { dateKey, dueWithin, timestampKey, todayKey } from './dates';
import { fileKind } from './drive';
import { REQUEST_LABELS, isSubmitted, needsUpload } from './portalRecords';

// The filters of every list in the workspace and the client portal (useListFilters.js applies them, FilterBar.jsx draws them).
//   key      its name in the page address
//   label    what it filters by; `any` is the choice that filters nothing
//   options  { value, label, test(row) }; a filter without options is not shown
//   test     applies while nothing is chosen (Contacts hides archived people until asked)
//   main     sits beside the search, the rest open under "More filters"
//   toggle   a button instead of a list, for the one choice people use most
// Options read from the rows need two different values: one choice cannot narrow a list. Each role gets only
// the filters whose records the server sends it.

// Short lists in Settings and windows get theirs once there is something to look through.
export const worthFiltering = (rows) => rows.length > 5;

const listOf = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
const fixed = (values, read) => values.map((value) => ({ value, label: value, test: (row) => read(row) === value }));
// The values found in the rows; `read` may return several (a service has up to ten agents).
function found(rows, read) {
  const values = listOf(rows.flatMap(read));
  return values.length < 2 ? [] : values.map((value) => ({ value, label: value, test: (row) => [read(row)].flat().includes(value) }));
}

function byClient(rows) {
  const names = new Map(rows.map((row) => [row.clientId || 'none', row.clientId ? row.clientName : 'Internal']));
  return {
    key: 'client', label: 'Client', any: 'All clients',
    options: names.size < 2 ? [] : [...names].sort(([, a], [, b]) => a.localeCompare(b))
      .map(([value, label]) => ({ value, label, test: (row) => (row.clientId || 'none') === value })),
  };
}

// The Cambodia day of a timestamp, or of a date dateKey knows.
const isoDay = (value) => (value?.includes('T') ? timestampKey(value) : dateKey(value));

// When something happened. `read` returns a date in either form dateKey knows; a timestamp goes through isoDay.
function happened(read) {
  const today = todayKey();
  const month = today.slice(0, 7), year = today.slice(0, 4);
  const [y, m] = month.split('-').map(Number);
  const previous = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const on = (matches) => (row) => { const day = dateKey(read(row)); return Boolean(day) && matches(day); };
  return [
    { value: '7', label: 'Last 7 days', test: on((day) => day >= todayKey(-7) && day <= today) },
    { value: 'month', label: 'This month', test: on((day) => day.startsWith(month)) },
    { value: 'previous', label: 'Last month', test: on((day) => day.startsWith(previous)) },
    { value: '90', label: 'Last 90 days', test: on((day) => day >= todayKey(-90) && day <= today) },
    { value: 'year', label: 'This year', test: on((day) => day.startsWith(year)) },
    { value: 'earlier', label: 'Before this year', test: on((day) => day < year) },
  ];
}

// When something is due. Only rows still `open` count: finished work has no deadline left. `late` names the
// choice for dates that passed, `none` the one for rows without a date.
function due(read, { open = () => true, late, none } = {}) {
  const today = todayKey();
  return [
    late && { value: 'late', label: late, test: (row) => { const day = dateKey(read(row)); return open(row) && Boolean(day) && day < today; } },
    { value: 'today', label: 'Today', test: (row) => open(row) && dateKey(read(row)) === today },
    { value: '7', label: 'Next 7 days', test: (row) => open(row) && dueWithin(read(row), 7) },
    { value: '30', label: 'Next 30 days', test: (row) => open(row) && dueWithin(read(row), 30) },
    none && { value: 'none', label: none, test: (row) => open(row) && !dateKey(read(row)) },
  ].filter(Boolean);
}

export function clientFilters(crm) {
  const { clients, services, engagements, tasks, documents, invoices, unbilledServices, portalAccounts, profileRequests, serviceRequests } = crm;
  const { permissions } = crm.activeRole;
  const today = todayKey();
  const idsOf = (records) => new Set(records.map((record) => record.clientId));
  const inSet = (ids) => (client) => ids.has(client.id);
  const notIn = (...sets) => (client) => !sets.some((ids) => ids.has(client.id));

  const current = engagements.filter((item) => item.status !== 'Completed');
  const open = invoices.filter((item) => item.balance > 0);
  const owing = idsOf(open), toBill = idsOf(unbilledServices);
  const accounts = (status) => idsOf(portalAccounts.filter((item) => item.status === status));
  const signingIn = accounts('Active'), invited = accounts('Invited');
  const activeSince = (days) => { const from = todayKey(-days); return (client) => dateKey(client.lastActivity) >= from; };
  const quietFor = (days) => { const recent = activeSince(days); return (client) => !recent(client); };

  return [
    { key: 'status', main: true, label: 'Status', any: 'All statuses', options: fixed(['Active', 'Pending', 'Inactive'], (client) => client.status) },
    { key: 'service', main: true, label: 'Service', any: 'All services',
      options: listOf([...services.map((item) => item.shortName), ...clients.map((client) => client.primaryService)]).map((name) => {
        const receiving = idsOf(engagements.filter((item) => item.serviceShort === name));
        return { value: name, label: name, test: (client) => client.primaryService.toLowerCase() === name.toLowerCase() || receiving.has(client.id) };
      }) },
    { key: 'agent', label: 'Agent', any: 'All agents', options: found(clients, (client) => client.assignedManager) },
    { key: 'type', label: 'Business type', any: 'All business types', options: found(clients, (client) => client.businessType) },
    { key: 'contract', label: 'Contract', any: 'Any contract', options: permissions.servicesManage ? [
      { value: 'ending', label: 'Ends within 30 days', test: inSet(idsOf(current.filter((item) => dueWithin(item.contractEnd, 30)))) },
      { value: 'ended', label: 'Past its end date', test: inSet(idsOf(current.filter((item) => { const end = dateKey(item.contractEnd); return end && end < today; }))) },
      { value: 'none', label: 'No current service', test: notIn(idsOf(current)) },
    ] : [] },
    { key: 'billing', label: 'Billing', any: 'Any balance', options: permissions.billingManage ? [
      { value: 'overdue', label: 'Overdue invoices', test: inSet(idsOf(open.filter((item) => item.isOverdue))) },
      { value: 'unpaid', label: 'Unpaid invoices', test: inSet(owing) },
      { value: 'to-bill', label: 'Services to bill', test: inSet(toBill) },
      { value: 'clear', label: 'Nothing to collect', test: notIn(owing, toBill) },
    ] : [] },
    { key: 'attention', label: 'Needs attention', any: 'Show all', options: [
      permissions.tasksManage && { value: 'tasks', label: 'Overdue tasks', test: inSet(idsOf(tasks.filter((item) => item.isOverdue))) },
      permissions.confidentialDocs && { value: 'missing', label: 'Missing documents', test: inSet(idsOf(documents.filter((item) => item.status === 'Missing'))) },
      permissions.confidentialDocs && { value: 'review', label: 'Documents to review', test: inSet(idsOf(documents.filter(toReview))) },
      permissions.contractsManage && { value: 'service', label: 'Service requested', test: inSet(idsOf(serviceRequests.filter((item) => item.status === 'Pending'))) },
      permissions.clientsEdit && { value: 'details', label: 'Update requested', test: inSet(idsOf(profileRequests)) },
    ].filter(Boolean) },
    { key: 'portal', label: 'Client portal', any: 'Any access', options: [
      { value: 'active', label: 'Has an active account', test: inSet(signingIn) },
      { value: 'invited', label: 'Invited, not joined yet', test: (client) => invited.has(client.id) && !signingIn.has(client.id) },
      { value: 'none', label: 'No account', test: notIn(signingIn, invited) },
    ] },
    { key: 'added', label: 'Client since', any: 'Any date', options: happened((client) => client.createdOn) },
    { key: 'activity', label: 'Last activity', any: 'Any time', options: [
      { value: '7', label: 'Last 7 days', test: activeSince(7) },
      { value: '30', label: 'Last 30 days', test: activeSince(30) },
      { value: 'quiet-30', label: 'Nothing for 30 days', test: quietFor(30) },
      { value: 'quiet-90', label: 'Nothing for 90 days', test: quietFor(90) },
    ] },
  ];
}

export const isTaskOverdue = (task) => task.isOverdue || task.status === 'Overdue';

// `statuses` is empty on the board, whose columns already are the statuses.
export function taskFilters(tasks, { canAssign, statuses }) {
  return [
    // Agents load only their own tasks.
    { key: 'assignee', main: true, width: 'sm:w-48', label: 'Task assignee', any: 'All team members', options: canAssign ? found(tasks, (task) => task.assignee) : [] },
    { key: 'overdue', main: true, toggle: true, tone: 'danger', options: [{ value: '1', label: 'Overdue only', test: isTaskOverdue }] },
    { key: 'status', label: 'Status', any: 'All statuses', options: fixed(statuses, (task) => task.status) },
    { key: 'priority', label: 'Priority', any: 'Any priority', options: fixed(['High', 'Normal'], (task) => task.priority) },
    { key: 'due', label: 'Deadline', any: 'Any deadline', options: due((task) => task.dueFullDate, { open: (task) => task.status !== 'Completed', none: 'No date' }) },
    byClient(tasks),
    { key: 'service', label: 'Service', any: 'All services', options: found(tasks, (task) => task.serviceName) },
  ];
}

const isDone = (item) => item.status === 'Completed';

// ``portal``: a client's own services. Finished ones are in its History, and late steps are ours to watch.
export function serviceFilters(engagements, { portal = false } = {}) {
  const today = todayKey();
  const percent = (item) => item.progress?.percent ?? 0;
  const lateStep = (item) => !isDone(item) && (item.progress?.stages ?? []).some((stage) => {
    const day = dateKey(stage.dueDate);
    return stage.status !== 'Completed' && day && day < today;
  });
  return [
    { key: 'service', main: true, width: 'sm:w-56', label: 'Filter by service type', any: 'All service types', options: found(engagements, (item) => item.serviceName) },
    { key: 'status', main: true, label: 'Status', any: 'All statuses', options: fixed(portal ? ['Active', 'Pending'] : ['Active', 'Pending', 'Completed'], (item) => item.status) },
    { key: 'agent', label: 'Agent', any: 'All agents', options: found(engagements, (item) => (item.owners?.length ? item.owners : [item.owner])) },
    byClient(engagements),
    // Not "progress": /services?progress=<id> opens a service's steps.
    { key: 'steps', label: 'Progress', any: 'Any progress', options: [
      !portal && { value: 'late', label: 'A step is late', test: lateStep },
      { value: 'none', label: 'Not started', test: (item) => percent(item) === 0 },
      { value: 'some', label: 'In progress', test: (item) => percent(item) > 0 && percent(item) < 100 },
      { value: 'all', label: 'All steps done', test: (item) => percent(item) === 100 },
    ].filter(Boolean) },
    { key: 'ends', label: 'Contract end', any: 'Any date', options: due((item) => item.contractEnd, { open: (item) => !isDone(item), late: 'Past its end date' }) },
    { key: 'cycle', label: 'Service cycle', any: 'All cycles', options: found(engagements, (item) => item.cycleLabel) },
    { key: 'started', label: 'Contract start', any: 'Any date', options: happened((item) => item.contractStart) },
  ];
}

const isReceived = (item) => item.status === 'Received';
// Uploaded by the client and not checked yet, as on the dashboard.
const toReview = (item) => item.clientSubmitted && !isReceived(item);

export function documentFilters(documents) {
  return [
    { key: 'status', main: true, label: 'Status', any: 'All statuses', options: fixed(['Received', 'Pending', 'Missing'], (item) => item.status) },
    { key: 'service', main: true, width: 'sm:w-48', label: 'Service', any: 'All services', options: found(documents, (item) => item.serviceName) },
    // Missing and pending documents: everything not received yet.
    { key: 'outstanding', main: true, toggle: true, options: [{ value: '1', label: 'Outstanding only', test: (item) => !isReceived(item) }] },
    byClient(documents),
    { key: 'file', label: 'File', any: 'Any file', options: [
      { value: 'review', label: 'Client upload to check', test: toReview },
      { value: 'yes', label: 'Has a file', test: (item) => item.hasAttachment },
      { value: 'no', label: 'No file yet', test: (item) => !item.hasAttachment },
    ] },
    { key: 'due', label: 'Due date', any: 'Any date', options: due((item) => item.dueDate, { open: (item) => !isReceived(item), late: 'Overdue', none: 'No date' }) },
    { key: 'received', label: 'Received', any: 'Any date', options: happened((item) => item.receivedDate) },
  ];
}

export function reservationFilters(reservations, statuses) {
  const waiting = (item) => !['Converted', 'Closed'].includes(item.status);
  return [
    { key: 'status', main: true, label: 'Consultation status', any: 'All statuses', options: fixed(statuses, (item) => item.status || 'New') },
    { key: 'service', label: 'Service', any: 'All services', options: found(reservations, (item) => item.serviceInterest) },
    { key: 'appointment', label: 'Appointment date', any: 'Any date', options: due((item) => item.appointmentDate, { open: waiting, late: 'Date has passed', none: 'Not scheduled yet' }) },
    { key: 'sent', label: 'Submitted', any: 'Any date', options: happened((item) => item.createdAt) },
    { key: 'type', label: 'Company type', any: 'All company types', options: found(reservations, (item) => item.profession) },
    { key: 'update', label: 'Update to the client', any: 'Any update', options: [
      { value: 'none', label: 'Nothing sent yet', test: (item) => !item.lastMessage },
      { value: 'sent', label: 'Sent', test: (item) => item.lastMessage?.status === 'Sent' },
      { value: 'failed', label: 'Not delivered', test: (item) => Boolean(item.lastMessage) && item.lastMessage.status !== 'Sent' },
    ] },
  ];
}

// Every client, also one without a contact yet: the client's Users tab links here.
export function contactFilters(clients) {
  return [
    { ...byClient(clients.map((client) => ({ clientId: client.id, clientName: client.companyName }))), main: true, width: 'sm:w-56' },
    { key: 'status', main: true, width: 'sm:w-36', label: 'Contact status', any: 'Active', test: (contact) => !contact.archived,
      options: [{ value: 'archived', label: 'Archived', test: (contact) => contact.archived }] },
    { key: 'role', label: 'Role', any: 'Any role', options: [
      { value: 'primary', label: 'Primary contact', test: (contact) => contact.primary },
      { value: 'other', label: 'Other contacts', test: (contact) => !contact.primary },
    ] },
    { key: 'reach', label: 'How to reach them', any: 'All channels', options: [
      { value: 'email', label: 'Has email', test: (contact) => Boolean(contact.email) },
      { value: 'phone', label: 'Has phone', test: (contact) => Boolean(contact.phone) },
      { value: 'telegram', label: 'Has Telegram username', test: (contact) => Boolean(contact.telegramUsername) },
      { value: 'bot', label: 'Started the Telegram bot', test: (contact) => Boolean(contact.telegramConnected) },
    ] },
    { key: 'missing', label: 'Missing details', any: 'Show all', options: [
      { value: 'email', label: 'No email', test: (contact) => !contact.email },
      { value: 'phone', label: 'No phone number', test: (contact) => !contact.phone },
      { value: 'telegram', label: 'No Telegram username', test: (contact) => !contact.telegramUsername },
    ] },
  ];
}

// Rows of lib/receivables.js clientsToCollect.
export function collectFilters() {
  return [
    { key: 'show', main: true, width: 'sm:w-48', label: 'What to collect', any: 'Everything to collect', options: [
      { value: 'overdue', label: 'Overdue invoices', test: (row) => row.openInvoices.some((invoice) => invoice.isOverdue) },
      { value: 'unpaid', label: 'Unpaid invoices', test: (row) => row.openInvoices.length > 0 },
      { value: 'to-bill', label: 'Services to bill', test: (row) => row.unbilled.length > 0 },
    ] },
    { key: 'due', main: true, label: 'Due', any: 'Any due date', options: [
      { value: '7', label: 'Next 7 days', test: (row) => row.openInvoices.some((invoice) => dueWithin(invoice.dueFullDate, 7)) },
      { value: '30', label: 'Next 30 days', test: (row) => row.openInvoices.some((invoice) => dueWithin(invoice.dueFullDate, 30)) },
      { value: 'late-30', label: 'Over 30 days late', test: (row) => row.oldestDays > 30 },
    ] },
  ];
}

export function invoiceFilters(invoices) {
  return [
    { key: 'status', main: true, label: 'Invoice status', any: 'All statuses', options: [
      ...fixed(['Paid', 'Partial', 'Unpaid'], (invoice) => invoice.status),
      { value: 'Overdue', label: 'Overdue', test: (invoice) => invoice.isOverdue },
    ] },
    { ...byClient(invoices), main: true, width: 'sm:w-52' },
    { key: 'due', label: 'Due', any: 'Any due date', options: due((invoice) => invoice.dueFullDate, { open: (invoice) => invoice.balance > 0, late: 'Overdue', none: 'No date' }) },
    { key: 'issued', label: 'Issued', any: 'Any date', options: happened((invoice) => invoice.issuedFullDate) },
  ];
}

// Rows of the Receipts tab: { invoice, payment }.
export function receiptFilters(receipts) {
  const { options, ...client } = byClient(receipts.map(({ invoice }) => invoice));
  return [
    { ...client, main: true, width: 'sm:w-52', options: options.map((option) => ({ ...option, test: ({ invoice }) => option.test(invoice) })) },
    { key: 'paid', main: true, label: 'Paid on', any: 'Any date', options: happened(({ payment }) => payment.date) },
    { key: 'method', main: true, label: 'Method', any: 'All methods', options: found(receipts, ({ payment }) => payment.method) },
  ];
}

export function noteFilters(communications) {
  const open = (item) => item.statusType !== 'completed';
  return [
    { key: 'status', main: true, label: 'Status', any: 'All statuses', options: [
      ['followup', 'Follow-up Needed'], ['awaiting', 'Awaiting reply'], ['completed', 'Completed'],
    ].map(([value, label]) => ({ value, label, test: (item) => item.statusType === value })) },
    byClient(communications),
    { key: 'channel', label: 'Channel', any: 'All channels', options: found(communications, (item) => item.channel) },
    { key: 'person', label: 'Team member', any: 'All team members', options: found(communications, (item) => item.employee) },
    { key: 'logged', label: 'Logged', any: 'Any date', options: happened((item) => item.date) },
    { key: 'followup', label: 'Follow-up', any: 'Any date', options: due((item) => item.followUpFullDate, { open, late: 'Overdue', none: 'No date' }) },
  ];
}

// History: finished records of every kind, and the team's activity below them.
export function archiveFilters(entries, types) {
  return [
    { key: 'type', main: true, label: 'Record type', any: 'All records', options: fixed(types, (entry) => entry.type) },
    { ...byClient(entries), main: true, width: 'sm:w-52' },
    { key: 'date', main: true, label: 'Date', any: 'Any date', options: happened((entry) => entry.date) },
  ];
}

// The Users tab of a client's page: lib/companyPeople.js people.
export function personFilters() {
  const login = (person) => person.account?.status;
  return [
    { key: 'login', main: true, label: 'Portal login', any: 'Everyone', options: [
      { value: 'active', label: 'Can sign in', test: (person) => login(person) === 'Active' },
      { value: 'invited', label: 'Invited', test: (person) => login(person) === 'Invited' },
      { value: 'none', label: 'No login', test: (person) => !login(person) || login(person) === 'Inactive' },
    ] },
    { key: 'role', main: true, width: 'sm:w-48', label: 'Role', any: 'Any role', options: [
      { value: 'primary', label: 'Primary contact', test: (person) => person.primary },
      { value: 'admin', label: 'Company admin', test: (person) => Boolean(person.account?.companyAdmin) },
      { value: 'other', label: 'Other contacts', test: (person) => !person.primary && !person.account?.companyAdmin },
    ] },
  ];
}

export function activityFilters(activities) {
  return [{ key: 'person', main: true, label: 'Person', any: 'Everyone', options: found(activities, (item) => item.actor) }];
}

export function memberFilters(members, { staff, roles, companyOf }) {
  // "22 Dec 2026, 10:15"; someone who never signed in has words here instead.
  const signedIn = (member) => dateKey((member.lastLogin || '').split(',')[0]);
  const lastSignIn = { key: 'seen', label: 'Last sign-in', any: 'Any time', options: [
    { value: '7', label: 'Last 7 days', test: (member) => signedIn(member) >= todayKey(-7) },
    { value: '30', label: 'Last 30 days', test: (member) => signedIn(member) >= todayKey(-30) },
    { value: 'quiet-30', label: 'Not in the last 30 days', test: (member) => { const day = signedIn(member); return Boolean(day) && day < todayKey(-30); } },
    { value: 'never', label: 'Never signed in', test: (member) => !signedIn(member) },
  ] };
  const status = { key: 'status', main: true, label: 'Status', any: 'All statuses', options: fixed(['Active', 'Invited', 'Inactive'], (member) => member.status) };
  const twoStep = { key: 'two-step', label: 'Two-step sign-in', any: 'On or off', options: [
    { value: 'on', label: 'On', test: (member) => member.twoStep },
    { value: 'off', label: staff ? 'Not set up' : 'Off', test: (member) => !member.twoStep },
  ] };
  return staff ? [
    { key: 'role', main: true, width: 'sm:w-52', label: 'Filter by role', any: roles.any, options: roles.options.map((option) => ({ ...option, test: (member) => member.role === option.value })) },
    status,
    { key: 'department', label: 'Department', any: 'All departments', options: found(members, (member) => member.department) },
    twoStep,
    lastSignIn,
  ] : [
    { key: 'company', main: true, width: 'sm:w-52', label: 'Company', any: 'All companies', options: found(members, companyOf) },
    status,
    { key: 'access', label: 'Access', any: 'Any access', options: [
      { value: 'admin', label: 'Company admin', test: (member) => member.companyAdmin },
      { value: 'user', label: 'User', test: (member) => !member.companyAdmin },
    ] },
    twoStep,
    lastSignIn,
  ];
}

const FILE_TYPES = { text: 'Documents', image: 'Images', sheet: 'Spreadsheets', archive: 'Compressed files', file: 'Other files' };
const typeOfItem = (item) => (item.kind === 'folder' ? 'folder' : fileKind(item.name));
// One open folder's items. Only the types in it are offered, and the files shared by link when only some are.
export function fileTypeOptions(items) {
  const types = new Set(items.map(typeOfItem));
  const options = types.size < 2 ? [] : Object.entries({ folder: 'Folders', ...FILE_TYPES }).filter(([value]) => types.has(value))
    .map(([value, label]) => ({ value, label, test: (item) => typeOfItem(item) === value }));
  const linked = (item) => Boolean(item.link || item.billing?.link);
  if (items.some(linked) && !items.every(linked)) options.push({ value: 'link', label: 'With a working link', test: linked });
  return options;
}

// Invoices and receipts in Files.
export function billingFileOptions(items) {
  return [
    { value: 'invoice', label: 'Invoices', test: (item) => item.billing.kind === 'invoice' },
    { value: 'receipt', label: 'Receipts', test: (item) => item.billing.kind === 'receipt' },
    { value: 'signed', label: 'Signed', test: (item) => Boolean(item.billing.signature) },
    { value: 'changed', label: 'Updated after signing', test: (item) => Boolean(item.billing.signature?.changed) },
    { value: 'link', label: 'With a working link', test: (item) => Boolean(item.billing.link) },
  ].filter((option) => {
    const count = items.filter(option.test).length;
    return count > 0 && count < items.length;
  });
}

// Calendar events. Government deadlines (`everyone`) apply to every client, so only the type filter hides them.
export function eventFilters(events, types) {
  const own = events.filter((event) => event.clientId);
  const { options, ...client } = byClient(own);
  return [
    { key: 'kind', main: true, width: 'sm:w-48', label: 'Event type', any: 'All events', options: fixed(types, (event) => event.type) },
    { ...client, main: true, width: 'sm:w-52', options: options.map((option) => ({ ...option, test: (event) => event.everyone || option.test(event) })) },
    { key: 'person', main: true, width: 'sm:w-48', label: 'Team member', any: 'All team members',
      options: found(events, (event) => event.people ?? []).map((option) => ({ ...option, test: (event) => event.everyone || option.test(event) })) },
  ];
}

// The client portal. Its services, invoices and receipts use the staff filters above: what a client never
// receives (agents, other clients) has no options there.

export function portalDocumentFilters(documents) {
  return [
    { key: 'step', main: true, width: 'sm:w-44', label: 'Status', any: 'All documents', options: [
      { value: 'upload', label: 'To upload', test: needsUpload },
      { value: 'review', label: 'Awaiting review', test: isSubmitted },
      { value: 'received', label: 'Received', test: isReceived },
    ] },
    { key: 'service', main: true, width: 'sm:w-52', label: 'Service', any: 'All services', options: found(documents, (item) => item.serviceName) },
    { key: 'due', label: 'Due date', any: 'Any date', options: due((item) => item.dueDate, { open: needsUpload, late: 'Overdue', none: 'No date' }) },
    { key: 'received', label: 'Received', any: 'Any date', options: happened((item) => item.receivedDate) },
  ];
}

export function requestFilters(requests) {
  return [{ key: 'status', main: true, width: 'sm:w-44', label: 'Request status', any: 'All requests',
    options: found(requests, (item) => item.status).map((option) => ({ ...option, label: REQUEST_LABELS[option.value] || option.value })) }];
}

export function sentFileFilters(files, reviewLabels) {
  const checklist = (file) => file.kind === 'document';
  return [
    { key: 'from', main: true, width: 'sm:w-48', label: 'Show', any: 'All files', options: [
      { value: 'checklist', label: 'Checklist uploads', test: checklist },
      { value: 'messages', label: 'Sent in messages', test: (file) => !checklist(file) },
    ] },
    { key: 'status', main: true, width: 'sm:w-44', label: 'Status', any: 'All statuses',
      options: ['Pending', 'Received', 'Missing'].map((value) => ({ value, label: reviewLabels[value], test: (file) => checklist(file) && file.status === value })) },
    { key: 'type', label: 'Type', any: 'All types', options: fileTypeOptions(files.map((file) => ({ name: file.fileName })))
      .map((option) => ({ ...option, test: (file) => option.test({ name: file.fileName }) })) },
    { key: 'service', label: 'Service', any: 'All services', options: found(files, (file) => file.serviceName) },
    { key: 'sent', label: 'Sent', any: 'Any date', options: happened((file) => isoDay(file.uploadedAt)) },
  ];
}

export function reportFilters(reports) {
  return [
    { key: 'service', main: true, width: 'sm:w-52', label: 'Service', any: 'All services', options: found(reports, (report) => report.serviceName) },
    { key: 'shared', main: true, label: 'Shared', any: 'Any date', options: happened((report) => isoDay(report.publishedAt)) },
    { key: 'by', main: true, width: 'sm:w-48', label: 'Agent', any: 'All agents', options: found(reports, (report) => report.authorName) },
    { key: 'file', label: 'File', any: 'Any file', options: [
      { value: 'yes', label: 'Has a file', test: (report) => Boolean(report.fileName) },
      { value: 'no', label: 'No file', test: (report) => !report.fileName },
    ] },
  ];
}

// The portal's History: rows of { type, date, serviceName }.
export function portalHistoryFilters(entries, types) {
  return [
    { key: 'type', main: true, label: 'Record type', any: 'All records', options: types.map(([value, label]) => ({ value, label, test: (entry) => entry.type === value })) },
    { key: 'service', main: true, width: 'sm:w-52', label: 'Service', any: 'All services', options: found(entries, (entry) => entry.serviceName) },
    { key: 'date', main: true, label: 'Date', any: 'Any date', options: happened((entry) => entry.date) },
  ];
}

// lib/portalRecords.js portalEvents, and the government's deadlines, which belong to no service.
export function portalEventFilters(events, types) {
  const present = new Set(events.map((event) => event.type));
  return [
    { key: 'kind', main: true, width: 'sm:w-52', label: 'Event type', any: 'All events', options: present.size < 2 ? [] : fixed(types.filter((type) => present.has(type)), (event) => event.type) },
    { key: 'service', main: true, width: 'sm:w-56', label: 'Service', any: 'All services',
      options: found(events, (event) => event.service).map((option) => ({ ...option, test: (event) => event.everyone || option.test(event) })) },
  ];
}

// Short lists in Settings and windows.

export function colleagueFilters() {
  return [
    { key: 'role', main: true, label: 'Role', any: 'Any role', options: fixed(['Admin', 'User'], (member) => member.role) },
    { key: 'status', main: true, label: 'Status', any: 'All statuses', options: fixed(['Active', 'Invited', 'Inactive'], (member) => member.status) },
  ];
}

export function linkFilters(links) {
  return [
    { key: 'kind', main: true, label: 'Type', any: 'All types', options: [
      { value: 'invoice', label: 'Invoice', test: (link) => link.kind === 'invoice' },
      { value: 'receipt', label: 'Receipt', test: (link) => link.kind !== 'invoice' },
    ] },
    { key: 'company', main: true, width: 'sm:w-52', label: 'Company', any: 'All companies', options: found(links, (link) => link.company) },
  ];
}

// People who write to the Telegram bot. An Agent sees only their clients, so gets no choice of who.
const PEOPLE = [['client', 'Clients'], ['staff', 'Staff'], ['unknown', 'Not linked']];
export function telegramFilters(threads) {
  const kinds = new Set(threads.map((thread) => thread.who));
  return [
    { key: 'who', main: true, width: 'max-w-40', label: 'Who', any: 'Everyone', options: kinds.size < 2 ? []
      : PEOPLE.map(([value, label]) => ({ value, label, test: (thread) => thread.who === value })) },
    { key: 'reply', main: true, toggle: true, label: 'Waiting for reply', options: [
      { value: '1', label: 'Waiting for reply', test: (thread) => thread.active && thread.lastIncoming },
    ] },
    { key: 'company', label: 'Company', any: 'All companies', options: found(threads, (thread) => thread.company) },
    { key: 'agent', label: 'Agent', any: 'All agents', options: found(threads, (thread) => thread.agent) },
    { key: 'status', label: 'Conversation', any: 'All statuses', options: [
      { value: 'active', label: 'Active', test: (thread) => thread.active },
      { value: 'ended', label: 'Ended', test: (thread) => !thread.active },
    ] },
    { key: 'when', label: 'Last message', any: 'Any time', options: happened((thread) => isoDay(thread.lastAt)) },
  ];
}

export function subscriberFilters() {
  return [
    { key: 'status', main: true, label: 'Status', any: 'All statuses', options: [
      { value: 'on', label: 'Subscribed', test: (item) => item.status === 'Active' },
      { value: 'off', label: 'Unsubscribed', test: (item) => item.status !== 'Active' },
    ] },
    { key: 'contact', main: true, width: 'sm:w-48', label: 'CRM contact', any: 'Everyone', options: [
      { value: 'linked', label: 'Linked to a contact', test: (item) => Boolean(item.contactId) },
      { value: 'none', label: 'Not linked', test: (item) => !item.contactId },
    ] },
  ];
}

export function draftFilters(drafts) {
  return [
    { ...byClient(drafts), main: true, width: 'sm:w-52' },
    { key: 'service', main: true, width: 'sm:w-52', label: 'Service', any: 'All services', options: found(drafts, (draft) => draft.serviceName) },
  ];
}
