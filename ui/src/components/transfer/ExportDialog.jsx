import { useId, useMemo, useState } from 'react';
import { CircleAlert, Download, FileSpreadsheet, FileText, FileType2, LoaderCircle } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { EXPORTS, MAX_PDF_ROWS, exportFile, exportSheets, pdfRequest } from '../../lib/dataTransfer';
import { dateLabel, todayKey } from '../../lib/dates';
import { requestFile } from '../../lib/workspaceApi';
import { signatureReady, signatureRequest } from '../../lib/signature';
import SignatureField from '../billing/SignatureField';
import { Modal, PrimaryButton, SecondaryButton, SearchInput } from '../ui/Primitives';

// Rows listed at once; a search finds the rest. Select all and Clear act on every match.
const SHOWN_ROWS = 300;
// A PDF reads best with this many columns or fewer.
const PDF_COLUMNS = 10;
// Below the server's 14 MB request limit.
const MAX_REQUEST_BYTES = 13 * 1024 * 1024;
const FORMATS = [
  { id: 'xlsx', icon: FileSpreadsheet, label: 'Excel', extension: '.xlsx', note: 'Opens in Excel, Google Sheets or Numbers.' },
  { id: 'csv', icon: FileText, label: 'CSV', extension: '.csv', note: 'Plain text any spreadsheet can open, one table per file.' },
  { id: 'pdf', icon: FileType2, label: 'PDF', extension: '.pdf', note: 'A table to print or share, in your language. Up to 1,000 rows.' },
];
const LINK = 'text-sm font-semibold text-brand-text hover:text-brand-text disabled:opacity-50 cursor-pointer';

const identify = (record, index) => String(record.id ?? index);

// "3 of 12 selected", with Select all and Clear when they would change something.
function Choices({ count, total, canAll, canClear, onAll, onClear, disabled, label }) {
  const { t } = useLanguage();
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs text-muted tabular-nums">{t`${count} of ${total} selected`}</span>
      <button type="button" className={LINK} disabled={disabled || !canAll} onClick={onAll} aria-label={label ? `${t('Select all')}: ${label}` : undefined}>{t('Select all')}</button>
      <button type="button" className={LINK} disabled={disabled || !canClear} onClick={onClear} aria-label={label ? `${t('Clear')}: ${label}` : undefined}>{t('Clear')}</button>
    </div>
  );
}

// The export window: the format, then which of the page's rows and which columns go in the file.
// It lists what the page showed when it opened (its search and filters applied), all ticked.
export default function ExportDialog({ kind, data, note, format: initialFormat = 'xlsx', sheet: initialSheet, onClose }) {
  const { t, language, formatDate } = useLanguage();
  const { notify, activeUser } = useCrm();
  const spec = EXPORTS[kind];
  const ids = useId();
  const [records] = useState(data);
  const [format, setFormat] = useState(initialFormat);
  const [sheet, setSheet] = useState(initialSheet || spec.sheets[0].name);
  const [chosen, setChosen] = useState(() => new Set(records.map(identify)));
  const [columns, setColumns] = useState(() => Object.fromEntries(spec.sheets.map((item) => [item.name, new Set(item.columns.map((column) => column.header))])));
  const [signature, setSignature] = useState(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  // Each row's name in the list, and the text a search looks through: every value it exports.
  const rows = useMemo(() => {
    const date = (value) => (value ? formatDate(value, true, dateLabel(value)) : '');
    return records.map((record, index) => {
      const { title, detail } = spec.describe(record, { t, date });
      const parts = detail.filter(Boolean);
      const values = spec.sheets[0].columns.map((column) => column.value(record)).filter((value) => value != null && value !== '');
      return {
        id: identify(record, index),
        record,
        title: title || '—',
        detail: parts.join(' · '),
        text: [title, ...parts, ...values].join(' ').toLowerCase(),
      };
    });
  }, [records, spec, t, formatDate]);

  const needle = query.trim().toLowerCase();
  const matching = needle ? rows.filter((row) => row.text.includes(needle)) : rows;
  const picked = rows.filter((row) => chosen.has(row.id)).map((row) => row.record);
  const shownSheets = format === 'csv' ? spec.sheets.filter((item) => item.name === sheet) : spec.sheets;
  const output = exportSheets(kind, picked, { columns, sheet: format === 'csv' ? sheet : undefined })
    .filter((item) => format !== 'pdf' || item.records.length);
  const total = output.reduce((sum, item) => sum + item.records.length, 0);
  const columnCount = output.reduce((sum, item) => sum + item.columns.length, 0);
  const widest = Math.max(0, ...output.map((item) => item.columns.length));
  const formatSpec = FORMATS.find((item) => item.id === format);

  let blocked = '';
  if (!picked.length) blocked = kind === 'billing' ? 'Choose at least one invoice.' : 'Choose at least one row.';
  else if (!shownSheets.some((item) => columns[item.name].size)) blocked = 'Choose at least one column.';
  else if (!total) blocked = 'There is nothing to export with these choices.';
  else if (format === 'pdf' && total > MAX_PDF_ROWS) blocked = 'A PDF can hold up to 1,000 rows. Choose fewer rows, or export to Excel.';
  else if (format === 'pdf' && !signatureReady(signature)) blocked = 'Sign in the box first.';

  const change = (update) => {
    setProblem('');
    update();
  };
  const toggle = (id) => change(() => setChosen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  }));
  const setRows = (on) => change(() => setChosen((current) => {
    const next = new Set(current);
    matching.forEach((row) => (on ? next.add(row.id) : next.delete(row.id)));
    return next;
  }));
  const toggleColumn = (name, header) => change(() => setColumns((current) => {
    const next = new Set(current[name]);
    if (next.has(header)) next.delete(header);
    else next.add(header);
    return { ...current, [name]: next };
  }));
  const setSheetColumns = (name, on) => change(() => setColumns((current) => ({
    ...current,
    [name]: new Set(on ? spec.sheets.find((item) => item.name === name).columns.map((column) => column.header) : []),
  })));

  async function download() {
    setBusy(true);
    setProblem('');
    try {
      const { downloadBlob } = await import('../../lib/spreadsheet');
      if (format === 'pdf') {
        const request = {
          ...pdfRequest(kind, picked, { columns }, { t, language, formatDate, author: activeUser?.name || '' }), ...signatureRequest(signature),
        };
        if (new Blob([JSON.stringify(request)]).size > MAX_REQUEST_BYTES) {
          throw Object.assign(new Error('This export is too large for a PDF. Choose fewer rows or columns, or export to Excel.'), { status: 413 });
        }
        const name = `helot-${spec.file}-${todayKey()}${signature ? '-signed' : ''}.pdf`;
        downloadBlob(await requestFile('/exports/pdf', request), name);
        notify(t`Exported ${total} rows to ${name}.`);
      } else {
        const file = await exportFile(kind, picked, format, { columns, sheet });
        downloadBlob(file.blob, file.name);
        notify(t`Exported ${file.rows} rows to ${file.name}.`);
      }
      onClose();
    } catch (error) {
      setProblem(error.status ? error.message : 'The file could not be created. Try again.');
      setBusy(false);
    }
  }

  const rowsLabel = total === 1 ? t('1 row') : t`${total} rows`;
  const columnsLabel = columnCount === 1 ? t('1 column') : t`${columnCount} columns`;
  const exportTitle = { clients: 'Export clients', contacts: 'Export contacts', engagements: 'Export services', tasks: 'Export tasks', reservations: 'Export consultations', billing: 'Export invoices and payments' }[kind];

  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} title={t(exportTitle)} maxWidth="max-w-3xl"
      subtitle={t('Choose the format, then the rows and columns to put in the file.')}>
      <div className="space-y-6">
        <fieldset disabled={busy}>
          <legend className="text-sm font-bold text-ink">{t('Format')}</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {FORMATS.map(({ id, icon: Icon, label, extension }) => (
              <label key={id} className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border px-2 py-2.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-border ${format === id ? 'border-brand-border bg-brand-soft text-brand-text' : 'border-line bg-surface text-body hover:bg-canvas'}`}>
                <input type="radio" name={`${ids}-format`} value={id} checked={format === id} className="sr-only"
                  onChange={() => change(() => setFormat(id))} />
                <Icon size={16} aria-hidden="true" className="shrink-0" />
                <span>{label} <span className="hidden font-normal text-muted sm:inline">{extension}</span></span>
              </label>
            ))}
          </div>
          {format === 'csv' && spec.sheets.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-2" role="radiogroup" aria-label={t('Table')}>
              <span className="text-xs font-semibold text-body">{t('Table')}</span>
              {spec.sheets.map((item) => (
                <label key={item.name} className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-border ${sheet === item.name ? 'bg-brand text-white' : 'border border-line bg-surface text-body hover:bg-canvas'}`}>
                  <input type="radio" name={`${ids}-sheet`} value={item.name} checked={sheet === item.name} className="sr-only"
                    onChange={() => change(() => setSheet(item.name))} />
                  {t(item.name)}
                </label>
              ))}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">{t(formatSpec.note)}</p>
        </fieldset>

        <section aria-labelledby={`${ids}-rows`} className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h3 id={`${ids}-rows`} className="text-sm font-semibold text-ink">{kind === 'billing' ? t('Invoices') : t('Rows')}</h3>
            <Choices count={chosen.size} total={rows.length} disabled={busy}
              canAll={matching.some((row) => !chosen.has(row.id))} canClear={matching.some((row) => chosen.has(row.id))}
              onAll={() => setRows(true)} onClear={() => setRows(false)} />
          </div>
          {(note || kind === 'billing') && (
            <p className="text-xs text-muted">
              {note}{note && kind === 'billing' ? ' ' : ''}{kind === 'billing' && t('Payments follow the invoices you choose.')}
            </p>
          )}
          <SearchInput value={query} onChange={setQuery} placeholder="Search rows…" />
          {needle && <p className="text-xs text-muted">{t('Select all and Clear change only the rows that match.')}</p>}
          <ul className="max-h-[30vh] divide-y divide-line-soft overflow-y-auto rounded-xl border border-line" aria-label={kind === 'billing' ? t('Invoices') : t('Rows')}>
            {matching.slice(0, SHOWN_ROWS).map((row) => (
              <li key={row.id}>
                <label className="flex cursor-pointer items-start gap-3 px-3.5 py-2.5 hover:bg-canvas">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand" checked={chosen.has(row.id)}
                    disabled={busy} onChange={() => toggle(row.id)} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">{row.title}</span>
                    {row.detail && <span className="block truncate text-xs text-muted">{row.detail}</span>}
                  </span>
                </label>
              </li>
            ))}
            {!matching.length && (
              <li className="px-3.5 py-6 text-center text-sm text-muted">{rows.length ? t('No rows match your search.') : t('There are no rows to export.')}</li>
            )}
          </ul>
          {matching.length > SHOWN_ROWS && (
            <p className="text-xs text-muted">{t`Showing the first ${SHOWN_ROWS} of ${matching.length}. Search to find the others.`}</p>
          )}
        </section>

        <section aria-labelledby={`${ids}-columns`} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h3 id={`${ids}-columns`} className="text-sm font-semibold text-ink">{t('Columns')}</h3>
            {shownSheets.length === 1 && (
              <Choices count={columns[shownSheets[0].name].size} total={shownSheets[0].columns.length} disabled={busy}
                canAll={columns[shownSheets[0].name].size < shownSheets[0].columns.length} canClear={columns[shownSheets[0].name].size > 0}
                onAll={() => setSheetColumns(shownSheets[0].name, true)} onClear={() => setSheetColumns(shownSheets[0].name, false)} />
            )}
          </div>
          {shownSheets.map((item) => {
            const several = shownSheets.length > 1;
            const kept = columns[item.name];
            return (
              <div key={item.name} role="group" aria-labelledby={several ? `${ids}-${item.name}` : `${ids}-columns`}
                className={several ? 'rounded-xl border border-line p-3.5' : ''}>
                {several && (
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <h4 id={`${ids}-${item.name}`} className="text-xs font-bold uppercase tracking-wider text-body">{t(item.name)}</h4>
                    <Choices count={kept.size} total={item.columns.length} disabled={busy} label={t(item.name)}
                      canAll={kept.size < item.columns.length} canClear={kept.size > 0}
                      onAll={() => setSheetColumns(item.name, true)} onClear={() => setSheetColumns(item.name, false)} />
                  </div>
                )}
                <div className="grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2 sm:grid-cols-3">
                  {item.columns.map((column) => (
                    <label key={column.header} className="flex min-w-0 cursor-pointer items-center gap-2 text-sm text-ink">
                      <input type="checkbox" className="h-4 w-4 shrink-0 accent-brand" checked={kept.has(column.header)}
                        disabled={busy} onChange={() => toggleColumn(item.name, column.header)} />
                      <span className="min-w-0 truncate" title={t(column.header)}>{t(column.header)}</span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
          {format === 'pdf' && widest > PDF_COLUMNS && (
            <p className="rounded-xl border border-warning-line bg-warning-soft px-3.5 py-2.5 text-xs text-warning">
              {t('A PDF is easiest to read with 10 columns or fewer. Wider tables print in smaller text.')}
            </p>
          )}
        </section>

        {format === 'pdf' && <SignatureField signature={signature} onChange={setSignature} disabled={busy} />}

        {problem && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
            <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t(problem)}
          </p>
        )}
        <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className={`text-xs ${blocked ? 'text-warning' : 'text-muted'}`} aria-live="polite">
            {blocked ? t(blocked) : `${rowsLabel} · ${columnsLabel}`}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <SecondaryButton disabled={busy} onClick={onClose}>{t('Cancel')}</SecondaryButton>
            <PrimaryButton disabled={busy || Boolean(blocked)} onClick={download}>
              {busy
                ? <><LoaderCircle size={16} className="animate-spin" aria-hidden="true" />{t('Preparing the file…')}</>
                : <><Download size={16} aria-hidden="true" />{t`Download ${formatSpec.label}`}</>}
            </PrimaryButton>
          </div>
        </div>
      </div>
    </Modal>
  );
}
