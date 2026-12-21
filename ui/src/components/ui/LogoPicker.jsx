import { useRef } from 'react';
import { useLanguage } from '../../locales/language';
import { AvatarMonogram, SecondaryButton } from './Primitives';

// A company's logo with Upload / Remove; each choice saves straight away through `onChange(file | null)`.
export default function LogoPicker({ initials, logo, onChange, disabled, bg, text }) {
  const { t } = useLanguage();
  const input = useRef(null);
  const pick = (event) => {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (file) onChange(file);
  };
  return (
    <div className="flex flex-wrap items-center gap-4">
      <AvatarMonogram initials={initials} src={logo} bg={bg} text={text} size="lg" />
      <div className="min-w-0 space-y-2">
        <p className="text-sm font-semibold text-[#1E1926]">{t('Company logo')}</p>
        <p className="text-xs text-[#766E84]">{t('JPG, PNG, or WebP, up to 5 MB. The whole logo is kept on a white square.')}</p>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={disabled} onChange={pick} />
          <SecondaryButton disabled={disabled} onClick={() => input.current?.click()}>
            {t(logo ? 'Change logo' : 'Upload logo')}
          </SecondaryButton>
          {logo && <SecondaryButton disabled={disabled} onClick={() => onChange(null)}>{t('Remove logo')}</SecondaryButton>}
        </div>
      </div>
    </div>
  );
}
