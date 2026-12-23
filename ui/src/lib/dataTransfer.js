// What each page exports and imports. Exported column names stay in English so a file can be
// edited and imported again; an import also accepts the column names in the current language.
import { dateKey, dateLabel, timestampKey, todayKey } from './dates';
import { formatMoney } from './money';

const day = (value) => dateKey(value) || timestampKey(value);
const yesNo = (value) => (value ? 'Yes' : 'No');
const agents = (item) => (item.owners?.length ? item.owners : [item.owner]).filter(Boolean).join('; ');

const CLIENT_COLUMNS = [
  { header: 'Client ID', width: 14, keep: true, value: (item) => item.id },
  { header: 'Company name', width: 32, value: (item) => item.companyName },
  { header: 'Registration number', width: 20, value: (item) => item.registrationNumber },
  { header: 'Business type', width: 22, value: (item) => item.businessType },
  { header: 'Tax / VAT TIN', width: 18, keep: true, value: (item) => item.taxVatTin },
  { header: 'Contact person', width: 22, value: (item) => item.contactPerson },
  { header: 'Phone', width: 18, keep: true, value: (item) => item.phone },
  { header: 'Contact email', width: 28, value: (item) => item.email },
  { header: 'Company email', width: 28, value: (item) => item.companyEmail },
  { header: 'Address', width: 36, value: (item) => item.address },
  { header: 'Primary service', width: 24, translate: true, value: (item) => item.primaryService },
  { header: 'Status', width: 12, translate: true, value: (item) => item.status },
  { header: 'Agent', width: 20, value: (item) => item.assignedManager },
  { header: 'Notes', width: 36, value: (item) => item.notes },
  { header: 'Created on', type: 'date', width: 13, value: (item) => day(item.createdOn) },
  { header: 'Last activity', type: 'date', width: 13, value: (item) => day(item.lastActivity) },
];

const CONTACT_COLUMNS = [
  { header: 'Contact ID', width: 18, keep: true, value: (item) => item.id },
  { header: 'Name', width: 24, value: (item) => item.name },
  { header: 'Client ID', width: 14, keep: true, value: (item) => item.clientId },
  { header: 'Client', width: 30, value: (item) => item.clientName },
  { header: 'Job title', width: 20, value: (item) => item.jobTitle },
  { header: 'Email', width: 28, value: (item) => item.email },
  { header: 'Phone', width: 18, keep: true, value: (item) => item.phone },
  { header: 'Telegram username', width: 20, value: (item) => (item.telegramUsername ? `@${item.telegramUsername}` : '') },
  { header: 'Primary contact', width: 14, translate: true, value: (item) => yesNo(item.primary) },
  { header: 'Archived', width: 11, translate: true, value: (item) => yesNo(item.archived) },
  { header: 'Notes', width: 36, value: (item) => item.notes },
];

const SERVICE_COLUMNS = [
  { header: 'Service ID', width: 18, keep: true, value: (item) => item.id },
  { header: 'Client ID', width: 14, keep: true, value: (item) => item.clientId },
  { header: 'Client', width: 30, value: (item) => item.clientName },
  { header: 'Service', width: 30, translate: true, value: (item) => item.serviceName },
  { header: 'Cycle', width: 22, value: (item) => item.cycleLabel },
  { header: 'Agents', width: 26, value: agents },
  { header: 'Start date', type: 'date', width: 13, value: (item) => day(item.contractStart) },
  { header: 'End date', type: 'date', width: 13, value: (item) => day(item.contractEnd) },
  { header: 'Status', width: 12, translate: true, value: (item) => item.status },
  { header: 'Progress %', type: 'number', width: 11, value: (item) => item.progress?.percent ?? 0 },
  { header: 'Fee', width: 12, value: (item) => item.fee },
];

const TASK_COLUMNS = [
  { header: 'Task ID', width: 18, keep: true, value: (item) => item.id },
  { header: 'Title', width: 34, value: (item) => item.title },
  // Internal tasks have no company; an empty Client imports as internal again.
  { header: 'Client ID', width: 14, keep: true, value: (item) => item.clientId },
  { header: 'Client', width: 30, value: (item) => (item.clientId ? item.clientName : '') },
  { header: 'Service', width: 26, translate: true, value: (item) => item.serviceName },
  { header: 'Assignee', width: 20, value: (item) => item.assignee },
  { header: 'Due date', type: 'date', width: 13, value: (item) => day(item.dueFullDate) },
  { header: 'Priority', width: 10, translate: true, value: (item) => item.priority },
  { header: 'Status', width: 13, translate: true, value: (item) => item.status },
  { header: 'Overdue', width: 10, translate: true, value: (item) => yesNo(item.isOverdue) },
  { header: 'Notes', width: 36, value: (item) => item.notes },
];

const INVOICE_COLUMNS = [
  { header: 'Invoice', width: 18, keep: true, value: (item) => item.id },
  { header: 'Client ID', width: 14, keep: true, value: (item) => item.clientId },
  { header: 'Client', width: 30, value: (item) => item.clientName },
  { header: 'Items', width: 36, value: (item) => (item.lines || []).map((line) => line.description).join('; ') || item.serviceName },
  { header: 'Issued', type: 'date', width: 13, value: (item) => day(item.issuedFullDate) },
  { header: 'Due', type: 'date', width: 13, value: (item) => day(item.dueFullDate) },
  { header: 'Subtotal', type: 'money', width: 13, value: (item) => item.subtotal },
  { header: 'VAT %', type: 'number', width: 8, value: (item) => item.vatRate },
  { header: 'VAT', type: 'money', width: 12, value: (item) => item.vatAmount },
  { header: 'Total', type: 'money', width: 13, value: (item) => item.total },
  { header: 'Paid', type: 'money', width: 13, value: (item) => item.paidAmount },
  { header: 'Balance', type: 'money', width: 13, value: (item) => item.balance },
  { header: 'Status', width: 11, translate: true, value: (item) => item.status },
  { header: 'Overdue', width: 10, translate: true, value: (item) => yesNo(item.isOverdue) },
];

const PAYMENT_COLUMNS = [
  { header: 'Receipt', width: 18, keep: true, value: (item) => item.receiptNumber },
  { header: 'Invoice', width: 18, keep: true, value: (item) => item.invoiceId },
  { header: 'Client ID', width: 14, keep: true, value: (item) => item.clientId },
  { header: 'Client', width: 30, value: (item) => item.clientName },
  { header: 'Date', type: 'date', width: 13, value: (item) => day(item.date) },
  { header: 'Amount', type: 'money', width: 13, value: (item) => item.amount },
  { header: 'Type', width: 10, translate: true, value: (item) => item.paymentType },
  { header: 'Method', width: 20, translate: true, value: (item) => item.method },
  { header: 'Reference', width: 20, value: (item) => item.reference },
  { header: 'Combined payment', width: 20, keep: true, value: (item) => item.batchId },
  { header: 'Simulated', width: 11, translate: true, value: (item) => yesNo(item.isPreview) },
];

const RESERVATION_COLUMNS = [
  { header: 'Reference', width: 16, keep: true, value: (item) => item.referenceId },
  { header: 'Name', width: 24, value: (item) => item.fullName },
  { header: 'Email', width: 28, value: (item) => item.email },
  { header: 'Phone', width: 18, keep: true, value: (item) => item.phoneNumber },
  { header: 'Telegram username', width: 20, value: (item) => (item.telegramUsername ? `@${item.telegramUsername}` : '') },
  { header: 'Company', width: 28, value: (item) => item.companyName },
  { header: 'Company type', width: 20, translate: true, value: (item) => item.profession },
  { header: 'Service interest', width: 28, translate: true, value: (item) => item.serviceInterest },
  { header: 'Status', width: 12, translate: true, value: (item) => item.status || 'New' },
  { header: 'Appointment', type: 'date', width: 13, value: (item) => day(item.appointmentDate) },
  { header: 'Received', type: 'date', width: 13, value: (item) => day(item.createdAt) },
  { header: 'Client ID', width: 14, keep: true, value: (item) => item.clientId },
  { header: 'Message', width: 40, value: (item) => item.message },
  { header: 'Notes', width: 36, value: (item) => item.notes },
];

// Each kind lists its sheets; `rows` picks that sheet's records from what the page passes in.
// `describe` names a record in the export window's list: a title, and details after it.
export const EXPORTS = {
  clients: {
    file: 'clients',
    title: 'Clients',
    describe: (item, { t }) => ({ title: item.companyName, detail: [item.id, item.contactPerson, t(item.status)] }),
    sheets: [{ name: 'Clients', columns: CLIENT_COLUMNS, rows: (data) => data }],
  },
  contacts: {
    file: 'contacts',
    title: 'Contacts',
    describe: (item) => ({ title: item.name, detail: [item.clientName, item.email || item.phone] }),
    sheets: [{ name: 'Contacts', columns: CONTACT_COLUMNS, rows: (data) => data }],
  },
  engagements: {
    file: 'services',
    title: 'Services',
    describe: (item, { t }) => ({ title: t(item.serviceName), detail: [item.clientName, t(item.status)] }),
    sheets: [{ name: 'Services', columns: SERVICE_COLUMNS, rows: (data) => data }],
  },
  tasks: {
    file: 'tasks',
    title: 'Tasks',
    describe: (item, { t, date }) => ({
      title: item.title,
      detail: [item.clientId ? item.clientName : t('Internal'), date(day(item.dueFullDate)), t(item.status)],
    }),
    sheets: [{ name: 'Tasks', columns: TASK_COLUMNS, rows: (data) => data }],
  },
  reservations: {
    file: 'consultations',
    title: 'Consultations',
    describe: (item, { t, date }) => ({
      title: item.fullName,
      detail: [item.referenceId, t(item.serviceInterest), date(day(item.appointmentDate))],
    }),
    sheets: [{ name: 'Consultations', columns: RESERVATION_COLUMNS, rows: (data) => data }],
  },
  billing: {
    file: 'billing',
    title: 'Invoices and payments',
    describe: (item, { t }) => ({ title: item.id, detail: [item.clientName, formatMoney(item.total), t(item.status)] }),
    // Payments follow the invoices chosen in the export window.
    sheets: [
      { name: 'Invoices', file: 'invoices', columns: INVOICE_COLUMNS, rows: (data) => data },
      {
        name: 'Payments',
        file: 'payments',
        columns: PAYMENT_COLUMNS,
        rows: (data) => data.flatMap((invoice) => (invoice.payments || []).map((payment) => ({
          ...payment, invoiceId: invoice.id, clientId: invoice.clientId, clientName: invoice.clientName,
        }))).sort((a, b) => day(b.date).localeCompare(day(a.date))),
      },
    ],
  },
};

// A PDF prints at most this many rows, invoices and payments together (crm/export_documents.py).
export const MAX_PDF_ROWS = 1000;
const MAX_PDF_CELL = 1000;

// The sheets an export writes, with the columns chosen for each: `columns` maps a sheet name to
// the headers to keep, and a sheet with no columns left is not written. Without `columns`,
// every column is kept.
export function exportSheets(kind, records, { columns, sheet: only } = {}) {
  return EXPORTS[kind].sheets
    .filter((sheet) => !only || sheet.name === only)
    .map((sheet) => ({
      sheet,
      columns: columns ? sheet.columns.filter((column) => columns[sheet.name]?.has(column.header)) : sheet.columns,
      records: sheet.rows(records),
    }))
    .filter((item) => item.columns.length);
}

const table = ({ sheet, columns, records }) => ({
  name: sheet.name,
  columns,
  rows: records.map((record) => columns.map((column) => column.value(record) ?? '')),
});

// Builds the export file from the chosen records and columns: every sheet in one Excel
// workbook, or one sheet as CSV.
export async function exportFile(kind, records, format, choice = {}) {
  // The file writer loads on first use, so it stays out of the main bundle.
  const { csvBlob, xlsxBlob } = await import('./spreadsheet');
  const spec = EXPORTS[kind];
  const date = todayKey();
  if (format === 'xlsx') {
    const sheets = exportSheets(kind, records, { columns: choice.columns }).map(table);
    return { blob: await xlsxBlob(sheets), name: `helot-${spec.file}-${date}.xlsx`, rows: sheets.reduce((total, sheet) => total + sheet.rows.length, 0) };
  }
  const [chosen] = exportSheets(kind, records, { columns: choice.columns, sheet: choice.sheet || spec.sheets[0].name });
  const sheetTable = table(chosen);
  return { blob: csvBlob(sheetTable), name: `helot-${chosen.sheet.file || spec.file}-${date}.csv`, rows: sheetTable.rows.length };
}

// A value as the page shows it: dates and fixed words in the reader's language, money as $.
function shown(column, value, { t, formatDate }) {
  if (value == null || value === '') return '';
  if (column.type === 'date') return formatDate(value, true, dateLabel(value));
  if (column.type === 'money') return formatMoney(value);
  const text = column.translate ? t(String(value)) : String(value);
  return text.length > MAX_PDF_CELL ? `${text.slice(0, MAX_PDF_CELL - 1)}…` : text;
}

// The chosen records and columns as they read on screen, for the server to print as a PDF
// (POST /api/exports/pdf). Sheets with no rows are left out.
export function pdfRequest(kind, records, choice, { t, language, formatDate, author }) {
  const spec = EXPORTS[kind];
  const sections = exportSheets(kind, records, { columns: choice.columns })
    .filter((item) => item.records.length)
    .map(({ sheet, columns, records: rows }) => ({
      title: t(sheet.name),
      columns: columns.map((column) => ({ header: t(column.header), type: column.type || 'text', ...(column.keep ? { wrap: false } : {}) })),
      rows: rows.map((record) => columns.map((column) => shown(column, column.value(record), { t, formatDate }))),
    }));
  const rows = sections.reduce((total, section) => total + section.rows.length, 0);
  const today = todayKey();
  const exported = t`Exported ${formatDate(today, true, dateLabel(today))} by ${author}`;
  return {
    kind,
    language,
    title: t(spec.title),
    subtitle: `${exported} · ${rows === 1 ? t('1 row') : t`${rows} rows`}`,
    sections,
  };
}

const CLIENT_HINT = 'Company name, registration number or client ID.';
const DATE_HINT = 'A date such as 2026-12-20 or 20/12/2026 (day first).';

// `hidden` fields are read when present (for files exported from the CRM) but not listed.
export const IMPORTS = {
  clients: {
    title: 'Import clients',
    path: '/imports/clients',
    done: 'Imported {0} clients.',
    fields: [
      { key: 'companyName', header: 'Company name', aliases: ['Company', 'Client', 'Client name'], required: true },
      { key: 'registrationNumber', header: 'Registration number', aliases: ['Registration no', 'Registration', 'Reg no'], required: true },
      { key: 'contactPerson', header: 'Contact person', aliases: ['Contact', 'Primary contact', 'Primary contact person'], required: true },
      { key: 'phone', header: 'Phone', aliases: ['Phone number', 'Telephone', 'Mobile'], required: true },
      { key: 'email', header: 'Contact email', aliases: ['Email', 'E-mail'], required: true },
      { key: 'businessType', header: 'Business type', aliases: ['Type'] },
      { key: 'taxVatTin', header: 'Tax / VAT TIN', aliases: ['Tax ID', 'TIN', 'VAT TIN', 'VAT'] },
      { key: 'companyEmail', header: 'Company email' },
      { key: 'address', header: 'Address', aliases: ['Business address'] },
      { key: 'primaryService', header: 'Primary service', aliases: ['Initial service', 'Service'], hint: 'A service type. Empty: Monthly Tax Compliance.' },
      { key: 'status', header: 'Status', aliases: ['Account status'], hint: 'Active, Pending or Inactive. Empty: Active.' },
      // Older exports call this column Account owner.
      { key: 'assignedManager', header: 'Agent', aliases: ['Account owner', 'Owner', 'Manager'], hint: 'A team member’s name. Empty: you.' },
      { key: 'notes', header: 'Notes' },
      { key: 'id', header: 'Client ID', hidden: true },
    ],
    options: [
      {
        key: 'startService',
        label: 'Start each client’s first service and document checklist',
        hint: 'Adding a client by hand does this too. Turn it off if you will import their services separately.',
        initial: true,
      },
    ],
  },
  contacts: {
    title: 'Import contacts',
    path: '/imports/contacts',
    done: 'Imported {0} contacts.',
    note: 'Each contact needs an email address, phone number or Telegram username.',
    fields: [
      { key: 'name', header: 'Name', aliases: ['Contact name', 'Full name', 'Contact'], required: true },
      { key: 'client', header: 'Client', aliases: ['Company', 'Company name', 'Client name'], required: true, hint: CLIENT_HINT },
      { key: 'jobTitle', header: 'Job title', aliases: ['Title', 'Position'] },
      { key: 'email', header: 'Email', aliases: ['E-mail', 'Email address'] },
      { key: 'phone', header: 'Phone', aliases: ['Phone number', 'Mobile', 'Telephone'] },
      { key: 'telegramUsername', header: 'Telegram username', aliases: ['Telegram'] },
      { key: 'notes', header: 'Notes' },
      { key: 'clientId', header: 'Client ID', hidden: true },
      { key: 'id', header: 'Contact ID', hidden: true },
    ],
  },
  engagements: {
    title: 'Import services',
    path: '/imports/engagements',
    done: 'Imported {0} services.',
    fields: [
      { key: 'client', header: 'Client', aliases: ['Company', 'Company name', 'Client name'], required: true, hint: CLIENT_HINT },
      { key: 'service', header: 'Service', aliases: ['Service type', 'Service name'], required: true, hint: 'A service type, such as Bookkeeping.' },
      { key: 'owners', header: 'Agents', aliases: ['Agent', 'Owner', 'Owners'], hint: 'Team members’ names, separated by semicolons. Empty: the client’s agent.' },
      { key: 'contractStart', header: 'Start date', aliases: ['Start', 'Contract start'], hint: `${DATE_HINT} Empty: today.` },
      { key: 'contractEnd', header: 'End date', aliases: ['End', 'Contract end'], hint: 'Empty: one year after the start.' },
      { key: 'status', header: 'Status', hint: 'Active, Pending or Completed. Empty: Active.' },
      { key: 'fee', header: 'Fee', hint: 'Empty: the service type’s fee.' },
      { key: 'clientId', header: 'Client ID', hidden: true },
      { key: 'id', header: 'Service ID', hidden: true },
    ],
    options: [
      { key: 'generateChecklist', label: 'Create the document checklist for each open service', initial: true },
      {
        key: 'billCompleted',
        label: 'Add completed services to Ready to bill',
        hint: 'Leave this off for services you already billed outside the CRM.',
        initial: false,
      },
    ],
  },
  tasks: {
    title: 'Import tasks',
    path: '/imports/tasks',
    done: 'Imported {0} tasks.',
    fields: [
      { key: 'title', header: 'Title', aliases: ['Task', 'Task title'], required: true },
      { key: 'assignee', header: 'Assignee', aliases: ['Assigned to', 'Owner'], required: true, hint: 'An active team member’s name.' },
      { key: 'dueDate', header: 'Due date', aliases: ['Due', 'Deadline'], required: true, hint: DATE_HINT },
      { key: 'client', header: 'Client', aliases: ['Company', 'Company name', 'Client name'], hint: `${CLIENT_HINT} Empty: an internal task.` },
      { key: 'serviceName', header: 'Service', hint: 'A service type. Empty: the client’s primary service.' },
      { key: 'priority', header: 'Priority', hint: 'Normal or High. Empty: Normal.' },
      { key: 'status', header: 'Status', hint: 'Not Started, In Progress, Review or Completed. Empty: Not Started.' },
      { key: 'notes', header: 'Notes' },
      { key: 'clientId', header: 'Client ID', hidden: true },
      { key: 'id', header: 'Task ID', hidden: true },
    ],
  },
};

export const MAX_IMPORT_ROWS = 2000;

const simple = (text) => String(text).toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// Matches the file's column names to import fields: English names, common alternatives,
// or the names in the current language. A Client ID column can stand in for Client.
export function mapColumns(headers, fields, t) {
  const lookup = new Map();
  for (const field of fields) {
    for (const name of [field.header, ...(field.aliases || []), t(field.header)]) {
      const key = simple(name);
      if (key && !lookup.has(key)) lookup.set(key, field.key);
    }
  }
  const used = new Set();
  const columns = [];
  const ignored = [];
  headers.forEach((header, index) => {
    const key = lookup.get(simple(header));
    if (key && !used.has(key)) {
      used.add(key);
      columns.push({ index, key });
    } else if (header) {
      ignored.push(header);
    }
  });
  const missing = fields.filter((field) => field.required && !used.has(field.key) && !(field.key === 'client' && used.has('clientId')));
  return { columns, ignored, missing };
}

// A row message from the server: {0}-style placeholders, with {t: label} parameters translated.
// "A, B, and C" in the reader's language, where the browser knows its list words (not Khmer).
export function listText(items, language) {
  if (globalThis.Intl?.ListFormat?.supportedLocalesOf([language]).length) {
    return new Intl.ListFormat(language, { type: 'conjunction' }).format(items);
  }
  return items.join(', ');
}

// A server row message: {"t": label or labels} params are translated, {"date": …} params are
// shown in the reader's date format, and other params are data shown as they are.
export function importMessage({ message, params = [] }, { t, language, formatDate }) {
  if (!message) return '';
  const values = params.map((param) => {
    if (param && typeof param === 'object' && 't' in param) return listText([].concat(param.t).map((item) => t(item)), language);
    if (param && typeof param === 'object' && 'date' in param) return formatDate(param.date);
    return String(param);
  });
  return t(message).replace(/\{(\d+)\}/g, (token, index) => values[index] ?? token);
}

// An empty file with the import's column names, to fill in.
export async function templateFile(kind, format) {
  const { csvBlob, xlsxBlob } = await import('./spreadsheet');
  const fields = IMPORTS[kind].fields.filter((field) => !field.hidden);
  const columns = fields.map((field) => ({
    header: field.header,
    type: ['contractStart', 'contractEnd', 'dueDate'].includes(field.key) ? 'date' : 'text',
    width: Math.max(14, field.header.length + 6),
  }));
  const sheet = { name: EXPORTS[kind].sheets[0].name, columns, rows: [] };
  const name = `helot-${EXPORTS[kind].file}-template.${format}`;
  return { blob: format === 'xlsx' ? await xlsxBlob([sheet]) : csvBlob(sheet), name };
}
