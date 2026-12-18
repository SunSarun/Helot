import { useLanguage } from '../locales/language';
import { PrimaryButton } from '../components/ui/Primitives';

export default function ServiceUnavailablePage({ onRetry }) {
  const { t } = useLanguage();

  return (
    <main className="workspace-shell items-center justify-center p-5">
      <section className="auth-card text-center" aria-labelledby="service-unavailable-title">
        <p className="mb-2 text-sm font-semibold text-[#5E257E]">503</p>
        <h1 id="service-unavailable-title">{t('Service unavailable')}</h1>
        <p className="mt-3 text-sm text-[#665D74]">{t('We couldn’t connect to the server. Please try again in a moment.')}</p>
        <PrimaryButton className="mt-6" onClick={onRetry}>{t('Retry')}</PrimaryButton>
      </section>
    </main>
  );
}
