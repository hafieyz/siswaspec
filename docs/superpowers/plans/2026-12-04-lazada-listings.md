# Lazada Laptop Listings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lazada laptops join the Shopee list in `data/models.json`, refreshed by a workflow, shown with shop-aware cards, and ranked by fit only.

**Architecture:**
- **PR 1 (site, `feat/lazada-fetch` from `main`):** a Node fetch script reads the Lazada feed through the existing `lazada.mjs` client, filters it, makes tracking links, and merges the Lazada rows into the current `models.json` (Shopee rows kept). A manual-only workflow commits the result and then starts the existing spec extraction.
- **PR 2 (site, `feat/shop-ui`, stacked on `feat/dashboard-ai` #37):** teaches Teroka, the Dashboard answer cards and Quick Match about `shop`.
- **PR 3 (advisor, `feat/lazada-shop`, stacked on `feat/ask-source-events` #12):** reads `shop`/`imageUrl`, gives Lazada a neutral popularity score, adds the freshness tie-break and the new counts.

**Tech Stack:** Node 22 (`node --test`), vanilla JS site with Playwright browser checks, FastAPI advisor with pytest.

**Spec:** `docs/specs/lazada-listings.md`

## Global Constraints

- Keys only from repo secrets `LAZADA_APP_KEY`, `LAZADA_APP_SECRET`, `LAZADA_USER_TOKEN`; never printed (output goes through `mask()`).
- Feed read: `/marketing/product/feed`, `offerType` 1, `categoryL1` 54, `limit` 100, stop at the first page with no new `productId`, max 60 pages (`fetchAllFeed` in `lazada.mjs` already does this).
- Keep: name contains "laptop" or "notebook" (any case); not an accessory (accessory word **and** no processor); not used/refurbished; RM800 ≤ price ≤ RM12,000; `discountPrice` 9999999999 is no price.
- The same name at the same price keeps one row. Lazada ids are `lz-<productId>`. Tracking tag: `siswaspec`.
- **A Lazada row without a tracking link is never written.** With no working link call, the output equals today's file.
- Bad-day guard: fail and commit nothing if the fetch fails or yields fewer than half the previous Lazada rows (a previous count of 0 never blocks).
- Commission never sorts, filters or breaks ties anywhere. Equal fit → Lazada (current price) first.
- Copy: "Lihat di Lazada →" / "Lihat di Shopee →"; disclaimer "Sahkan spesifikasi dan harga di kedai sebelum beli."; Teroka filter "Semua / Shopee / Lazada", default "Semua".
- Lazada image hosts allowed (site CSP, site and advisor allow-lists, fetch): exactly `my-live-01.slatic.net` and `filebroker-cdn.lazada.com.my`; any other host → no image.
- Lazada link hosts allowed: `c.lazada.com.my`, `s.lazada.com.my`, `www.lazada.com.my` (adjust in Task 1 to what the link call actually returns, and record it).
- Fetch workflow manual-only (`workflow_dispatch`) until after 2026-12-18. PR 2 and PR 3 go live after 2026-12-18.

## Review Focus

1. **The link call answers for only some products** (a partial batch, one product refused). Expected: those rows are dropped, the rest are written, and the guard counts only written rows. *(Task 3)*
2. **First run: the previous `models.json` has no Lazada rows.** Expected: the guard never blocks on "half of 0". *(Task 4)*
3. **A feed row whose picture is on another host** (Lazada adds CDNs). Expected: the row keeps everything but `imageUrl`, and the card shows the placeholder rather than breaking the CSP. *(Tasks 2, 6)*
4. **A worse-fit Lazada listing next to a better-fit Shopee one with a high rating.** Expected: the neutral popularity value never lets Lazada jump a better fit. Only an exactly equal score uses the tie-break. *(Task 9)*
5. **An old cached page, or the advisor, reading rows with no `shop` field.** Expected: treated as Shopee, exactly as today. *(Tasks 6, 8)*

---

## PR 1: Lazada fetch (site, `feat/lazada-fetch` from `main`)

### Task 1: Find the tracking-link call (probe; you run it)

No code. The executor proposes probe settings, the user runs **Actions → Lazada API probe** (mode `probe`) and pastes the summary, and the executor records the answer in the ledger:
- path and method
- parameter names
- batch size
- the response field holding the link
- the link host(s)

Candidates, tried in order until one returns a link:
- `/marketing/getlink` with `{"inputType":"productId","inputValue":"<id>","subIdObject":{"subId1":"siswaspec"}}`
- `/marketing/getlink` with `{"inputType":"url","inputValue":"https://www.lazada.com.my/products/i<id>.html"}`
- `/marketing/link/generate` with the same two shapes.

Use an id from the laptops run. Lazada's error messages name missing or invalid parameters; follow them.

- [ ] **Step 1:** Probe the candidates until one works, or all are exhausted.
- [ ] **Step 2:** Ledger `Task 1: link call = <path> <params> → <field>, hosts <…>, batch <n>`, or `Task 1: no link call found`. In that case Task 3 ships `makeTrackingLinks` returning an empty map, and the PR still merges (it writes today's file unchanged).

### Task 2: Listing filters and the row shape

**Files:**
- Create: `.github/scripts/lazada-listings.mjs`
- Test: `.github/scripts/lazada-listings.test.mjs`
- Modify: `.github/scripts/lazada.mjs`: `laptopsCsv`/`laptopsMarkdown` use `isAccessory` from the new file, and the old `ACCESSORY_WORDS`-only flag goes.

**Interfaces:**
- Produces:
  - `isAccessory(name: string): boolean`
  - `isUsed(name: string): boolean`
  - `PRICE_MIN = 800`, `PRICE_MAX = 12000`
  - `LAZADA_IMAGE_HOSTS: string[]`
  - `selectListings(feedRows: object[]): object[]`: name match, accessory, used, price band (via `rowPrice`), dedupe on lower-cased trimmed name + price (keeps the first, i.e. the highest `sales7d` after sorting with `laptopRows`)
  - `toModelRow(feedRow, url: string): ModelRow`, where ModelRow is `{ id: 'lz-'+productId, shop: 'lazada', name, priceRm, commRate (totalCommissionRate×100, 1 decimal), url, imageUrl|null, shopName: sellerName|null, brand: brandName|null }`

- [ ] **Step 1: Write the failing tests:**
  - **`isAccessory`:** true for 'Laptop Bag 15.6', 'Lenovo | Laptop & Desktop RAM Module 16GB DDR5 5600MHz' and 'USB-C Charger for Laptop 65W'. False for 'Brand New HP EliteBook 840 G9 i5 12th Gen … 32GB DDR5 RAM 1TB SSD', 'H3C | Local AI Long Battery Life Dual OS 2-in-1 Laptop' and 'ASUS TUF Gaming Laptop i7 free bag & mouse'.
  - **`isUsed`:** true for 'Asus … Condition 10/10', 'Refurbished Dell Latitude', 'Used ThinkPad T480', 'Second Hand MacBook', 'Ex-demo HP'. False for 'Brand New HP EliteBook' and 'Lenovo IdeaPad Slim 3'.
  - **`selectListings`:**
    - keeps a RM2,499 laptop
    - drops RM799 and RM12,001
    - drops the 9999999999 placeholder
    - drops a name without laptop/notebook
    - two identical name+price rows (different productId) → one row
  - **`toModelRow`:**
    - id `lz-123`, `shop: 'lazada'`, `commRate` 6.2 from 0.062
    - `imageUrl` from `pictures[0]` only when its host is in `LAZADA_IMAGE_HOSTS`, else `null` (Review Focus 3)
- [ ] **Step 2:** Run `node --test .github/scripts/lazada-listings.test.mjs`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement. The processor rule is a regex over i3/i5/i7/i9, `Core (i\d|Ultra)`, Ryzen, `M[1-4]\b`, Celeron, Pentium, Snapdragon, MediaTek, Athlon. "battery life" is not an accessory word.
- [ ] **Step 4:** Run `node --test .github/scripts/*.test.mjs`. Expected: all pass (update the probe's CSV test expectation for the new flag).
- [ ] **Step 5:** Commit "feat: Lazada listing filters and model rows".

### Task 3: Tracking links

**Files:** Modify `.github/scripts/lazada-listings.mjs`; test in `lazada-listings.test.mjs`.

**Interfaces:**
- Consumes: Task 1's ledger line, and `callApi` from `lazada.mjs`.
- Produces: `makeTrackingLinks(productIds: (string|number)[], { userToken, appKey, secret, fetchImpl }): Promise<Map<string, string>>`. productId → https link on an allowed link host. Batches of Task 1's size. A failed batch or an off-host link is left out, never thrown. Every link carries the tracking tag `siswaspec` in the sub-ID parameter Task 1 found. If the call has no sub-ID, ledger that and send the links without one.

- [ ] **Step 1: Write the failing tests** (fake `fetchImpl` answering in Task 1's recorded shape):
  - every id gets its link
  - a batch that errors leaves only its ids out (Review Focus 1)
  - a link on `evil.example` is left out
  - an empty input makes no calls
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement per Task 1. If Task 1 found no call, implement it to return an empty map, with one test asserting that, and ledger the ruling.
- [ ] **Step 4:** Run all script tests. Expected: pass.
- [ ] **Step 5:** Commit "feat: Lazada tracking links".

### Task 4: Merge, guard, contract

**Files:**
- Create: `.github/scripts/lazada-fetch.mjs` (CLI: `node .github/scripts/lazada-fetch.mjs [--models data/models.json]`)
- Test: `.github/scripts/lazada-fetch.test.mjs`
- Modify: `.github/scripts/check-models.mjs` and its test; `data/README.md` (contract: `shop`, `imageUrl`, the Lazada writer)

**Interfaces:**
- Produces:
  - `mergeModels(previous: object, lazadaRows: ModelRow[], now: Date): object`
    - Shopee rows: every previous row whose `shop` is missing or `'shopee'`, kept unchanged.
    - Lazada rows: the new ones.
    - Top-level fields: kept, except `generated_at = now`, a `lazada_generated_at` field added, and `counts.lazada` set.
  - `guard(previousLazadaCount: number, newLazadaCount: number): string|null`: the reason to stop, or null. It stops when `newLazadaCount < previousLazadaCount / 2`, and never when the previous count is 0.
  - CLI exit code: 0 when written or unchanged; 1 on fetch failure or a guard stop (the file is left untouched).
  - Contract additions: `shop` ∈ {absent, 'shopee', 'lazada'}; a Lazada row needs a `url` on an allowed link host; `imageUrl` (when present) on an allowed image host.

- [ ] **Step 1: Write the failing tests:**
  - **Merge:**
    - keeps 2 Shopee rows (one without `shop`) and replaces 3 old Lazada rows with 2 new
    - `counts.lazada` is 2
    - `generated_at` changes
    - Shopee rows deep-equal their input
  - **`guard`:**
    - (0, 0) null and (0, 5) null (Review Focus 2)
    - (100, 49) stops and (100, 50) null
  - **Contract:**
    - a Lazada row on `evil.example` fails
    - a Shopee row without `shop` passes
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The CLI wires `fetchAllFeed` → `laptopRows` → `selectListings` → `makeTrackingLinks` → `toModelRow` (only ids with a link) → `mergeModels` → `guard` → `checkModels` → write with 2-space JSON and a final newline. It prints a masked summary (pages, stop reason, kept, dropped by reason, links made) to stdout and to `GITHUB_STEP_SUMMARY`.
- [ ] **Step 4:** Run all script tests. Also run `node .github/scripts/check-models.mjs`. Expected: today's file passes.
- [ ] **Step 5:** Commit "feat: merge Lazada rows into models.json with a bad-day guard".

### Task 5: Manual-only fetch workflow

**Files:**
- Create: `.github/workflows/lazada-fetch.yml`
- Modify: `.github/workflows/extract-specs.yml` (add `workflow_dispatch:` if missing)

**Interfaces:**
- Produces:
  - Workflow "Lazada fetch", `on: workflow_dispatch` only. A comment says the daily `schedule` is added after 2026-12-18.
  - `permissions: contents: write, actions: write`.
  - Steps:
    1. unit tests
    2. `node .github/scripts/lazada-fetch.mjs`
    3. commit `data/models.json` if changed (the `extract-specs.yml` pattern, rebasing on a moved `main`)
    4. `gh workflow run extract-specs.yml`, because a commit pushed with `GITHUB_TOKEN` does not trigger the `paths:` push trigger
  - Secrets passed only via `env:`.

- [ ] **Step 1:** Write the workflow. Validate it with `python3 -c "import yaml; yaml.safe_load(open('.github/workflows/lazada-fetch.yml'))"`. Expected: no error.
- [ ] **Step 2:** Dry run without keys: `node .github/scripts/lazada-fetch.mjs`. Expected: exit 1, "page 1 failed: LAZADA_APP_KEY…", and `data/models.json` unchanged (`git diff --quiet data/models.json`).
- [ ] **Step 3:** Commit "feat: manual-only Lazada fetch workflow". Push `feat/lazada-fetch`. Open the PR only when the user asks; after merging, the user runs it once and pastes the summary.

---

## PR 2: Shop-aware UI (site, `feat/shop-ui` stacked on `feat/dashboard-ai`)

### Task 6: Teroka cards, filter, CSP, copy

**Files:**
- Modify:
  - `app.js` (`safeShopeeUrl` → `safeShopUrl`, `modelImageUrl`, `renderModels`, the model-card CTA and rating line, `loadModels`)
  - `index.html` (Teroka filter; copy at the hero lede, the Cari Model notice, the sources list, the affiliate disclosure, `.ai-disclaimer`)
  - `_headers` (CSP `img-src`)
  - `styles.css`
- Test: create `tests/browser/shop-cards.cjs`; add a README row.

**Interfaces:**
- Produces:
  - `app.safeShopUrl(raw: string, shop: 'shopee'|'lazada'): string|null`. Shopee hosts as today; Lazada link hosts from the Global Constraints.
  - `app.modelImageUrl(m): string|null`. Shopee: the hash as today. Lazada: `m.imageUrl` only on an allowed host.
  - `app.shopOf(m): 'shopee'|'lazada'` (missing → 'shopee').
  - `app.state.shopFilter: 'all'|'shopee'|'lazada'`, buttons `[data-act="shop-filter"][data-arg]`.
  - Click count `listing_lazada_click`.

- [ ] **Step 1: Write the failing browser checks** (route `data/models.json` to a fixture with 2 Shopee rows, one without `shop`, and 2 Lazada rows):
  - a Lazada card shows "Lazada" and "Lihat di Lazada →", and has no ⭐ line
  - the Shopee cards are unchanged (Review Focus 5)
  - the Lazada `imageUrl` loads with no CSP console error; an off-host `imageUrl` shows the placeholder (Review Focus 3)
  - the filter: "Lazada" shows 2 cards, "Shopee" 2, "Semua" 4
  - clicking a Lazada card beacons `listing_lazada_click`
  - `.ai-disclaimer` reads "AI boleh silap. Sahkan spesifikasi dan harga di kedai sebelum beli."
- [ ] **Step 2:** Run `node tests/browser/shop-cards.cjs`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Copy:**
    - hero lede: "harga terkini di Shopee dan Lazada"
    - Cari Model notice and sources list: "program afiliat Shopee dan Lazada"
    - disclosure: "Pautan ke Shopee dan Lazada adalah pautan afiliat…" (rest unchanged)
  - **CSP:** add the two hosts to `img-src` only.
  - **Filter:** chips use the existing chip styles, with 44px targets on phones.
- [ ] **Step 4:** Run `shop-cards.cjs`, `sizes.cjs`, `teroka-models.cjs`, `teroka-cards.cjs`. Expected: pass.
- [ ] **Step 5:** Commit "feat: Lazada cards and a shop filter in Teroka".

### Task 7: Dashboard answer cards and Quick Match

**Files:**
- Modify: `advisor.js` (`buildCard` and its options: image, href, CTA, the source note at lines ~502–525), `app.js` (Quick Match cards, `clickEvent`)
- Test: `tests/browser/shop-cards.cjs`

**Interfaces:**
- Consumes: Task 6's `safeShopUrl`, `modelImageUrl` and `shopOf`; the advisor card fields `shop` and `imageUrl` from Task 8.
- Produces: counts `card_lazada_click` and `quickmatch_lazada_click`.
  - Card note: "Pautan afiliat <Shopee|Lazada>. Harga pada <date>. Sahkan spesifikasi dan harga di kedai sebelum beli."
  - Score label `'Rating dan jualan Shopee'`: kept for Shopee cards, omitted for Lazada cards.

- [ ] **Step 1: Write the failing checks** (mock the advisor stream with one Lazada card):
  - label, CTA and image as in Task 6
  - a click beacons `card_lazada_click`
  - a Quick Match Lazada card beacons `quickmatch_lazada_click`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full browser suite (with `AXE`) and `node --test .github/scripts/*.test.mjs`. Expected: all pass.
- [ ] **Step 5:** Commit "feat: Lazada in Dashboard answers and Quick Match". Push `feat/shop-ui`. Open the PR when asked.

---

## PR 3: Advisor (`feat/lazada-shop` stacked on `feat/ask-source-events`)

### Task 8: Catalog and card fields

**Files:**
- Modify: `advisor/catalog.py` (`Listing`, `build_catalog`), `advisor/agent.py` (`_card`)
- Test: `tests/test_catalog.py`, `tests/test_agent.py` (or the existing equivalents)

**Interfaces:**
- Produces:
  - `Listing.shop: str = 'shopee'` and `Listing.image_url: Optional[str] = None`. Lazada `image_url` is kept only on `LAZADA_IMAGE_HOSTS`, a constant in `catalog.py`.
  - Card dict: gains `'shop'`; `'imageUrl'` is the Shopee hash URL as today, or the Lazada `image_url`.
  - A Lazada listing's `url` is kept only on an allowed link host.

- [ ] **Step 1: Write the failing tests:**
  - a row without `shop` → 'shopee' (Review Focus 5)
  - a Lazada row → `shop` 'lazada', `image_url` kept; an off-host image → None; an off-host url → None
  - the card carries `shop` and the right `imageUrl`
- [ ] **Step 2:** Run `python -m pytest -q`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `python -m pytest -q`. Expected: all pass.
- [ ] **Step 5:** Commit "feat: read shop and Lazada image from models.json".

### Task 9: Neutral popularity, freshness tie-break, counts, wording

**Files:**
- Modify: `advisor/ranking.py` (`_shopee`, `score_all`), `advisor/app.py` (`EVENTS`), `advisor/prompts.py` (line 45), `README.md`
- Test: `tests/test_ranking.py`, `tests/test_event_endpoint.py`

**Interfaces:**
- Produces:
  - **Popularity part for Lazada:** the mean `_shopee()` of the Shopee candidates in the same call, or 0.5 when there are none. Lazada has no rating or sales data, and this neither punishes nor boosts it.
  - **Sort key:** `(-score, 0 if shop=='lazada' else 1, price_rm, id)`.
  - **`EVENTS`:** adds `card_lazada_click`, `listing_lazada_click`, `quickmatch_lazada_click`.
  - **Prompt line 45:** "…the website reminds students to verify at the shop (Shopee or Lazada)…".

- [ ] **Step 1: Write the failing tests:**
  - **Equal score:** a Lazada and a Shopee listing with identical specs and price → Lazada first.
  - **Better fit wins** (Review Focus 4): a Shopee listing with a clearly better fit (more RAM within budget) and rating 4.9 still beats a Lazada one.
  - **Commission is ignored:** commission never changes order (two otherwise identical Lazada rows with `commRate` 0.1 and 10 → ordered by price, then id).
  - **Counts:** the three events count with the @phone/@desktop suffix.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `python -m pytest -q`. Expected: all pass.
- [ ] **Step 5:** Commit "feat: Lazada ranks by fit with a freshness tie-break; Lazada click counts". Push `feat/lazada-shop`. Open the PR when asked.
