// Government importer registers outside the US. They say less than a US bill of lading (no
// supplier, no volume), but they are official proof that a company imports a product:
//   UK     - HMRC publishes, month by month, which companies imported each commodity code.
//   Canada - the Canadian Importers Database lists the major importers of each HS6 product.
// Other markets (EU, Gulf, Australia) publish no importer names, so they stay on web search.

import { scrape, type Meter } from '../olostep';
import type { RegisterRecord } from '../types';

export interface RegisterImporter {
  name: string;
  fitScore: number;
  reasons: string[];
  /** One line of proof, shown as a quote with a link to the record. */
  proof: string;
  record: RegisterRecord;
}

const titleCase = (s: string) =>
  s.toLowerCase().replace(/(^|[\s\-/.&(])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

/** Official product descriptions are long: keep the part before the exclusions. */
const shortProduct = (description: string) => description.split(/ \(excl| \(o\/t|;/)[0].trim().slice(0, 110).toLowerCase();

// ---- United Kingdom: HMRC trade API (public, no key) ----

const UK_API = 'https://api.uktradeinfo.com';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 202610 -> "Oct 2026". */
export const monthLabel = (id: number) => `${MONTHS[(id % 100) - 1] ?? '?'} ${Math.floor(id / 100)}`;

interface UkTrader {
  TraderId: number;
  CompanyName: string;
  Address1?: string; Address2?: string; Address3?: string; Address4?: string; Address5?: string;
  PostCode?: string;
}
export interface UkImportRow { TraderId: number; CommodityId: number; MonthId: number; Trader?: UkTrader | null }
interface UkCommodity { CommodityId: number; Hs6Description: string }

async function hmrc<T>(query: string): Promise<T[]> {
  const out: T[] = [];
  let url: string | undefined = `${UK_API}/${query}`;
  for (let page = 0; url; page++) {
    // Partial data would give wrong month counts, so a runaway result is an error, not a short list.
    if (page >= 20) throw new Error('HMRC trade API returned too many pages');
    let res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    // The API answers 403 when called too fast: wait and try once more.
    if (res.status === 403 || res.status === 429) {
      await new Promise((r) => setTimeout(r, 4000));
      res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    }
    if (!res.ok) throw new Error(`HMRC trade API answered ${res.status}`);
    const j = (await res.json()) as { value: T[]; '@odata.nextLink'?: string };
    out.push(...j.value);
    url = j['@odata.nextLink'];
  }
  return out;
}

const filter = (f: string, rest = '') => `$filter=${encodeURIComponent(f)}${rest}`;

export interface UkCandidate {
  id: number;
  name: string;
  address: string;
  localities: string[];
  months: number;
  lastMonth: number;
  commodityId: number;
}

/** Companies that imported the product, most regular first. `period` = months on record. */
export function ukCandidates(rows: UkImportRow[], limit = 45): { period: number; latest: number; traders: UkCandidate[] } {
  const allMonths = new Set(rows.map((r) => r.MonthId));
  const byTrader = new Map<number, { months: Set<number>; row: UkImportRow }>();
  for (const r of rows) {
    if (!r.Trader?.CompanyName) continue;
    // Overseas firms with no UK address are registered care of HMRC itself: nobody to write to there.
    if (/revenue\s*(&|and)\s*customs/i.test(`${r.Trader.Address1 ?? ''} ${r.Trader.Address2 ?? ''}`)) continue;
    const t = byTrader.get(r.TraderId) ?? { months: new Set<number>(), row: r };
    t.months.add(r.MonthId);
    byTrader.set(r.TraderId, t);
  }
  const traders = [...byTrader.entries()]
    .map(([id, t]) => {
      const tr = t.row.Trader!;
      const lines = [tr.Address1, tr.Address2, tr.Address3, tr.Address4, tr.Address5].map((a) => (a ?? '').trim()).filter(Boolean);
      return {
        id,
        name: titleCase(tr.CompanyName.replace(/\s+/g, ' ').trim()),
        address: [...lines.map(titleCase), (tr.PostCode ?? '').trim()].filter(Boolean).join(', '),
        // Town and county are the last address lines.
        localities: lines.slice(-2).map(titleCase),
        months: t.months.size,
        lastMonth: Math.max(...t.months),
        commodityId: t.row.CommodityId,
      };
    })
    .sort((a, b) => b.months - a.months || b.lastMonth - a.lastMonth || a.name.localeCompare(b.name))
    .slice(0, limit);
  return { period: allMonths.size, latest: Math.max(0, ...allMonths), traders };
}

/**
 * 30-80, arithmetic on the register only: how regularly, how recently, how specialised. The top is
 * below a US customs lead, which also proves a link to a competitor.
 */
export function ukScore(c: { months: number; period: number; recent: boolean; sameLines: number; allLines: number }): number {
  const share = c.allLines ? c.sameLines / c.allLines : 0;
  const focus = share >= 0.3 ? 20 : share >= 0.1 ? 14 : share >= 0.03 ? 8 : 0;
  return 30 + Math.round(20 * (c.period ? c.months / c.period : 0)) + focus + (c.recent ? 10 : 0);
}

export async function ukImporters(hs6: string, log: (m: string) => void): Promise<RegisterImporter[]> {
  const commodities = await hmrc<UkCommodity>(`Commodity?${filter(`Hs6Code eq '${hs6}'`)}`);
  if (!commodities.length) return [];
  const product = shortProduct(commodities[0].Hs6Description);
  const now = new Date();
  const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 13, 1));
  const sinceId = since.getUTCFullYear() * 100 + since.getUTCMonth() + 1;
  const ids = commodities.slice(0, 12).map((c) => `CommodityId eq ${c.CommodityId}`).join(' or ');
  const rows = await hmrc<UkImportRow>(`Import?${filter(`(${ids}) and MonthId ge ${sinceId}`, '&$expand=Trader')}`);
  const { period, latest, traders } = ukCandidates(rows);
  log(`HMRC: ${new Set(rows.map((r) => r.TraderId)).size} UK companies imported HS ${hs6} in the last ${period} months on record`);

  // How specialised is each one? Count its product lines in the latest month, and how many are in
  // the same HS heading. The API allows about 15 companies per query.
  const hs4 = hs6.slice(0, 4);
  const lines = new Map<number, { same: number; all: number }>();
  for (let i = 0; i < traders.length; i += 15) {
    const who = traders.slice(i, i + 15).map((t) => `TraderId eq ${t.id}`).join(' or ');
    try {
      const got = await hmrc<UkImportRow>(`Import?${filter(`(${who}) and MonthId eq ${latest}`, '&$select=TraderId,CommodityId')}`);
      for (const r of got) {
        const l = lines.get(r.TraderId) ?? { same: 0, all: 0 };
        l.all++;
        if (String(r.CommodityId).padStart(8, '0').startsWith(hs4)) l.same++;
        lines.set(r.TraderId, l);
      }
    } catch (err) {
      log(`HMRC product-line lookup failed: ${(err as Error).message.slice(0, 80)}`);
    }
    await new Promise((r) => setTimeout(r, 700));
  }

  return traders
    .map((t) => {
      const l = lines.get(t.id) ?? { same: 0, all: 0 };
      const share = l.all ? l.same / l.all : 0;
      return {
        name: t.name,
        fitScore: ukScore({ months: t.months, period, recent: t.lastMonth === latest, sameLines: l.same, allLines: l.all }),
        reasons: [
          `Imported ${product} (HS ${hs6}) in ${t.months} of the last ${period} months on record`,
          share >= 0.1 ? `Specialist: ${l.same} of its ${l.all} imported product lines in ${monthLabel(latest)} are in this product group (HS ${hs4})` : '',
          share < 0.1 && l.all ? `Broad importer: ${l.all.toLocaleString('en-US')} product lines in ${monthLabel(latest)}, ${l.same} in this product group` : '',
          `Latest import on record: ${monthLabel(t.lastMonth)}`,
        ].filter(Boolean),
        proof: `${t.name}, ${t.address}: imported commodity ${String(t.commodityId).padStart(8, '0')} in ${t.months} of ${period} months, latest ${monthLabel(t.lastMonth)}`,
        record: {
          source: 'HMRC importer records (UK)',
          country: 'United Kingdom',
          countryCode: 'GB',
          url: `${UK_API}/Import?${filter(`TraderId eq ${t.id} and CommodityId eq ${t.commodityId}`, '&$expand=Trader')}`,
          address: t.address,
          localities: t.localities,
          code: hs6,
          product,
          monthsActive: t.months,
          period,
          lastMonth: monthLabel(t.lastMonth),
          sameLines: l.same,
          allLines: l.all,
        },
      };
    })
    .sort((a, b) => b.fitScore - a.fitScore);
}

// ---- Canada: Canadian Importers Database (Government of Canada web pages) ----

// wbdisable=true asks for the plain page: the scripted one shows only ten companies at a time.
export const canadaReportUrl = (hs6: string) => `https://ised-isde.canada.ca/app/ixb/cid-bdic/productReport.html?hsCode=${hs6}&wbdisable=true`;

export interface CanadaReport {
  product: string;
  year: number | null;
  /** "These N companies make up P% of imports." */
  share: { companies: number; percent: number } | null;
  importers: { name: string; city: string; province: string; postcode: string }[];
}

const POSTCODE_CA = /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/;

/** Parses the product report page as markdown: a table of company, city, province, postal code. */
export function parseCanadaReport(markdown: string, hs6: string): CanadaReport {
  const md = markdown.replace(/\r/g, '');
  const title = md.match(new RegExp(`${hs6} - ([^\\n|#\\]]+?)(?: - Canadian Importers Database|\\n|$)`))?.[1] ?? '';
  const year = Number(md.match(/Major Canadian importers[\s\S]{0,200}?in (20\d\d)/)?.[1]) || null;
  const importers: CanadaReport['importers'] = [];
  for (const line of md.split('\n')) {
    // A company name may itself contain "|": the last three cells are city, province, postal code.
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const [city, province, postcode] = cells.slice(-3);
    const name = cells.slice(0, -3).join(' | ').trim();
    if (cells.length >= 4 && name && POSTCODE_CA.test(postcode)) importers.push({ name, city, province, postcode });
  }
  // Market concentration table: rows of "companies | value | cumulative %". The last row under 100% is the list shown.
  const rows = [...md.matchAll(/\|\s*(\d+)\s*\|\s*[\d,]+\s*\|\s*([\d.]+)%\s*\|/g)].map((m) => ({ companies: Number(m[1]), percent: Number(m[2]) }));
  return { product: shortProduct(title), year, share: rows.at(-1) ?? null, importers };
}

export async function canadaImporters(hs6: string, meter: Meter, log: (m: string) => void): Promise<RegisterImporter[]> {
  const url = canadaReportUrl(hs6);
  const page = await scrape(url, { meter, timeoutMs: 60_000, retries: 1 });
  const report = parseCanadaReport(page.markdown ?? '', hs6);
  if (!report.importers.length) return [];
  const yearText = report.year ? ` in ${report.year}` : '';
  log(`Canadian Importers Database: ${report.importers.length} major importers of HS ${hs6}${yearText}`);
  return report.importers.map((c) => {
    const name = titleCase(c.name);
    const address = `${c.city}, ${c.province}, ${c.postcode}`;
    return {
      name,
      // The list is alphabetical and gives no size per company, so every entry starts equal.
      fitScore: 62,
      reasons: [
        `Listed by the Government of Canada as a major importer of ${report.product} (HS ${hs6})${yearText}`,
        report.share ? `The ${report.share.companies} companies on that list bring in ${report.share.percent}% of Canada's imports of this product` : '',
      ].filter(Boolean),
      proof: `${c.name}, ${address}: major Canadian importer of HS ${hs6}${yearText}`,
      record: {
        source: 'Canadian Importers Database',
        country: 'Canada',
        countryCode: 'CA',
        url,
        address,
        localities: [c.city],
        code: hs6,
        product: report.product,
        year: report.year ?? undefined,
      },
    };
  });
}
