import { useRef } from 'react';
import { useLanguage } from '../../locales/language';
import { AvatarMonogram, SecondaryButton } from './Primitives';

// Someone's profile picture with Upload / Remove; each choice saves straight away through `onChange(file | null)`.
export default function PhotoPicker({ initials, photo, onChange, disabled }) {
  const { t } = useLanguage();
  const input = useRef(null);
  const pick = (event) => {
    const file = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (file) onChange(file);
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line pb-4">
      <AvatarMonogram initials={initials} src={photo} size="lg" />
      <div className="min-w-0 space-y-2">
        <p className="text-sm font-semibold">{t('Profile picture')}</p>
        <p className="text-xs text-muted">{t('JPG, PNG, or WebP, up to 5 MB.')}</p>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={disabled} onChange={pick} />
          <SecondaryButton disabled={disabled} onClick={() => input.current?.click()}>
            {t(photo ? 'Change picture' : 'Upload picture')}
          </SecondaryButton>
          {photo && <SecondaryButton disabled={disabled} onClick={() => onChange(null)}>{t('Remove picture')}</SecondaryButton>}
        </div>
      </div>
    </div>
  );
}
