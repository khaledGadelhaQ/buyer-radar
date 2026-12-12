# Buyer Radar

**Paste your website. Get the US importers who already buy what you make, with the customs records that prove it.**

Built for the *Agents at Work* hackathon with [Olostep](https://www.olostep.com). Problem picked:
**Lead Finder** (with **Personalized Outreach** folded in), for Pakistani exporters.

## The problem

An export business in Lahore or Sialkot lives on finding foreign buyers. Today that means trade
fairs, agents, and bought lists of companies that *might* buy. Most of those companies have never
imported the product, so most cold emails are wasted.

The proof of who really buys is public. Every sea shipment into the United States is filed with
US Customs, and the filing names the foreign supplier and the US importer. If a US company already
imports terry towels from three mills in Pakistan and India, it is a real towel buyer, and it
already knows how to buy from South Asia.

Nobody reads those records by hand. Buyer Radar does.

## What it does

1. **Reads your website** and works out what you make.
2. **Finds your competitors** (mills making the same product in Pakistan, India, Bangladesh and
   Turkey) in public US customs records.
3. **Lists the US companies that import from them**, then opens each buyer's own import record to
   confirm it really lists your product.
4. **Scores each buyer** from the facts: how much it buys from your competitors, from how many of
   them, how recently, and whether it already buys from Pakistan.
5. **Finds who to write to**: the buyer's website, emails published on it, and the purchasing staff
   or owners with their LinkedIn pages.
6. **Drafts a first message** that names the buyer's own product line and the customs fact.
7. **Watches weekly**: an Olostep Monitor checks a competitor's customer list and emails you when a
   new buyer appears.

Every claim on the screen links to the page it came from. You can download the list as CSV.

## A real run

Input: the public website of a towel mill in Lahore. Nothing else.

RUN_RESULT_PLACEHOLDER

## How Olostep is used

Olostep is the whole data layer and the reasoning layer. The app has one API key and no other
model provider.

| Step | Olostep endpoint | Why this endpoint |
|---|---|---|
| Read the exporter's site | `POST /v1/scrapes` with `llm_extract` (JSON schema) | One call turns a marketing site into products, certifications, and the short product names a bill of lading would use |
| Find competitor pages | `POST /v1/scrapes` with the `@olostep/google-search` parser | Structured Google results for 1 credit each; we query `site:` for supplier pages by product and country |
| Read customs records | `POST /v1/scrapes` (markdown, `wait_before_scraping`, US proxy) | The customs site is a JavaScript app behind bot protection. A plain HTTP request gets a 403; Olostep returns the rendered page |
| Find staff | `POST /v1/searches` with `category: people` | Returns people at the company with title and LinkedIn URL, plus the company's domain and address, which we use to reject namesakes |
| Find the buyer's website | `@olostep/google-search` parser again | Company name plus city from the customs address |
| Read the buyer's site and draft | `POST /v1/scrapes` (markdown) and `POST /v1/scrapes` with `llm_extract` | The schema's field descriptions carry the writing brief, so one call returns what they sell, a word-for-word quote, a relevance check and the email |
| Other markets | `POST /v1/searches` (web) | Outside the US there is no customs page, so we fall back to web search and mark those leads as unproven |
| Weekly watch | `POST /v1/monitors` | Plain-language query, weekly schedule, email alert. No cron or server of our own |

The client is a small typed wrapper over `fetch` in [`src/lib/olostep.ts`](src/lib/olostep.ts):
retries with backoff on 429 and 5xx, per-call timeouts, a credit meter that streams every call to
the screen, and an optional disk cache for development.

### Credits per run

CREDITS_PLACEHOLDER

The live panel in the app shows calls and credits per endpoint as the run goes.

## What keeps it honest

A lead tool that invents facts is worse than no tool. These rules are in the code and covered by
tests:

- The fit score is arithmetic on customs facts, not a model's opinion. The reasons are shown.
- A competitor counts only if at least 30% of its listed shipments are your product.
- A buyer is dropped if its own import record does not list your product.
- A website is accepted only if the domain matches the company name **and** the page shows related
  products. A namesake is thrown away and the lead keeps only its customs record.
- A person is shown only when People Search ties them to a company with the same name and a
  matching address.
- A quote from a website is shown only if those exact words are in the page text.
- Emails come only from the buyer's own site. None are guessed.
- The customs sentence in the draft is fixed text built from the record, not written by the model.

## About the data source

US customs records are public. The app reads them from ImportYeti's public supplier and company
pages. It reads only pages that the site's `robots.txt` allows, does not use the site's own search
pages, reads at most 36 pages per run, and links every fact back to the page so the user can check
it at the source.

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

## Layout

```
src/lib/olostep.ts            Olostep client: scrape, parsers, search, people search, monitors
src/lib/pipeline/customs.ts   customs page parser, product matching, fit score
src/lib/pipeline/run.ts       the pipeline
src/app/api/run/route.ts      POST: runs the pipeline, streams events as NDJSON
src/app/api/watch/route.ts    POST: creates the weekly Olostep Monitor
src/app/page.tsx              the screen
docs/design.md                design notes: approaches considered, rules, limits
```

## Limits

- US imports by sea only. Some importers ask Customs to hide their name.
- Company names on customs records are messy, so some leads have no website or contact.
- It does not send email. You copy the draft, edit it, and send it yourself.
- Runs are stored as files on the server's disk and there are no user accounts. It is built to run
  on one machine for one business.

## What comes next

- EU and UK buyers from their own public trade data.
- A weekly digest: new buyers of your competitors, and buyers whose imports from a competitor
  dropped (a supplier relationship that may be ending).
- Send from the exporter's own mailbox and track replies.
