import { Moon, Sun } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { LanguageSelect } from '../../locales/LanguageSelect';
import { useLanguage } from '../../locales/language';

export default function QuickPreferences() {
  const { t } = useLanguage();
  const { saving, updateOwnSettings } = useCrm();

  function toggleTheme() {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    updateOwnSettings({ theme }, 'Appearance saved.');
  }

  return (
    <div className="ml-auto flex shrink-0 items-center gap-0.5">
      <LanguageSelect compact disabled={saving} onChange={(language) => updateOwnSettings({ language }, 'Language saved.')} />
      <button type="button" className="toolbar-button theme-toggle" onClick={toggleTheme} disabled={saving}
        aria-label={t('Toggle dark mode')} title={t('Toggle dark mode')}>
        <Moon size={18} aria-hidden="true" />
        <Sun size={19} aria-hidden="true" />
      </button>
    </div>
  );
}
