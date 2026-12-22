import { languages } from '../locales/language';

// The language and theme someone picked on the sign-in page (AuthPreferences) before signing in. The account
// that signs in next in this tab takes them (AccessPage), however many reloads come in between, and then they
// are gone. They live in sessionStorage, so they end with the visit: a pick left on a shared computer is not
// saved into the next person's account, and what a previous account left in this browser never counts.
const KEY = 'helot-signin-picks';
const valid = {
  language: (value) => languages.some(({ code }) => code === value),
  theme: (value) => value === 'light' || value === 'dark',
};

function read() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(KEY) || '{}');
    return Object.fromEntries(Object.entries(stored ?? {}).filter(([key, value]) => valid[key]?.(value)));
  } catch {
    return {};
  }
}

export function addSigninPick(pick) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...read(), ...pick })); } catch { /* Storage off: nothing to carry. */ }
}

export function takeSigninPicks() {
  const picks = read();
  try { sessionStorage.removeItem(KEY); } catch { /* Nothing stored. */ }
  return picks;
}
