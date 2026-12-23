import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink } from 'lucide-react';
import { useLanguage } from '../../locales/language';
import { copyText } from '../../lib/clipboard';
import { isTelegramApp } from '../../lib/telegramWebApp';
import { useCodeForm } from '../../lib/twoStep';
import { PrimaryButton, SecondaryButton } from '../ui/Primitives';

// Someone reading this on the phone that has the app cannot scan their own screen, so there the key comes first.
const onPhone = () => isTelegramApp() || window.matchMedia('(pointer: coarse)').matches;

export function FormError({ children }) {
  return children ? <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{children}</p> : null;
}

// The code the authenticator app shows or, with `recovery`, one of the recovery codes.
export function CodeField({ recovery = false, label, ...input }) {
  const { t } = useLanguage();
  return (
    <label className="auth-field">
      {t(label || (recovery ? 'Recovery code' : '6-digit code'))}
      <input name="code" className="auth-code" required maxLength={20} spellCheck={false}
        inputMode={recovery ? 'text' : 'numeric'} autoComplete={recovery ? 'off' : 'one-time-code'}
        autoCapitalize={recovery ? 'characters' : undefined} placeholder={recovery ? 'XXXXX-XXXXX' : '000000'} {...input} />
    </label>
  );
}

// Each step of a sign-in page has the page's title (`titleId`); in Settings it is a heading inside the section.
export function StepTitle({ id, title, lead }) {
  const heading = useRef(null);
  // The step before it is gone, so keyboard and screen reader go on from here, and phones scroll up to it.
  useEffect(() => { heading.current?.focus(); }, []);
  if (id) return <><h1 id={id} ref={heading} tabIndex={-1} className="outline-none">{title}</h1><p className="auth-lead">{lead}</p></>;
  return (
    <div>
      <h3 ref={heading} tabIndex={-1} className="text-sm font-semibold outline-none">{title}</h3>
      <p className="mt-1 text-[13px] text-muted">{lead}</p>
    </div>
  );
}

function CopyButton({ text, label }) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <SecondaryButton className="px-3 py-2" onClick={async () => setCopied(await copyText(text, t(label)))}>
      {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      <span aria-live="polite">{t(copied ? 'Copied' : label)}</span>
    </SecondaryButton>
  );
}

// Always dark on white with a white edge, in dark mode too: many scanners need both.
function QrCode({ size, path }) {
  const { t } = useLanguage();
  return (
    <svg role="img" aria-label={t('QR code for your authenticator app')} viewBox={`-4 -4 ${size + 8} ${size + 8}`}
      className="w-full max-w-52 rounded-xl border border-line bg-white" shapeRendering="crispEdges">
      <path d={path} className="fill-black" />
    </svg>
  );
}

function SetupKey({ app, phone }) {
  const { t } = useLanguage();
  return (
    <div className="grid gap-3 rounded-xl border border-line bg-inset p-3.5">
      <dl className="grid gap-2 text-[13px]">
        <div><dt className="text-muted">{t('Account name')}</dt><dd className="font-medium text-ink [overflow-wrap:anywhere]">{app.account}</dd></div>
        <div><dt className="text-muted">{t('Your key')}</dt><dd className="font-mono text-sm text-ink">{app.key.match(/.{1,4}/g).join(' ')}</dd></div>
      </dl>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={app.key} label="Copy key" />
        {phone && !isTelegramApp() && (
          <a href={app.uri} className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm font-semibold text-ink hover:bg-canvas">
            <ExternalLink size={15} aria-hidden="true" />{t('Open the app')}
          </a>
        )}
      </div>
    </div>
  );
}

// Shown once, right after they are made: the CRM keeps only what it needs to recognise them.
export function RecoveryCodes({ codes, account, titleId, onDone }) {
  const { t } = useLanguage();
  const text = codes.join('\n');
  async function download() {
    const { downloadBlob } = await import('../../lib/spreadsheet');
    const file = [`Shalom CRM · ${account}`, t('Recovery codes. Each works once.'), '', ...codes, ''].join('\r\n');
    downloadBlob(new Blob(['\ufeff', file], { type: 'text/plain;charset=utf-8' }), 'shalom-crm-recovery-codes.txt');
  }
  return (
    <div className={titleId ? '' : 'max-w-md space-y-4'}>
      <StepTitle id={titleId} title={t('Save your recovery codes')}
        lead={t('Lost your phone? Sign in with one of these instead. Each works once, and they are shown only now.')} />
      <ul aria-label={t('Recovery codes')} className={`grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border border-line bg-inset p-4 text-center font-mono text-sm text-ink ${titleId ? 'mt-6' : ''}`}>
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ul>
      <div className={`flex flex-wrap gap-2 ${titleId ? 'mt-3' : ''}`}>
        <CopyButton text={text} label="Copy codes" />
        {!isTelegramApp() && (
          <SecondaryButton className="px-3 py-2" onClick={download}><Download size={15} aria-hidden="true" />{t('Download')}</SecondaryButton>
        )}
      </div>
      <PrimaryButton onClick={onDone} className={titleId ? 'auth-submit mt-6 w-full' : ''}>{t('I saved my codes')}</PrimaryButton>
    </div>
  );
}

// Adds an authenticator app to the account, then shows the recovery codes. `app` is what the API sent for it;
// `confirm(code)` sends the first code the app shows and resolves to the recovery codes.
export function AppSetup({ app, confirm, title, lead, titleId, submitLabel, onDone, onCancel, cancelLabel = 'Cancel' }) {
  const { t } = useLanguage();
  const [phone] = useState(onPhone);
  const [codes, setCodes] = useState(null);
  const form = useCodeForm(async ({ code }) => setCodes(await confirm(code)));
  if (codes) return <RecoveryCodes codes={codes} account={app.account} titleId={titleId} onDone={onDone} />;

  const scan = <QrCode {...app.qr} />;
  const type = <SetupKey app={app} phone={phone} />;
  const byKey = t('In the app, tap + and choose “Enter a setup key”. Then paste or type this:');
  const byScan = t('In the app, tap + and scan this code:');
  return (
    <form onSubmit={form.submit} className={titleId ? '' : 'max-w-md space-y-4'}>
      <StepTitle id={titleId} title={title} lead={lead} />
      <ol className={`auth-steps ${titleId ? 'mt-6' : ''}`}>
        <li><p>{t('Install Google Authenticator on your phone. Another authenticator app works too.')}</p></li>
        <li>
          <p>{phone ? byKey : byScan}</p>
          {phone ? type : scan}
          <details>
            <summary className="auth-link cursor-pointer text-[13px]">{t(phone ? 'Is the app on another phone?' : 'Can’t scan it?')}</summary>
            <div className="mt-3 grid gap-3"><p>{phone ? byScan : byKey}</p>{phone ? scan : type}</div>
          </details>
        </li>
        <li><CodeField label="Enter the 6-digit code the app shows" /></li>
      </ol>
      <div className={titleId ? 'mt-6 grid gap-4' : 'space-y-4'}>
        <FormError>{form.error}</FormError>
        <div className={titleId ? '' : 'flex flex-wrap gap-2'}>
          <PrimaryButton type="submit" disabled={form.pending} className={titleId ? 'auth-submit w-full' : ''}>{t(form.pending ? 'Please wait…' : submitLabel)}</PrimaryButton>
          {!titleId && <SecondaryButton onClick={onCancel}>{t(cancelLabel)}</SecondaryButton>}
        </div>
      </div>
      {titleId && <div className="auth-switch"><button type="button" className="auth-link cursor-pointer" onClick={onCancel}>{t(cancelLabel)}</button></div>}
    </form>
  );
}
