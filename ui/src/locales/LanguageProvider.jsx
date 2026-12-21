import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { LanguageContext, localizedDate, preferredLanguage, translator, useLanguageReady } from './language';

export function LanguageProvider({ children }) {
  const { activeUser } = useCrm();
  const [fallback] = useState(preferredLanguage);
  const wanted = activeUser?.settings?.language || fallback;
  const ready = useLanguageReady(wanted);
  // A newly chosen language shows once its words arrive; until then the page keeps the last one.
  const [language, setLanguage] = useState(() => (ready ? wanted : 'en'));
  if (ready && language !== wanted) setLanguage(wanted);
  const signedIn = Boolean(activeUser);
  const theme = activeUser?.settings?.theme || 'system';

  useLayoutEffect(() => { document.documentElement.lang = language; }, [language]);

  // The next visit opens in this language and fetches it before the first paint (see main.jsx).
  useEffect(() => {
    if (!signedIn) return;
    try { localStorage.setItem('helot-language', language); } catch { /* Private browsing keeps it for this visit. */ }
  }, [signedIn, language]);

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
