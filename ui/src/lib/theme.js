import { useSyncExternalStore } from 'react';

// The colour theme: light, dark or system (the device's setting).
// - A new choice shows at once and saves to the account in the background; if the save fails, the
//   account's theme comes back (LanguageProvider paints whichever applies).
// - This browser remembers the account's theme, so the next visit opens in it before the account
//   loads. index.html reads the same key before anything is drawn. Before sign-in, the sign-in page
//   changes it directly (rememberTheme); the account that signs in then saves it (AccessPage).
const STORAGE_KEY = 'helot-theme';
const THEMES = ['light', 'dark', 'system'];

const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const notify = () => listeners.forEach((listener) => listener());

let remembered = '';
try {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (THEMES.includes(stored)) remembered = stored;
} catch { /* Private browsing: the device's setting until the account loads. */ }

export const storedTheme = () => remembered;
// This browser's theme, kept current for the components that show it.
export const useStoredTheme = () => useSyncExternalStore(subscribe, storedTheme, () => '');

export function rememberTheme(theme) {
  if (!THEMES.includes(theme) || theme === remembered) return;
  remembered = theme;
  try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* Kept for this visit only. */ }
  notify();
}

let choice = null;
const announce = (theme) => {
  choice = theme;
  notify();
};

// The choice still being saved, if any.
export const useThemeChoice = () => useSyncExternalStore(subscribe, () => choice, () => null);

// Shows `theme` at once, then runs `save` (which resolves falsy when the save failed).
export async function chooseTheme(theme, save) {
  announce(theme);
  try {
    return await save();
  } finally {
    announce(null);
  }
}

export const darkScheme = () => window.matchMedia('(prefers-color-scheme: dark)');
export const resolveTheme = (theme) => (theme === 'system' ? (darkScheme().matches ? 'dark' : 'light') : theme);

// Swaps the page's colours. A change while the page is open cross-fades the whole page at once (where the
// browser can), and elements' own colour transitions are held back so nothing fades at its own pace.
export function paintTheme(resolved) {
  const root = document.documentElement;
  if (root.dataset.theme === resolved) return;
  const first = !root.dataset.theme;
  const swap = () => { root.dataset.theme = resolved; };
  root.classList.add('theme-switching');
  const settle = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
  const animate = !first && document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!animate) {
    swap();
    settle();
    return;
  }
  document.startViewTransition(swap).finished.finally(settle);
}
