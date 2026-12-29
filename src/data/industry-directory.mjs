import { industryPages } from './industry-pages.mjs';

// Keep the original anchors on the directory. Some older design groups span
// more than one trade, so directory placement is independent of page styling.
const groups = [
  {
    key: 'contractors', heading: 'Trades & construction',
    summary: 'From emergency call-outs to major building projects.',
    include: ['painters-decorators', 'construction-companies', 'groundworks', 'drainage']
  },
  {
    key: 'health', heading: 'Health & care',
    summary: 'Clinics, independent practitioners, care providers and mobility specialists.',
    include: ['private-clinics', 'physiotherapists', 'aesthetic-clinics', 'dentists', 'opticians',
      'audiologists', 'care-providers', 'mobility-equipment', 'stairlift-installers', 'veterinary-practices']
  },
  {
    key: 'professional', heading: 'Professional services',
    summary: 'Financial, legal, advisory and training services.',
    include: ['accountants', 'architects', 'surveyors']
  },
  {
    key: 'property', heading: 'Property & facilities',
    summary: 'Property sales, management, maintenance and cleaning.',
    include: ['window-cleaning', 'pressure-washing', 'pest-control', 'commercial-cleaning',
      'septic-tanks', 'security-alarm-installers', 'fire-protection']
  },
  {
    key: 'additional', heading: 'Local services & retail',
    summary: 'Independent businesses serving households, shoppers and the local community.',
    include: ['funeral-directors', 'monumental-masons', 'skip-hire']
  },
  {
    key: 'overlooked', heading: 'Engineering & industry',
    summary: 'Technical services, specialist equipment, inspection and testing.',
    include: ['commercial-refrigeration', 'hvac', 'lift-maintenance', 'air-conditioning-installers']
  }
];

const pages = [
  { slug: 'accountants', label: 'Accountants' },
  { slug: 'private-clinics', label: 'Private Clinics' },
  { slug: 'physiotherapists', label: 'Physiotherapists' },
  ...industryPages
];
const placement = new Map(groups.flatMap(group => group.include.map(slug => [slug, group.key])));
export const industryDirectory = groups.map(({key, heading, summary}) => ({
  key, heading, summary,
  pages: pages.filter(page => (placement.get(page.slug) || page.group) === key)
    .sort((a,b) => a.label.localeCompare(b.label, 'en-GB'))
}));
export const industryCount = pages.length;
const listed = industryDirectory.flatMap(group => group.pages.map(page => page.slug));
if (new Set(listed).size !== industryCount || listed.length !== industryCount) {
  throw Error('Each published industry needs exactly one directory entry.');
}
