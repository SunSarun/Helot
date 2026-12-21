import { dateLabel, timestampKey } from './dates';

// Company details a portal customer edits from Settings. Legal details appear on tax
// filings, so changes wait for staff review; contact details save straight away.
export const LEGAL_FIELDS = [
  { name: 'companyName', label: 'Company name', required: true, maxLength: 160, autoComplete: 'organization' },
  { name: 'registrationNumber', label: 'Registration number', required: true, maxLength: 80 },
  { name: 'taxVatTin', label: 'Tax / VAT TIN', maxLength: 80 },
  { name: 'businessType', label: 'Business type', maxLength: 120 },
];

export const CONTACT_FIELDS = [
  { name: 'contactPerson', label: 'Contact person', required: true, maxLength: 160, autoComplete: 'name' },
  { name: 'phone', label: 'Phone number', required: true, type: 'tel', maxLength: 80, autoComplete: 'tel' },
  { name: 'email', label: 'Contact email', required: true, type: 'email', maxLength: 254, autoComplete: 'email' },
  { name: 'companyEmail', label: 'Company email', type: 'email', maxLength: 254 },
  { name: 'address', label: 'Business address', maxLength: 300, autoComplete: 'street-address', wide: true },
];

export const FIELD_LABELS = Object.fromEntries([...LEGAL_FIELDS, ...CONTACT_FIELDS].map(({ name, label }) => [name, label]));

// A request timestamp (UTC ISO) as a business-day label in the reader's language.
export function requestDay(formatDate, value) {
  const key = timestampKey(value);
  return key ? formatDate(key, true, dateLabel(key)) : '';
}
