import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import TransferMenu from '../transfer/TransferMenu';
import { Modal } from './Primitives';
import { listActions } from './listActions';

const Selection = createContext(null);
const byId = (row) => row.id;
const checkbox = 'size-4 shrink-0 cursor-pointer align-middle accent-brand disabled:cursor-wait';
const button = 'rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink hover:bg-canvas cursor-pointer';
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

// The checkbox for a list's header (a table's first heading): selects every row of the result, on every page.
// A list with one shows no "Select all" line of its own.
export function SelectAllCheck() {
  const { t } = useLanguage();
  const selection = useContext(Selection);
  const claim = selection?.claim;
  useLayoutEffect(() => claim?.(), [claim]);
  if (!selection) return null;
  const { count, total, setAll, busy } = selection;
  return <input type="checkbox" className={checkbox} aria-label={t`Select all ${total} results`}
    checked={total > 0 && count === total} disabled={busy || !total}
    ref={(node) => { if (node) node.indeterminate = count > 0 && count < total; }}
    onChange={(event) => setAll(event.target.checked)} />;
}

// Pass the complete filtered result, even when only one page of rows is rendered.
// `tools(selected)` adds a list's own buttons to the bar shown while rows are selected.
// `off` keeps the markup but drops selection, for viewers who would have no bulk action.
export default function SelectableList({ off = false, ...props }) {
  return off ? <Selection.Provider value={null}>{props.children}</Selection.Provider> : <Selectable {...props} />;
}

function Selectable({ rows, kind, identify = byId, describe, reload, tools, children }) {
  const { activeRole, activeUser, refresh, notify } = useCrm();
  const { t } = useLanguage();
  const [checked, setChecked] = useState(() => new Set());
  const [pending, setPending] = useState(null);
  const [progress, setProgress] = useState(null);
  const [manual, setManual] = useState('');
  // Header checkboxes (SelectAllCheck) on screen; without one the list gets a "Select all" line.
  const [claims, setClaims] = useState(0);
  const claim = useCallback(() => {
    setClaims((value) => value + 1);
    return () => setClaims((value) => value - 1);
  }, []);
  const busy = progress !== null;
  const selected = rows.filter((row) => checked.has(identify(row)));
  const count = selected.length;
  // Discard hidden keys so widening a search cannot silently reselect old rows.
  if (count < checked.size) setChecked(new Set(selected.map(identify)));

  const setAll = (on) => setChecked(new Set(on ? rows.map(identify) : []));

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

  return <Selection.Provider value={{ checked, identify, describe, toggle, busy, claim, count, total: rows.length, setAll }}>
    {rows.length > 0 && claims === 0 && <div className="border-b border-line-soft px-5 py-2 text-xs font-medium text-muted">
      <label className="inline-flex cursor-pointer items-center gap-2 py-1">
        <input type="checkbox" className={checkbox} checked={count === rows.length} disabled={busy}
          ref={(node) => { if (node) node.indeterminate = count > 0 && count < rows.length; }}
          onChange={(event) => setAll(event.target.checked)} />
        {t`Select all ${rows.length} results`}
      </label>
    </div>}
    {/* What to do with the selection floats at the bottom of the screen while there is one, so choosing rows
        never pushes the list around. */}
    {count > 0 && <div role="region" aria-label={t('Selected records')}
      className="bulk-bar fixed inset-x-3 bottom-4 z-[60] mx-auto flex w-fit max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2 pl-4 text-sm shadow-xl lg:left-62">
      <span role="status" className="font-semibold text-ink tabular-nums">{t`${count} selected`}</span>
      <button type="button" className="mr-1 cursor-pointer px-1.5 py-2 text-muted underline-offset-4 hover:text-ink hover:underline" disabled={busy} onClick={() => setChecked(new Set())}>{t('Clear')}</button>
      <span className="hidden h-6 w-px bg-line sm:block" aria-hidden="true" />
      <button type="button" className={button} onClick={copy}>{t('Copy')}</button>
      {permissions.reportsExport && (transfers.includes(kind)
        ? <TransferMenu kind={kind} data={selected} note={t('Selected records only')} canExport />
        : <button type="button" className={button} onClick={exportSummary}>{t('Export summary (CSV)')}</button>)}
      {tools?.(selected)}
      {!!actions.length && <select className={`${button} max-w-full`} aria-label={t('Bulk actions')} value="" disabled={busy}
        onChange={(event) => setPending(actions[event.target.value])}>
        <option disabled value="">{t('Bulk actions')}</option>
        {actions.map((action, index) => <option key={action.title} value={index}>{action.title} ({action.targets.length})</option>)}
      </select>}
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
      {kind === 'drive' && pending.targets.some((row) => row.billing) && <p className="mt-2 text-sm">{t('Invoices and receipts leave Files with their signatures, and their share links stop working. They stay in Billing.')}</p>}
      <ul className="my-4 max-h-52 divide-y divide-line overflow-auto text-sm">
        {pending.targets.map((row) => <li key={identify(row)} className="break-words py-2">{describe(row)}</li>)}
      </ul>
      <div className="flex items-center justify-end gap-3 text-sm font-semibold">
        {busy ? <span role="status">{progress} / {pending.targets.length}</span> : <>
          <button type="button" className={button} onClick={() => setPending(null)}>{t('Cancel')}</button>
          <button type="button" className={`cursor-pointer rounded-lg px-4 py-2 text-white ${pending.danger ? 'bg-danger-solid' : 'bg-brand'}`} onClick={apply}>{pending.title}</button>
        </>}
      </div>
    </Modal>}
  </Selection.Provider>;
}
