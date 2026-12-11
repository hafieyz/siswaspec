# Shopee picks with daily price checks

Status: planning. Agreed with the owner on 2026-12-11 (grill session, rounds
1 to 3). Nothing here is built yet except the probe in Delivery step 1.

Terms: **Shopee pick**, **Deeplink** and **Price check** are in `GLOSSARY.md`.

## Problem

Since the Shopee snapshot (30 July) passed the 60-day limit, the site and Tanya
only list Lazada laptops. All 278 Lazada listings cost RM 3,140 or more, so a
student with a budget under RM 3,000 only ever sees laptops above it. There is
no Shopee Affiliate API access, but the owner's Involve Asia account is approved
for siswaspecs.com and has the Shopee MY – CPS offer, its API key, and a Shopee
MY – CPS data feed.

## Solution

A small, hand-chosen set of **Shopee picks** (start with 10, at most 50): exact
Shopee listings and variants that suit a course, each with a **Deeplink** made
through the Involve Asia API. A daily job reads the official Shopee MY – CPS
data feed and records a **Price check** for each pick whose exact variant it can
price. No scraping, ever.

Ranking never uses commission. A pick is chosen for fit, and once priced it is
scored exactly like any other listing.

## Phases

1. **Links first.** Picks show with "Semak harga di Shopee" and no price.
2. **Prices, if the feed allows it.** Only when the probe shows the feed carries
   a listing ID (shop_id + item_id), a MYR price and, for products with several
   variants, the variant (model/SKU) and its own price. If it does not, the
   pilot stays link only.

## Behaviour

### Picks

- Kept in `data/shopee-picks.json`, changed only by pull request. Each entry:
  model name, course categories, Shopee `shopId`, `itemId`, the exact variant
  (`modelId` or SKU, plus its label, e.g. "16GB / 512GB"), and the deeplink.
- The file says, at the top, that picks are chosen on fit, never on commission.
- First batch: 10 picks from Shopee Mall or official shops, about 2 per course
  group, aimed at RM 2,000 to 3,500 (the gap Lazada leaves). Candidates come
  from feed rows, not from browsing Shopee. The owner approves the list in its
  pull request.

### Deeplinks

- Made with `POST /deeplink/generate` (offer Shopee MY – CPS) for the pick's
  exact product URL, and stored in the pick. Links come back on `invl.me`,
  which the site and the advisor add to their allowed shop-link hosts.
- Limits: 60 calls a minute, 1,000 new links per rolling 30 days. A link is
  only made for a new pick or a broken one.

### Prices (Phase 2)

- A pick gets a price only from a feed row for its exact variant, or from the
  product's row when the product has a single variant. A "dari RM…" price
  (lowest of several variants) is never shown for a variant.
- The daily job writes `priceRm` and `priceCheckedAt` into that pick's row in
  `data/models.json` (`shop: "shopee"`, id `m-<shopId>:<itemId>`, plus the
  variant). Links stay in the picks file; prices stay in `models.json`.
- A price with no check in the last 48 hours is not shown. The 48 hours count
  from the real check time, since scheduled runs can start hours late.
- Lazada keeps its 60-day rule for now. Revisit once the Shopee job has run
  reliably for a few weeks.

### What visitors see

- **No checked price:** a card with the laptop, the variant, "Semak harga di
  Shopee", and the commission line.
- **Checked price:** the price, "Harga disemak 11 Dis, 8:17 pagi", "Beli di
  Shopee", and the commission line.
- **Commission line**, under the Shopee button only: "Kami mungkin terima
  komisen. Harga anda sama." (English: "We may earn a commission. Your price is
  the same."). This replaces the 2026-12-08 "no affiliate words" rule for this
  one line in this one place; the test keeps the rule everywhere else.

### Tanya

- Unpriced picks appear in the course step only ("Pilihan pelajar … di
  Shopee"), never among the budget-ranked cards and never as "within budget".
- Priced picks (checked within 48 hours) join the budget-ranked cards and are
  scored the same way as Lazada listings.

### When the feed fails

- The job writes nothing when the feed is empty, can't be read, or yields
  under half the picks priced last time. It never writes a blank price. The run
  is marked failed so it shows in Actions.
- Old prices stay until their 48 hours run out, then hide by themselves.

## Runner and storage

- GitHub Actions in the site repo, Node script, daily at `17 0 * * *` (8:17 am
  MYT), plus `workflow_dispatch`.
- Secrets: `INVOLVE_API_KEY`, `INVOLVE_API_SECRET`, `INVOLVE_SHOPEE_FEED_URL`.
  None are ever printed.
- Storage: `data/shopee-picks.json` (picks, deeplinks) and `data/models.json`
  (prices, check times). No database. A commit triggers Netlify's automatic
  deploy and Tanya re-reads `models.json` within an hour, so nobody redeploys
  by hand.

## Delivery

1. **Probe (draft PR, manual workflow, no site data):** checks the three
   secrets are set, logs in to the API, finds the Shopee MY – CPS offer, makes
   one test deeplink, and summarises the feed (format, columns, row count,
   laptop rows, whether shop/item/variant IDs and MYR prices are present, how
   fresh it is). Its result decides Phase 2.
2. **Picks + link-only cards** (site and advisor PRs): the picks file, the
   deeplink script, cards, the commission line, `invl.me` allowed.
3. **Daily prices** (only if the probe says the feed is good enough).

## Out of scope

- Scraping Shopee or any shop page.
- Ranking or choosing by commission.
- Shopee's own Affiliate API (it is limited to Network Partners).
- Changing Lazada's freshness rule.
