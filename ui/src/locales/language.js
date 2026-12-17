import { createContext, useContext } from 'react';
import khmer from './km.json';
import chinese from './zh-CN.json';
import { dateKey, dateLabel } from '../lib/dates';

export const LanguageContext = createContext(null);
export const languages = [
  { code: 'en', label: 'English' },
  { code: 'km', label: 'ខ្មែរ' },
  { code: 'zh-CN', label: '简体中文' },
];

const dictionaries = { km: khmer, 'zh-CN': chinese };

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
  if (language === 'en' || !key) return fallback;
  const [day, month, year] = dateLabel(key).split(' ');
  if (language === 'zh-CN' && chinese[month]) {
    return `${full ? `${year}年` : ''}${chinese[month]}${Number(day)}日`;
  }
  if (language === 'km' && khmer[month]) {
    return `${Number(day)} ${khmer[month]}${full ? ` ${year}` : ''}`;
  }
  return fallback;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error('LanguageProvider is missing.');
  return value;
}
