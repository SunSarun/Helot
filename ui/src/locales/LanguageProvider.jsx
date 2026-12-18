import { useLayoutEffect, useMemo, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { LanguageContext, languages, localizedDate, translator } from './language';

function preferredLanguage() {
  try {
    const stored = localStorage.getItem('shalom-language');
    if (languages.some(({ code }) => code === stored)) return stored;
  } catch {
    // Browser language remains available when storage is disabled.
  }
  const browserLanguage = navigator.language?.toLowerCase().split('-')[0];
  if (browserLanguage === 'zh') return 'zh-CN';
  if (browserLanguage === 'km') return 'km';
  return 'en';
}

export function LanguageProvider({ children }) {
  const { activeUser } = useCrm();
  const [fallback] = useState(preferredLanguage);
  const language = activeUser?.settings?.language || fallback;
  const theme = activeUser?.settings?.theme || 'system';

  useLayoutEffect(() => { document.documentElement.lang = language; }, [language]);

  useLayoutEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
    };
    apply();
    if (theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
  }, [theme]);

  const value = useMemo(() => ({
    language,
    t: translator(language),
    formatDate: (value, full, fallback) => localizedDate(value, language, full, fallback),
  }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
