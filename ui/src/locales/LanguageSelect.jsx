import { Globe } from 'lucide-react';
import { languages, useLanguage } from './language';

export function LanguageSelect({ disabled, onChange, compact = false }) {
  const { language, selected, t } = useLanguage();

  return (
    <div className={compact ? 'toolbar-button relative focus-within:ring-2 focus-within:ring-focus' : 'relative inline-flex items-center shrink-0'}>
      <Globe size={compact ? 18 : 15} className={compact ? 'pointer-events-none' : 'pointer-events-none absolute left-2 text-muted'} aria-hidden="true" />
      <select
        id={compact ? 'toolbar-language' : 'settings-language'}
        disabled={disabled}
        aria-label={t('Language')}
        title={t('Language')}
        className={compact ? 'absolute inset-0 h-full w-full cursor-pointer opacity-0' : 'language-select'}
        value={selected || language}
        onChange={(event) => onChange(event.target.value)}
      >
        {languages.map(({ code, label }) => (
          <option key={code} value={code} lang={code}>{label}</option>
        ))}
      </select>
    </div>
  );
}
