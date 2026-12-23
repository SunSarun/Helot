// The contact details an account holds, in the person's own Settings and in User accounts. The limits match the
// server's (PROFILE_FIELDS in crm/repository.py).
export const WORK_FIELDS = [
  { name: 'jobTitle', label: 'Job title', maxLength: 120, autoComplete: 'organization-title' },
  { name: 'organization', label: 'Organization', maxLength: 160, autoComplete: 'organization' },
];

export const CONTACT_FIELDS = [
  { name: 'contactEmail', label: 'Contact email', type: 'email', maxLength: 254, autoComplete: 'email' },
  { name: 'phone', label: 'Phone number', type: 'tel', maxLength: 40, autoComplete: 'tel' },
];

export const ADDRESS_FIELDS = [
  { name: 'streetAddress', label: 'Street address', maxLength: 200, autoComplete: 'address-line1' },
  { name: 'city', label: 'City', maxLength: 100, autoComplete: 'address-level2' },
  { name: 'province', label: 'Province or region', maxLength: 100, autoComplete: 'address-level1' },
  { name: 'postalCode', label: 'Postal code', maxLength: 24, autoComplete: 'postal-code' },
  { name: 'country', label: 'Country', maxLength: 100, autoComplete: 'country-name' },
];
