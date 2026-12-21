import SelectableList, { RowCheck } from '../components/ui/SelectableList';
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
import { FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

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
    <p className={`mt-0.5 flex items-center gap-1 text-xs ${message.status === 'Sent' ? 'text-[#766E84]' : 'text-[#A42843]'}`}>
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
        <dl className="grid gap-3 rounded-xl bg-[#FAF9FC] p-4 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs text-[#766E84]">{t("Contact")}</dt>
            <dd className="break-words font-semibold text-[#1E1926]">{reservation.fullName}</dd>
            <dd className="break-all text-[#5A5268]"><a className="hover:underline" href={`mailto:${reservation.email}`}>{reservation.email}</a></dd>
            <dd className="break-words text-[#5A5268]"><a className="hover:underline" href={`tel:${reservation.phoneNumber}`}>{reservation.phoneNumber}</a></dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-[#766E84]">{t("Requested service")}</dt>
            <dd className="break-words font-semibold text-[#1E1926]">{t(reservation.serviceInterest)}</dd>
            <dd className="break-words text-[#5A5268]">{t(reservation.profession)}</dd>
            <dd className="text-[#5A5268]">{formatDate(reservation.createdAt)}</dd>
          </div>
          {reservation.message && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#766E84]">{t("Client message")}</dt>
              <dd className="whitespace-pre-wrap break-words text-[#1E1926]">{reservation.message}</dd>
            </div>
          )}
        </dl>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {reservation.clientId && (
            <Link to={`/clients/${encodeURIComponent(reservation.clientId)}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#401457] hover:underline">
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
            <p className="text-sm text-[#5A5268]">{t("Saving as Converted activates the linked client record.")}</p>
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
    <div className="space-y-5">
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
      <section className="min-w-0 rounded-2xl border border-[#ECE9F1] bg-white p-4 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder={t("Search reservations")} className="sm:w-72" />
          <FilterSelect value={status} onChange={setStatus} options={filters} label="Reservation status" />
        </div>
        {error && (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-[#FCE9ED] px-4 py-3 text-sm text-[#A42843]" role="alert">
            {t(error.message)}
            <button type="button" className="font-semibold underline" onClick={reload}>{t("Retry")}</button>
          </div>
        )}
        {selectedId && !selected && !loading && !error && (
          <p className="mb-4 rounded-lg bg-[#FDF4E3] p-3 text-sm text-[#76480D]" role="status">{t("Consultation request not found.")}</p>
        )}
        <SelectableList rows={filtered} kind="reservations" reload={reload} describe={r => r.companyName + ' · ' + r.referenceId}>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left sm:min-w-[39rem]">
              <thead className="border-b border-[#F1EFF5] text-xs font-semibold text-[#766E84]">
                <tr>
                  <th scope="col" className="w-9" aria-label={t('Select')} />
                  <th scope="col" className="py-3 pr-4">{t("Request")}</th>
                  <th scope="col" className="hidden sm:table-cell px-3 py-3">{t("Service")}</th>
                  <th scope="col" className="hidden sm:table-cell px-3 py-3">{t("Appointment date")}</th>
                  <th scope="col" className="px-2 py-3 sm:px-3">{t("Status")}</th>
                  <th scope="col" className="py-3 pl-3"><span className="sr-only">{t("Actions")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9FC]">
                    <td className="w-9 pl-4"><RowCheck row={item} /></td>
                    <td className="py-3 pr-4">
                      <button type="button" className="break-words text-left text-sm font-semibold text-[#401457] hover:underline" onClick={() => setSelectedId(item.id)}>{item.companyName}</button>
                      <p className="text-xs text-[#766E84]">{item.fullName} · {item.referenceId}</p>
                      <p className="text-xs text-[#5A5268] sm:hidden">
                        {[t(item.serviceInterest), item.appointmentDate && formatDate(item.appointmentDate, true, dateLabel(item.appointmentDate))].filter(Boolean).join(' · ')}
                      </p>
                      {item.lastMessage && <LastUpdate message={item.lastMessage} />}
                    </td>
                    <td className="hidden sm:table-cell px-3 py-3 text-sm text-[#5A5268]">{t(item.serviceInterest)}</td>
                    <td className="hidden sm:table-cell whitespace-nowrap px-3 py-3 text-sm text-[#5A5268]">
                      {item.appointmentDate ? formatDate(item.appointmentDate, true, dateLabel(item.appointmentDate)) : '—'}
                    </td>
                    <td className="px-2 py-3 sm:px-3"><StatusBadge label={item.status || 'New'} variant={statusVariants[item.status || 'New']} /></td>
                    <td className="py-3 pl-3 text-right">
                      <button type="button" className="text-sm font-semibold text-[#401457] hover:underline" onClick={() => setSelectedId(item.id)}>{t("Review")}</button>
                    </td>
                  </tr>
                ))}
                {!filtered.length && !error && (
                  <tr>
                    <td className="py-8 text-center text-sm text-[#766E84]" colSpan={6} role={loading ? 'status' : undefined}>
                      {loading ? t("Loading reservations…") : t("No reservations match your filters.")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </SelectableList>
      </section>
      {selected && <ReservationForm key={selected.id} reservation={selected} onClose={close} onSaved={() => { close(); reload(); }} />}
    </div>
  );
}
