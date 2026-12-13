// Thin client for the Olostep REST API (https://docs.olostep.com).
// Raw fetch rather than the SDK: people search and schedules are not in the Node SDK,
// and one request function makes caching and credit counting uniform.

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { OlostepCall } from './types';

const BASE = 'https://api.olostep.com/v1';
const CACHE_DIR = path.join(process.cwd(), '.cache', 'olostep');
const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);

export type Meter = (call: OlostepCall) => void;

/** Credits left on the account. */
export async function creditsLeft(): Promise<number> {
  const res = await fetch('https://api.olostep.com/user/credits/info', {
    headers: { Authorization: `Bearer ${process.env.OLOSTEP_API_KEY}` },
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json()) as { credits?: number };
  if (!res.ok || typeof body.credits !== 'number') throw new Error(`Olostep credits check failed with ${res.status}`);
  return body.credits;
}

export class OlostepError extends Error {
  constructor(
    public status: number,
    public endpoint: string,
    body: string,
  ) {
    super(`Olostep ${endpoint} failed with ${status}: ${body.slice(0, 300)}`);
  }
}

interface RequestOptions {
  /** Label for the credit meter, e.g. "POST /searches (people)". Defaults to method + path. */
  label?: string;
  meter?: Meter;
  /** Used when the response has no credits_consumed field. */
  defaultCredits?: number;
  /** Per-attempt time limit. Default 90 s. */
  timeoutMs?: number;
  /** Extra attempts after a retryable failure. Default 2. */
  retries?: number;
}

/**
 * One Olostep request. With OLOSTEP_CACHE=1, responses are stored on disk by request hash
 * and replayed at 0 credits, so development and demo replays do not spend credits.
 * OLOSTEP_CACHE=refresh calls the API every time and stores the fresh response.
 */
export async function olostep<T>(
  method: 'GET' | 'POST',
  apiPath: string,
  body?: unknown,
  opts: RequestOptions = {},
): Promise<T> {
  const key = process.env.OLOSTEP_API_KEY;
  if (!key) throw new Error('OLOSTEP_API_KEY is not set');
  const label = opts.label ?? `${method} ${apiPath}`;
  const useCache = process.env.OLOSTEP_CACHE === '1';
  const storeCache = useCache || process.env.OLOSTEP_CACHE === 'refresh';
  const cacheFile = path.join(
    CACHE_DIR,
    createHash('sha256').update(`${method} ${apiPath} ${JSON.stringify(body ?? null)}`).digest('hex') + '.json',
  );

  if (useCache) {
    try {
      const hit = JSON.parse(await readFile(cacheFile, 'utf8')) as T;
      opts.meter?.({ endpoint: label, credits: 0, cached: true });
      return hit;
    } catch {
      // cache miss
    }
  }

  let lastError: unknown;
  for (let attempt = 0; attempt <= (opts.retries ?? 2); attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 1500 * 2 ** (attempt - 1)));
    let res: Response;
    try {
      res = await fetch(BASE + apiPath, {
        method,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 90_000),
      });
    } catch (err) {
      lastError = err; // network error or timeout: retry
      continue;
    }
    if (!res.ok) {
      lastError = new OlostepError(res.status, label, await res.text());
      if (RETRY_STATUS.has(res.status)) continue;
      throw lastError;
    }
    const json = (await res.json()) as T & { credits_consumed?: number | null };
    opts.meter?.({ endpoint: label, credits: json.credits_consumed ?? opts.defaultCredits ?? 0, cached: false });
    if (storeCache) {
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(cacheFile, JSON.stringify(json));
    }
    return json;
  }
  throw lastError;
}

// ---- Typed helpers for the endpoints Buyer Radar uses ----

export interface ScrapeResult {
  markdown: string | null;
  /** Parsed parser / llm_extract output, or null. */
  json: unknown;
  links: string[];
  statusCode: number | null;
}

interface ScrapeResponse {
  result: {
    markdown_content?: string | null;
    json_content?: string | null;
    links_on_page?: string[] | null;
    page_metadata?: { status_code?: number };
  };
}

export async function scrape(
  url: string,
  o: {
    meter?: Meter;
    /** Parser id such as "@olostep/google-search". Switches the output to JSON. */
    parser?: string;
    /** JSON Schema for llm_extract (10 credits). Switches the output to JSON. */
    extract?: Record<string, unknown>;
    timeoutMs?: number;
    retries?: number;
    /** Also return the links on the page, most similar to this text first. */
    linksQuery?: string;
    waitMs?: number;
    country?: string;
  } = {},
): Promise<ScrapeResult> {
  const body: Record<string, unknown> = {
    url_to_scrape: url,
    formats: o.parser || o.extract ? ['json'] : ['markdown'],
  };
  if (o.parser) body.parser = { id: o.parser };
  if (o.extract) body.llm_extract = { schema: o.extract };
  if (o.linksQuery) body.links_on_page = { query_to_order_links_by: o.linksQuery };
  if (o.waitMs) body.wait_before_scraping = o.waitMs;
  if (o.country) body.country = o.country;
  const res = await olostep<ScrapeResponse>('POST', '/scrapes', body, {
    meter: o.meter,
    label: o.parser ? `POST /scrapes (${o.parser})` : o.extract ? 'POST /scrapes (llm_extract)' : 'POST /scrapes',
    defaultCredits: o.extract ? 10 : 1,
    timeoutMs: o.timeoutMs,
    retries: o.retries,
  });
  let json: unknown = null;
  if (res.result.json_content) {
    try {
      json = JSON.parse(res.result.json_content);
    } catch {
      json = null;
    }
  }
  return {
    markdown: res.result.markdown_content ?? null,
    json,
    links: res.result.links_on_page ?? [],
    statusCode: res.result.page_metadata?.status_code ?? null,
  };
}

export interface GoogleResult {
  title: string;
  link: string;
  snippet: string;
}

/** Google results through the @olostep/google-search parser (1 credit). */
export async function googleSearch(query: string, o: { meter?: Meter } = {}): Promise<GoogleResult[]> {
  const url = `https://www.google.com/search?q=${encodeURIComponent(query)}&gl=us&hl=en&num=20`;
  const res = await scrape(url, { meter: o.meter, parser: '@olostep/google-search' });
  const organic = (res.json as { organic?: Partial<GoogleResult>[] } | null)?.organic ?? [];
  return organic
    .filter((r) => typeof r.link === 'string')
    .map((r) => ({ title: r.title ?? '', link: r.link as string, snippet: r.snippet ?? '' }));
}

export interface SearchLink {
  url: string;
  title: string;
  description: string;
}

export async function search(query: string, o: { meter?: Meter; limit?: number; excludeDomains?: string[] } = {}) {
  const res = await olostep<{ result: { links?: SearchLink[] } }>(
    'POST',
    '/searches',
    { query, limit: o.limit ?? 10, exclude_domains: o.excludeDomains ?? [] },
    { meter: o.meter, defaultCredits: 15 },
  );
  return res.result.links ?? [];
}

export interface PersonHit {
  full_name?: string;
  title?: string;
  location?: string;
  linkedin_url?: string;
  company?: {
    name?: string;
    linkedin_url?: string;
    domain?: string;
    website?: string;
    overview?: string;
    headquarter?: string;
  };
}

/** People search. 40 credits when it returns anyone, 0 otherwise. */
export async function searchPeople(
  params: { current_employer: string; job_title?: string; location?: string },
  o: { meter?: Meter } = {},
) {
  const res = await olostep<{ result: { people?: PersonHit[] } }>(
    'POST',
    '/searches',
    { category: { type: 'people', parameters: params } },
    { meter: o.meter, label: 'POST /searches (people)' },
  );
  return res.result.people ?? [];
}

/** URLs of a site, most relevant to searchQuery first. */
export async function mapSite(url: string, o: { meter?: Meter; searchQuery?: string; topN?: number } = {}) {
  const body: Record<string, unknown> = { url };
  if (o.searchQuery) body.search_query = o.searchQuery;
  if (o.topN) body.top_n = o.topN;
  const res = await olostep<{ urls: string[] }>('POST', '/maps', body, { meter: o.meter, defaultCredits: 1 });
  return res.urls;
}

export interface Monitor {
  id: string;
  status: string;
  query: string;
  schedule?: { frequency?: string; next_run_at?: string | null };
}

/** Scheduled watch with an email alert. Returns while still provisioning. */
export async function createMonitor(
  p: { query: string; frequency: string; email?: string; includeUrls?: string[] },
  o: { meter?: Meter } = {},
) {
  const body: Record<string, unknown> = { query: p.query, frequency: p.frequency };
  if (p.email) {
    body.notification = { events: ['changed', 'first_snapshot'], channels: [{ type: 'email', target: p.email }] };
  }
  if (p.includeUrls?.length) body.source_policy = { include_urls: p.includeUrls };
  return olostep<Monitor>('POST', '/monitors', body, { meter: o.meter });
}
