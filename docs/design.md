# Buyer Radar: design

## Problem

A Pakistani exporter (a towel mill in Lahore, a sports-goods maker in Sialkot) finds foreign buyers
through trade fairs, agents and cold lists. The lists are generic: they name companies that might
buy, with no proof that they do. The owner then spends weeks writing to people who never import
that product.

The proof exists and is public. Every sea shipment into the United States is filed with US Customs,
and the bill of lading names the foreign supplier and the US importer. If a US company already
imports terry towels from three mills in Pakistan and India, it is a real buyer of terry towels.

## What the agent does

The exporter pastes their website. The agent returns a ranked list of US importers that already buy
that product from the exporter's competitors, each with:

- the customs facts that prove it (which competitors, how many shipments, how recent),
- the buyer's website and what it sells, with a quote from the site,
- named staff who decide on suppliers, with their LinkedIn page,
- emails found on the site,
- a first message that cites the buyer's own product line.

It can then watch a competitor's customer list every week and email the exporter when a new buyer
appears.

## Approaches considered

1. **Web search for "towel importers USA".** Simple, but it returns directories and marketplaces,
   and gives no proof of buying. This is what a generic lead finder does.
2. **A paid trade-data API.** Strong data, but costs hundreds of dollars a month and needs a
   contract. Out of reach for the target user.
3. **Public customs-record pages, read through Olostep.** Chosen. The pages are public, the data is
   the same customs filing, and Olostep handles the JavaScript rendering and bot protection that
   stop a plain HTTP client.

Web search (approach 1) is kept only for markets outside the US, where no customs page exists.
Those leads are capped at a lower score and marked as having no customs record.

## Pipeline

Fixed steps, in code. The model is used only where language understanding is needed.

| Step | What happens | Olostep call | Model? |
|---|---|---|---|
| profile | Read the exporter's site: products, certifications, short product names as a bill of lading would write them | `/scrapes` + `llm_extract` | yes |
| discover | Find makers of the same product on the customs site, in the exporter's country and in the countries the profile step named as the largest shippers of that product to the US (nothing hard-coded), then read each one's customer list | `/scrapes` + `@olostep/google-search` parser, then `/scrapes` per competitor | no |
| registers | UK: ask HMRC's public trade API which companies imported the product's HS code in the last 12 months, and how specialised each is. Canada: read the government's list of major importers of that HS code | direct JSON calls (UK); `/scrapes` (Canada) | no |
| qualify | Read each buyer's own import record. Keep it only if the record lists the product. Score from the facts | `/scrapes` per buyer | no |
| contacts | Find staff and the company website | `/searches` (people), `@olostep/google-search` parser | no |
| draft | Read the buyer's site, check it is the right company, quote it, write the message | `/scrapes` (markdown) + `/scrapes` + `llm_extract` | yes |
| watch | Weekly check of a competitor's customer list, alert by email | `/monitors` | Olostep's |

## Rules that keep it honest

- Every fact shown links to the page it came from.
- The fit score is arithmetic on customs facts, not a model's opinion. The UI shows the reasons.
- A competitor counts only if at least 30% of its listed shipments are the exporter's product.
- A buyer is dropped if its own import record does not list the product.
- A website is accepted only if its domain matches the company name and the page shows related
  products. Otherwise the lead keeps its customs record and gets no website.
- A person is shown only if People Search ties them to a company with the same name and a matching
  address (US, or the same postal code as the customs record).
- A quote from a site is shown only if the exact words are found in the page text.
- Emails come only from the text of the buyer's own site. None are guessed.
- The customs sentence in the draft is fixed text built from the record. If the site cannot be
  read, the draft is a plain template built only from recorded facts.

## Not in scope

- Sending email. The exporter copies the draft and sends it themselves.
- Accounts, billing, a database. Runs are JSON files on disk.
- Customs data for countries other than the US.

## Known limits

- Bills of lading cover sea freight only, and some importers ask Customs to hide their name.
- Company names on customs records are messy. Some leads end with no website or contact.
- People Search coverage is thin for very small importers.
- The parser depends on the layout of the customs site. A layout change needs a parser fix; the
  tests run against saved pages.
