import { useEffect, useId, useRef } from 'react';
import { Archive, ArrowLeft, ArrowRight, CalendarDays, Check, Circle, Clock3, Download, FileText, MessageSquare } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router';
import { KpiCard, PageHeader, PrimaryButton, StatusBadge } from '../../components/ui/Primitives';
import { useCrm } from '../../context/CrmContext';
import { dateKey, dateLabel } from '../../lib/dates';
import { csvValue, portalServiceLink, upcomingPortalEvents } from '../../lib/portalRecords';
import { useLanguage } from '../../locales/language';

export function PortalPanel({ id, title, action, children }) {
  const heading = useId();
  const section = useRef(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (id && hash === `#${id}`) section.current?.scrollIntoView();
  }, [hash, id]);

  return (
    <section ref={section} id={id} aria-labelledby={heading} className="scroll-mt-28 rounded-2xl border border-[#ECE9F1] bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className="text-lg font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PortalDate({ value, full = true }) {
  const { formatDate } = useLanguage();
  const key = dateKey(value);
  return key ? <time dateTime={key}>{formatDate(key, full, dateLabel(key, full))}</time> : <span>—</span>;
}

function PanelLink({ to, children }) {
  return <Link to={to} className="auth-link text-sm">{children}<ArrowRight size={15} aria-hidden="true" /></Link>;
}

function EmptyText({ children }) {
  return <p className="rounded-xl bg-[#F8F5FB] px-4 py-4 text-sm text-[#665D74]">{children}</p>;
}

function ProgressBar({ service }) {
  const { t, language } = useLanguage();
  if (service.progress?.percent == null) return null;
  const percent = service.progress.percent / 100;
  const percentText = new Intl.NumberFormat(language, { style: 'percent' }).format(percent);
  return (
    <div className="min-w-32 flex-1">
      <div className="mb-1.5 flex justify-between gap-2 text-xs font-semibold text-[#665D74]">
        <span>{t('Progress')}</span><span>{percentText}</span>
      </div>
      <progress className="block h-2 w-full overflow-hidden rounded-full bg-[#F1EDF5] accent-[#6C378B]" value={percent} max={1} aria-label={t('Service progress')} />
    </div>
  );
}

function ServiceCards({ services, empty, compact = false }) {
  const { t } = useLanguage();
  if (!services.length) return <EmptyText>{empty}</EmptyText>;
  return (
    <ul className={`grid gap-3 ${compact ? '' : 'md:grid-cols-2'}`}>
      {services.map((service) => (
        <li key={service.id}>
          <Link to={portalServiceLink(service.id)} className="block h-full rounded-xl border border-[#E7E0ED] p-4 hover:border-[#CDB7DA] hover:bg-[#FDFBFE]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-[#3F1458]">{t(service.serviceName)}</p>
                <p className="mt-1 text-xs text-[#665D74]">{t(service.cycleLabel)}</p>
              </div>
              <StatusBadge label={service.status} />
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
              <ProgressBar service={service} />
              {service.contractEnd && (
                <p className="inline-flex items-center gap-1.5 text-xs text-[#665D74]">
                  <CalendarDays size={14} aria-hidden="true" /><PortalDate value={service.contractEnd} />
                </p>
              )}
              <ArrowRight size={16} className="ml-auto text-[#5E257E]" aria-hidden="true" />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function DocumentList({ documents, empty }) {
  const { t } = useLanguage();
  if (!documents.length) return <EmptyText>{empty}</EmptyText>;
  return (
    <ul className="divide-y divide-[#F1EFF5]">
      {documents.map((document) => (
        <li key={document.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
          <div className="flex min-w-0 items-start gap-2.5">
            <FileText size={17} className="mt-0.5 shrink-0 text-[#5E257E]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold">{t(document.documentName)}</p>
              <p className="mt-0.5 text-xs text-[#665D74]">{t(document.serviceName)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#665D74]">
            {document.status === 'Received' && document.receivedDate && <><span>{t('Received')}</span><PortalDate value={document.receivedDate} /></>}
            {document.status !== 'Received' && document.dueDate && <><span>{t('Due date')}</span><PortalDate value={document.dueDate} /></>}
            <StatusBadge label={document.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function PortalEventList({ events, empty }) {
  const { t } = useLanguage();
  if (!events.length) return <EmptyText>{empty}</EmptyText>;
  return (
    <ul className="divide-y divide-[#F1EFF5]">
      {events.map(({ id, to, title, day, type }) => (
        <li key={id}>
          <Link className="flex min-w-0 items-start justify-between gap-3 rounded-lg px-2 py-3 hover:bg-[#F8F5FB]" to={to}>
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold">{t(title)}</p>
              <p className="mt-0.5 text-xs text-[#665D74]">{t(type)}</p>
            </div>
            <span className="shrink-0 text-xs font-semibold text-[#5E257E]"><PortalDate value={day} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PortalOverviewPage() {
  const { t } = useLanguage();
  const crm = useCrm();
  const active = crm.engagements.filter((service) => service.status !== 'Completed');
  const needed = crm.documents.filter((document) => document.status !== 'Received');
  const upcoming = upcomingPortalEvents(crm);
  const reservations = crm.reservations || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-plum-900 px-5 py-6 text-white sm:px-7">
        <div className="min-w-0">
          <h1 className="break-words text-2xl font-bold sm:text-3xl">{t`Welcome, ${crm.activeUser.settings.displayName}`}</h1>
          <p className="mt-2 text-sm text-[#EAD9F3]">{t('Track your tax services, deadlines, and document requests.')}</p>
        </div>
        <Link to="/portal/messages" className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-plum-900 hover:bg-plum-100">
          <MessageSquare size={16} aria-hidden="true" />{t('Message your team')}
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard code="SV" label={t('Open services')} value={active.length} />
        <KpiCard code="DOC" label={t('Documents outstanding')} value={needed.length} iconBg="bg-[#FDF4E3]" iconText="text-[#9A6314]" />
        <KpiCard code="D" label={t('Upcoming dates')} value={upcoming.length} iconBg="bg-[#E6F4F2]" iconText="text-[#0F6B66]" />
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1.25fr_1fr]">
        <PortalPanel title={t('Your services')} action={<PanelLink to="/portal/services">{t('View all')}</PanelLink>}>
          <ServiceCards services={active.slice(0, 4)} empty={t('You have no open service engagements.')} compact />
        </PortalPanel>
        <PortalPanel title={t('Upcoming dates')} action={<PanelLink to="/portal/calendar">{t('Open calendar')}</PanelLink>}>
          <PortalEventList events={upcoming.slice(0, 6)} empty={t('You have no upcoming dates.')} />
        </PortalPanel>
      </div>
      {reservations.length > 0 && (
        <PortalPanel id="consultations" title={t('Consultation requests')}>
          <ul className="divide-y divide-[#F1EFF5]">
            {reservations.map((reservation) => (
              <li key={reservation.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-semibold">{t(reservation.serviceInterest)}</p>
                <div className="flex items-center gap-3 text-xs text-[#665D74]">
                  {reservation.appointmentDate && <PortalDate value={reservation.appointmentDate} />}
                  <StatusBadge label={reservation.status} />
                </div>
              </li>
            ))}
          </ul>
        </PortalPanel>
      )}
      {needed.length > 0 && (
        <PortalPanel title={t('Documents outstanding')} action={<PanelLink to="/portal/services#documents">{t('View checklist')}</PanelLink>}>
          <DocumentList documents={needed.slice(0, 5)} />
        </PortalPanel>
      )}
    </div>
  );
}

export function PortalServicesPage() {
  const { t } = useLanguage();
  const { engagements, documents } = useCrm();
  const open = engagements.filter((service) => service.status !== 'Completed');

  return (
    <div className="space-y-6">
      <PageHeader title={t('Your services')} subtitle={t('Review contract dates and follow the milestones for each service.')} />
      <PortalPanel title={t('Open services')} action={<PanelLink to="/portal/archive">{t('Completed services')}</PanelLink>}>
        <ServiceCards services={open} empty={t('You have no open service engagements.')} />
      </PortalPanel>
      <PortalPanel id="documents" title={t('Document checklist')} action={<PanelLink to="/portal/messages">{t('Send a file securely')}</PanelLink>}>
        <DocumentList documents={documents} empty={t('There are no document requests.')} />
      </PortalPanel>
    </div>
  );
}

export function PortalServicePage() {
  const { t } = useLanguage();
  const { id } = useParams();
  const { engagements, documents } = useCrm();
  const service = engagements.find((engagement) => engagement.id === id);
  const backLink = <Link to="/portal/services" className="auth-link text-sm"><ArrowLeft size={15} aria-hidden="true" />{t('Your services')}</Link>;

  if (!service) return <div className="space-y-4">{backLink}<PageHeader title={t('Service not found')} /></div>;

  const stages = service.progress?.stages || [];
  const checklist = documents.filter((item) => item.engagementId === service.id);
  const generalDocuments = documents.some((item) => !item.engagementId && item.serviceName === service.serviceName);

  return (
    <div className="space-y-6">
      {backLink}
      <PageHeader title={t(service.serviceName)} subtitle={t(service.cycleLabel)} actions={<StatusBadge label={service.status} />} />
      <div className="grid items-start gap-5 xl:grid-cols-[1.5fr_1fr]">
        <PortalPanel title={t('Service progress')}>
          <ProgressBar service={service} />
          {stages.length ? (
            <ol className="mt-5 divide-y divide-[#F1EFF5]">
              {stages.map((stage) => {
                const Icon = stage.status === 'Completed' ? Check : stage.status === 'In Progress' ? Clock3 : Circle;
                return (
                  <li key={stage.id} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#F3ECF8] text-[#5E257E]"><Icon size={16} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="break-words text-sm font-semibold">{t(stage.label)}</h3>
                        <StatusBadge label={stage.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#665D74]">
                        {stage.dueDate && <span>{t('Due date')} · <PortalDate value={stage.dueDate} /></span>}
                        {stage.completedAt && <span>{t('Completed')} · <PortalDate value={stage.completedAt.slice(0, 10)} /></span>}
                      </div>
                      {stage.customerNote && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[#51465D]">{stage.customerNote}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : <div className="mt-4"><EmptyText>{t('No milestones have been published yet.')}</EmptyText></div>}
        </PortalPanel>
        <PortalPanel title={t('Engagement details')}>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="mb-1 text-xs text-[#665D74]">{t('Contract Start')}</dt><dd className="font-semibold"><PortalDate value={service.contractStart} /></dd></div>
            <div><dt className="mb-1 text-xs text-[#665D74]">{t('Contract End')}</dt><dd className="font-semibold"><PortalDate value={service.contractEnd} /></dd></div>
          </dl>
        </PortalPanel>
      </div>
      <PortalPanel title={t('Document checklist')} action={<PanelLink to="/portal/messages">{t('Send a file securely')}</PanelLink>}>
        <DocumentList documents={checklist} empty={t('There are no document requests for this engagement.')} />
        {generalDocuments && <div className="mt-4"><PanelLink to="/portal/services#documents">{t('View the full checklist')}</PanelLink></div>}
      </PortalPanel>
    </div>
  );
}

export function PortalArchivePage() {
  const { t } = useLanguage();
  const { engagements, documents } = useCrm();
  const completed = engagements.filter((service) => service.status === 'Completed');
  const received = documents.filter((document) => document.status === 'Received');

  return (
    <div className="space-y-6">
      <PageHeader title={t('Archive')} subtitle={t('Review completed engagements, received documents, and archived messages.')} />
      <PortalPanel title={t('Completed services')}>
        <ServiceCards services={completed} empty={t('No completed services yet.')} />
      </PortalPanel>
      <PortalPanel title={t('Received documents')}>
        <DocumentList documents={received} empty={t('No received documents yet.')} />
      </PortalPanel>
      <PortalPanel title={t('Archived messages')}>
        <Link to="/portal/messages?tab=archive" className="auth-link text-sm"><Archive size={16} aria-hidden="true" />{t('Open archived messages')}</Link>
      </PortalPanel>
    </div>
  );
}

export function PortalReportsPage() {
  const { t } = useLanguage();
  const { engagements, documents } = useCrm();
  const stages = engagements.flatMap((service) => service.progress?.stages || []);

  function exportReport() {
    const headings = ['Record type', 'Service', 'Item', 'Status', 'Due date', 'Progress (%)'];
    const rows = engagements.flatMap((service) => [
      [t('Service'), t(service.serviceName), '', t(service.status), dateKey(service.contractEnd), service.progress?.percent],
      ...(service.progress?.stages || []).map((stage) => [t('Milestone'), t(service.serviceName), t(stage.label), t(stage.status), dateKey(stage.dueDate), '']),
    ]);
    rows.push(...documents.map((document) => [t('Document'), t(document.serviceName), t(document.documentName), t(document.status), dateKey(document.dueDate), '']));
    const csv = [headings.map(t), ...rows].map((row) => row.map(csvValue).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'shalom-service-report.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t('Reports')} subtitle={t('Review and export a summary of the services and document requests in your portal.')} actions={(
        <PrimaryButton onClick={exportReport} disabled={!engagements.length && !documents.length}><Download size={16} aria-hidden="true" />{t('Export CSV')}</PrimaryButton>
      )} />
      <div className="grid gap-3 sm:grid-cols-3">
        <KpiCard code="SV" label={t('Service engagements')} value={engagements.length} />
        <KpiCard code="OK" label={t('Completed milestones')} value={stages.filter((stage) => stage.status === 'Completed').length} iconBg="bg-[#E6F4EC]" iconText="text-[#1E6F43]" />
        <KpiCard code="DOC" label={t('Received documents')} value={documents.filter((item) => item.status === 'Received').length} iconBg="bg-[#E6F4F2]" iconText="text-[#0F6B66]" />
      </div>
      <PortalPanel title={t('Service summary')}>
        <ServiceCards services={engagements} empty={t('There are no service engagements to report.')} />
      </PortalPanel>
    </div>
  );
}
