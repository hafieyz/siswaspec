# Shopee picks with daily price checks

Status: planning. Agreed with the owner on 2026-12-11 (grill sessions). The
probe (Delivery step 1) is built and has run; the first picks list is in
`data/shopee-picks.json`.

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
- Shops: official or preferred shops only (the feed's `is_official_shop` /
  `is_preferred_shop`). A shop's name alone ("Brand Store") does not count.
- Price band: about RM 2,000 to 3,500. Course groups whose requirements need a
  discrete GPU may have picks up to RM 4,500; Tanya still marks them over
  budget when they are.
- A pick must meet its course groups' minimum RAM and storage (the course
  requirements). The variant is chosen for fit first.
- First list: 10 picks, chosen from the feed's laptop rows and approved by the
  owner in its pull request. No pick yet meets Multimedia-Film (GPU and 1TB).

### Deeplinks

- Made with `POST /deeplink/generate` (offer Shopee MY – CPS) for the pick's
  exact product URL, and stored in the pick. Links come back on `invl.me`,
  which the site and the advisor add to their allowed shop-link hosts.
- Limits: 60 calls a minute, 1,000 new links per rolling 30 days. A link is
  only made for a new pick or a broken one.

### Prices (Phase 2)

- A pick gets a price only when its variant's price (`model_prices`, matched
  by `model_ids`) and the listing's `sale_price` agree within RM 1. When they
  disagree (10% of laptop rows in the first scan), the pick is link only. This
  holds whichever of the two columns turns out to be today's price.
- A "dari RM…" price (lowest of several variants) is never shown for a
  variant.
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

### When a pick leaves the feed

- If a pick's listing or variant is missing from the feed, the whole pick is
  hidden (its link may be dead) and the run summary lists it for replacing.

### Checking by hand

- The owner checks every pick in the Shopee app once before launch, then only
  when the job flags a price that moved more than 15% in a day.
- During the pilot, only picks are shown; the other feed laptops are not.

### When the feed fails

- The job writes nothing when the feed is empty, can't be read, or yields
  under half the picks priced last time. It never writes a blank price. The run
  is marked failed so it shows in Actions.
- Old prices stay until their 48 hours run out, then hide by themselves.

## What the probe found (2026-12-11)

- API login, the Shopee MY – CPS offer (id 5032) and a test deeplink on
  `invl.me` all work.
- The feed is one CSV of about 2.2 GB, refreshed daily (copy dated 11 Dec,
  6:23 am MYT), from `affiliate.shopee.com.my`. Columns include `shopid`,
  `itemid`, `title`, `price`, `sale_price`, `model_ids`, `model_names`,
  `model_prices` (variants, `|`-separated), `is_official_shop`,
  `is_preferred_shop`, `global_brand` and `global_category1–3`. There is no
  stock, currency or update-time column.
- 504 laptops ("Computers & Accessories > Laptops"): 25 from official shops,
  18 from preferred shops; 119 priced RM 2,000 to 3,500. 20 have variant lists
  that don't line up; 50 have a `sale_price` outside their variant prices.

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
