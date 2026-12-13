// The Buyer Radar pipeline. Fixed steps, each built on Olostep endpoints:
//   profile  - /scrapes + llm_extract on the exporter's site
//   discover - /scrapes + google-search parser to find competitors' customs pages, then /scrapes each
//   qualify  - /scrapes each buyer's customs page, score from the facts
//   contacts - /searches (people) for purchasing staff, google-search parser for the website
//   draft    - /scrapes (markdown) + /scrapes (llm_extract) on the buyer's own site

import { randomUUID } from 'node:crypto';
import { googleSearch, scrape, search, searchPeople, type Meter } from '../olostep';
import { canadaImporters, ukImporters, type RegisterImporter } from './registers';
import type {
  BuyerType,
  CustomsRecord,
  Draft,
  Emit,
  ExporterProfile,
  Lead,
  OlostepCall,
  Person,
  Run,
  RunInput,
  StepId,
  SupplierLink,
} from '../types';
import {
  CUSTOMS_SITE,
  fitScore,
  formatDate,
  looksLikeBuyer,
  monthsSince,
  parseTradePage,
  productClaim,
  productMatch,
  productMatcher,
  productProof,
  toSupplierLink,
  type TradeRow,
} from './customs';

const MAX_SUPPLIER_PAGES = 24;
const MAX_BUYERS = 24;
/** A competitor counts only if this share of its listed shipments is the exporter's product. */
const MIN_PRODUCT_SHARE = 0.3;
// The public demo (PUBLIC_DEMO=1) runs lean: a request there must end within 300 seconds, and
// strangers spend the credits. Measured there with the full budgets: 3 markets, 237 s, 785 credits.
const LEAN = process.env.PUBLIC_DEMO === '1';
const PEOPLE_SEARCHES = LEAN ? 3 : 6; // 40 credits each when people are found, 0 when not
const SITE_READS = LEAN ? 8 : 12; // 11 credits each
/** After this long, no new site read or people search starts; those leads keep their record and a plain draft. */
const SOFT_DEADLINE_MS = LEAN ? 170_000 : 600_000;
const WEB_LEADS_PER_MARKET = 4;
const REGISTER_LEADS_PER_MARKET = 10;
// Each register market (UK, Canada) gets its own smaller budget, so it does not take the US one.
const REGISTER_PEOPLE_SEARCHES = LEAN ? 1 : 3;
const REGISTER_SITE_READS = LEAN ? 4 : 6;

// Not buyers: marketplaces, directories, social and reference sites.
const BLOCKED_DOMAINS = [
  'importyeti.com', 'alibaba.com', 'amazon.com', 'ebay.com', 'walmart.com', 'etsy.com', 'indiamart.com',
  'made-in-china.com', 'globalsources.com', 'tradeindia.com', 'yellowpages.com', 'yelp.com', 'linkedin.com',
  'facebook.com', 'instagram.com', 'youtube.com', 'wikipedia.org', 'pinterest.com', 'reddit.com', 'x.com',
  'twitter.com', 'medium.com', 'bloomberg.com', 'dnb.com', 'zoominfo.com', 'mapquest.com', 'bbb.org',
  'opencorporates.com', 'linktr.ee', 'bizapedia.com', 'revenuebase.ai', 'importinfo.com', 'panjiva.com', 'volza.com', 'trademo.com', 'importgenius.com', 'seair.co.in',
];

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
};
const isBlocked = (url: string) => {
  const h = hostOf(url);
  return !h || BLOCKED_DOMAINS.some((d) => h === d || h.endsWith('.' + d));
};
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const strings = (v: unknown, max = 8): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()).slice(0, max) : [];
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

// ---- profile ----

const PROFILE_SCHEMA = {
  type: 'object',
  properties: {
    company_name: { type: 'string' },
    country: { type: 'string', description: 'Country where the company is based' },
    summary: { type: 'string', description: 'Two sentences at most: what the company makes and for whom' },
    products: { type: 'array', items: { type: 'string' }, description: 'Products the company makes, as named on the page' },
    materials: { type: 'array', items: { type: 'string' } },
    certifications: { type: 'array', items: { type: 'string' } },
    capacity: { type: 'string', description: 'Production capacity if stated, else empty' },
    customs_search_terms: {
      type: 'array',
      items: { type: 'string' },
      description:
        'One to three short generic names for the main products, as a shipping bill of lading would describe them, lower case, e.g. "terry towels", "soccer balls", "surgical scissors"',
    },
    hs_codes: {
      type: 'array',
      items: { type: 'string' },
      description:
        'One or two six-digit Harmonized System (HS) codes for the main product, digits only, most specific first, e.g. "630260" for cotton terry towels, "090240" for black tea in bulk',
    },
    competitor_countries: {
      type: 'array',
      items: { type: 'string' },
      description:
        "The four countries that export the most of these products to the United States, largest first, as English country names. Include the company's own country if it is one of them.",
    },
  },
  required: ['company_name', 'products', 'customs_search_terms'],
};

async function readProfile(url: string, meter: Meter): Promise<ExporterProfile> {
  const page = await scrape(url, { meter, extract: PROFILE_SCHEMA });
  const j = (page.json ?? {}) as Record<string, unknown>;
  const profile: ExporterProfile = {
    company: str(j.company_name) || hostOf(url),
    country: str(j.country), // empty when the site does not say; never guessed
    summary: str(j.summary),
    products: strings(j.products, 12),
    materials: strings(j.materials),
    certifications: strings(j.certifications),
    capacity: str(j.capacity) || null,
    searchTerms: strings(j.customs_search_terms, 3).map((t) => t.toLowerCase()),
    hsCodes: strings(j.hs_codes, 2).map((c) => c.replace(/\D/g, '')).filter((c) => c.length === 6),
    competitorCountries: strings(j.competitor_countries, 4),
    sourcePages: [url],
  };
  if (!profile.products.length || !profile.searchTerms.length) {
    throw new Error(`Could not read any products from ${url}. Try the page that lists the products.`);
  }
  return profile;
}

// ---- discover ----

interface Buyer {
  name: string;
  path: string;
  matched: (TradeRow & { supplier: string; supplierPath: string; supplierCountry: string | null })[];
}

/**
 * Search queries for competitor pages: makers of the same product anywhere, in the exporter's own
 * country, and in the countries that ship the most of it to the US. The countries come from the
 * exporter's profile, so this works for any product and origin. They only steer the search: every
 * buyer is still proven by the customs record itself.
 */
export function competitorQueries(profile: Pick<ExporterProfile, 'searchTerms' | 'country' | 'competitorCountries'>): string[] {
  const [main, second] = profile.searchTerms;
  const site = 'site:importyeti.com/supplier';
  const countries = [...new Set([profile.country, ...(profile.competitorCountries ?? [])].map((c) => c.trim().toLowerCase()).filter(Boolean))].slice(0, 4);
  return [
    `${site} ${main}`,
    ...countries.map((c) => `${site} ${main} ${c}`),
    ...(second ? (countries.length ? countries.slice(0, 2) : ['']).map((c) => `${site} ${second} ${c}`.trim()) : []),
  ];
}

async function findCompetitorPages(profile: ExporterProfile, meter: Meter): Promise<string[]> {
  const queries = competitorQueries(profile);
  const results = await Promise.all(queries.map((q) => googleSearch(q, { meter }).catch(() => [])));
  const own = norm(profile.company).split(' ')[0];
  const lists = results.map((list) =>
    list
      .map((r) => r.link.match(/^https:\/\/www\.importyeti\.com(\/supplier\/[^/?#]+)$/)?.[1])
      .filter((p): p is string => !!p && !(own.length > 3 && p.includes(own))),
  );
  // Round-robin across queries so each product term and origin is represented.
  const picked: string[] = [];
  for (let i = 0; picked.length < MAX_SUPPLIER_PAGES && lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      if (l[i] && !picked.includes(l[i]) && picked.length < MAX_SUPPLIER_PAGES) picked.push(l[i]);
    }
  }
  return picked;
}

const customsPage = (path: string, meter: Meter) =>
  scrape(CUSTOMS_SITE + path, { meter, waitMs: 4000, country: 'US', timeoutMs: 60_000, retries: 1 });

// ---- contacts ----

// Who decides on a new supplier: purchasing staff first, then the people who run the company.
const TITLE_TIERS = [
  /purchas|buyer|buying|sourcing|procure|merchandis|supply chain|import/i,
  /founder|owner|president|\bceo\b|chief executive|chairman|managing director|general manager|principal/i,
  /product develop|operations|\bcoo\b/i,
];
const NOT_A_DECIDER = /sales|account|customer|warehouse|driver|design|marketing|assistant to|intern\b/i;

/** Rank of a job title for supplier decisions: 0 is best, -1 means not relevant. */
export function titleRank(title: string): number {
  const tier = TITLE_TIERS.findIndex((re) => re.test(title));
  return tier > 0 && NOT_A_DECIDER.test(title) ? -1 : tier;
}

const SUFFIX = /\b(inc|llc|ltd|limited|corp|corporation|co|company|the)\b/g;
/** Name without legal form: "Dillards Inc" -> "dillards". */
const coreName = (name: string) => norm(name).replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();

/** True when a website's domain looks like the company's own: "American Dawn" ~ americandawn.com. */
export function domainMatches(company: string, url: string): boolean {
  const host = hostOf(url).replace(/[^a-z0-9.]/g, '');
  const label = host.split('.')[0] ?? '';
  const tokens = coreName(company).split(' ').filter(Boolean);
  if (!label || !tokens.length) return false;
  if (tokens.length > 1 && label.includes(tokens[0] + tokens[1])) return true;
  // One distinctive word: the domain must start with it ("kassatex.com", not "themonarchgroup.com").
  return tokens[0].length >= 6 && label.startsWith(tokens[0]);
}

const sameCompany = (a: string, b: string) => {
  const x = coreName(a);
  const y = coreName(b);
  return !!x && !!y && (x === y || x.startsWith(y + ' ') || y.startsWith(x + ' '));
};

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
/** Country code at the end of a People Search headquarter string: "..., 90220, US" -> "US". */
const hqCountry = (hq: string) => hq.match(/,\s*([A-Z]{2})\s*$/)?.[1] ?? null;

const STATES: Record<string, string> = {
  alabama: 'al', alaska: 'ak', arizona: 'az', arkansas: 'ar', california: 'ca', colorado: 'co', connecticut: 'ct',
  delaware: 'de', florida: 'fl', georgia: 'ga', hawaii: 'hi', idaho: 'id', illinois: 'il', indiana: 'in', iowa: 'ia',
  kansas: 'ks', kentucky: 'ky', louisiana: 'la', maine: 'me', maryland: 'md', massachusetts: 'ma', michigan: 'mi',
  minnesota: 'mn', mississippi: 'ms', missouri: 'mo', montana: 'mt', nebraska: 'ne', nevada: 'nv', 'new hampshire': 'nh',
  'new jersey': 'nj', 'new mexico': 'nm', 'new york': 'ny', 'north carolina': 'nc', 'north dakota': 'nd', ohio: 'oh',
  oklahoma: 'ok', oregon: 'or', pennsylvania: 'pa', 'rhode island': 'ri', 'south carolina': 'sc', 'south dakota': 'sd',
  tennessee: 'tn', texas: 'tx', utah: 'ut', vermont: 'vt', virginia: 'va', washington: 'wa', 'west virginia': 'wv',
  wisconsin: 'wi', wyoming: 'wy', 'district of columbia': 'dc',
};
const STATE_CODES = new Set(Object.values(STATES));

/** US state of an address as a two-letter code, or null: "Vernon, California, 90058, US" -> "ca". */
export function usState(address: string): string | null {
  const a = address.toLowerCase();
  const parts = a.split(',').map((p) => p.trim());
  // Street and city names contain state names ("Washington Ave", "Kansas City"), so a state counts
  // only right before the ZIP code or as a whole comma-separated part. Codes win over names.
  const beforeZip = [...a.matchAll(/\b([a-z]{2})[\s,-]+\d{5}\b/g)].map((m) => m[1]).find((c) => STATE_CODES.has(c));
  if (beforeZip) return beforeZip;
  const named = Object.keys(STATES).find((n) => new RegExp(`\\b${n}[\\s,-]+\\d{5}\\b`).test(a));
  if (named) return STATES[named];
  const part = parts.find((p) => STATE_CODES.has(p)) ?? parts.find((p) => p in STATES);
  return part ? (STATES[part] ?? part) : null;
}

/**
 * Guards against namesakes. The People Search company must sit where the customs record says the
 * buyer is: same ZIP code, or same US state. Abroad: postal code plus one more number.
 */
export function sameAddress(hq: string, customsAddress: string | null): boolean {
  const theirs = new Set((customsAddress ?? '').match(/\d+/g) ?? []);
  const shared = new Set((hq.match(/\d+/g) ?? []).filter((n) => theirs.has(n)));
  const zip = [...shared].some((n) => n.length === 5);
  if (hqCountry(hq) !== 'US') return zip && shared.size >= 2;
  if (zip) return true;
  const a = usState(hq);
  const b = usState(customsAddress ?? '');
  // No state on the customs record: nothing to check against. Otherwise the states must agree.
  return !b ? true : a === b;
}

const firstSentence = (text: string) => {
  const s = text.replace(/\s+/g, ' ').trim();
  const end = s.search(/[.!?](\s|$)/);
  return (end > 0 ? s.slice(0, end + 1) : s).slice(0, 220);
};

/** The customs or register page that proves the lead; its link until a website of its own is verified. */
const recordUrl = (lead: Lead): string | undefined => lead.customs?.url ?? lead.register?.url;

/**
 * Namesake guard for UK and Canadian register leads: the People Search company must be in the same
 * country and share the postcode or the town with the register address.
 */
export function sameRegisterPlace(hq: string, r: { address: string | null; localities: string[]; countryCode: string }): boolean {
  if (hqCountry(hq) !== r.countryCode || !r.address) return false;
  const squeeze = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const postcode = squeeze(r.address.split(',').at(-1) ?? '');
  if (postcode.length >= 5 && squeeze(hq).includes(postcode)) return true;
  const parts = hq.split(',').map((p) => norm(p));
  return r.localities.some((town) => norm(town).length >= 4 && parts.includes(norm(town)));
}

// ---- draft ----

const BUYER_TYPES: BuyerType[] = ['importer', 'wholesaler', 'distributor', 'retailer', 'brand'];
const toBuyerType = (v: unknown): BuyerType => BUYER_TYPES.find((t) => str(v).toLowerCase().includes(t)) ?? 'other';

/**
 * The one sentence about the buyer that the draft states as fact. Built only from the customs
 * record: it names a product only when the buyer's own record lists it.
 */
function customsSentence(lead: Lead): string {
  const r = lead.register;
  // Register leads: the sentence names the official product description, not the exporter's own term.
  if (r?.monthsActive) return `UK customs records show ${lead.company} imported ${r.product} in ${r.monthsActive} of the last ${r.period} months.`;
  if (r) return `Government of Canada trade data lists ${lead.company} among the major importers of ${r.product}${r.year ? ` in ${r.year}` : ''}.`;
  const c = lead.customs;
  const top = c?.matchedSuppliers[0];
  if (!c || !top) return '';
  const from = top.country ? ` from ${top.country}` : '';
  return c.product
    ? `US customs records show ${lead.company} already imports ${c.product}${from}.`
    : `US customs records show ${lead.company} already imports from ${top.name}${top.country ? ` in ${top.country}` : ''}.`;
}

const signature = (profile: ExporterProfile) =>
  `\n\nRegards,\n[Your name]\n${profile.company}\n${profile.sourcePages[0] ?? ''}`.trimEnd();

/** The model's email body with any sign-off of its own removed, then ours added. */
const signed = (body: string, profile: ExporterProfile) =>
  body.replace(/\n+\s*(best regards|kind regards|warm regards|regards|sincerely|best|thank you|thanks)[,.!]?\s*(\n[\s\S]*)?$/i, '').trimEnd() +
  signature(profile);

function siteSchema(profile: ExporterProfile, lead: Lead) {
  const greeting = lead.people[0] ? `Address it to ${lead.people[0].name.split(' ')[0]}.` : 'Start with "Hello,".';
  const fact = customsSentence(lead);
  const customsFact = fact ? `Include this sentence unchanged, it is a verified fact: "${fact}"` : '';
  const about = [
    `${profile.company}${profile.country ? ` (${profile.country})` : ''}`,
    `makes ${profile.products.slice(0, 4).join(', ')}`,
    profile.certifications.length ? `certifications: ${profile.certifications.slice(0, 3).join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('; ');
  return {
    type: 'object',
    properties: {
      company_name: { type: 'string', description: 'The company name as written on the page' },
      sells_related_products: {
        type: 'boolean',
        description: `true only if the page shows this company sells, distributes or uses ${profile.searchTerms.join(', ')} or closely related products`,
      },
      what_they_sell: { type: 'string', description: 'One sentence on what this company sells and to whom' },
      buyer_type: { type: 'string', description: 'One of: importer, wholesaler, distributor, retailer, brand, manufacturer, other' },
      evidence_quote: {
        type: 'string',
        description: `One short sentence copied word for word from the page that shows they sell products like ${profile.searchTerms.join(' or ')}`,
      },
      fit_score: {
        type: 'integer',
        description: `0-100: how likely this company would buy ${profile.searchTerms.join(' or ')} from an overseas manufacturer`,
      },
      email_subject: {
        type: 'string',
        description: `Subject line in English, sentence case, for a first-contact email to this company from ${profile.company}`,
      },
      email_body: {
        type: 'string',
        description: `Write a first-contact email of at most 100 words to this company from ${about}. ${greeting} Mention one specific product line or customer segment named on this page. ${customsFact} End by offering a price list and samples. Write in English only, product names in lower case. Plain tone, no flattery. Do not write a closing line or signature. Do not invent facts about either company.`,
      },
    },
    required: ['sells_related_products', 'what_they_sell', 'buyer_type', 'evidence_quote', 'email_subject', 'email_body'],
  };
}

/** Used when the buyer's site cannot be read. Every sentence comes from recorded facts. */
function templateDraft(profile: ExporterProfile, lead: Lead): Draft {
  const who = lead.people[0] ? `Hello ${lead.people[0].name.split(' ')[0]},` : 'Hello,';
  const fact = customsSentence(lead) || `I am writing because ${lead.company} sells products we manufacture.`;
  const certs = profile.certifications.length ? ` We hold ${profile.certifications.slice(0, 2).join(' and ')}.` : '';
  const term = profile.searchTerms[0];
  const products = profile.products.slice(0, 3).join(', ').toLowerCase();
  const where = profile.country ? ` in ${profile.country}` : '';
  return {
    subject: `${term[0].toUpperCase()}${term.slice(1)} from ${profile.company}${profile.country ? `, ${profile.country}` : ''}`,
    body: `${who}\n\n${fact} We are ${profile.company} and we make ${products}${where}.${certs}\n\nMay I send you our price list and samples?${signature(profile)}`,
  };
}

/** Scrape a buyer's site once, no retries. Some sites answer only on the www host. */
async function readSite(url: string, meter: Meter, extract?: Record<string, unknown>) {
  const opts = { meter, extract, timeoutMs: extract ? 60_000 : 45_000, retries: 0 };
  try {
    return await scrape(url, opts);
  } catch (err) {
    const u = new URL(url);
    if (!/invalid_url/.test((err as Error).message) || u.hostname.startsWith('www.')) throw err;
    u.hostname = 'www.' + u.hostname;
    return scrape(u.href, opts);
  }
}

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const NOT_EMAIL = /\.(png|jpe?g|gif|svg|webp)$|@(example|sentry|wixpress|domain|x+)\.|^(your|name|email|x+)@/i;

export function emailsIn(text: string): string[] {
  const found = (text.match(EMAIL) ?? []).map((e) => e.toLowerCase()).filter((e) => !NOT_EMAIL.test(e));
  return [...new Set(found)].slice(0, 5);
}

/** True when the quote really appears in the page text (ignoring case, punctuation and spacing). */
export function quoteInText(quote: string, text: string): boolean {
  const q = norm(quote);
  return q.length >= 12 && norm(text).includes(q);
}

// ---- the run ----

export async function runPipeline(input: RunInput, emit: Emit): Promise<Run> {
  const startedAt = new Date().toISOString();
  const late = () => Date.now() - Date.parse(startedAt) > SOFT_DEADLINE_MS;
  const calls: OlostepCall[] = [];
  const leads = new Map<string, Lead>();
  let step: StepId = 'profile';
  const meter: Meter = (call) => {
    calls.push(call);
    emit({ type: 'call', step, call });
  };
  const begin = (s: StepId, message: string) => {
    step = s;
    emit({ type: 'step', step: s, status: 'start', message });
  };
  const done = (message: string) => emit({ type: 'step', step, status: 'done', message });
  const log = (message: string) => emit({ type: 'log', step, message });
  const put = (lead: Lead) => {
    leads.set(lead.id, lead);
    emit({ type: 'lead', lead });
  };
  const ranked = () => [...leads.values()].sort((a, b) => b.fitScore - a.fitScore);

  // 1. profile
  begin('profile', `Reading ${input.url}`);
  const profile = await readProfile(input.url, meter);
  emit({ type: 'profile', profile });
  done(`${profile.company}: ${profile.searchTerms.join(', ')}`);

  // 2. discover
  begin('discover', `Searching US customs records for suppliers of ${profile.searchTerms.join(', ')}`);
  const supplierPaths = await findCompetitorPages(profile, meter);
  log(`Found ${supplierPaths.length} competitor suppliers. Reading who they ship to.`);
  const buyers = new Map<string, Buyer>();
  // Only the main product decides who is a buyer; the other terms just widen the competitor search.
  const words = productMatcher(profile.searchTerms.slice(0, 1));
  await pool(supplierPaths, 6, async (path) => {
    try {
      const supplier = parseTradePage((await customsPage(path, meter)).markdown ?? '', 'company');
      const share = productMatch(supplier, words).share;
      if (share < MIN_PRODUCT_SHARE) {
        log(`${supplier.name || path}: mostly other products, skipped`);
        return;
      }
      // Supplier addresses end in a two-letter country code ("... Madurai Tn 625022 In").
      const code = (supplier.address ?? '').match(/\b([A-Za-z]{2})\s*$/)?.[1].toUpperCase();
      const named = code ? regionNames.of(code) : undefined;
      const origin = named && named !== code && named !== 'Unknown Region' ? named : null;
      for (const row of supplier.rows) {
        if (!looksLikeBuyer(row.name)) continue;
        const b = buyers.get(row.path) ?? { name: row.name, path: row.path, matched: [] };
        b.matched.push({ ...row, supplier: supplier.name, supplierPath: path, supplierCountry: origin });
        buyers.set(row.path, b);
      }
      log(`${supplier.name}: ${supplier.rows.length} US customers, ${Math.round(share * 100)}% of shipments are ${profile.searchTerms[0]}`);
    } catch (err) {
      log(`Skipped ${path}: ${(err as Error).message.slice(0, 80)}`);
    }
  });
  // A competitor can appear as a consignee of another competitor. It is not a buyer.
  const competitorSlugs = new Set(supplierPaths.map((p) => p.split('/').at(-1)));
  // Nor is a competitor's own US arm ("Nandan Global" importing from "Nandan Terry").
  const first = (name: string) => coreName(name).split(' ')[0] ?? '';
  const ownArm = (b: Buyer) => first(b.name).length >= 4 && b.matched.some((m) => first(m.supplier) === first(b.name));
  const shortlist = [...buyers.values()]
    .filter((b) => !competitorSlugs.has(b.path.split('/').at(-1)) && !ownArm(b))
    .sort((a, b) => b.matched.reduce((n, m) => n + m.shipments, 0) - a.matched.reduce((n, m) => n + m.shipments, 0))
    .slice(0, MAX_BUYERS);

  // Other markets: customs data covers US imports only, so use web search there.
  const webCandidates: { url: string; title: string; market: string; query: string }[] = [];
  const otherMarkets = input.markets.filter((m) => !/^(us|usa|u\.s\.a?\.?|united states( of america)?)$/i.test(m.trim()));
  // The UK and Canada publish which companies import each product, so those markets get proof too.
  const registerOf = (m: string) => (/^(uk|united kingdom|great britain)$/i.test(m.trim()) ? 'uk' : /^canada$/i.test(m.trim()) ? 'canada' : null);
  // The register's official description of the HS code must name the exporter's product, or the
  // code is wrong. Words of 4+ letters match as word starts ("towel" matches "towelling"); the main
  // product word may be 3 letters ("tea") and then must match as a whole word.
  const termWords = profile.searchTerms.map((t) => t.toLowerCase().split(/[^a-z]+/).filter(Boolean));
  const stems = [...new Set(termWords.flat().filter((w) => w.length >= 4).map((w) => w.replace(/s$/, '')))];
  const mainWord = termWords[0]?.at(-1) ?? '';
  const namesProduct = (description: string) =>
    (stems.length > 0 && new RegExp(`\\b(${stems.join('|')})`, 'i').test(description)) ||
    (mainWord.length === 3 && new RegExp(`\\b${mainWord}s?\\b`, 'i').test(description));
  const registerLeads: Lead[] = [];
  const webMarkets: string[] = [];
  for (const market of otherMarkets) {
    const kind = registerOf(market);
    let found: RegisterImporter[] = [];
    for (const hs of kind ? (profile.hsCodes ?? []) : []) {
      try {
        found = kind === 'uk' ? await ukImporters(hs, log) : await canadaImporters(hs, meter, log);
      } catch (err) {
        log(`${market} import register lookup failed: ${(err as Error).message.slice(0, 80)}`);
      }
      if (found.length && !namesProduct(found[0].record.product)) {
        log(`HS ${hs} is "${found[0].record.product}", not ${profile.searchTerms[0]}: not used`);
        found = [];
      }
      if (found.length) break;
    }
    if (!found.length) {
      // No register for this market, or nothing usable in it: fall back to web search.
      if (kind) log(`No import register records for ${market}: using web search`);
      webMarkets.push(market);
      continue;
    }
    // The Canadian list is alphabetical with equal scores: take an even spread, not just the top.
    const n = Math.min(REGISTER_LEADS_PER_MARKET, found.length);
    const picked = kind === 'uk' ? found.slice(0, n) : Array.from({ length: n }, (_, k) => found[Math.floor((k * found.length) / n)]);
    for (const f of picked) {
      registerLeads.push({
        id: `${f.record.countryCode}:${norm(f.name)}:${norm((f.record.address ?? '').split(',').at(-1) ?? '')}`,
        url: f.record.url,
        company: f.name,
        country: f.record.country,
        buyerType: 'importer',
        sells: '',
        fitScore: f.fitScore,
        reasons: f.reasons,
        evidence: [{ quote: f.proof, url: f.record.url, source: 'register' }],
        foundVia: f.record.source,
        register: f.record,
        contact: null,
        people: [],
        draft: null,
      });
    }
  }
  for (const market of webMarkets) {
    const query = `${profile.searchTerms[0]} importer wholesale distributor ${market}`;
    try {
      const links = await search(query, { meter, limit: 10, excludeDomains: BLOCKED_DOMAINS });
      const seen = new Set<string>([hostOf(input.url)]);
      for (const l of links) {
        const h = hostOf(l.url);
        if (isBlocked(l.url) || seen.has(h)) continue;
        seen.add(h);
        webCandidates.push({ url: `https://${h}`, title: l.title, market, query });
        if (seen.size > WEB_LEADS_PER_MARKET) break;
      }
    } catch (err) {
      log(`Web search for ${market} failed: ${(err as Error).message.slice(0, 80)}`);
    }
  }
  done(`${buyers.size} US importers buy from these competitors. Keeping the top ${shortlist.length}.`);

  // 3. qualify
  begin('qualify', `Reading the import record of ${shortlist.length} buyers`);
  const home = profile.country ? new RegExp(profile.country.replace(/[^a-z ]/gi, ''), 'i') : null;
  await pool(shortlist, 6, async (b) => {
    const matchedSuppliers = b.matched
      .map((m) => ({ name: m.supplier, country: m.supplierCountry, shipments: m.shipments, url: CUSTOMS_SITE + m.supplierPath }))
      .sort((x, y) => y.shipments - x.shipments);
    const customs: CustomsRecord = {
      url: CUSTOMS_SITE + b.path,
      address: null,
      totalShipments: null,
      lastShipment: null,
      matchedSuppliers,
      topSuppliers: [],
      importsFromHome: false,
      product: null,
    };
    let proof: string | null = null;
    let homeSupplier: SupplierLink | undefined;
    try {
      const page = parseTradePage((await customsPage(b.path, meter)).markdown ?? '', 'supplier');
      const lines = productMatch(page, words).lines;
      if (page.products.length && !lines.length) {
        log(`${b.name}: its record lists no ${profile.searchTerms[0]}, dropped`);
        return;
      }
      if (monthsSince(page.lastShipment) > 36 && page.lastShipment) {
        log(`${b.name}: no shipment in three years, dropped`);
        return;
      }
      proof = lines[0] ? productProof(lines[0], words) : null;
      customs.product = productClaim(lines, profile.searchTerms.slice(0, 1), words);
      customs.address = page.address;
      customs.totalShipments = page.totalShipments;
      customs.lastShipment = page.lastShipment;
      // Its largest suppliers, plus its largest supplier in the exporter's country if not among them.
      const homeRow = home ? page.rows.find((r) => home.test(r.country ?? '')) : undefined;
      homeSupplier = homeRow && toSupplierLink(homeRow);
      const top = page.rows.slice(0, 6);
      customs.topSuppliers = (homeRow && !top.includes(homeRow) ? [...top.slice(0, 5), homeRow] : top).map(toSupplierLink);
      // The buyer's own record names each supplier's country.
      for (const s of matchedSuppliers) {
        s.country = page.rows.find((r) => CUSTOMS_SITE + r.path === s.url)?.country ?? s.country;
      }
    } catch (err) {
      log(`No import record page for ${b.name}: ${(err as Error).message.slice(0, 80)}`);
    }
    const top = matchedSuppliers[0];
    homeSupplier ??= home ? matchedSuppliers.find((s) => home.test(s.country ?? '')) : undefined;
    customs.importsFromHome = !!homeSupplier;
    const reasons = [
      `Imported ${top.shipments.toLocaleString('en-US')} shipments from ${top.name}${top.country ? ` (${top.country})` : ''}, one of your competitors`,
      matchedSuppliers.length > 1 ? `Buys from ${matchedSuppliers.length} of your competitors` : '',
      customs.product ? `Its own import record lists ${customs.product}` : '',
      homeSupplier ? `Already buys from ${profile.country}: ${homeSupplier.name} (${homeSupplier.shipments.toLocaleString('en-US')} shipments)` : '',
      customs.lastShipment ? `Last shipment seen ${formatDate(customs.lastShipment)}` : '',
    ].filter(Boolean);
    put({
      id: b.path,
      url: customs.url,
      company: b.name,
      country: 'United States',
      buyerType: 'importer',
      sells: '',
      fitScore: fitScore(customs, !!proof),
      reasons,
      evidence: [
        ...matchedSuppliers.slice(0, 3).map((s) => ({
          quote: `${b.name}: ${s.shipments.toLocaleString('en-US')} shipments from ${s.name}`,
          url: s.url,
          source: 'customs' as const,
        })),
        ...(proof ? [{ quote: proof, url: customs.url, source: 'customs' as const }] : []),
      ],
      foundVia: 'US customs records',
      customs,
      contact: null,
      people: [],
      draft: null,
    });
  });
  for (const lead of registerLeads) put(lead);
  done(`${leads.size} buyers scored from customs facts`);

  // 4. contacts
  begin('contacts', 'Looking up purchasing staff and websites');
  // Budgets are per market: rank each lead among the leads of its own market.
  const market = (l: Lead) => l.register?.country ?? 'United States';
  const rankInMarket = (lead: Lead, among: Lead[]) => among.filter((l) => market(l) === market(lead)).findIndex((l) => l.id === lead.id);
  await pool(ranked(), 6, async (lead) => {
    const rank = rankInMarket(lead, ranked());
    const searches = lead.register ? REGISTER_PEOPLE_SEARCHES : PEOPLE_SEARCHES;
    let website = '';
    let sells = '';
    let people: Person[] = [];
    let country = lead.country;
    try {
      // Very short names ("E&E") match too many companies to search on.
      if (rank < searches && !late() && coreName(lead.company).replace(/ /g, '').length >= 4) {
        const hits = (await searchPeople({ current_employer: coreName(lead.company) }, { meter })).filter(
          (h) =>
            h.linkedin_url &&
            sameCompany(h.company?.name ?? '', lead.company) &&
            (lead.register
              ? sameRegisterPlace(h.company?.headquarter ?? '', lead.register)
              : sameAddress(h.company?.headquarter ?? '', lead.customs?.address ?? null)),
        );
        people = hits
          .filter((h) => h.full_name && titleRank(h.title ?? '') >= 0)
          .sort((a, b) => titleRank(a.title ?? '') - titleRank(b.title ?? ''))
          .slice(0, 3)
          .map((h) => ({ name: h.full_name ?? '', title: h.title ?? '', linkedinUrl: h.linkedin_url!, location: h.location ?? null }));
        const co = hits[0]?.company;
        website = co?.domain ? `https://${co.domain}` : co?.website && !isBlocked(co.website) ? co.website : '';
        sells = co?.overview ? firstSentence(co.overview) : '';
        const code = hqCountry(co?.headquarter ?? '');
        if (!lead.register && code && code !== 'US') country = regionNames.of(code) ?? country;
      }
      if (!website) {
        const place = lead.register
          ? `${lead.register.localities.at(-1) ?? ''} ${lead.register.country}`
          : (lead.customs?.address ?? '').split(',').slice(-3, -1).join(' ');
        const results = await googleSearch(`${lead.company} ${place}`.trim(), { meter });
        const hit = results.find((r) => !isBlocked(r.link) && domainMatches(lead.company, r.link));
        if (hit) website = new URL(hit.link).origin;
      }
    } catch (err) {
      log(`Contact lookup failed for ${lead.company}: ${(err as Error).message.slice(0, 80)}`);
    }
    put({
      ...lead,
      url: website && /^https?:\/\//.test(website) ? website : lead.url,
      sells: sells || lead.sells,
      country,
      people,
      contact: { emails: [], phones: [], socials: [], contactPage: null },
    });
  });
  done(`${[...leads.values()].filter((l) => l.people.length).length} buyers with a named purchasing contact`);

  // 5. draft: read each buyer's own site, verify a quote, draft the message.
  const withSite = ranked().filter((l) => l.url !== recordUrl(l));
  const toRead = withSite.filter((l) => rankInMarket(l, withSite) < (l.register ? REGISTER_SITE_READS : SITE_READS));
  begin('draft', `Reading ${toRead.length + webCandidates.length} buyer sites`);
  await pool(toRead, 6, async (lead) => {
    try {
      if (late()) throw new Error('skipped, the run is out of time');
      const [text, extracted] = await Promise.all([
        readSite(lead.url, meter).catch(() => null),
        readSite(lead.url, meter, siteSchema(profile, lead)),
      ]);
      const j = (extracted.json ?? {}) as Record<string, unknown>;
      const md = text?.markdown ?? '';
      const quote = str(j.evidence_quote);
      if (j.sells_related_products === false || j.sells_related_products === 'false') {
        // Wrong website (a namesake). Keep the customs-backed lead, drop the site.
        log(`${lead.url} does not look like ${lead.company}, ignored`);
        // The contacts came from the same company match as the site, so they go too.
        const noSite = { ...lead, url: recordUrl(lead) ?? lead.url, sells: '', people: [], country: lead.register?.country ?? 'United States' };
        put({ ...noSite, draft: templateDraft(profile, noSite) });
        return;
      }
      put({
        ...lead,
        company: sameCompany(str(j.company_name), lead.company) ? str(j.company_name) : lead.company,
        sells: str(j.what_they_sell) || lead.sells,
        buyerType: toBuyerType(j.buyer_type) === 'other' ? lead.buyerType : toBuyerType(j.buyer_type),
        evidence: quoteInText(quote, md) ? [...lead.evidence, { quote, url: lead.url, source: 'website' }] : lead.evidence,
        contact: { emails: emailsIn(md), phones: [], socials: [], contactPage: null },
        draft: str(j.email_body)
          ? { subject: str(j.email_subject) || templateDraft(profile, lead).subject, body: signed(str(j.email_body), profile) }
          : templateDraft(profile, lead),
      });
    } catch (err) {
      const message = (err as Error).message;
      log(`Could not read ${lead.url}: ${message.slice(0, 80)}`);
      // A dead domain is not worth showing; fall back to the customs record link.
      // An unread site stays only if its domain is the company's name.
      const keep = !/invalid_url/.test(message) && domainMatches(lead.company, lead.url);
      const url = keep ? lead.url : (recordUrl(lead) ?? lead.url);
      put({ ...lead, url, draft: templateDraft(profile, lead) });
    }
  });
  // A website we did not read is not verified, so it is not shown.
  for (const lead of ranked()) {
    const record = recordUrl(lead);
    if (record && lead.url !== record && !toRead.some((l) => l.id === lead.id)) put({ ...lead, url: record });
  }
  // Web-search leads have no customs record, so they are kept only with a verified quote.
  await pool(webCandidates, 4, async (c) => {
    try {
      const stub: Lead = {
        id: hostOf(c.url), url: c.url, company: c.title, country: c.market, buyerType: 'other', sells: '', fitScore: 0,
        reasons: [], evidence: [], foundVia: `Web search: ${c.query}`, contact: null, people: [], draft: null,
      };
      const [text, extracted] = await Promise.all([
        readSite(c.url, meter),
        readSite(c.url, meter, siteSchema(profile, stub)),
      ]);
      const j = (extracted.json ?? {}) as Record<string, unknown>;
      const md = text.markdown ?? '';
      const quote = str(j.evidence_quote);
      const type = toBuyerType(j.buyer_type);
      // Kept only when the quote is really on the page and really names the product.
      if (type === 'other' || j.sells_related_products === false || !quoteInText(quote, md) || !words.any.test(quote)) return;
      const lead = { ...stub, company: str(j.company_name) || hostOf(c.url) };
      put({
        ...stub,
        company: str(j.company_name) || hostOf(c.url),
        buyerType: type,
        sells: str(j.what_they_sell),
        // No customs proof, so cap below the customs-backed leads.
        fitScore: Math.round(Math.min(100, Math.max(0, Number(j.fit_score) || 0)) * 0.6),
        reasons: [`Sells ${profile.searchTerms[0]} in ${c.market} (their site)`, 'No customs record: not a US importer'],
        evidence: [{ quote, url: c.url, source: 'website' }],
        contact: { emails: emailsIn(md), phones: [], socials: [], contactPage: null },
        draft: str(j.email_body)
          ? { subject: str(j.email_subject) || templateDraft(profile, lead).subject, body: signed(str(j.email_body), profile) }
          : templateDraft(profile, lead),
      });
    } catch (err) {
      log(`Could not read ${c.url}: ${(err as Error).message.slice(0, 80)}`);
    }
  });
  // Rank by what the exporter can act on: a buyer we could not reach goes below one we could.
  for (const lead of [...leads.values()]) {
    const reachable = !!lead.contact?.emails.length || lead.people.length > 0;
    const ownSite = lead.url !== recordUrl(lead);
    const fitScore = recordUrl(lead) ? Math.max(0, Math.min(100, lead.fitScore + (reachable ? 5 : 0) - (ownSite ? 0 : 12))) : lead.fitScore;
    if (!lead.draft || fitScore !== lead.fitScore) put({ ...lead, fitScore, draft: lead.draft ?? templateDraft(profile, lead) });
  }
  done(`${leads.size} leads ready`);

  const run: Run = {
    id: randomUUID().replace(/-/g, '').slice(0, 16), // unguessable: the id is the only key to a saved run
    input,
    profile,
    leads: ranked(),
    calls,
    creditsUsed: calls.reduce((n, c) => n + c.credits, 0),
    startedAt,
    finishedAt: new Date().toISOString(),
  };
  emit({ type: 'done', run });
  return run;
}
