import { Moon, Sun } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { LanguageSelect } from '../../locales/LanguageSelect';
import { chooseLanguage, useLanguage } from '../../locales/language';
import { chooseTheme } from '../../lib/theme';

export default function QuickPreferences() {
  const { t } = useLanguage();
  const { saving, updateOwnSettings } = useCrm();

  // A new language or theme shows at once; it saves in the background (see lib/theme.js, chooseLanguage).
  function toggleTheme() {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    chooseTheme(theme, () => updateOwnSettings({ theme }, 'Appearance saved.'));
  }

  return (
    <div className="ml-auto flex shrink-0 items-center gap-0.5">
      <LanguageSelect compact disabled={saving}
        onChange={(language) => chooseLanguage(language, () => updateOwnSettings({ language }, 'Language saved.'))} />
      <button type="button" className="toolbar-button theme-toggle" onClick={toggleTheme} disabled={saving}
        aria-label={t('Toggle dark mode')} title={t('Toggle dark mode')}>
        <Moon size={18} aria-hidden="true" />
        <Sun size={19} aria-hidden="true" />
      </button>
    </div>
  );
}
