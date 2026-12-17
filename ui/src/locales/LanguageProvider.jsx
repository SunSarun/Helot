import { useEffect, useMemo, useState } from 'react';
import { LanguageContext, languages, localizedDate, translator } from './language';

const preference = 'shalom-language';

function preferredLanguage() {
  try {
    const stored = localStorage.getItem(preference);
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
  const [language, setLanguage] = useState(preferredLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(preference, language);
    } catch {
      // The selected language still applies for the current visit.
    }
  }, [language]);

  const value = useMemo(() => ({
    language,
    setLanguage,
    t: translator(language),
    formatDate: (value, full, fallback) => localizedDate(value, language, full, fallback),
  }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
