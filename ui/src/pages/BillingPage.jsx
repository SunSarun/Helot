import SelectableList, { RowCheck, SelectAllCheck } from '../components/ui/SelectableList';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AlarmClock, BadgeCheck, ChevronDown, ChevronRight, FileClock, Wallet } from 'lucide-react';
import { useLanguage } from '../locales/language';
import { useCrm } from '../context/CrmContext';
import { formatMoney } from '../lib/money';
import { dateKey } from '../lib/dates';
import { clientsToCollect } from '../lib/receivables';
import { invoiceDocument, receiptDocument, receiptRows } from '../lib/billingDocuments';
import { ShareLinkButton, StaffDocumentActions } from '../components/billing/DocumentActions';
import DocumentTools from '../components/billing/DocumentTools';
import InvoiceDue from '../components/ui/InvoiceDue';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  KpiRow,
  StatusBadge,
  Card,
  CardHeader,
  SegmentedTabs,
} from '../components/ui/Primitives';
import FilterBar from '../components/ui/FilterBar';
import { useListFilters, withoutParams } from '../lib/useListFilters';
import { collectFilters, invoiceFilters, receiptFilters } from '../lib/listFilters';
import DraftInvoices from './DraftInvoices';
import TransferMenu from '../components/transfer/TransferMenu';

const cents = (value) => formatMoney(value / 100);
const amountCell = (value, tone = 'text-ink') => (
  <span className={`tabular-nums ${value ? tone : 'text-faint'}`}>{value ? cents(value) : '—'}</span>
);

// A client's open invoices, each with what is still owed and its own payment, PDF and share link.
// Two or more can also be paid together; the payment window lets people choose which.
function OpenInvoices({ row }) {
  const { t } = useLanguage();
  const { openModal } = useCrm();
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{t('Open invoices')}</p>
      <ul className="divide-y divide-line-soft rounded-xl border border-line bg-surface">
        {row.openInvoices.map((invoice) => (
          <li key={invoice.id} className="space-y-2 px-3.5 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <button type="button" onClick={() => openModal('recordPayment', { invoiceId: invoice.id })}
                  className="font-semibold text-ink hover:text-brand-text hover:underline cursor-pointer">{invoice.id}</button>
                <span className="text-muted"> · {t(invoice.status)}</span>
                <p className="text-[11px]"><InvoiceDue invoice={invoice} /></p>
              </div>
              <span className="tabular-nums font-semibold text-ink">{formatMoney(invoice.balance)}</span>
            </div>
            <ul aria-label={t('Remaining services')} className="space-y-1 text-xs text-muted">
              {invoice.lines.filter((line) => line.balance > 0).map((line) => (
                <li key={line.id} className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{line.description}</span>
                  <span className="shrink-0 tabular-nums">{formatMoney(line.balance)}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <SecondaryButton className="px-3! py-1.5! text-xs!" aria-label={t`Record payment for ${invoice.id}`}
                onClick={() => openModal('recordPayment', { invoiceId: invoice.id })}>{t('Record payment')}</SecondaryButton>
              <ShareLinkButton compact kind="invoice" basePath={`/invoices/${invoice.id}/document`} number={invoice.id} />
            </div>
          </li>
        ))}
        {row.openInvoices.length > 1 && (
          <li className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl bg-inset px-3.5 py-3">
            <span className="text-ink">{t`${row.openInvoices.length} open invoices`} · <span className="font-bold tabular-nums">{cents(row.balanceCents)}</span></span>
            <button type="button" onClick={() => openModal('recordClientPayment', { clientId: row.clientId })}
              className="text-xs font-semibold text-brand-text hover:underline cursor-pointer">{t('Choose invoices to pay together')}</button>
          </li>
        )}
      </ul>
    </div>
  );
}

// Accounts receivable by client: only clients with an open balance or completed services
// that still need a bill. Due shows the earliest open invoice's date and day count.
function ClientsToCollect({ rows: all }) {
  const { t } = useLanguage();
  const { openModal } = useCrm();
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const list = useListFilters(collectFilters());
  const rows = all.filter((row) => list.matches(row, [row.clientName, ...row.openInvoices.map((invoice) => invoice.id)]));
  const totals = rows.reduce((sum, row) => {
    sum.unbilled += row.unbilledCents;
    sum.balance += row.balanceCents;
    return sum;
  }, { unbilled: 0, balance: 0 });

  if (!all.length) {
    return <p className="border-t border-line px-6 py-12 text-center text-sm text-muted">{t('No client needs to pay right now. Completed services and unpaid invoices appear here.')}</p>;
  }
  return (
    <>
      <FilterBar list={list} placeholder="Search invoice or client" summary={t`${rows.length} clients`} className="border-t" />
      <div className="overflow-x-auto">
        <table className="data-table sm:min-w-[680px]">
          <thead>
            <tr>
              <th scope="col">{t('Client')}</th>
              <th scope="col" className="cell-num hidden sm:table-cell">{t('Ready to bill')}</th>
              <th scope="col" className="hidden sm:table-cell">{t('Due')}</th>
              <th scope="col" className="cell-num">{t('Balance due')}</th>
              <th scope="col" className="cell-actions hidden sm:table-cell"><span className="sr-only">{t('Actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={5} className="py-12 text-center text-sm text-muted">{t('No clients match your search or filters.')}</td></tr>
            )}
            {rows.map((row) => {
              const expanded = open.has(row.clientId);
              const single = row.openInvoices.length === 1 ? row.openInvoices[0] : null;
              const actions = <>
                {row.unbilled.length > 0 && (
                  <PrimaryButton className="px-3! py-1.5! text-xs!" onClick={() => openModal('createInvoice', { clientId: row.clientId })}>{t('Create bill')}</PrimaryButton>
                )}
                {row.openInvoices.length > 0 && (
                  <SecondaryButton className="px-3! py-1.5! text-xs!" onClick={() => (single ? openModal('recordPayment', { invoiceId: single.id }) : openModal('recordClientPayment', { clientId: row.clientId }))}>
                    {t('Record payment')}
                  </SecondaryButton>
                )}
              </>;
              return (
                <Fragment key={row.clientId}>
                  <tr>
                    <td>
                      <button type="button" onClick={() => toggle(row.clientId)} aria-expanded={expanded}
                        className="flex items-center gap-1.5 text-left font-semibold text-ink cursor-pointer">
                        {expanded ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                        {row.clientName}
                      </button>
                      <p className="ml-[21px] text-xs text-muted">
                        {[row.openInvoices.length && t`${row.openInvoices.length} open invoices`, row.unbilled.length && t`${row.unbilled.length} services to bill`].filter(Boolean).join(' · ')}
                      </p>
                      {/* Phones fold the ready-to-bill and due columns into the client cell. */}
                      <div className="ml-[21px] mt-1 space-y-0.5 text-[11px] sm:hidden">
                        {row.openInvoices[0] && <InvoiceDue invoice={row.openInvoices[0]} />}
                        {row.unbilledCents > 0 && <p className="text-brand-text">{t('Ready to bill')} · <span className="font-semibold tabular-nums">{cents(row.unbilledCents)}</span></p>}
                      </div>
                      <div className="ml-[21px] mt-2 flex flex-wrap gap-2 sm:hidden">{actions}</div>
                    </td>
                    <td className="cell-num hidden sm:table-cell">{amountCell(row.unbilledCents, 'text-brand-text font-semibold')}</td>
                    <td className="hidden sm:table-cell whitespace-nowrap"><InvoiceDue invoice={row.openInvoices[0]} /></td>
                    <td className="cell-num align-top font-semibold sm:align-middle">{amountCell(row.balanceCents)}</td>
                    <td className="cell-actions hidden sm:table-cell">
                      <div className="flex justify-end gap-2 whitespace-nowrap">{actions}</div>
                    </td>
                  </tr>
                  {expanded && (
                    <tr className="bg-inset">
                      <td colSpan={5} className="pb-4 pt-1">
                        <div className="grid gap-4 lg:grid-cols-2">
                          {row.openInvoices.length > 0 && <OpenInvoices row={row} />}
                          {row.unbilled.length > 0 && (
                            <div>
                              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-faint">{t('Completed services not billed yet')}</p>
                              <ul className="divide-y divide-line-soft rounded-xl border border-line bg-surface">
                                {row.unbilled.map((service) => (
                                  <li key={service.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                                    <div className="min-w-0">
                                      <p className="font-semibold text-ink">{t(service.serviceName)}</p>
                                      <p className="text-[11px] text-muted">{t`Completed ${service.completedDate}`}</p>
                                    </div>
                                    <span className="tabular-nums text-brand-text">{service.fee ? formatMoney(service.fee) : t('Amount needed')}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="text-left">{t('Total')}</th>
              <td className="cell-num hidden sm:table-cell">{amountCell(totals.unbilled, 'text-brand-text')}</td>
              <td className="hidden sm:table-cell" />
              <td className="cell-num">{amountCell(totals.balance)}</td>
              <td className="hidden sm:table-cell" />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}

function InvoiceList({ invoices }) {
  const { t, formatDate } = useLanguage();
  const { openModal } = useCrm();
  const list = useListFilters(invoiceFilters(invoices));
  const filtered = invoices
    .filter((inv) => list.matches(inv, [inv.id, inv.clientName, inv.serviceName]))
    // Newest bills first.
    .sort((left, right) => (dateKey(right.issuedFullDate) || '').localeCompare(dateKey(left.issuedFullDate) || '') || right.id.localeCompare(left.id));

  return (
    <>
      <FilterBar list={list} placeholder="Search invoice or client" summary={t`${filtered.length} invoices`} className="border-t" />
      <SelectableList rows={filtered} kind="billing" describe={r => r.id + ' · ' + r.clientName + ' · ' + t(r.status)}
        tools={(selected) => <DocumentTools documents={selected.map(invoiceDocument)} />}>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col" className="cell-check"><SelectAllCheck /></th>
                <th scope="col">{t('Invoice')}</th>
                <th scope="col" className="hidden md:table-cell">{t('Client')}</th>
                <th scope="col" className="hidden xl:table-cell">{t('Issued')}</th>
                <th scope="col" className="hidden sm:table-cell">{t('Due')}</th>
                <th scope="col" className="cell-num hidden lg:table-cell">{t('Total')}</th>
                <th scope="col" className="cell-num">{t('Balance')}</th>
                <th scope="col" className="hidden sm:table-cell">{t('Status')}</th>
                <th scope="col" className="cell-actions"><span className="sr-only">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td colSpan={9} className="py-12 text-center text-sm text-muted">{t('No invoices match your search.')}</td></tr>
              )}
              {filtered.map((inv) => (
                <tr key={inv.id} onClick={() => openModal('recordPayment', { invoiceId: inv.id })} className="cursor-pointer">
                  <td className="cell-check"><RowCheck row={inv} /></td>
                  <td>
                    <p className="whitespace-nowrap text-sm font-semibold text-ink">{inv.id}</p>
                    <p className="text-[12.5px] font-medium text-ink md:hidden">{inv.clientName}</p>
                    <p className="text-[11px] sm:hidden"><InvoiceDue invoice={inv} /></p>
                    <div className="mt-1 flex flex-wrap items-center gap-1 sm:hidden"><StatusBadge label={inv.status} />{inv.isOverdue && <StatusBadge label="Overdue" />}</div>
                  </td>
                  <td className="hidden md:table-cell">
                    <p className="font-medium text-ink">{inv.clientName}</p>
                    <p className="text-xs text-muted">{inv.lines.length > 1 ? t`${inv.lines.length} lines` : t(inv.serviceName)}</p>
                  </td>
                  <td className="hidden xl:table-cell whitespace-nowrap tabular-nums">{formatDate(inv.issuedFullDate, false, inv.issuedDate)}</td>
                  <td className="hidden sm:table-cell whitespace-nowrap"><InvoiceDue invoice={inv} /></td>
                  <td className="cell-num hidden lg:table-cell">{formatMoney(inv.total)}</td>
                  <td className="cell-num font-semibold text-ink">{formatMoney(inv.balance)}</td>
                  <td className="hidden sm:table-cell">
                    <div className="flex flex-wrap items-center gap-1"><StatusBadge label={inv.status} />{inv.isOverdue && <StatusBadge label="Overdue" />}</div>
                  </td>
                  <td className="cell-actions" onClick={(event) => event.stopPropagation()}>
                    <button type="button" onClick={() => openModal('recordPayment', { invoiceId: inv.id })}
                      className="rounded-lg px-2 py-1 text-sm font-semibold text-brand-text hover:bg-brand-softer cursor-pointer">
                      {inv.balance > 0 ? t('Record payment') : t('Receipt')}
                    </button>
                    <ShareLinkButton iconOnly kind="invoice" basePath={`/invoices/${inv.id}/document`} number={inv.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SelectableList>
    </>
  );
}

// Every recorded payment's receipt, newest first: open its invoice, or download, sign or share the receipt.
function ReceiptList({ invoices }) {
  const { t, formatDate } = useLanguage();
  const { openModal } = useCrm();
  const all = receiptRows(invoices);
  const list = useListFilters(receiptFilters(all));
  const receipts = all
    .filter((row) => list.matches(row, [row.payment.receiptNumber, row.invoice.id, row.invoice.clientName, row.payment.reference]));

  return (
    <>
      <FilterBar list={list} placeholder="Search receipt, invoice or client" summary={t`${receipts.length} receipts`} className="border-t" />
      <SelectableList rows={receipts} kind="receipts"
        describe={({ invoice, payment }) => `${payment.receiptNumber} · ${invoice.clientName} · ${formatMoney(payment.amount)}`}
        tools={(selected) => <DocumentTools documents={selected.map(({ invoice, payment }) => receiptDocument(invoice, payment))} />}>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col" className="cell-check"><SelectAllCheck /></th>
                <th scope="col">{t('Receipt')}</th>
                <th scope="col" className="hidden md:table-cell">{t('Client')}</th>
                <th scope="col" className="hidden sm:table-cell">{t('Paid on')}</th>
                <th scope="col" className="hidden lg:table-cell">{t('Method')}</th>
                <th scope="col" className="cell-num">{t('Amount')}</th>
                <th scope="col" className="cell-actions"><span className="sr-only">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {receipts.length === 0 && (
                <tr><td colSpan={7} className="py-12 text-center text-sm text-muted">{t(list.active ? 'No receipts match your search.' : 'Receipts appear here after a payment is recorded.')}</td></tr>
              )}
              {receipts.map((row) => {
                const { id, invoice, payment } = row;
                return (
                  <tr key={id} onClick={() => openModal('recordPayment', { invoiceId: invoice.id })} className="cursor-pointer">
                    <td className="cell-check"><RowCheck row={row} /></td>
                    <td>
                      <p title={payment.receiptNumber} className="max-w-28 truncate text-sm font-semibold text-ink sm:max-w-44">{payment.receiptNumber}</p>
                      <p className="text-xs text-muted">{invoice.id}<span className="sm:hidden"> · {formatDate(payment.date)}</span></p>
                      <p className="text-[12.5px] font-medium text-ink md:hidden">{invoice.clientName}</p>
                      {payment.isPreview && <p className="text-xs text-warning">{t('Preview payment — no money charged')}</p>}
                    </td>
                    <td className="hidden font-medium text-ink md:table-cell">{invoice.clientName}</td>
                    <td className="hidden whitespace-nowrap tabular-nums sm:table-cell">{formatDate(payment.date)}</td>
                    <td className="hidden lg:table-cell">{t(payment.method)}</td>
                    <td className="cell-num font-semibold text-ink">{formatMoney(payment.amount)}</td>
                    <td className="cell-actions" onClick={(event) => event.stopPropagation()}>
                      <StaffDocumentActions iconOnly document={receiptDocument(invoice, payment)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SelectableList>
    </>
  );
}

const TABS = {
  collect: ['Clients to collect', 'Only clients with an unpaid balance or completed services to bill. Due shows the earliest unpaid invoice date and its day count.'],
  all: ['Invoices', 'Every issued invoice with its payments.'],
  receipts: ['Receipts', 'One receipt for every payment recorded. Select receipts to download, sign or share them.'],
};

export default function BillingPage() {
  const { t } = useLanguage();
  const { invoices, unbilledServices, openModal, activeRole } = useCrm();
  const [params, setParams] = useSearchParams();
  // Each view has its own filters, so changing the view starts without any.
  const tab = Object.hasOwn(TABS, params.get('tab')) ? params.get('tab') : 'collect';
  const setTab = (value) => setParams(value === 'collect' ? {} : { tab: value }, { replace: true });
  const linkedInvoice = invoices.find(({ id }) => id === params.get('record'));
  const billClient = params.get('bill');
  useEffect(() => {
    if (linkedInvoice) {
      openModal('recordPayment', { invoiceId: linkedInvoice.id });
      setParams(withoutParams('record', 'bill'), { replace: true });
    } else if (billClient) {
      openModal('createInvoice', { clientId: billClient });
      setParams(withoutParams('record', 'bill'), { replace: true });
    }
  }, [linkedInvoice, billClient, openModal, setParams]);

  const rows = useMemo(() => clientsToCollect(invoices, unbilledServices), [invoices, unbilledServices]);
  const kpis = useMemo(() => {
    const sum = (list, pick) => list.reduce((total, item) => total + Math.round(pick(item) * 100), 0);
    const issuedCents = sum(invoices, (item) => item.total);
    const paidCents = sum(invoices, (item) => item.paidAmount);
    const overdue = invoices.filter((item) => item.isOverdue);
    return {
      readyCents: sum(unbilledServices, (item) => item.fee),
      readyClients: new Set(unbilledServices.map((item) => item.clientId)).size,
      outstandingCents: sum(invoices, (item) => item.balance),
      openCount: invoices.filter((item) => item.balance > 0).length,
      overdueCents: sum(overdue, (item) => item.balance),
      overdueCount: overdue.length,
      paidCents,
      collectedPct: issuedCents ? Math.round((paidCents / issuedCents) * 100) : 0,
    };
  }, [invoices, unbilledServices]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('Billing')}
        subtitle={t('Bill finished work, record payments, and see what clients owe.')}
        actions={(
          <>
            <TransferMenu kind="billing" data={invoices} note={t('Exports every issued invoice and payment you can see.')}
              canExport={Boolean(activeRole.permissions.reportsExport)} />
            <PrimaryButton onClick={() => openModal('createInvoice')}>{t('Create bill')}</PrimaryButton>
          </>
        )}
      />

      <KpiRow>
        <KpiCard icon={FileClock} label={t('Ready to bill')} value={cents(kpis.readyCents)}
          subtext={unbilledServices.length ? t`${unbilledServices.length} completed services · ${kpis.readyClients} clients` : t('Nothing to bill yet')}
          subtextColor={unbilledServices.length ? 'text-brand-text' : 'text-muted'} />
        <KpiCard icon={Wallet} iconBg="bg-warning-soft" iconText="text-warning" label={t('Outstanding')} value={cents(kpis.outstandingCents)}
          subtext={t`${kpis.openCount} open invoices`} subtextColor="text-warning" />
        <KpiCard icon={AlarmClock} iconBg="bg-danger-soft" iconText="text-danger" label={t('Overdue amount')} value={cents(kpis.overdueCents)}
          subtext={t`${kpis.overdueCount} invoices overdue`} subtextColor="text-danger" />
        <KpiCard icon={BadgeCheck} iconBg="bg-teal-soft" iconText="text-teal" label={t('Paid')} value={cents(kpis.paidCents)}
          subtext={t`${kpis.collectedPct}% collected`} subtextColor="text-teal" />
      </KpiRow>

      <DraftInvoices openId={params.get('draft') || ''} onOpened={() => params.has('draft') && setParams(withoutParams('draft'), { replace: true })} />

      <Card className="overflow-hidden">
        <CardHeader
          title={t(TABS[tab][0])}
          description={t(TABS[tab][1])}
          actions={<SegmentedTabs label={t('Billing views')} value={tab} onChange={setTab} options={[
            { value: 'collect', label: t`Clients to collect (${rows.length})` },
            { value: 'all', label: t('All invoices') },
            { value: 'receipts', label: t('Receipts') },
          ]} />}
        />
        {tab === 'collect' && <ClientsToCollect rows={rows} />}
        {tab === 'all' && <InvoiceList invoices={invoices} />}
        {tab === 'receipts' && <ReceiptList invoices={invoices} />}
      </Card>
    </div>
  );
}
