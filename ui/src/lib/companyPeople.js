// One list of a company's people: its contact persons and its client portal accounts.
// A contact and an account are the same person when their email matches, or failing
// that, their name. Accounts that match no contact are listed on their own.

const same = (a, b) => Boolean(a) && a.trim().toLocaleLowerCase() === (b || '').trim().toLocaleLowerCase();
const LOGIN_ORDER = { Active: 0, Invited: 1, Inactive: 2 };

export function companyPeople(contacts, accounts) {
  const people = [];
  for (const contact of contacts) {
    if (contact.archived) continue;
    // The primary contact on the client record and a saved contact for the same person merge.
    const duplicate = people.find((person) => same(person.name, contact.name) && (same(person.email, contact.email) || (!person.email && !contact.email)));
    if (duplicate) {
      duplicate.primary ||= contact.primary;
      duplicate.portalUserId ||= contact.portalUserId;
      duplicate.jobTitle ||= contact.jobTitle;
      duplicate.phone ||= contact.phone;
      continue;
    }
    people.push({
      key: contact.id, name: contact.name, email: contact.email, phone: contact.phone,
      portalUserId: contact.portalUserId, jobTitle: contact.jobTitle, primary: Boolean(contact.primary), isContact: true, account: null,
    });
  }

  const unmatched = [...accounts];
  const link = (matches) => {
    for (const person of people) {
      if (person.account) continue;
      const index = unmatched.findIndex((account) => matches(person, account));
      if (index >= 0) [person.account] = unmatched.splice(index, 1);
    }
  };
  link((person, account) => person.portalUserId === account.id);
  link((person, account) => !person.portalUserId && same(person.email, account.email));
  link((person, account) => !person.portalUserId && same(person.name, account.name));
  people.push(...unmatched.map((account) => ({
    key: account.id, name: account.name, email: account.email, phone: '', jobTitle: '',
    primary: false, isContact: false, account,
  })));

  // Primary contact first, then people who can sign in, then everyone else.
  const rank = (person) => (person.primary ? -1 : person.account ? LOGIN_ORDER[person.account.status] ?? 3 : 4);
  return people.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function loginCounts(people) {
  const status = (value) => people.filter((person) => person.account?.status === value).length;
  return {
    people: people.length,
    active: status('Active'),
    invited: status('Invited'),
    withoutLogin: people.filter((person) => !person.account || person.account.status === 'Inactive').length,
  };
}
