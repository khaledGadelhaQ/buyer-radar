# Buyer Radar

**Paste your website. Get the importers in the US, UK and Canada who already buy what you make, with the official records that prove it.**

Built for the *Agents at Work* hackathon with [Olostep](https://www.olostep.com). Problem picked:
**Lead Finder** (with **Personalized Outreach** folded in). It was built for Pakistani exporters
and works for an exporter in any country: tested on a towel mill in Lahore and a tea company in
Sri Lanka.

## Live demo

**https://buyer-radar-lyart.vercel.app**

- Finished runs, no waiting: [towel mill, Pakistan](https://buyer-radar-lyart.vercel.app/?run=sampletowel)
  (31 buyers) and [tea company, Sri Lanka](https://buyer-radar-lyart.vercel.app/?run=sampletea)
  (39 buyers). Open any buyer with the arrow on the right to see its record, the reasons and the
  draft email.
- Live run: paste the website of a company that exports goods and pick up to three markets. It
  takes about three minutes. Each visitor gets two live runs, because every run spends Olostep
  credits.

## Demo

[![Buyer Radar demo: one live run](docs/demo.gif)](https://github.com/khaledGadelhaQ/buyer-radar/raw/main/docs/demo.mp4)

One live run on a real towel mill's website, with the waiting part sped up. Click the preview for
the full-quality video (70 seconds, MP4). The video shows the US flow; the UK and Canada were added
after it was recorded and are in the live demo.

## The problem

An export business in Lahore or Sialkot lives on finding foreign buyers. Today that means trade
fairs, agents, and bought lists of companies that *might* buy. Most of those companies have never
imported the product, so most cold emails are wasted.

The proof of who really buys is public. Every sea shipment into the United States is filed with
US Customs, and the filing names the foreign supplier and the US importer. If a US company already
imports terry towels from three mills in Pakistan and India, it is a real towel buyer, and it
already knows how to buy from South Asia.

The UK and Canada publish similar proof: their governments name the companies that import each
product.

Nobody reads those records by hand. Buyer Radar does.

## What it does

1. **Reads your website** and works out what you make, where you are, and which countries ship
   the most of that product to the US.
2. **Finds your competitors** (makers of the same product in your country and in those countries)
   in public US customs records. No country or product is hard-coded.
3. **Lists the US companies that import from them**, then opens each buyer's own import record to
   confirm it really lists your product.
4. **Scores each buyer** from the facts: how much it buys from your competitors, from how many of
   them, how recently, and whether it already buys from your country.
5. **Finds who to write to**: the buyer's website, emails published on it, and the purchasing staff
   or owners with their LinkedIn pages.
6. **Drafts a first message** that names the buyer's own product line and the customs fact.
7. **Watches weekly**: an Olostep Monitor checks a competitor's customer list and emails you when a
   new buyer appears.
8. **Covers the UK and Canada too**, from their governments' own importer records (see below).

Every claim on the screen links to the page it came from. You can download the list as CSV.

## A real run (United States)

Input: the public website of a towel mill in Lahore. Nothing else.

Result: **11 buyers in 2 min 36 s, 390 Olostep credits.** The top of the list:

| # | Fit | Buyer | Proof from customs records | Its own record lists | Last shipment | Also found |
|---|---|---|---|---|---|---|
| 1 | 86 | BTG TEXTILES INC. | 111 shipments from M/S Hana Textiles (Bangladesh) | terry towels | 6 Dec 2026 | website, 2 named staff |
| 2 | 86 | Emmebiesse | 103 shipments from Home & Hotel Textiles (Pakistan) | terry towels | 14 Nov 2026 | website, 3 named staff |
| 3 | 78 | Texpert Linen | 2,795 shipments from Patel Towel Industries (Pakistan) | terry towels | 7 Dec 2026 | customs record only |
| 4 | 77 | Costco Wholesale Canada | 878 shipments from Welspun Global Brands | terry towels | 7 Dec 2026 | customs record only |
| 5 | 77 | Kassatex | 146 shipments from Al Tekstil Konfeksiyon San Ve Tic (Turkey) | terry towels | 7 Dec 2026 | website, email |
| 6 | 72 | Monarch Brands | 219 shipments from Patel Towel Industries (Pakistan) | terry towels | 6 Dec 2026 | customs record only |
| 7 | 70 | Frette | 79 shipments from Mameks Tekstil San Paz Ve Dis Tic (Turkey) | terry towels | 7 Dec 2026 | website |
| 8 | 69 | Microcotton | 52 shipments from Annur Cotton Mills (India) | terry towels | 5 Sep 2026 | customs record only |

The agent read up to 24 competitor pages, listed the US companies importing from them, and kept
only those whose own import record lists the product and who imported in the last three years.
Buyers whose website or staff could not be matched with confidence keep their customs record and
are ranked lower.

Results change a little from run to run, because Google returns different competitor pages each time.

### A second run: another country, another product

Input: the website of a tea company in Sri Lanka. The agent chose black tea as the product and
Argentina, China, India and Sri Lanka as the competitor countries, and returned **19 US tea buyers
in 2 min 40 s for 372 credits**. The top of the list: Van Rees (168 shipments from a Shanghai
exporter), The Coca-Cola Company, Green Shutter Teas, QTrade Teas & Herbs and Harney & Sons.
Websites were found for 11 of the 19 and a published email for 4. No named staff passed the
same-company checks in this run.

### Three markets in one run

The same towel mill with United States, United Kingdom and Canada selected: **31 buyers**, 11 from
US customs records, 10 from the UK and 10 from Canada.

| Market | Where the proof comes from | What it proves | Example from the run |
|---|---|---|---|
| United States | Bills of lading (public customs filings) | Who ships to whom, how often, what | BTG Textiles: 111 shipments from a competitor |
| United Kingdom | HMRC's public trade API: which company imported which commodity code, month by month | The company imports the product, how regularly, and how specialised it is | Exclusive Linens: imported HS 630260 in 12 of 12 months; 4 of its 5 product lines are household linen |
| Canada | The Government of Canada's Canadian Importers Database: the major importers of each product | The company is one of the importers that make up 80% of Canada's imports of the product | Eden Textile: major importer of HS 630260 in 2024 |

The UK and Canadian records name the importer and the product, not the supplier or the volume, so
those leads score a little below a US lead with a proven link to a competitor. In this run a
website was verified for 5 UK and 3 Canadian buyers, an email found for 3 and 1, and purchasing
staff for one UK and two Canadian buyers. If a register has nothing usable for the product, that
market falls back to web search.

The Sri Lankan tea company with the same three markets: **39 buyers**, among them Whittard, Ahmad
Tea, Twinings and Tata Consumer Products in the UK, and DAVIDsTEA and Lipton in Canada.

Germany, the Gulf states and Australia publish trade statistics without company names, so those
markets use web search and are marked "web search" on the screen.

On the hosted demo, the same three-market run was measured at 2 min 49 s and 476 credits: 36 buyers
(16 US, 10 UK, 10 Canada).

## How Olostep is used

Olostep is the whole data layer and the reasoning layer. The app has one API key and no other
model provider.

| Step | Olostep endpoint | Why this endpoint |
|---|---|---|
| Read the exporter's site | `POST /v1/scrapes` with `llm_extract` (JSON schema) | One call turns a marketing site into products, certifications, the short product names a bill of lading would use, and the countries to look for competitors in |
| Find competitor pages | `POST /v1/scrapes` with the `@olostep/google-search` parser | Structured Google results for 1 credit each; we query `site:` for supplier pages by product and country |
| Read customs records | `POST /v1/scrapes` (markdown, `wait_before_scraping`, US proxy) | The customs site is a JavaScript app behind bot protection. A plain HTTP request gets a 403; Olostep returns the rendered page |
| Find staff | `POST /v1/searches` with `category: people` | Returns people at the company with title and LinkedIn URL, plus the company's domain and address, which we use to reject namesakes |
| Find the buyer's website | `@olostep/google-search` parser again | Company name plus city from the customs address |
| Read the buyer's site and draft | `POST /v1/scrapes` (markdown) and `POST /v1/scrapes` with `llm_extract` | The schema's field descriptions carry the writing brief, so one call returns what they sell, a word-for-word quote, a relevance check and the email |
| Canada's importer list | `POST /v1/scrapes` (markdown) | The government page for the product's HS code, read as a table of company, city, province and postal code |
| Other markets | `POST /v1/searches` (web) | Germany, the Gulf and Australia publish no importer names, so we fall back to web search and mark those leads as unproven |
| Weekly watch | `POST /v1/monitors` | Plain-language query, weekly schedule, email alert. No cron or server of our own |

The client is a small typed wrapper over `fetch` in [`src/lib/olostep.ts`](src/lib/olostep.ts):
retries with backoff on 429 and 5xx, per-call timeouts, a credit meter that streams every call to
the screen, and an optional disk cache for development.

### Credits per run

The United States run above, measured:

| Endpoint | Calls | Credits | Used for |
|---|---|---|---|
| `POST /scrapes (llm_extract)` | 8 | 80 | reading the exporter site and buyer sites, drafting |
| `POST /scrapes (@olostep/google-search)` | 15 | 15 | finding competitor pages and buyer websites |
| `POST /scrapes` | 55 | 55 | customs pages and buyer site text |
| `POST /searches (people)` | 6 | 240 | staff at the top 6 buyers (40 each when people are found, 0 when not) |
| **Total** | **84** | **390** | |

People Search is most of the cost. `PEOPLE_SEARCHES` in `src/lib/pipeline/run.ts` sets how many buyers get it; with it at 0 a run costs about 150 credits.

Each extra market adds its own staff lookups and site reads. A three-market run with the full
budgets was measured at 785 credits; the hosted demo uses smaller budgets and came to 476.

The live panel in the app shows calls and credits per endpoint as the run goes.

## What keeps it honest

A lead tool that invents facts is worse than no tool. These rules are in the code and covered by
tests:

- The fit score is arithmetic on customs facts, not a model's opinion. The reasons are shown.
- A competitor counts only if at least 30% of its listed shipments are your product.
- A buyer is dropped if its own import record does not list your product.
- A website is accepted only if it is tied to the company (the domain matches the company name, or
  People Search links it to a company with the same name in the same US state) **and** the page
  shows related products. A namesake is thrown away and the lead keeps only its customs record.
- A website that could not be read and checked is not shown.
- A person is shown only when People Search ties them to a company with the same name and the
  same ZIP code or US state as the customs record.
- A quote from a website is shown only if those exact words are in the page text.
- Emails come only from the buyer's own site. None are guessed.
- The customs sentence in the draft is fixed text built from the record, not written by the model.
- A UK or Canadian record is used only if the official description of the HS code names your
  product. Its score is arithmetic on the record too: how regularly, how recently, how specialised.
- For a UK or Canadian buyer, a person is shown only when People Search ties them to a company with
  the same name in the same postcode or town.

## About the data source

US customs records are public. The app reads them from ImportYeti's public supplier and company
pages. It reads only pages that the site's `robots.txt` allows, does not use the site's own search
pages, reads at most 48 pages per run, and links every fact back to the page so the user can check
it at the source.

UK importer records come from HMRC's public trade API (`api.uktradeinfo.com`, no key needed). It
is a JSON API, so the app calls it directly, a handful of requests per run. Canadian records come
from one page per run of the Canadian Importers Database on `ised-isde.canada.ca`, whose
`robots.txt` does not disallow it.

The product is matched to these registers by its HS code, which the agent proposes when it reads
your site. The code is used only if the register's official description of it names your product;
otherwise that market is skipped.

## Run it

Needs Node 20 or newer, pnpm, and an Olostep API key.

```bash
pnpm install
export OLOSTEP_API_KEY=...        # PowerShell: $env:OLOSTEP_API_KEY = "..."
pnpm dev                          # http://localhost:3000
```

From the terminal, without the UI:

```bash
pnpm exec tsx scripts/run.ts https://www.your-company.com "United States"
```

Set `OLOSTEP_CACHE=1` while developing: responses are saved under `.cache/` and repeated calls cost
nothing.

```bash
pnpm test        # parser, scoring and guard tests against saved customs pages
pnpm typecheck
pnpm build
```

### Host a public demo

The app deploys on Vercel as it is. Set two environment variables there: `OLOSTEP_API_KEY` and
`PUBLIC_DEMO=1`. With `PUBLIC_DEMO=1`:

- Two finished runs ship with the app and open with no credits (the links under the form).
- Each visitor gets two live runs, and live runs stop while the account has under 550 credits.
- Live runs are lean (fewer staff lookups and site reads), so a three-market run fits Vercel's
  300-second limit.
- The weekly watch is switched off, so strangers cannot create monitors that send email.

New runs are not kept on the server there. The browser that made a run keeps its own copy, so a
reload works, but the link will not open for someone else. The two sample runs always work.

## Layout

```
src/lib/olostep.ts            Olostep client: scrape, parsers, search, people search, monitors
src/lib/pipeline/customs.ts   customs page parser, product matching, fit score
src/lib/pipeline/registers.ts UK (HMRC) and Canada importer registers
src/lib/pipeline/run.ts       the pipeline
src/app/api/run/route.ts      POST: runs the pipeline, streams events as NDJSON
src/app/api/watch/route.ts    POST: creates the weekly Olostep Monitor
src/app/page.tsx              the screen
src/lib/samples/              the two finished runs that ship with the app
docs/design.md                design notes: approaches considered, rules, limits
```

## Limits

- US records cover imports by sea only. Some importers ask Customs to hide their name.
- UK and Canadian records do not name the supplier or the volume. The Canadian list is yearly
  (2024 now), alphabetical, and has only the larger importers.
- Company names on customs records are messy, so some leads have no website or contact.
- It does not send email. You copy the draft, edit it, and send it yourself.
- There are no user accounts, and runs are stored as files on the server's disk. The hosted demo
  does not keep new runs at all.
- Tested end to end on two exporters (towels, tea). A product with vague customs descriptions may
  give a thin list.

## What comes next

- More markets with public importer data (for example India and Mexico).
- A weekly digest: new buyers of your competitors, and buyers whose imports from a competitor
  dropped (a supplier relationship that may be ending).
- Send from the exporter's own mailbox and track replies.
