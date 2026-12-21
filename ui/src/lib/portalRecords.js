import { dateKey, todayKey } from './dates';

export const portalServiceLink = (id) => `/portal/services/${encodeURIComponent(id)}`;

export function portalEvents({ engagements, documents, reservations = [] }) {
  const events = [];
  function add(date, event) {
    const day = dateKey(date);
    if (day) events.push({ ...event, day });
  }

  for (const service of engagements) {
    const to = portalServiceLink(service.id);
    const title = service.serviceName;
    add(service.contractStart, { id: `start-${service.id}`, title, type: 'Service start', to, status: service.status });
    add(service.contractEnd, {
      id: `end-${service.id}`, title, type: 'Contract end', to, status: service.status,
    });

    for (const stage of service.progress?.stages ?? []) {
      const completed = stage.status === 'Completed';
      const completedOn = completed && dateKey(stage.completedAt?.slice(0, 10));
      add(completedOn || stage.dueDate, {
        id: `milestone-${service.id}-${stage.id}`,
        title: stage.label,
        type: completedOn ? 'Milestone completed' : 'Milestone due',
        detail: title,
        to: `${to}#progress`,
        status: stage.status,
      });
    }
  }
  for (const document of documents) {
    if (document.status === 'Received') continue;
    const to = document.engagementId ? `${portalServiceLink(document.engagementId)}#documents` : '/portal/documents';
    add(document.dueDate, {
      id: `document-${document.id}`,
      title: document.documentName,
      type: 'Document deadline',
      detail: document.serviceName,
      to,
      status: document.submitted ? 'Submitted' : document.status,
    });
  }
  for (const reservation of reservations) {
    if (reservation.status !== 'Scheduled') continue;
    add(reservation.appointmentDate, {
      id: `consultation-${reservation.id}`,
      title: reservation.serviceInterest,
      type: 'Consultation',
      to: '/portal#consultations',
      status: reservation.status,
    });
  }
  return events.sort((a, b) => a.day.localeCompare(b.day));
}

export function upcomingPortalEvents(crm) {
  const current = todayKey();
  return portalEvents(crm).filter(({ day, status }) => day >= current && !['Completed', 'Submitted'].includes(status));
}
