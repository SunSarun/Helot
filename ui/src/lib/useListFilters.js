import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

// Removes some names from the page address and keeps the rest, such as the filters around an opened record.
export function withoutParams(...keys) {
  // The live address, not React's copy: another change may have updated it while React was rendering.
  const next = new URLSearchParams(window.location.search);
  keys.forEach((key) => next.delete(key));
  return next;
}

// A list's search, filters and page, kept in the page address: they are still there after opening a record and
// coming back, and after a reload. `definitions` come from listFilters.js. Lists sharing a page each need a
// `prefix` for their names. `local` keeps them out of the address, for a list in a window or in Settings.
export function useListFilters(definitions, { prefix = '', local = false } = {}) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const [address] = useSearchParams();
  const [own, setOwn] = useState(() => new URLSearchParams());
  const params = local ? own : address;
  const name = (key) => (prefix ? `${prefix}-${key}` : key);

  const filters = definitions.filter((filter) => filter.options.length);
  const search = params.get(name('q')) ?? '';
  const query = search.trim().toLowerCase();
  const picked = (filter) => filter.options.find((option) => option.value === params.get(name(filter.key)));
  const tests = filters.map((filter) => picked(filter)?.test ?? filter.test).filter(Boolean);

  // Clears `keys`, then sets the first one to `value`. The #section and the way back (state) stay.
  const write = (keys, value) => {
    const change = (next) => {
      keys.forEach((key) => next.delete(name(key)));
      if (value) next.set(name(keys[0]), value);
      return next;
    };
    if (local) setOwn((current) => change(new URLSearchParams(current)));
    else navigate({ search: change(withoutParams()).toString(), hash: window.location.hash }, { replace: true, state });
  };
  const set = (key, value) => write([key, 'page'], value);

  return {
    filters,
    picked,
    search,
    query,
    setSearch: (value) => set('q', value),
    set,
    active: Boolean(query) || filters.some(picked),
    clear: () => write(['q', 'page', ...definitions.map((filter) => filter.key)]),
    page: Math.max(1, Math.trunc(Number(params.get(name('page')))) || 1),
    setPage: (page) => write(['page'], page > 1 ? String(page) : ''),
    // Whether a row passes the filters and one of its texts contains the search.
    matches: (row, texts) => (!query || texts.some((text) => text?.toLowerCase().includes(query))) && tests.every((test) => test(row)),
  };
}
