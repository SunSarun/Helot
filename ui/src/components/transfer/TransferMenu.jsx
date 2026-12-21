import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ArrowDownUp, ChevronDown, Download, FileSpreadsheet, FileText, FileType2, Upload } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { EXPORTS } from '../../lib/dataTransfer';

const ExportDialog = lazy(() => import('./ExportDialog'));
const ImportDialog = lazy(() => import('./ImportDialog'));

const ITEM = 'flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[#F8F7FA] focus:bg-[#F8F7FA] focus:outline-none cursor-pointer';
const HEADING = 'px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]';

// One button for moving a page's records in and out: export the rows the page shows (after its
// search and filters) as Excel, CSV or PDF, choosing rows and columns in the export window, or
// import an Excel or CSV file. When a role may do only one of the two, the button opens it.
export default function TransferMenu({ kind, data, note, canExport = false, canImport = false, onImported }) {
  const { t } = useLanguage();
  const [anchor, setAnchor] = useState(null);
  const [open, setOpen] = useState(null);
  const button = useRef(null);
  const menu = useRef(null);

  useEffect(() => {
    if (!anchor) return undefined;
    const close = () => setAnchor(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    const frame = requestAnimationFrame(() => menu.current?.querySelector('[role="menuitem"]')?.focus());
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [anchor]);

  if (!canExport && !canImport) return null;
  const spec = EXPORTS[kind];
  const counts = spec.sheets.map((sheet) => sheet.rows(data).length);
  const rowsLabel = (count) => (count === 1 ? t('1 row') : t`${count} rows`);
  const exports = canExport ? [
    {
      id: 'xlsx',
      icon: FileSpreadsheet,
      label: t('Excel workbook (.xlsx)'),
      detail: spec.sheets.length > 1
        ? spec.sheets.map((sheet, index) => `${t(sheet.name)} ${counts[index]}`).join(' · ')
        : rowsLabel(counts[0]),
      open: { type: 'export', format: 'xlsx' },
    },
    ...spec.sheets.map((sheet, index) => ({
      id: `csv:${sheet.name}`,
      icon: FileText,
      label: spec.sheets.length > 1 ? t`${t(sheet.name)} as CSV (.csv)` : t('CSV file (.csv)'),
      detail: rowsLabel(counts[index]),
      open: { type: 'export', format: 'csv', sheet: sheet.name },
    })),
    {
      id: 'pdf',
      icon: FileType2,
      label: t('PDF document (.pdf)'),
      detail: t('A table to print or share'),
      open: { type: 'export', format: 'pdf' },
    },
  ] : [];
  const imports = canImport ? [{
    id: 'import',
    icon: Upload,
    label: t('Import from Excel or CSV'),
    detail: t('Check every row before anything is added'),
    open: { type: 'import' },
  }] : [];
  const both = exports.length > 0 && imports.length > 0;

  const close = (focus = true) => {
    setAnchor(null);
    if (focus) button.current?.focus();
  };

  // The window takes focus from the button, and gives it back when it closes.
  function choose(target) {
    close();
    setOpen(target);
  }

  function onMenuKey(event) {
    const items = [...menu.current.querySelectorAll('[role="menuitem"]')];
    const at = items.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      close(false);
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
      items[(next + items.length) % items.length]?.focus();
    }
  }

  // Lines up with the button's right edge, stays inside the window on narrow screens, and opens
  // upwards when there is more room above the button than below it.
  const width = Math.min(310, window.innerWidth - 16);
  let place = null;
  if (anchor) {
    const below = window.innerHeight - anchor.bottom - 14;
    const above = anchor.top - 14;
    const upwards = below < 360 && above > below;
    place = {
      left: Math.min(Math.max(8, anchor.right - width), window.innerWidth - width - 8),
      width,
      ...(upwards ? { bottom: window.innerHeight - anchor.top + 6, maxHeight: above } : { top: anchor.bottom + 6, maxHeight: below }),
    };
  }

  const only = !both && imports.length ? imports[0] : null;
  const ButtonIcon = both ? ArrowDownUp : only ? Upload : Download;
  const label = both ? t('Import / Export') : only ? t('Import') : t('Export');

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup={only ? 'dialog' : 'menu'}
        aria-expanded={only ? undefined : Boolean(anchor)}
        onClick={(event) => {
          if (only) {
            setOpen(only.open);
            return;
          }
          const box = event.currentTarget.getBoundingClientRect();
          setAnchor(anchor ? null : { top: box.top, bottom: box.bottom, right: box.right });
        }}
        className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E4E0EC] bg-white px-4 py-2.5 text-sm font-semibold text-[#2D2638] transition-all hover:bg-[#F8F7FA] cursor-pointer"
      >
        <ButtonIcon size={15} aria-hidden="true" />
        {label}
        {!only && <ChevronDown size={14} aria-hidden="true" className="text-[#766E84]" />}
      </button>
      {anchor && (
        <>
          <div className="fixed inset-0 z-40" aria-hidden="true" onClick={() => close(false)} />
          <div
            ref={menu}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKey}
            style={place}
            className="fixed z-50 overflow-y-auto rounded-xl border border-[#ECE9F1] bg-white p-1.5 text-left shadow-xl"
          >
            {[exports, imports].filter((items) => items.length).map((items, group) => (
              <div key={items[0].id} role="group" aria-label={both ? (group ? t('Import') : t('Export')) : undefined}
                className={group ? 'mt-1 border-t border-[#ECE9F1] pt-1' : undefined}>
                {both && <p className={HEADING} aria-hidden="true">{group ? t('Import') : t('Export')}</p>}
                {items.map(({ id, icon: Icon, label: itemLabel, detail, open: target }) => (
                  <button key={id} type="button" role="menuitem" onClick={() => choose(target)} className={ITEM}>
                    <Icon size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-[#5B2B79]" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#1E1926]">{itemLabel}</span>
                      <span className="block text-xs text-[#766E84]">{detail}</span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
            {note && canExport && <p className="mt-1 border-t border-[#ECE9F1] px-3 pb-1 pt-2 text-xs text-[#766E84]">{note}</p>}
          </div>
        </>
      )}
      {open?.type === 'export' && (
        <Suspense fallback={null}>
          <ExportDialog kind={kind} data={data} note={note} format={open.format} sheet={open.sheet} onClose={() => setOpen(null)} />
        </Suspense>
      )}
      {open?.type === 'import' && (
        <Suspense fallback={null}>
          <ImportDialog kind={kind} onClose={() => setOpen(null)} onImported={onImported} />
        </Suspense>
      )}
    </>
  );
}
