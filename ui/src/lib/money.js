// Amounts in billing views always show cents, as on a printed invoice.
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const formatMoney = (value) => usd.format(Number(value) || 0);

// Sums in whole cents so 0.1 + 0.2 never shows as 0.30000000000000004.
export const toCents = (value) => Math.round(Number(value) * 100);
export const fromCents = (cents) => cents / 100;

// A typed amount: positive, with at most two decimals.
export const validAmount = (value) => /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(String(value).trim())
  && Number.isFinite(Number(value)) && Number(value) > 0 && Number.isSafeInteger(toCents(value));
