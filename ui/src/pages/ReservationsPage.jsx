import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, RotateCw } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { dateKey, dateLabel } from '../lib/dates';
import { useWorkspaceData } from '../lib/useWorkspaceData';
import { useLanguage } from '../locales/language';
import { FilterSelect, Modal, PageHeader, PrimaryButton, SearchInput, SecondaryButton, StatusBadge } from '../components/ui/Primitives';

const statuses = ['New', 'Contacted', 'Scheduled', 'Converted', 'Closed'];
const statusVariants = { New: 'Pending', Contacted: 'In Progress', Scheduled: 'Active', Converted: 'Completed', Closed: 'Inactive' };
const filters = [{ value: '', label: 'All statuses' }, ...statuses.map((status) => ({ value: status, label: status }))];

function ReservationForm({ reservation, onClose, onSaved }) {
  const { t, formatDate } = useLanguage();
  const { saving, updateReservation, refresh } = useCrm();
  const [status, setStatus] = useState(reservation.status || 'New');
  const [appointmentDate, setAppointmentDate] = useState(dateKey(reservation.appointmentDate));
  const [notes, setNotes] = useState(reservation.notes ?? '');
  const changes = {};
  if (status !== (reservation.status || 'New')) changes.status = status;
  if (appointmentDate !== dateKey(reservation.appointmentDate)) changes.appointmentDate = appointmentDate;
  if (notes !== (reservation.notes ?? '')) changes.notes = notes;

  async function submit(event) {
    event.preventDefault();
    if (saving || !Object.keys(changes).length) return;
    if (await updateReservation(reservation.id, changes)) {
      onSaved();
      await refresh();
    }
  }

  return (
    <Modal open onClose={onClose} title={reservation.companyName} subtitle={reservation.referenceId}>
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
            <dd className="break-words text-[#5A5268]">{reservation.profession}</dd>
            <dd className="text-[#5A5268]">{formatDate(reservation.createdAt)}</dd>
          </div>
          {reservation.message && (
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#766E84]">{t("Client message")}</dt>
              <dd className="whitespace-pre-wrap break-words text-[#1E1926]">{reservation.message}</dd>
            </div>
          )}
        </dl>
        {reservation.clientId && (
          <Link to={`/clients/${encodeURIComponent(reservation.clientId)}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#401457] hover:underline">
            {t("Open client profile")} <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="auth-field">
              {t("Status")}
              <select value={status} onChange={(event) => setStatus(event.target.value)} disabled={saving || reservation.status === 'Converted'}>
                {statuses.map((option) => <option key={option} value={option}>{t(option)}</option>)}
              </select>
            </label>
            <label className="auth-field">
              {t("Appointment date")}
              <input type="date" value={appointmentDate} onChange={(event) => setAppointmentDate(event.target.value)} required={status === 'Scheduled'} disabled={saving} />
            </label>
          </div>
          {changes.status === 'Converted' && (
            <p className="text-sm text-[#5A5268]">{t("Saving as Converted activates the linked client record.")}</p>
          )}
          <label className="auth-field">
            {t("Internal notes")}
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={4000} rows={3} disabled={saving} />
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <SecondaryButton onClick={onClose}>{t("Cancel")}</SecondaryButton>
            <PrimaryButton type="submit" disabled={saving || !Object.keys(changes).length}>{t("Save changes")}</PrimaryButton>
          </div>
        </form>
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
        title={t("Reservations")}
        subtitle={t("Review consultation requests, schedule appointments, and activate client records.")}
        actions={<SecondaryButton onClick={reload}><RotateCw size={15} aria-hidden="true" />{t("Refresh")}</SecondaryButton>}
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
          <p className="mb-4 rounded-lg bg-[#FDF4E3] p-3 text-sm text-[#76480D]" role="status">{t("Reservation record not found.")}</p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[39rem] border-collapse text-left">
            <thead className="border-b border-[#F1EFF5] text-xs font-semibold text-[#766E84]">
              <tr>
                <th scope="col" className="py-3 pr-4">{t("Reservation")}</th>
                <th scope="col" className="px-3 py-3">{t("Service")}</th>
                <th scope="col" className="px-3 py-3">{t("Appointment date")}</th>
                <th scope="col" className="px-3 py-3">{t("Status")}</th>
                <th scope="col" className="py-3 pl-3"><span className="sr-only">{t("Actions")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFF5]">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-[#FAF9FC]">
                  <td className="py-3 pr-4">
                    <button type="button" className="break-words text-left text-sm font-semibold text-[#401457] hover:underline" onClick={() => setSelectedId(item.id)}>{item.companyName}</button>
                    <p className="text-xs text-[#766E84]">{item.fullName} · {item.referenceId}</p>
                  </td>
                  <td className="px-3 py-3 text-sm text-[#5A5268]">{t(item.serviceInterest)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-sm text-[#5A5268]">
                    {item.appointmentDate ? formatDate(item.appointmentDate, true, dateLabel(item.appointmentDate)) : '—'}
                  </td>
                  <td className="px-3 py-3"><StatusBadge label={item.status || 'New'} variant={statusVariants[item.status || 'New']} /></td>
                  <td className="py-3 pl-3 text-right">
                    <button type="button" className="text-sm font-semibold text-[#401457] hover:underline" onClick={() => setSelectedId(item.id)}>{t("Review")}</button>
                  </td>
                </tr>
              ))}
              {!filtered.length && !error && (
                <tr>
                  <td className="py-8 text-center text-sm text-[#766E84]" colSpan={5} role={loading ? 'status' : undefined}>
                    {loading ? t("Loading reservations…") : t("No reservations match your filters.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {selected && <ReservationForm key={selected.id} reservation={selected} onClose={close} onSaved={() => { close(); reload(); }} />}
    </div>
  );
}
