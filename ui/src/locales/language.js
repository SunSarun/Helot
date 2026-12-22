import { createContext, useContext, useEffect, useReducer, useSyncExternalStore } from 'react';
import { dateKey, dateLabel, timestampKey, todayKey } from '../lib/dates';
import { readProjectStorage } from '../lib/projectStorage';

export const LanguageContext = createContext(null);
export const languages = [
  { code: 'en', label: 'English' },
  { code: 'km', label: 'ខ្មែរ' },
  { code: 'zh-CN', label: '简体中文' },
];

// Each translation downloads the first time it is shown, so an English page carries none of them.
const loaders = { km: () => import('./km.json'), 'zh-CN': () => import('./zh-CN.json') };
const dictionaries = {};
const loading = {};

export function languageReady(language) {
  return !loaders[language] || Boolean(dictionaries[language]);
}

export function loadLanguage(language) {
  if (languageReady(language)) return Promise.resolve();
  loading[language] ??= loaders[language]().then(
    (module) => { dictionaries[language] = module.default; },
    () => { delete loading[language]; }, // A failed download is tried again the next time.
  );
  return loading[language];
}

// True once `language` can be shown; the component renders again when its words arrive.
export function useLanguageReady(language) {
  const [, arrived] = useReducer((count) => count + 1, 0);
  const ready = languageReady(language);
  useEffect(() => {
    if (!ready) loadLanguage(language).then(arrived);
  }, [language, ready]);
  return ready;
}

// The language before sign-in: the one this browser last used, else the browser's own.
export function preferredLanguage() {
  try {
    const stored = readProjectStorage(localStorage, 'helot-language', 'shalom-language');
    if (languages.some(({ code }) => code === stored)) return stored;
  } catch {
    // Browser language remains available when storage is disabled.
  }
  const browserLanguage = navigator.language?.toLowerCase().split('-')[0];
  if (browserLanguage === 'zh') return 'zh-CN';
  if (browserLanguage === 'km') return 'km';
  return 'en';
}

// The language this browser shows while no account says otherwise: the one it last used or picked on the
// sign-in page (kept as helot-language), else the browser's own. A language still being saved to an account
// shows at once, as the theme does (chooseLanguage).
let browserLanguage = null;
let languageChoice = null;
const languageListeners = new Set();
const subscribeLanguage = (listener) => {
  languageListeners.add(listener);
  return () => languageListeners.delete(listener);
};
const announceLanguage = () => languageListeners.forEach((listener) => listener());
const currentBrowserLanguage = () => (browserLanguage ??= preferredLanguage());
const currentLanguageChoice = () => languageChoice;

export const useBrowserLanguage = () => useSyncExternalStore(subscribeLanguage, currentBrowserLanguage, currentBrowserLanguage);
export const useLanguageChoice = () => useSyncExternalStore(subscribeLanguage, currentLanguageChoice, () => null);

export function rememberLanguage(language) {
  if (!languages.some(({ code }) => code === language) || language === currentBrowserLanguage()) return;
  browserLanguage = language;
  try { localStorage.setItem('helot-language', language); } catch { /* Kept for this visit only. */ }
  announceLanguage();
}

// Shows `language` at once (as soon as its words arrive), then runs `save` (which resolves falsy when the
// save failed; the account's language then comes back).
export async function chooseLanguage(language, save) {
  languageChoice = language;
  announceLanguage();
  try {
    return await save();
  } finally {
    languageChoice = null;
    announceLanguage();
  }
}

// English counts. A count of 1 makes the first plural noun after it singular, up to the next value or separator:
// "{0} open invoices" reads "1 open invoice", "{0} of {1} campaigns" reads "1 of 1 campaign". Khmer and Chinese have
// no plural forms, so their translations need nothing of the kind.
const SINGULAR = {
  accounts: 'account', activities: 'activity', bills: 'bill', campaigns: 'campaign', clients: 'client',
  colleagues: 'colleague', companies: 'company', contacts: 'contact', conversations: 'conversation', days: 'day',
  deadlines: 'deadline', documents: 'document', drafts: 'draft', entries: 'entry', files: 'file', folders: 'folder',
  hours: 'hour', invoices: 'invoice', items: 'item', logins: 'login', members: 'member', messages: 'message',
  minutes: 'minute', months: 'month', notes: 'note', payments: 'payment', people: 'person', receipts: 'receipt',
  recipients: 'recipient', records: 'record', replies: 'reply', requests: 'request', results: 'result',
  services: 'service', tasks: 'task', things: 'thing', updates: 'update', users: 'user', weeks: 'week', years: 'year',
};
const PLURAL_NOUN = new RegExp(`\\b(${Object.keys(SINGULAR).join('|')})\\b`, 'i');
function englishCounts(message, values) {
  return message.replace(/\{(\d+)\}([^{·,;:()]*)/g, (match, index, after) => (values[index] === 1
    ? `{${index}}${after.replace(PLURAL_NOUN, (word) => {
      const one = SINGULAR[word.toLowerCase()];
      return word[0] === word[0].toUpperCase() ? one[0].toUpperCase() + one.slice(1) : one;
    })}`
    : match));
}

export function translator(language) {
  const messages = dictionaries[language] ?? {};
  return (source, ...values) => {
    if (source == null) return '';
    if (typeof source === 'string') {
      return Object.hasOwn(messages, source) ? messages[source] : source;
    }
    // Tagged templates use numbered placeholders so translators can reorder values.
    const key = source.map((part, index) => part + (index < values.length ? `{${index}}` : '')).join('');
    const message = Object.hasOwn(messages, key) ? messages[key] : englishCounts(key, values);
    return message.replace(/\{(\d+)\}/g, (token, index) => values[index] ?? token);
  };
}

export function localizedDate(value, language, full = true, fallback = value) {
  const key = dateKey(value);
  const words = dictionaries[language];
  if (!words || !key) return fallback;
  const [day, month, year] = dateLabel(key).split(' ');
  if (!words[month]) return fallback;
  if (language === 'zh-CN') return `${full ? `${year}年` : ''}${words[month]}${Number(day)}日`;
  return `${Number(day)} ${words[month]}${full ? ` ${year}` : ''}`;
}

// A moment, such as when a message was sent: the date as the app writes dates ("20 Dec 2026"), then the time,
// in the business's time zone. ``today`` drops the date for times from today.
export function localizedDateTime(value, language, { today = false } = {}) {
  const key = timestampKey(value);
  if (!key) return '';
  const time = new Intl.DateTimeFormat(language, { timeStyle: 'short', timeZone: 'Asia/Phnom_Penh' }).format(new Date(value));
  if (today && key === todayKey()) return time;
  return `${localizedDate(key, language, true, dateLabel(key))}, ${time}`;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('LanguageProvider is missing.');
  return value;
}
