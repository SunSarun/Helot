import { createContext, useContext, useEffect, useReducer } from 'react';
import { dateKey, dateLabel } from '../lib/dates';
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

export function translator(language) {
  const messages = dictionaries[language] ?? {};
  return (source, ...values) => {
    if (source == null) return '';
    if (typeof source === 'string') {
      return Object.hasOwn(messages, source) ? messages[source] : source;
    }
    // Tagged templates use numbered placeholders so translators can reorder values.
    const key = source.map((part, index) => part + (index < values.length ? `{${index}}` : '')).join('');
    const message = Object.hasOwn(messages, key) ? messages[key] : key;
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

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('LanguageProvider is missing.');
  return value;
}
