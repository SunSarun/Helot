import SelectableList, { RowCheck } from '../components/ui/SelectableList';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useLanguage } from '../locales/language';
import { useCrm } from '../context/CrmContext';
import { formatMoney } from '../lib/money';
import { clientsToCollect } from '../lib/receivables';
import InvoiceDue from '../components/ui/InvoiceDue';
import {
  PageHeader,
  PrimaryButton,
  SecondaryButton,
  KpiCard,
  SearchInput,
  FilterSelect,
  StatusBadge,
} from '../components/ui/Primitives';
import DraftInvoices from './DraftInvoices';
import TransferMenu from '../components/transfer/TransferMenu';

const cents = (value) => formatMoney(value / 100);
const amountCell = (value, tone = 'text-[#1E1926]') => (
  <span className={`tabular-nums ${value ? tone : 'text-[#8E869C]'}`}>{value ? cents(value) : '—'}</span>
);

// Two or more open invoices of one company read as one bill: the summed balance, every service
// still owed, and one payment (oldest due first). Each invoice number stays open to view.
function CombinedInvoice({ row }) {
  const { t } = useLanguage();
  const { openModal } = useCrm();
  const lines = row.openInvoices.flatMap((invoice) => invoice.lines.filter((line) => line.balance > 0).map((line) => ({ ...line, invoiceId: invoice.id })));
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">{t('Open invoices')}</p>
      <div className="rounded-xl border border-[#ECE9F1] bg-white px-3.5 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-[#1E1926]">{t`Combined invoice · ${row.openInvoices.length} invoices`}</p>
            <span className="text-[11px]"><InvoiceDue invoice={row.openInvoices[0]} /></span>
          </div>
          <div className="flex items-center gap-3">
            <span className="tabular-nums font-bold text-[#1E1926]">{cents(row.balanceCents)}</span>
            <button type="button" onClick={() => openModal('recordClientPayment', { clientId: row.clientId })}
              className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer">{t('Record payment')}</button>
          </div>
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#766E84]">
          {row.openInvoices.map((invoice) => (
            <button key={invoice.id} type="button" onClick={() => openModal('recordPayment', { invoiceId: invoice.id })}
              className="cursor-pointer hover:text-[#401457] hover:underline">
              {invoice.id} · <span className="tabular-nums">{formatMoney(invoice.balance)}</span>
            </button>
          ))}
        </p>
        <ul aria-label={t('Remaining services')} className="mt-2 space-y-1 border-t border-[#F1EFF5] pt-2 text-xs text-[#766E84]">
          {lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">{line.description}</span>
              <span className="shrink-0 tabular-nums">{formatMoney(line.balance)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// Accounts receivable by client: only clients with an open balance or completed services
// that still need a bill. Due shows the earliest open invoice's date and day count.
function ClientsToCollect({ rows }) {
  const { t } = useLanguage();
  const { openModal } = useCrm();
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const totals = rows.reduce((sum, row) => {
    sum.unbilled += row.unbilledCents;
    sum.balance += row.balanceCents;
    return sum;
  }, { unbilled: 0, balance: 0 });

  if (!rows.length) {
    return <p className="px-6 py-12 text-center text-sm text-[#766E84]">{t('No client needs to pay right now. Completed services and unpaid invoices appear here.')}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left sm:min-w-[680px]">
        <thead>
          <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">
            <th className="py-3.5 pl-4 pr-3 sm:pl-6">{t('Client')}</th>
            <th className="hidden sm:table-cell px-3 py-3.5 text-right">{t('Ready to bill')}</th>
            <th className="hidden sm:table-cell px-3 py-3.5">{t('Due')}</th>
            <th className="py-3.5 pl-2 pr-4 text-right sm:px-3">{t('Balance due')}</th>
            <th className="hidden sm:table-cell py-3.5 pl-3 pr-6 text-right">{t('Action')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F1EFF5] text-[13px]">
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
                <tr className="hover:bg-[#FAF9FC]">
                  <td className="py-3.5 pl-4 pr-3 sm:pl-6">
                    <button type="button" onClick={() => toggle(row.clientId)} aria-expanded={expanded}
                      className="flex items-center gap-1.5 text-left font-semibold text-[#1E1926] cursor-pointer">
                      {expanded ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                      {row.clientName}
                    </button>
                    <p className="ml-[21px] text-[11px] text-[#8E869C]">
                      {[row.openInvoices.length && t`${row.openInvoices.length} open invoices`, row.unbilled.length && t`${row.unbilled.length} services to bill`].filter(Boolean).join(' · ')}
                    </p>
                    {/* Phones fold the ready-to-bill and due columns into the client cell. */}
                    <div className="ml-[21px] mt-1 space-y-0.5 text-[11px] sm:hidden">
                      {row.openInvoices[0] && <InvoiceDue invoice={row.openInvoices[0]} />}
                      {row.unbilledCents > 0 && <p className="text-[#4F2170]">{t('Ready to bill')} · <span className="font-semibold tabular-nums">{cents(row.unbilledCents)}</span></p>}
                    </div>
                    <div className="ml-[21px] mt-2 flex flex-wrap gap-2 sm:hidden">{actions}</div>
                  </td>
                  <td className="hidden sm:table-cell px-3 py-3.5 text-right">{amountCell(row.unbilledCents, 'text-[#4F2170] font-semibold')}</td>
                  <td className="hidden sm:table-cell whitespace-nowrap px-3 py-3.5"><InvoiceDue invoice={row.openInvoices[0]} /></td>
                  <td className="py-3.5 pl-2 pr-4 text-right align-top font-bold sm:px-3 sm:align-middle">{amountCell(row.balanceCents)}</td>
                  <td className="hidden sm:table-cell py-3.5 pl-3 pr-6">
                    <div className="flex justify-end gap-2 whitespace-nowrap">{actions}</div>
                  </td>
                </tr>
                {expanded && (
                  <tr className="bg-[#FAF9FC]">
                    <td colSpan={5} className="px-4 pb-4 pt-1 sm:px-6">
                      <div className="grid gap-4 lg:grid-cols-2">
                        {row.openInvoices.length > 1 && <CombinedInvoice row={row} />}
                        {single && (
                          <div>
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">{t('Open invoices')}</p>
                            <ul className="divide-y divide-[#F1EFF5] rounded-xl border border-[#ECE9F1] bg-white">
                              {row.openInvoices.map((invoice) => (
                                <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#1E1926]">{invoice.id} <span className="font-normal text-[#766E84]">· {t(invoice.status)}</span></p>
                                    <span className="text-[11px]"><InvoiceDue invoice={invoice} /></span>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="tabular-nums font-semibold text-[#1E1926]">{formatMoney(invoice.balance)}</span>
                                    <button type="button" onClick={() => openModal('recordPayment', { invoiceId: invoice.id })}
                                      className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer">{t('Record payment')}</button>
                                  </div>
                                  <ul aria-label={t('Remaining services')} className="w-full space-y-1 border-t border-[#F1EFF5] pt-2 text-xs text-[#766E84]">
                                    {invoice.lines.filter((line) => line.balance > 0).map((line) => <li key={line.id} className="flex justify-between gap-3"><span className="min-w-0 break-words">{line.description}</span><span className="shrink-0 tabular-nums">{formatMoney(line.balance)}</span></li>)}
                                  </ul>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {row.unbilled.length > 0 && (
                          <div>
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">{t('Completed services not billed yet')}</p>
                            <ul className="divide-y divide-[#F1EFF5] rounded-xl border border-[#ECE9F1] bg-white">
                              {row.unbilled.map((service) => (
                                <li key={service.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[#1E1926]">{t(service.serviceName)}</p>
                                    <p className="text-[11px] text-[#766E84]">{t`Completed ${service.completedDate}`}</p>
                                  </div>
                                  <span className="tabular-nums text-[#4F2170]">{service.fee ? formatMoney(service.fee) : t('Amount needed')}</span>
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
          <tr className="border-t-2 border-[#ECE9F1] text-[13px] font-bold">
            <td />
            <td className="py-3.5 pl-4 pr-3 text-[#1E1926] sm:pl-6">{t('Total')}</td>
            <td className="hidden sm:table-cell px-3 py-3.5 text-right">{amountCell(totals.unbilled, 'text-[#4F2170]')}</td>
            <td className="hidden sm:table-cell" />
            <td className="py-3.5 pl-2 pr-4 text-right sm:px-3">{amountCell(totals.balance)}</td>
            <td className="hidden sm:table-cell" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function InvoiceList({ invoices }) {
  const { t, formatDate } = useLanguage();
  const { openModal } = useCrm();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const matchesSearch = !q || [inv.id, inv.clientName, inv.serviceName].some((value) => value.toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'ALL' || (statusFilter === 'Overdue' ? inv.isOverdue : inv.status === statusFilter);
      return matchesSearch && matchesStatus;
    });
  }, [invoices, search, statusFilter]);

  return (
    <>
      <div className="flex flex-col gap-2.5 border-b border-[#F1EFF5] px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
        <SearchInput value={search} onChange={setSearch} placeholder={t('Search invoice or client')} className="sm:w-56" />
        <FilterSelect value={statusFilter} onChange={setStatusFilter} className="sm:w-36" options={[
          { value: 'ALL', label: 'All statuses' },
          { value: 'Paid', label: 'Paid' },
          { value: 'Partial', label: 'Partial' },
          { value: 'Unpaid', label: 'Unpaid' },
          { value: 'Overdue', label: 'Overdue' },
        ]} />
      </div>
      <SelectableList rows={filtered} kind="billing" describe={r => r.id + ' · ' + r.clientName + ' · ' + t(r.status)}>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold uppercase tracking-wider text-[#8E869C]">
                <th scope="col" className="w-9" aria-label={t('Select')} />
                <th className="py-3.5 pl-4 pr-3 sm:px-6">{t('Invoice')}</th>
                <th className="hidden md:table-cell px-4 py-3.5">{t('Client')}</th>
                <th className="hidden xl:table-cell px-4 py-3.5">{t('Issued')}</th>
                <th className="hidden sm:table-cell px-4 py-3.5">{t('Due')}</th>
                <th className="hidden lg:table-cell px-4 py-3.5 text-right">{t('Total')}</th>
                <th className="px-2 py-3.5 text-right sm:px-4">{t('Balance')}</th>
                <th className="hidden sm:table-cell px-4 py-3.5">{t('Status')}</th>
                <th className="py-3.5 pl-2 pr-4 text-right sm:px-6">{t('Action')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFF5]">
              {filtered.map((inv) => (
                <tr key={inv.id} onClick={() => openModal('recordPayment', { invoiceId: inv.id })} className="cursor-pointer transition-colors hover:bg-[#FAF9FC]">
                  <td className="w-9 pl-4"><RowCheck row={inv} /></td>
                  <td className="py-4 pl-4 pr-3 sm:px-6">
                    <p className="whitespace-nowrap text-sm font-semibold text-[#1E1926]">{inv.id}</p>
                    <p className="text-[12.5px] font-medium text-[#2D2638] md:hidden">{inv.clientName}</p>
                    <p className="text-[11px] sm:hidden"><InvoiceDue invoice={inv} /></p>
                    <div className="mt-1 flex flex-wrap items-center gap-1 sm:hidden"><StatusBadge label={inv.status} />{inv.isOverdue && <StatusBadge label="Overdue" />}</div>
                  </td>
                  <td className="hidden md:table-cell px-4 py-4">
                    <p className="text-[13.5px] font-medium text-[#2D2638]">{inv.clientName}</p>
                    <p className="text-[11px] text-[#8E869C]">{inv.lines.length > 1 ? t`${inv.lines.length} lines` : t(inv.serviceName)}</p>
                  </td>
                  <td className="hidden xl:table-cell whitespace-nowrap px-4 py-4 text-[13px] text-[#5A5268]">{formatDate(inv.issuedFullDate, false, inv.issuedDate)}</td>
                  <td className="hidden sm:table-cell whitespace-nowrap px-4 py-4 text-[13px]"><InvoiceDue invoice={inv} /></td>
                  <td className="hidden lg:table-cell px-4 py-4 text-right text-[13.5px] font-medium tabular-nums text-[#1E1926]">{formatMoney(inv.total)}</td>
                  <td className="px-2 py-4 text-right text-[13.5px] font-semibold tabular-nums text-[#1E1926] sm:px-4">{formatMoney(inv.balance)}</td>
                  <td className="hidden sm:table-cell px-4 py-4">
                    <div className="flex flex-wrap items-center gap-1"><StatusBadge label={inv.status} />{inv.isOverdue && <StatusBadge label="Overdue" />}</div>
                  </td>
                  <td className="py-4 pl-2 pr-4 text-right sm:px-6" onClick={(event) => event.stopPropagation()}>
                    <button type="button" onClick={() => openModal('recordPayment', { invoiceId: inv.id })}
                      className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer">
                      {inv.balance > 0 ? t('Record payment') : t('Receipt')}
                    </button>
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

export default function BillingPage() {
  const { t } = useLanguage();
  const { invoices, unbilledServices, openModal, activeRole } = useCrm();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('collect');
  const linkedInvoice = invoices.find(({ id }) => id === params.get('record'));
  const billClient = params.get('bill');
  useEffect(() => {
    if (linkedInvoice) {
      openModal('recordPayment', { invoiceId: linkedInvoice.id });
      setParams({}, { replace: true });
    } else if (billClient) {
      openModal('createInvoice', { clientId: billClient });
      setParams({}, { replace: true });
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

  const tabClass = (id) => `whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
    tab === id ? 'bg-white text-[#1E1926] shadow-xs' : 'text-[#766E84] hover:text-[#1E1926]'}`;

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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard code="R" iconBg="bg-[#F3ECF8]" iconText="text-[#4F2170]" label={t('Ready to bill')} value={cents(kpis.readyCents)}
          subtext={t`${unbilledServices.length} completed services · ${kpis.readyClients} clients`} subtextColor="text-[#4F2170]" />
        <KpiCard code="O" iconBg="bg-[#FDF4E3]" iconText="text-[#9A6314]" label={t('Outstanding')} value={cents(kpis.outstandingCents)}
          subtext={t`${kpis.openCount} open invoices`} subtextColor="text-[#9A6314]" />
        <KpiCard code="O" iconBg="bg-[#FCE9ED]" iconText="text-[#A42843]" label={t('Overdue amount')} value={cents(kpis.overdueCents)}
          subtext={t`${kpis.overdueCount} invoices overdue`} subtextColor="text-[#A42843]" />
        <KpiCard code="P" iconBg="bg-[#E6F4F2]" iconText="text-[#0F6B66]" label={t('Paid')} value={cents(kpis.paidCents)}
          subtext={t`${kpis.collectedPct}% collected`} subtextColor="text-[#0F6B66]" />
      </div>

      <DraftInvoices openId={params.get('draft') || ''} onOpened={() => params.has('draft') && setParams({}, { replace: true })} />

      <div className="overflow-hidden rounded-2xl border border-[#ECE9F1] bg-white shadow-[0_1px_2px_rgba(25,12,42,0.03)]">
        <div className="flex flex-col justify-between gap-3 border-b border-[#F1EFF5] px-6 py-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-[17px] font-bold text-[#1E1926]">{tab === 'collect' ? t('Clients to collect') : t('Invoices')}</h2>
            <p className="mt-0.5 text-xs text-[#766E84]">
              {tab === 'collect'
                ? t('Only clients with an unpaid balance or completed services to bill. Due shows the earliest unpaid invoice date and its day count.')
                : t('Every issued invoice with its payments.')}
            </p>
          </div>
          <div role="tablist" aria-label={t('Billing views')} className="flex w-fit shrink-0 items-center gap-1 rounded-xl bg-[#F1EFF5] p-1">
            <button type="button" role="tab" aria-selected={tab === 'collect'} className={tabClass('collect')} onClick={() => setTab('collect')}>
              {t`Clients to collect (${rows.length})`}
            </button>
            <button type="button" role="tab" aria-selected={tab === 'all'} className={tabClass('all')} onClick={() => setTab('all')}>
              {t('All invoices')}
            </button>
          </div>
        </div>
        {tab === 'collect' ? <ClientsToCollect rows={rows} /> : <InvoiceList invoices={invoices} />}
      </div>
    </div>
  );
}
