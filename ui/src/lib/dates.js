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

// Calendar date (Cambodia time) of an ISO timestamp such as a request's requestedAt.
export function timestampKey(value) {
  const time = value ? new Date(value) : null;
  if (!time || Number.isNaN(time.getTime())) return '';
  const parts = Object.fromEntries(dateFormatter.formatToParts(time).map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day}`;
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

export function reportingRange(period, today) {
  const [year, month] = today.split('-').map(Number);
  if (period === 'previous') return {
    start: new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10),
    end: new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10),
  };
  if (period === 'quarter') return {
    start: new Date(Date.UTC(year, Math.floor((month - 1) / 3) * 3, 1)).toISOString().slice(0, 10),
    end: new Date(Date.UTC(year, Math.ceil(month / 3) * 3, 0)).toISOString().slice(0, 10),
  };
  if (period === 'month') return {
    start: today.slice(0, 7) + '-01',
    end: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10),
  };
  return { start: '', end: '' };
}

export function activitySeries(clients, engagements, { start, end }) {
  const occurrences = new Map();
  let first = start || end;
  for (const [series, items, field] of [['clients', clients, 'createdOn'], ['services', engagements, 'contractStart']]) {
    for (const item of items) {
      const day = dateKey(item[field]);
      if (!day || day < start || day > end) continue;
      const month = day.slice(0, 7);
      const bucket = occurrences.get(month) ?? { clients: 0, services: 0 };
      bucket[series] += 1;
      occurrences.set(month, bucket);
      if (!start && day < first) first = day;
    }
  }
  const [firstYear, firstMonth] = first.split('-').map(Number);
  const [lastYear, lastMonth] = end.split('-').map(Number);
  const months = (lastYear - firstYear) * 12 + lastMonth - firstMonth + 1;
  const yearly = months > 24;
  if (yearly) {
    const totals = new Map();
    for (const [month, value] of occurrences) {
      const year = Number(month.slice(0, 4));
      const bucket = totals.get(year) ?? { clients: 0, services: 0 };
      totals.set(year, { clients: bucket.clients + value.clients, services: bucket.services + value.services });
    }
    return Array.from({ length: lastYear - firstYear + 1 }, (_, index) => {
      const year = firstYear + index;
      return { key: `${year}-01-01`, yearly, ...(totals.get(year) ?? { clients: 0, services: 0 }) };
    });
  }
  return Array.from({ length: months }, (_, index) => {
    const key = new Date(Date.UTC(firstYear, firstMonth - 1 + index, 1)).toISOString().slice(0, 10);
    return { key, yearly, ...(occurrences.get(key.slice(0, 7)) ?? { clients: 0, services: 0 }) };
  });
}
