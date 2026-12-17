const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Phnom_Penh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function dateKey(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const [day, month, year] = value.split(' ');
  const monthIndex = MONTHS.indexOf(month);
  if (monthIndex < 0 || !day || !year) return '';
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

export function todayKey(offset = 0) {
  const parts = Object.fromEntries(dateFormatter.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const date = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + offset));
  return date.toISOString().slice(0, 10);
}

export function dateLabel(value = todayKey(), full = true) {
  const [year, month, day] = dateKey(value).split('-');
  return year ? `${day} ${MONTHS[Number(month) - 1]}${full ? ` ${year}` : ''}` : '—';
}

export function dueWithin(value, days = 7) {
  const key = dateKey(value);
  return Boolean(key && key >= todayKey() && key <= todayKey(days));
}

export function activitySeries(clients, engagements, end = todayKey(), count = 8) {
  const [year, month] = end.split('-').map(Number);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - count + index, 1));
    const key = date.toISOString().slice(0, 7);
    return {
      month: MONTHS[date.getUTCMonth()],
      key,
      clients: clients.filter((client) => dateKey(client.createdOn).startsWith(key)).length,
      services: engagements.filter((engagement) => dateKey(engagement.contractStart).startsWith(key)).length,
    };
  });
}
