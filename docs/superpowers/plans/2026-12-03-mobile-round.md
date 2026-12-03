# Mobile Round Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A student on a phone reaches "three laptops for my course" without opening a menu or scrolling past content they don't need, and we can measure phone use before and after.

**Architecture:** There are five PRs, in the order the spec sets (each PR is one branch).
- **PR 1** changes the advisor (FastAPI, `/event` and `/agent`) and the site's beacon code.
- **PRs 2–5** are site-only: CSS under the existing `@media (max-width: 640px)` breakpoint, plus small JS in `app.js` and `advisor.js`.

Desktop markup and behaviour stay unchanged throughout.

**Tech Stack:**
- Site: plain HTML/CSS/JS, no build step, deployed on Netlify.
- Advisor: Python 3 / FastAPI / pytest, deployed on Railway after CI passes.
- Browser checks: Playwright scripts committed in `tests/browser/*.cjs`, run with `node tests/browser/<name>.cjs` against a local server (see `tests/browser/README.md`). `_redirects` keeps `tests/` and `docs/` off the live site. Wherever this plan says `p1/<name>.cjs`, the file is `tests/browser/<name>.cjs`; each PR commits the checks it adds or changes.

**Spec:** `docs/specs/mobile-round.md` (site repo, branch `docs/mobile-round-spec`).

## Global Constraints

- **Breakpoints:**
  - Phone layout applies at `(max-width: 640px)`, i.e. `app.SHEET_QUERY`. Desktop is unchanged.
  - Design for 360px and check at 390px. At 320px nothing breaks or scrolls sideways.
- **Sizes on phones:**
  - every tappable element is at least 44px tall (and wide, for icon buttons)
  - body text is at least 14px
  - small labels are at least 13px
- **Theme:** light and dark both work, using existing colour tokens only.
- **Copy:** UI text is in Bahasa Melayu. The exact strings the spec fixes:
  - "Utama", "Teroka", "Tanya AI", "Quick Match", "Lagi"
  - "Baca lagi" / "Tutup"
  - "Ulasan · Kedai · Model"
  - "RAM · Harga · Jenama · GPU"
  - "2 dipilih · Bandingkan →"
- **Measurement:**
  - The client sends one true/false value; nothing else is added to a request or stored.
  - Event keys:
    - `<name>@phone`
    - `<name>@desktop`
    - unsuffixed `<name>` when the flag is missing or not a boolean
  - `chat_started` keys: `phone` / `desktop` / `''`.
  - No migration is needed.
- **Accessibility:** axe (WCAG 2.2 AA + best-practice) reports 0 violations on every view and every new state.
- **Delivery:**
  - Each PR is opened and merged only when the owner says.
  - Each PR comes with before/after screenshots at 360 and 390px in light and dark (sent in chat, not committed), the 320px check, axe, and the end-to-end chat check. The PR body lists what was checked and the measured numbers.
  - PRs 2–5 are built on top of each other (2 → 3 → 4 → 5) and rebased after each merge.
  - Execution: Native (built in-session, one whole-branch review per PR).

## Review Focus

1. **Old cached clients.** A browser still running the old `advisor.js` sends `{name}` with no `phone` field and a chat with empty `forwardedProps`. Both must still be counted, unsuffixed, with no 400. Test: `test_events_without_a_phone_flag_are_counted_unsplit` and `test_chat_started_without_a_flag_keeps_an_empty_key` (Task 1).
2. **Resizing across 640px.** Rotating a tablet, or resizing a desktop window across 640px, while a sheet or the "Lagi" sheet is open, or while the chat is open. The sheet closes and nothing stays hidden or locked. Check: `lagi-resize-closes` (Task 6).
3. **Chat closed from the bottom bar.** When the chat panel is closed on a phone, the round button is hidden, so focus must return to whatever opened the panel: the bar's Tanya AI button or a hero chip. It must not go to a hidden element. Check: `chat-close-returns-focus-to-opener` (Task 6).
4. **AI disabled.** When the advisor is off (`advisor.enabled()` false), the bar shows 4 items with no gap and no dead button. Check: `bar-without-ai` (Task 6).
5. **The phone flag is not the user agent.** It comes from the viewport (`matchMedia`) at send time, so a desktop browser narrowed to 600px counts as phone. That's intended and documented in the advisor README, so nobody "fixes" it into user-agent sniffing (Task 2).

---

## PR 1: Phone/desktop split in counts (advisor + site)

### Task 1: Advisor stores the phone/desktop split and accepts `listing_shopee_click`

**Files:**
- Modify: `siswaspec-advisor/advisor/app.py` (`EVENTS`, the `event()` handler, the `chat_started` count in `agent()`)
- Test: `siswaspec-advisor/tests/test_event_endpoint.py`, `siswaspec-advisor/tests/test_agent_endpoint.py`

**Interfaces:**
- Produces:
  - `POST /event` accepts `{"name": <allowlisted str>, "phone": <bool, optional>}`.
  - `POST /agent` reads `forwardedProps.phone` (a bool, optional) on a chat's first message.
  - `device_suffix(flag: object) -> str` in `advisor/app.py` returns `'phone'`, `'desktop'` or `''` (`''` for anything that isn't exactly `True` or `False`).
  - The new event name `listing_shopee_click` joins `EVENTS`.

- [ ] **Step 1: Write the failing tests** in `tests/test_event_endpoint.py`, using the existing `beacon()` / `event_counts()` helpers:

```python
def test_events_carry_a_phone_or_desktop_suffix():
    client, limits = make_client(FakeModel([]))
    beacon(client, {'name': 'hero_prompt', 'phone': True})
    beacon(client, {'name': 'hero_prompt', 'phone': False})
    beacon(client, {'name': 'card_shopee_click', 'phone': True})
    assert event_counts(limits) == {'hero_prompt@phone': 1, 'hero_prompt@desktop': 1, 'card_shopee_click@phone': 1}

def test_events_without_a_phone_flag_are_counted_unsplit():
    client, limits = make_client(FakeModel([]))
    for body in ({'name': 'hero_prompt'}, {'name': 'hero_prompt', 'phone': 'yes'},
                 {'name': 'hero_prompt', 'phone': 1}, {'name': 'hero_prompt', 'phone': None}):
        assert beacon(client, body).status_code == 204
    assert event_counts(limits) == {'hero_prompt': 4}

def test_listing_shopee_click_is_allowlisted():
    client, limits = make_client(FakeModel([]))
    assert beacon(client, {'name': 'listing_shopee_click', 'phone': True}).status_code == 204
    assert event_counts(limits) == {'listing_shopee_click@phone': 1}

def test_client_cannot_choose_the_suffix():
    client, limits = make_client(FakeModel([]))
    for body in ({'name': 'hero_prompt@phone'}, {'name': 'hero_prompt', 'device': 'x'}):
        beacon(client, body)
    assert event_counts(limits) == {'hero_prompt': 1}   # the "@phone" name is refused; the extra field is ignored
```

and in `tests/test_agent_endpoint.py`, posting a one-message run (reuse that file's existing helpers for a first message):

```python
def test_chat_started_is_split_by_the_phone_flag():   # forwardedProps {'phone': True} -> ('chat_started','phone'); False -> 'desktop'
def test_chat_started_without_a_flag_keeps_an_empty_key():   # forwardedProps {} and {'phone': 'yes'} -> ('chat_started','')
```

- [ ] **Step 2: Run them and make sure they fail**

Run: `cd /home/user/siswaspec-advisor && .venv/bin/python -m pytest -q tests/test_event_endpoint.py tests/test_agent_endpoint.py`
Expected: the new tests fail. Existing tests pass, except any that assert the old unsuffixed keys for flagged requests (there are none today).

- [ ] **Step 3: Implement.**
  - Add `'listing_shopee_click'` to `EVENTS` and update its comment.
  - Add `device_suffix(flag)` as specified in Interfaces.
  - In `event()`:
    - parse the body once; keep the existing 400 for a non-dict body or an unknown name
    - build the key as `name + ('@' + suffix if suffix else '')`
  - In `agent()`:
    - read `fp = input_data.forwarded_props`, and use `fp.get('phone')` only if `isinstance(fp, dict)`
    - count `limits.count('chat_started', device_suffix(...))`

- [ ] **Step 4: Run the full suite**

Run: `.venv/bin/python -m pytest -q`
Expected: all pass (141 + 6 new).

- [ ] **Step 5: README.**
  - Update the `/event` section to describe the `phone` field, the three key forms, the new event, and that "phone" means a viewport of 640px or less (Review Focus 5).
  - Update the example queries in `README.md` and in the comment block of `migrations/2026-12-04_advisor_event_counts.sql` to show phone vs desktop vs unknown, e.g. `split_part(key, '@', 1) as event, coalesce(nullif(split_part(key, '@', 2), ''), 'unknown') as device`.
  - State the advisor deploy date in the README and say to compare only days from that date on: before it, every event was unlabelled.

- [ ] **Step 6: Commit** on branch `feat/phone-split` (advisor repo):

```bash
git add advisor/app.py tests/test_event_endpoint.py tests/test_agent_endpoint.py README.md migrations/2026-12-04_advisor_event_counts.sql
git commit -m "Count events and chats started by phone/desktop; add listing_shopee_click"
```

### Task 2: Site sends the phone flag and counts listing clicks

**Files:**
- Modify: `siswaspec/advisor.js` (`track()` around line 226, and the `/agent` request body around line 270)
- Modify: `siswaspec/app.js` (`renderModels()`: the `.model-card` link)

**Interfaces:**
- Consumes: the advisor API from Task 1.
- Produces:
  - `advisor.isPhone(): boolean` returns `window.matchMedia('(max-width: 640px)').matches`, or `false` if `matchMedia` is missing.
  - `advisor.track(name)` sends `{name, phone: advisor.isPhone()}`.
  - The chat request sends `forwardedProps: { phone: advisor.isPhone() }`.

- [ ] **Step 1: Write the browser check** `p1/phone-split.cjs`. It intercepts `navigator.sendBeacon` and the `/agent` POST (same pattern as `beacon.cjs`) and asserts:
  - at 360px, a hero chip sends `{"name":"hero_prompt","phone":true}`
  - at 1366px it sends `"phone":false`
  - the first chat POST at 360px has `forwardedProps.phone === true`
  - clicking a Teroka Model listing (`#/explore/models`) sends `{"name":"listing_shopee_click","phone":true}`, and the link still opens (a popup event fires)

- [ ] **Step 2: Run it and make sure it fails**

Run: `node p1/phone-split.cjs`
Expected: assertion failures (no `phone` field, no listing event).

- [ ] **Step 3: Implement** `isPhone`, the `track` body change and the `forwardedProps` change.
  - In `renderModels()`, attach `card.addEventListener('click', () => advisor.track('listing_shopee_click'))` to link cards only.
  - Guard with `typeof advisor !== 'undefined'`, since `app.js` loads independently.

- [ ] **Step 4: Run** `node p1/phone-split.cjs`, `node p1/beacon.cjs` and `node p1/axe-http.cjs`
Expected: all pass. `beacon.cjs` must be updated to expect the `phone` field.

- [ ] **Step 5: Commit** on branch `feat/phone-split` (site repo):

```bash
git add advisor.js app.js
git commit -m "Send a phone/desktop flag with events and chats; count Teroka listing clicks"
```

Merge order when the owner says: the advisor PR first and let it deploy, then the site PR. An old site against a new advisor is fine; a new site against the old advisor would get 400s for `listing_shopee_click`. Then wait about a week to collect a baseline.

---

## PR 2: Touch and text sizes (site)

### Task 3: Phone-wide minimum sizes

**Files:**
- Modify: `siswaspec/styles.css` (one new block at the end: `/* ---- Mobile round: touch and text sizes ---- */` inside `@media (max-width: 640px)`)
- Modify: `siswaspec/app.js` only if a control's markup prevents a 44px target (e.g. wrapping the Bandingkan checkbox text in its `<label>`)

**Interfaces:**
- Produces: nothing new. Later tasks assume inputs, buttons and selects are at least 44px tall on phones.

- [ ] **Step 1: Write the browser check** `p1/sizes.cjs`. At 360×780 on every view, plus Kongsi step 2 and the Teroka filter sheet open, it collects visible `a, button, input, select, textarea, summary, [role=button], label:has(input[type=checkbox])` and asserts:
  - each is at least 44px tall (icon buttons also at least 44px wide); `<a>` elements inside running text are exempt
  - every text node's computed font size is at least 13px, and body copy (`p, li, td`) is at least 14px
  - `scrollWidth <= clientWidth` at 320px on every view

  The fixed list of known offenders from the audit must fail first:
  - inputs at 35px
  - `.helpful-btn` at 29px
  - "Berguna" at 22px
  - the Bandingkan checkbox at 13px
  - stat labels at 12px

- [ ] **Step 2: Run it and make sure it fails** with those offenders listed.

- [ ] **Step 3: Implement** the CSS block.
  - Set a `min-height: 44px` rule for the control selectors.
  - Use padding on small pills ("Berguna", "Helpful", "Baca lagi" later).
  - Make the Bandingkan `<label>` the 44px target with the checkbox inside it.
  - Raise `font-size` on the 12px labels to `var(--text-xs)` only if that token is at least 13px; otherwise use `0.8125rem`.

- [ ] **Step 4: Run** `sizes.cjs`, `axe-http.cjs`, `beacon.cjs`, `kongsi.cjs` and `teroka.cjs` → all pass. Take before/after screenshots of Dashboard, Teroka, Q&A and Kongsi at 360 and 390px in light and dark.

- [ ] **Step 5: Commit** on `feat/mobile-sizes`.

---

## PR 3: Bottom bar, "Lagi" sheet, compare bar (site)

### Task 4: Shared bottom-sheet helper

**Files:**
- Modify: `siswaspec/app.js` (replace `openFilterSheet` / `closeFilterSheet` / `trapSheetFocus` / `bindSheetGestures` internals)

**Interfaces:**
- Produces:
  - `app.openSheet(sheetEl: HTMLElement, openerEl: HTMLElement): void`
  - `app.closeSheet(): void` closes whichever sheet is open and returns focus to its opener
  - `app._openSheetEl: HTMLElement|null`
  - `openFilterSheet()` / `closeFilterSheet()` become thin wrappers.
  - Each sheet needs a head with a `.sheet-handle` (the swipe target) and a close button `[data-act="sheet-close"]`.

- [ ] **Step 1: Run the existing `p1/teroka.cjs`** as the regression check. It must still pass unchanged after the refactor.
- [ ] **Step 2: Refactor.** Keep the existing behaviour:
  - role and `aria-modal` added on open
  - `body.sheet-open`
  - focus trap and Escape
  - backdrop tap
  - swipe over 80px on the handle closes
  - a `SHEET_QUERY` change closes the sheet
- [ ] **Step 3: Run** `teroka.cjs`, `teroka2.cjs` → pass. **Commit.**

### Task 5: Bottom bar and "Lagi" sheet markup and styles

**Files:**
- Modify: `siswaspec/index.html`:
  - after `</main>`: `<nav id="bottom-nav" class="bottom-nav" aria-label="Navigasi utama">` with five `<button class="bottom-nav-item">` items
  - `#more-sheet` (reusing the `.filter-sheet` structure) and `#more-backdrop`
- Modify: `siswaspec/styles.css`:
  - `.bottom-nav` is `display:none` by default
  - at ≤640px:
    - the bar is fixed at the bottom, with `padding-bottom: env(safe-area-inset-bottom)`
    - `.navbar .menu-toggle, .navbar .theme-toggle, .nav-tabs, #ai-fab { display:none }`
    - `main` gets `padding-bottom` of the bar height + 16px
    - the bar is hidden under `body.sheet-open` and `body.ai-open`
- Modify: `siswaspec/app.js`:
  - `setBottomNavCurrent(tab: string)`, called from `switchTab`
  - click cases `more-open` and `sheet-close`
  - render the Bandingkan count into `#more-compare-count` inside `renderCompareCounter`

**Interfaces:**
- Consumes: `openSheet` / `closeSheet` (Task 4).
- Produces:
  - Bar items:
    - Utama, Teroka, Quick Match: `data-act="tab" data-arg="dashboard|explore|quickmatch"`
    - Tanya AI: `#bottom-nav-ai`, `data-act="ai-open"`, classes `ai-only hidden`
    - Lagi: `#bottom-nav-more`, `data-act="more-open"`, `aria-haspopup="dialog"`
  - Each item is an inline SVG (`aria-hidden="true"`) plus a visible label.
  - "Lagi" sheet entries:
    - Bandingkan / Kongsi / Q&A / Leaderboard: `data-act="tab"`
    - theme switch: `data-act="theme"`, reusing the theme logic, with `aria-pressed` synced

- [ ] **Step 1: Write the browser check** `p1/bottom-nav.cjs`. At 360px it asserts:
  - the bar is visible with 5 items; ☰, the theme toggle and `#ai-fab` are hidden
  - tapping Teroka switches the view and moves `aria-current="page"`
  - "Lagi" opens a `role=dialog` with focus inside; Escape closes it and returns focus to Lagi
  - choosing Q&A closes the sheet and shows Q&A
  - the theme switch in Lagi toggles `data-theme`
  - the bar is hidden while the sheet is open and while the chat is open
  - **`bar-without-ai`:** with `/health` mocked as down, the Tanya AI item is hidden and the 4 items fill the width
  - **`lagi-resize-closes`:** with the sheet open, resizing to 1024px closes it and removes `body.sheet-open`
  - at 1366px the bar is hidden and the desktop nav is unchanged
- [ ] **Step 2: Run it and make sure it fails.**
- [ ] **Step 3: Implement** the markup, styles and handlers.
- [ ] **Step 4: Run** `bottom-nav.cjs`, `axe-http.cjs` (add the Lagi-open state) and `sizes.cjs` → pass. **Commit.**

### Task 6: Chat panel with the bar

**Files:**
- Modify: `siswaspec/advisor.js` (`openPanel` / `closePanel`)

**Interfaces:**
- Produces:
  - `advisor.openPanel(opener?: HTMLElement)` stores the opener.
  - `closePanel()` focuses the stored opener if it's visible, otherwise `#ai-fab` if visible, otherwise `#bottom-nav-ai`.
  - Open/close toggles `body.ai-open` and `aria-expanded` on both `#ai-fab` and `#bottom-nav-ai`.
  - The `ai-open` click case passes the clicked element.

- [ ] **Step 1: Extend `bottom-nav.cjs`:**
  - **`chat-close-returns-focus-to-opener`:** at 360px, open from the bar → close → focus is on `#bottom-nav-ai`; open from a hero chip → close → focus is on that chip.
  - the bar item shows `aria-expanded="true"` while the panel is open
- [ ] **Step 2: Run it and make sure it fails.** **Step 3: Implement.** **Step 4: Run** `bottom-nav.cjs`, `beacon.cjs` → pass. **Commit.**

### Task 7: Compact compare bar above the bottom bar

**Files:**
- Modify: `siswaspec/styles.css` (≤640px: `.shortlist-bar { bottom: <bar height> + safe-area }`, one row, icon buttons)
- Modify: `siswaspec/index.html` / `siswaspec/app.js` (`renderCompareCounter`):
  - the share and clear buttons get icon content plus `aria-label` "Kongsi pautan" / "Kosongkan" on phones
  - the label reads "N dipilih" (just "N" at ≤340px, via CSS `.shortlist-bar-label-text` hidden)

**Interfaces:**
- Consumes: the bar height custom property `--bottom-nav-h`, defined in Task 5.

- [ ] **Step 1: Write the browser check** `p1/shortlist-phone.cjs`. At 360px and 320px, tick 2 laptops in Teroka and assert:
  - the bar sits directly above `#bottom-nav` with no overlap
  - it's one row with 3 actions, each at least 44px
  - Bandingkan goes to compare; share copies a link (the existing toast); clear empties it
  - no sideways scroll at 320px
- [ ] **Step 2: Run it and make sure it fails.** **Step 3: Implement.** **Step 4: Run** `shortlist-phone.cjs`, `axe-http.cjs` → pass. Take screenshots. **Commit** on `feat/bottom-nav`.

---

## PR 4: Dashboard (site)

### Task 8: No 3D on phones, swipeable chips

**Files:**
- Modify: `siswaspec/app.js` (where `#hero-visual` / the 3D module is initialised: skip it when `matchMedia(SHEET_QUERY).matches` at load)
- Modify: `siswaspec/styles.css`:
  - ≤640px: `#hero-visual { display:none }`
  - `.hero-chips`: `overflow-x:auto; scroll-snap-type:x mandatory`, children `scroll-snap-align:start`, side padding, right-edge fade via `mask-image`

- [ ] **Step 1: Write the browser check** `p1/dash-hero.cjs`. At 360px it asserts:
  - `#hero-visual` is not displayed, and no 3D script or WebGL context was created (check `performance.getEntriesByType('resource')` for the 3D module URL)
  - the stats strip starts within the first screen (`getBoundingClientRect().top < 780`)
  - `.hero-chips` scrolls sideways and the page does not
  - at 1366px the 3D still renders
- [ ] **Step 2: Fail. Step 3: Implement. Step 4: Pass, and run axe. Commit.** (The 3D check runs once at load; a phone rotated past 640px gets no 3D until reload, by decision.)

### Task 9: Tabbed charts and tips you tap to open

**Files:**
- Modify: `siswaspec/app.js`:
  - `renderAnalytics()`: on phones, wrap the four chart blocks in `role="tablist"` tabs labelled exactly "RAM", "Harga", "Jenama", "GPU", with panels `role="tabpanel"`, arrow-key handling and one panel visible
  - the survival-tips render (around line 1632): each tip becomes `<details class="tip"><summary>{title}</summary>{body}</details>` at all widths, open by default on desktop (decided: one markup at every width)
- Modify: `siswaspec/styles.css`

**Interfaces:**
- Produces: `app.selectAnalyticsTab(index: number): void`.

- [ ] **Step 1: Write the browser check** `p1/dash-charts.cjs`. At 360px it asserts:
  - 4 tabs; the first is selected; one panel is visible
  - ArrowRight moves selection and focus to "Harga" and shows its panel
  - tips show only their titles; tapping one opens its body
  - Dashboard `scrollHeight / 780` drops from 4.9 to 2.5 or less
  - at 1366px all 4 charts and all tip bodies are visible, as today
  - axe passes with the tab switched and a tip opened
- [ ] **Step 2: Fail. Step 3: Implement. Step 4: Pass. Take screenshots. Commit** on `feat/mobile-dashboard`.

---

## PR 5: Teroka (site)

### Task 10: Tabs and review cards

**Files:**
- Modify: `siswaspec/index.html` (subtab buttons: visible label `<span class="subtab-short">` Ulasan/Kedai/Model shown only on phones, full label kept for desktop and the accessible name)
- Modify: `siswaspec/app.js` (review card render: a specs line `CPU · GPU · RAMGB · STORAGEGB`, with "Integrated" when there's no GPU; quote in `.review-quote` with a "Baca lagi" toggle button)
- Modify: `siswaspec/styles.css` (≤640px: subtabs equal width; `.review-quote` `-webkit-line-clamp: 2`; specs line)

**Interfaces:**
- Produces: `app.updateReadMore(root: Element): void` shows "Baca lagi" only where `scrollHeight > clientHeight`. Called after render and on resize; the toggle flips `aria-expanded` and the label (Baca lagi ↔ Tutup).

- [ ] **Step 1: Write the browser check** `p1/teroka-cards.cjs`. At 360 and 320px it asserts:
  - the three tabs fit with no clipping (`scrollWidth <= clientWidth`)
  - the specs are one line
  - a long quote is clamped and shows "Baca lagi"; tapping expands it with `aria-expanded="true"` and the label "Tutup"
  - a short quote shows no button
  - reviews `scrollHeight` per 15 reviews drops by about half (from 10.5 screens to 6 or less)
  - at 1366px the cards are unchanged
- [ ] **Step 2: Fail. Step 3: Implement. Step 4: Pass, and run axe with a review expanded. Commit.**

### Task 11: Compact Model rows with clean names

**Files:**
- Modify: `siswaspec/app.js`:
  - `renderModels()`: the row layout, reusing `modelImageUrl`
  - add `loadModelSpecs(): Promise<void>`: fetch `data/model-specs.json` once, the first time the Model tab opens; store a `displayName` map in `state.modelDisplayNames`; re-render
  - photo `error` → placeholder, not removal
- Modify: `siswaspec/styles.css` (≤640px: `.model-card` grid with a 72px thumbnail, a 2-line clamped name, a meta line, a 13px shop line, a small "Shopee ↗" cue; hide the full-width label)

**Interfaces:**
- Consumes: `advisor.track('listing_shopee_click')` (Task 2), which must still fire on row click.
- Produces: `app.loadModelSpecs()`, `state.modelDisplayNames: Record<string,string>`.

- [ ] **Step 1: Write the browser check** `p1/teroka-models.cjs`, with `data/model-specs.json` served normally and Shopee images mocked as a 1×1 PNG, at 360px. It asserts:
  - `model-specs.json` is not requested on page load, and is requested once on opening the Model tab
  - rows show `displayName` when present and the tidied title otherwise
  - `title` holds the full Shopee title
  - a failing image leaves a placeholder of the same size
  - about 4 rows per 780px screen
  - clicking a row fires `listing_shopee_click` and opens Shopee
  - search still matches the raw title
  - at 1366px the grid is unchanged apart from the clean names (decided: desktop shows the clean names too)
- [ ] **Step 2: Fail. Step 3: Implement. Step 4: Pass; run axe; take screenshots and the page-length numbers. Commit** on `feat/mobile-teroka`.

---

## Execution notes

- PRs 2–5 are built during the baseline week and merged after it, in order. Each later branch is based on the previous one, and rebased onto `main` after each merge.
- Restart the local server for browser checks with: `python3 -m http.server 8765 --bind 127.0.0.1` from `/home/user/siswaspec`, run in the background.
