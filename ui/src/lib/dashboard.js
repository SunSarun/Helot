import { useCallback } from 'react';
import { useLanguage } from '../locales/language';
import { dateLabel, todayKey } from './dates';

// Helpers for the staff and client dashboards (components/dashboard/DashboardParts.jsx).

// Most urgent first: overdue, due today, waiting on us (reviews, bills, requests), then due later.
const URGENCY = { overdue: 0, today: 1, review: 2, bill: 2, request: 2, soon: 3 };

export function sortTodos(items) {
  return [...items].sort((a, b) => URGENCY[a.tone] - URGENCY[b.tone] || (a.date || '9999').localeCompare(b.date || '9999'));
}

// "Good morning" in Cambodia time, where the business runs.
export function greeting(t, name) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Phnom_Penh' }).format(new Date()));
  if (hour < 12) return t`Good morning, ${name}`;
  if (hour < 17) return t`Good afternoon, ${name}`;
  return t`Good evening, ${name}`;
}

// Tone and chip text for something due on a date: overdue, today, tomorrow, or the date.
export function dueTone(key, { overdue = false } = {}) {
  if (overdue || (key && key < todayKey())) return 'overdue';
  return key === todayKey() ? 'today' : 'soon';
}

export function useDueChip() {
  const { t, formatDate } = useLanguage();
  return useCallback((key, tone) => {
    if (tone === 'overdue') return t('Overdue');
    if (key === todayKey()) return t('Due today');
    if (key === todayKey(1)) return t('Due tomorrow');
    return key ? formatDate(key, false, dateLabel(key, false)) : '';
  }, [t, formatDate]);
}
