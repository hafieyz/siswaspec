# Admin dashboard v2: Overview

Status: approved design, 2026-12-13. Builds on `docs/specs/admin-dashboard.md` (v1, live at /admin).

## Why

The owner signs in to /admin today only to moderate. To check whether Tanya can keep answering, whether students tap through to the shops, and whether the daily listing jobs ran, they have to open DeepSeek, Railway, GitHub and Involve Asia one at a time. The DeepSeek balance matters most. There is no backup model (`BACKUP_API_KEY` is not set), so when the balance runs out Tanya stops for every student.

Success means the owner opens /admin and, within a few seconds, can see:

- whether Tanya is about to stop,
- how many shop taps the site sent,
- whether listings are fresh,
- whether anything waits in moderation,

without opening another tab.

## Goals

- An **Overview** at the top of /admin. The moderation tabs and the log stay below it, unchanged.
- An **AI advisor** panel with the DeepSeek balance, days left, and Tanya activity.
- A **Shop clicks** panel with taps on Shopee and Lazada buttons: per shop, per place and per laptop.
- A **Listings health** panel showing when Shopee prices and Lazada listings were last updated.
- **Moderation** counts and a **Traffic** shortcut.

## Non-goals

- Alerts (email, push, WhatsApp).
- Cloudflare numbers on the page. It has a link only.
- Involve Asia sales figures. That API has no click data, and sales arrive about 24 h late.
- GitHub job status. That would need a GitHub token; we read the data files instead.
- A "Tanya is resting" message for students. That is a separate later change.
- A backup AI model.

## Anti-goals (a failure even if it works)

- **Storing anything that identifies a student.** Click counts keep only day, shop, place, laptop and count. The IP is used only by the advisor's in-memory rate limiter, which hashes it first and never stores it.
- **The DeepSeek key leaving the advisor.** The API and the page only ever see stored readings.
- **A shop link that waits on counting.** Counting stays a fire-and-forget beacon.
- **The words "affiliate" or "commission" anywhere on the page.** This includes /admin, and `tests/browser/no-affiliate-words.cjs` checks it.
- **Breaking v1.** Sign-in, moderation and the log must behave exactly as they do now.

## Approaches considered

1. **(Picked) Extend what exists.**
   - The advisor reads the balance and stores readings.
   - The advisor's existing `/event` beacon also carries the laptop id.
   - The API adds one read-only admin route.
   - The page reads the public listings file itself.
   - It reuses the click counting the site already does, so each tap sends one beacon, not two. It also needs no new public API route.
2. **New API click route plus new site beacon** (the first plan). It duplicates a working counter and sends two beacons per tap. Dropped after we found the existing counts.
3. **Browser polls DeepSeek, GitHub and Involve Asia directly.** This needs secrets in the browser, so it was ruled out.

## Design

### 1. Advisor (siswaspec-advisor)

**Balance check**
- Runs on startup, then every 30 min, from the existing 60 s background loop.
- Sends `GET {PRIMARY_BASE_URL}/user/balance` with `Authorization: Bearer PRIMARY_API_KEY`, using a 10 s timeout.
- Runs only when the primary base URL host is `api.deepseek.com` and a key is set; otherwise it does nothing.
- DeepSeek replies with `{is_available, balance_infos:[{currency, total_balance, ...}]}`, where `total_balance` is a string.
- Each try stores one row:
  - **Success:** `ok=true`, `available=is_available`, `currency` and `amount` taken from the `balance_infos` entry. Use the USD entry if there is one, otherwise the first entry.
  - **Any failure** (network error, non-200 status, bad JSON, empty `balance_infos`): `ok=false` with amount, currency and available all null.
- It logs only the outcome, never the key or the response body.

**Table `advisor_balance`** (new migration, run by the owner)
- Columns: `checked_at timestamptz primary key`, `ok boolean not null`, `available boolean`, `amount numeric(12,4)`, `currency text check (length(currency) <= 8)`, `daily_cap_usd numeric(8,2)`. Every row, ok or not, stores the advisor's current `DAILY_CAP_USD`, so the API never needs its own copy.
- The advisor role gets select, insert and delete on it.
- The daily purge also deletes rows older than 30 days.

**Per-laptop click count**
- `POST /event` accepts an optional `laptop` field, but only for the click events: `card_*`, `listing_*`, `quickmatch_*` and the new `pick_shopee_click`.
- It is used only when it matches `^[A-Za-z0-9_:-]{1,60}$`. Otherwise it is ignored, and the event is still counted as today.
- When valid, a second counter is added: `name='shop_click'`, `key='<place>:<shop>:<laptop>'`.
  - The places are `tanya`, `browse`, `picks` and `quickmatch`, mapped from the `card_`, `listing_`, `pick_` and `quickmatch_` prefixes.
- Same rate limit, same Origin check. Nothing else from the body is stored.
- The migration adds `'shop_click'` to the `advisor_counters` name check.
- `pick_shopee_click` is added to `EVENTS`.

### 2. API (siswaspec-api)

**Route:** `GET /admin-api/overview`.
- Uses `require_admin`. It is no-store through the existing middleware, and it returns 503 when admin is not set up (the existing router dependency).
- It reads the advisor tables over the API's owner connection.
- "Today" is the Malaysian calendar day (Asia/Kuala_Lumpur). "7 days" means today plus the 6 days before it.

Response (every number is a JSON number; any panel may be `null` if its query fails):

```
{ generatedAt,
  advisor: {
    balance: {amount, currency, available, checkedAt, lastGoodAt, state} | null,
    daysLeft: int | null,
    spend: {today, last7, cap, daily: [{day:"YYYY-MM-DD", usd} ×7, oldest first, missing days = 0]},
    chats: {today, last7},        // advisor_counters name chat_started, all keys
    recommended: {today, last7},  // name recommended, all keys
    limitHits: {today, last7},    // name limit_hit, all keys
    topCourses: [key, ...≤3]      // name category, last 7 days, by count
  },
  clicks: {
    today, last7,                 // name event, keys *_click (device suffix dropped)
    byShop: {shopee, lazada},     // last 7 days
    byPlace: {tanya, browse, picks, quickmatch},
    topLaptops: [{id, shop, count} ...≤5]   // name shop_click, last 7 days, all places summed
  },
  moderation: {reported, hidden} }
```

**Balance fields**
- `checkedAt` is the newest row of any kind.
- `lastGoodAt`, `amount`, `currency` and `available` come from the newest `ok` row.
- `balance` is null when there are no rows at all.
- `state` is worked out on the server. The first rule that matches wins:
  1. `down`: the newest good row has `available = false`.
  2. `failing`: there is no good row, or `lastGoodAt` is more than 2 h before `generatedAt`.
  3. `very_low`: below 0.50 USD (3.50 CNY).
  4. `low`: below 2 USD (14 CNY).
  5. `ok`: anything else, including any other currency, which gets no low-balance warning.

**Days left**
- `floor(amount / average daily spend)`, where the average covers the days before today in the last 7 that have an `advisor_spend` row.
- It is null when any of these is true:
  - fewer than 3 such days,
  - the average is 0,
  - the currency is not USD (spend is in USD),
  - there is no good reading.

**Click counts:** the totals and splits come from the existing `event` counters, so they include taps from before this change. Top laptops come only from `shop_click`, so they start from the deploy.

**Moderation counts**
- `reported` is the number of approved non-seed posts with at least 1 report, which is the same filter as the Reported list.
- `hidden` is the number of non-seed posts with status pending or rejected, with no 200 cap.

**Listings are not in the API.** The page reads them; see section 3.

### 3. Site (siswaspec)

**Counting**
- `advisor.track(name, laptop)` adds `laptop` to the beacon body only when it is a string of at most 60 characters.
- Browse cards (`app.js` shopLink):
  - send `pick_shopee_click` when the model has a `pickId`, otherwise `listing_<shop>_click`,
  - and pass `m.id`.
- Tanya and Quick Match cards (`advisor.js` buildCard) pass `l.id`.

**Privacy:** add one line to `privasi.html`, in both Malay and English, next to the existing counting text:

> We count taps on shop buttons per laptop per day, with nothing that identifies you.

Malay (approved): "Kami mengira klik pada butang kedai bagi setiap laptop setiap hari, tanpa apa-apa yang boleh mengenal pasti anda."

**Admin page**
- Merge the Overview from the ChatGPT redesign (`scratchpad/overview-upload`) into the current v1 `admin.html/css/js`.
- Keep every v1 fix: the shared laptop `<defs>`, absolute asset paths, safe handling of a 429 with no unlock time, the trimmed code, focus returning to the password, the log falling back to the action name, and the `.ground` class.
- Keep the redesign's log-only mobile styles and the instant moderation counts.
- The page makes two requests, in parallel, on sign-in and on Refresh:
  - **`GET /admin-api/overview`.** A 401 signs out; a 503 shows "Admin is not set up yet."; any other error shows "Overview couldn't load." with Retry.
  - **`GET /data/models.json`** with `cache: 'no-store'`. It gives:
    - **Shopee updated:** the newest `priceCheckedAt` of `shop === 'shopee'` models. It is amber when more than 30 h old.
    - **Lazada updated:** `lazada_generated_at`. It is amber when more than 36 h old.
    - **Shopee prices over 48 h old:** the count of Shopee models whose `priceCheckedAt` is missing or older than 48 h, out of the Shopee total.
    - **Laptop names** for top laptops, looked up by `id`. A name is shortened with the site's tidy rule, and the id is shown if the laptop isn't found.
  - If `models.json` fails, the Listings panel alone shows "Couldn't read listings." and the other panels still render.
- **Top courses** show English course names from a fixed map in admin.js (the 8 category keys from app.js's `cat.*` list, e.g. `CS` → "Computer Science"), with an unknown key shown as is.
- **Daily cap:** the spend row reads "Today $0.31 of $3.00 cap". `spend.cap` is the newest `advisor_balance.daily_cap_usd`, or null with no rows; when it is null the cap text is left out. When `spend.today >= cap`, a red message "Daily cap reached: Tanya is paused until 00:00" shows. It sits above the balance messages, but under "down" when both apply.
- **Balance badge:** the page shows `state` and never applies thresholds itself. The states display as:

  | State | Badge | Message |
  |---|---|---|
  | `ok` | Healthy, green | |
  | `low` | Low, amber | Top up DeepSeek soon |
  | `very_low` | Very low, red | Top up DeepSeek soon |
  | `failing` | Check failing, amber | "Couldn't check balance since HH:MM", or "Couldn't check balance yet" when there is no good reading |
  | `down` | Down, red | DeepSeek account not usable: Tanya is down |

- The balance is shown as the API returns it: amount and currency code, formatted with `Intl` inside a try. An unknown currency code falls back to "<amount> <code>".
- The Shop clicks place split has four parts: Tanya, Browse, Picks and Quick Match.
- Links:
  - "Open Involve Asia ↗" goes to `https://app.involve.asia/`. The owner keeps this address and will correct it after the first preview if it is wrong.
  - "Open Cloudflare analytics ↗" goes to `https://dash.cloudflare.com/`.
- Times are shown in Asia/Kuala_Lumpur. Ages are measured from `generatedAt`.

## Constraints

- All of the v1 constraints carry over, among them:
  - the CSP: no inline script, styles or handlers; setting `element.style.width/height` from JS is fine,
  - `textContent` only,
  - self-hosted fonts and the admin.css tokens,
  - light and dark themes,
  - 44 px targets,
  - no horizontal scroll at 390 px,
  - phone order: advisor, clicks, listings, moderation, traffic, tabs.
- No secrets in chat, the repos or logs.
- Never run tests against production. The API runs only `dev/test-local.sh`; the advisor runs pytest with memory limits.
- The advisor change ships first. Until it does, the site's `pick_shopee_click` beacon gets a 400, which is ignored and harmless. Then the API, then the site.
- The owner runs the advisor migration before the advisor deploys, because the balance rows and `shop_click` need it.

## Delivery

Three draft PRs, merged only on the owner's yes:

1. **Advisor:** migration `2026-12-13_admin_overview.sql`, balance check plus purge, the `laptop` field, `pick_shopee_click`, tests, README.
2. **API:** the `/admin-api/overview` route plus tests, with the advisor tables created in the local test database.
3. **Site:**
   - beacon `laptop` plus the pick event,
   - the privacy line,
   - the admin Overview merge,
   - `tests/browser/admin-overview.cjs`, which drives the states with fixtures made from `overview-samples.json` (updated to this shape),
   - `admin.cjs` still passing.

## Calls the builder may make

- How the balance HTTP call and loop timing are structured, within "startup plus every 30 min, never blocking chat".
- Query style and SQL layout in the API.
- CSS details, as long as the ChatGPT layout and the v1 tokens are kept.

## Calls confirmed by the owner (2026-12-13)

- The CNY thresholds (3.50 and 14), and no low-balance warning for any other currency.
- Days left averages only the days before today that have data, and needs at least 3 of them.
- Click totals use the existing per-event counts, so they include history. Top laptops start at deploy.
- The page reads `models.json` itself instead of the API fetching it.
- Laptop ids are capped at 60 characters. Shopee ids look like `m-<shop>:<item>`, about 23 characters.
