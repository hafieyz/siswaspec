# Motion round: SiswaSpecs that feels alive

Status: agreed 2026-12-04 (brainstorm and grilling, two rounds). Follows
`docs/specs/mobile-round.md`. Builds on the mobile PRs #27–#30, which are not
merged yet.

## Problem Statement

The site works, but it **feels plain and static**:

- Nothing moves except the 3D laptop on desktop.
- The chat panel's waiting state is a line of grey text, "Sedang menaip…".
- After a reply, the student has to think of what to type next. Example chips
  exist only in the hero.
- Buttons, cards and numbers just appear.

## Goal

**"Calm with life."** Same warm paper, thin lines and single marigold accent,
but soft, short motion that makes the site feel responsive and guides the
student towards three laptops and a buy click.

- **Goals:**
  - The AI chat shows what it's doing while the student waits.
  - After every useful reply, the next step is one tap away.
  - The hero invites a question without the student reading instructions.
  - Buttons, cards, numbers and tab changes respond with motion across the
    site.
  - We can count whether the new follow-up chips get used.
- **Non-goals:**
  - A new chat layout, attachments, voice input or a model picker.
  - New brand colours or a new font.
  - Product card changes (Best match badge, struck-through sale price). These
    wait for Lazada data, which brings real sale prices.
- **Anti-goals.** It's a failure, even if it works, if:
  - it looks like a 21st.dev demo pasted onto the site: neon, big gradients,
    loud motion
  - it makes cheap Android phones stutter, or drains battery while idle
  - it pretends: a "thinking" label that isn't what the AI is doing
  - it ignores a student's "reduce motion" setting

## Constraints

- **Plain HTML, CSS and JS.** No React, no Tailwind, no build step, no new
  library. The 21st.dev components are references for the look, rebuilt by hand.
- **Desktop and phone both get the round.** The phone breakpoint stays
  `(max-width: 640px)` (`app.SHEET_QUERY`).
- **Firm motion rules:**
  - With `prefers-reduced-motion: reduce`, all motion is off:
    - no shimmer, travelling glow, rise-in or count-up
    - the glowing border becomes a static marigold border
    - numbers show their final value at once
    - the orb is shown still
  - Animate only `transform` and `opacity`. The border glow may also animate
    a gradient angle. No animating layout properties (width, height, top,
    margin).
  - Nothing flashes more than 3 times a second.
  - Durations are short, 0.2–0.6s, except for slow idle loops (the hero border,
    about 6s per loop; the orb).
  - Anything looping pauses when off screen or in a hidden tab.
- **Accessibility stays at today's level.** The axe scans in `tests/browser`
  must still pass. Focus never jumps because of an animation. Motion must not
  hide content from screen readers.
- **Timing.** Build now, preview on Netlify, go live **after the phone-vs-desktop
  comparison ends (~2026-12-18)**, so the comparison isn't muddied.
- **Lazada comes first.** When the Lazada keys are saved, the Lazada steps (merge
  #32, run the probe) jump the queue, and this round pauses until they're done.
- **Old and new versions must work together.** The advisor and the site deploy
  separately:
  - **An old site must ignore the advisor's new signals.** Today it already
    ignores unknown event types and unknown tool names; keep it that way.
  - **A new site must work with an old advisor.** With no step signals, the orb
    shows a generic label.

## Approaches considered

1. **Rebuild the chosen 21st.dev effects in plain CSS/JS** using the site's
   design tokens. **Chosen.** Same look, no dependencies, nothing tested gets
   rewritten.
2. **Move the site to React and Tailwind** and install the components directly.
   Rejected: about 4,500 lines of `app.js` and `advisor.js` to rewrite, plus a
   build step. It would put the mobile round and the advisor chat at risk, and
   students would gain nothing.
3. **Add Tailwind only.** Rejected: it would sit beside the existing CSS tokens
   as a second styling system.

For the follow-up chips:

- **Fixed rules in the site. Chosen:** free, instant and always sensible.
- **The AI writes the chips.** Rejected: costs more per chat, sometimes odd or in
  the wrong language.

For the orb label:

- **The real step, signalled by the advisor. Chosen:** honest.
- **Timed labels.** Rejected: they pretend.

## Solution

### A. Chat and hero (the four 21st.dev effects)

References: AI Suggestions (@educalvolpz), Thinking Orbs (@yogesharc), Border
Beam (@larsen66), AI Prompt Input (@senommu).

#### A1. Follow-up chips

- **When they appear:** after an assistant reply finishes. Up to 3 chips slide
  in one after another (stagger about 60ms, each about 0.3s).
- **When they clear:** once one is tapped or the student sends a message. Only
  the latest reply has chips.
- **Rules.** The site owns the chip text:

| After… | Chips |
|---|---|
| Laptop cards (`show_laptops`) | **Bandingkan 3 ini** · Ada lebih murah? · Yang lebih ringan? |
| The AI asks for the course | Kejuruteraan · Sains Komputer · Senibina |
| The AI asks for the budget | Bawah RM2500 · RM3500 · RM5000 |
| The AI asks for both | the course chips (the budget comes next) |
| Any other reply, an error, or a refusal | none |

- **What a chip does when tapped:**
  - **"Bandingkan 3 ini" is an action, not a message.** It adds the shown
    laptops to Bandingkan (via the existing compare path), then switches to the
    Bandingkan tab. No message is sent to the AI.
  - **Bandingkan holds at most 3 laptops** (`COMPARE_MAX`). If it already holds
    other laptops: **OPEN QUESTION for the owner** (see the end).
  - **Every other chip is sent as the student's message,** exactly as if typed.
    A chip's label can be shorter than the message it sends, like the hero chips
    (`data-prompt`).
- **Hide a chip that doesn't make sense:**
  - "Bandingkan 3 ini" only when at least 2 laptops were shown.
  - "Ada lebih murah?" not when any shown card is marked over budget (the budget
    is already tight).
- **How the site knows "the AI asks for the course or budget":** the advisor
  says so explicitly (see B). The site never guesses from the reply text.
- **Counted.** Every tap sends `followup_chip_click`, through the same anonymous
  daily counts as the other events (phone/desktop split included). No chip text
  is sent, only the event name.
- **Restoring a chat:** chips aren't saved with the chat in `sessionStorage`.
  A restored chat shows none.

#### A2. Thinking orb

- **Replaces "Sedang menaip…" while the chat is working:** a small dotted sphere
  of about 24px, marigold dots on transparent, slowly turning, with a label
  beside it. CSS or a small canvas is the builder's choice; it must follow the
  motion rules and stop when the panel is closed.
- **Labels follow the advisor's step signal** (see B):

| Step | Label |
|---|---|
| Before any step signal | Sedang berfikir… |
| Course requirements | Menyemak keperluan kursus… |
| Laptop search | Mencari laptop dalam bajet… |
| Writing the reply | Menyusun cadangan… |

- **Once reply text starts streaming,** the orb moves to a small inline position
  at the end of the reply (or hides; builder's choice), so it never covers text.
- **Screen readers:**
  - The label is announced politely, at most once per step.
  - The orb drawing is `aria-hidden`.
  - The log keeps `aria-busy` as today.
- **Reduced motion:** the orb is still and the label still changes.

#### A3. Glowing border

- **Hero "Tanya" box:**
  - A slow marigold glow travels around the border (about one loop every 6s)
    while the box is empty and not focused.
  - It stops once the student focuses or types.
  - It pauses when the hero is off screen (`IntersectionObserver`) or the page
    is hidden.
- **Chat input:** glows only while the AI is working, as a busy signal. Off
  otherwise.
- **Strength:** subtle in light mode (thin, low-opacity marigold), stronger in
  dark mode.
- **Reduced motion:** a static marigold border instead.

#### A4. Rotating placeholder

- **The hero box cycles through example questions:** the hero chip prompts plus
  a few more, about 3s each, with a short fade or slide.
- **The empty chat input does the same** until the first message is sent.
- **It stops** the moment the box is focused or contains text, and doesn't
  restart until the page reloads.
- **Screen readers hear one fixed label** (the existing `aria-label`, or one is
  added). The rotating text is a visual overlay marked `aria-hidden`, not the
  real `placeholder`, so it isn't re-announced.
- **Reduced motion:** a single fixed placeholder (today's text).

### B. Advisor changes

`siswaspec-advisor`, one PR, backward compatible.

1. **Step signals.**
   - Emit AG-UI `STEP_STARTED` and `STEP_FINISHED` events around each phase.
     `stepName` is one of `course_requirements`, `search_laptops` or `compose`.
   - `compose` starts when the model is called for the final reply.
   - Server tools (`get_course_requirements`, `search_laptops`) are not exposed
     otherwise; only the step name is sent, with no arguments or results.
2. **"Asking for…" signal.**
   - **A new client tool `ask_for`:** the model calls it in the same turn it
     asks the student for something. Its argument is
     `need: 'course' | 'budget' | 'both'`.
   - **It's emitted like the other client tools,** as `TOOL_CALL_*` with payload
     `{ "need": … }`.
   - **The tool result tells the model to continue** with its question. The
     model never sees chip text.
   - **Update the system prompt:** call `ask_for` whenever asking for course or
     budget.
   - **If the model doesn't call it,** no chips appear. That's an acceptable
     fallback, never an error.
3. **New count `followup_chip_click`.** Add it to `EVENTS` in `advisor/app.py`,
   with the phone/desktop split like the others, and add a row to the README's
   event table.
4. **Tests:**
   - the step events are emitted in order with the fake model
   - `ask_for` is emitted as a client tool and not shown as text
   - the new event name is accepted, and unknown ones are still rejected
   - an eval case: when course and budget are missing, the model calls
     `ask_for`

### C. Site-wide motion

Same rules and tokens. One shared set of CSS custom properties for duration and
easing (e.g. `--motion-fast`, `--motion-base`, `--ease-out`) so everything
feels like one system.

1. **Buttons:**
   - A marigold shimmer sweeps across the primary buttons ("Tanya", "Hantar",
     the shop buy links, Quick Match's main button) on hover and focus
     (desktop), and once when the button first appears (phone).
   - All buttons press down slightly on press (`transform: scale(0.97)`).
   - No looping shimmer.
2. **Dashboard numbers count up** from 0 to their value (about 0.8s, ease-out)
   the first time they come into view, once per page load. The final value is
   in the HTML from the start, so screen readers and no-JS users get the real
   number.
3. **Cards rise in on scroll:** fade plus about an 8px rise, staggered within a
   row. This covers Teroka review and model cards, the Leaderboard and the
   Dashboard tips. Once per element. Cards already on screen at load don't
   animate. A re-render (filters, sort) doesn't re-animate cards that were
   already visible.
4. **Card lift:**
   - Desktop: on hover, about a 2px rise and a slightly stronger shadow.
   - Phone (no hover): a press-down on tap instead.
5. **Tab cross-fade:**
   - When switching views (Dashboard → Teroka …), a short fade (about 0.2s)
     between them.
   - Focus handling and scroll position stay exactly as today.
   - Use the View Transitions API where supported, with a plain swap elsewhere.
6. **Quick Match results reveal one by one** (stagger about 100ms) when shown.

## User Stories

1. As a student waiting for the AI, I want to see what it's checking, so I know
   it's working and why it takes a moment.
2. As a student who just got three laptops, I want to compare them in one tap,
   so I can decide without typing.
3. As a student whose results are near my budget, I want to ask for cheaper or
   lighter options in one tap.
4. As a student the AI asked for my course, I want to tap my course instead of
   typing it.
5. As a first-time visitor, I want the hero to show me what to ask, so I don't
   have to think of a question.
6. As a student on a cheap Android phone, I want the site to stay smooth and not
   drain my battery.
7. As a student with "reduce motion" on, I want no movement at all, with
   everything still usable.
8. As a screen reader user, I want the AI's progress announced once per step,
   not a stream of noise.
9. As the site owner, I want to know whether follow-up chips are used, so I can
   tell whether they help.

## Delivery

Three draft PRs, each with a Netlify preview. None merges until the owner says
so, and nothing goes live before ~2026-12-18.

1. **Advisor:** step signals, `ask_for`, the `followup_chip_click` count. Tests
   and an eval case.
2. **Site, chat and hero** (A1–A4), stacked on #30 (`feat/mobile-teroka`).
3. **Site-wide motion** (C), stacked on PR 2.

Merge order: the advisor first (old sites ignore its new signals), then site PR
2, then PR 3. After each squash merge, rebase the next with
`git rebase --onto origin/main <old-base>`, as in the mobile round.

## Testing

- **Advisor:** pytest with the fake model, as in `tests/`. Assert on the events
  emitted, not on internals.
- **Site:** Playwright scripts in `tests/browser`, following the existing ones
  (`dash-charts.cjs`, `teroka-cards.cjs`). Mock the advisor stream with recorded
  AG-UI events. Cover:
  - Chips:
    - after `show_laptops` the three chips appear
    - "Bandingkan 3 ini" fills Bandingkan and switches tab without sending a
      message
    - an `ask_for` course or budget call shows the matching chips
    - tapping a chip sends its prompt and clears the chips
    - no chips after an error
    - a chip tap sends `followup_chip_click`
  - Orb: the label follows `STEP_STARTED`; the generic label shows with no
    steps; the orb is gone after `RUN_FINISHED`.
  - Border glow: animating on the idle hero; stopped on focus; paused when
    scrolled away; on the chat input only while working.
  - Placeholder: rotating while empty; stops on focus; the screen reader label
    is fixed.
  - **Reduced motion** (`page.emulateMedia({ reducedMotion: 'reduce' })`): no
    running animations (`document.getAnimations()` is empty, or all are
    finished) in the chat, hero and site-wide effects; numbers show final values
    at once.
  - Counters: the final value is in the DOM before any animation.
  - Tabs: focus and scroll unchanged after a switch.
  - The existing axe checks still pass, on desktop and at 360px.
- **By hand on the Netlify preview,** on a real phone: smoothness while
  scrolling Teroka, and the hero glow stops when scrolled away.

## Out of scope

- Product card redesign: Best match badge, sale price, Compare tick (after
  Lazada).
- AI-written chips.
- New chat features: attachments, voice, model picker, @mentions.
- Brand changes: colours, fonts.
- Changing the 3D laptop.

## Left to the builder

- Orb drawing method (CSS dots or a small canvas), within the motion rules.
- Exact easing curves, glow widths and opacities, within "calm with life".
- The extra rotating placeholder examples (Malay, short, in the style of the
  hero chips).
- Whether the orb goes inline or hides once text streams.
- Where the shared motion tokens live in `styles.css`.

Calls made while writing this spec, open to correction:

- **"Ada lebih murah?" is hidden** when any shown card is over budget.
- **"Bandingkan 3 ini" needs at least 2 laptops** shown.
- **When the AI asks for both course and budget,** the course chips show.
- **Chips aren't restored** with a saved chat.
- **The asking signal is a new client tool, `ask_for`,** which the model calls.
  This isn't guessed from the reply text. If the model forgets, no chips appear.
- **Step names** are `course_requirements`, `search_laptops` and `compose`.
- **The shimmer runs once on phone,** since phones have no hover.

## Open question

- **"Bandingkan 3 ini" when Bandingkan already holds laptops.** Bandingkan holds
  at most 3. Proposed: replace its contents with the 3 shown laptops, and show
  one toast, "Bandingkan kini menunjukkan 3 laptop ini", with a **Batal**
  (undo) button that restores the previous list. The alternative is adding only
  as many as fit, which leaves a mixed list and an "already full" toast.
