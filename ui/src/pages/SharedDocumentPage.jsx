import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { CircleAlert, Download, FileText } from 'lucide-react';
import companyLogo from '../assets/logo.webp';
import { useLanguage } from '../locales/language';
import { requestWorkspace } from '../lib/workspaceApi';
import { downloadFile, looksLikeImage, MAX_PREVIEW_BYTES } from '../lib/crmFiles';
import { useImage } from '../lib/useImage';
import { formatMoney } from '../lib/money';
import { dateLabel, timestampKey, todayKey } from '../lib/dates';
import { PrimaryButton, SecondaryButton } from '../components/ui/Primitives';

const TOKEN = /^[A-Za-z0-9_-]{32}$/;
const WORDS = {
  invoice: {
    name: 'Invoice', opening: 'Opening invoice…', failed: 'Invoice unavailable',
    gone: 'This invoice link is not available. It may have expired or been turned off.',
  },
  receipt: {
    name: 'Receipt', opening: 'Opening receipt…', failed: 'Receipt unavailable',
    gone: 'This receipt link is not available. It may have expired or been turned off.',
  },
  file: {
    name: 'File', opening: 'Opening file…', failed: 'File unavailable',
    gone: 'This file link is not available. It may have expired or been turned off.',
  },
};
const PAYMENT_TYPES = { Full: 'Full payment', Partial: 'Partial payment' };

// An invoice (/invoice/…), receipt (/receipt/…) or file (/file/…) opened from its share link, without signing
// in. The link works until expiry unless someone who may share it stops it; the server says when it is gone.
export default function SharedDocumentPage({ kind }) {
  const { token } = useParams();
  const { t } = useLanguage();
  const words = WORDS[kind];
  const valid = TOKEN.test(token || '');
  const [state, setState] = useState(() => (valid ? { loading: true } : { error: { message: words.gone, status: 404 } }));
  const [attempt, setAttempt] = useState(0);
  const number = kind === 'file' ? state.data?.file.name : kind === 'invoice' ? state.data?.invoice.id : state.data?.receipt.number;
  const Document = { invoice: Invoice, receipt: Receipt, file: SharedFile }[kind];

  useEffect(() => {
    if (!valid) return undefined;
    const controller = new AbortController();
    requestWorkspace(`/public/${kind}s/${token}`, 'GET', undefined, { signal: controller.signal })
      .then((data) => setState({ data }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        // While checking again, only a link that stopped working replaces the document on screen.
        setState((shown) => (shown.data && error.status !== 404 ? shown : { error }));
      });
    return () => controller.abort();
  }, [kind, token, valid, attempt]);

  // A page left open catches up with new payments when someone comes back to it.
  useEffect(() => {
    const back = () => { if (!document.hidden) setAttempt((count) => count + 1); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);

  useEffect(() => {
    const previous = document.title;
    document.title = `${[t(words.name), number].filter(Boolean).join(' ')} | Shalom Solution`;
    return () => { document.title = previous; };
  }, [number, words, t]);

  const retry = () => { setState({ loading: true }); setAttempt((count) => count + 1); };

  return (
    <main className="min-h-screen px-4 py-8 sm:py-12">
      <meta name="robots" content="noindex, nofollow" />
      <div className="mx-auto w-full max-w-2xl">
        {state.loading && <p role="status" className="py-16 text-center text-sm text-muted">{t(words.opening)}</p>}
        {state.error && (
          <section className="rounded-2xl border border-line bg-surface p-8 text-center" aria-labelledby="shared-error">
            <img src={companyLogo} alt="" width="48" height="48" className="mx-auto h-12 w-12 rounded-lg bg-surface object-contain p-1" />
            <CircleAlert size={22} className="mx-auto mt-5 text-danger" aria-hidden="true" />
            <h1 id="shared-error" className="mt-2 text-lg font-bold text-ink">{t(words.failed)}</h1>
            <p role="alert" className="mt-2 text-sm text-muted">{t(state.error.message)}</p>
            {state.error.status === 404
              ? <p className="mt-2 text-sm text-muted">{t('Ask whoever sent you the link for a new one.')}</p>
              : <SecondaryButton className="mt-5" onClick={retry}>{t('Retry')}</SecondaryButton>}
          </section>
        )}
        {state.data && <Document {...state.data} token={token} />}
      </div>
    </main>
  );
}

function Letterhead({ kind, number, date }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-brand-border p-6">
      <div className="flex items-center gap-3">
        <img src={companyLogo} alt="" width="48" height="48" className="h-12 w-12 rounded-lg bg-surface object-contain p-1" />
        <p className="font-bold text-brand-text">Shalom Solution Co., Ltd</p>
      </div>
      <div className="ml-auto min-w-0 text-right">
        <p className="text-sm font-bold text-brand-text">{kind}</p>
        <h1 id="document-title" className="break-all text-xs font-bold text-ink sm:text-sm">{number}</h1>
        <p className="text-xs text-muted">{date}</p>
      </div>
    </header>
  );
}

function Company({ company }) {
  const { t } = useLanguage();
  return (
    <div className="mt-2 flex items-start gap-3">
      {company.logo && <img src={company.logo} alt="" width="48" height="48" className="h-12 w-12 shrink-0 rounded-lg border border-line bg-surface object-contain p-1" />}
      <div className="min-w-0 text-sm">
        <p className="break-words font-bold text-ink">{company.name}</p>
        {company.code && <p className="text-muted">{t('Client code')} {company.code}</p>}
        {company.taxVatTin && <p className="text-muted">{t('VAT TIN')} {company.taxVatTin}</p>}
        {company.address && <p className="whitespace-pre-line break-words text-muted">{company.address}</p>}
      </div>
    </div>
  );
}

// The signature on the document's PDF, for one that staff signed. Its picture is dark ink on white.
function Signature({ signature }) {
  const { t, formatDate } = useLanguage();
  if (!signature) return null;
  const signed = timestampKey(signature.at);
  return (
    <section className="border-t border-line p-6" aria-label={t('Signature')}>
      <div className="ml-auto w-full max-w-72 text-sm">
        <div className="rounded-lg bg-white p-2"><img src={signature.image} alt={t`Signature of ${signature.name}`} className="mx-auto max-h-20 w-auto" /></div>
        <div className="mt-2 border-t border-brand-border pt-2 [overflow-wrap:anywhere]">
          <p className="font-bold text-ink">{t`Signed by ${signature.name}`}</p>
          {signature.title && <p className="text-body">{signature.title}</p>}
          <p className="text-body">Shalom Solution Co., Ltd</p>
          <p className="text-xs text-muted">{formatDate(signed, true, dateLabel(signed))}</p>
          {signature.changed && <p className="mt-1 text-xs font-semibold text-warning">{t('Updated after signing. This shows the latest details.')}</p>}
        </div>
      </div>
    </section>
  );
}

// `pdf` is the public PDF's (or file's) path; the preview in Settings has none.
function DocumentFooter({ thanks, expiresAt, paused, pdf, label = 'Download PDF' }) {
  const { t, formatDate } = useLanguage();
  const until = timestampKey(expiresAt);
  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line bg-inset p-6">
      <div className="text-sm">
        <p className="font-bold text-brand-text">{t(thanks)}</p>
        <p className="mt-0.5 text-xs text-muted">{paused ? t('Link sharing is turned off.') : t`This link works until ${formatDate(until, true, dateLabel(until))}.`}</p>
      </div>
      {pdf && <PrimaryButton onClick={() => downloadFile(pdf)}><Download size={15} aria-hidden="true" />{t(label)}</PrimaryButton>}
    </footer>
  );
}

// A file from Files: its name and size, a picture when it is one, and the download.
function SharedFile({ file, expiresAt, token }) {
  const { t, formatDate } = useLanguage();
  const path = `/public/files/${token}/download`;
  const { url } = useImage(looksLikeImage(file.name) && file.bytes <= MAX_PREVIEW_BYTES ? path : '');
  const added = timestampKey(file.createdAt);
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs" aria-labelledby="document-title">
      <header className="flex items-center gap-3 border-b-2 border-brand-border p-6">
        <img src={companyLogo} alt="" width="48" height="48" className="h-12 w-12 rounded-lg bg-surface object-contain p-1" />
        <p className="font-bold text-brand-text">Shalom Solution Co., Ltd</p>
      </header>
      <div className="p-6 text-center sm:py-10">
        {url ? <img src={url} alt={file.name} className="mx-auto mb-5 max-h-[60vh] w-auto max-w-full rounded-xl object-contain" />
          : <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand-text"><FileText size={26} aria-hidden="true" /></span>}
        <h1 id="document-title" className="text-lg font-bold text-ink [overflow-wrap:anywhere]">{file.name}</h1>
        <p className="mt-1 text-sm text-muted">{file.size} · {t`Added ${formatDate(added, true, dateLabel(added))}`}</p>
      </div>
      <DocumentFooter thanks={t`Shared by ${'Shalom Solution Co., Ltd'}`} expiresAt={expiresAt} pdf={path} label="Download" />
    </article>
  );
}

// The invoice as its PDF shows it, with the payments and balance of today.
export function Invoice({ invoice, company, signature, expiresAt, token, paused }) {
  const { t, formatDate } = useLanguage();
  const paid = invoice.balance <= 0;
  const status = paid ? t('Paid in full') : invoice.isOverdue ? t`Overdue since ${formatDate(invoice.dueFullDate)}`
    : t(invoice.status === 'Partial' ? 'Partly paid' : 'Not paid yet');
  const facts = [
    [t('Invoice total'), formatMoney(invoice.total)],
    [t('Paid'), formatMoney(invoice.paidAmount)],
    [t('Issued'), formatDate(invoice.issuedFullDate)],
    [t('Due'), formatDate(invoice.dueFullDate)],
  ];
  const totals = [
    [t('Subtotal'), invoice.subtotal],
    ...(invoice.vatAmount > 0 ? [[`${t('VAT')} (${invoice.vatRate}%)`, invoice.vatAmount]] : []),
    [t('Total'), invoice.total],
    [t('Paid'), invoice.paidAmount],
  ];

  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs" aria-labelledby="document-title">
      <Letterhead kind={t('Invoice')} number={invoice.id} date={`${t('Issued')} ${formatDate(invoice.issuedFullDate)}`} />

      <section className="grid gap-5 border-b border-line bg-brand-softer p-6 sm:grid-cols-2" aria-label={t('Balance due')}>
        <div>
          <p className="text-xs font-bold text-muted">{t('Balance due')}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-brand-text">{formatMoney(invoice.balance)}</p>
          <p className="text-xs text-muted">{t('US dollars')}</p>
          <p className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${paid ? 'bg-success-soft text-success' : invoice.isOverdue ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'}`}>{status}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1.5 text-sm">
          {facts.map(([label, value]) => <div key={label} className="contents">
            <dt className="text-muted">{label}</dt><dd className="text-right font-semibold tabular-nums text-ink">{value}</dd>
          </div>)}
        </dl>
      </section>

      <section className="grid gap-6 border-b border-line p-6 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-bold text-muted">{t('Billed to')}</h2>
          <Company company={company} />
        </div>
        {!paid && <div className="text-sm">
          <h2 className="text-xs font-bold text-muted">{t('How to pay')}</h2>
          <p className="mt-2 font-bold text-ink">{t('Due')} {formatDate(invoice.dueFullDate)}</p>
          <p className="text-muted">{t`Please quote ${invoice.id} with your payment.`}</p>
        </div>}
      </section>

      <section className="space-y-5 p-6">
        <div>
          <h2 className="text-xs font-bold text-muted">{t('Services')}</h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-brand-border text-xs text-muted">
                <tr>
                  <th className="py-2 pr-3 font-semibold">{t('Service')}</th>
                  <th className="px-3 py-2 text-right font-semibold">{t(invoice.vatAmount > 0 ? 'Amount, VAT included' : 'Amount')}</th>
                  <th className="py-2 pl-3 text-right font-semibold">{t('Still owed')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft">
                {invoice.lines.map((line, index) => <tr key={index}>
                  <td className="min-w-32 break-words py-2.5 pr-3 text-ink">{line.description}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-ink">{formatMoney(line.total)}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums text-body">{formatMoney(line.balance)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>
        </div>
        <dl className="ml-auto w-full max-w-sm space-y-2 text-sm">
          {totals.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-body">{label}</dt><dd className="tabular-nums text-ink">{formatMoney(value)}</dd></div>)}
          <div className="flex justify-between gap-4 border-t border-brand-border pt-2 font-bold"><dt className="text-ink">{t('Balance due')}</dt><dd className="tabular-nums text-ink">{formatMoney(invoice.balance)}</dd></div>
        </dl>
        {invoice.payments.length > 0 && <div>
          <h2 className="text-xs font-bold text-muted">{t('Payments received')}</h2>
          <ul className="mt-2 divide-y divide-line-soft border-t border-brand-border text-sm">
            {invoice.payments.map((item) => <li key={item.receiptNumber} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5">
              <div className="min-w-0">
                <p className="text-ink">{formatDate(item.date)} · {t(item.method)}</p>
                <p className="break-all text-xs text-muted">{item.receiptNumber}</p>
                {item.isPreview && <p className="text-xs text-warning">{t('Preview payment — no money charged')}</p>}
              </div>
              <p className="font-semibold tabular-nums text-ink">{formatMoney(item.amount)}</p>
            </li>)}
          </ul>
        </div>}
      </section>

      <Signature signature={signature} />
      <DocumentFooter thanks="Thank you for your business." expiresAt={expiresAt} paused={paused} pdf={token && `/public/invoices/${token}/pdf`} />
    </article>
  );
}

export function Receipt({ receipt, invoice, company, signature, expiresAt, token, paused }) {
  const { t, formatDate } = useLanguage();
  const day = (key) => formatDate(key, true, dateLabel(key));
  const paidInFull = receipt.balanceAfter <= 0;
  const today = todayKey();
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
    <article className="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs" aria-labelledby="document-title">
      <Letterhead kind={t('Receipt')} number={receipt.number} date={t`Paid ${formatDate(receipt.date)}`} />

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
          <Company company={company} />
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

      <Signature signature={signature} />
      <DocumentFooter thanks="Thank you for your payment." expiresAt={expiresAt} paused={paused} pdf={token && `/public/receipts/${token}/pdf`} />
    </article>
  );
}
