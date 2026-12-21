import { translator } from '../locales/language';
import { dateKey } from './dates';

// Ready-made updates for the person who booked a consultation, written in their language.
// Staff can edit the text before it goes out by email or Telegram, or send it themselves.

const STATUS_NOTICES = ['Contacted', 'Scheduled', 'Converted', 'Closed'];

export const newRequestId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

// The update a save suggests: a new status, or a new date for a consultation that is not finished.
export function noticeKind(reservation, changes) {
  if (STATUS_NOTICES.includes(changes.status)) return changes.status;
  const status = changes.status ?? (reservation.status || 'New');
  if (changes.appointmentDate && ['New', 'Contacted', 'Scheduled'].includes(status)) {
    return dateKey(reservation.appointmentDate) ? 'Rescheduled' : 'Scheduled';
  }
  return null;
}

// "Tuesday, 12 January 2027", "ថ្ងៃអង្គារ ទី12 ខែមករា ឆ្នាំ2027" (the Khmer letter form) or
// "2027年1月12日星期二". Built from these words, not the browser's date data, which some browsers
// lack for Khmer, so a message reads the same whoever writes it.
const DATE_WORDS = {
  en: {
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    format: (day, date, month, year) => `${day}, ${date} ${month} ${year}`,
  },
  km: {
    days: ['អាទិត្យ', 'ច័ន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'],
    months: ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'],
    format: (day, date, month, year) => `ថ្ងៃ${day} ទី${date} ខែ${month} ឆ្នាំ${year}`,
  },
  'zh-CN': {
    days: ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'],
    months: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'],
    format: (day, date, month, year) => `${year}年${month}月${date}日${day}`,
  },
};

export function appointmentLabel(value, language) {
  const key = dateKey(value);
  if (!key) return '';
  const words = DATE_WORDS[language] ?? DATE_WORDS.en;
  const date = new Date(`${key}T00:00:00Z`);
  return words.format(words.days[date.getUTCDay()], date.getUTCDate(), words.months[date.getUTCMonth()], date.getUTCFullYear());
}

export function consultationMessage({ kind, reservation, appointmentDate, language, staffName }) {
  const t = translator(language);
  const service = t(reservation.serviceInterest);
  const when = appointmentLabel(appointmentDate, language);
  const reference = reservation.referenceId;
  const subjects = {
    Contacted: t`Your consultation request ${reference}`,
    Scheduled: t`Your consultation is scheduled for ${when}`,
    Rescheduled: t`Your consultation has moved to ${when}`,
    Converted: t('Welcome to Shalom Solution'),
    Closed: t`Your consultation request ${reference}`,
    Message: t`About your consultation request ${reference}`,
  };
  const bodies = {
    Contacted: t`Thank you for requesting a consultation about ${service}. We will contact you soon to agree on a date.`,
    Scheduled: t`Your consultation about ${service} is scheduled for ${when}. If this date does not suit you, please contact us to arrange another.`,
    Rescheduled: t`Your consultation about ${service} has moved to ${when}. If this date does not suit you, please contact us to arrange another.`,
    Converted: t`Thank you for choosing Shalom Solution. We are glad to work with you and will start on ${service} soon.`,
    Closed: t`Your consultation request about ${service} is now closed. If you still need help, please contact us or book a new consultation.`,
    Message: '',
  };
  const message = [
    t`Hello ${reservation.fullName},`, '', bodies[kind], '',
    t`Your reference: ${reference}`, '', t('Kind regards,'), staffName, 'Shalom Solution',
  ].join('\n');
  return { subject: subjects[kind], message };
}

// Opens the message in the staff member's own email app, from their own address.
export function mailtoLink(address, subject, message) {
  const field = (value) => encodeURIComponent(value.replace(/\r?\n/g, '\r\n'));
  return `mailto:${encodeURIComponent(address).replace(/%40/g, '@')}?subject=${field(subject)}&body=${field(message)}`;
}

// Opens the message in the phone's SMS app. `?&body=` works on both Android and iPhone.
export function smsLink(phone, message) {
  return `sms:${phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(message)}`;
}
