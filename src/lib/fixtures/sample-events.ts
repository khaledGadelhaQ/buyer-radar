// Made-up run for development and visual checks (?fixture=1). Every company, person and domain is fictional.
import type { Contact, CustomsRecord, Draft, ExporterProfile, Lead, OlostepCall, Person, RunEvent, RunInput, StepId } from '../types';

export const sampleInput: RunInput = {
  url: 'https://indus-loom-towels.example',
  markets: ['United States', 'United Kingdom'],
};

const site = sampleInput.url;
const records = 'https://customs-records.example';

const profile: ExporterProfile = {
  company: 'Indus Loom Towels (sample)',
  country: 'Pakistan',
  summary:
    'Vertically integrated terry towel mill in Faisalabad making bath, hotel and beach towels for private-label buyers, from yarn to packed carton.',
  products: ['Bath towels', 'Hotel towels', 'Beach towels', 'Bathrobes', 'Kitchen towels'],
  materials: ['100% cotton terry', 'Organic cotton', 'Cotton-bamboo blend'],
  certifications: ['OEKO-TEX Standard 100', 'GOTS', 'BSCI audited'],
  capacity: '45 tonnes of finished towels per month',
  searchTerms: ['terry towels', 'bath towels', 'cotton bathrobes'],
  sourcePages: [`${site}/`, `${site}/products`, `${site}/about-us`, `${site}/certifications`, `${site}/contact`],
};

// Fictional competitor mills and other suppliers that appear in the sample customs records.
const sup = (name: string, country: string, shipments: number) => ({
  name,
  country,
  shipments,
  url: `${records}/supplier/${name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}`,
});
const RAVI = (n: number) => sup('Ravi Terry Mills (sample)', 'Pakistan', n);
const CHENAB = (n: number) => sup('Chenab Home Textiles (sample)', 'Pakistan', n);
const MARGALLA = (n: number) => sup('Margalla Towel Works (sample)', 'Pakistan', n);

type Base = Omit<Lead, 'contact' | 'people' | 'draft'>;

const base = (
  slug: string,
  company: string,
  country: string,
  buyerType: Lead['buyerType'],
  fitScore: number,
  sells: string,
  reasons: string[],
  quotes: [string, string][],
  customs?: Omit<CustomsRecord, 'url'>,
): Base => {
  const url = `https://${slug}.example`;
  const record = customs && { ...customs, url: `${records}/company/${slug}` };
  const customsEvidence = record
    ? record.matchedSuppliers.map((s) => ({
        quote: `${s.shipments} shipments from ${s.name}, ${s.country}`,
        url: record.url,
        source: 'customs' as const,
      }))
    : [];
  return {
    id: `${slug}.example`,
    url,
    company,
    country,
    buyerType,
    fitScore,
    sells,
    reasons,
    evidence: [...customsEvidence, ...quotes.map(([quote, path]) => ({ quote, url: `${url}${path}`, source: 'website' as const }))],
    foundVia: record ? `US customs records: buyers of ${record.matchedSuppliers[0].name}` : `web search: ${buyerType} terry towels ${country}`,
    ...(record && { customs: record }),
  };
};

const leads: Base[] = [
  base('harbor-hearth-linens', 'Harbor & Hearth Linens', 'United States', 'importer', 93, 'Private-label bath and hotel towels for US hospitality groups', [
    'Imports terry towels from two Pakistani mills that make what you make',
    'Buys hotel-weight terry, which matches your hotel range',
    'Asks suppliers for OEKO-TEX certification, which you hold',
  ], [
    ['All textile suppliers must hold OEKO-TEX Standard 100 certification.', '/suppliers'],
  ], {
    address: '400 Wharf Row, Charleston, SC 29401',
    totalShipments: 318,
    lastShipment: '2026-11-21',
    matchedSuppliers: [RAVI(142), CHENAB(61)],
    topSuppliers: [RAVI(142), CHENAB(61), sup('Anatolia Bath Textiles (sample)', 'Turkey', 58), sup('Kaveri Cotton Exports (sample)', 'India', 33)],
    importsFromPakistan: true,
  }),
  base('saltmarsh-home', 'Saltmarsh Home Co.', 'United States', 'brand', 88, 'Coastal-style home textiles sold online and through boutiques', [
    'Imports beach and bath towels from a Pakistani competitor every month',
    'Sells under its own brand, so it buys private label',
  ], [
    ['Our beach towels are made with long-staple cotton by our manufacturing partners abroad.', '/our-story'],
  ], {
    address: '12 Dune Road, Wilmington, NC 28401',
    totalShipments: 96,
    lastShipment: '2026-12-02',
    matchedSuppliers: [MARGALLA(74)],
    topSuppliers: [MARGALLA(74), sup('Lisbon Weave Ltd (sample)', 'Portugal', 15)],
    importsFromPakistan: true,
  }),
  base('northgate-bath-supply', 'Northgate Bath Supply Ltd', 'United Kingdom', 'wholesaler', 81, 'Towels, robes and bath linen for UK retailers and spas', [
    'Wholesales towels and bathrobes to independent UK retailers',
    'Lists organic cotton lines, a material you make',
  ], [
    ['Wholesale towels and robes for spas, salons and independent retailers.', '/'],
    ['Our organic cotton collection is woven for us overseas.', '/collections/organic'],
  ]),
  base('blue-prairie-dry-goods', 'Blue Prairie Dry Goods', 'United States', 'wholesaler', 77, 'General home goods wholesaler for Midwest stores', [
    'Imports kitchen towels and bath sets from a Pakistani competitor',
    'Range is broad, so towels are a smaller share of what it buys',
  ], [
    ['Kitchen towels, dish cloths and bath sets available by the case.', '/catalog/textiles'],
  ], {
    address: '2200 Grain Exchange Ave, Omaha, NE 68102',
    totalShipments: 410,
    lastShipment: '2026-10-30',
    matchedSuppliers: [CHENAB(38)],
    topSuppliers: [sup('Guangdong Housewares Co. (sample)', 'China', 201), sup('Delta Plastics Works (sample)', 'Vietnam', 77), CHENAB(38)],
    importsFromPakistan: true,
  }),
  base('pinecrest-trading', 'Pinecrest Trading Inc.', 'United States', 'importer', 72, 'Imports textiles and housewares for discount chains', [
    'Imports towels by the container for discount retail',
    'Price-led buyer: may not value your organic or GOTS lines',
  ], [
    ['Pinecrest imports full containers of housewares and textiles for value retailers.', '/'],
  ], {
    address: '88 Port Industrial Blvd, Newark, NJ 07114',
    totalShipments: 1204,
    lastShipment: '2026-12-05',
    matchedSuppliers: [RAVI(27), MARGALLA(12)],
    topSuppliers: [sup('Shenzhen Value Goods (sample)', 'China', 512), sup('Dhaka Knit Exports (sample)', 'Bangladesh', 188), RAVI(27)],
    importsFromPakistan: true,
  }),
  base('kestrel-hospitality-supply', 'Kestrel Hospitality Supply', 'United Kingdom', 'distributor', 68, 'Linen and amenities for hotels and serviced apartments', [
    'Distributes hotel towels in volume to UK hotel chains',
    'Publishes a supplier enquiry route for new mills',
  ], [
    ['Kestrel supplies over 300 hotels across the UK with towels, linen and amenities.', '/about-us'],
    ['Manufacturers wishing to supply Kestrel can contact our buying team.', '/suppliers'],
  ]),
  base('fernleigh-living', 'Fernleigh Living', 'United States', 'retailer', 61, 'Homeware retailer with 14 stores and an online shop', [
    'Imported towels from a Turkish mill that competes with you',
    'No shipment from Pakistan on record yet',
  ], [
    ['Fernleigh own-label towels, from 400 to 700 gsm.', '/bathroom/towels'],
  ], {
    address: null,
    totalShipments: 22,
    lastShipment: '2026-08-14',
    matchedSuppliers: [sup('Anatolia Bath Textiles (sample)', 'Turkey', 19)],
    topSuppliers: [sup('Anatolia Bath Textiles (sample)', 'Turkey', 19), sup('Lisbon Weave Ltd (sample)', 'Portugal', 3)],
    importsFromPakistan: false,
  }),
  base('oakmoor-outdoor', 'Oakmoor Outdoor', 'United States', 'retailer', 44, 'Camping and outdoor gear, including microfibre towels', [
    'Imports travel towels, but mostly microfibre rather than cotton terry',
  ], [
    ['Quick-dry microfibre travel towels in three sizes.', '/camping/towels'],
  ], {
    address: '5 Trailhead Way, Boulder, CO 80302',
    totalShipments: 57,
    lastShipment: '2026-09-09',
    matchedSuppliers: [MARGALLA(4)],
    topSuppliers: [sup('Ningbo Outdoor Gear (sample)', 'China', 49), MARGALLA(4)],
    importsFromPakistan: true,
  }),
];

const contacts: Record<string, Contact> = {
  'harbor-hearth-linens.example': {
    emails: ['sourcing@harbor-hearth-linens.example', 'hello@harbor-hearth-linens.example'],
    phones: ['+1 555 0142'],
    socials: ['https://linkedin.example/company/harbor-hearth-linens', 'https://instagram.example/harborhearth'],
    contactPage: 'https://harbor-hearth-linens.example/contact',
  },
  'saltmarsh-home.example': {
    emails: ['wholesale@saltmarsh-home.example'],
    phones: [],
    socials: ['https://instagram.example/saltmarshhome'],
    contactPage: 'https://saltmarsh-home.example/pages/contact',
  },
  'northgate-bath-supply.example': {
    emails: ['buying@northgate-bath-supply.example'],
    phones: [],
    socials: ['https://linkedin.example/company/northgate-bath'],
    contactPage: 'https://northgate-bath-supply.example/contact-us',
  },
  'blue-prairie-dry-goods.example': {
    emails: ['orders@blue-prairie-dry-goods.example'],
    phones: [],
    socials: [],
    contactPage: null,
  },
  'pinecrest-trading.example': {
    emails: [],
    phones: ['+1 555 0199'],
    socials: [],
    contactPage: 'https://pinecrest-trading.example/contact',
  },
};

const people: Record<string, Person[]> = {
  'harbor-hearth-linens.example': [
    { name: 'Dana Example', title: 'Director of Sourcing', linkedinUrl: 'https://linkedin.example/in/dana-example', location: 'Charleston, SC' },
    { name: 'Morgan Sampleton', title: 'Senior Buyer, Bath', linkedinUrl: 'https://linkedin.example/in/morgan-sampleton', location: null },
  ],
  'saltmarsh-home.example': [
    { name: 'Robin Placeholder', title: 'Head of Product', linkedinUrl: 'https://linkedin.example/in/robin-placeholder', location: 'Wilmington, NC' },
  ],
  'northgate-bath-supply.example': [],
};

const draftFor = (l: Base, first: string): Draft => ({
  subject: `Terry towels for ${l.company}: OEKO-TEX mill in Faisalabad`,
  body: `Dear ${first},\n\nI saw that ${l.company} offers ${l.sells.toLowerCase()}${
    l.customs ? `, and that you already import towels from Pakistan` : ''
  }. We are Indus Loom Towels, a vertically integrated mill in Faisalabad making bath, hotel and beach towels for private-label buyers, with OEKO-TEX Standard 100 and GOTS certification and 45 tonnes a month of capacity.\n\nIf useful, I can send a sample set in your current weights and colours, with FOB prices for a 20-foot container.\n\nKind regards,\nAyesha (sample)\nIndus Loom Towels`,
});

const call = (step: StepId, endpoint: string, credits: number, cached = false): RunEvent => ({
  type: 'call',
  step,
  call: { endpoint, credits: cached ? 0 : credits, cached },
});

const final = leads.map((l): Lead => {
  const c = contacts[l.id] ?? null;
  const p = people[l.id] ?? [];
  return { ...l, contact: c, people: p, draft: c ? draftFor(l, p[0]?.name.split(' ')[0] ?? 'Sir or Madam') : null };
});

const events: RunEvent[] = [
  { type: 'step', step: 'profile', status: 'start', message: 'Mapping indus-loom-towels.example' },
  call('profile', 'POST /maps', 1),
  { type: 'log', step: 'profile', message: 'Found 38 pages, reading 5' },
  ...profile.sourcePages.map(() => call('profile', 'POST /scrapes', 1)),
  { type: 'profile', profile },
  { type: 'step', step: 'profile', status: 'done', message: 'Profile ready' },

  { type: 'step', step: 'discover', status: 'start', message: 'Searching customs records for terry towels' },
  ...[0, 1, 2].map((i) => call('discover', 'POST /searches', 15, i === 1)),
  { type: 'log', step: 'discover', message: '3 competitor mills found in US customs records' },
  ...[0, 1, 2].map(() => call('discover', 'POST /scrapes', 1)),
  { type: 'log', step: 'discover', message: 'Web search for United Kingdom buyers' },
  ...[0, 1].map(() => call('discover', 'POST /searches', 15)),
  { type: 'log', step: 'discover', message: '24 candidates, 9 dropped as directories or mills' },
  { type: 'step', step: 'discover', status: 'done', message: '15 candidates' },

  { type: 'step', step: 'qualify', status: 'start', message: 'Reading 15 import records and sites' },
  ...[1, 0, 4, 2, 7, 3, 6, 5].flatMap((i): RunEvent[] => [
    call('qualify', 'POST /scrapes', 1),
    call('qualify', 'POST /scrapes', 1),
    { type: 'log', step: 'qualify', message: `Scored ${leads[i].id}` },
    { type: 'lead', lead: { ...leads[i], contact: null, people: [], draft: null } },
  ]),
  { type: 'log', step: 'qualify', message: '8 of 15 kept, 7 not a fit' },
  { type: 'step', step: 'qualify', status: 'done', message: '8 buyers kept' },

  { type: 'step', step: 'contacts', status: 'start', message: 'Reading contact pages' },
  ...final.slice(0, 6).flatMap((l): RunEvent[] => [
    call('contacts', 'POST /scrapes (@olostep/extract-emails)', 2),
    call('contacts', 'POST /scrapes (@olostep/extract-socials)', 2),
    { type: 'log', step: 'contacts', message: `Contact page read: ${l.id}` },
    { type: 'lead', lead: { ...l, people: [], draft: null } },
  ]),
  ...final.slice(0, 3).flatMap((l): RunEvent[] => [
    call('contacts', 'POST /searches (people)', 40),
    { type: 'log', step: 'contacts', message: `People search: ${l.company}` },
    { type: 'lead', lead: { ...l, draft: null } },
  ]),
  { type: 'step', step: 'contacts', status: 'done', message: '5 with contacts, 3 named people' },

  { type: 'step', step: 'draft', status: 'start', message: 'Drafting messages' },
  ...final.filter((l) => l.draft).flatMap((l): RunEvent[] => [
    { type: 'log', step: 'draft', message: `Drafted for ${l.company}` },
    { type: 'lead', lead: l },
  ]),
  { type: 'step', step: 'draft', status: 'done', message: '5 drafts' },
];

const calls = events.flatMap((e): OlostepCall[] => (e.type === 'call' ? [e.call] : []));

events.push({
  type: 'done',
  run: {
    id: 'sample-run',
    input: sampleInput,
    profile,
    leads: [...final].sort((a, b) => b.fitScore - a.fitScore),
    calls,
    creditsUsed: calls.reduce((n, c) => n + c.credits, 0),
    startedAt: '2026-12-12T09:00:00.000Z',
    finishedAt: '2026-12-12T09:03:40.000Z',
  },
});

export const sampleEvents = events;
