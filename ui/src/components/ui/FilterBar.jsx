import { useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { FilterSelect, SearchInput, Toolbar } from './Primitives';

const TOGGLED = { danger: 'border-danger-line bg-danger-soft text-danger', brand: 'border-brand-line bg-brand-soft text-brand-text' };

function Filter({ list, filter, className }) {
  const { t } = useLanguage();
  const value = list.picked(filter)?.value ?? '';
  if (filter.toggle) {
    const [option] = filter.options;
    return (
      <button type="button" aria-pressed={Boolean(value)} onClick={() => list.set(filter.key, value ? '' : option.value)}
        className={`h-10 rounded-lg border px-3.5 text-sm font-medium transition-colors cursor-pointer ${value
          ? TOGGLED[filter.tone || 'brand'] : 'border-line bg-field text-body hover:border-line-strong'}`}>
        {t(option.label)}
      </button>
    );
  }
  return (
    <FilterSelect label={filter.label} className={className} value={value} onChange={(next) => list.set(filter.key, next)}
      options={[{ value: '', label: filter.any }, ...filter.options]} />
  );
}

function ClearFilters({ list }) {
  const { t } = useLanguage();
  return list.active && (
    <button type="button" onClick={list.clear}
      className="h-10 rounded-lg px-3 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer">{t('Clear filters')}</button>
  );
}

// The main filters and "Clear filters", for places that are not a list's toolbar (the calendar).
export function MainFilters({ list }) {
  return (
    <>
      {list.filters.filter((filter) => filter.main).map((filter) => (
        <Filter key={filter.key} list={list} filter={filter} className={`w-full ${filter.width || 'sm:w-40'}`} />
      ))}
      <ClearFilters list={list} />
    </>
  );
}

// The top of a list: its search, main filters, and the rest under "More filters". `list` comes from
// useListFilters. ``summary``, ``bordered`` and ``className`` are the Toolbar's; children go after the filters.
export default function FilterBar({ list, placeholder, searchClassName = 'sm:w-72', summary, bordered = true, className = '', children }) {
  const { t } = useLanguage();
  const panelId = useId();
  const main = list.filters.filter((filter) => filter.main);
  const extra = list.filters.filter((filter) => !filter.main);
  const count = extra.filter(list.picked).length;
  const [open, setOpen] = useState(count > 0);
  return (
    <>
      <Toolbar summary={summary} bordered={bordered} className={className}>
        <SearchInput value={list.search} onChange={list.setSearch} placeholder={placeholder} className={searchClassName} />
        {main.map((filter) => <Filter key={filter.key} list={list} filter={filter} className={`w-full ${filter.width || 'sm:w-40'}`} />)}
        {extra.length > 0 && (
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={panelId}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-canvas cursor-pointer">
            <SlidersHorizontal size={16} className="text-muted" aria-hidden="true" />
            {t('More filters')}
            {count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-xs text-white tabular-nums">{count}</span>}
          </button>
        )}
        <ClearFilters list={list} />
        {children}
      </Toolbar>
      {/* The number of columns follows the card's width: a list can sit in half a page. */}
      {open && extra.length > 0 && (
        <div id={panelId} data-filter-panel className={`@container border-line bg-canvas px-5 py-4 ${bordered ? 'border-b' : 'rounded-b-2xl border-t'}`}>
          <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-4">
            {extra.map((filter) => (
              <div key={filter.key} className="grid min-w-0 grid-cols-[5.5rem_1fr] items-center gap-x-2 @md:block">
                <p className="text-xs font-semibold text-muted @md:mb-1.5" aria-hidden="true">{t(filter.label)}</p>
                <Filter list={list} filter={filter} />
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
