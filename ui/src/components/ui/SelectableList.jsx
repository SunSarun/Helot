import { createContext, useContext, useState } from 'react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import TransferMenu from '../transfer/TransferMenu';
import { Modal } from './Primitives';
import { listActions } from './listActions';

const Selection = createContext(null);
const byId = (row) => row.id;
const checkbox = 'size-4 shrink-0 cursor-pointer accent-[#541D76] disabled:cursor-wait';
const button = 'rounded-lg border border-[#E5E1ED] bg-white px-3 py-2 hover:bg-[#F8F7FA] cursor-pointer';
const stop = (event) => event.stopPropagation();
const transfers = ['clients', 'engagements', 'tasks', 'contacts', 'reservations', 'billing'];

// Draws nothing inside a list whose selection is off.
export function RowCheck({ row }) {
  const { t } = useLanguage();
  const selection = useContext(Selection);
  if (!selection) return null;
  const { checked, identify, describe, toggle, busy } = selection;
  const id = identify(row);
  return <input type="checkbox" className={`record-check ${checkbox}`} aria-label={t`Select ${describe(row)}`}
    checked={checked.has(id)} disabled={busy} onChange={() => toggle(id)}
    onClick={stop} onPointerDown={stop} onKeyDown={stop} />;
}

// Pass the complete filtered result, even when only one page of rows is rendered.
// `off` keeps the markup but drops selection, for viewers who would have no bulk action.
export default function SelectableList({ off = false, ...props }) {
  return off ? <Selection.Provider value={null}>{props.children}</Selection.Provider> : <Selectable {...props} />;
}

function Selectable({ rows, kind, identify = byId, describe, reload, children }) {
  const { activeRole, activeUser, refresh, notify } = useCrm();
  const { t } = useLanguage();
  const [checked, setChecked] = useState(() => new Set());
  const [pending, setPending] = useState(null);
  const [progress, setProgress] = useState(null);
  const [manual, setManual] = useState('');
  const busy = progress !== null;
  const selected = rows.filter((row) => checked.has(identify(row)));
  const count = selected.length;
  // Discard hidden keys so widening a search cannot silently reselect old rows.
  if (count < checked.size) setChecked(new Set(selected.map(identify)));

  function toggle(id) {
    const next = new Set(checked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChecked(next);
  }

  const permissions = activeRole.permissions;
  const actions = count && !busy ? listActions(kind, permissions, activeUser).map((action) => ({
    ...action,
    title: action.type ? t(action.type) + ' · ' + t(action.status) : action.status ? t`Set status to ${t(action.status)}` : t(action.label),
    targets: selected.filter(action.eligible),
  })).filter((action) => action.targets.length) : [];

  // A background reload can remove a record or change its eligibility during review.
  if (pending && !busy && !actions.some((action) => action.title === pending.title &&
    action.targets.length === pending.targets.length &&
    action.targets.every((row, i) => identify(row) === identify(pending.targets[i])))) {
    setPending(null);
  }

  async function apply() {
    const { targets, run } = pending;
    const failed = new Set();
    let message;
    setProgress(0);
    // Keep writes ordered and refresh once, including after a partial failure.
    for (const [index, row] of targets.entries()) {
      try {
        await run(row);
      } catch (error) {
        failed.add(identify(row));
        message ??= error.message;
        if (!error.status || error.status === 401 || error.status >= 500) {
          targets.slice(index + 1).forEach((item) => failed.add(identify(item)));
          break;
        }
      }
      // Avoid re-rendering a large table for every individual response.
      if ((index + 1) % Math.ceil(targets.length / 100) === 0 || index === targets.length - 1) {
        setProgress(index + 1);
      }
    }
    reload?.();
    await refresh();
    setChecked(failed);
    setProgress(null);
    setPending(null);
    if (failed.size) notify(t`${failed.size} not updated` + ' · ' + t(message), 'error');
    else notify(t`${targets.length} updated`);
  }

  async function copy() {
    const text = selected.map(describe).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      notify(t('Copied'));
    } catch {
      setManual(text);
    }
  }

  async function exportSummary() {
    const { csvBlob, downloadBlob } = await import('../../lib/spreadsheet');
    const fields = [['Summary', describe]];
    if (selected.some((row) => row.status)) fields.push(['Status', (row) => t(row.status)]);
    const columns = fields.map(([name]) => ({ header: t(name), type: 'text' }));
    const rows = selected.map((row) => fields.map(([, read]) => read(row)));
    downloadBlob(csvBlob({ columns, rows }), 'helot-selection.csv');
  }

  return <Selection.Provider value={{ checked, identify, describe, toggle, busy }}>
    {rows.length > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-[#ECE9F1] px-4 py-2 text-xs font-semibold text-[#4E465C]">
      <label className="flex cursor-pointer items-center gap-2 py-2">
        <input type="checkbox" className={checkbox} checked={count === rows.length} disabled={busy}
          ref={(node) => { if (node) node.indeterminate = count > 0 && count < rows.length; }}
          onChange={(event) => setChecked(new Set(event.target.checked ? rows.map(identify) : []))} />
        {t`Select all ${rows.length} results`}
      </label>
      {count > 0 && <>
        <span role="status" className="rounded-lg bg-[#F3ECF8] px-2 py-1.5 text-[#401457]">{t`${count} selected`}</span>
        <button type="button" className="mr-auto cursor-pointer p-2 underline" disabled={busy} onClick={() => setChecked(new Set())}>{t('Clear')}</button>
        <button type="button" className={button} onClick={copy}>{t('Copy')}</button>
        {permissions.reportsExport && (transfers.includes(kind)
          ? <TransferMenu kind={kind} data={selected} note={t('Selected records only')} canExport />
          : <button type="button" className={button} onClick={exportSummary}>{t('Export summary (CSV)')}</button>)}
        {!!actions.length && <select className={`${button} max-w-full`} aria-label={t('Bulk actions')} value="" disabled={busy}
          onChange={(event) => setPending(actions[event.target.value])}>
          <option disabled value="">{t('Bulk actions')}</option>
          {actions.map((action, index) => <option key={action.title} value={index}>{action.title} ({action.targets.length})</option>)}
        </select>}
      </>}
    </div>}
    {children}
    {manual && <Modal open title={t('Copy')} onClose={() => setManual('')}>
      <textarea readOnly autoFocus onFocus={(event) => event.target.select()} className="h-48 w-full" value={manual} />
    </Modal>}
    {pending && <Modal open title={pending.title} onClose={() => { if (!busy) setPending(null); }}>
      <p className="text-sm font-semibold">{t`This changes ${pending.targets.length} of ${count} selected records.`}</p>
      {pending.label === 'Delete' && kind !== 'drive' && <p className="mt-2 text-sm">{t(kind === 'requests'
        ? 'Pending requests will also be cancelled.'
        : 'Deleted records disappear from the workspace. The data stays in the database.')}</p>}
      {kind === 'drive' && pending.targets.some((row) => row.kind === 'folder') && <p className="mt-2 text-sm">{t('The folder and everything in it disappear for everyone it is shared with. The data stays in our records.')}</p>}
      <ul className="my-4 max-h-52 divide-y divide-[#ECE9F1] overflow-auto text-sm">
        {pending.targets.map((row) => <li key={identify(row)} className="break-words py-2">{describe(row)}</li>)}
      </ul>
      <div className="flex items-center justify-end gap-3 text-sm font-semibold">
        {busy ? <span role="status">{progress} / {pending.targets.length}</span> : <>
          <button type="button" className={button} onClick={() => setPending(null)}>{t('Cancel')}</button>
          <button type="button" className={`cursor-pointer rounded-lg px-4 py-2 text-white ${pending.danger ? 'bg-[#A42843]' : 'bg-[#401457]'}`} onClick={apply}>{pending.title}</button>
        </>}
      </div>
    </Modal>}
  </Selection.Provider>;
}
