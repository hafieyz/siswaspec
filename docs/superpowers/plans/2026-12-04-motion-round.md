# Motion Round Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make SiswaSpecs feel "calm with life", in three parts:
- the AI chat shows its real progress
- every useful reply offers one-tap next steps
- the hero invites a question
- buttons, cards, numbers and tab changes respond with soft motion

**Architecture:** Three PRs, one branch each.

- **PR 1, advisor** (`siswaspec-advisor`, branch `feat/step-signals` from `main`):
  - AG-UI `STEP_STARTED`/`STEP_FINISHED` events
  - a new client tool `ask_for`
  - a new count, `followup_chip_click`
- **PR 2, site** (branch `feat/motion-chat`, stacked on `feat/mobile-teroka`, i.e. #30):
  - a small shared `motion.js` (helpers plus reduced-motion check)
  - the chat and hero effects in `advisor.js`, `app.js` and `styles.css`
- **PR 3, site** (branch `feat/motion-site`, stacked on `feat/motion-chat`): site-wide motion using the same `motion.js` and tokens.

**Tech Stack:**
- Site: plain HTML/CSS/JS, no build step, Netlify.
- Advisor: Python 3, FastAPI, `ag_ui.core`, pytest, Railway.
- Browser checks: Playwright scripts in `tests/browser/*.cjs`, mocking the advisor as in `tests/browser/phone-split.cjs`.

**Spec:** `docs/specs/motion-round.md` (site repo, branch `docs/motion-round-spec`).

**Owner decision (spec open question):** option (a). "Bandingkan N ini" replaces Bandingkan's contents and shows the toast "Bandingkan kini menunjukkan N laptop ini" with a **Batal** button that restores the previous list.

## Global Constraints

- **Plain HTML/CSS/JS only.** No React, no Tailwind, no build step, no new libraries.
- **`prefers-reduced-motion: reduce` turns off every animation.**
  - The hero border becomes static marigold.
  - Numbers show their final value at once.
  - The orb stays still, but its label still changes.
  - The placeholder stays fixed: today's text, no rotation.
- **What may move:** animate only `transform` and `opacity`. The border may also animate the custom property `--beam-angle`.
- **Timing:**
  - Durations 0.2–0.6s.
  - Idle loops: hero border about 6s per loop; the orb slowly rotates.
  - Nothing flashes more than 3 times a second.
- **Anything looping pauses** when it's off screen (IntersectionObserver) or when `document.hidden` is true.
- **Phone layout** is `(max-width: 640px)` (`app.SHEET_QUERY`). "Hover" effects apply only under `(hover: hover)`; phones get press feedback instead.
- **Copy (Malay, exact):**
  - Orb labels:
    - "Sedang berfikir…"
    - "Menyemak keperluan kursus…"
    - "Mencari laptop dalam bajet…"
    - "Menyusun cadangan…"
  - Chips: as in Task 4.
  - Toast: "Bandingkan kini menunjukkan N laptop ini", with "Batal".
- **Compatibility:** an old site ignores the new advisor events, and a new site works with an old advisor (generic orb label, no ask chips).
- **No PRs are opened and nothing is merged without the owner's say.** Nothing goes live before ~2026-12-18.
- **Commit trailers:** every commit ends with the session's `Co-Authored-By` / `Claude-Session` lines.

## Review Focus

1. **The run fails mid-step** (`RUN_ERROR` or a dropped stream after a `STEP_STARTED`):
   - the orb and its label disappear
   - the chat input's glow stops
   - no chips appear
   - Retry works

   Pinned in Task 5.
2. **Chips must never go stale:**
   - Chips from an earlier reply disappear when the student sends, retries or starts a new chat.
   - A restored chat (reload) shows no chips.

   Pinned in Task 4.
3. **Batal after Bandingkan changed in between:** Batal restores the exact snapshot, including community-review ids already in the list, and only while the toast is showing. Pinned in Task 4.
4. **Keyboard focus on the glowing hero box:** focusing the box stops the glow, and the existing focus ring stays visible in both light and dark mode. Pinned in Task 6.
5. **The tab cross-fade is asynchronous** (`document.startViewTransition`). Code that calls `switchTab` and then touches the new view must still work. That covers "Bandingkan N ini" → compare table, "Cuba Quick Match", and the chat's Quick Match button. Pinned in Task 9, along with the full existing browser suite.

---

## PR 1: Advisor (`/home/user/siswaspec-advisor`, branch `feat/step-signals` from `main`)

### Task 1: Step signals around server tools and the final reply

**Files:**
- Modify: `advisor/agent.py` (`run_agent`, around the `model.stream` loop and the `SERVER_TOOLS` branch)
- Test: `tests/test_step_signals.py` (new)

**Interfaces:**
- Produces these events, in this order within a run:
  - `STEP_STARTED`/`STEP_FINISHED` with `stepName` ∈ {`course_requirements`, `search_laptops`, `compose`}
  - The site reads only `STEP_STARTED.stepName`.
- Step names come from `STEP_NAMES = {'get_course_requirements': 'course_requirements', 'search_laptops': 'search_laptops'}` in `agent.py`.

**Rules:**
- Emit `StepStartedEvent(step_name=…)` immediately before a server tool runs, and `StepFinishedEvent` right after.
- `compose`:
  - Emit `STEP_STARTED compose` before a `model.stream(...)` call when the previous round ran `search_laptops`.
  - Emit `STEP_FINISHED compose` when that stream ends.
- Never include arguments or results.

- [ ] **Step 1: Write the failing tests** in `tests/test_step_signals.py`, using `FakeModel`, `tools`, `call`, `text`, `make_client`, `run_input`, `events` and `of` from `conftest.py`:

```python
def steps(evts):
    return [(e['type'], e['stepName']) for e in evts if e['type'] in ('STEP_STARTED', 'STEP_FINISHED')]

def test_steps_follow_the_tools_in_order():
    model = FakeModel([
        tools(call('get_course_requirements', category='Engineering')),
        tools(call('search_laptops', category='Engineering', budget_rm=3000)),
        text('Ini tiga pilihan.'),
    ])
    client, _ = make_client(model)
    evts = events(client.post('/agent', json=run_input('Kejuruteraan, RM3000'), headers=HEADERS))
    assert steps(evts) == [
        ('STEP_STARTED', 'course_requirements'), ('STEP_FINISHED', 'course_requirements'),
        ('STEP_STARTED', 'search_laptops'), ('STEP_FINISHED', 'search_laptops'),
        ('STEP_STARTED', 'compose'), ('STEP_FINISHED', 'compose'),
    ]

def test_a_plain_reply_has_no_steps():
    ...  # FakeModel([text('Hai!')]) -> steps(evts) == []

def test_step_events_carry_no_arguments_or_results():
    ...  # every STEP_* event's keys ⊆ {'type', 'stepName', 'timestamp', 'rawEvent'}
```

`HEADERS` is the same Origin and X-Forwarded-For pair the other endpoint tests use; copy it from `tests/test_agent_endpoint.py`.

- [ ] **Step 2: Run them and confirm they fail.** Run `python -m pytest tests/test_step_signals.py -q`. Expected: 3 failures, with no STEP events present.
- [ ] **Step 3: Implement it** in `run_agent`: add a local `searched_last_round: bool`, plus the two emissions described above.
- [ ] **Step 4: Run the full suite.** Run `python -m pytest -q`. Expected: everything passes (151 plus the new tests).
- [ ] **Step 5: Commit** with the message `feat: stream step signals for course check, search and reply`.

### Task 2: `ask_for` client tool, prompt rule, `followup_chip_click`, docs, eval

**Files:**
- Modify: `advisor/agent.py` (new `frontend_ask_for`; add it to `CLIENT_TOOLS`)
- Modify: `advisor/prompts.py` (the tool definition in `tool_definitions`; one rule under step 1 of the system prompt)
- Modify: `advisor/app.py:42` (`EVENTS`)
- Modify: `evals/cases.json`, `evals/run_evals.py`
- Modify: `README.md` (AG-UI events section and event table)
- Test: `tests/test_step_signals.py`, `tests/test_event_endpoint.py`

**Interfaces:**
- `frontend_ask_for(state: RunState, args: dict) -> tuple[Optional[dict], dict]`:
  - Valid `need` ∈ {`course`, `budget`, `both`}: returns `({'need': need}, {'ok': True, 'note': 'Now ask the student for it in your reply.'})`.
  - Anything else: returns `(None, {'error': "need must be 'course', 'budget' or 'both'"})`.
- The site receives `TOOL_CALL_START` with `toolCallName: 'ask_for'`, then `TOOL_CALL_ARGS` with `delta` `{"need":"course"}`.
- Tool definition:
  - name `ask_for`
  - description: "Call this in the same turn you ask the student for their course or budget, so the website can offer quick replies. Then ask your question in text."
  - parameter `need`, enum `['course', 'budget', 'both']`, required
- Prompt rule appended to rule 1: "When you ask for the course or budget, also call ask_for with what you are asking for."
- `EVENTS` gains `'followup_chip_click'`.

- [ ] **Step 1: Write the failing tests:**
  - `test_ask_for_is_sent_to_the_site_as_a_tool_call`:
    - `FakeModel([tools(call('ask_for', need='budget')), text('Berapa bajet anda?')])`
    - assert one `TOOL_CALL_START` with `toolCallName == 'ask_for'`
    - assert its args JSON equals `{'need': 'budget'}`
    - assert the reply text is still streamed
  - `test_ask_for_with_a_bad_need_sends_nothing`:
    - `need='phone'`
    - assert no `TOOL_CALL_START` for `ask_for`
    - assert the model's next turn received a tool message containing `"error"` (inspect `model.received[1]`)
  - `test_ask_for_is_offered_to_the_model`: `'ask_for' in [t['function']['name'] for t in tool_definitions(catalog_data())]`
  - In `test_event_endpoint.py`, `test_followup_chip_click_is_counted`: beacon `{'name': 'followup_chip_click', 'phone': True}`, then assert the count key ends with `phone`. Follow the pattern of the existing allowlisted-event test.
- [ ] **Step 2: Run them and confirm they fail.** Run `python -m pytest tests/test_step_signals.py tests/test_event_endpoint.py -q`. Expected: the 4 new tests fail.
- [ ] **Step 3: Implement** the tool, the definition, the prompt rule and the `EVENTS` entry.
- [ ] **Step 4: Add the eval check:**
  - New soft check in `run_evals.py`: `if exp.get('asks_for') and exp['asks_for'] not in asked: soft.append(f'{tag}: expected ask_for {exp["asks_for"]}')`.
  - `asked` is the set of `need` values from `ask_for` tool calls in the case's events, read the same way `shown` reads `show_laptops`.
  - Add two cases to `cases.json`:
    - `asks-course`: "Saya nak beli laptop, bajet RM3000." with expect `{"asks": true, "asks_for": "course", "shows": false, "lang": "ms"}`
    - `asks-budget`: "Saya pelajar Senibina." with expect `{"asks": true, "asks_for": "budget", "shows": false, "lang": "ms"}`
- [ ] **Step 5: Update `README.md`:**
  - Add `followup_chip_click` to the event table: "A follow-up chip under a chat reply is tapped".
  - Add a short "Step signals and ask_for" paragraph under the AG-UI events description.
- [ ] **Step 6: Run checks.**
  - Run `python -m pytest -q` and `python -m pyflakes advisor tests evals`. Expected: everything passes and the lint check is clean.
  - The real-model eval runs in CI (as today); don't run it locally.
- [ ] **Step 7: Commit, then push the branch.**
  - Commit message: `feat: ask_for quick-reply signal and followup_chip_click count`.
  - Push: `git push -u origin feat/step-signals`.
  - **Stop.** Report to the owner, and open the draft PR only when told to.

---

## PR 2: Site chat and hero (`/home/user/siswaspec`, branch `feat/motion-chat` from `feat/mobile-teroka`)

### Task 3: Motion foundation: tokens, `motion.js`, reduced-motion switch

**Files:**
- Create: `motion.js`
- Modify: `index.html` (load `motion.js` before `app.js`, after `seedData.js`)
- Modify: `styles.css` (new "Motion round" section at the end of the file: tokens in `:root`, plus one global reduced-motion block)
- Test: `tests/browser/motion-chat.cjs` (new; later tasks add to it)

**Interfaces (produced, used by Tasks 4–9):**
- `Motion.reduced(): boolean` reads `matchMedia('(prefers-reduced-motion: reduce)')` live, with no caching.
- `Motion.onVisible(el: Element, cb: (visible: boolean) => void): () => void`:
  - IntersectionObserver plus `visibilitychange`
  - calls `cb(false)` when the element is off screen or the page is hidden
  - returns an unsubscribe function
- `Motion.rotatePlaceholder(input: HTMLInputElement|HTMLTextAreaElement, examples: string[], {intervalMs = 3000} = {}): {stop(): void}`:
  - Wraps the input with a `span.ph-rotator[aria-hidden="true"]` overlay and clears the real `placeholder` while running.
  - Stops for good on `focus` or when the input has a value. On stop it restores the original `placeholder` attribute.
  - A no-op that returns `{stop(){}}` when `Motion.reduced()` is true.
- CSS tokens on `:root`:
  - `--motion-fast: 150ms`
  - `--motion-base: 300ms`
  - `--motion-slow: 600ms`
  - `--ease-out: cubic-bezier(0.2, 0.7, 0.2, 1)`
  - `--beam-loop: 6s`
- A global block `@media (prefers-reduced-motion: reduce) { .motion-anim, .motion-anim::before, .motion-anim::after { animation: none !important; transition: none !important; } }`. Every animated element in Tasks 4–9 carries the class `motion-anim`.

- [ ] **Step 1: Write the failing check** `motion-chat.cjs`. Its scaffold is copied from `phone-split.cjs`, and its `page()` accepts a scripted SSE body. Checks:
  - `typeof Motion.reduced === 'function'` and `Motion.reduced() === false` normally.
  - Under `page.emulateMedia({ reducedMotion: 'reduce' })`, `Motion.reduced() === true`.
  - `getComputedStyle(document.documentElement).getPropertyValue('--motion-base').trim() === '300ms'`.
- [ ] **Step 2: Run it and confirm it fails.** Start the server as `python3 -m http.server 8765 --bind 127.0.0.1 &`, then run `node tests/browser/motion-chat.cjs`. Expected: FAIL, because `Motion` is undefined.
- [ ] **Step 3: Implement** `motion.js` (a global `const Motion = {...}`, same style as `app`) and the CSS tokens and block.
- [ ] **Step 4: Run it and confirm it passes.** Run `node tests/browser/motion-chat.cjs`. Expected: all `ok`.
- [ ] **Step 5: Commit** with the message `feat: motion foundation (tokens, reduced-motion switch, motion.js)`.

### Task 4: Follow-up chips, the "Bandingkan N ini" action and Batal

**Files:**
- Modify: `advisor.js` (`handleEvent`, `handleTool`, `renderLog`, `send`, `retry`, `newChat`, `bindEvents`, plus a new `FOLLOWUPS` constant and new methods)
- Modify: `app.js` (`showToast`, plus a new `replaceCompareWithListings`)
- Modify: `styles.css` (`.ai-followups`, `.ai-chip`, `.toast-action`)
- Test: `tests/browser/motion-chat.cjs`

**Interfaces:**
- `advisor.FOLLOWUPS`:

```js
{
  cards:  [{ action: 'compare-all' },   // label built as `Bandingkan ${n} ini`
           { label: 'Ada lebih murah?', prompt: 'Ada pilihan yang lebih murah?', hideWhenOverBudget: true },
           { label: 'Yang lebih ringan?', prompt: 'Ada yang lebih ringan dan mudah dibawa?' }],
  course: [{ label: 'Kejuruteraan', prompt: 'Saya pelajar Kejuruteraan.' },
           { label: 'Sains Komputer', prompt: 'Saya pelajar Sains Komputer.' },
           { label: 'Senibina', prompt: 'Saya pelajar Senibina.' }],
  budget: [{ label: 'Bawah RM2500', prompt: 'Bajet saya bawah RM2500.' },
           { label: 'RM3500', prompt: 'Bajet saya RM3500.' },
           { label: 'RM5000', prompt: 'Bajet saya RM5000.' }]
}
```

- `advisor.followupsFor(ctx): Array<{label, prompt?, action?}>`:
  - `ctx.need` is `'course' | 'budget' | 'both' | undefined`, from `ask_for`.
  - `ctx.cards` is the listings array from the last `show_laptops` in this run, or `undefined`.
  - Cards win over need, and `both` maps to the course set.
  - `compare-all` only appears when `cards.length >= 2`.
  - `hideWhenOverBudget` chips are dropped when any card has `overBudget === true`.
  - Max 3 chips.
- `advisor.state.followups: Array|null` lives in memory only and is never written by `save()`.
  - Set on `RUN_FINISHED` from `followupsFor(ctx)`.
  - Cleared on `send`, `retry`, `newChat` and `RUN_ERROR`.
- Rendering:
  - `renderLog` appends `div.ai-followups[role=group][aria-label="Cadangan seterusnya"]` after the last item when `state.followups` is non-empty.
  - Chips are `button.ai-chip.motion-anim[data-act="ai-followup"][data-i]`, staggered with `style="--i:N"` (60ms each, 300ms rise and fade).
- Click handler `ai-followup`:
  - Always calls `this.track('followup_chip_click')`.
  - `compare-all` calls `app.replaceCompareWithListings(cards)`, then `app.switchTab('compare')`. Nothing is sent.
  - Otherwise calls `this.ask(prompt)`.
  - Either way, clears the chips.
- `app.replaceCompareWithListings(listings: object[]): boolean`:
  - Snapshots `{list: [...compareList], listings: {...compareListings}}`.
  - Sets `compareList` to the coerced ids, using the same coercion as `addListingToCompare`, capped at `COMPARE_MAX`.
  - Saves and re-renders, as `toggleCompare` does: `saveToStorage`, `renderCompareCounter`, `renderCompareView`, `renderExploreView`.
  - If the previous list was non-empty and different, calls `showToast(\`Bandingkan kini menunjukkan ${n} laptop ini\`, { label: 'Batal', onClick: restore })`.
  - `restore` puts the snapshot back exactly, saves, re-renders and shows the toast "Bandingkan dipulihkan.".
  - If the list was empty, it shows no undo toast.
  - Returns `true` when the list changed.
- `app.showToast(message: string, action?: {label: string, onClick: () => void})`:
  - With an action, it appends `button.toast-action` and stays up 6000ms instead of 3000ms.
  - Clicking the button runs `onClick` and hides the toast.
  - The existing blank-then-write announcement is kept.

- [ ] **Step 1: Add the failing checks** to `motion-chat.cjs`. Each scenario mocks `/agent` with a scripted SSE body:
  - After `TOOL_CALL ask_for {"need":"budget"}`, then text, then `RUN_FINISHED`: chip labels are exactly `['Bawah RM2500','RM3500','RM5000']`.
  - The same with `{"need":"both"}` gives the course set `['Kejuruteraan','Sains Komputer','Senibina']`.
  - After `show_laptops` with 3 listings (none over budget), then `RUN_FINISHED`: labels are `['Bandingkan 3 ini','Ada lebih murah?','Yang lebih ringan?']`.
  - With one listing `overBudget: true`, "Ada lebih murah?" is absent.
  - With 1 listing there's no "Bandingkan" chip.
  - Tapping "RM3500":
    - the next `/agent` request's last user message is `'Bajet saya RM3500.'`
    - a `followup_chip_click` beacon was sent
    - `.ai-followups` is gone while the new run streams
  - **Bandingkan replace and Batal:**
    - Pre-seed `localStorage.siswaSpecs_compare` with one community submission id from `SEED_DATA`, then tap "Bandingkan 3 ini".
    - Expect `location.hash` to name compare, `app.state.compareList` to hold the 3 `shopee:` ids, no new `/agent` request, and toast text starting "Bandingkan kini menunjukkan 3 laptop ini".
    - Click `.toast-action` and expect `compareList` to deep-equal the seeded list again.
  - Empty compare plus "Bandingkan 3 ini" gives no `.toast-action`.
  - **Chips never go stale:**
    - chips are cleared after `RUN_ERROR`, `ai-new` and Retry
    - after `page.reload()`, a restored chat shows no `.ai-followups`
- [ ] **Step 2: Run it and confirm it fails.** Run `node tests/browser/motion-chat.cjs`. Expected: the new checks FAIL.
- [ ] **Step 3: Implement** the interfaces above.
  - In `handleTool`, add `ask_for` handling: store `ctx.need` (the `ctx` object needs passing through, or keep it as `this._run`; builder's choice).
  - `show_laptops` also records `ctx.cards`.
- [ ] **Step 4: Run it and confirm it passes.** Run `node tests/browser/motion-chat.cjs`, then `node tests/browser/phone-split.cjs`. Expected: all `ok`.
- [ ] **Step 5: Commit** with the message `feat: follow-up chips under chat replies, Bandingkan with undo`.

### Task 5: Thinking orb with real step labels, and the chat input glow

**Files:**
- Modify: `advisor.js` (`handleEvent` for `STEP_STARTED`, `TEXT_MESSAGE_START`/`END`; `renderStatus`; `setStatus`; new `STEP_LABELS`)
- Modify: `styles.css` (`.ai-thinking`, `.ai-orb`, plus the shared `.beam` glow base and `.ai-form.beam.is-working`)
- Modify: `index.html` (`.ai-form` gets the classes `beam motion-anim`)
- Test: `tests/browser/motion-chat.cjs`

**Interfaces:**
- **The shared glow `.beam`**, defined here and reused by the hero in Task 6:
  - A pseudo-element ring made from a `conic-gradient(from var(--beam-angle), …marigold…)` with `@property --beam-angle { syntax: '<angle>'; inherits: false; initial-value: 0deg; }`, masked to a ring.
  - Hidden unless one of its triggers applies. Here the trigger is `.ai-form.beam.is-working`.
  - One loop is `var(--beam-loop)`.
  - Light mode: ring opacity at most 0.55, 1px. Dark mode: at most 0.9, 1.5px.
  - Reduced motion: a static 1px `--accent-deep` border.
- `advisor.STEP_LABELS = { course_requirements: 'Menyemak keperluan kursus…', search_laptops: 'Mencari laptop dalam bajet…', compose: 'Menyusun cadangan…' }`. The default label is `'Sedang berfikir…'`.
- Status markup, replacing `p.ai-typing`: `div.ai-thinking` > `span.ai-orb.motion-anim[aria-hidden="true"]` + `span.ai-thinking-label`.
  - `#ai-status` stays `aria-live="polite"`.
- `advisor.setStep(name: string)`:
  - Updates the label text in place, without rebuilding the box.
  - Unknown names keep the current label.
  - It's a no-op unless the status is `streaming`.
- The orb box is hidden on `TEXT_MESSAGE_START` and shown again on `TEXT_MESSAGE_END` while the status is still `streaming`.
- `setStatus('streaming')` adds `.is-working` to `.ai-form`; any other status removes it.
- The orb's look is the builder's choice:
  - about 24px of marigold dots (CSS radial-gradient dots in a circle, or a small canvas)
  - rotation through `transform` only
  - stops when the panel is closed (`.ai-panel` hidden means the animation is paused)

- [ ] **Step 1: Add the failing checks:**
  - A stream of `RUN_STARTED`, then (100ms pause) `STEP_STARTED search_laptops`, then (100ms pause) text, then `RUN_FINISHED`.
    - The label text is "Sedang berfikir…" first, then "Mencari laptop dalam bajet…".
    - `.ai-thinking` is hidden once the text streams.
    - `#ai-status` is hidden after `RUN_FINISHED`.
    - `.ai-form` has `is-working` only during the run.
  - `STEP_STARTED` with `stepName: 'mystery'` keeps "Sedang berfikir…".
  - With no STEP events at all (old advisor), the label is "Sedang berfikir…".
  - **Review Focus 1:** a stream of `STEP_STARTED search_laptops` then `RUN_ERROR`.
    - `.ai-thinking` is gone and `.ai-form` lacks `is-working`.
    - No `.ai-followups`.
    - The Retry button exists, and clicking it sends a new `/agent` request.
  - Under reduced motion, `document.querySelector('.ai-orb').getAnimations().length === 0` while streaming, and the label still changes.
  - To test mid-stream states, use a delayed SSE body: `route.fulfill` can't stream, so serve the body from a tiny local handler, or make the assertions in an `evaluate` hook on `advisor.handleEvent` (builder's choice).
- [ ] **Step 2: Run it and confirm it fails.** Run `node tests/browser/motion-chat.cjs`. Expected: the new checks FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run it and confirm it passes.** Run `node tests/browser/motion-chat.cjs`. Expected: all `ok`.
- [ ] **Step 5: Commit** with the message `feat: thinking orb with the advisor's real steps, busy glow on the chat input`.

### Task 6: Hero border glow and rotating placeholders

**Files:**
- Modify: `app.js` (hero init, wherever the `hero-ask` handlers are bound; one new method)
- Modify: `advisor.js` (start the chat input rotator in `init`; stop it on the first send)
- Modify: `index.html` (`aria-label="Tulis soalan anda"` on `#ai-input`)
- Modify: `styles.css` (`.beam.is-idle`, `.beam.is-paused`, `.ph-rotator`)
- Test: `tests/browser/motion-hero.cjs` (new)

**Interfaces:**
- **The hero glow** uses Task 5's `.beam`, with the extra trigger `.beam.is-idle:not(.is-paused)`.
- `app.initHeroMotion(): void`:
  - Adds `beam is-idle motion-anim` to `#hero-ask`.
  - Removes `is-idle` on `focusin`, or on `input` once the value is non-empty. Adds it back on `focusout` if the value is empty.
  - `Motion.onVisible(#hero-ask, v => toggle 'is-paused' on !v)`.
  - Starts `Motion.rotatePlaceholder(#hero-input, app.HERO_EXAMPLES)`.
- `app.HERO_EXAMPLES`:
  - "Cth: Senibina, bajet RM3500"
  - "Cth: Kejuruteraan, bajet RM3000"
  - "Cth: Sains Komputer, bawah RM2500"
  - "Cth: Perakaunan, laptop ringan"
  - "Cth: Multimedia, edit video, RM4500"
  - "Cth: Perubatan, bajet RM2000"
- The chat input rotator uses `advisor.CHAT_EXAMPLES` (the same list, with "Cth: Saya pelajar …" wording). It runs only while the chat has no user message.

- [ ] **Step 1: Write the failing checks** in `motion-hero.cjs`, at 1366px and 360px, in light and dark mode (`colorScheme`):
  - `#hero-ask` has the classes `beam` and `is-idle`, and `getAnimations({subtree:true})` on it is non-empty.
  - After `focus('#hero-input')`, `is-idle` is gone.
  - **Review Focus 4:** after `page.keyboard.press('Tab')` until `#hero-input` is focused, the computed `outline-style` of `#hero-input` is not `'none'` or its `box-shadow` is not `'none'`, in both schemes. That keeps today's ring visible.
  - After scrolling `#hero` out of view (`window.scrollTo(0, 3000)`, then wait 300ms), `#hero-ask` has `is-paused`.
  - `.ph-rotator` text changes within 3500ms. After focus it stops: the text is unchanged after another 3500ms, and `#hero-input`'s `placeholder` attribute is back.
  - The accessible name of `#hero-input` stays "Tanya tentang laptop untuk kursus anda". Check it with `page.getByLabel(...)` resolving to it.
  - Chat: `#ai-input` has `aria-label="Tulis soalan anda"`. Its rotator runs before the first message and is gone after one.
  - Reduced motion: no `.ph-rotator` elements, the original placeholders are shown, and `#hero-ask` has no running animations.
- [ ] **Step 2: Run it and confirm it fails.** Run `node tests/browser/motion-hero.cjs`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run all checks.** Run `node tests/browser/motion-hero.cjs`, `node tests/browser/motion-chat.cjs`, `node tests/browser/dash-hero.cjs` and `node tests/browser/sizes.cjs`. Expected: all `ok`.
- [ ] **Step 5: Commit** with the message `feat: glowing hero prompt and rotating example placeholders`.

### Task 7: PR 2 wrap-up

**Files:** `tests/browser/README.md` (rows for `motion-chat.cjs` and `motion-hero.cjs`)

- [ ] **Step 1: Run the full browser suite.**
  - Run every `tests/browser/*.cjs` (loop: `for f in tests/browser/*.cjs; do node "$f" || echo "FAILED $f"; done`).
  - `dash-charts.cjs` needs `AXE`.
  - Expected: no `FAILED`.
- [ ] **Step 2: Run the script unit tests.** Run `node --test .github/scripts/*.test.mjs`. Expected: everything passes.
- [ ] **Step 3: Commit the README rows and push.**
  - Push: `git push -u origin feat/motion-chat` (add the fetch refspec first, as in earlier branches).
  - **Stop** and report. Open the draft PR (base `feat/mobile-teroka`) only when told to.

---

## PR 3: Site-wide motion (branch `feat/motion-site` from `feat/motion-chat`)

### Task 8: Buttons, count-up, rise-in, card lift, Quick Match stagger

**Files:**
- Modify: `motion.js` (add `countUp`, `reveal` and `stagger`)
- Modify: `app.js` (call sites: `renderDashboard`, `renderExploreView` or the review list render, `renderModels`, `renderLeaderboard`, both Quick Match result renders that fill `#qm-results-grid`)
- Modify: `styles.css` (Motion round section)
- Test: `tests/browser/motion-site.cjs` (new)

**Interfaces:**
- `Motion.countUp(el: Element, {decimals = 0} = {}): void`:
  - Reads the final value from `el.textContent`, which the caller has already written.
  - Animates from 0 over 800ms (ease-out) through an inner `span[aria-hidden="true"]`, plus a `span.sr-only` holding the final text.
  - Ends with `el.textContent` equal to the original final string.
  - Runs at most once per element id per page load.
  - Skipped when `Motion.reduced()` or when the element isn't in view. When it scrolls into view later it runs then, via `onVisible`.
- `Motion.reveal(elements: Iterable<Element>): void`:
  - Elements whose top is below the viewport at call time get `.reveal.motion-anim`; elements already on screen get nothing.
  - Each gets `.is-revealed` when it first intersects. Elements revealed in the same IntersectionObserver callback get `--i` 0..4 for a 60ms stagger.
  - The effect is opacity 0→1 plus `translateY(8px)`→0 over `var(--motion-base)`.
  - A no-op under reduced motion.
- `Motion.stagger(container: Element): void`:
  - Gives the container's element children `.stagger-in.motion-anim` and `--i` (100ms each), animating once on insert.
  - A no-op under reduced motion.
- Call sites:
  - `countUp` on `#stat-reviews` and `#stat-universities` (decimals 0) and `#stat-rating` (decimals 1), after `renderDashboard` writes them.
  - `reveal` on `.laptop-card`, `a.model-card`, `#ranking-tbody tr` and `.tip-card`, after their renders.
  - `stagger` on the card wrapper inside `#qm-results-grid`, after each Quick Match render.
- **CSS:**
  - **Primary-button shimmer:**
    - `.btn-primary` gets `position: relative; overflow: hidden`, and an `::after` light sweep moving `translateX(-100%)`→`translateX(100%)` over 600ms.
    - It triggers on `:hover` and `:focus-visible` under `@media (hover: hover)`.
    - Under `@media (hover: none)`, it plays once via `.shimmer-once`, added by `Motion.onVisible` the first time each `.btn-primary` is visible.
  - **Press-down:** `:active { transform: scale(0.97) }` on `.btn-primary`, `.btn-secondary`, `.hero-chip` and `.ai-chip`.
  - **Card lift and press:**
    - `.laptop-card`, `a.model-card`, `.ai-card` and `.tip-card` lift `translateY(-2px)` with `var(--shadow-card)` on hover, under `(hover: hover)`.
    - Under `(hover: none)` they press to `scale(0.98)` on `:active`.
    - Transition `var(--motion-fast) var(--ease-out)`.
- **Buy links:** the chat and Teroka "buy" targets are whole-card links (`.ai-card-head`, `a.model-card`), not buttons. They get the card lift and press, not the shimmer. That's a deviation from the spec's "shop buy links" wording, noted for the owner.

- [ ] **Step 1: Write the failing checks** in `motion-site.cjs`:
  - **Dashboard counters:**
    - `#stat-reviews .sr-only` text equals the final count immediately after load.
    - `#stat-reviews` `textContent` equals the final value 1200ms after it scrolls into view (or on load at 1366×800).
    - Under reduced motion, the final value shows immediately and there's no `.sr-only` split.
    - Switching tabs away and back doesn't re-run it: no `aria-hidden` span appears the second time.
  - **Rise-in on Teroka:**
    - Cards in the first viewport have no `.reveal`; cards below it have `.reveal`.
    - After scrolling, they have `.is-revealed`.
    - Re-sorting doesn't add `.reveal` to on-screen cards.
  - **Quick Match:** the result cards have `.stagger-in` with `--i` 0,1,2. Mock `/match` with 3 cards, as in the existing Quick Match tests, or call the render directly.
  - **Buttons:** at 1366px, hovering `.btn-primary` gives a running animation on its `::after` (via `getAnimations({subtree:true})`). At 360px, `.shimmer-once` is added once.
  - **Reduced motion:** `document.getAnimations().filter(a => a.playState === 'running').length === 0` on each of Dashboard, Teroka and Quick Match.
- [ ] **Step 2: Run it and confirm it fails.** Run `node tests/browser/motion-site.cjs`. Expected: FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run checks.** Run `node tests/browser/motion-site.cjs`, `node tests/browser/teroka-cards.cjs`, `node tests/browser/teroka-models.cjs` and `node tests/browser/dash-charts.cjs`. Expected: all `ok`.
- [ ] **Step 5: Commit** with the message `feat: site-wide motion (button shimmer and press, counters, rise-in, card lift, Quick Match stagger)`.

### Task 9: Tab cross-fade, wrap-up

**Files:**
- Modify: `app.js` (`showTab`)
- Modify: `styles.css` (`::view-transition-old(root)`, `::view-transition-new(root)`)
- Modify: `tests/browser/README.md`
- Test: `tests/browser/motion-site.cjs`

**Interfaces:**
- `showTab(tabName)`:
  - Moves its current body into a local `apply()`.
  - When `document.startViewTransition` exists, `!Motion.reduced()` and this isn't the first route of the page load (`this._routedOnce`), it calls `document.startViewTransition(apply)`. Otherwise it calls `apply()` directly.
  - The cross-fade is opacity only, 200ms.
- Whatever `showTab` did after the swap (renders, scrolling, `closeMenu`, `setBottomNavCurrent`) stays inside `apply()`, so it still happens after the swap.

- [ ] **Step 1: Write the failing checks:**
  - At 1366px, switching tab calls `document.startViewTransition`. Spy on it with `page.addInitScript` wrapping the function.
  - The first load doesn't call it.
  - Under reduced motion it's never called.
  - **Review Focus 5:**
    - From the chat, "Bandingkan 3 ini" lands on compare with `#compare-tbody` rows rendered within 1000ms.
    - Clicking "Cuba Quick Match" shows `#view-quickmatch` visible within 1000ms.
    - Focus after a tab switch is the same element as before this PR. Record `document.activeElement` on the base branch for the same steps and assert the same selector.
- [ ] **Step 2: Run it and confirm it fails.** Run `node tests/browser/motion-site.cjs`. Expected: the view-transition checks FAIL.
- [ ] **Step 3: Implement it.**
- [ ] **Step 4: Run the full suite.**
  - Run every `tests/browser/*.cjs` (the same loop as Task 7) and `node --test .github/scripts/*.test.mjs`.
  - Expected: no `FAILED`, and all unit tests pass.
- [ ] **Step 5: Commit and push.**
  - Add the README row for `motion-site.cjs`.
  - Commit message: `feat: cross-fade between tabs`.
  - Push: `git push -u origin feat/motion-site`.
  - **Stop.** The draft PR (base `feat/motion-chat`) waits for the owner. After the owner previews on Netlify, check by hand on a real phone that scrolling Teroka stays smooth and that the hero glow stops when scrolled away.
