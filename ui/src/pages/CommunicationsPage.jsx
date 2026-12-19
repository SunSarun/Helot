import { useLanguage } from '../locales/language';
import { lazy, Suspense, useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { dateKey, dueWithin, todayKey } from '../lib/dates';
import { Check, MessagesSquare, UsersRound } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import './CommunicationsPage.css';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  SearchInput,
  StatusBadge,
  AvatarMonogram,
  Modal,
} from '../components/ui/Primitives';

const PortalMessagesPage = lazy(() => import('./portal/PortalMessagesPage'));

export default function CommunicationsPage() {
  const { t } = useLanguage();
  const { openModal, activeRole } = useCrm();
  const [params] = useSearchParams();
  const canMessageClients = activeRole.permissions.communicationsManage;
  const view = params.get('view');
  const internal = !canMessageClients || view === 'internal';
  const log = !internal && (view === 'log' || params.has('record'));
  const tabs = canMessageClients && (
    <nav aria-label={t('Communications')} className="flex flex-wrap items-center gap-1">
      <Link to="/communications" className="chat-tab" aria-current={!internal && !log ? 'page' : undefined}>
        <MessagesSquare size={16} aria-hidden="true" />{t('Client messages')}
      </Link>
      <Link to="/communications?view=internal" className="chat-tab" aria-current={internal ? 'page' : undefined}>
        <UsersRound size={16} aria-hidden="true" />{t('Internal messages')}
      </Link>
    </nav>
  );

  return (
    <div className="communications-messenger space-y-6" data-channel={internal ? 'internal' : 'client'}>
      <PageHeader
        title={t(log ? 'Interaction log' : canMessageClients ? 'Communications' : 'Internal messages')}
        actions={log
          ? <PrimaryButton onClick={() => openModal('logInteraction')}>{t('Log Interaction')}</PrimaryButton>
          : (!internal && <Link to="/communications?view=log" className="auth-link text-sm">{t('Interaction log')}</Link>)}
      />
      {log ? (
        <>
          <div className="chat-toolbar rounded-xl border p-2.5">{tabs}</div>
          <InteractionLog />
        </>
      ) : (
        <Suspense fallback={<p className="workspace-message" role="status">{t('Loading messages…')}</p>}>
          <PortalMessagesPage key={internal ? 'internal' : 'client'} mode={internal ? 'internal' : 'client'} tabs={tabs} />
        </Suspense>
      )}
    </div>
  );
}

function InteractionLog() {
  const { t, formatDate } = useLanguage();
  const { communications, completeFollowUp, setFollowUpReminder } = useCrm();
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
    );
  }, [communications, search]);

  const followUpSchedule = useMemo(() => {
    return communications
      .filter((c) => c.followUpFullDate && c.statusType !== 'completed')
      .sort((left, right) => dateKey(left.followUpFullDate).localeCompare(dateKey(right.followUpFullDate)));
  }, [communications]);

  const getDatePillStyle = (item) => {
    if (item.isToday) return 'bg-[#FCE9ED] text-[#A42843]';
    if (dateKey(item.followUpFullDate) < todayKey()) return 'bg-[#FCE9ED] text-[#A42843]';
    if (dueWithin(item.followUpFullDate)) return 'bg-[#E6F3F2] text-[#146C66]';
    return 'bg-[#F1EFF5] text-[#625A70]';
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="I"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Interactions this month")}
          value={kpis.total}
          subtext={t("Logged across client accounts")}
        />
        <KpiCard
          code="F"
          iconBg="bg-[#FDF4E3]"
          iconText="text-[#9A6314]"
          label={t("Follow-ups due")}
          value={kpis.followUpsDue}
          subtext={t("Next 7 days")}
          subtextColor="text-[#9A6314]"
        />
        <KpiCard
          code="A"
          iconBg="bg-[#E6F4F2]"
          iconText="text-[#0F6B66]"
          label={t("Awaiting response")}
          value={kpis.awaiting}
          subtext={t("Client action required")}
          subtextColor="text-[#0F6B66]"
        />
        <KpiCard
          code="O"
          iconBg="bg-[#FCE9ED]"
          iconText="text-[#A42843]"
          label={t("Overdue follow-ups")}
          value={kpis.overdueFollowUps}
          subtext={t("Need attention")}
          subtextColor="text-[#A42843]"
        />
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Recent Interactions */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Recent interactions")}</h2>
              <p className="text-xs text-[#766E84] mt-0.5">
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

          <div className="divide-y divide-[#F1EFF5]">
            {filteredComms.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#766E84]">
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
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF9FC] px-2 -mx-2 rounded-xl cursor-pointer transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <AvatarMonogram
                      initials={item.badgeLetter}
                      bg={item.badgeBg}
                      text={item.badgeText}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#1E1926]">{item.clientName}</p>
                      <p className="text-[13px] text-[#4E465C] mt-0.5">{item.summary}</p>
                      <p className="text-xs text-[#8E869C] mt-1">
                        {item.employee} &nbsp; {formatDate(item.date)}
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
        </div>

        {/* Follow-up Calendar */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#ECE9F1] p-6 shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
          <div className="mb-5">
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Follow-up calendar")}</h2>
            <p className="text-xs text-[#766E84] mt-0.5">{t("Upcoming commitments")}</p>
          </div>

          <div className="divide-y divide-[#F1EFF5]">
            {followUpSchedule.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex items-start justify-between gap-3"
              >
                <div>
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-[11px] font-semibold mb-2 ${getDatePillStyle(
                      item
                    )}`}
                  >
                    {item.isToday ? t`Today • ${formatDate(item.followUpFullDate, false, item.followUpDate)}` : formatDate(item.followUpFullDate, false, item.followUpDate)}
                  </span>
                  <p className="text-sm font-bold text-[#1E1926]">{item.clientName}</p>
                  <p className="text-xs text-[#766E84] mt-0.5">
                    {item.calendarTask || item.summary}
                  </p>
                </div>

                {item.statusType !== 'completed' ? (
                  <button
                    type="button"
                    onClick={() => completeFollowUp(item.id)}
                    title={t("Mark follow-up complete")}
                    className="mt-1 p-1.5 rounded-lg border border-[#E5E1ED] text-[#766E84] hover:text-[#1E6F43] hover:border-[#1E6F43]/30 hover:bg-[#E6F4EC] transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-[#1E6F43] mt-1">{t("Done")}</span>
                )}
              </div>
            ))}
          </div>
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
              <p className="font-semibold text-[#766E84] uppercase tracking-wider text-[10px]">
                {t("Summary")}
              </p>
              <p className="text-sm font-semibold text-[#1E1926] mt-1">
                {selectedComm.summary}
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#766E84] uppercase tracking-wider text-[10px]">
                {t("Meeting Notes & Follow-up Requirements")}
              </p>
              <p className="text-[#3E374B] mt-1 leading-relaxed bg-[#F8F7FA] p-3.5 rounded-xl border border-[#ECE9F1]">
                {selectedComm.meetingNotes}
              </p>
            </div>
            {selectedComm.pendingRequest && (
              <div>
                <p className="font-semibold text-[#766E84] uppercase tracking-wider text-[10px]">
                  {t("Pending Client Request")}
                </p>
                <p className="text-[#9A6314] font-semibold mt-1">
                  {selectedComm.pendingRequest}
                </p>
              </div>
            )}
            <div className="flex justify-end gap-2.5 pt-2">
              {selectedComm.statusType !== 'completed' && (
                <SecondaryButton
                  onClick={async () => {
                    if (await completeFollowUp(selectedComm.id)) closeInteraction();
                  }}
                >
                  {t("Mark Completed")}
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
