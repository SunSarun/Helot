import { ChevronDown, Globe, Moon, Sun } from 'lucide-react';
import { useCrm } from '../../context/CrmContext';
import { chooseLanguage, languages, rememberLanguage, useLanguage } from '../../locales/language';
import { chooseTheme, rememberTheme } from '../../lib/theme';
import { addSigninPick } from '../../lib/signinPicks';

// Language and dark mode on the pages shown before sign-in (sign in, consultation request, invitation).
// Signed out, a choice applies to this browser at once and is kept for the account that signs in next
// (lib/signinPicks.js). Signed in, it saves to the account straight away, as the toolbar does.
export default function AuthPreferences() {
  const { t, language, selected } = useLanguage();
  const { activeUser, saving, updateOwnSettings } = useCrm();

  function pickLanguage(code) {
    if (activeUser) {
      chooseLanguage(code, () => updateOwnSettings({ language: code }, 'Language saved.'));
      return;
    }
    rememberLanguage(code);
    addSigninPick({ language: code });
  }

  function toggleTheme() {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    if (activeUser) {
      chooseTheme(theme, () => updateOwnSettings({ theme }, 'Appearance saved.'));
      return;
    }
    rememberTheme(theme);
    addSigninPick({ theme });
  }

  return (
    <div className="auth-preferences">
      <div className="auth-language">
        <Globe size={16} aria-hidden="true" />
        <select aria-label={t('Language')} value={selected || language} disabled={saving}
          onChange={(event) => pickLanguage(event.target.value)}>
          {languages.map(({ code, label }) => <option key={code} value={code} lang={code}>{label}</option>)}
        </select>
        <ChevronDown size={14} aria-hidden="true" />
      </div>
      {/* Shows the moon in light mode and the sun in dark mode (.theme-toggle in index.css). */}
      <button type="button" className="auth-theme theme-toggle" onClick={toggleTheme} disabled={saving}
        aria-label={t('Toggle dark mode')} title={t('Toggle dark mode')}>
        <Moon size={17} aria-hidden="true" />
        <Sun size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
