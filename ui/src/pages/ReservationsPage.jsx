import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, Mail, MessageSquarePlus, RotateCw, Send } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { noticeKind } from '../lib/consultationMessages';
import { dateKey, dateLabel, timestampKey } from '../lib/dates';
import { useConsultationUpdate } from '../lib/useConsultationUpdate';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { useLanguage } from '../locales/language';
import TransferMenu from '../components/transfer/TransferMenu';
import { ConsultationUpdate, SentUpdates } from '../components/consultations/ConsultationUpdate';
import { Card, FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge, Toolbar } from '../components/ui/Primitives';

const statuses = ['New', 'Contacted', 'Scheduled', 'Converted', 'Closed'];
const statusVariants = { New: 'Pending', Contacted: 'In Progress', Scheduled: 'Active', Converted: 'Completed', Closed: 'Inactive' };
const filters = [{ value: '', label: 'All statuses' }, ...statuses.map((status) => ({ value: status, label: status }))];
// The latest update sent to the person, under each request in the list.
const LAST_UPDATE = {
  Email: { Sent: 'Email sent', Failed: 'Email not sent', Unknown: 'Email not confirmed', Sending: 'Email not confirmed' },
  Telegram: { Sent: 'Telegram sent', Failed: 'Telegram not sent', Unknown: 'Telegram not confirmed', Sending: 'Telegram not confirmed' },
};
const SENT_TOASTS = {
  Email: ['Update sent by email.', 'Saved. Update sent by email.'],
  Telegram: ['Update sent on Telegram.', 'Saved. Update sent on Telegram.'],
};

function LastUpdate({ message }) {
  const { t, formatDate } = useLanguage();
  const Icon = message.channel === 'Email' ? Mail : Send;
  const day = timestampKey(message.createdAt);
  return (
    <p className={`mt-0.5 flex items-center gap-1 text-xs ${message.status === 'Sent' ? 'text-muted' : 'text-danger'}`}>
      <Icon size={12} className="shrink-0" aria-hidden="true" />
      {t(LAST_UPDATE[message.channel][message.status])}{day && ` · ${formatDate(day, false, dateLabel(day, false))}`}
    </p>
  );
}

function ReservationForm({ reservation, onClose, onSaved }) {
  const { t, formatDate } = useLanguage();
  const { saving, updateReservation, refresh, notify } = useCrm();
  const [status, setStatus] = useState(reservation.status || 'New');
  const [appointmentDate, setAppointmentDate] = useState(dateKey(reservation.appointmentDate));
  const [notes, setNotes] = useState(reservation.notes ?? '');
  const [writing, setWriting] = useState(false);
  const [saved, setSaved] = useState(false);
  const changes = {};
  if (status !== (reservation.status || 'New')) changes.status = status;
  if (appointmentDate !== dateKey(reservation.appointmentDate)) changes.appointmentDate = appointmentDate;
  if (notes !== (reservation.notes ?? '')) changes.notes = notes;
  // A new status or date suggests a ready-made update; "Message client" writes one from scratch.
  const kind = noticeKind(reservation, changes) ?? (writing ? 'Message' : null);
  const update = useConsultationUpdate(reservation, kind, appointmentDate);
  const unsaved = Object.keys(changes).length > 0 && !saved;
  const touched = saved || Boolean(update.delivery);
  const busy = saving || update.sending;
  const frozen = busy || saved || update.locked;
  const label = update.willSend ? (unsaved ? 'Save and send' : 'Send update') : unsaved || !touched ? 'Save changes' : 'Done';
  const disabled = busy || (update.willSend ? !update.textOk : !unsaved && !touched) || Boolean(kind && update.options.loading && !update.channels);

  function close() {
    // Not while saving or sending: a closed window would hide the result of a send it started.
    if (busy) return;
    if (!touched) {
      onClose();
      return;
    }
    onSaved();
    if (saved) refresh();
  }

  function sent(result, withSave) {
    notify(SENT_TOASTS[result.channel][withSave ? 1 : 0]);
    onSaved();
    if (saved || withSave) refresh();
  }

  async function submit(event) {
    event.preventDefault();
    if (disabled) return;
    if (!unsaved && !update.willSend) {
      close();
      return;
    }
    const sendNow = update.willSend;
    if (unsaved) {
      if (!await updateReservation(reservation.id, changes, sendNow ? null : 'Consultation saved.')) return;
      setSaved(true);
      if (!sendNow) {
        onSaved();
        refresh();
        return;
      }
    }
    const result = await update.send();
    if (result?.status === 'Sent') sent(result, unsaved);
    // Saved, but the update did not go: the window stays open with the reason.
    else if (unsaved) notify('Consultation saved.');
  }

  return (
    <Modal open onClose={close} title={reservation.companyName} subtitle={reservation.referenceId} maxWidth="max-w-2xl">
      <div className="space-y-5">
        <dl className="grid gap-3 rounded-xl bg-inset p-4 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs text-muted">{t("Contact")}</dt>
            <dd className="break-words font-semibold text-ink">{reservation.fullName}</dd>
            <dd className="break-all text-body"><a className="hover:underline" href={`mailto:${reservation.email}`}>{reservation.email}</a></dd>
            <dd className="break-words text-body"><a className="hover:underline" href={`tel:${reservation.phoneNumber}`}>{reservation.phoneNumber}</a></dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted">{t("Requested service")}</dt>
            <dd className="break-words font-semibold text-ink">{t(reservation.serviceInterest)}</dd>
            <dd className="break-words text-body">{t(reservation.profession)}</dd>
            <dd className="text-body">{formatDate(reservation.createdAt)}</dd>
          </div>
          {reservation.message && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-muted">{t("Client message")}</dt>
              <dd className="whitespace-pre-wrap break-words text-ink">{reservation.message}</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {reservation.clientId && (
            <Link to={`/clients/${encodeURIComponent(reservation.clientId)}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-text hover:underline">
              {t("Open client profile")} <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
          {!kind && !touched && (
            <SecondaryButton onClick={() => setWriting(true)}><MessageSquarePlus size={15} aria-hidden="true" />{t("Message client")}</SecondaryButton>
          )}
        </div>
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="auth-field">
              {t("Status")}
              <select value={status} onChange={(event) => setStatus(event.target.value)} disabled={frozen || reservation.status === 'Converted'}>
                {statuses.map((option) => <option key={option} value={option}>{t(option)}</option>)}
              </select>
            </label>
            <label className="auth-field">
              {t("Appointment date")}
              <input type="date" value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} required={status === 'Scheduled'} disabled={frozen} />
            </label>
          </div>
          {changes.status === 'Converted' && (
            <p className="text-sm text-body">{t("Saving as Converted activates the linked client record.")}</p>
          )}
          <label className="auth-field">
            {t("Internal notes")}
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={4000} rows={3} disabled={frozen} />
          </label>
          {kind && <ConsultationUpdate update={update} reservation={reservation} kind={kind} onSent={(result) => sent(result, false)} />}
          <div className="flex flex-wrap justify-end gap-2">
            <SecondaryButton disabled={busy} onClick={close}>{t(touched ? "Close" : "Cancel")}</SecondaryButton>
            <PrimaryButton type="submit" disabled={disabled}>
              {update.willSend && <Send size={15} aria-hidden="true" />}{t(update.sending ? "Sending…" : label)}
            </PrimaryButton>
          </div>
        </form>
        <SentUpdates messages={update.options.data?.options?.messages} />
      </div>
    </Modal>
  );
}

export default function ReservationsPage() {
  const { t, formatDate } = useLanguage();
  const [params, setParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(params.get('record'));
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const { data, error, loading, reload } = useWorkspaceData('/reservations');
  const { activeRole } = useCrm();
  const reservations = data?.reservations ?? [];
  const query = search.trim().toLowerCase();
  const filtered = reservations.filter((item) => {
    if (status && (item.status || 'New') !== status) return false;
    return [
      item.referenceId, item.companyName, item.fullName, item.email, item.phoneNumber,
      item.serviceInterest, t(item.serviceInterest),
    ].some((field) => field?.toLowerCase().includes(query));
  });
  const selected = reservations.find((item) => item.id === selectedId);

  function close() {
    setSelectedId(null);
    if (params.has('record')) {
      const next = new URLSearchParams(params);
      next.delete('record');
      setParams(next, { replace: true });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Consultations")}
        subtitle={t("Requests from the booking form. Schedule a meeting or turn a request into a client.")}
        actions={(
          <>
            <TransferMenu kind="reservations" data={filtered} note={t('Exports the rows that match the current search and filters.')}
              canExport={Boolean(activeRole.permissions.reportsExport)} />
            <SecondaryButton onClick={reload}><RotateCw size={15} aria-hidden="true" />{t("Refresh")}</SecondaryButton>
          </>
        )}
      />
      <Card className="overflow-hidden">
        <Toolbar summary={data ? t`${filtered.length} requests` : null}>
          <SearchInput value={search} onChange={setSearch} placeholder={t("Search consultations")} className="sm:w-72" />
          <FilterSelect value={status} onChange={setStatus} options={filters} label="Consultation status" className="sm:w-40" />
        </Toolbar>
        {error && (
          <div className="mx-5 mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            {t(error.message)}
            <button type="button" className="font-semibold underline" onClick={reload}>{t("Retry")}</button>
          </div>
        )}
        {selectedId && !selected && !loading && !error && (
          <p className="mx-5 mt-4 rounded-lg bg-warning-soft p-3 text-sm text-warning-strong" role="status">{t("Consultation request not found.")}</p>
        )}
        <SelectableList rows={filtered} kind="reservations" reload={reload} describe={r => r.companyName + ' · ' + r.referenceId}>
          <div className="overflow-x-auto">
            <table className="data-table sm:min-w-[39rem]">
              <thead>
                <tr>
                  <th scope="col" className="cell-check"><SelectAllCheck /></th>
                  <th scope="col">{t("Request")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Service")}</th>
                  <th scope="col" className="hidden sm:table-cell">{t("Appointment date")}</th>
                  <th scope="col">{t("Status")}</th>
                  <th scope="col" className="cell-actions"><span className="sr-only">{t("Actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td className="cell-check"><RowCheck row={item} /></td>
                    <td>
                      <button type="button" className="break-words text-left font-semibold text-ink hover:text-brand-text hover:underline cursor-pointer" onClick={() => setSelectedId(item.id)}>{item.companyName}</button>
                      <p className="text-xs text-muted">{item.fullName} · {item.referenceId}</p>
                      <p className="text-xs text-body sm:hidden">
                        {[t(item.serviceInterest), item.appointmentDate && formatDate(item.appointmentDate, true, dateLabel(item.appointmentDate))].filter(Boolean).join(' · ')}
                      </p>
                      {item.lastMessage && <LastUpdate message={item.lastMessage} />}
                    </td>
                    <td className="hidden sm:table-cell">{t(item.serviceInterest)}</td>
                    <td className="hidden sm:table-cell whitespace-nowrap tabular-nums">
                      {item.appointmentDate ? formatDate(item.appointmentDate, true, dateLabel(item.appointmentDate)) : '—'}
                    </td>
                    <td><StatusBadge label={item.status || 'New'} variant={statusVariants[item.status || 'New']} /></td>
                    <td className="cell-actions">
                      <button type="button" className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer" onClick={() => setSelectedId(item.id)}>{t("Review")}</button>
                    </td>
                  </tr>
                ))}
                {!filtered.length && !error && (
                  <tr>
                    <td className="py-12 text-center text-sm text-muted" colSpan={6} role={loading ? 'status' : undefined}>
                      {loading ? t("Loading consultations…") : t("No consultations match your filters.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </SelectableList>
      </Card>
      {selected && <ReservationForm key={selected.id} reservation={selected} onClose={close} onSaved={() => { close(); reload(); }} />}
    </div>
  );
}
