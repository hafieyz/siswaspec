# Lazada laptop listings beside Shopee

Status: approved in a grilling session on 2026-12-04. Builds on the Lazada
API client and probe (PRs #32, #39, #40).

## Problem Statement

Every laptop the advisor and Teroka show comes from `data/models.json`: 345
Shopee listings fetched on 2026-07-30. The Shopee refresh job no longer runs,
so those prices are four months old and getting older. Students are told to
check the price on Shopee before buying, but the site itself can't vouch for
any price it shows.

The Lazada Affiliate API is now approved for this account. Probes showed:
- laptops are `categoryL1` 54 in the product feed, and there is no keyword
  search
- the feed pages hold up to 100 rows, later pages repeat earlier products,
  and one full read is 13 pages, 1,093 products
- 361 of those have "laptop" or "notebook" in the name, all with real prices
- rows have no product link, rating or sold count; `sales7d` is 1–2 for
  everything
- commission ranges from 0.1% (official stores) to about 10% (resellers)
- a `discountPrice` of 9999999999 is a placeholder, not a price

## Goal

- Students see current prices: laptops from Lazada join the list next to the
  Shopee ones, refreshed daily.
- Recommendations stay trustworthy: what's recommended depends on fit for the
  course and budget, never on commission.
- Lazada clicks earn affiliate commission, the same as Shopee clicks.

## Constraints

- Vanilla HTML/CSS/JS on the site; the fetch runs in GitHub Actions with Node,
  like the existing scripts. Keys only come from the repo secrets
  `LAZADA_APP_KEY`, `LAZADA_APP_SECRET` and `LAZADA_USER_TOKEN`.
- No scraping of Lazada or Shopee: only the affiliate API.
- Nothing visible goes live before ~2026-12-18, and nothing touches production
  during the 2026-12-11 to 2026-12-18 phone vs desktop measurement.
- Lazada stays off the site until tracking links work.
- Each PR can be undone with one revert.

## Approaches considered

- **Replace** the Shopee list with Lazada: fresh prices, but drops a shop many
  students use.
- **Merge** both shops into one list, each card labelled with its shop.
  **Chosen**: the advisor and Teroka pick the best laptop whoever sells it.
- **Separate** Lazada list or tab: splits the advisor's choices in two.
- **Lazada beside Shopee for the same model**: not possible yet, because
  listings aren't grouped into models; each listing has its own AI-extracted
  specs.

## Decisions

### Which Lazada listings get in

From one full read of `categoryL1` 54 (`offerType` 1, pages of 100, stop at
the first page with no new `productId`, at most 60 pages):

1. The name contains "laptop" or "notebook" (any case).
2. Not an accessory: dropped when the name has an accessory word (bag,
   sleeve, case, cover, stand, charger, adapter, cable, RAM/memory module,
   cooling pad, mouse, hub, dock…) and **no processor** (i3/i5/i7/i9, Ryzen,
   Core Ultra, Apple M1–M4, Celeron, Pentium, Snapdragon, MediaTek…). A laptop
   whose name lists "16GB RAM" or "free bag" stays.
3. Not used or refurbished: dropped when the name says used, second hand,
   refurbished/refurb, "condition x/10", ex-demo, ex-unit and similar.
4. Price between RM800 and RM12,000 (a real `discountPrice`, not the
   placeholder).
5. The same name at the same price listed twice keeps one row.

Generic overseas names ("Lenovo | Thin & Light Laptop") are not filtered
here. The existing AI spec extraction (`extract-specs.yml`) already marks
listings without a clear model as not usable, the same way it treats vague
Shopee titles.

### Tracking links

- Every Lazada link is an affiliate tracking link made with Lazada's
  link-generation call, carrying the fixed tracking tag `siswaspec` (as
  Shopee's links carry `utm_campaign=siswaspec`).
- The call is not known yet; it is found with the probe workflow.
- **If no tracking link can be made, Lazada stays off the site.** A plain
  product link would send traffic for free.

### The merged list

- `data/models.json` keeps its current shape. Each entry gains `shop`
  (`"shopee"` or `"lazada"`) and, for Lazada, a full `imageUrl`, because
  Lazada images aren't on the Shopee image host.
- Lazada ids start with `lz-` so they never collide with Shopee's.
- Lazada rows have no `ratingStar` or `sold`. They keep `commRate` like
  Shopee rows, for reporting only.
- Shopee rows stay as they are, with their July fetch date.
- The spec extraction runs on the merged file exactly as today.

### Ranking

- Commission never sorts, filters or breaks ties, in the advisor or in Teroka.
- When two listings fit equally well, the one with a current price (Lazada)
  goes first. This is a tie-break on freshness only.

### On the site

- Lazada cards show the photo, price, specs, a "Lazada" shop label and a
  "Lihat di Lazada" button. Shopee cards keep "Lihat di Shopee".
- Lazada cards show no rating or sold line.
- The disclaimer becomes "Sahkan spesifikasi dan harga di kedai sebelum
  beli."
- Teroka's laptop listings get a Semua / Shopee / Lazada filter, "Semua" by
  default.
- The security rules allow images from the exact Lazada image hosts the feed
  uses (seen so far: `my-live-01.slatic.net`,
  `filebroker-cdn.lazada.com.my`). No wildcards beyond what the feed needs.
- New click counts `card_lazada_click` and `listing_lazada_click`, next to
  the Shopee ones, with the usual phone/desktop split.

### The fetch

- A GitHub workflow reads Lazada, applies the filters, makes the tracking
  links and writes the merged `data/models.json`, committed to `main`.
- **Bad day guard:** if the fetch fails, or returns fewer than half the
  Lazada laptops of the last committed list, nothing is committed and the run
  fails (red in Actions). The site keeps yesterday's list.
- Manual only ("Run workflow") until after the 2026-12-18 comparison; then a
  daily schedule.

## How it ships

1. **Site, Lazada fetch.** Filters, tracking links, merged `models.json`,
   bad-day guard, manual-only workflow; replaces the probe's accessory flag
   with the processor rule. Merges before 2026-12-11, and its output is not
   shown on the site until PR 2.
2. **Site, shop-aware UI.** Shop labels and buttons, the Teroka filter, the
   image rules, the new disclaimer, the new click counts. Live after
   2026-12-18.
3. **Advisor.** Allows the two new counts, reads `shop` and `imageUrl`, and
   adds the freshness tie-break. Live after 2026-12-18.

## Testing

- **Fetch:** unit tests with recorded feed pages for each filter, the
  duplicate rule, the price band, the placeholder price, the bad-day guard
  and the output shape (the existing contract check in `extract-specs.yml`
  must still pass).
- **Site:** browser checks for a Lazada card (label, button, no rating line,
  photo loads under the security rules), the Teroka filter, and the click
  counts.
- **Advisor:** tests for the tie-break (equal fit, Lazada first; better fit
  always first whatever the shop, whatever the commission) and the two new
  counts.

## Out of scope

- Grouping listings into models, and showing both shops' prices for one
  model.
- Refreshing the Shopee listings.
- Lazada ratings and reviews (not in the feed).
- Using commission anywhere a student sees.
