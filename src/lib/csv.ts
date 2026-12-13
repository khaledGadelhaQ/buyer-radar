import type { Lead } from './types';

const HEADER = [
  'rank',
  'company',
  'url',
  'country',
  'buyer type',
  'fit score',
  'sells',
  'reasons',
  'evidence',
  'customs: buys from your competitors',
  'customs: total shipments',
  'customs: last shipment',
  'customs: imports from your country',
  'customs record',
  'import register',
  'emails',
  'people',
  'draft subject',
  'draft body',
];

/** RFC 4180 cell; cells a spreadsheet would run as a formula get a leading quote. */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function leadsToCsv(leads: Lead[]): string {
  const rows = leads.map((l, i) => [
    i + 1,
    l.company,
    l.url,
    l.country ?? '',
    l.buyerType,
    l.fitScore,
    l.sells,
    l.reasons.join('\n'),
    l.evidence.map((e) => `"${e.quote}" (${e.url})`).join('\n'),
    (l.customs?.matchedSuppliers ?? []).map((m) => `${m.name}: ${m.shipments} shipments`).join('\n'),
    l.customs?.totalShipments ?? '',
    l.customs?.lastShipment ?? '',
    l.customs ? (l.customs.importsFromHome ? 'yes' : 'no') : '',
    l.customs?.url ?? '',
    l.register ? `${l.register.source}: ${l.evidence.find((e) => e.source === 'register')?.quote ?? ''} (${l.register.url})` : '',
    (l.contact?.emails ?? []).join('; '),
    l.people.map((p) => `${p.name}, ${p.title} (${p.linkedinUrl})`).join('\n'),
    l.draft?.subject ?? '',
    l.draft?.body ?? '',
  ]);
  return [HEADER, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
