import { useEffect, useId, useRef, useState } from 'react';
import { Archive, ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, Check, Circle, CircleCheck, Clock3, CreditCard, FileText, FileUp, Hourglass, MessageSquare, Paperclip, Plus, ReceiptText, Upload } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router';
import FilterBar, { MainFilters } from '../../components/ui/FilterBar';
import { Card, KpiCard, PageHeader, PrimaryButton, SecondaryButton, StatusBadge } from '../../components/ui/Primitives';
import { RequestServiceModal, ServiceRequestList } from './PortalServiceRequests';
import { useCrm } from '../../context/CrmContext';
import { UploadSpot } from '../../components/ui/UploadProgress';
import { dateKey, dateLabel, todayKey } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { useListFilters } from '../../lib/useListFilters';
import { useWorkspaceData } from '../../lib/useWorkspaceData';
import { AgendaPanel, StatTiles } from '../../components/dashboard/DashboardParts';
import { greeting } from '../../lib/dashboard';
import { portalDocumentFilters, portalHistoryFilters, requestFilters, serviceFilters, worthFiltering } from '../../lib/listFilters';
import { isSubmitted, needsUpload, portalServiceLink, upcomingPortalEvents } from '../../lib/portalRecords';
import { useLanguage } from '../../locales/language';

// ``filter``: the FilterBar of the panel's list, drawn from edge to edge under the title.
export function PortalPanel({ id, title, action, filter, children }) {
  const heading = useId();
  const section = useRef(null);
  const { hash } = useLocation();
  useEffect(() => {
    if (id && hash === `#${id}`) section.current?.scrollIntoView();
  }, [hash, id]);

  return (
    <section ref={section} id={id} aria-labelledby={heading} className="scroll-mt-28 rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id={heading} className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {filter && <div className="-mx-5 mb-4 border-t border-line">{filter}</div>}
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
  return <p className="rounded-xl bg-brand-softer px-4 py-4 text-sm text-muted">{children}</p>;
}

function ProgressBar({ service }) {
  const { t, language } = useLanguage();
  if (service.progress?.percent == null) return null;
  const percent = service.progress.percent / 100;
  const percentText = new Intl.NumberFormat(language, { style: 'percent' }).format(percent);
  return (
    <div className="min-w-32 flex-1">
      <div className="mb-1.5 flex justify-between gap-2 text-xs font-semibold text-muted">
        <span>{t('Progress')}</span><span>{percentText}</span>
      </div>
      <progress className="block h-2 w-full overflow-hidden rounded-full bg-tint accent-brand" value={percent} max={1} aria-label={t('Service progress')} />
    </div>
  );
}

function ServiceCards({ services, empty, compact = false }) {
  const { t } = useLanguage();
  if (!services.length) return <EmptyText>{empty}</EmptyText>;
  return (
    <ul className={`grid gap-3 ${compact ? '' : 'md:grid-cols-2'}`}>
      {services.map((service) => (
        <li className="flex items-center gap-3" key={service.id}>
          <Link to={portalServiceLink(service.id)} className="block flex-1 h-full rounded-xl border border-line p-4 hover:border-brand-line hover:bg-inset">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-brand-text">{t(service.serviceName)}</p>
                <p className="mt-1 text-xs text-muted">{t(service.cycleLabel)}</p>
              </div>
              <StatusBadge label={service.status} />
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-x-5 gap-y-3">
              <ProgressBar service={service} />
              {service.contractEnd && (
                <p className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <CalendarDays size={14} aria-hidden="true" /><PortalDate value={service.contractEnd} />
                </p>
              )}
              <ArrowRight size={16} className="ml-auto text-brand-text" aria-hidden="true" />
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// The button keeps one size while it uploads: the progress shows on the row's own line below (UploadSpot).
function DocumentUpload({ document }) {
  const { t } = useLanguage();
  const { uploadPortalDocument, saving } = useCrm();
  const input = useRef(null);
  const [uploading, setUploading] = useState(false);
  const idle = t(document.submitted ? 'Replace file' : 'Upload file');
  const action = uploading ? t('Uploading…') : idle;

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      await uploadPortalDocument(document.id, file);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex w-full flex-col items-end gap-1.5 sm:w-auto">
      <input ref={input} type="file" className="hidden" tabIndex={-1} aria-hidden="true" onChange={upload} />
      <SecondaryButton
        onClick={() => input.current?.click()}
        disabled={saving}
        aria-label={`${action} · ${t(document.documentName)}`}
        className="px-3! py-1.5! text-xs!"
      >
        <Upload size={14} aria-hidden="true" />
        <span className="grid">
          <span className="invisible col-start-1 row-start-1">{idle}</span>
          <span className="invisible col-start-1 row-start-1">{t('Uploading…')}</span>
          <span className="col-start-1 row-start-1">{action}</span>
        </span>
      </SecondaryButton>
    </div>
  );
}

function DocumentList({ documents, empty }) {
  const { t } = useLanguage();
  if (!documents.length) return <EmptyText>{empty}</EmptyText>;
  return (
    <ul className="divide-y divide-line-soft">
      {documents.map((document) => (
        <li key={document.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <FileText size={17} className="mt-0.5 shrink-0 text-brand-text" aria-hidden="true" />
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold">{t(document.documentName)}</p>
                <p className="mt-0.5 text-xs text-muted">{t(document.serviceName)}</p>
                {isSubmitted(document) && document.fileName && (
                  <p className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-teal">
                    <Paperclip size={12} className="shrink-0" aria-hidden="true" />
                    <span className="[overflow-wrap:anywhere]">{document.fileName}</span>
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              {document.status === 'Received' && document.receivedDate && <><span>{t('Received')}</span><PortalDate value={document.receivedDate} /></>}
              {document.status !== 'Received' && document.dueDate && <><span>{t('Due date')}</span><PortalDate value={document.dueDate} /></>}
              {isSubmitted(document) ? <StatusBadge label="Submitted" /> : <StatusBadge label={document.status} />}
              {document.status !== 'Received' && <DocumentUpload document={document} />}
            </div>
          </div>
          {document.status !== 'Received' && <UploadSpot target={document.id} innerClassName="pt-2.5" />}
        </li>
      ))}
    </ul>
  );
}

export function PortalEventList({ events, empty, showStatus = false }) {
  const { t } = useLanguage();
  if (!events.length) return <EmptyText>{empty}</EmptyText>;
  return (
    <ul className="divide-y divide-line-soft">
      {events.map(({ id, to, title, day, type, detail, status }) => (
        <li key={id} className="flex items-center gap-2">
          <Link className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-3 hover:bg-brand-softer" to={to}>
            <div className="min-w-0 flex-1 basis-36">
              <p className="break-words text-sm font-semibold">{t(title)}</p>
              <p className="mt-0.5 text-xs text-muted">{t(type)}{detail && ` · ${t(detail)}`}</p>
            </div>
            <div className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-xs font-semibold text-brand-text"><PortalDate value={day} /></span>
              {showStatus && status && <StatusBadge label={status} />}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const AGENDA_KINDS = { 'Document deadline': 'document', 'Contract end': 'contract', Consultation: 'meeting' };

// The client Dashboard: what we need from the company, then dates and services.
export function PortalOverviewPage() {
  const { t } = useLanguage();
  const crm = useCrm();
  const active = crm.engagements.filter((service) => service.status !== 'Completed');
  const needed = crm.documents.filter(needsUpload);
  const submitted = crm.documents.filter(isSubmitted);
  const reservations = crm.reservations || [];
  const invoices = useWorkspaceData('/portal/invoices').data?.invoices ?? [];
  const deadlines = useWorkspaceData('/calendar/tax-deadlines').data?.deadlines ?? [];
  const unpaid = invoices.filter((invoice) => invoice.balance > 0);
  const overdue = unpaid.filter((invoice) => invoice.isOverdue);
  const dueCents = unpaid.reduce((sum, invoice) => sum + Math.round(invoice.balance * 100), 0);
  const asks = needed.length + unpaid.length;
  const today = todayKey();
  const agenda = [
    ...upcomingPortalEvents(crm).map(({ id, day, title, type, detail, to }) => ({
      id, date: day, title: t(title), detail: [t(type), detail && t(detail)].filter(Boolean).join(' · '), to, kind: AGENDA_KINDS[type] || 'task',
    })),
    ...deadlines.filter(({ dueDate }) => dueDate >= today && dueDate <= todayKey(14)).map((item) => ({
      id: `gov-${item.id}`, date: item.dueDate, title: item.title, detail: t('Government tax deadline'), to: '/portal/calendar', kind: 'government',
    })),
  ];
  const company = crm.clients[0]?.companyName;
  const amountNote = overdue.length ? { note: t`${overdue.length} overdue`, noteTone: 'alert' }
    : unpaid.length ? { note: t`${unpaid.length} invoices` } : { note: t('Nothing to pay'), noteTone: 'good' };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-linear-120 from-banner to-banner-end px-5 py-6 text-white sm:px-7">
        <div className="min-w-0">
          {company && <p className="break-words text-xs font-semibold uppercase tracking-wider text-on-brand-muted">{company}</p>}
          <h1 className="mt-1 break-words text-2xl font-semibold sm:text-3xl">{greeting(t, crm.activeUser.settings.displayName)}</h1>
          <p className="mt-2 text-sm text-on-brand-muted">
            {asks === 1 ? t('We need 1 thing from you.') : asks ? t`We need ${asks} things from you.` : t('Nothing is needed from you right now.')}
          </p>
        </div>
        <Link to="/portal/messages" className="inline-flex items-center gap-2 rounded-lg bg-gold px-4 py-2.5 text-sm font-semibold text-on-gold hover:brightness-105 focus-visible:outline-gold">
          <MessageSquare size={16} aria-hidden="true" />{t('Message your team')}
        </Link>
      </div>

      <StatTiles label={t('Key numbers')} items={[
        { key: 'services', label: t('Services in progress'), value: active.length, to: '/portal/services', icon: BriefcaseBusiness },
        {
          key: 'documents', label: t('Documents to send'), value: needed.length, to: '/portal/documents', icon: FileUp,
          ...(submitted.length ? { note: t`${submitted.length} being checked` } : {}),
        },
        { key: 'due', label: t('Amount due'), value: formatMoney(dueCents / 100), to: '/portal/invoices', icon: ReceiptText, ...amountNote },
      ]} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <PortalPanel id="to-do" title={t('What we need from you')} action={needed.length > 5 && <PanelLink to="/portal/documents">{t('All documents')}</PanelLink>}>
          {asks ? (
            <div className="space-y-5">
              {needed.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{t('Documents to send')}</h3>
                  <DocumentList documents={needed.slice(0, 5)} />
                </div>
              )}
              {unpaid.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{t('Invoices to pay')}</h3>
                  <ul className="divide-y divide-line-soft">
                    {unpaid.map((invoice) => (
                      <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <CreditCard size={17} className="mt-0.5 shrink-0 text-brand-text" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold tabular-nums">{formatMoney(invoice.balance)}</p>
                            <p className="mt-0.5 break-words text-xs text-muted">{invoice.id} · {t(invoice.serviceName)}</p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                          {invoice.dueFullDate && <><span>{t('Due date')}</span><PortalDate value={invoice.dueFullDate} /></>}
                          {invoice.isOverdue && <StatusBadge label="Overdue" />}
                          <Link to="/portal/invoices" className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas">{t('View invoice')}</Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : <EmptyText>{t('Nothing is needed from you right now. We will let you know when we need a document.')}</EmptyText>}
        </PortalPanel>
        <AgendaPanel title={t('Coming up')} items={agenda} limit={6} action={<PanelLink to="/portal/calendar">{t('Calendar')}</PanelLink>} emptyText={t('You have no upcoming dates.')} />
      </div>

      <PortalPanel title={t('Your services')} action={<PanelLink to="/portal/services">{t('View all')}</PanelLink>}>
        <ServiceCards services={active.slice(0, 4)} empty={t('You have no open service engagements.')} />
      </PortalPanel>

      {reservations.length > 0 && (
        <PortalPanel id="consultations" title={t('Consultation requests')}>
          <ul className="divide-y divide-line-soft">
            {reservations.map((reservation) => (
              <li key={reservation.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <p className="text-sm font-semibold">{t(reservation.serviceInterest)}</p>
                <div className="flex items-center gap-3 text-xs text-muted">
                  {reservation.appointmentDate && <PortalDate value={reservation.appointmentDate} />}
                  <StatusBadge label={reservation.status} />
                </div>
              </li>
            ))}
          </ul>
        </PortalPanel>
      )}
    </div>
  );
}

const documentTexts = (item, t) => [item.documentName, t(item.documentName), item.serviceName, t(item.serviceName), item.fileName];
const serviceTexts = (item, t) => [item.serviceName, t(item.serviceName), item.serviceShort, t(item.cycleLabel)];

// A checklist with its own search and filters. `prefix` tells it from other lists on the page.
function DocumentChecklist({ documents, filtered, prefix, empty, children }) {
  const { t } = useLanguage();
  const list = useListFilters(portalDocumentFilters(documents), { prefix });
  const shown = documents.filter((item) => list.matches(item, documentTexts(item, t)));
  return (
    <PortalPanel id="documents" title={t('Document checklist')} action={<PanelLink to="/portal/messages">{t('Send a file securely')}</PanelLink>}
      filter={filtered && <FilterBar list={list} placeholder="Search documents" searchClassName="sm:w-64" summary={t`${shown.length} documents`} />}>
      <DocumentList documents={shown} empty={documents.length ? t('No document checklist items match your filter.') : empty} />
      {children}
    </PortalPanel>
  );
}

export function PortalServicesPage() {
  const { t } = useLanguage();
  const { engagements, documents, services, serviceRequests = [] } = useCrm();
  const [requesting, setRequesting] = useState(false);
  const open = engagements.filter((service) => service.status !== 'Completed');
  const list = useListFilters(serviceFilters(open, { portal: true }));
  const shown = open.filter((service) => list.matches(service, serviceTexts(service, t)));
  const requestList = useListFilters(requestFilters(serviceRequests), { prefix: 'request' });

  return (
    <div className="space-y-6">
      <PageHeader title={t('Your services')} subtitle={t('Contract dates and progress for each service.')}
        actions={services.length > 0 && (
          <PrimaryButton onClick={() => setRequesting(true)}><Plus size={16} aria-hidden="true" />{t('Request a service')}</PrimaryButton>
        )} />
      <PortalPanel title={t('Open services')} action={<PanelLink to="/portal/archive">{t('Completed services')}</PanelLink>}
        filter={open.length > 0 && <FilterBar list={list} placeholder="Search services" searchClassName="sm:w-64" summary={t`${shown.length} services`} />}>
        <ServiceCards services={shown} empty={open.length ? t('No engagements found for this filter.') : t('You have no open service engagements.')} />
      </PortalPanel>
      {serviceRequests.length > 0 && (
        <PortalPanel id="requests" title={t('Your service requests')} action={<div className="flex flex-wrap items-center gap-2"><MainFilters list={requestList} /></div>}>
          <ServiceRequestList requests={serviceRequests.filter((item) => requestList.matches(item, []))} />
        </PortalPanel>
      )}
      {requesting && <RequestServiceModal onClose={() => setRequesting(false)} />}
      <DocumentChecklist documents={documents} filtered={documents.length > 0} prefix="doc" empty={t('There are no document requests.')} />
    </div>
  );
}

export function PortalDocumentsPage() {
  const { t } = useLanguage();
  const { documents } = useCrm();
  const list = useListFilters(portalDocumentFilters(documents));
  const shown = documents.filter((item) => list.matches(item, documentTexts(item, t)));
  const isReceived = (document) => document.status === 'Received';
  // One bar for all three groups; while it filters, only the groups with a result show.
  const groups = [
    { key: 'upload', title: 'To upload', test: needsUpload, empty: 'There are no documents waiting for you.' },
    { key: 'review', title: 'Awaiting review', test: isSubmitted },
    { key: 'received', title: 'Received documents', test: isReceived, empty: 'No received documents yet.' },
  ].map((group) => ({ ...group, rows: shown.filter(group.test) })).filter(({ rows, empty }) => rows.length || (empty && !list.active));

  return (
    <div className="space-y-6">
      <PageHeader title={t('Documents')} subtitle={t('Send us the documents we need for each service. Files can be up to 1 GB, and we check each one.')} />
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <KpiCard icon={FileUp} label={t('To upload')} value={documents.filter(needsUpload).length} iconBg="bg-warning-soft" iconText="text-warning" />
        <KpiCard icon={Hourglass} label={t('Awaiting review')} value={documents.filter(isSubmitted).length} iconBg="bg-teal-soft" iconText="text-teal" />
        <KpiCard icon={CircleCheck} label={t('Received documents')} value={documents.filter(isReceived).length} iconBg="bg-success-soft" iconText="text-success" />
      </div>
      {documents.length > 0 && (
        <Card><FilterBar list={list} bordered={false} placeholder="Search documents" summary={t`${shown.length} documents`} /></Card>
      )}
      {groups.map(({ key, title, rows, empty }) => (
        <PortalPanel key={key} title={t(title)} action={key === 'upload' && <PanelLink to="/portal/messages">{t('Send a file securely')}</PanelLink>}>
          <DocumentList documents={rows} empty={empty && t(empty)} />
        </PortalPanel>
      ))}
      {!groups.length && <EmptyText>{t('No document checklist items match your filter.')}</EmptyText>}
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
        <PortalPanel id="progress" title={t('Service progress')}>
          <ProgressBar service={service} />
          {stages.length ? (
            <ol className="mt-5 divide-y divide-line-soft">
              {stages.map((stage) => {
                const Icon = stage.status === 'Completed' ? Check : stage.status === 'In Progress' ? Clock3 : Circle;
                return (
                  <li key={stage.id} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text"><Icon size={16} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="break-words text-sm font-semibold">{t(stage.label)}</h3>
                        <StatusBadge label={stage.status} />
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        {stage.dueDate && <span>{t('Due date')} · <PortalDate value={stage.dueDate} /></span>}
                        {stage.completedAt && <span>{t('Completed')} · <PortalDate value={stage.completedAt.slice(0, 10)} /></span>}
                      </div>
                      {stage.customerNote && <p className="mt-2 whitespace-pre-wrap break-words text-sm text-body">{stage.customerNote}</p>}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : <div className="mt-4"><EmptyText>{t('No milestones have been published yet.')}</EmptyText></div>}
        </PortalPanel>
        <PortalPanel title={t('Engagement details')}>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="mb-1 text-xs text-muted">{t('Contract start')}</dt><dd className="font-semibold"><PortalDate value={service.contractStart} /></dd></div>
            <div><dt className="mb-1 text-xs text-muted">{t('Contract end')}</dt><dd className="font-semibold"><PortalDate value={service.contractEnd} /></dd></div>
          </dl>
        </PortalPanel>
      </div>
      <DocumentChecklist documents={checklist} filtered={worthFiltering(checklist)} empty={t('There are no document requests for this engagement.')}>
        {generalDocuments && <div className="mt-4"><PanelLink to="/portal/services#documents">{t('View the full checklist')}</PanelLink></div>}
      </DocumentChecklist>
    </div>
  );
}

export function PortalArchivePage() {
  const { t } = useLanguage();
  const { engagements, documents } = useCrm();
  const entries = [
    ...engagements.filter((service) => service.status === 'Completed')
      .map((record) => ({ type: 'service', record, serviceName: record.serviceName, date: record.contractEnd, texts: serviceTexts(record, t) })),
    ...documents.filter((document) => document.status === 'Received')
      .map((record) => ({ type: 'document', record, serviceName: record.serviceName, date: record.receivedDate, texts: documentTexts(record, t) })),
  ];
  const list = useListFilters(portalHistoryFilters(entries, [['service', 'Completed services'], ['document', 'Received documents']]));
  const shown = entries.filter((entry) => list.matches(entry, entry.texts));
  const [completed, received] = ['service', 'document'].map((type) => shown.filter((entry) => entry.type === type).map(({ record }) => record));

  return (
    <div className="space-y-6">
      <PageHeader title={t('History')} subtitle={t('Finished services, received documents, and old messages.')} />
      {entries.length > 0 && (
        <Card><FilterBar list={list} bordered={false} placeholder="Search archived records" summary={t`${shown.length} records`} /></Card>
      )}
      {(completed.length > 0 || !list.active) && (
        <PortalPanel title={t('Completed services')}>
          <ServiceCards services={completed} empty={t('No completed services yet.')} />
        </PortalPanel>
      )}
      {(received.length > 0 || !list.active) && (
        <PortalPanel title={t('Received documents')}>
          <DocumentList documents={received} empty={t('No received documents yet.')} />
        </PortalPanel>
      )}
      {list.active && !shown.length && <EmptyText>{t('No archived records match your filters.')}</EmptyText>}
      <PortalPanel title={t('Archived messages')}>
        <Link to="/portal/messages?tab=archive" className="auth-link text-sm"><Archive size={16} aria-hidden="true" />{t('Open archived messages')}</Link>
      </PortalPanel>
    </div>
  );
}
