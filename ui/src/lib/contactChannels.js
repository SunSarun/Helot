// Build only usable contact links; saved values never select a URL scheme.
const internationalPhone = /^\+[1-9][0-9]{6,14}$/;
const username = /^@?[a-z0-9][a-z0-9_]{0,31}$/i;

function phoneNumber(contact) {
  const original = typeof contact.phone === 'string' ? contact.phone.trim() : '';
  if (!original) return '';
  // The API already normalizes Cambodian and international phone destinations.
  if (internationalPhone.test(contact.telegramDestination ?? '')) return contact.telegramDestination;
  let number = original.replace(/[០-៩]/g, (digit) => String(digit.charCodeAt(0) - 0x17e0)).replace(/[\s().-]/g, '');
  if (number.startsWith('00')) number = `+${number.slice(2)}`;
  return internationalPhone.test(number) || /^[0-9]{3,15}$/.test(number) ? number : '';
}

export function contactChannels(contact, canMessageClients) {
  const channels = [];
  const email = typeof contact.email === 'string' ? contact.email.trim() : '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    channels.push({ id: 'email', label: 'Email', detail: email, description: 'Write and send an email from the CRM.', compose: 'Email' });
  }
  const phone = phoneNumber(contact);
  if (phone) {
    channels.push({ id: 'phone', label: 'Phone call', detail: contact.phone, description: 'Opens your phone or calling app.', href: `tel:${phone}` });
    channels.push({ id: 'sms', label: 'SMS', detail: contact.phone, description: 'Opens your messaging app.', href: `sms:${phone}` });
  }
  const savedUsername = typeof contact.telegramUsername === 'string' ? contact.telegramUsername.trim() : '';
  const savedDestination = typeof contact.telegramDestination === 'string' ? contact.telegramDestination : '';
  const destination = savedUsername && username.test(savedUsername)
    ? `@${savedUsername.replace(/^@/, '')}` : savedDestination;
  const telegramPhone = internationalPhone.test(destination);
  if (contact.telegramConnected || telegramPhone || (destination.startsWith('@') && username.test(destination))) {
    channels.push({ id: 'telegram', label: 'Telegram', detail: destination || contact.name,
      description: contact.telegramConnected ? 'Write to this Telegram subscriber.' : 'A linked Telegram subscription is required to send.', compose: 'Telegram' });
  }
  if (canMessageClients && contact.clientId) {
    channels.push({ id: 'client-messages', label: 'Client messages', detail: contact.clientName,
      description: 'Message the client company in Communications.', to: `/communications?client=${encodeURIComponent(contact.clientId)}` });
  }
  return channels;
}
