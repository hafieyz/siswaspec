# Shopee picks with daily price checks

Status: live since 2026-12-11. Agreed with the owner on 2026-12-11 (grill
sessions). All three Delivery steps are built and merged; the daily price job
runs at 8:17 am MYT. See "Live state" below for what is shown today.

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

- **Teroka (Cari Model) is the browse list.** A priced pick (checked within 48
  hours) is an ordinary card in it, with no tag and no commission line:
  "Lihat di Shopee", WhatsApp and Bandingkan. There is no picks section above
  the list.
- **Tanya** shows no pick cards. Priced picks reach students as ordinary
  budget-ranked cards; a pick with no checked price shows nowhere until the
  price job prices it.
- **No affiliate words anywhere** (the 2026-12-08 rule, with no exception):
  no "komisen", "commission", "afiliat" or "affiliate" in what visitors see
  or hear. Links keep `rel="sponsored nofollow"` for search engines.

### Photos

- A pick shows its feed photo only once the owner has approved that exact
  photo: its hash goes in the pick's `photoHash` in `data/shopee-picks.json`
  (none at first). Sellers often lead with promo images (a free bag; an "RTX
  4060" banner on an RTX 2050 laptop), so nothing unchecked reaches students.
- The price job reads each pick's first photo from the feed and prints its
  link and status in the run summary (shown, not approved yet, changed since
  it was approved, no photo in the feed). It writes `imageHash` into
  `models.json` only when the feed photo matches `photoHash`. A seller who
  swaps the photo changes its hash, and the card goes back to the placeholder
  until the owner checks it again.
- The site and Tanya need no rule of their own: they show whatever photo
  `models.json` has, on the Shopee image host only.

### Tanya

- No picks in the course step (removed 2026-12-11). Unpriced picks are never
  among the budget-ranked cards and never "within budget".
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

## Whole feed (decided 2026-12-11)

The owner asked for the whole Shopee feed, not just the 10 picks (about 500
laptops instead of 8). Decided in a grilling session. Where this section and the
picks-only rules above it (Picks, Prices, Tanya, When a pick leaves the feed)
disagree, this section wins:

- **What shows:** every laptop in the feed's laptop category. Removed only:
  no usable price; a bait price (no price from RM 500 to RM 20,000); the
  same title listed twice by one shop; instalment listings ("ansuran",
  "instalment(s)", "Aeon Credit" in the title or shop name: prices padded
  for monthly plans). Unbranded laptops stay.
- **Used laptops** stay, flagged `used` when the title says used, terpakai,
  second hand, 2nd hand, refurbished, recond, pre-owned, "original use" or "like new".
  Teroka shows "Terpakai" ("Used") by the price; Tanya leaves them out, so a
  used laptop is never ranked as if it were new.
- **Sold out:** the feed has no stock, sold-count or rating column, and
  Shopee pages are never scraped. A laptop that drops out of the feed
  stays until 48 hours after its last check (one gone from the list but still
  in the feed goes at once), so it may have sold out. An out-of-stock variant inside a live listing can't be
  seen; the student finds out on Shopee.
- **Links:** every card links through its own `invl.me` tracking link, never a
  plain Shopee link; a laptop without one is not shown. The feed's
  `product_short link` is Shopee's own `shope.ee`, not a tracking link, so
  links are made through the Involve Asia API and kept for good in
  `.github/data/shopee-links.json`.
- **Link budget (owner, 2026-12-22):** Involve Asia allows 60 requests a
  minute and 1,000 new links in any 30 days. We made 3,834 from 11 to 22
  December, and from 21 December each run stopped at 60. The job now makes at
  most 30 a day and 950 in any 30 days, so none until about 18 January 2027.
  First in line: not marked used, RM 2,000 to RM 4,000, RAM named in the
  title. Never commission.
- **Reuse:** every link ever made is kept (3,500 restored from git history), so
  a returning laptop costs nothing. Yesterday's laptops stay on the list with
  their own check time and hide 48 hours after it.
- **Alert:** the run fails, after saving the list, when under half as many of
  the day's laptops reached the site as the run before.
- **Price:** the lower of `sale_price` and the cheapest variant at RM 500 or
  more, else `price`. Variant prices can be from before a discount (Acer
  Aspire Lite 14: variant RM 3,999, `sale_price` RM 2,793), and variants
  under RM 500 are add-ons (a bag, a RAM upgrade). "Dari RM X" ("From RM X")
  when the listing has more than one price (`priceFrom`), on Teroka and on
  Tanya's cards. "Link only" cards go away.
- **Photos:** the seller's first feed photo; an owner-approved photo in
  `shopee-picks.json` wins. That file becomes the approved-photo list; its
  course and why fields stop being used.
- **Names, specs, ranking:** Shopee rows go through the same name tidying,
  spec reading and Tanya ranking as Lazada rows. Never ranked by commission.
- **One card per listing.** The same laptop from several shops is several
  cards; grouping can come later.
- **No tag, no affiliate wording**, as for the picks.

Rollout:

1. **Report only** (#148): the daily price job, in the same pass over
   the feed, tallies every laptop row (`.github/scripts/shopee-feed.mjs`) and
   adds "Whole Shopee feed (report only)" to its run summary: how many would
   show, how many each filter removed, photos, short-link hosts, and 20
   samples cheapest to dearest. `models.json` is unchanged (picks only).
2. **Switch on**, after the owner read that summary (460 of 504 would show;
   44 removed for price, which led to the RM 500 variant rule; all 460 with a
   photo; short links all `shope.ee`). Its 20 samples showed padded
   instalment prices and used laptops, which led to those two rules. The
   advisor PR goes first (any Shopee row needs `invl.me` and a fresh check;
   used left out; `priceFrom` on cards), then the site PR: the job writes
   every listed laptop with a link (up to 600 new links a run, the rest the
   next day), `check-models` accepts a Shopee row without `pickId`, Teroka
   shows any fresh Shopee row with "Dari" and "Terpakai". The pick-pilot
   pricing (exact variant, link-only, `shopee_picks`) is retired. If the
   feed lists under half as many laptops as there were Shopee rows last time
   (once there are 20 or more), nothing is written. Laptops still waiting for
   a link don't count against this.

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

## Live state (first price run, 2026-12-11)

- Deeplinks: all 10 picks have an `invl.me` link (Shopee deeplinks run: made
  10, failed 0), tagged `aff_sub=siswaspec`, `aff_sub2=<pick id>`.
- Prices: 8 priced, 2 link only, 0 missing. Link only: ASUS Vivobook K3605V
  (variant RM 3,699 vs `sale_price` RM 3,399) and Acer Aspire Lite 14 (variant
  RM 3,999 vs `sale_price` RM 2,793). They get a price by themselves once the
  two columns agree.
- The feed read 1,000,000 rows exactly, which looks like a cap on the feed's
  side. All picks were inside it. A pick outside it would be reported as
  missing and hidden, so the failure is safe; replace that pick.
- Open: Tanya cannot recommend the HP Pavilion Aero 13 yet. Its variant label
  ("13-be0047AU (Light Gold)") names no RAM or CPU, so spec extraction finds
  none, and listings without RAM and CPU are never recommended. Fix by putting
  RAM, CPU and storage in that pick's `variant`. It still shows in Teroka.
- Open: wider Shopee coverage (more than the picks) from the feed's ~504
  laptops is a separate project, to be planned on its own.
- Open: no pick yet for Multimedia-Film (GPU and 1TB).

## Decisions made while building

- The price job replaces every Shopee row in `models.json` with the priced
  picks. The 345 Shopee rows from 30 July were dropped; they were already past
  the 60-day rule, and during the pilot only picks are shown.
- Pick rows carry `pickId`, `variant`, `priceCheckedAt` and an `invl.me` url,
  and never a commission field; `check-models` enforces this. `shopee_picks`
  in `models.json` lists the ids that were priced, link only and missing.
- A priced pick is an ordinary listing: it appears in Teroka's model list and
  Tanya ranks it like any other. (Until 2026-12-11 Tanya's course step also
  showed up to 3 unpriced picks; see below.)
- The site checks the 48 hours when the page loads. Tanya checks them when it
  refreshes its catalog (hourly), so there a price can outlive 48 hours by up
  to an hour.
- Picks showed no feed photo at all from #143 (sellers lead with promo
  images). Approved photos replaced that rule; see Photos.
- Teroka had a "Pilihan pelajar di Shopee" section above the model list
  (#134, then 3 cards and a "Lihat semua" button in #143). It was removed on
  2026-12-11: once Shopee in the list was just the priced picks, the section
  repeated the list's first cards. Cari Model is the browse list; course
  guidance lives in Tanya. No picks filter chip: the Shopee chip already
  shows exactly the picks.
- Shopee means Involve Asia picks only. A Shopee row without a `pickId` (the
  July import's kind, plain `shopee.com.my` links) is rejected by
  `check-models` and never shown by the site. The price job also drops the
  July import's `affiliate_id` and `with_link` / `with_image` counts. The
  advisor is left as is: `models.json` is its only source and can no longer
  carry such rows.
- Later on 2026-12-11 the owner removed the "Pilihan pelajar" tag from
  Teroka's cards and the "Pilihan pelajar di Shopee" cards from Tanya's
  course step. The site ignores any `picks` an older advisor still sends.
  The cost: a pick with no confirmed price is not shown anywhere.
- The commission line ("Kami mungkin terima komisen. Harga anda sama.") that
  #135 and #144 put under pick buttons was removed the same day at the
  owner's request: no affiliate wording anywhere, as the 2026-12-08 rule
  says.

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

All done. Site PRs hafieyz/siswaspec#130, #131, #132 (probe and picks),
#133 (deeplink workflow), #134 (Teroka cards), #135 (chat cards), #138
(deeplinks), #141 (prices on the site), #140 (price job); advisor PRs
hafieyz/siswaspec-advisor#29 (course step picks), #30 (48-hour rule).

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
