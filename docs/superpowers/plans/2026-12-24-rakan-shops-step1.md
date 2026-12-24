# Kedai Berdekatan step 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A nearby-shops page that starts from a campus, opens directions and calls, and counts those taps per shop, plus a public "Jadi Rakan" page.

**Architecture:** The API stores one daily total per shop and button and shows them in the owner's overview. The site sorts `data/shops.json` from a campus in `data/campuses.json` or the visitor's position; pure helpers live in `shop-info.js`, rendering stays in `app.js`. "Jadi Rakan" is a static page like `privasi.html`.

**Tech Stack:** FastAPI, psycopg, PostgreSQL; vanilla JS, Leaflet, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-24-rakan-shops-design.md` (Step 1 and Counting) and its mockup.

## Global Constraints

- Two draft PRs: API (Tasks 1-2), then site (Tasks 3-7). The site works fully with the API route missing.
- Counting stores day, shop id, button and a total. No name, course, IP or visitor code in the database.
- Copy: plain Malay and English, no em dashes, no " · " joins, no affiliate wording. "Berbayar" is allowed on the join page only.
- All shop text is rendered with `textContent`. Controls are at least 44px high. No sideways scroll at 320px.
- No new React, no new outside host, no CSP change.
- "Near" is 5 km for the "nothing nearby" line (10 km is step 2's partner section).
- `Arah` = `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lon>`. The visitor's position is never put in it.

## Review Focus

- A campus shares one internet address: many students' taps must still count, so the cap is 10 per address per shop per button per day, not 1. (Task 1)
- Hours that make no sense ("Sa-Th 10:00-06:30") must be left out, never guessed. (Task 3)
- Location refused after a campus was chosen: the list keeps the campus order and says so. (Task 5)
- Search finds nothing, or the campus has no shop within 5 km: a clear line, never an empty box. (Task 5)
- Phone numbers come in many shapes; every `tel:` link must hold digits and one leading `+` only. (Task 3)

## Data decisions

- States checked against DOSM's state borders (`dosm-malaysia/data-open`, `administrative_1_state.geojson`). 8 shops move Selangor -> Kuala Lumpur, 11 move Kedah -> Pulau Pinang. `c-cloud-tech-computer` is left alone: its town says Kulim but its pin is in Pulau Pinang, so one of the two is wrong and the owner must say which.
- Campus positions are the centres of the campus outlines in Overture Maps 2026-12-16 (from OpenStreetMap). One main campus per university: UPTM and the 20 public universities. UPTM is first and is the starting choice, as in the mockup.

---

### Task 1: Count shop taps (API)

**Files:** Create `migrations/2026-12-24_shop_taps.sql`, `shop_taps.py`, `test_shop_taps.py`. Modify `main.py`, `dev/test-local.sh` (add the test file), `README.md` (endpoint, migration).

**Interfaces:**
- Produces: `POST /api/shops/{shop_id}/tap/{kind}` -> 204; `kind` is `directions` or `phone`. Table `shop_taps(day date, shop_id text, kind text, count int, primary key (day, shop_id, kind))`; its check on `kind` also allows step 2's `whatsapp`, `open`, `code`.
- `shop_taps.record(shop_id: str, kind: str, ip: str) -> bool` (False when capped).

- [ ] **Step 1: Write failing tests** in `test_shop_taps.py`: two taps give one row with count 2; the 11th tap from one address answers 204 and the count stays 10, while another address still counts; `/tap/whatsapp` and shop id `X y` answer 422; with the table renamed the route answers 503; the row holds only day, shop_id, kind, count; day is the Malaysian day.
- [ ] **Step 2:** Run `bash dev/test-local.sh`. Expected: the new tests fail with 404.
- [ ] **Step 3: Implement.** Shop id pattern `^[a-z0-9][a-z0-9-]{1,59}$`. Upsert adds 1. The per-address count is in memory, keyed by a hash as votes are, and cleared at 50,000 keys. At most 500 different rows a day; a new row past that is dropped (False). Limits `SISWASPEC_TAP_LIMIT` 30/minute per visitor (nearest the function) and `SISWASPEC_GLOBAL_TAP_LIMIT` 300/minute with its own key.
- [ ] **Step 4:** Run `bash dev/test-local.sh`. Expected: all pass.
- [ ] **Step 5:** Commit.

### Task 2: Show the totals to the owner (API)

**Files:** Modify `admin_overview.py`, `test_admin_overview.py`.

**Interfaces:**
- Produces: overview key `shopTaps`: `{"last7": n, "last30": n, "topShops": [{"id": str, "directions": n, "phone": n}]}` over 30 days, top 10 by total then id; `null` when the table is missing.

- [ ] **Step 1: Write failing tests:** totals over 7 and 30 days with a row 31 days old left out; order; `null` without the table while other panels answer.
- [ ] **Step 2:** Run the suite. Expected: KeyError `shopTaps`.
- [ ] **Step 3: Implement** `_shop_taps(conn, now, first, today)` as a panel.
- [ ] **Step 4:** Run the suite, expect all pass. **Step 5:** Commit, push, draft PR.

### Task 3: Shop data and helpers (site)

**Files:** Create `data/campuses.json`, `shop-info.js`, `scripts/shop-info.test.mjs`. Modify `data/shops.json`, `index.html` (script tag before `app.js`).

**Interfaces:**
- Produces: `window.ShopInfo` with `hoursText(raw, lang) -> string` ('' when unknown), `telHref(phone) -> string|null`, `directionsUrl(shop) -> string`, `place(shop) -> string`.
- `campuses.json`: `{note, source, campuses: [{id, name, label, lat, lon}]}`; `name` is the short name in headings ("UPTM"), `label` the option text ("UPTM, Cheras").

- [ ] **Step 1: Write failing tests:** `Mo-Su 11:00-21:00` -> "Setiap hari, 11:00 pagi hingga 9:00 malam" / "Every day, 11:00 am to 9:00 pm"; `We-Mo 11:00-20:00` -> "Rabu hingga Isnin, ..."; `Mo-Fr 09:00-18:00; Sa 09:00-13:00; Su off; PH off` names the closed days; `Sa-Th 10:00-06:30` -> ''; nonsense -> ''; every raw value in `shops.json` gives '' or text with no raw day code. `telHref('+60 19 313 1562')` = `tel:+60193131562`, `07-2277340` -> `tel:072277340`, too short -> null. `place` drops a town equal to the state. Data: every campus and shop inside Malaysia, 21 campuses, UPTM first, each campus id unique, the 19 moved shops have their new state, no shop at a KL pin says Selangor.
- [ ] **Step 2:** Run `node --test scripts/shop-info.test.mjs`. Expected: file not found.
- [ ] **Step 3: Implement** and edit the data. 12:00 to 12:59 is "tengah hari"/"pm"; pagi before 12, petang 13 to 18, malam from 19.
- [ ] **Step 4:** Run, expect pass. **Step 5:** Commit.

### Task 4: Page markup and look (site)

**Files:** Modify `index.html` (`#pane-shops`), `styles.css`, `i18n/ms.json`, `i18n/en.json`.

**Interfaces:**
- Produces ids: `#shop-campus` (select, `data-act="shop-campus"`), `#btn-locate`, `#shop-origin-note` (`role="status"`), `details.shop-more` with `summary > .pill-more`, `#shop-search`, `#shop-state`, `#shop-heading`, `#shop-count`, `#shop-far`, `#shop-map-toggle` (phones, `aria-expanded`), `#shop-map`, `ul#shop-list`, `#shop-join` link.

- [ ] **Step 1:** Build it as the mockup shows, renaming its `k-` classes. `.pill-more` is reused in step 2.
- [ ] **Step 2:** `npm run build` and `npm run test:scripts`. Expected: pass (both languages hold every key).
- [ ] **Step 3:** Commit together with Task 5, since the page is not usable between them.

### Task 5: Campus order, actions and taps (site)

**Files:** Modify `app.js`. Create `tests/browser/shops-nearby.cjs`. Modify `tests/browser/bottom-nav.cjs` (phone map is opened first), `tests/browser/README.md`.

**Interfaces:**
- Consumes: Task 1's route, Task 3's helpers, Task 4's ids.
- Produces: `app.shopOrigin() -> {lat, lon, name|null}|null`, `app.countShopTap(id, kind)`.

- [ ] **Step 1: Write the failing browser test** at 1280 and 390, Malay and English: starts from UPTM, heading "Semua kedai, terdekat dari UPTM", first shop nearest; choosing another campus reorders and changes the heading; granted location clears the campus choice and choosing a campus clears the location; refused location keeps the campus order and says so beside the button; a campus with no shop within 5 km shows the line and still lists shops; a search with no match shows the "none" line; Arah has the right URL, new tab, `noopener`; Telefon has a `tel:` link or the "no number" text; a tap sends one POST to the right route, a second tap on the same button sends none, and a 503 changes nothing on the page; on phones the list comes first and Leaflet is not downloaded until "Lihat peta"; targets are 44px; no sideways scroll at 320.
- [ ] **Step 2:** Run it. Expected: fails at the first check.
- [ ] **Step 3: Implement.** Taps use `navigator.sendBeacon` with no body, once per shop and button per page load. The map fits the starting point and the 10 nearest shops, and names the starting point.
- [ ] **Step 4:** Run it with `bottom-nav`, `page-speed`, `shop-map`, `i18n`, `audit-a11y`. Expected: pass. **Step 5:** Commit.

### Task 6: Jadi Rakan page and privacy line (site)

**Files:** Create `jadi-rakan.html`, `tests/browser/jadi-rakan.cjs`. Modify `index.html` (footer), both i18n files, `sitemap.xml`, `privasi.html`, `tests/browser/footer.cjs`, `tests/browser/privacy.cjs`, `scripts/minify-static.test.mjs`.

- [ ] **Step 1: Write the failing test:** Malay first, English at `#english`; says 3 months free for the first 3 shops, RM30 a month or RM300 a year, no automatic charge, no commission; four joining rules; three trust rules; "Kami tidak menjanjikan bilangan pelanggan"; the button opens the SiswaSpecs Instagram; reached from the footer and from under the shop list in each language; light, dark, 390 and 320 without sideways scroll or console errors. Privacy: both languages say shop directions and call taps are counted per shop per day with nothing that identifies you, and that "Arah" opens Google Maps.
- [ ] **Step 2:** Run it. Expected: 404.
- [ ] **Step 3: Implement** with the text of the offer sheet and the `doc-page` styles.
- [ ] **Step 4:** Run with `footer`, `privacy`. Expected: pass. **Step 5:** Commit.

### Task 7: Totals in admin, then the PR (site)

**Files:** Modify `admin.html`, `admin.js`, the admin overview browser test and its fixture.

- [ ] **Step 1: Write the failing check:** a "Nearby shops" card shows 7 and 30 day totals and shop names from `/data/shops.json`; `null` or a missing key shows "No shop taps yet."
- [ ] **Step 2:** Run it, expect fail. **Step 3:** Implement next to `renderClicks`.
- [ ] **Step 4:** Full local checks: build, vitest, test:scripts, typecheck, check:csp, check:budget, the browser tests named above. Look at the page at 1280, 390 and 320, light and dark.
- [ ] **Step 5:** `graphify update .`, commit, push, draft PR.
