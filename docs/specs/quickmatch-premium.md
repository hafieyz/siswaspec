# Quick Match: premium redesign

Status: agreed with the owner on 2026-12-09, from a grilling round and a clickable mock
(private artifact "Quick Match mock"). The mock is the visual reference.

## Why

Quick Match worked, but it looked plain next to the rest of the site: text-only
buttons, a bare slider, and a small text step list. The owner asked for it to feel
premium without leaving the site's paper and marigold style, and without
breaking the audit gates (ADR 0013, 0017, the a11y and speed audits).

## What it looks like

- **Scope**: all three steps and the results screen, in one PR.
- **Style**: quiet premium. Paper, ink, a marigold fill for what you chose,
  1px rules. No glows, gradients, glass or animated borders.
- **Phones first**: two course cards per row, 44px targets, then three per row
  from 640px.
- **Step indicator**: three thin tracks above the labels. The current step's
  track is half filled with marigold, done steps are full and their number
  becomes a tick. Labels stay "Kursus · Bajet · Keutamaan".
- **Step 1, Kursus**: one card per course: a line icon, the name in bold, two
  typical programs below in small muted text (separate spans, no " · " joins,
  per the Hallmark audit), and a round tick in the corner.
  Picking one gives a marigold edge and wash, draws the tick, then moves on.
  The last card is a dashed **SiswaSpecs AI** card ("Tak pasti? Tanya dan kami
  bantu pilih.") that opens the chat, as the old "Tak pasti? Tanya AI" link did.
- **Step 2, Bajet**: the amount large in the middle (RM + digits that roll on
  change), "had atas" under it, then − / slider / + in one row (each button
  RM100), RM1,000 and RM10,000 under the ends, and chips RM2k · RM3k · RM4k ·
  RM5k · RM7k+. "RM7k+" sets RM7,000. The chip matching the value is pressed.
  Kembali and Seterusnya sit under a rule.
- **Step 3, Keutamaan**: two large one-tap cards, "Prestasi Maksimum" (zap icon,
  "Untuk render, CAD, video. Perlu GPU.") and "Seimbang" (scale icon, "Untuk
  kerja harian, tahan bateri lebih lama."). A tap runs the match at once.
- **Results**: a row of chips summing up the three answers. Review cards keep
  everything they show today but swap the score pill for a meter: the tier word
  and "N/100" over a thin bar filled to the score, green at 70+, marigold at
  45+, red below. A laptop with less RAM or storage than the course needs is
  "Sebahagian sesuai" at most, whatever its score (owner, 2026-12-26). Three cards share one row from 900px. Shop listing cards come from the chat's shared card
  (advisor.buildCard) and only get Quick Match-scoped spacing; the card itself
  does not change, so the chat does not change.

## Motion

- Changing step: the new step slides in from the side you are going (forward
  from the right, Kembali from the left) with a fade, about 300ms, and the
  panel's height eases from the old step's height to the new one.
- Picking a card: soft press, marigold edge, the tick draws (about 300ms), then
  the step changes after 280ms so the pick is seen.
- Results: cards stagger in (Motion.stagger, as today) and each meter fills
  from 0 to its score.
- The amount's digits roll (transform only).
- Reduced motion (OS setting, checked live): no slide, no height ease, no
  roll, no fill, no delay before moving on. Only a short fade remains.

**Owner's rule, and the one exception.** motion.js animates only transform and
opacity. The panel height ease animates layout. It is one element, 300ms, off
under reduced motion. Claude's call, recommended to the owner (option a); the
owner can drop it, in which case the panel just snaps to the new height.

## What must not change

- IDs and hooks the tests and analytics use: `#qm-step-1..3`, `#qm-results`,
  `#qm-results-grid`, `#qm-results-heading`, `#qm-budget-note`,
  `#qm-budget-slider`, `#qm-budget-val`, `#qm-formula-body`, `details.qm-formula`,
  `#step-N-ind` with `aria-current="step"`, `data-act` qm-cat / qm-prio /
  qm-next / qm-prev / qm-reset / qm-budget, `.qm-source`, `.qm-caveat`,
  `[data-act="ai-open"][data-source="quickmatch"]`, `#qm-step-2 .btn-primary`
  and `.btn-secondary`.
- Scoring, the review/listing decision, the `/match` call, events
  (`quickmatch_completed`, `quickmatch_<shop>_click`, `ask_from_quickmatch`).
- focusQmStep: focus goes to each step's heading.

## Gates

- axe finds nothing on every step and the results, light and dark, 390 and 1280.
- Keyboard: every card is a button with `aria-pressed`; the slider keeps native
  keys and says "RM4,000" via `aria-valuetext`.
- No new JS dependency, no island; islands budget unchanged (≤120 KB gzip).
- Strict CSP: no inline script, icons built with `createElementNS`.
- Icons are redrawn in the site's line-icon set (`app.LINE_ICONS`) after Lucide
  (ISC); credited in THIRD_PARTY.md with the 21st.dev designs it follows.
- Lighthouse mobile median stays at or above the floor (70).
- All existing browser tests pass, plus `tests/browser/quickmatch-premium.cjs`.
