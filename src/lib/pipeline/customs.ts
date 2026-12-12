// Parsers for public US customs-record pages (importyeti.com), as returned by an Olostep
// markdown scrape. A supplier page lists the US companies that import from that supplier;
// a company page lists the suppliers that company imports from.

import type { CustomsRecord, SupplierLink } from '../types';

export const CUSTOMS_SITE = 'https://www.importyeti.com';

export interface TradeRow {
  name: string;
  /** Path on the customs site, e.g. /company/american-dawn */
  path: string;
  /** Last location link on the row: the country. */
  country: string | null;
  shipments: number;
}

export interface TradePage {
  name: string;
  address: string | null;
  totalShipments: number | null;
  /** MM/DD/YYYY as printed on the page. */
  lastShipment: string | null;
  rows: TradeRow[];
  /** Product lines from the "HTS codes" table: what was actually shipped. */
  products: ProductLine[];
}

export interface ProductLine {
  code: string;
  description: string;
  shipments: number;
  /** Goods description copied from one bill of lading. */
  sample: string;
}

function clean(md: string): string {
  return md
    .replace(/\r/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '') // images
    .replace(/\u200c/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{2,}/g, '\n');
}

const toInt = (s: string) => Number(s.replace(/,/g, ''));

/**
 * Parse a supplier page (rows are its customers, kind = "company") or a company page
 * (rows are its suppliers, kind = "supplier").
 */
export function parseTradePage(markdown: string, kind: 'company' | 'supplier'): TradePage {
  const md = clean(markdown);

  // First line: "<name> - <address> - company Report - Import Yeti"
  const title = md.split('\n', 1)[0] ?? '';
  const t = title.match(/^(.*?) - (.*) - (?:company|supplier) Report - Import Yeti/i);
  // Some pages come back without the title line; the name is then the underlined heading.
  const name = (t?.[1] ?? md.match(/\n([^\n[]+)\n=+\n/)?.[1] ?? '').trim();
  const address = (t?.[2] ?? md.match(/\nNameAddress\n([^\n]+)/)?.[1])?.trim() || null;

  const total = md.match(/Total Sea Shipments\s+([\d,]+)/);
  const last = md.match(/Last Shipment Spotted\s+(\d{2}\/\d{2}\/\d{4})/);

  // Row: [Name](/company/slug)\n[City](/location/...), [Country](/location/...)\n1,234
  const rowRe = new RegExp(
    String.raw`\[([^\]\n]+)\]\((\/${kind}\/[^)#\s]+)\)\s*\n((?:\[[^\]\n]+\]\(\/location\/[^)]+\),?\s*)+)\n([\d,]+)\n`,
    'g',
  );
  // Only the summary table. The page also has a recent-shipments table whose rows look the
  // same but carry a weight in kg where the shipment count would be.
  const start = md.search(/Total Shipments\nProduct Descriptions\n/);
  const rest = start >= 0 ? md.slice(start) : md;
  const end = rest.search(/\n(?:Cost Structure|Jan\d+imports?|HTS Codes Pulled|Date\nBill of Lading)/);
  const table = end >= 0 ? rest.slice(0, end) : rest;

  const rows: TradeRow[] = [];
  const seen = new Set<string>();
  for (const m of table.matchAll(rowRe)) {
    if (seen.has(m[2])) continue;
    seen.add(m[2]);
    const places = [...m[3].matchAll(/\[([^\]]+)\]/g)].map((p) => p[1]);
    rows.push({ name: m[1].trim(), path: m[2], country: places.at(-1) ?? null, shipments: toInt(m[4]) });
  }

  // HTS row: code \n description \n shipments \n [BOL](/us-bill-of-ladings/...)... \n goods description
  const products: ProductLine[] = [];
  const htsRe = /\n(\d{4}\.\d{2}[\d.]*)\n([^\n]+)\n([\d,]+)\n\[[^\]]+\]\(\/us-bill-of-ladings\/[^)]+\)[^\n]*\n([^\n]+)/g;
  for (const m of md.matchAll(htsRe)) {
    products.push({ code: m[1], description: m[2].trim(), shipments: toInt(m[3]), sample: m[4].trim() });
  }

  return {
    name,
    address,
    totalShipments: total ? toInt(total[1]) : null,
    lastShipment: last?.[1] ?? null,
    rows,
    products,
  };
}

export interface ProductMatcher {
  /** Any of the exporter's product words. */
  any: RegExp;
  /** The main product word only. */
  primary: RegExp;
}

/** Whole-word matchers for product terms: "terry towels" -> /\b(towel)(s|es|ing)?\b/i. */
export function productMatcher(terms: string[]): ProductMatcher {
  const words = terms.map((t) => (t.trim().split(/\s+/).at(-1) ?? t).toLowerCase().replace(/s$/, '').replace(/[^a-z0-9]/g, ''));
  const unique = [...new Set(words)].filter(Boolean);
  const re = (ws: string[]) => new RegExp(`\\b(${ws.join('|') || '$^'})(s|es|ing)?\\b`, 'i');
  return { any: re(unique), primary: re(unique.slice(0, 1)) };
}

/**
 * Product lines on a page that are the exporter's products, and their share of listed shipments.
 * The goods description from the bill of lading may match any product word. The tariff heading
 * may match only the main one: headings are broad ("underpants, pajamas, bathrobes...").
 */
export function productMatch(page: TradePage, m: ProductMatcher): { lines: ProductLine[]; share: number } {
  const lines = page.products.filter((p) => m.any.test(p.sample) || m.primary.test(p.description));
  const total = page.products.reduce((n, p) => n + p.shipments, 0);
  return { lines, share: total ? lines.reduce((n, p) => n + p.shipments, 0) / total : 0 };
}

/**
 * What matched lines prove. The full term ("terry towels") only when one line carries every word
 * of it; otherwise just the noun that matched ("towels"), so the claim never says more than the
 * record does.
 */
export function productClaim(lines: ProductLine[], terms: string[], m: ProductMatcher): string | null {
  if (!lines.length) return null;
  const texts = lines.map((l) => `${l.sample} ${l.description}`.toLowerCase());
  for (const term of terms) {
    const stems = term.toLowerCase().split(/\s+/).map((w) => w.replace(/s$/, '')).filter(Boolean);
    if (texts.some((t) => stems.every((s) => t.includes(s)))) return term;
  }
  const stem = texts.map((t) => m.any.exec(t)?.[1]).find(Boolean) ?? m.primary.exec(texts.join(' '))?.[1];
  return stem ? `${stem}s` : null;
}

/** Up to ~140 characters of a product line around the matched product word. */
export function productProof(line: ProductLine, m: ProductMatcher): string {
  const text = m.any.test(line.sample) ? line.sample : line.description;
  const at = text.search(m.any);
  const from = Math.max(0, at - 60);
  const cut = text.slice(from, from + 140).trim();
  return (from > 0 ? '...' : '') + cut + (from + 140 < text.length ? '...' : '');
}

// Freight forwarders, carriers and banks show up as consignees on bills of lading. Not buyers.
const NOT_A_BUYER =
  /\b(logistics?|freight|forward(?:ing|ers?)|shipping|cargo|express|container|lines?|transport|customs|brokers?|bank|dhl|fedex|ups|expeditors|kuehne|schenker|maersk|to order|notify)\b/i;

export const looksLikeBuyer = (name: string) => !NOT_A_BUYER.test(name);

export const toSupplierLink = (r: TradeRow): SupplierLink => ({
  name: r.name,
  country: r.country,
  shipments: r.shipments,
  url: CUSTOMS_SITE + r.path,
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "12/07/2026" (US order, as the customs site prints it) -> "7 Dec 2026". */
export function formatDate(date: string | null): string | null {
  if (!date) return null;
  const [mm, dd, yyyy] = date.split('/').map(Number);
  return MONTHS[mm - 1] && dd && yyyy ? `${dd} ${MONTHS[mm - 1]} ${yyyy}` : date;
}

/** Months between a MM/DD/YYYY date and now. Infinity when unknown. */
export function monthsSince(date: string | null, now = new Date()): number {
  if (!date) return Infinity;
  const [mm, dd, yyyy] = date.split('/').map(Number);
  const then = new Date(yyyy, mm - 1, dd);
  return (now.getTime() - then.getTime()) / (30.44 * 24 * 3600 * 1000);
}

/**
 * 0-100 fit score from customs facts alone, so it is explainable:
 * how much the buyer already imports from the exporter's competitors, from how many of them,
 * whether the buyer's own record lists the product, how recently it imported, and whether it
 * already buys from Pakistan.
 */
export function fitScore(c: CustomsRecord, productOnRecord: boolean, now = new Date()): number {
  const matched = c.matchedSuppliers.reduce((n, s) => n + s.shipments, 0);
  let score = 30 + Math.min(25, Math.round(8 * Math.log10(1 + matched)));
  if (c.matchedSuppliers.length >= 2) score += 10;
  if (productOnRecord) score += 15;
  const months = monthsSince(c.lastShipment, now);
  if (months <= 12) score += 10;
  else if (months <= 24) score += 5;
  else if (months > 36) score -= 10; // may no longer be importing
  if (c.importsFromHome) score += 10;
  return Math.max(0, Math.min(100, score));
}
