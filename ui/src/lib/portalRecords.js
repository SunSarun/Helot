import { dateKey, todayKey } from './dates';

export const portalServiceLink = (id) => `/portal/services/${encodeURIComponent(id)}`;

export function portalEvents({ engagements, documents, reservations = [] }) {
  const events = [];
  function add(id, date, title, type, to, status = '') {
    const day = dateKey(date);
    if (day) events.push({ id, day, title, type, to, status });
  }

  for (const service of engagements) {
    const to = portalServiceLink(service.id);
    add(`${service.id}-end`, service.contractEnd, service.serviceName, 'Contract end', to, service.status);
    for (const stage of service.progress?.stages || []) {
      add(`${service.id}-${stage.id}`, stage.dueDate, stage.label, 'Milestone', to, stage.status);
    }
  }
  for (const document of documents) {
    const to = document.engagementId ? portalServiceLink(document.engagementId) : '/portal/services#documents';
    add(document.id, document.dueDate, document.documentName, 'Document deadline', to, document.status);
  }
  for (const reservation of reservations) {
    add(reservation.id, reservation.appointmentDate, reservation.serviceInterest, 'Consultation', '/portal#consultations', reservation.status);
  }
  return events.sort((a, b) => a.day.localeCompare(b.day));
}

export function upcomingPortalEvents(crm) {
  const current = todayKey();
  return portalEvents(crm).filter(({ day, status }) => day >= current && !['Closed', 'Completed', 'Converted', 'Received'].includes(status));
}

export function csvValue(value) {
  const text = String(value ?? '');
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
