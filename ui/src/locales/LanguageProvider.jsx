import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { darkScheme, paintTheme, rememberTheme, resolveTheme, useStoredTheme, useThemeChoice } from '../lib/theme';
import {
  LanguageContext, localizedDate, localizedDateTime, rememberLanguage, translator, useBrowserLanguage, useLanguageChoice,
  useLanguageReady,
} from './language';

export function LanguageProvider({ children }) {
  const { activeUser } = useCrm();
  // A language still being saved shows first; then the account's; before sign-in, this browser's.
  const languageChoice = useLanguageChoice();
  const browserLanguage = useBrowserLanguage();
  const wanted = languageChoice || activeUser?.settings?.language || browserLanguage;
  const ready = useLanguageReady(wanted);
  // A newly chosen language shows once its words arrive; until then the page keeps the last one.
  const [language, setLanguage] = useState(() => (ready ? wanted : 'en'));
  if (ready && language !== wanted) setLanguage(wanted);
  const signedIn = Boolean(activeUser);
  // A choice still saving shows at once; before the account loads, the theme this browser last used.
  const choice = useThemeChoice();
  const accountTheme = activeUser?.settings?.theme;
  const browserTheme = useStoredTheme();
  const theme = choice || accountTheme || browserTheme || 'system';

  useLayoutEffect(() => { document.documentElement.lang = language; }, [language]);

  // The next visit opens in this language and fetches it before the first paint (see main.jsx); so does the
  // sign-in page after signing out.
  useEffect(() => {
    if (signedIn) rememberLanguage(language);
  }, [signedIn, language]);

  useEffect(() => {
    if (accountTheme) rememberTheme(accountTheme);
  }, [accountTheme]);

  useLayoutEffect(() => {
    const apply = () => paintTheme(resolveTheme(theme));
    apply();
    if (theme !== 'system') return;
    const media = darkScheme();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  const value = useMemo(() => ({
    language,
    // The language picked, which can still be on its way (`language` is the one on screen): language menus show it.
    selected: wanted,
    t: translator(language),
    formatDate: (value, full, fallback) => localizedDate(value, language, full, fallback),
    formatDateTime: (value, options) => localizedDateTime(value, language, options),
  }), [language, wanted]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
