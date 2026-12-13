# Admin dashboard v2 (Overview) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Overview at the top of /admin showing the DeepSeek balance and Tanya activity, shop taps, listing freshness and moderation counts.

**Architecture:**
- The advisor stores balance readings and per-laptop tap counts in its own tables.
- The API adds one admin-only read route, `GET /admin-api/overview`.
- The admin page renders that route plus the public `/data/models.json`.

There are three repos and three draft PRs, shipped in this order: advisor, then API, then site.

**Tech Stack:**
- Advisor: Python FastAPI with psycopg (pytest, `MemoryLimits` in tests).
- API: FastAPI with psycopg (tests only through `dev/test-local.sh`).
- Site: vanilla JS, with Playwright browser tests in `tests/browser/*.cjs`.

**Spec:** `docs/specs/admin-dashboard-v2.md`, on site branch `docs/admin-dashboard-v2`.

## Global Constraints

- Never run tests against production.
  - The API runs only `dev/test-local.sh`.
  - The advisor runs `python -m pytest -q`.
  - The site runs browser tests against `dist` served locally, with every `/admin-api` call faked by `page.route`.
- No secrets in code, tests, logs or PR text. The DeepSeek key is used only inside the advisor's balance call and is never logged.
- Nothing stored identifies a student. A tap count is day + name + key `<place>:<shop>:<laptop>`, plus a count.
- Never use the words "affiliate" or "commission" in any visible text, /admin included.
- Admin page:
  - The CSP allows no inline script, no `<style>`, no `style=` attributes, no `on*` handlers and no `eval`. Setting `el.style.width/height` from JS is fine.
  - Data goes in only through `textContent`/`createElement`.
  - Use the self-hosted Bricolage Grotesque and Geist, and the admin.css tokens.
  - Support light and dark themes and 44 px targets, with no horizontal scroll at 390 px.
- Phone order: advisor, clicks, listings, moderation, traffic, tabs.
- Times shown are in Asia/Kuala_Lumpur. "Today" is the MYT calendar day; "7 days" is today plus the 6 days before it.
- Balance thresholds:
  - `very_low`: below 0.50 USD or 3.50 CNY.
  - `low`: below 2 USD or 14 CNY.
  - Any other currency never goes low.
  - `failing`: no good reading, or the last good reading is more than 2 h old.
  - `down`: the latest good reading has `available=false`.
  - Priority: down, then failing, then very_low, then low, then ok.
- Listing freshness:
  - Shopee is amber when more than 30 h old; Lazada when more than 36 h old.
  - A Shopee price counts as stale when it is more than 48 h old or missing.
- Commit trailers (every commit):
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01KZVhuqy48iMTGv338xB3o3
  ```
- PRs are opened as drafts with `gh api repos/hafieyz/<repo>/pulls -F draft=true`. Their bodies end with the Claude Code footer. Nothing is merged without the owner's yes.

## Review Focus

1. **DeepSeek returns HTTP 200 with an empty `balance_infos` or a non-numeric `total_balance`.** It must store an `ok=false` row, not crash the background loop. The test goes in Task 1.
2. **The balance call hangs.** The 10 s timeout must stop it without blocking the catalog refresh or the purge. Task 1 has a test with a fake client that raises a timeout.
3. **A beacon `laptop` value of `'../x'`, 61 characters, a number, or `null`.** The event is still counted and no `shop_click` row is written. Tests go in Task 2.
4. **The overview runs before the advisor migration, so the advisor tables are missing.** `advisor` and `clicks` come back null, `moderation` still comes back, and the status is 200. The test goes in Task 3.
5. **`/data/models.json` fails or has no Shopee rows on the admin page.** Only the Listings panel says "Couldn't read listings."; top-laptop names fall back to ids. The test goes in Task 5.

---

## PR 1 — Advisor (`/home/user/siswaspec-advisor`, branch `feat/admin-overview` from `origin/main`)

### Task 1: Balance check and readings table

**Files:**
- Create: `migrations/2026-12-13_admin_overview.sql`
- Create: `advisor/balance.py`
- Modify: `advisor/limits.py`, `advisor/app.py`
- Test: `tests/test_balance.py`

**Interfaces:**
- Produces:
  - Table `advisor_balance(checked_at timestamptz primary key default now(), ok boolean not null, available boolean, amount numeric(12,4), currency text check (currency is null or length(currency) <= 8), daily_cap_usd numeric(8,2))`. The API reads it in Task 3.
  - The same migration also replaces the `advisor_counters` name check with `('chat_started','category','recommended','limit_hit','failover','event','shop_click')`, used by Task 2.
  - `advisor.balance.Reading(ok: bool, available: bool | None, amount: float | None, currency: str | None)` (a frozen dataclass).
  - `async fetch_balance(cfg: ModelConfig, client: httpx.AsyncClient) -> Reading | None` returns `None` when the check does not apply: the host is not `api.deepseek.com` or there is no key.
  - `Limits.add_balance(r: Reading, daily_cap_usd: float) -> None`. `BalanceCheck` passes `settings.daily_cap_usd` on every row, ok or not.
  - `Limits.purge_balance(keep_days: int, today: str | None = None) -> int`. Both methods exist on `MemoryLimits` (which keeps a `balances` list of `(checked_at_iso, Reading, daily_cap_usd)`) and on `PostgresLimits`.
  - `BalanceCheck(limits, cfg, daily_cap_usd, every_seconds=1800, client_factory=...)` with `async run_if_due() -> None`. It is due on its first call and then every 30 min. It swallows and logs only the exception type.

Steps:

- [ ] **Step 1: Write the failing tests in `tests/test_balance.py`.** Fake the HTTP side with `httpx.MockTransport`.
  - `test_reads_usd_entry`: `{"is_available":true,"balance_infos":[{"currency":"CNY","total_balance":"30.00"},{"currency":"USD","total_balance":"4.82"}]}` gives `Reading(True, True, 4.82, 'USD')`.
  - `test_first_entry_when_no_usd`: CNY only gives `Reading(True, True, 30.0, 'CNY')`.
  - `test_not_available_kept`: `is_available:false` gives `ok=True, available=False`.
  - `test_failures_are_not_ok`: for each of status 500, a 401 body, body `"x"`, `balance_infos: []`, `total_balance: "abc"`, and a transport raising `httpx.ReadTimeout`, the result is `Reading(False, None, None, None)`.
  - `test_skipped_for_other_provider`: `base_url='https://api.openai.com/v1'` gives `None`, and with `api_key=''` it also gives `None`. The transport is never called (assert a call counter stays at 0).
  - `test_sends_bearer_to_user_balance`: the request URL is `https://api.deepseek.com/user/balance` and the header is `Authorization: Bearer k`.
  - `test_check_due_every_30_min`: with a fake clock, the calls at t=0, t=60, t=1799 and t=1800 store 2 readings in `MemoryLimits.balances`.
  - `test_check_survives_errors`: `fetch` raising `RuntimeError` leaves no row and does not raise from `run_if_due`.
  - `test_cap_stored_with_each_reading`: with `daily_cap_usd=3.0`, both an ok row and a failed row store 3.0.
  - `test_purge_balance_keeps_30_days`: rows aged 0, 29, 30, 31 and 90 days, purged with 30, leave 3 rows.
- [ ] **Step 2: Run `python -m pytest -q tests/test_balance.py`.** Expected: FAIL with `ModuleNotFoundError: advisor.balance`.
- [ ] **Step 3: Implement `advisor/balance.py`, the Limits methods and the migration.**
  - The URL is `cfg.base_url.rstrip('/') + '/user/balance'`, called with `timeout=10`.
  - `amount` is `float(total_balance)`.
  - `PostgresLimits.add_balance` inserts with `now()`.
  - `purge_balance` deletes rows where `checked_at < (cutoff_day)::date`.
  - The migration grants select, insert and delete on `advisor_balance` to `siswaspec_advisor`. It is idempotent and wrapped in `begin`/`commit`, with the same header style as `2026-12-04_advisor_event_counts.sql`, including "run as the database owner".
- [ ] **Step 4: Wire it into `create_app` lifespan.**
  - Build `BalanceCheck(limits, settings.primary, settings.daily_cap_usd)` with one shared `httpx.AsyncClient` closed on shutdown.
  - In `loop()`, call `await check.run_if_due()` after `purge.run_if_due()`.
  - In `DailyPurge.run_if_due`, also call `purge_balance(30, day)` in the same `to_thread` try.
  - Add `test_lifespan_runs_balance_check` to the test file: `create_app(..., refresh_in_background=True)` inside `TestClient` with a monkeypatched `fetch_balance` gives one reading.
- [ ] **Step 5: Run `python -m pytest -q`.** Expected: all pass, the old tests included.
- [ ] **Step 6: Commit** `feat: DeepSeek balance check every 30 min, readings kept 30 days`.

### Task 2: Laptop id on shop-tap beacons, plus `pick_shopee_click`

**Files:**
- Modify: `advisor/app.py`
- Test: `tests/test_event_endpoint.py`

**Interfaces:**
- Consumes: the `shop_click` counter name from the Task 1 migration.
- Produces:
  - Counter rows `name='shop_click'`, `key=f'{place}:{shop}:{laptop}'`, with place mapped `card→tanya`, `listing→browse`, `pick→picks` and `quickmatch→quickmatch`.
  - The new event name `pick_shopee_click`. Tasks 3 and 4 rely on both.

Steps:

- [ ] **Step 1: Add the failing tests.**
  - `test_click_with_laptop_counts_twice`: `{'name':'listing_lazada_click','laptop':'lz-15002900664'}` gives event counts `{'listing_lazada_click': 1}` and `shop_click` `{'browse:lazada:lz-15002900664': 1}`.
  - `test_place_mapping`: `card_shopee_click` maps to `tanya:`, `quickmatch_lazada_click` to `quickmatch:` and `pick_shopee_click` to `picks:shopee:`.
  - `test_bad_laptop_ignored`: for each of `'../x'`, `'a'*61`, `7`, `None` and `''` there is a 204, the event is counted, and there is no `shop_click`.
  - `test_laptop_ignored_on_non_click_events`: `hero_prompt` with `laptop` gives no `shop_click`.
  - `test_rate_limited_beacon_writes_neither`: past the limit, there are no new rows of either kind.
- [ ] **Step 2: Run `python -m pytest -q tests/test_event_endpoint.py`.** Expected: the new tests FAIL.
- [ ] **Step 3: Implement it in `/event`.**
  - Add `pick_shopee_click` to `EVENTS`.
  - Add `LAPTOP_RE = re.compile(r'[A-Za-z0-9_:-]{1,60}')`, checked with `fullmatch`.
  - Add `SHOP_CLICK = re.compile(r'(card|listing|pick|quickmatch)_(shopee|lazada)_click')`.
  - Inside the existing `limiter.allow(...)` branch, after the event count, call `await bg(limits.count, 'shop_click', key)`.
- [ ] **Step 4: Update the README** "Counts" section with the new counter, its privacy note, the migration step and the balance check. Run `python -m pytest -q`. Expected: all pass.
- [ ] **Step 5: Commit, push and open the draft PR.**
  - Commit: `feat: per-laptop shop tap counts and pick_shopee_click`.
  - Push and open the draft PR "Admin Overview: DeepSeek balance readings and per-laptop tap counts".
  - In the body, ask the owner to run the migration before merging.

---

## PR 2 — API (`/home/user/siswaspec-api`, branch `feat/admin-overview` from `origin/main`)

### Task 3: `GET /admin-api/overview`

**Files:**
- Create: `admin_overview.py`, which holds the queries and the `state`/`days_left` functions.
- Create: `dev/advisor-tables.sql`, a copy of the advisor's three tables, `advisor_balance` and both name checks, with no role. It is loaded only by `dev/test-local.sh`.
- Modify: `admin.py` (the route), `dev/test-local.sh` (load the new file after `schema.sql`; add `test_admin_overview.py` to pytest), README.
- Test: `test_admin_overview.py`

**Interfaces:**
- Consumes: the advisor tables from Tasks 1–2 (read over the owner connection).
- Produces: the JSON in the spec's "Response" block, exactly:
  - `advisor.balance.state` is one of `ok|low|very_low|failing|down`;
  - `clicks.byPlace` has keys `tanya, browse, picks, quickmatch`;
  - `topLaptops` items are `{id, shop, count}`.
- Pure functions in `admin_overview.py`:
  - `balance_state(latest_good: dict | None, generated_at: datetime) -> str`, where `latest_good` has `checked_at, available, amount, currency`.
  - `days_left(amount: float | None, currency: str | None, past_spend: list[float]) -> int | None`, where `past_spend` holds the before-today days in the window that have a row.
  - `overview(conn, now: datetime) -> dict`.

Steps:

- [ ] **Step 1: Write the failing pure tests.**
  - State: `down` wins over a stale reading; `failing` for None or for a reading 2 h 1 m old; `ok` at exactly 2 h; USD 0.49 is `very_low`, 0.50 is `low`, 1.99 is `low`, 2.00 is `ok`; CNY 3.49 is `very_low` and 13.99 is `low`; EUR 0.01 is `ok`.
  - Days left: `days_left(4.82,'USD',[0.2,0.3,0.25])` is `19`; with 2 days it is `None`; `[0,0,0]` is `None`; CNY is `None`; an amount of `None` is `None`.
- [ ] **Step 2: Write the failing route tests.**
  - Seed the test DB and sign in the way `test_admin.py` does, with `now` fixed at 2026-12-14T06:05Z, which is 14:05 MYT.
  - `test_overview_requires_admin`: a 401 without the cookie.
  - `test_overview_shape_and_numbers`:
    - `spend.cap` is the newest row's `daily_cap_usd` (3.0), or `None` with no rows.
    - `spend.daily` has 7 entries, oldest first, with missing days set to 0.
    - `chats.today` sums `chat_started` across keys.
    - `topCourses` holds the top 3 `category` keys.
    - `clicks` totals strip `@phone`/`@desktop` and count only `*_click` event keys.
    - `byPlace.picks` comes from `pick_shopee_click`.
    - `topLaptops` gives `[{id,shop,count}]`, at most 5, with places summed.
    - `moderation` matches the Reported filter, and `hidden` is uncapped (seed 201 hidden posts and expect 201).
    - Every number is an `int`/`float`, not a `str` or `Decimal`.
  - `test_balance_fields`: rows at 03:00 (ok) and 06:00 (not ok) give `checkedAt` 06:00Z, `lastGoodAt` 03:00Z and `state == 'failing'`.
  - `test_no_balance_rows`: gives `advisor.balance is None` and `daysLeft is None`.
  - `test_missing_advisor_tables`: drop the advisor tables inside a transaction that is then rolled back, or use a separate schema. The result is a 200 with `advisor` and `clicks` null and `moderation` present.
  - `test_overview_no_store`: the `Cache-Control: no-store` header is set.
- [ ] **Step 3: Run `dev/test-local.sh`.** Expected: the new tests FAIL; the old ones pass.
- [ ] **Step 4: Implement it.**
  - Each panel query runs in its own `try`. A `psycopg.Error` makes that panel `None` and logs only the panel name and error type, and each panel uses its own connection or savepoint so one failure doesn't poison the others.
  - `numeric` becomes `float`.
  - Days are computed with `(now() at time zone 'Asia/Kuala_Lumpur')::date`, but `now` is passed in so tests are fixed.
  - Times are formatted with `iso_dt`.
- [ ] **Step 5: Run `dev/test-local.sh`.** Expected: exit 0, test_api 61/61 and all of pytest passing.
- [ ] **Step 6: Commit, push and open the draft PR.**
  - Commit: `feat: admin overview route`.
  - Push and open the draft PR "Admin Overview: /admin-api/overview". Note that it depends on the advisor migration and returns null panels until that runs.

---

## PR 3 — Site (`/home/user/siswaspec`, branch `feat/admin-overview` from `origin/main`)

### Task 4: Beacon laptop id, pick event, privacy line

**Files:**
- Modify: `advisor.js` (`track`, `buildCard`), `app.js` (shopLink in the model card), `privasi.html`
- Test: `tests/browser/shop-tap-counts.cjs`, new and registered wherever `scripts/run-browser-tests.mjs` discovers tests

**Interfaces:**
- Consumes: the advisor `/event` contract from Task 2.
- Produces: `advisor.track(name: string, laptop?: string)`. The body is `{name, phone, laptop}` only when `typeof laptop === 'string' && laptop.length >= 1 && laptop.length <= 60`.

Steps:

- [ ] **Step 1: Write the failing browser test.** Capture `sendBeacon` bodies through an init script that wraps `navigator.sendBeacon`, and use a local fixture `models.json`.
  - Tapping a Lazada browse card sends `{name:'listing_lazada_click', laptop:'<id>'}`.
  - Tapping a browse row with `pickId` sends `pick_shopee_click`.
  - Tapping a Tanya card head and a Quick Match card head sends `card_*`/`quickmatch_*` with `laptop`.
  - The link still opens: the tab's popup event fires and `href` is unchanged.
  - A 61-character id sends no `laptop` key.
- [ ] **Step 2: Build and run it.** Expected: FAIL, because there is no `laptop` field yet.
- [ ] **Step 3: Implement it.**
  - In `app.js`, shopLink's `counted` becomes `advisor.track(m.pickId ? 'pick_shopee_click' : (shop === 'lazada' ? 'listing_lazada_click' : 'listing_shopee_click'), m.id == null ? undefined : String(m.id))`.
  - In `advisor.js`, buildCard's `counted` passes `id`.
  - Add the privacy line from the spec, word for word, next to the existing counting text:
    - Malay: "Kami mengira klik pada butang kedai bagi setiap laptop setiap hari, tanpa apa-apa yang boleh mengenal pasti anda."
    - English: "We count taps on shop buttons per laptop per day, with nothing that identifies you."
  - Follow privasi.html's existing bilingual markup pattern.
- [ ] **Step 4: Run it, plus the existing `privacy*`, `quickmatch*`, `no-affiliate-words.cjs` and `hallmark-fixes.cjs` tests.** Expected: all PASS.
- [ ] **Step 5: Commit** `feat: shop taps carry the laptop id; picks counted on their own`.

### Task 5: Admin Overview, merged onto v1

**Files:**
- Modify: `admin.html`, `admin.css`, `admin.js`
- Create: `tests/browser/admin-overview.cjs` and `tests/browser/fixtures/admin-overview.json`
  - The fixture holds the ChatGPT samples updated to the spec's shape: `state` added, `listings` dropped, a `quickmatch` place, `topLaptops` with `id`.
  - It covers healthy, low, very_low, failing (with and without `lastGoodAt`), down, empty (all panels null) and error (500).
- Modify: `tests/browser/admin.cjs`. Its fake API gains `overview` → healthy, so it still passes.

**Interfaces:**
- Consumes: Task 3's JSON and `/data/models.json` (`models[].shop`, `.priceCheckedAt`, `.id`, `.name`, top-level `lazada_generated_at`).
- Produces: in admin.js, `loadOverview()`, plus these, which tests call only through the page:
  - `renderAdvisor(data, now)`
  - `renderClicks(data, names)`
  - `renderListings(listings, now)`
  - `listingsFrom(models): {shopeeUpdatedAt, lazadaUpdatedAt, shopeeStale, shopeeTotal}`

Steps:

- [ ] **Step 1: Write the failing `admin-overview.cjs`.** Use `page.route` for `/admin-api/*` and for `/data/models.json` (a fixture with 3 Shopee rows, 1 of them 50 h old, and `lazada_generated_at` 40 h old).
  - Each state shows its badge text and its message exactly as in the spec table. For failing with no good reading, the message is "Couldn't check balance yet".
  - The balance renders as "$4.82 USD". The currency `'XYZ'` renders as "4.82 XYZ" with no error.
  - Days left of `null` shows "—".
  - The spend row reads "Today $0.31 of $3.00 cap". With `spend.cap: null`, the "of … cap" part is left out.
  - With `spend.today` 3.00 and `cap` 3.00, the red message "Daily cap reached: Tanya is paused until 00:00" shows above the low-balance message. With `down` as well, the down message comes first.
  - Top courses show `CS` as "Computer Science", and an unknown key `Foo` as "Foo".
  - There are 7 spend bars and the last one is labelled "Today".
  - The place legend shows Tanya, Browse, Picks and Quick Match with their numbers.
  - Top laptops show tidied names from models.json. An unknown id shows the id itself.
  - Listings show "Overdue" on Lazada (40 h, over 36) and not on Shopee, and "Prices over 48 h old: 1 of 3".
  - A `models.json` 500 shows "Couldn't read listings." and the other panels still render.
  - An overview 500 shows "Overview couldn't load." with Retry. After the fixture switches to healthy, Retry renders the panels.
  - An overview 503 shows "Admin is not set up yet."
  - An overview 401 signs out.
  - The Refresh button is disabled while loading, and afterwards "Updated 14:05" appears.
  - An XSS string as a course key and as a laptop name stays as text, and `window.__pwned` is undefined.
  - At 390 px, `scrollWidth <= 390`, and the panels' DOM order is advisor, clicks, listings, moderation, traffic, then the tabs.
  - Every overview button and link is at least 44 px tall.
  - No CSP violations are reported, using the CSP read from `_headers` the way admin.cjs does.
  - Both themes render: `colorScheme: 'dark'` gives a non-default background.
  - The links are `https://app.involve.asia/` and `https://dash.cloudflare.com/`, both with `target=_blank rel=noopener noreferrer`.
- [ ] **Step 2: Build and run it.** Expected: FAIL, because there is no `#overview`.
- [ ] **Step 3: Merge the Overview.**
  - Start from the current v1 files on `origin/main`.
  - Port from `/tmp/claude-0/-home-user/44367e47-1b81-593f-8e3f-aa5ee0f9e74e/scratchpad/overview-upload/`:
    - the `#overview` section (inserted after `.bar`),
    - the `/* Overview */` CSS block,
    - the overview CSS change that scopes the mobile log styles to `#log`,
    - the JS overview functions, `changes`/`syncQueue` and the `failure(error)` pass-through.
  - Do not take its sign-in, 429, trim, focus, defs, absolute-path or `.ground` changes; v1 wins.
  - Changes to make while porting:
    - The badge and message come from `balance.state`, mapped per the spec table. Remove the page-side thresholds.
    - `Intl.NumberFormat` goes in a try with a fallback of `amount.toFixed(2) + ' ' + currency`.
    - Fetch models.json in parallel with `cache:'no-store'` and pass its listings to `renderListings` separately. A failure affects only that panel.
    - The listings `small` note is "Prices over 48 h old are hidden from students."
    - Add a fourth legend part, Quick Match, with its CSS colour token added to `#overview`.
    - Top laptops look up `id` in a `Map` from models.json and use the name tidy rule. Copy the tidy-name logic into admin.js: strip emoji, then cut at the first `|` and at 60 characters.
    - Add `COURSE_NAMES`, a fixed map of the 8 category keys from app.js's `cat.*` list to their English labels, copied from the English locale strings.
    - Add the cap text and the cap-reached message, ordered down, then cap reached, then failing/low.
    - `signedOut` also clears the listings and names caches.
- [ ] **Step 4: Run `admin-overview.cjs` and `admin.cjs`.** Expected: all checks PASS.
- [ ] **Step 5: Run the full suite and the other checks.**
  - Run `node scripts/run-browser-tests.mjs`, `npm run test:scripts`, `npm run check:csp` and `npm run check:budget`.
  - Expected: all pass, and the CSP is unchanged (`connect-src 'self'` already covers `/data/models.json`).
- [ ] **Step 6: Run `graphify update .`, then commit, push and open the draft PR.**
  - Commit: `feat: admin Overview panels`.
  - Push and open the draft PR "Admin Overview: balance, shop taps, listings health".
  - In the body, say it should merge after the advisor and API PRs. Note that the Involve Asia link is `app.involve.asia`, which the owner will check in the preview.

---

## Order and owner steps

1. Advisor PR. The owner runs `migrations/2026-12-13_admin_overview.sql` as the database owner, then merges, and Railway deploys.
2. API PR. Merge after re-running `dev/test-local.sh` on the exact head; that repo has no CI.
3. Site PR. Merge after CI `checks` is green on the exact head.
