import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { useLanguage } from '../locales/language';
import { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { dateKey, dueWithin, todayKey } from '../lib/dates';
import { AlarmClock, CalendarClock, Check, ClipboardList, Hourglass, MessagesSquare, NotebookPen, Send, UsersRound } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import DeleteAction from '../components/ui/DeleteAction';
import './CommunicationsPage.css';
import {
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  KpiRow,
  SearchInput,
  StatusBadge,
  AvatarMonogram,
  Modal,
} from '../components/ui/Primitives';
// The messengers load with the page, so switching tabs never waits for a download or flashes "Loading messages…".
import TelegramChat from './TelegramChat';
import PortalMessagesPage from './portal/PortalMessagesPage';

export default function CommunicationsPage() {
  const { t } = useLanguage();
  const { openModal, activeRole } = useCrm();
  const [params] = useSearchParams();
  const canMessageClients = activeRole.permissions.communicationsManage;
  const view = params.get('view');
  const internal = !canMessageClients || view === 'internal';
  const log = !internal && (view === 'log' || params.has('record'));
  const telegram = !internal && !log && view === 'telegram';
  const tabs = canMessageClients && (
    <nav aria-label={t('Messages')} className="flex flex-wrap items-center gap-1">
      <Link to="/communications" className="chat-tab" aria-current={!internal && !log && !telegram ? 'page' : undefined}>
        <MessagesSquare size={16} aria-hidden="true" />{t('Client messages')}
      </Link>
      <Link to="/communications?view=internal" className="chat-tab" aria-current={internal ? 'page' : undefined}>
        <UsersRound size={16} aria-hidden="true" />{t('Team messages')}
      </Link>
      <Link to="/communications?view=telegram" className="chat-tab" aria-current={telegram ? 'page' : undefined}>
        <Send size={16} aria-hidden="true" />{t('Telegram')}
      </Link>
      <Link to="/communications?view=log" className="chat-tab" aria-current={log ? 'page' : undefined}>
        <ClipboardList size={16} aria-hidden="true" />{t('Call & meeting notes')}
      </Link>
    </nav>
  );

  return (
    <div className="communications-messenger chat-page flex flex-col" data-channel={internal ? 'internal' : 'client'}>
      {/* The tab bar is the top of the page; the heading stays available to screen readers. */}
      <h1 className="sr-only">{t(log ? 'Call & meeting notes' : canMessageClients ? 'Messages' : 'Team messages')}</h1>
      {log ? (
        <>
          <div className="chat-toolbar flex flex-wrap items-center justify-between gap-3 border-b p-2.5">
            {tabs}
            <PrimaryButton onClick={() => openModal('logInteraction')} className="chat-primary min-h-10.5">{t('Add note')}</PrimaryButton>
          </div>
          <div className="chat-page-body"><InteractionLog /></div>
        </>
      ) : (
        telegram ? <TelegramChat tabs={tabs} /> : <PortalMessagesPage key={internal ? 'internal' : 'client'} mode={internal ? 'internal' : 'client'} tabs={tabs} />
      )}
    </div>
  );
}

function InteractionLog() {
  const { t, formatDate } = useLanguage();
  const { communications, completeFollowUp, setFollowUpReminder, deleteRecord, activeRole, clients } = useCrm();
  const logos = new Map(clients.map((client) => [client.id, client.logo]));
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(params.get('record'));
  const selectedComm = communications.find(({ id }) => id === selectedId);
  const closeInteraction = () => {
    setSelectedId(null);
    if (params.has('record')) setParams({ view: 'log' }, { replace: true });
  };

  const kpis = useMemo(() => {
    const total = communications.filter((item) => dateKey(item.date).startsWith(todayKey().slice(0, 7))).length;
    const followUpsDue = communications.filter((c) => c.statusType !== 'completed' && dueWithin(c.followUpFullDate)).length;
    const awaiting = communications.filter((c) => c.statusType === 'awaiting').length;
    const overdueFollowUps = communications.filter(
      (c) => c.statusType !== 'completed' && dateKey(c.followUpFullDate) && dateKey(c.followUpFullDate) < todayKey()
    ).length;
    return { total, followUpsDue, awaiting, overdueFollowUps };
  }, [communications]);

  const filteredComms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return communications.filter(
      (c) =>
        !q ||
        c.clientName.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        c.employee.toLowerCase().includes(q)
    // Newest first.
    ).sort((left, right) => (dateKey(right.date) || '').localeCompare(dateKey(left.date) || ''));
  }, [communications, search]);

  const followUpSchedule = useMemo(() => {
    return communications
      .filter((c) => c.followUpFullDate && c.statusType !== 'completed')
      .sort((left, right) => dateKey(left.followUpFullDate).localeCompare(dateKey(right.followUpFullDate)));
  }, [communications]);

  const getDatePillStyle = (item) => {
    if (item.isToday) return 'bg-danger-soft text-danger';
    if (dateKey(item.followUpFullDate) < todayKey()) return 'bg-danger-soft text-danger';
    if (dueWithin(item.followUpFullDate)) return 'bg-teal-soft text-teal';
    return 'bg-tint text-muted';
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <KpiRow>
        <KpiCard
          icon={NotebookPen}
          iconBg="bg-brand-soft"
          iconText="text-brand-text"
          label={t("Notes this month")}
          value={kpis.total}
          subtext={t("Across all clients")}
        />
        <KpiCard
          icon={CalendarClock}
          iconBg="bg-warning-soft"
          iconText="text-warning"
          label={t("Follow-ups due")}
          value={kpis.followUpsDue}
          subtext={t("Next 7 days")}
          subtextColor="text-warning"
        />
        <KpiCard
          icon={Hourglass}
          iconBg="bg-teal-soft"
          iconText="text-teal"
          label={t("Awaiting response")}
          value={kpis.awaiting}
          subtext={t("Client action required")}
          subtextColor="text-teal"
        />
        <KpiCard
          icon={AlarmClock}
          iconBg="bg-danger-soft"
          iconText="text-danger"
          label={t("Overdue follow-ups")}
          value={kpis.overdueFollowUps}
          subtext={t("Need attention")}
          subtextColor={kpis.overdueFollowUps ? 'text-danger' : 'text-muted'}
        />
      </KpiRow>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Recent Interactions */}
        <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-ink">{t("Recent interactions")}</h2>
              <p className="text-[13px] text-muted mt-0.5">
                {t("Communication history across client accounts")}
              </p>
            </div>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("Search interactions")}
              className="sm:w-56"
            />
          </div>

          <SelectableList rows={filteredComms} kind="communications" describe={r => r.clientName + ' · ' + r.summary}>
            <div className="divide-y divide-line-soft">
              {filteredComms.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-muted">
                  {t("No interactions match your search.")}
                </p>
              ) : (
                filteredComms.map((item) => (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedId(item.id);
                      }
                    }}
                    onClick={() => setSelectedId(item.id)}
                    className="flex flex-col justify-between gap-3 px-5 py-4 transition-colors hover:bg-inset cursor-pointer sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <RowCheck row={item} />
                      <AvatarMonogram
                        initials={item.badgeLetter}
                        src={logos.get(item.clientId)}
                        bg={item.badgeBg}
                        text={item.badgeText}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{item.clientName}</p>
                        <p className="text-[13px] text-body mt-0.5">{item.summary}</p>
                        <p className="text-xs text-muted mt-1">
                          {item.employee} · {formatDate(item.date)}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusBadge
                        label={item.statusType === 'followup' ? t`Follow-up ${formatDate(item.followUpFullDate, false, item.followUpDate)}` : item.status}
                        variant={
                          item.statusType === 'followup'
                            ? 'followup'
                            : item.statusType === 'awaiting'
                            ? 'Awaiting reply'
                            : 'Completed'
                        }
                        className="min-w-[126px]"
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </SelectableList>
        </div>

        {/* Follow-up Calendar */}
        <div className="lg:col-span-5 overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-base font-semibold text-ink">{t("Follow-up calendar")}</h2>
            <p className="text-[13px] text-muted mt-0.5">{t("Upcoming commitments")}</p>
          </div>

          <SelectableList rows={followUpSchedule} kind="communications" describe={r => r.clientName + ' · ' + r.summary}>
            <div className="divide-y divide-line-soft">
              {followUpSchedule.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-5 py-3.5"
                >
                  <RowCheck row={item} />
                  <div className="flex-1">
                    <span
                      className={`mb-1.5 inline-block rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${getDatePillStyle(
                        item
                      )}`}
                    >
                      {item.isToday ? t`Today • ${formatDate(item.followUpFullDate, false, item.followUpDate)}` : formatDate(item.followUpFullDate, false, item.followUpDate)}
                    </span>
                    <p className="text-sm font-semibold text-ink">{item.clientName}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {item.calendarTask || item.summary}
                    </p>
                  </div>

                  {item.statusType !== 'completed' ? (
                    <button
                      type="button"
                      onClick={() => completeFollowUp(item.id)}
                      title={t("Mark follow-up complete")}
                      className="mt-1 p-1.5 rounded-lg border border-line text-muted hover:text-success hover:border-success/30 hover:bg-success-soft transition-colors cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-success mt-1">{t("Done")}</span>
                  )}
                </div>
              ))}
            </div>
          </SelectableList>
        </div>
      </div>

      {/* Interaction Detail Modal */}
      <Modal
        open={Boolean(selectedComm)}
        onClose={closeInteraction}
        title={selectedComm ? `${selectedComm.clientName} — ${t(selectedComm.channel)}` : ''}
        subtitle={selectedComm ? `${selectedComm.employee} • ${formatDate(selectedComm.date)}` : ''}
      >
        {selectedComm && (
          <div className="space-y-4 text-xs">
            <div>
              <p className="text-xs font-medium text-muted">
                {t("Summary")}
              </p>
              <p className="text-sm font-semibold text-ink mt-1">
                {selectedComm.summary}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted">
                {t("Notes and follow-up")}
              </p>
              <p className="text-body mt-1 leading-relaxed bg-canvas p-3.5 rounded-xl border border-line">
                {selectedComm.meetingNotes}
              </p>
            </div>
            {selectedComm.pendingRequest && (
              <div>
                <p className="text-xs font-medium text-muted">
                  {t("Pending request")}
                </p>
                <p className="text-warning font-semibold mt-1">
                  {selectedComm.pendingRequest}
                </p>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              {activeRole?.permissions.recordsDelete && (
                <DeleteAction inline name={`${selectedComm.clientName} · ${selectedComm.channel}`} className="mr-auto"
                  onDelete={async () => {
                    if (!await deleteRecord('communications', selectedComm.id, 'Interaction deleted.')) return false;
                    closeInteraction();
                    return true;
                  }} />
              )}
              {selectedComm.statusType !== 'completed' && (
                <SecondaryButton
                  onClick={async () => {
                    if (await completeFollowUp(selectedComm.id)) closeInteraction();
                  }}
                >
                  {t("Mark as done")}
                </SecondaryButton>
              )}
              {selectedComm.statusType !== 'completed' && selectedComm.followUpFullDate && (
                <PrimaryButton onClick={() => setFollowUpReminder(selectedComm.id, !selectedComm.reminderEnabled)}>
                  {selectedComm.reminderEnabled ? t("Turn off reminder") : t("Enable reminder")}
                </PrimaryButton>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
