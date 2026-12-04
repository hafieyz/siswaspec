# Dashboard as the AI, and the Leaderboard on the Dashboard

Status: approved in a grilling session on 2026-12-04. Builds on the motion
round (`docs/specs/motion-round.md`, PRs #34 and #35).

## Problem Statement

Tanya SiswaSpecs lives in a chat panel that opens over the page. On phones it
covers the whole screen, so the student loses the site while talking to the
advisor, and the answer (laptop cards, compare, Quick Match) feels like it
happens somewhere else. There are five different buttons that open it.

The Dashboard also carries "Analisis Data Graduan": four bar charts (RAM,
Harga, Jenama, GPU) drawn from a small sample. They take a lot of room and
lead nowhere. Meanwhile the Leaderboard is a whole page and tab to maintain
for one table.

## Goal

- The Dashboard is where the AI answers. Ask in the hero box and the answer
  appears on the page, under the box. No chat window.
- The Leaderboard moves onto the Dashboard, in the place of the charts. The
  Leaderboard page and tab go away.
- More visits ask a question, and more of those reach laptop cards and Shopee
  clicks, especially on phones.

## Constraints

- Vanilla HTML/CSS/JS, no framework, as today.
- Nothing goes live before the motion round (after ~2026-12-18), and nothing
  touches production during the 2026-12-11 to 2026-12-18 phone vs desktop
  measurement.
- Every motion rule from the motion round still holds (reduced motion checked
  live, transform/opacity only, loops pause off screen).
- With the AI off or unreachable, the Dashboard looks exactly as it does today
  without AI.
- Each PR can be undone with one revert.

## Approaches considered

For where the answer goes:

1. **Answer area under the hero box (chosen).** Stats, Leaderboard and tips
   stay on the page, pushed down. Reuses everything the motion round built.
2. The page changes shape: the answer replaces the Dashboard content until
   "Kembali ke papan pemuka". Rejected: it hides the Dashboard's own content,
   which students also come for.
3. The AI also filters the Dashboard to the student's course and budget.
   Deferred to a later round. It needs a new advisor signal, and we want to see
   students use (1) first.

For the conversation: latest turn only (chosen), a full thread styled as page
blocks, or strictly one-shot. Rejected one-shot because it breaks the advisor's
"which course?" then "budget?" flow. Rejected the full thread because it turns
the Dashboard back into a chat log.

For the Leaderboard: compact (chosen) or the whole page moved as it is.
Compact because the Dashboard now also holds an answer area, and on phones the
full table plus the unranked list would make the page very long.

## Solution

### PR A: Leaderboard on the Dashboard

- **Charts removed.** Remove "Analisis Data Graduan" outright: the four
  charts, the sample-size line, the phone chart tabs, their code and their
  tests. They stay in git history.
- **New Leaderboard section.** In that place, a "Leaderboard Universiti"
  section (h2) containing:
  - the existing line saying it ranks contributor activity, not university
    quality
  - the "Bagaimana skor ini dikira" disclosure
  - the top-3 podium
  - the ranking table up to rank 10
  - the rest of the table and the "Belum disenaraikan" list under a
    "Lihat semua universiti" expander, closed by default
  - the existing "not enough universities qualify" note, when it applies
- **Dashboard order:** hero ask box → (answer area, PR B) → the three stats →
  Leaderboard → Freshman Survival Tips.
- **Leaderboard page removed.** Remove the page, the "Leaderboard" header tab,
  and the "Leaderboard universiti" item in the phone "Lagi" sheet.
- **Old links still work.** `#/leaderboard` opens the Dashboard and scrolls to
  the Leaderboard section; the URL becomes `#/dashboard`.

### PR B: Dashboard as the AI

**Answer area**
- Sits directly under the hero ask box. Empty and invisible until the first
  question.
- Shows the latest turn only:
  - the student's question as a small line
  - the thinking orb with the real step labels while the advisor works
  - the answer text
  - laptop cards
  - follow-up chips
- Earlier turns fold under "Sebelum ini (N)", which expands in place.
- "Mula semula" sits next to it and starts a new conversation (it replaces
  "Sembang baru").
- Laptop cards: up to 3 side by side on desktop, stacked on phones. Chips sit
  under the cards. "Bandingkan N ini" keeps its replace + Batal undo
  behaviour, and switches to Bandingkan (there is no panel to close any more).
- Course/budget quick-reply chips from `ask_for` show as today.

**Ask box**
- Stays where it is at the top of the Dashboard.
- After the first answer, its placeholder reads "Tanya susulan…".
- The busy glow moves onto the hero box while the AI works.
- The hero's rotating examples stay, for an empty conversation.
- On phones, once the student scrolls past the box, a small "Tanya lagi" pill
  appears above the bottom bar. It scrolls back to the box and focuses it.

**Chat panel removed**
- The panel, its input, its rotator and the floating "Tanya SiswaSpecs" button
  are removed.
- The header "Tanya AI" tab, the phone bottom bar's "Tanya AI", and Quick
  Match's "Tak pasti? Tanya AI" all go to the Dashboard and focus the ask box.
- An answer in progress keeps streaming if the student switches tab, and is
  there when they come back.

**Memory and URL**
- The conversation stays in sessionStorage exactly as today: it survives tab
  switches and reloads, and is cleared when the browser tab closes.
- Asking does not change the URL. Back moves between tabs as today and never
  steps through answers.

**Errors and limits**
- Failures and the daily limit show in the answer area in today's words, with
  "Cuba lagi".
- Whatever the student typed stays in the box.

**Screen readers and keyboard**
- The answer area announces once, when the answer is finished, not token by
  token.
- The step label is announced politely.
- Focus stays in the ask box after sending.

**Counting**
- Keep every existing event name so before/after numbers compare.
- Hero asks are already `hero_prompt`. Add `ask_from_nav` (header or bottom
  bar "Tanya AI") and `ask_from_quickmatch` ("Tak pasti? Tanya AI"), counted
  when the student sends their first question after arriving from that button.
- These two names must be added to the advisor's accepted `EVENTS` list: a
  one-line advisor PR, plus its test.

## User Stories

1. As a student on a phone, I want the answer to appear on the page I asked
   from, so that I don't lose the site behind a full-screen chat.
2. As a student, I want to see only the latest answer by default, so that the
   Dashboard stays a dashboard.
3. As a student, I want to look back at earlier turns, so that I can re-read
   what the advisor asked or suggested.
4. As a student, I want to start over in one tap, so that I can ask for a
   different course or budget.
5. As a student on desktop, I want the three suggested laptops side by side,
   so that I can compare them at a glance.
6. As a student, I want follow-up chips under the answer, so that I can keep
   going without typing.
7. As a student who tapped "Tanya AI" on another tab, I want to land in the
   ask box ready to type, so that the button does what it says.
8. As a student reading cards far down a phone screen, I want a quick way back
   to the box, so that I can ask a follow-up.
9. As a student who switched tab mid-answer, I want the answer to be there
   when I come back, so that nothing is lost.
10. As a student whose question failed, I want my text kept and a retry, so
    that I don't retype it.
11. As a screen reader user, I want one announcement when the answer is ready,
    so that I am not flooded while it streams.
12. As a visitor when the AI is off, I want the Dashboard as it was, so that
    nothing looks broken.
13. As a student, I want to see which universities contribute most on the
    Dashboard, so that I don't need a separate page.
14. As someone with an old `#/leaderboard` link, I want it to still show the
    leaderboard, so that shared links don't break.
15. As the owner, I want to know which button students ask from, so that I can
    judge the entry points.

## Delivery

Three PRs, none live before the motion round:

1. **Site PR A:** Leaderboard on the Dashboard, stacked on #35.
2. **Advisor PR:** add `ask_from_nav` and `ask_from_quickmatch` to `EVENTS`.
   Independent of the site, safe to deploy any time.
3. **Site PR B:** Dashboard as the AI, stacked on PR A.

After PR B goes live, compare 2 weeks after with the 2 weeks before:
`hero_prompt` + `ask_from_*` asks per visit, `chat_started`, card views,
`card_shopee_click`, split phone/desktop. If it does worse, revert PR B and the
panel is back.

## Testing

- Browser checks (Playwright, mocked advisor, like `tests/browser/*.cjs`).
  Test only what a student sees and does.
- **PR A:**
  - no charts and no chart tabs
  - the Leaderboard section in its place, in the stated order
  - top 3 plus ranks up to 10 visible
  - "Lihat semua universiti" reveals the rest and the unranked list
  - the not-a-quality-ranking line and the formula disclosure present
  - no Leaderboard tab or "Lagi" item
  - `#/leaderboard` lands on the Dashboard at the section
  - phone page length no worse than today
- **PR B:**
  - first answer appears under the box
  - only the latest turn is shown; "Sebelum ini (N)" expands; "Mula semula"
    clears
  - cards in a row at desktop width, stacked on phones
  - chips work, including Bandingkan with Batal
  - every "Tanya AI" lands focused in the box
  - streaming survives a tab switch
  - "Tanya lagi" pill on phones
  - errors keep the text
  - one live announcement at the end
  - AI off shows the old Dashboard
  - reduced motion
  - `ask_from_*` counted once per arrival
- Rewrite the existing checks that drive the panel (`motion-chat.cjs`,
  `bottom-nav.cjs`, `motion-hero.cjs`) for the Dashboard. Remove the chart
  checks in `dash-charts.cjs`.
- Run the whole browser suite and `node --test .github/scripts/*.test.mjs` on
  each PR.

## Out of scope

- The AI filtering the Dashboard (stats, Leaderboard, tips) to the student's
  course and budget: a later round.
- Any change to the advisor's answers, tools or prompts.
- Moving the charts elsewhere.
- A full conversation transcript view.

## Left to the builder

- Exact spacing, card widths and breakpoints, within the existing tokens.
- The expander's markup (`<details>` is fine).
- How the answer area is structured in code, as long as `advisor.js` keeps one
  render path for the conversation.
- The pill's threshold for "scrolled past the box".
