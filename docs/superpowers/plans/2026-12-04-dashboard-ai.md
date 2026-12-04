# Dashboard as the AI, and the Leaderboard on the Dashboard: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the chat panel with an answer area on the Dashboard, and replace the Dashboard charts with a compact Leaderboard so the Leaderboard page can go.

**Architecture:** The advisor client (`advisor.js`) keeps one conversation and one render path. That path now draws the latest turn into `#ai-answer` under the hero box instead of a panel log. The hero box (`#hero-input`) becomes the only input. `app.renderLeaderboard` draws into a Dashboard section. Rows past 10 and the unranked list go inside a `<details>`. `#/leaderboard` becomes an alias that lands on that section.

**Tech Stack:** Vanilla HTML/CSS/JS (site); Python FastAPI (advisor); Playwright browser checks (`tests/browser/*.cjs`); pytest.

**Spec:** `docs/specs/dashboard-ai.md` (branch `docs/dashboard-ai-spec`)

## Global Constraints

- Vanilla HTML/CSS/JS, no framework.
- Nothing goes live before the motion round (after ~2026-12-18). Nothing touches production 2026-12-11 to 2026-12-18. No PRs are opened and nothing is merged without the owner's say.
- Motion rules hold: `Motion.reduced()` checked live, `.motion-anim` on animated elements, transform/opacity only, loops pause off screen.
- AI off (`advisor.enabled()` false) or unreachable before any question: the Dashboard looks as it does today without AI (all `.ai-only` hidden).
- Each PR is revertable on its own.
- Exact copy:
  - "Leaderboard Universiti"
  - "Lihat semua universiti"
  - "Sebelum ini (N)"
  - "Mula semula"
  - "Tanya susulan…"
  - "Tanya lagi"
  - "Cuba lagi"
  - error texts unchanged (`advisor.ERRORS`)
- Event names: keep all existing ones; add exactly `ask_from_nav` and `ask_from_quickmatch`.

## Branches

- Site PR A: `feat/dash-leaderboard`, from `feat/motion-site` (#35).
- Advisor PR: `feat/ask-source-events`, from advisor `main`.
- Site PR B: `feat/dashboard-ai`, from `feat/dash-leaderboard`.

Browser checks run against the site served at `http://127.0.0.1:8765` (`python3 -m http.server 8765` in the site root). The advisor is mocked with `ctx.route` as in `tests/browser/motion-chat.cjs`. `dash-charts.cjs` needs `AXE` set as before.

## Review Focus

1. **A conversation saved by the old panel** (sessionStorage `siswaSpecs_aiChat`, with a `greeting` assistant item first) loads into the new area. Expected: the greeting never shows and is not counted in "Sebelum ini (N)". *(Task 5)*
2. **Submitting from the hero box while an answer is streaming.** Expected: no second run starts, and the typed text stays in the box. *(Task 5)*
3. **"Mula semula" pressed mid-stream.** Expected: the in-flight run writes nothing into the cleared area. *(Task 7)*
4. **`#/leaderboard` as the first URL, or with extra segments (`#/leaderboard/x`).** Expected: lands on the Dashboard at the section, the URL becomes `#/dashboard`, and one Back press leaves rather than looping. *(Task 3)*
5. **Exactly 10 ranked universities and none unranked.** Expected: no empty "Lihat semua universiti". With 11, rank 11 is inside it. *(Task 2)*

---

## PR A: Leaderboard on the Dashboard

### Task 1: Remove "Analisis Data Graduan"

**Files:**
- Modify:
  - `index.html` (the `.dashboard-analytics` block in `#view-dashboard`)
  - `app.js` (`renderAnalytics`, `applyAnalyticsMode`, `selectAnalyticsTab`, `ANALYTICS_MIN_SAMPLE`, their listeners, and the call in `renderDashboard`)
  - `styles.css` (`.dashboard-analytics`, `.analytics-*`)
  - `tests/browser/dash-charts.cjs`, `tests/browser/README.md`
- Test: `tests/browser/dash-leaderboard.cjs` (new)

**Interfaces:**
- Produces: `tests/browser/dash-leaderboard.cjs`, exporting nothing, with the same `page()`/`check()` style as `motion-site.cjs`.

- [ ] **Step 1: Write the failing checks** in `dash-leaderboard.cjs`, at 360px and 1366px:
  - `!(await p.$('#analytics-container'))` → "no charts"
  - `!(await p.$('#analytics-tabs'))` → "no chart tabs"
  - `!/Analisis Data Graduan/.test(await p.textContent('#view-dashboard'))` → "heading gone"
- [ ] **Step 2: Run** `node tests/browser/dash-leaderboard.cjs`. Expected: FAIL on all three.
- [ ] **Step 3: Remove the block, the four members, their listeners, and the CSS.** Grep `analytics` across `index.html app.js styles.css` until only unrelated hits remain.
- [ ] **Step 4: Update `dash-charts.cjs`.** Delete the chart checks (the tablist, panels, Harga/Jenama, focus-on-widen, and the desktop "all four charts" checks). Keep the tips, page-length and axe checks. Update its README row to "Phone Dashboard tips open on tap, page length, axe".
- [ ] **Step 5: Run** `node tests/browser/dash-leaderboard.cjs && AXE=… node tests/browser/dash-charts.cjs && node tests/browser/dash-hero.cjs`. Expected: all pass.
- [ ] **Step 6: Commit** "feat: remove the graduate data charts from the Dashboard".

### Task 2: Leaderboard section on the Dashboard

**Files:**
- Modify:
  - `index.html` (new section where the charts were; the leaderboard inner markup moves here)
  - `app.js` (`renderLeaderboard`, `renderDashboard`)
  - `styles.css`
- Test: `tests/browser/dash-leaderboard.cjs`

**Interfaces:**
- Produces:
  - `#dash-leaderboard` (the section, `aria-labelledby="leaderboard-title"`)
  - `h2#leaderboard-title` "Leaderboard Universiti"
  - `#ranking-tbody` (ranks 1–10)
  - `details#leaderboard-more` with summary "Lihat semua universiti", containing `#ranking-more-tbody` (ranks 11+) and `#unranked-wrap`
  - `app.LEADERBOARD_TOP = 10`
  - `renderDashboard()` calls `renderLeaderboard()`

- [ ] **Step 1: Write the failing checks.** Seed submissions through `page(…, {storage})` or the seed data, so that 11 universities have ≥3 contributions and 2 have fewer.
  - Order of the Dashboard's children: stats, then `#dash-leaderboard`, then the tips heading.
  - `#leaderboard-title` text is exactly "Leaderboard Universiti".
  - The not-a-quality-ranking line contains "bukan penilaian kualiti universiti".
  - The formula `<details>` is present.
  - Podium shows 3 bars.
  - `#ranking-tbody tr` count is 10.
  - `#leaderboard-more` is closed. Opening it shows a row starting "#11" and the unranked list with 2 items.
  - Review Focus 5: with exactly 10 ranked and 0 unranked, `#leaderboard-more` is hidden.
  - Phone page height is ≤ the value `dash-charts.cjs` already allows.
- [ ] **Step 2: Run.** Expected: FAIL (no `#dash-leaderboard`).
- [ ] **Step 3: Move the markup.**
  - Move the Leaderboard intro `<p>`, the formula `<details>`, `#leaderboard-insufficient`, `#podium` and `#ranking-table-wrap` into `<section id="dash-leaderboard" class="dash-leaderboard">` in place of the charts.
  - Inner `h2`s become `h3`. That includes the "Data belum mencukupi" heading built in JS.
  - Add `details#leaderboard-more`, holding a second table (same `thead`, `tbody#ranking-more-tbody`) plus `#unranked-wrap`.
- [ ] **Step 4: Split the rows in `renderLeaderboard`.** Rows `idx < LEADERBOARD_TOP` go to `#ranking-tbody`, the rest to `#ranking-more-tbody`. Hide `#leaderboard-more` when there are no rows past 10 and no unranked. Keep `Motion.reveal` on both bodies' rows. Call it from `renderDashboard`.
- [ ] **Step 5: Run** `dash-leaderboard.cjs`, `dash-charts.cjs`, `motion-site.cjs`. Expected: pass. Update `motion-site.cjs` if its leaderboard rise-in check navigated to the Leaderboard tab: it now scrolls the Dashboard.
- [ ] **Step 6: Commit** "feat: leaderboard on the Dashboard, top 10 with the rest folded".

### Task 3: Remove the Leaderboard page; keep old links working

**Files:**
- Modify:
  - `index.html` (`#view-leaderboard`, `#tab-leaderboard`, the "Leaderboard universiti" `.more-item`)
  - `app.js` (`ROUTES`, `parseHash`, `applyRoute`, `showTab`, `MORE_TABS`)
  - `tests/browser/bottom-nav.cjs`
  - `README.md` (any Leaderboard tab mention)
- Test: `tests/browser/dash-leaderboard.cjs`

**Interfaces:**
- Produces:
  - `parseHash('#/leaderboard…')` returns `{ tab: 'dashboard', sub: null, id: null, anchor: 'leaderboard' }`
  - `applyRoute` with `anchor` calls `history.replaceState(null, '', '#/dashboard')`, then scrolls `#dash-leaderboard` into view after the view shows

- [ ] **Step 1: Write the failing checks:**
  - No `#tab-leaderboard`, no `#view-leaderboard`.
  - The "Lagi" sheet (360px) has no row starting "Leaderboard".
  - Review Focus 4:
    - `goto(SITE + '/#/leaderboard')` gives URL hash `#/dashboard`, and `#dash-leaderboard`'s top is within the viewport.
    - The same for `#/leaderboard/x`.
    - From `about:blank` → `/#/leaderboard`, one `goBack()` leaves the site.
  - From the Teroka tab, `location.hash = '#/leaderboard'` lands on the Dashboard at the section.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement the alias.** Remove the markup and `leaderboard` from `ROUTES`/`MORE_TABS`/`showTab`. Implement the alias in `parseHash` and `applyRoute`. The scroll happens after `apply()`, inside the view transition callback; use `behavior: 'auto'` under `Motion.reduced()`. Update the `bottom-nav.cjs` sheet-list check to `['Bandingkan', 'Kongsi', 'Q&A', 'Mod gelap']`.
- [ ] **Step 4: Run the full suite.** Run every `tests/browser/*.cjs` (with `AXE`) and `node --test .github/scripts/*.test.mjs`. Expected: all pass.
- [ ] **Step 5: Ship PR A.** Add a README row for `dash-leaderboard.cjs`. Commit "feat: retire the Leaderboard page; old links land on the Dashboard". Push `feat/dash-leaderboard` (add its fetch refspec first).

---

## Advisor PR

### Task 4: Accept `ask_from_nav` and `ask_from_quickmatch`

**Files:**
- Modify: `/home/user/siswaspec-advisor/advisor/app.py` (`EVENTS`), `README.md` (event table)
- Test: `tests/test_event_endpoint.py`

- [ ] **Step 1: Write the failing test** `test_ask_source_events_are_counted`. POST `/event` with `{"name": "ask_from_nav", "phone": true}` and `{"name": "ask_from_quickmatch", "phone": false}`. Assert the counted keys `ask_from_nav@phone` and `ask_from_quickmatch@desktop`, in the same style as `test_followup_chip_click_is_counted`.
- [ ] **Step 2: Run** `pytest tests/test_event_endpoint.py -q`. Expected: FAIL on the new test.
- [ ] **Step 3: Add the two names** to `EVENTS`, with a comment: "where an ask came from (Dashboard AI spec)". Add two README rows.
- [ ] **Step 4: Run** `pytest -q`. Expected: all pass.
- [ ] **Step 5: Commit** "feat: count where asks come from". Push `feat/ask-source-events`.

---

## PR B: Dashboard as the AI

### Task 5: Answer area and the single input

**Files:**
- Modify:
  - `index.html`: remove `#ai-panel` and `#ai-fab`. Add `#ai-answer` right after the hero block (full width, before the stats).
  - `advisor.js`, `hero.js`, `styles.css`
- Rewrite: `tests/browser/motion-chat.cjs` (drive through the hero box)
- Test: `tests/browser/dash-ai.cjs` (new)

**Interfaces:**
- Produces, in DOM order inside `section#ai-answer.ai-answer.ai-only.hidden[aria-label="Jawapan Tanya SiswaSpecs"]`:
  - `.ai-answer-head` containing `button#ai-history-toggle[data-act=ai-history][aria-expanded]` "Sebelum ini (N)" (hidden when N = 0) and `button.btn-link[data-act=ai-new]` "Mula semula"
  - `#ai-history.hidden`
  - `p#ai-question`
  - `#ai-status`
  - `#ai-log` (no longer `aria-live`)
  - `#ai-live.sr-only[aria-live=polite]`
  - `p.ai-disclaimer`
- Produces in `advisor.js`:
  - `ask(text: string, origin?: 'hero')`. The single entry. It replaces `openPanel`+`send`: validates, pushes the user item, clears `#hero-input`, renders, runs. While `status === 'streaming'` it returns and leaves the input untouched.
  - `turns(): { history: Item[][], latest: Item[] }`. Splits `state.items` at each `user` item and drops `greeting` items.
  - `renderLog()` draws `latest` into `#ai-question`/`#ai-log` and the count into `#ai-history-toggle`. It shows or hides `#ai-answer`.
  - `renderHistory()` draws earlier turns compactly into `#ai-history`.
  - `toggleHistory()`
  - `newChat()` clears items and hides `#ai-answer`. No greeting.
- Removed:
  - `openPanel`, `closePanel`, `greet`, `autosize`, `updateCount`
  - `CHAT_EXAMPLES` and the chat rotator, `TOGGLES`
  - the Escape and Enter handlers
  - `send` (folded into `ask`)
- `hero.js`: the submit and the hero chips call `advisor.ask(text, 'hero')`, and the submit does not move focus. `hero._rotator` holds the hero rotator.
- Consumed by Tasks 6–8: `ask`, `renderLog`, `newChat`, `#ai-answer`, `#hero-ask`, `#hero-input`.

- [ ] **Step 1: Write the failing checks in `dash-ai.cjs`.** Reuse `sse/L/tool/say/run/page` from `motion-chat.cjs`.
  - No `#ai-panel`, no `#ai-fab`.
  - `#ai-answer` is hidden before asking.
  - Type in `#hero-input` and press Enter:
    - `#ai-answer` shows, between the hero and the stats
    - `#ai-question` equals the typed text
    - the reply text is in `#ai-log`
  - Ask a second question: `#ai-question` shows only the second. `#ai-history-toggle` reads "Sebelum ini (1)"; clicking it shows the first turn in `#ai-history` and sets `aria-expanded="true"`.
  - `#hero-input` placeholder is "Tanya susulan…" after the first answer.
  - "Mula semula" hides `#ai-answer` and clears storage items. The placeholder goes back to "Cth: Senibina, bajet RM3500".
  - Three cards: at 1366px their `top`s are equal (one row); at 360px each `top` is greater than the previous one (stacked).
  - Review Focus 1: storage holding `[{kind:'assistant',greeting:true,text:'Hai!…'},{kind:'user',text:'A'},{kind:'assistant',text:'B'}]` gives `#ai-question` "A", "B" in the log, no "Hai!" anywhere in `#ai-answer`, and the history toggle hidden.
  - Review Focus 2: while a scripted run is held open, type "lagi" and submit. The fetch count stays 1 and `#hero-input` still holds "lagi".
- [ ] **Step 2: Run** `node tests/browser/dash-ai.cjs`. Expected: FAIL (no `#ai-answer`).
- [ ] **Step 3: Implement** the markup, `ask`, `turns`, `renderLog`/`renderHistory`/`toggleHistory`, `newChat` and the `hero.js` changes. Then:
  - `updateLastText` patches the last `.ai-reply` in `#ai-log`.
  - `useFollowup` and `ai-quickmatch` drop their `closePanel()` calls.
  - CSS:
    - `#ai-answer .ai-cards`: a grid of `repeat(auto-fit, minmax(260px, 1fr))` above 640px, a single column at ≤640px
    - the question line and reply text styled as page text, not bubbles
    - delete the panel, fab, `.ai-form`, `.ai-input-wrap` and bubble rules
  - On init with a conversation, skip the hero rotator and set the "Tanya susulan…" placeholder. The first `ask` stops `hero._rotator`.
- [ ] **Step 4: Rewrite `motion-chat.cjs`.** Its `askAndWait` drives `#hero-input`. Chips, orb and Batal checks look inside `#ai-answer`. Drop the chat-rotator and panel-close checks.
- [ ] **Step 5: Run** `dash-ai.cjs`, `motion-chat.cjs`, `motion-hero.cjs`. Expected: pass. In `motion-hero.cjs`, drop its chat-input rotator check.
- [ ] **Step 6: Commit** "feat: answers on the Dashboard under the hero box; chat panel removed".

### Task 6: Every "Tanya AI" goes to the box; count where asks come from

**Files:**
- Modify:
  - `advisor.js`
  - `index.html` (`#bottom-nav-ai` and `.nav-ai` lose `aria-controls`/`aria-expanded`; the Quick Match "Tak pasti? Tanya AI" gets `data-source="quickmatch"`)
  - `app.js` (the two generated "Tanya AI tentang laptop untuk …" buttons: the Quick Match one gets `data-source="quickmatch"`)
  - `tests/browser/bottom-nav.cjs`
- Test: `tests/browser/dash-ai.cjs`

**Interfaces:**
- Produces:
  - `advisor.focusAsk(source: 'nav' | 'quickmatch')` (`data-act="ai-open"`; source from `data-source`, default `'nav'`): `app.switchTab('dashboard')`, then scroll `#hero-ask` into view and focus `#hero-input`. Sets `this._source = source`.
  - Counting in `ask`, when `origin === 'hero'`: `track(this._source ? 'ask_from_' + this._source : 'hero_prompt')`, then clear `_source`. Follow-up chips call `ask(prompt)` with no origin and count only `followup_chip_click`. `hero.js` no longer calls `track('hero_prompt')` itself.

- [ ] **Step 1: Write the failing checks.** Spy on `navigator.sendBeacon` bodies via `addInitScript`.
  - On the Teroka tab at 360px, tap `#bottom-nav-ai`: the Dashboard shows and `document.activeElement.id === 'hero-input'`.
  - The same via the header `.nav-ai` at 1366px.
  - "Tak pasti? Tanya AI" in Quick Match: same landing.
  - After the nav tap, sending one question beacons exactly one `ask_from_nav` and no `hero_prompt`; a second question beacons `hero_prompt`.
  - After Quick Match: `ask_from_quickmatch`.
  - A plain hero ask: `hero_prompt` only.
  - A follow-up chip: `followup_chip_click` only.
  - With an answer streaming, switch to Teroka and back: the reply text is complete in `#ai-log`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `focusAsk` and the counting rule. Update `bottom-nav.cjs`: "Tanya AI opens the chat", `aria-expanded` and focus-return checks become "Tanya AI lands focused in the Dashboard box". The desktop check no longer expects `#ai-fab`.
- [ ] **Step 4: Run** `dash-ai.cjs`, `bottom-nav.cjs`. Expected: pass.
- [ ] **Step 5: Commit** "feat: every Tanya AI lands in the Dashboard box; count where asks come from".

### Task 7: Status, errors, screen readers, motion

**Files:**
- Modify: `advisor.js`, `styles.css`
- Test: `tests/browser/dash-ai.cjs`, `tests/browser/motion-chat.cjs`

**Interfaces:**
- Produces:
  - `setStatus` toggles `.is-working` on `#hero-ask`.
  - The CSS `.beam.is-working::after` runs the 2.4s busy loop that `.ai-form.is-working .beam::after` ran.
  - The orb lives in `#ai-status` inside `#ai-answer`.
  - `fail()` puts the last user text back into `#hero-input` when it is empty.
  - `checkHealth` → `unavailable` while there is no user item re-hides `.ai-only`. `capped`/`limited` show in `#ai-answer` (made visible) under the box.
  - On `RUN_FINISHED`, `#ai-live` text = final reply text (first 300 chars), plus ` ${n} laptop dicadangkan.` when cards were shown.
  - `this._runId`: incremented by `newChat` and by each `run`. Events whose `ctx.runId !== this._runId` are ignored.

- [ ] **Step 1: Write the failing checks:**
  - While streaming, `#hero-ask` has `is-working` and the busy animation (`animationName === 'beam-spin'`). Once done it doesn't.
  - The orb and step label sit inside `#ai-answer`.
  - A `RUN_ERROR` shows today's error text and "Cuba lagi" in `#ai-answer`, and `#hero-input` holds the question again.
  - `/health` returning `{ok:false}` on a fresh session: `#hero-ask`, the hero chips and `#bottom-nav-ai` are all hidden.
  - `/health` returning `{capped:true}`: the capped text shows under the box.
  - After a scripted answer with 3 cards, `#ai-live` text ends with "3 laptop dicadangkan." and was set exactly once (MutationObserver count = 1).
  - After submitting with Enter, `document.activeElement.id === 'hero-input'`.
  - Review Focus 3: press "Mula semula" mid-stream, then let the script finish. `#ai-answer` stays hidden and storage holds no items.
  - Reduced motion: no busy animation, the orb is static.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** as in Interfaces. Move the motion-round busy-glow CSS from the chat input to `.beam.is-working`.
- [ ] **Step 4: Run** `dash-ai.cjs`, `motion-chat.cjs`, `motion-hero.cjs`. Expected: pass.
- [ ] **Step 5: Commit** "feat: busy glow on the hero box, errors keep the question, one announcement per answer".

### Task 8: "Tanya lagi" pill on phones; finish PR B

**Files:**
- Modify: `index.html` (`button#ai-again.ai-again.ai-only.hidden[data-act=ai-again]` "Tanya lagi", before the bottom nav), `advisor.js`, `styles.css`, `tests/browser/README.md`
- Test: `tests/browser/dash-ai.cjs`

**Interfaces:**
- Produces: `advisor.watchAsk()`, called from `init`. An IntersectionObserver on `#hero-ask` shows `#ai-again` only when all of these hold:
  - viewport ≤640px
  - the Dashboard is the active tab
  - there is ≥1 user item
  - `#hero-ask` is out of view above (`boundingClientRect.top < 0`)

  The pill sits fixed above the bottom bar (respecting the safe area). A click scrolls to `#hero-ask` and focuses `#hero-input`, the same as `focusAsk` without a source.

- [ ] **Step 1: Write the failing checks:**
  - At 360px after an answer, scroll so `#hero-ask` is above the viewport: `#ai-again` is visible and does not overlap `#bottom-nav`. Tapping it focuses `#hero-input` with the box in view.
  - Not shown at 1366px.
  - Not shown with no conversation.
  - Not shown on the Teroka tab.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** `watchAsk` and the pill CSS (`.motion-anim` fade/rise, off under reduced motion).
- [ ] **Step 4: Run the full suite.** Run every `tests/browser/*.cjs` (with `AXE`) and `node --test .github/scripts/*.test.mjs`. Expected: all pass.
- [ ] **Step 5: Ship PR B.** Add a README row for `dash-ai.cjs` and update the `motion-chat.cjs`, `motion-hero.cjs` and `bottom-nav.cjs` rows. Commit "feat: Tanya lagi pill on phones". Push `feat/dashboard-ai` (add its fetch refspec first).
