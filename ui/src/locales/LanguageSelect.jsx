import { Globe } from 'lucide-react';
import { languages, useLanguage } from './language';

export function LanguageSelect({ disabled, onChange }) {
  const { language, t } = useLanguage();

  return (
    <div className="relative inline-flex items-center shrink-0">
      <Globe size={15} className="pointer-events-none absolute left-2 text-[#665D74]" aria-hidden="true" />
      <select
        id="settings-language"
        disabled={disabled}
        aria-label={t('Language')}
        title={t('Language')}
        className="language-select"
        value={language}
        onChange={(event) => onChange(event.target.value)}
      >
        {languages.map(({ code, label }) => (
          <option key={code} value={code} lang={code}>{label}</option>
        ))}
      </select>
    </div>
  );
}
