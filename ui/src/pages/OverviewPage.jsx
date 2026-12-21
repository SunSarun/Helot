import { useLanguage } from '../locales/language';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import {
  BriefcaseBusiness, Building2, FileSearch, FileStack, Inbox, ListChecks, MessageSquareText, ReceiptText, UsersRound, Wallet,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { dateKey, timestampKey, todayKey } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { AvatarMonogram, PrimaryButton, SecondaryButton } from '../components/ui/Primitives';
import { AgendaPanel, DashboardHeader, Panel, PanelLink, StatTiles, TodoPanel } from '../components/dashboard/DashboardParts';
import { dueTone, greeting, sortTodos, useDueChip } from '../lib/dashboard';

const recordLink = (path, id) => `${path}?record=${encodeURIComponent(id)}`;
const dayOf = (value) => dateKey(value) || timestampKey(value);
const GROUPS = [
  { key: 'tasks', label: 'Tasks' },
  { key: 'documents', label: 'Documents' },
  { key: 'billing', label: 'Billing' },
  { key: 'requests', label: 'Requests' },
];

// The staff Dashboard: what needs doing now, for this person and role.
export default function OverviewPage() {
  const { t, formatDate } = useLanguage();
  const navigate = useNavigate();
  const crm = useCrm();
  const { activeUser, activeRole, clients, engagements, documents, tasks, invoices, communications, activities, openModal, photoByName } = crm;
  const permissions = activeRole.permissions;
  const dueChip = useDueChip();
  const reservationData = useWorkspaceData(permissions.reservationsManage ? '/reservations' : null).data;
  const taxData = useWorkspaceData('/calendar/tax-deadlines').data;
  const me = activeUser.name;
  const today = todayKey();

  const todos = useMemo(() => {
    const items = [];
    const reservations = reservationData?.reservations ?? [];
    // Overdue tasks (the whole team's for people who hand out work) and your own tasks due this week.
    if (permissions.tasksManage) {
      for (const task of tasks) {
        if (task.status === 'Completed') continue;
        const due = dateKey(task.dueFullDate);
        const mine = task.assignee === me;
        const overdue = task.isOverdue || Boolean(due && due < today);
        if (!(overdue ? mine || permissions.tasksAssign : mine && due && due <= todayKey(7))) continue;
        const tone = dueTone(due, { overdue });
        items.push({
          id: `task-${task.id}`, group: 'tasks', tone, chip: dueChip(due, tone), date: due, icon: ListChecks,
          title: task.title,
          detail: [task.clientName || t('Internal'), !mine && task.assignee, overdue && t`Due ${formatDate(task.dueFullDate)}`].filter(Boolean).join(' · '),
          to: recordLink('/tasks', task.id),
        });
      }
    }
    // Your follow-up reminders from calls and meetings, three days ahead.
    if (permissions.communicationsManage) {
      for (const item of communications) {
        const due = dateKey(item.followUpFullDate);
        if (item.employee !== me || !item.reminderEnabled || item.statusType === 'completed' || !due || due > todayKey(3)) continue;
        const tone = dueTone(due);
        items.push({
          id: `follow-${item.id}`, group: 'tasks', tone, chip: dueChip(due, tone), date: due, icon: MessageSquareText,
          title: item.calendarTask || item.summary, detail: [t('Follow up'), item.clientName].filter(Boolean).join(' · '),
          to: recordLink('/communications', item.id),
        });
      }
    }
    // Files clients uploaded that nobody has checked yet.
    if (permissions.confidentialDocs) {
      for (const document of documents) {
        if (!document.clientSubmitted || document.status === 'Received') continue;
        items.push({
          id: `doc-${document.id}`, group: 'documents', tone: 'review', chip: t('To review'), date: dateKey(document.dueDate), icon: FileSearch,
          title: document.documentName, detail: [document.clientName, t('Uploaded by the client')].join(' · '),
          to: recordLink('/documents', document.id),
        });
      }
    }
    if (permissions.billingManage) {
      // Finished services not on a bill yet, one line per company.
      const toBill = new Map();
      for (const service of crm.unbilledServices) {
        const entry = toBill.get(service.clientId) ?? { clientId: service.clientId, clientName: service.clientName, count: 0, cents: 0 };
        entry.count += 1;
        entry.cents += Math.round(service.fee * 100);
        toBill.set(service.clientId, entry);
      }
      for (const entry of toBill.values()) {
        items.push({
          id: `bill-${entry.clientId}`, group: 'billing', tone: 'bill', chip: t('To bill'), icon: ReceiptText,
          title: entry.clientName, detail: t`${entry.count} finished services · ${formatMoney(entry.cents / 100)}`,
          to: `/billing?bill=${encodeURIComponent(entry.clientId)}`,
        });
      }
      for (const draft of crm.draftInvoices) {
        items.push({
          id: `draft-${draft.id}`, group: 'billing', tone: 'bill', chip: t('Draft bill'), icon: ReceiptText,
          title: draft.clientName, detail: draft.taskTitle ? t`Task completed: ${draft.taskTitle}` : t(draft.serviceName),
          to: `/billing?draft=${encodeURIComponent(draft.id)}`,
        });
      }
      // Overdue money, one line per company, as Billing groups it.
      const late = new Map();
      for (const invoice of invoices) {
        if (!(invoice.balance > 0 && invoice.isOverdue)) continue;
        const entry = late.get(invoice.clientId) ?? { invoice, count: 0, cents: 0 };
        entry.count += 1;
        entry.cents += Math.round(invoice.balance * 100);
        if (dateKey(invoice.dueFullDate) < dateKey(entry.invoice.dueFullDate)) entry.invoice = invoice;
        late.set(invoice.clientId, entry);
      }
      for (const { invoice, count, cents } of late.values()) {
        items.push({
          id: `collect-${invoice.clientId}`, group: 'billing', tone: 'overdue', chip: t('Overdue'), date: dateKey(invoice.dueFullDate), icon: Wallet,
          title: invoice.clientName,
          detail: count > 1 ? t`${formatMoney(cents / 100)} to collect · ${count} invoices` : t`${formatMoney(cents / 100)} to collect · ${invoice.id}`,
          to: recordLink('/billing', invoice.id),
        });
      }
    }
    // Requests waiting for an answer.
    for (const item of reservations) {
      if (item.status && item.status !== 'New') continue;
      items.push({
        id: `consultation-${item.id}`, group: 'requests', tone: 'request', chip: t('New'), date: dayOf(item.createdAt), icon: Inbox,
        title: item.fullName || item.companyName, detail: [t('Consultation request'), t(item.serviceInterest)].filter(Boolean).join(' · '),
        to: recordLink('/reservations', item.id),
      });
    }
    if (permissions.contractsManage) {
      for (const request of crm.serviceRequests || []) {
        if (request.status !== 'Pending') continue;
        items.push({
          id: `service-request-${request.id}`, group: 'requests', tone: 'request', chip: t('New'), date: dayOf(request.createdAt), icon: BriefcaseBusiness,
          title: request.clientName, detail: t`Asks for ${t(request.serviceName)}`,
          to: `/services?serviceRequest=${encodeURIComponent(request.id)}`,
        });
      }
    }
    if (permissions.clientsEdit) {
      for (const request of crm.profileRequests) {
        items.push({
          id: `company-request-${request.id}`, group: 'requests', tone: 'request', chip: t('New'), date: dayOf(request.createdAt), icon: Building2,
          title: request.clientName, detail: t('Wants to change company details'),
          to: `/clients/${encodeURIComponent(request.clientId)}`,
        });
      }
    }
    return sortTodos(items);
  }, [crm.unbilledServices, crm.draftInvoices, crm.serviceRequests, crm.profileRequests, tasks, communications, documents, invoices,
    reservationData, permissions, me, today, t, formatDate, dueChip]);

  const agenda = useMemo(() => {
    const end = todayKey(14);
    const inRange = (key) => Boolean(key && key >= today && key <= end);
    const listed = new Set(todos.map(({ id }) => id));
    const items = [];
    for (const deadline of taxData?.deadlines ?? []) {
      if (inRange(deadline.dueDate)) items.push({ id: `gov-${deadline.id}`, date: deadline.dueDate, title: deadline.title, detail: t('Government tax deadline'), kind: 'government', to: '/calendar' });
    }
    for (const item of reservationData?.reservations ?? []) {
      const key = dateKey(item.appointmentDate);
      if (item.status === 'Scheduled' && inRange(key)) {
        items.push({ id: `meeting-${item.id}`, date: key, title: t`Consultation with ${item.fullName}`, detail: t(item.serviceInterest), kind: 'meeting', to: recordLink('/reservations', item.id) });
      }
    }
    if (permissions.tasksManage) {
      for (const task of tasks) {
        const key = dateKey(task.dueFullDate);
        if (task.status !== 'Completed' && inRange(key) && !listed.has(`task-${task.id}`)) {
          items.push({ id: `task-${task.id}`, date: key, title: task.title, detail: [task.clientName || t('Internal'), task.assignee].join(' · '), kind: 'task', to: recordLink('/tasks', task.id) });
        }
      }
    }
    if (permissions.confidentialDocs) {
      for (const document of documents) {
        const key = dateKey(document.dueDate);
        if (document.status !== 'Received' && !document.clientSubmitted && inRange(key)) {
          items.push({ id: `doc-${document.id}`, date: key, title: document.documentName, detail: t`Due from ${document.clientName}`, kind: 'document', to: recordLink('/documents', document.id) });
        }
      }
    }
    if (permissions.billingManage) {
      for (const invoice of invoices) {
        const key = dateKey(invoice.dueFullDate);
        if (invoice.balance > 0 && !invoice.isOverdue && inRange(key)) {
          items.push({ id: `invoice-${invoice.id}`, date: key, title: t`${formatMoney(invoice.balance)} due from ${invoice.clientName}`, detail: invoice.id, kind: 'invoice', to: recordLink('/billing', invoice.id) });
        }
      }
    }
    if (permissions.servicesManage) {
      for (const service of engagements) {
        const key = dateKey(service.contractEnd);
        if (service.status !== 'Completed' && inRange(key)) {
          items.push({ id: `end-${service.id}`, date: key, title: t`${t(service.serviceName)} ends`, detail: service.clientName, kind: 'contract', to: `/services?progress=${encodeURIComponent(service.id)}` });
        }
      }
    }
    return items;
  }, [todos, taxData, reservationData, tasks, documents, invoices, engagements, permissions, today, t]);

  const openTasks = tasks.filter((task) => task.status !== 'Completed');
  const myTasks = openTasks.filter((task) => task.assignee === me);
  const countOverdue = (list) => list.filter((task) => task.isOverdue).length;
  const overdueNote = (count) => (count ? { note: t`${count} overdue`, noteTone: 'alert' } : { note: t('None overdue'), noteTone: 'good' });
  const unpaid = invoices.filter((invoice) => invoice.balance > 0);
  const unpaidCents = unpaid.reduce((sum, invoice) => sum + Math.round(invoice.balance * 100), 0);
  const toBillCents = crm.unbilledServices.reduce((sum, service) => sum + Math.round(service.fee * 100), 0);
  const toBillClients = new Set(crm.unbilledServices.map(({ clientId }) => clientId)).size;
  const outstandingDocs = documents.filter((document) => document.status !== 'Received');
  const missingDocs = outstandingDocs.filter((document) => document.status === 'Missing').length;
  const newClients = clients.filter((client) => client.isNewThisMonth).length;

  const stats = permissions.clientsAll ? [
    {
      key: 'clients', label: t('Active clients'), value: clients.filter((client) => client.status === 'Active').length, to: '/clients', icon: UsersRound,
      note: newClients ? t`${newClients} new this month` : t('None new this month'), noteTone: newClients ? 'good' : 'muted',
    },
    permissions.tasksManage && { key: 'tasks', label: t('Open tasks'), value: openTasks.length, to: '/tasks', icon: ListChecks, ...overdueNote(countOverdue(openTasks)) },
    permissions.confidentialDocs && {
      key: 'documents', label: t('Documents to collect'), value: outstandingDocs.length, to: '/documents', icon: FileStack,
      note: missingDocs ? t`${missingDocs} missing` : t('None missing'), noteTone: missingDocs ? 'alert' : 'good',
    },
    permissions.billingManage && {
      key: 'unpaid', label: t('Unpaid invoices'), value: formatMoney(unpaidCents / 100), to: '/billing', icon: Wallet,
      note: t`${unpaid.length} invoices`,
    },
  ] : [
    { key: 'clients', label: t('My clients'), value: clients.length, to: '/clients', icon: UsersRound },
    permissions.tasksManage && { key: 'tasks', label: t('My open tasks'), value: myTasks.length, to: '/tasks', icon: ListChecks, ...overdueNote(countOverdue(myTasks)) },
    permissions.servicesManage && {
      key: 'services', label: t('Services in progress'), value: engagements.filter((service) => service.status !== 'Completed').length, to: '/services', icon: BriefcaseBusiness,
    },
    permissions.billingManage && {
      key: 'bill', label: t('Ready to bill'), value: formatMoney(toBillCents / 100), to: '/billing', icon: ReceiptText, note: t`${toBillClients} clients`,
    },
    permissions.billingManage && {
      key: 'unpaid', label: t('Unpaid invoices'), value: formatMoney(unpaidCents / 100), to: '/billing', icon: Wallet,
      ...(unpaid.some((invoice) => invoice.isOverdue)
        ? { note: t`${unpaid.filter((invoice) => invoice.isOverdue).length} overdue`, noteTone: 'alert' }
        : { note: t`${unpaid.length} invoices` }),
    },
  ];

  const summary = todos.length === 1 ? t('You have 1 thing to do.') : todos.length ? t`You have ${todos.length} things to do.` : t('You’re all caught up.');

  return (
    <div className="space-y-6">
      <DashboardHeader
        title={greeting(t, activeUser.settings.displayName)}
        summary={summary}
        actions={(permissions.tasksAssign || permissions.clientsEdit) && (
          <>
            {permissions.tasksAssign && <SecondaryButton onClick={() => openModal('createTask')}>{t('New task')}</SecondaryButton>}
            {permissions.clientsEdit && <PrimaryButton onClick={() => openModal('newClient')}>{t('New client')}</PrimaryButton>}
          </>
        )}
      />

      <StatTiles items={stats} label={t('Key numbers')} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <TodoPanel
          title={t('To do')}
          items={todos}
          groups={GROUPS}
          emptyTitle={t('You’re all caught up.')}
          emptyText={t('New work for you will show up here.')}
          action={permissions.tasksManage && <PanelLink to="/tasks">{t('All tasks')}</PanelLink>}
        />
        <div className="min-w-0 space-y-5">
          <AgendaPanel
            title={t('Coming up')}
            items={agenda}
            action={<PanelLink to="/calendar">{t('Calendar')}</PanelLink>}
            emptyText={t('Nothing is due in the next two weeks.')}
          />
          {permissions.historyView && (
            <Panel title={t('Recent activity')} action={<PanelLink to="/archive">{t('History')}</PanelLink>}>
              {activities.length ? (
                <ul className="space-y-0.5 px-3 pb-4 pt-2 sm:px-4">
                  {activities.slice(0, 5).map((activity) => {
                    const body = (
                      <>
                        <AvatarMonogram initials={activity.initials} src={photoByName[activity.actor]} bg={activity.avatarBg} text={activity.avatarText} size="circle" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-semibold text-[#1E1926]">{activity.text}</span>
                          <span className="block truncate text-xs text-[#766E84]">{[activity.target, formatDate(activity.time)].filter(Boolean).join(' · ')}</span>
                        </span>
                      </>
                    );
                    return (
                      <li key={activity.id}>
                        {activity.clientId ? (
                          <button type="button" onClick={() => navigate(`/clients/${activity.clientId}`)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-[#FAF9FC]">{body}</button>
                        ) : <div className="flex items-center gap-3 px-2 py-2">{body}</div>}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="px-5 pb-6 pt-3 text-sm text-[#766E84] sm:px-6">{t('No recent activity to show.')}</p>}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
