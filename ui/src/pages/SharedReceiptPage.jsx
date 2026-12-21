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
        {state.loading && <p role="status" className="py-16 text-center text-sm text-[#766E84]">{t('Opening receipt…')}</p>}
        {state.error && (
          <section className="rounded-2xl border border-[#ECE9F1] bg-white p-8 text-center" aria-labelledby="receipt-error">
            <img src={companyLogo} alt="" width="48" height="48" className="mx-auto h-12 w-12 rounded-lg bg-[#FFFFFF] object-contain p-1" />
            <CircleAlert size={22} className="mx-auto mt-5 text-[#A42843]" aria-hidden="true" />
            <h1 id="receipt-error" className="mt-2 text-lg font-bold text-[#1E1926]">{t('Receipt unavailable')}</h1>
            <p role="alert" className="mt-2 text-sm text-[#665D74]">{t(state.error.message)}</p>
            {state.error.status === 404
              ? <p className="mt-2 text-sm text-[#665D74]">{t('Ask whoever sent you the link for a new one.')}</p>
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
    <article className="overflow-hidden rounded-2xl border border-[#ECE9F1] bg-white shadow-xs" aria-labelledby="receipt-title">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#401457] p-6">
        <div className="flex items-center gap-3">
          <img src={companyLogo} alt="" width="48" height="48" className="h-12 w-12 rounded-lg bg-[#FFFFFF] object-contain p-1" />
          <p className="font-bold text-[#401457]">Shalom Solution Co., Ltd</p>
        </div>
        <div className="ml-auto min-w-0 text-right">
          <p className="text-sm font-bold text-[#401457]">{t('Receipt')}</p>
          <h1 id="receipt-title" className="break-all text-xs font-bold text-[#1E1926] sm:text-sm">{receipt.number}</h1>
          <p className="text-xs text-[#766E84]">{t`Paid ${formatDate(receipt.date)}`}</p>
        </div>
      </header>

      {receipt.isPreview && <p className="bg-[#FDF2DC] px-6 py-3 text-sm font-semibold text-[#9A6314]">{t('Preview payment receipt. No money was charged or transferred.')}</p>}

      <section className="grid gap-5 border-b border-[#ECE9F1] bg-[#F8F5FB] p-6 sm:grid-cols-2" aria-label={t('Payment')}>
        <div>
          <p className="text-xs font-bold text-[#766E84]">{t('Amount received')}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-[#401457]">{formatMoney(receipt.amount)}</p>
          <p className="text-xs text-[#766E84]">{t('US dollars')}</p>
          <p className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${paidInFull ? 'bg-[#E6F4EC] text-[#1E6F43]' : 'bg-[#FCE9ED] text-[#A42843]'}`}>
            {paidInFull ? t('Invoice paid in full') : t`${formatMoney(receipt.balanceAfter)} still to pay on ${invoice.id}`}
          </p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1.5 text-sm">
          {facts.map(([label, value]) => <div key={label} className="contents">
            <dt className="text-[#766E84]">{label}</dt><dd className="break-all text-right font-semibold text-[#1E1926]">{value}</dd>
          </div>)}
        </dl>
      </section>

      <section className="grid gap-6 border-b border-[#ECE9F1] p-6 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-bold text-[#766E84]">{t('Received from')}</h2>
          <div className="mt-2 flex items-start gap-3">
            {company.logo && <img src={company.logo} alt="" width="48" height="48" className="h-12 w-12 shrink-0 rounded-lg border border-[#ECE9F1] bg-white object-contain p-1" />}
            <div className="min-w-0 text-sm">
              <p className="break-words font-bold text-[#1E1926]">{company.name}</p>
              {company.code && <p className="text-[#766E84]">{t('Client code')} {company.code}</p>}
              {company.taxVatTin && <p className="text-[#766E84]">{t('VAT TIN')} {company.taxVatTin}</p>}
              {company.address && <p className="whitespace-pre-line break-words text-[#766E84]">{company.address}</p>}
            </div>
          </div>
        </div>
        <div className="text-sm">
          <h2 className="text-xs font-bold text-[#766E84]">{t('Payment for')}</h2>
          <p className="mt-2 font-bold text-[#1E1926]">{t`Invoice ${invoice.id}`}</p>
          <p className="text-[#766E84]">{t('Issued')} {formatDate(invoice.issuedFullDate)}</p>
          <p className="text-[#766E84]">{t('Due')} {formatDate(invoice.dueFullDate)}</p>
        </div>
      </section>

      <section className="space-y-5 p-6">
        {receipt.allocations.length > 0 && <div>
          <h2 className="text-xs font-bold text-[#766E84]">{t('Services paid by this payment')}</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#401457] text-xs text-[#766E84]">
                <tr><th className="py-2 pr-3 font-semibold">{t('Service')}</th><th className="px-3 py-2 text-right font-semibold">{t('Paid now')}</th><th className="py-2 pl-3 text-right font-semibold">{t('Still owed')}</th></tr>
              </thead>
              <tbody className="divide-y divide-[#F1EFF5]">
                {receipt.allocations.map((item, index) => <tr key={index}>
                  <td className="min-w-32 break-words py-2.5 pr-3 text-[#2D2638]">{item.description}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[#1E1926]">{formatMoney(item.amount)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums text-[#4E465C]">{formatMoney(item.balanceAfter)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>}
        <dl className="ml-auto w-full max-w-sm space-y-2 text-sm">
          {totals.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-[#4E465C]">{label}</dt><dd className="tabular-nums text-[#1E1926]">{formatMoney(value)}</dd></div>)}
          <div className="flex justify-between gap-4 border-t border-[#401457] pt-2 font-bold"><dt className="text-[#1E1926]">{t('Balance after this payment')}</dt><dd className="tabular-nums text-[#1E1926]">{formatMoney(receipt.balanceAfter)}</dd></div>
          {receipt.balanceToday !== receipt.balanceAfter && <div className="flex justify-between gap-4 text-xs"><dt className="text-[#766E84]">{t`Balance on ${day(today)}`}</dt><dd className="tabular-nums text-[#766E84]">{formatMoney(receipt.balanceToday)}</dd></div>}
        </dl>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[#ECE9F1] bg-[#FAF9FC] p-6">
        <div className="text-sm">
          <p className="font-bold text-[#401457]">{t('Thank you for your payment.')}</p>
          <p className="mt-0.5 text-xs text-[#766E84]">{paused ? t('Receipt link sharing is turned off.') : t`This link works until ${day(until)}.`}</p>
        </div>
        {token && <PrimaryButton onClick={() => downloadFile(`/public/receipts/${token}/pdf`)}><Download size={15} aria-hidden="true" />{t('Download PDF')}</PrimaryButton>}
      </footer>
    </article>
  );
}
