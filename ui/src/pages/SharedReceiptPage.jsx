import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { CircleAlert, Download } from 'lucide-react';
import companyLogo from '../assets/logo.webp';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';
import { downloadFile } from '../lib/crmFiles';
import { formatMoney } from '../lib/money';
import { dateLabel, timestampKey, todayKey } from '../lib/dates';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const TOKEN = /^[A-Za-z0-9_-]{32}$/;
const UNAVAILABLE = 'This receipt link is not available. It may have expired or been turned off.';
const PAYMENT_TYPES = { Full: 'Full payment', Partial: 'Partial payment' };

// A receipt opened from its share link, without signing in. The link works until expiry
// unless the company or billing staff stop sharing it; the server says when it is gone.
export default function SharedReceiptPage() {
  const { token } = useParams();
  const { t } = useLanguage();
  const valid = TOKEN.test(token || '');
  const [state, setState] = useState(() => (valid ? { loading: true } : { error: { message: UNAVAILABLE, status: 404 } }));
  const [attempt, setAttempt] = useState(0);
  const number = state.data?.receipt.number;

  useEffect(() => {
    if (!valid) return undefined;
    const controller = new AbortController();
    requestWorkspace(`/public/receipts/${token}`, 'GET', undefined, { signal: controller.signal })
      .then((data) => setState({ data }))
      .catch((error) => { if (!controller.signal.aborted) setState({ error }); });
    return () => controller.abort();
  }, [token, valid, attempt]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${number ? t`Receipt ${number}` : t('Receipt')} | Shalom Solution`;
    return () => { document.title = previous; };
  }, [number, t]);

  const retry = () => { setState({ loading: true }); setAttempt((count) => count + 1); };

  return (
    <main className="min-h-screen px-4 py-8 sm:py-12">
      <meta name="robots" content="noindex, nofollow" />
      <div className="mx-auto w-full max-w-2xl">
        {state.loading && <p role="status" className="py-16 text-center text-sm text-muted">{t('Opening receipt…')}</p>}
        {state.error && (
          <section className="rounded-2xl border border-line bg-surface p-8 text-center" aria-labelledby="receipt-error">
            <img src={companyLogo} alt="" width="48" height="48" className="mx-auto h-12 w-12 rounded-lg bg-surface object-contain p-1" />
            <CircleAlert size={22} className="mx-auto mt-5 text-danger" aria-hidden="true" />
            <h1 id="receipt-error" className="mt-2 text-lg font-bold text-ink">{t('Receipt unavailable')}</h1>
            <p role="alert" className="mt-2 text-sm text-muted">{t(state.error.message)}</p>
            {state.error.status === 404
              ? <p className="mt-2 text-sm text-muted">{t('Ask whoever sent you the link for a new one.')}</p>
              : <SecondaryButton className="mt-5" onClick={retry}>{t('Retry')}</SecondaryButton>}
          </section>
        )}
        {state.data && <Receipt {...state.data} token={token} />}
      </div>
    </main>
  );
}

export function Receipt({ receipt, invoice, company, expiresAt, token, paused }) {
  const { t, formatDate } = useLanguage();
  const day = (key) => formatDate(key, true, dateLabel(key));
  const paidInFull = receipt.balanceAfter <= 0;
  const today = todayKey();
  const until = timestampKey(expiresAt);
  const facts = [
    [t('Payment date'), formatDate(receipt.date)],
    [t('Payment type'), t(PAYMENT_TYPES[receipt.paymentType] || receipt.paymentType)],
    [t('Method'), t(receipt.method)],
    ...(receipt.reference ? [[t('Reference'), receipt.reference]] : []),
  ];
  const totals = [
    [invoice.vatAmount > 0 ? t('Invoice total, VAT included') : t('Invoice total'), invoice.total],
    [t('Paid before this receipt'), receipt.paidBefore],
    [t('This payment'), receipt.amount],
  ];

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs" aria-labelledby="receipt-title">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-border p-6">
        <div className="flex items-center gap-3">
          <img src={companyLogo} alt="" width="48" height="48" className="h-12 w-12 rounded-lg bg-surface object-contain p-1" />
          <p className="font-bold text-brand-text">Shalom Solution Co., Ltd</p>
        </div>
        <div className="ml-auto min-w-0 text-right">
          <p className="text-sm font-bold text-brand-text">{t('Receipt')}</p>
          <h1 id="receipt-title" className="break-all text-xs font-bold text-ink sm:text-sm">{receipt.number}</h1>
          <p className="text-xs text-muted">{t`Paid ${formatDate(receipt.date)}`}</p>
        </div>
      </header>

      {receipt.isPreview && <p className="bg-warning-soft px-6 py-3 text-sm font-semibold text-warning">{t('Preview payment receipt. No money was charged or transferred.')}</p>}

      <section className="grid gap-5 border-b border-line bg-brand-softer p-6 sm:grid-cols-2" aria-label={t('Payment')}>
        <div>
          <p className="text-xs font-bold text-muted">{t('Amount received')}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-brand-text">{formatMoney(receipt.amount)}</p>
          <p className="text-xs text-muted">{t('US dollars')}</p>
          <p className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${paidInFull ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'}`}>
            {paidInFull ? t('Invoice paid in full') : t`${formatMoney(receipt.balanceAfter)} still to pay on ${invoice.id}`}
          </p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1.5 text-sm">
          {facts.map(([label, value]) => <div key={label} className="contents">
            <dt className="text-muted">{label}</dt><dd className="break-all text-right font-semibold text-ink">{value}</dd>
          </div>)}
        </dl>
      </section>

      <section className="grid gap-6 border-b border-line p-6 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-bold text-muted">{t('Received from')}</h2>
          <div className="mt-2 flex items-start gap-3">
            {company.logo && <img src={company.logo} alt="" width="48" height="48" className="h-12 w-12 shrink-0 rounded-lg border border-line bg-surface object-contain p-1" />}
            <div className="min-w-0 text-sm">
              <p className="break-words font-bold text-ink">{company.name}</p>
              {company.code && <p className="text-muted">{t('Client code')} {company.code}</p>}
              {company.taxVatTin && <p className="text-muted">{t('VAT TIN')} {company.taxVatTin}</p>}
              {company.address && <p className="whitespace-pre-line break-words text-muted">{company.address}</p>}
            </div>
          </div>
        </div>
        <div className="text-sm">
          <h2 className="text-xs font-bold text-muted">{t('Payment for')}</h2>
          <p className="mt-2 font-bold text-ink">{t`Invoice ${invoice.id}`}</p>
          <p className="text-muted">{t('Issued')} {formatDate(invoice.issuedFullDate)}</p>
          <p className="text-muted">{t('Due')} {formatDate(invoice.dueFullDate)}</p>
        </div>
      </section>

      <section className="space-y-5 p-6">
        {receipt.allocations.length > 0 && <div>
          <h2 className="text-xs font-bold text-muted">{t('Services paid by this payment')}</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-brand-border text-xs text-muted">
                <tr><th className="py-2 pr-3 font-semibold">{t('Service')}</th><th className="px-3 py-2 text-right font-semibold">{t('Paid now')}</th><th className="py-2 pl-3 text-right font-semibold">{t('Still owed')}</th></tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {receipt.allocations.map((item, index) => <tr key={index}>
                  <td className="min-w-32 break-words py-2.5 pr-3 text-ink">{item.description}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">{formatMoney(item.amount)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums text-body">{formatMoney(item.balanceAfter)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>}
        <dl className="ml-auto w-full max-w-sm space-y-2 text-sm">
          {totals.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-body">{label}</dt><dd className="tabular-nums text-ink">{formatMoney(value)}</dd></div>)}
          <div className="flex justify-between gap-4 border-t border-brand-border pt-2 font-bold"><dt className="text-ink">{t('Balance after this payment')}</dt><dd className="tabular-nums text-ink">{formatMoney(receipt.balanceAfter)}</dd></div>
          {receipt.balanceToday !== receipt.balanceAfter && <div className="flex justify-between gap-4 text-xs"><dt className="text-muted">{t`Balance on ${day(today)}`}</dt><dd className="tabular-nums text-muted">{formatMoney(receipt.balanceToday)}</dd></div>}
        </dl>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-inset p-6">
        <div className="text-sm">
          <p className="font-bold text-brand-text">{t('Thank you for your payment.')}</p>
          <p className="mt-0.5 text-xs text-muted">{paused ? t('Receipt link sharing is turned off.') : t`This link works until ${day(until)}.`}</p>
        </div>
        {token && <PrimaryButton onClick={() => downloadFile(`/public/receipts/${token}/pdf`)}><Download size={15} aria-hidden="true" />{t('Download PDF')}</PrimaryButton>}
      </footer>
    </article>
  );
}
