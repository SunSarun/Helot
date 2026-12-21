import { useRef, useState } from 'react';
import { CircleAlert, FileSpreadsheet, FileText, LoaderCircle, Upload } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { useLanguage } from '../../locales/language';
import { IMPORTS, MAX_IMPORT_ROWS, importMessage, listText, mapColumns, templateFile } from '../../lib/dataTransfer';
import { SpreadsheetError, downloadBlob, readSpreadsheet } from '../../lib/spreadsheet';
import { requestWorkspace } from '../../lib/workspaceApi';
import { Modal, PrimaryButton, SecondaryButton, StatusBadge } from '../ui/Primitives';

const SHOWN_ROWS = 300;
const RESULT = {
  error: { label: 'Needs fixing', variant: 'Missing' },
  duplicate: { label: 'Already in the CRM', variant: 'Skipped' },
  ready: { label: 'Ready', variant: 'Completed' },
};

// Below the server's 14 MB request limit.
const MAX_REQUEST_BYTES = 13 * 1024 * 1024;

// Import from an Excel or CSV file: the file is read here, the server checks every row,
// and only the ready rows are added. Rows matching existing records are skipped.
export default function ImportDialog({ kind, onClose, onImported }) {
  const { t, language, formatDate } = useLanguage();
  const { notify, refresh } = useCrm();
  const spec = IMPORTS[kind];
  const picker = useRef(null);
  const [stage, setStage] = useState('pick');
  const [problem, setProblem] = useState('');
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [filter, setFilter] = useState('all');
  const [options, setOptions] = useState(() => Object.fromEntries((spec.options || []).map((item) => [item.key, item.initial])));
  const fields = spec.fields.filter((field) => !field.hidden);

  const failed = (error) => {
    if (error?.status === 401) refresh();
    if (error instanceof SpreadsheetError || error?.status) return error.message;
    return error instanceof TypeError ? 'The workspace is unavailable. Try again shortly.' : 'This file could not be read. Save it again as an Excel workbook (.xlsx) or CSV, then import it.';
  };

  async function check(chosen) {
    if (!chosen) return;
    setProblem('');
    setStage('checking');
    try {
      const sheet = await readSpreadsheet(chosen);
      const { columns, ignored, missing } = mapColumns(sheet.headers, spec.fields, t);
      if (missing.length) {
        throw new SpreadsheetError(t`Add these columns to the first row: ${listText(missing.map((field) => field.header), language)}.`);
      }
      if (!sheet.rows.length) throw new SpreadsheetError(t('This file has column names but no rows under them.'));
      if (sheet.rows.length > MAX_IMPORT_ROWS) {
        throw new SpreadsheetError(t`This file has ${sheet.rows.length} rows. Import up to 2,000 rows at a time.`);
      }
      const rows = sheet.rows.map(({ line, cells }) => ({
        row: line,
        values: Object.fromEntries(columns.map(({ index, key }) => [key, cells[index] ?? ''])),
      }));
      // Very long notes in 2,000 rows can pass the server's request limit.
      if (new TextEncoder().encode(JSON.stringify({ rows })).length > MAX_REQUEST_BYTES) {
        throw new SpreadsheetError(t('This file is too large to import. Split it into smaller files.'));
      }
      const checked = await requestWorkspace(spec.path, 'POST', { rows, commit: false });
      setFile({ name: chosen.name, rows, ignored });
      setResult(checked);
      setFilter(checked.counts.error ? 'error' : checked.counts.duplicate ? 'duplicate' : 'all');
      setStage('review');
    } catch (error) {
      setProblem(failed(error));
      setStage('pick');
    } finally {
      if (picker.current) picker.current.value = '';
    }
  }

  async function save() {
    setStage('importing');
    try {
      const done = await requestWorkspace(spec.path, 'POST', { rows: file.rows, options, commit: true });
      const skipped = done.rows.length - done.imported;
      notify(`${t(spec.done).replace('{0}', done.imported)}${skipped ? ` ${t`${skipped} rows were not imported.`}` : ''}`);
      await onImported?.();
      refresh();
      onClose();
    } catch (error) {
      setProblem(failed(error));
      setStage('review');
    }
  }

  async function template(format) {
    try {
      const made = await templateFile(kind, format);
      downloadBlob(made.blob, made.name);
    } catch {
      notify(t('The file could not be created. Try again.'), 'error');
    }
  }

  const busy = stage === 'checking' || stage === 'importing';
  const shown = result ? result.rows.filter((item) => filter === 'all' || item.status === filter) : [];
  const filters = result ? [
    ['error', t`Needs fixing (${result.counts.error})`],
    ['duplicate', t`Already in the CRM (${result.counts.duplicate})`],
    ['ready', t`Ready (${result.counts.ready})`],
    ['all', t`All rows (${result.rows.length})`],
  ].filter(([id]) => id === 'all' || result.counts[id]) : [];

  return (
    <>
    {/* Outside the dialog, so opening it does not move focus to this hidden field. */}
    <input ref={picker} type="file" className="sr-only" tabIndex={-1} aria-hidden="true"
      accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      onChange={(event) => check(event.target.files?.[0])} />
    <Modal open onClose={() => { if (!busy) onClose(); }} title={t(spec.title)} maxWidth="max-w-3xl"
      subtitle={t('Add records from an Excel workbook (.xlsx) or a CSV file. Rows that are already in the CRM are skipped.')}>
      {stage !== 'review' && stage !== 'importing' ? (
        <div className="space-y-5">
          <div
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); if (!busy) check(event.dataTransfer.files?.[0]); }}
            className={`rounded-2xl border-2 border-dashed px-5 py-7 text-center transition-colors ${dragging ? 'border-[#401457] bg-[#F3ECF8]' : 'border-[#E4E0EC] bg-[#FAF9FC]'}`}
          >
            {stage === 'checking' ? (
              <p className="flex items-center justify-center gap-2 text-sm font-semibold text-[#4F2170]" role="status">
                <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />{t('Checking the file…')}
              </p>
            ) : (
              <>
                <Upload size={22} className="mx-auto text-[#5B2B79]" aria-hidden="true" />
                <p className="mt-2 text-sm font-semibold text-[#1E1926]">{t('Drop an Excel or CSV file here')}</p>
                <p className="mt-0.5 text-xs text-[#766E84]">{t('Up to 2,000 rows and 10 MB. The first sheet is read.')}</p>
                <PrimaryButton className="mt-4" onClick={() => picker.current?.click()}>{t('Choose file')}</PrimaryButton>
              </>
            )}
          </div>
          {problem && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#F4C4CF] bg-[#FCE9ED] px-3.5 py-2.5 text-sm text-[#A42843]">
              <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t(problem)}
            </p>
          )}
          <section aria-labelledby="import-columns">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 id="import-columns" className="text-sm font-bold text-[#1E1926]">{t('Columns')}</h3>
                <p className="text-xs text-[#766E84]">{t('Put the column names in the first row, in any order. Other columns are ignored.')}</p>
              </div>
              <div className="flex gap-2">
                <SecondaryButton className="!px-3 !py-1.5 text-xs" onClick={() => template('xlsx')}><FileSpreadsheet size={14} aria-hidden="true" />{t('Excel template')}</SecondaryButton>
                <SecondaryButton className="!px-3 !py-1.5 text-xs" onClick={() => template('csv')}><FileText size={14} aria-hidden="true" />{t('CSV template')}</SecondaryButton>
              </div>
            </div>
            <dl className="mt-3 divide-y divide-[#F1EFF5] rounded-xl border border-[#ECE9F1]">
              {fields.map((field) => (
                <div key={field.key} className="grid gap-1 px-3.5 py-2 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-3">
                  <dt className="text-sm font-semibold text-[#1E1926]">
                    {field.header}
                    {field.required && <span className="ml-1.5 rounded bg-[#F3ECF8] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#5B2B79]">{t('Required')}</span>}
                  </dt>
                  <dd className="text-xs leading-5 text-[#766E84]">
                    {[t(field.header) !== field.header && t(field.header), field.hint && t(field.hint)].filter(Boolean).join(' · ')}
                  </dd>
                </div>
              ))}
            </dl>
            {spec.note && <p className="mt-2 text-xs text-[#766E84]">{t(spec.note)}</p>}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-semibold text-[#1E1926]" title={file.name}>{file.name}</p>
            <button type="button" disabled={busy} onClick={() => { setResult(null); setFile(null); setStage('pick'); }}
              className="text-sm font-semibold text-[#5B2B79] hover:text-[#401457] disabled:opacity-50 cursor-pointer">{t('Choose another file')}</button>
          </div>
          <ul className="grid grid-cols-3 gap-2" aria-label={t('Check results')}>
            {[['ready', 'Ready to import', 'text-[#1E6F43]'], ['duplicate', 'Already in the CRM', 'text-[#4E465C]'], ['error', 'Need fixing', 'text-[#A42843]']].map(([id, label, tone]) => (
              <li key={id} className="rounded-xl border border-[#ECE9F1] bg-[#FAF9FC] px-3 py-2.5">
                <p className={`text-xl font-bold tabular-nums ${tone}`}>{result.counts[id]}</p>
                <p className="text-xs text-[#766E84]">{t(label)}</p>
              </li>
            ))}
          </ul>
          {file.ignored.length > 0 && (
            <p className="text-xs text-[#766E84]">{t`Not imported, because the CRM does not use them: ${listText(file.ignored, language)}.`}</p>
          )}
          {filters.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Show rows')}>
              {filters.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${filter === id ? 'bg-[#401457] text-white' : 'border border-[#E4E0EC] bg-white text-[#4E465C] hover:bg-[#F8F7FA]'}`}>
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="max-h-[38vh] overflow-auto rounded-xl border border-[#ECE9F1]">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-[#ECE9F1] text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">
                  <th scope="col" className="px-3 py-2">{t('Row')}</th>
                  <th scope="col" className="px-3 py-2">{t('Record')}</th>
                  <th scope="col" className="px-3 py-2">{t('Result')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {shown.slice(0, SHOWN_ROWS).map((item) => (
                  <tr key={item.row} className="align-top">
                    <td className="px-3 py-2 tabular-nums text-[#766E84]">{item.row}</td>
                    <td className="max-w-[16rem] break-words px-3 py-2 text-[#1E1926]">{item.label || '—'}</td>
                    <td className="px-3 py-2">
                      <StatusBadge label={RESULT[item.status].label} variant={RESULT[item.status].variant} />
                      {item.message && <p className="mt-1 text-xs leading-5 text-[#4E465C]">{importMessage(item, { t, language, formatDate })}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length > SHOWN_ROWS && <p className="text-xs text-[#766E84]">{t`Showing the first ${SHOWN_ROWS} of ${shown.length} rows.`}</p>}
          {(spec.options || []).length > 0 && (
            <fieldset className="space-y-2.5 rounded-xl border border-[#ECE9F1] px-3.5 py-3">
              <legend className="px-1 text-xs font-semibold text-[#4E465C]">{t('When importing')}</legend>
              {spec.options.map((option) => (
                <label key={option.key} className="flex items-start gap-2.5 text-sm text-[#1E1926] cursor-pointer">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#401457]" checked={options[option.key]} disabled={busy}
                    onChange={(event) => setOptions((current) => ({ ...current, [option.key]: event.target.checked }))} />
                  <span>
                    {t(option.label)}
                    {option.hint && <span className="block text-xs text-[#766E84]">{t(option.hint)}</span>}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {problem && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#F4C4CF] bg-[#FCE9ED] px-3.5 py-2.5 text-sm text-[#A42843]">
              <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{t(problem)}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 border-t border-[#ECE9F1] pt-4 sm:flex-row sm:items-center sm:justify-end">
            <SecondaryButton disabled={busy} onClick={onClose}>{t('Cancel')}</SecondaryButton>
            <PrimaryButton disabled={busy || !result.counts.ready} onClick={save}>
              {stage === 'importing' ? t('Importing…') : result.counts.ready === 1 ? t('Import 1 row') : t`Import ${result.counts.ready} rows`}
            </PrimaryButton>
          </div>
        </div>
      )}
    </Modal>
    </>
  );
}
