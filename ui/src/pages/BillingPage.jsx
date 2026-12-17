import { useLanguage } from '../locales/language';
import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { dateKey, todayKey } from '../lib/dates';
import { useCrm } from '../context/CrmContext';
import {
  PageHeader,
  PrimaryButton,
  KpiCard,
  SearchInput,
  FilterSelect,
  StatusBadge,
} from '../components/ui/Primitives';

export default function BillingPage() {
  const { t, formatDate } = useLanguage();
  const { invoices, openModal } = useCrm();
  const [params, setParams] = useSearchParams();
  const linkedInvoice = invoices.find(({ id }) => id === params.get('record'));
  useEffect(() => {
    if (linkedInvoice) {
      openModal('recordPayment', { invoiceId: linkedInvoice.id });
      setParams({}, { replace: true });
    }
  }, [linkedInvoice, openModal, setParams]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const kpis = useMemo(() => {
    const month = todayKey().slice(0, 7);
    const invoicedThisMonth = invoices.filter((invoice) => dateKey(invoice.issuedFullDate).startsWith(month)).reduce((sum, invoice) => sum + invoice.total, 0);
    const invoicedTotal = invoices.reduce((s, i) => s + i.total, 0);
    const paidTotal = invoices.reduce((s, i) => s + i.paidAmount, 0);
    const outstandingTotal = invoices.reduce((s, i) => s + i.balance, 0);
    const openCount = invoices.filter((i) => i.balance > 0).length;
    const overdueInvoices = invoices.filter((i) => i.isOverdue);
    const overdueTotal = overdueInvoices.reduce((s, i) => s + i.balance, 0);
    const collectedPct = invoicedTotal > 0 ? Math.round((paidTotal / invoicedTotal) * 100) : 0;

    return {
      invoicedThisMonth,
      paidTotal,
      collectedPct,
      outstandingTotal,
      openCount,
      overdueTotal,
      overdueCount: overdueInvoices.length,
    };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const matchesSearch =
        !q ||
        inv.id.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        inv.serviceName.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'ALL' || (statusFilter === 'Overdue' ? inv.isOverdue : inv.status === statusFilter);
      return matchesSearch && matchesStatus;
    });
  }, [invoices, search, statusFilter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Billing & Invoices")}
        subtitle={t("Track invoices, partial payments, due dates, and outstanding balances.")}
        actions={
          <PrimaryButton onClick={() => openModal('createInvoice')}>
            {t("Create Invoice")}
          </PrimaryButton>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          code="I"
          iconBg="bg-[#E6F4F2]"
          iconText="text-[#0F6B66]"
          label={t("Invoiced this month")}
          value={`$${kpis.invoicedThisMonth.toLocaleString()}`}
          subtext={t("Total issued value")}
          subtextColor="text-[#0F6B66]"
        />
        <KpiCard
          code="P"
          iconBg="bg-[#F3ECF8]"
          iconText="text-[#4F2170]"
          label={t("Paid")}
          value={`$${kpis.paidTotal.toLocaleString()}`}
          subtext={t`${kpis.collectedPct}% collected`}
        />
        <KpiCard
          code="O"
          iconBg="bg-[#FDF4E3]"
          iconText="text-[#9A6314]"
          label={t("Outstanding")}
          value={`$${kpis.outstandingTotal.toLocaleString()}`}
          subtext={t`${kpis.openCount} open invoices`}
          subtextColor="text-[#9A6314]"
        />
        <KpiCard
          code="O"
          iconBg="bg-[#FCE9ED]"
          iconText="text-[#A42843]"
          label={t("Overdue amount")}
          value={`$${kpis.overdueTotal.toLocaleString()}`}
          subtext={t`${kpis.overdueCount} invoices overdue`}
          subtextColor="text-[#A42843]"
        />
      </div>

      {/* Invoices Table Card */}
      <div className="bg-white rounded-2xl border border-[#ECE9F1] shadow-[0_1px_2px_rgba(25,12,42,0.03)] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#F1EFF5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-bold text-[#1E1926]">{t("Invoices")}</h2>
            <p className="text-xs text-[#766E84] mt-0.5">
              {t("Review invoices and payment progress")}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("Search invoice or client")}
              className="sm:w-56"
            />
            <FilterSelect
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'ALL', label: 'All statuses' },
                { value: 'Paid', label: 'Paid' },
                { value: 'Partial', label: 'Partial' },
                { value: 'Unpaid', label: 'Unpaid' },
                { value: 'Overdue', label: 'Overdue' },
              ]}
              className="sm:w-36"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#F1EFF5] text-[11px] font-semibold tracking-wider text-[#8E869C] uppercase">
                <th className="py-3.5 px-6">{t("Invoice")}</th>
                <th className="py-3.5 px-4">{t("Client")}</th>
                <th className="py-3.5 px-4">{t("Issued")}</th>
                <th className="py-3.5 px-4">{t("Due Date")}</th>
                <th className="py-3.5 px-4">{t("Total")}</th>
                <th className="py-3.5 px-4">{t("Balance")}</th>
                <th className="py-3.5 px-4">{t("Status")}</th>
                <th className="py-3.5 px-6 text-right">{t("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EFF5]">
              {filteredInvoices.map((inv) => (
                <tr
                  key={inv.id}
                  onClick={() => openModal('recordPayment', { invoiceId: inv.id })}
                  className="hover:bg-[#FAF9FC] transition-colors cursor-pointer"
                >
                  <td className="py-4 px-6 text-sm font-semibold text-[#1E1926] whitespace-nowrap">
                    {inv.id}
                  </td>
                  <td className="py-4 px-4">
                    <p className="text-[13.5px] font-medium text-[#2D2638]">{inv.clientName}</p>
                    <p className="text-[11px] text-[#8E869C]">{t(inv.serviceName)}</p>
                  </td>
                  <td className="py-4 px-4 text-[13px] text-[#5A5268] whitespace-nowrap">
                    {formatDate(inv.issuedFullDate, false, inv.issuedDate)}
                  </td>
                  <td className="py-4 px-4 text-[13px] text-[#5A5268] whitespace-nowrap">
                    {formatDate(inv.dueFullDate, false, inv.dueDate)}
                  </td>
                  <td className="py-4 px-4 text-[13.5px] font-medium text-[#1E1926] tabular-nums">
                    ${inv.total.toLocaleString()}
                  </td>
                  <td className="py-4 px-4 text-[13.5px] font-semibold text-[#1E1926] tabular-nums">
                    ${inv.balance.toLocaleString()}
                  </td>
                  <td className="py-4 px-4">
                    <div className="flex flex-wrap items-center gap-1"><StatusBadge label={inv.status} />{inv.isOverdue && inv.status !== "Overdue" && <StatusBadge label={'Overdue'} />}</div>
                  </td>
                  <td
                    className="py-4 px-6 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openModal('recordPayment', { invoiceId: inv.id })}
                      className="text-xs font-semibold text-[#401457] hover:underline cursor-pointer"
                    >
                      {inv.balance > 0 ? t("Record Payment") : t("Receipt")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-3.5 border-t border-[#F1EFF5] text-[11px] text-[#8E869C]">
          {t("Click any invoice row to inspect payment dates and record full or partial payments.")}
        </div>
      </div>
    </div>
  );
}
