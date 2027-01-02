# Hero redesign

Status: approved 2026-12-04 (grilling Q1–Q24). Pilot round of the React +
Tailwind move (ADR 0012, amended).

## Why

The Dashboard opens with too much text and nothing that catches the eye. A new
visitor should know at a glance what to do: ask about a laptop for their
course. Inspiration: the 21st.dev "prompt bond" component, with a laptop theme.

## What the visitor sees (terms in `GLOSSARY.md`)

1. **Headline:** "Laptop yang ngam dengan course anda." with "Meh tanya." in (changed 2026-12-12 to "Laptop yang ngam dengan **kursus anda.**" with a hand-drawn underline, owner's Choice 2 mockup; the wave moved to "kursus anda.")
   the accent colour (amended 2026-12-06; it used to read "Laptop untuk kursus
   anda. Tanya je."). No lede paragraph: the **Review invite** above it is a
   link, not a lede (amended 2026-12-06, see "Review invite" below).
2. **Ask box:** large, centred, pill shaped. Placeholder "Kursus apa, bajet
   berapa?". It grows to 3 lines. The button says "Tanya".
3. **Example chips:** three on one line:
   - "Kejuruteraan, RM3000" → "Saya pelajar Kejuruteraan, bajet RM3000."
   - "Sains Komputer bawah RM2500" → "Saya pelajar Sains Komputer, bajet bawah RM2500."
   - "MacBook untuk Senibina?" → "Sesuai ke MacBook untuk pelajar Senibina?"
   A chip sends its full question at once. Chips are 44px tall at every
   width (audit 2026-12-12).
4. **Floaters:** small 3D pictures from Microsoft Fluent Emoji (MIT; licence
   in `assets/floaters/LICENSE.txt`): laptop, desktop computer, keyboard,
   mouse, a price tag (no amount), shopping bags and course icons (graduation
   cap, gear, set square, microscope). 10 on desktop and on phones, kept to
   the edges so they never cover the Headline or the Ask box. Phones put 5 in a
   band above the Headline and 5 in a mirrored band at the bottom of the hero
   (amended 2026-12-05; phones used to have only the top 5). On phones every
   picture keeps at least 20px inside the hero's border, and the drift is
   bigger and quicker so the movement shows on a small screen. Decorative only:
   `aria-hidden`, not clickable, not focusable.
   - They drift slowly and lean toward the pointer on desktop.
   - On send they fade out with the Headline and chips (amended 2026-12-05;
     they used to gather into the Ask box).
   - With reduced motion they stand still.
5. **Background:** a soft gradient that doesn't move, in light and dark.
6. **Size:** fills the screen under the header (above the bottom bar on
   phones), since Utama is the hero only (amended 2026-12-05; it used to take
   about 75% so the stats peeked out below).
7. **Removed:** the Quick Match link in the hero and the big 3D laptop picture.
   Delete `hero3d.js` and `assets/hero-laptop-{light,dark}.webp`. Keep
   `vendor/three-0.170.0.module.min.js`.

## Review invite

Approved 2026-12-06 (grill-with-docs Q1–Q9). There are no real **Reviews**
yet, so the Hero asks **Seniors** for them instead of claiming them.

- A small pill above the Headline: "Senior? Kongsi spec laptop anda" (owner, 2026-12-06; was "Senior? Kongsi
  laptop anda"), in the chips' style. No arrow (audit 2026-12-12: no arrow
  glued to link text). 44px tall on phones, like the chips. The whole pill is one link
  to Kongsi (`#/share`).
- A click counts `hero_review_click` (advisor event allowlist).
- Full Hero only, including when the advisor is down. Hidden in the Compact
  hero; it fades with the Headline on the switch.
- Hidden on a device once a Review was sent from it (a flag in localStorage,
  set after a successful Kongsi). If storage fails, it keeps showing.
- No Floater covers it, on desktop and on phones (checked at 360px and 390px).
- Once the **Review strip** shows, the pill reads "N senior dah kongsi.
  Anda?", where N is the number of Reviews with text.

## Review strip

Approved 2026-12-06 (grill-with-docs Q10–Q19). Built now, and shows by itself
once real **Reviews** come in.

- **When:** at least 6 Reviews with text, counted across all courses. Fewer:
  no strip, and the Hero looks as it does without one.
- **Which:** the 12 newest Reviews with text, any rating.
- **A card:** a circle with the name's first letter, as on Teroka's cards
  (owner, 2026-12-26; a letter, not a photo: we don't collect faces), the
  first name in bold, "UPTM, Bachelor of…" on one line (short university name,
  then the course), the laptop (brand and model),
  the stars (spoken as "N daripada 5 bintang"), and the Review cut to about 90
  characters with "…", at most 2 lines. On phones the course gets two lines
  and the stars sit beside the name. The brand is not said twice, and a model
  of "-" shows the brand alone (the card then searches for the brand).
- **Click:** a card opens that laptop's Reviews in Teroka (the search set to
  the model, the other filters cleared) and counts `hero_review_card_click`.
- **Motion:** it slides slowly, about 40s a loop, with a hidden copy of the
  cards so the loop has no jump. It pauses on hover, while a card has focus,
  with its pause button (needed on touch screens), and while it is off screen
  or the tab is hidden. With reduced motion it stands still, has no copy and
  no pause button, and scrolls sideways by hand.
- **Phones and tablets (audit 2027-01-02):** 85s a loop, as at 40s a card was
  whole for only 1.3 seconds. A finger on the row stops it, a swipe moves it
  either way without an edge, and it goes on 2 seconds after. The pause button
  sits above the row, beside the Review invite, so it covers no card.
- **Where:** under the Example chips, as wide as the Ask box on desktop and
  the hero's full width below 900px. Full Hero only: it fades with the
  Headline and is hidden in the Compact hero. Below 900px it takes the bottom
  5 Floaters' place; the top 5 stay.
- **Fit:** with the strip, the Hero's gaps are a little tighter, so Utama still
  fits a 1280x720 screen without scrolling. On phones it ends above the bottom
  bar (checked at 360x740, 390x780 and 390x844). On screens under 720px tall
  the gaps are smaller, so this also holds at 360x640 and 390x664; under 600px
  the mascot is smaller, without Floaters, and the name, course and laptop show.
- **Loading (speed audit 2026-12-18):** until the Reviews load, the Hero is
  laid out for the strip and keeps its space empty, so nothing jumps when the
  cards arrive (live, the late switch moved the hero up ~97px on phones). The
  space is given back only if there turns out to be no strip (fewer than 6
  Reviews with text, or the Reviews failed to load).

## States

- **Full hero:** as above, on first load.
- **Compact hero**, after the first question (amended 2026-12-05, owner's
  prototype "unified hero to chat"): everything stays inside the same hero box.
  - On send, in one motion of about 650ms: the Headline, chips and Floaters
    fade out, then the Ask box slides down to the bottom of the box and widens
    to its full width.
  - The Answer appears above the Ask box, inside the box. The box keeps its
    border and background, and grows with the Answer; the page scrolls, there
    is no scroll area inside the box. The Ask box sits at the bottom, like an
    AI chat (see "Answer screen" below, which replaced "Ask box at the top,
    does not stick").
  - The whole conversation shows as a Chat thread (amended 2026-12-06, see
    "Chat thread" below; it replaced "only the latest turn, with Sebelum ini").
  - The placeholder becomes "Tanya susulan…".
  - "Mula semula" plays the same motion in reverse and restores the full hero.
  - No motion for a visitor who comes back mid-conversation (they open
    straight in the Compact hero) or with reduced motion (an instant switch).
  - Phones behave the same. The "Tanya lagi" pill is gone: the Ask box is
    always on screen.
- **Advisor down** (not enabled or unreachable):
  - The Headline stays, with a big "Cuba Quick Match" button in place of the Ask box.
  - The Floaters stay.

## Build

- The Floaters are a React island, `hero-floaters`, that loads after the
  page has loaded. Its pictures are small WebP files (about 42 KB for all ten). No 3D libraries: three.js is not used.
- The Ask box and chips stay plain HTML in `index.html`, restyled, so asking
  works before any island JS loads.
- Islands JS stays within the 120 KB gzip budget. The Lighthouse mobile score
  stays at or above the baseline of 70. No CSP changes.
- Only the hero changes. Rollback is by reverting the PR, with no flags.

## Measurement

- The separate `hero_view` PRs (site and advisor) ship first.
- Record the baseline (questions per view, phone and desktop) around
  2026-12-11.
- Merge this redesign only after the baseline, and compare around 2026-12-18.

## Tests

Browser tests:
- Full hero layout and copy.
- A chip sends its full question.
- The Ask box grows to 3 lines.
- The Floaters are `aria-hidden` and can't be clicked or focused.
- The Floaters stand still with reduced motion.
- Compact hero after the first question, and "Mula semula" returns.
- A returning mid-conversation visitor gets the Compact hero.
- The advisor-down state.
- No horizontal scroll and everything fits on a phone.
- Light and dark.

Update the existing hero assertions (dash-hero, design-fixes, motion-site,
phone-split, dash-ai, motion-hero, real-data, shop-cards) to the new markup.

## Changes after the first preview (2026-12-05)

The owner found the drawn Floaters and the three.js models cheap-looking and
chose the Fluent Emoji 3D pictures from a mockup. No free premium RAM, CPU or
GPU pictures exist, so those were replaced by keyboard, mouse and desktop
computer. The price tag no longer names Shopee or Lazada. Without the 3D
models there is no three.js on desktop.

## Utama is the hero only (2026-12-05)

The owner's decision, after the unified hero-to-chat box shipped:

- **Utama** shows only the hero, filling the screen. After a question it is
  the Compact hero as above. No footer on Utama; the AI cards keep their own
  affiliate note ("Pautan afiliat …") and the "AI boleh silap" line.
- **Leaderboard page** (`#/leaderboard`), headed "Leaderboard": the stat
  cards and the "Berdasarkan n ulasan graduan · Kongsi ulasan anda" line,
  then Leaderboard Universiti, then Tip Pelajar Baharu. It keeps the footer.
  This brings back the page the Dashboard AI work retired, on purpose: with
  the hero alone on Utama the rest needed a home. Old `#/leaderboard` links,
  with anything after them, open it.
- **Navigation:** Leaderboard takes Tanya AI's place in the header (Utama,
  Teroka, Quick Match, Bandingkan, Leaderboard, Komuniti) and in the phones'
  bottom bar (Utama, Teroka, Leaderboard, Quick Match, Lagi). The other
  "Tanya AI tentang laptop …" links still open Utama with the cursor in the
  Ask box.
- **Measurement:** `ask_from_nav` stops firing from the header and bar
  (the links in Teroka still count it). `hero_view` is unchanged. Merge on or
  after 2026-12-12, once the 2026-12-11 baseline is recorded.
- Tests: `leaderboard-page.cjs`.

## Changing hint (2026-12-05)

The owner's decision, after the 21st.dev "placeholders and vanish input"
(Aceternity, MIT). Only the changing hint is taken: no vanish effect on send
(it would clash with the Compact slide), and the Example chips stay.

- The empty Ask box's hint changes every 3s: the current one slides up and
  fades, the next slides in from below (about 0.3s). The six, in order:
  "Kursus apa, bajet berapa?", "Perubatan, RM3000?", "Perlu GPU untuk
  Senibina?", "RAM berapa, Data Sains?", "Ringan untuk Perakaunan?",
  "Multimedia, RM2000?". None repeats a chip; each fits one line beside
  "Tanya" on a 360px phone (the drafts were shortened to fit).
- One round (about 18s), then it rests on "Kursus apa, bajet berapa?".
- It stops for good once the visitor types; it pauses while the tab is
  hidden; it never changes with reduced motion or in the Compact hero
  ("Tanya susulan…" stays).
- Tapping the hint only puts the cursor in the box.
- Screen readers keep the box's own placeholder, "Kursus apa, bajet
  berapa?"; the changing text is a visual layer, `aria-hidden`.
- Plain JS in hero.js (no framer-motion), so it works before any island loads.
- No new tracking event. Tests: `hero-hint.cjs`.

## Tanya button fixes (Hallmark audit, 2026-12-05)

The owner approved the fixes from a Hallmark audit of the button:

- **Disabled looks disabled**, site-wide for main and secondary buttons:
  dimmed to half, a not-allowed cursor, the native attribute; no hover,
  press or shimmer (gates 26b, 39a). Tanya is disabled when the advisor is
  limited, capped or unavailable.
- **A pill** that nests in the pill-shaped box (F15). Its own rules are
  scoped to `#hero-ask`, because the general button rules further down the
  stylesheet used to win (6px corners, 13px label).
- **As tall as one line of the text area**, so it sits centred (F12, 39a):
  47px on desktop, 44px on phones; never under 44px.
- **A 14px label** at every width.
- **One focus ring:** the box's ring shows only while the cursor is in the
  text area. Tests: `tanya-button.cjs`.

## Answer screen (2026-12-05)

(Parts changed on 2026-12-28: see "Chat page".)

The owner approved this after two grill rounds on the Compact hero. It
replaces "the Ask box at the top, does not stick".

- **The Ask box is at the bottom**, like an AI chat. It sticks to the bottom
  of the screen inside the hero box while the Answer runs past it, and rests
  at the end of the box when the Answer is short. It sits on a solid strip in
  the box's colour with a thin line above it (no divider under it). On phones
  it sits above the bottom bar; above the compare bar too while that is up
  (desktop as well).
- **Order inside the box**, top to bottom:
  1. "Anda: …" with "↻ Mula semula" on the right of the same row, on phones
     too. "Mula semula" is an outlined button, 44px tall.
     (Replaced 2026-12-12, owner's mockup: a chat header band across the top
     of the box, "✦ SiswaSpecs AI" on the left and a quiet "↻ Mula semula"
     on the right, no border or fill until hover or focus, 44px tall. It
     sticks under the site bar while the thread scrolls, and a new question
     scrolls to just below it.)
     (2026-12-12, owner's mascot package: the ✦ is replaced by the SiswaSpecs
     mascot, a 44px square inside the band. It looks down and types while an
     answer is worked out, talks while the words stream in, and otherwise
     blinks and follows the pointer; with reduced motion it holds one still
     pose. The ✦ shows until the mascot has loaded, and stays if it fails.
     Test: tests/browser/chat-avatar.cjs.)
  2. "Sebelum ini (n)". (Items 1 and 2 were replaced on 2026-12-06: see
     "Chat thread".)
  3. The Answer in the order the advisor streamed it: reply text and cards.
  4. When every card is over budget, one line above them, written by the site
     from the `show_laptops` payload (`budgetRm`, each card's `overBudget`):
     "Tiada dalam bajet RM 3,000. Ini yang paling hampir:". The amount uses
     the cards' price format.
  5. The cards and their affiliate note.
  6. The follow-up chips.
  7. The disclaimer: just "AI boleh silap." when the turn has cards (their
     note already says to check the shop); the full sentence otherwise.
  8. The status line (thinking, limited, capped, unavailable), directly above
     the Ask box.
  9. The Ask box.
  The headline stays first in the page for screen readers, and the Answer
  comes before the Ask box in reading order too.
- **"Tanya lagi" is removed** (the pill and its code).
- **Motion:** on the first question the Ask box slides down (the same
  ~650ms motion); "Mula semula" plays it in reverse. No motion with reduced
  motion or for a returning visitor.
- **Follow-ups scroll once** (instantly, with no scroll anchoring on Utama
  while the Answer shows, so the page never moves with the stream), so the
  new question is at the top of the
  screen under the header. The streaming text is not followed.
- **Shop link:** the card's grey "Shopee" line reads "Lihat di Shopee" with a
  line icon (or Lazada; the "↗" glyph went on 2026-12-06), underlined in the
  accent colour. The whole card header stays the
  link.
- **Reply width:** reply text is at most 65 characters wide. The cards keep
  their own layout.
- **Phones while typing:** the bottom bar hides while the Ask box has focus,
  and the Ask box drops to the edge. The bar comes back 300ms after the box
  loses focus, so a tap on a chip right above the box is not moved mid-tap.
- **Cursor after an answer:** back in the Ask box on desktop, never on phones
  (it would open the keyboard over the Answer). It is never taken from
  another field or link the student moved to.
- Tests: `answer-screen.cjs`; `dash-hero.cjs`, `dash-ai.cjs`,
  `bottom-nav.cjs` and `shop-cards.cjs` updated.

### Centred column (2026-12-06)

(Parts changed on 2026-12-28: see "Chat page".)

The owner approved this after a grill round, because the Answer sat on the
left of a wide box with an empty right side.

- On desktop the Answer is one column up to 720px wide, centred in the box,
  with the spare room split evenly. The Chat thread (questions, replies,
  cards), chips, disclaimer and status line all sit in it. "Mula semula" is at
  the column's right edge. Reply text keeps its 65-character cap.
- The Ask box strip stays the full width of the box; the Ask box inside it
  lines up with the column.
- Cards go two per row: one card is half the column, on the left; two sit
  side by side; a third wraps below on the left. (Before, one card was
  squeezed to a third of the width, because the full-width notes kept the
  grid's empty columns open.) The over-budget line and the affiliate note
  span the column.
- A box narrower than the column keeps its usual padding. Phones are
  unchanged: cards stay stacked.
- Tests: `answer-screen.cjs`.

## Chat thread (2026-12-06)

(Parts changed on 2026-12-28: see "Chat page".)

The owner approved this after two grill rounds, because showing only the
latest turn behind "Sebelum ini (n)" did not feel like an AI chat. It
replaces "Sebelum ini" and the single "Anda:" row in the Answer screen above.

- **Every turn stays on the page**, oldest first, in full. Earlier cards keep
  working: the shop link, Kenapa ini?, Bandingkan and WhatsApp. "Sebelum ini"
  is gone.
- **The question is a bubble on the right**, in a slightly lighter shade,
  with no visible label. Screen readers hear "Anda:" from hidden text.
- **"Mula semula" sits once, at the top right of the thread**, and scrolls
  away with it.
- **Per turn:** each turn keeps its own over-budget line and affiliate note
  (its own price date). **Once, after the latest Answer:** the follow-up
  chips and the disclaimer. The status line and the Ask box stay at the
  bottom.
- **Scrolling:** sending puts the new question near the top of the screen
  and does not follow the stream. The latest turn is given enough height for
  that even while its Answer is short, like an AI chat. Coming back mid
  conversation (a reload, or back to Utama from another page) opens on the
  latest question; with one turn the page opens at the top as before.
  Reduced motion: the same jump (it was never smooth). No "jump to latest"
  button.
- **"Mula semula"** clears the chat in one tap, with the same reverse motion.
  (Owner, 2026-12-08: the toast now reads "Sedia untuk soalan baharu" with an outlined **Kembali ke perbualan** button, for 8 seconds.) A toast "Perbualan dipadam" offers **Buat asal** for about 6 seconds; it
  brings the whole thread back at once (no hero motion), stored as before. A
  new question retires it.
- **Built by the site:** each turn is rebuilt only when it changes, so an open
  "Kenapa ini?" in an earlier turn stays open; each turn's cards get their
  own element ids. Conversations saved before this change open as a thread.

### Answer card buttons (2026-12-06)

- **Kenapa ini?** is an outlined button like the others, with a chevron that
  turns when the breakdown is open (and the pressed look while open).
- **Kenapa ini?, Bandingkan and WhatsApp** are three equal buttons in one
  row (Quick Match's card has the first two). "+ Bandingkan" becomes
  "Bandingkan" with a line icon.
- **Narrow cards** (phones, and two cards per row on a tablet) read
  "Kenapa?", at 13px with tighter spacing; there Bandingkan drops its icon
  (no room). The labels follow the card's width, not the screen's. Phones:
  44px tall.
- **Shop line:** "Lihat di Shopee" (or Lazada) with a line icon, not a "↗"
  glyph (Hallmark: no symbol glyphs as icons).
- Tests: `chat-thread.cjs`; `answer-screen.cjs`, `dash-ai.cjs` and
  `shop-cards.cjs` updated.

## Chat page (2026-12-28)

The owner approved this from an interactive mockup, after a design critique of
the live page. The laptop cards, comparison, shops and "Pengalaman pelajar"
are unchanged. Where it differs from "Answer screen", "Centred column" and
"Chat thread" above, this section wins.

- **The box fills the screen from the first question**, so the Ask box stays
  where it is. (It used to jump about 490px when the first answer came.)
- **What belongs to a question stays right under it.** "Sedang berfikir…" and
  its steps, an error with "Cuba lagi", the follow-up chips and then the
  disclaimer follow the question or answer directly; the spare room that lets
  a new question reach the top of the screen is below all of them. (They used
  to sit at the bottom, up to 595px away.) Order in the page: thread, chips,
  disclaimer, status line, Ask box.
- **The disclaimer shows once there is an answer**, at 13px: not while one is
  coming, and not under one the student stopped.
- **One mascot, beside the newest answer** (66px, left of the column) when the
  box is 880px or wider; it types there while thinking, so the dots are not
  shown. Narrower, it stays in the chat header at 44px and the dots show. The
  same island moves between the two places.
- **A student icon beside each question**, right of the column, on the same
  wide screens only (the owner asked for it after the mockup).
- **"Chat baharu" with a plus replaces "↻ Mula semula"**: outlined, a pill,
  ending where the column does; "SiswaSpecs AI" starts where the column does.
  On a box of 320px or less only the plus shows. What it does is unchanged:
  one tap clears, with "Kembali ke perbualan" for 8 seconds.
- **"Tanya" becomes "Berhenti" while an answer is coming** (outlined, a small
  square). It ends the request, keeps the words already written, adds "Anda
  hentikan jawapan ini." and one "Cuba lagi" chip, which asks the same question
  again in its place. Laptops still waiting for the reply never show. A
  stopped answer is never sent back to the AI. Enter never stops an answer
  (the typed text stays), and neither does the second tap of a double tap.
- **The answer is in full ink at 16px**, and a price like "RM 3,000" never
  splits over two lines.
- **Motion, once:** a new question and "Sedang berfikir…" rise into place, and
  the mascot pops in beside the new answer. Nothing moves with reduced motion.
- Tests: `chat-page.cjs`; `answer-screen.cjs`, `chat-avatar.cjs`,
  `motion-chat.cjs` and `tanya-decision-flow.cjs` updated.

## Headline wave (2026-12-06)
Owner's request: "Meh tanya." animates like the 21st.dev TextMotion demo.
Built in CSS, not with the component: the component needs framer-motion
(about 30 to 40 KB of the 120 KB islands budget) and would only run after
islands load, so the Headline would show, vanish and wave in late.

- Each letter of "Meh tanya." is its own span. The letters show at rest
  first. About 3 s after opening, and only once the page and its fonts have
  loaded, a ripple runs through them once: each letter hops up, tilts and
  settles back. 700 ms per letter, 60 ms between letters, about 1.2 s in all.
- Why the wait: a first version played straight away (from 150 ms). On a slow
  phone that was while the hero was still settling and while the web font
  swapped in, so it looked jerky (owner: "not smooth"; then "add delay 3
  second"). `hero.js` `initWave()` adds `.is-waving` to start it.
- Only position, turn and size animate; the letters are never hidden. A
  fade-in from invisible was tried first: Chrome then counts the Headline as
  painted only when the last letter appears, which added about 1.3 s to LCP
  and failed the Lighthouse gate (64 against 65).
- Plays once; it does not repeat.
- Reduced motion: no animation, the text is simply there.
- Screen readers: the letters are `aria-hidden`; the Headline's `aria-label`
  carries the whole sentence.
- Tests: `tests/browser/hero-wave.cjs`.

## Hero mascot (2026-12-12)

Owner's hero mockup (SiswaSpecs-Offline), agreed in a grilling round on
2026-12-12. It replaces parts of "What the visitor sees" and "Review invite".

- **Mascot scene** above the Headline: the SiswaSpecs mascot with faint
  orbit lines, a warm glow and a speech bubble; a dotted texture behind the
  full hero fades out toward the bottom. All decoration (aria-hidden), in
  both themes, in the site's fonts.
- **3D look (owner, 2026-12-28):** the pictures now come from a 3D model,
  see `docs/specs/mascot-3d.md`. The fur notes further down are about the
  pictures before that.
- **Loading:** first paint is a 13 KB still picture
  (`assets/brand/siswa-mascot-still.webp`). The hero-mascot island loads
  after the page and swaps in the animation from the sheet the chat header
  mascot uses (`assets/brand/siswa-mascot.webp`), so it loads once.
- **Bubble** reacts only to the student, never on a timer:
  "Hai, saya SiswaSpecs!"; on focus of the empty Ask box "Bajet anda
  berapa?" (then back to the greeting); while typing "Saya dengar…";
  cleared, the greeting; on send "Sekejap, saya semak…" (thinking). Hidden
  from screen readers: the Ask box and the status line say all of it.
- **Clicking the mascot:** desktop puts the cursor in the Ask box; phones
  (no hover) only change the bubble to "Anda ambil kursus apa?", so the
  keyboard never pops up unasked.
- **Floaters** stay decoration. Desktop has 4 around the mascot (see the
  two-column section below);
  phones have 4 beside the mascot (no band below the chips; the
  graduation cap is left out, the mascot wears one). With the Review strip,
  phones keep the top 2.
- **Review invite** moves under the chips as a quiet link: a cap icon,
  "Senior?" and "Kongsi spec laptop anda" in the accent colour, 44px tall.
  With the strip it reads "15 senior dah kongsi. **Anda?**".
- **Compact hero:** the scene fades out with the Headline; the chat header
  mascot takes over. "Mula semula" brings it back, greeting.
- **Fit:** the scene is 24svh (150 to 280px) on desktop and 200px below
  900px; with the Review strip it shrinks (80 to 170px; 120px on phones) so
  Utama still fits a 1280x720 screen and a 360x740 phone.
- Reduced motion: one still pose.
- **Ping-pong loop (owner, 2026-12-13):** each mood plays its 60 frames
  forward and then back, slowing at each turn, at the natural 20 fps (about
  6 s there and back), instead of fading from the last frame to the first.
  Tests: `src/lib/siswa-motion.test.ts`.
- **Smoothed fur (owner, 2026-12-13):** the AI-upscaled desktop sheet had
  grain, and its fur shimmered because each frame was upscaled on its own.
  Both sheets (desktop 384px and phone/chat 192px) are now smoothed with
  OpenCV non-local means over each frame and its two neighbours in the same
  mood (the turn frames use their one neighbour twice): desktop strength 7,
  phone 6. Fur shimmer drops from 3.55 to 0.94 (desktop) and 3.03 to 1.35
  (phone); sizes 2.4 MB and 0.6 MB, as before. Tests:
  `scripts/mascot-sheets.test.mjs` (frame grid and size limits).
- Tests: `tests/browser/hero-mascot.cjs`, `src/islands/hero-mascot/mascotLine.test.ts`.

### Desktop: two columns and the course + budget form (2026-12-12)

Owner's Choice 2 mockup, agreed in a grilling session the same day. Phones
(below 900px) keep the layout above, unchanged.

- **Layout (900px and wider, full hero):** two columns. Left: the Headline
  (same text and wave), an intro line ("Pilih kursus dan tetapkan bajet. Saya
  bantu cari laptop yang sesuai untuk tugasan anda."), the form, the Senior
  link and the Review strip. Right: the mascot scene (tilted orbit lines,
  glow, bubble above the head) and 4 decorative Floaters around it. Site
  fonts stay.
- **Form:** Kursus (the site's 8 course categories, plus "Lain-lain") and a
  typed budget (RM prefix, numeric keypad, digits only with commas, RM1,000
  to RM10,000). "Cari laptop" sends "Kejuruteraan, bajet RM3,000" (English:
  "Engineering, budget RM3,000") to the advisor as the student's question,
  counted like a chip (hero_prompt).
- **Empty or out-of-range field:** nothing is sent; the cursor goes to the
  first such field, one message under the form says what is missing
  (aria-live, linked with aria-describedby, aria-invalid on the field) and
  the mascot asks for it.
- **Tanya AI:** the switch beside "Cari laptop" swaps in the Ask box with
  its chips; "Pilih kursus" goes back. "Lain-lain" also switches. Every
  return to the full hero (a visit, "Mula semula") starts on the form.
- **Bubble (desktop extras):** course picked: "Bajet anda berapa?", or "Jom
  cari laptop!" when the budget is already there; leaving the budget: "RM3,000,
  ngam!". No idle timer, hidden from screen readers.
- **Clicking the mascot (desktop):** the cursor goes to the first empty
  field, then to "Cari laptop", and the bubble asks for it; in Tanya AI mode,
  the Ask box as before.
- **Compact:** unchanged; the two columns fold into the Compact chat.
- **Advisor down or out of messages:** the form stays and "Tanya AI" goes;
  "Cari laptop" opens Quick Match on its last step (Keutamaan) with the course
  and budget filled in (the results need a priority). "Lain-lain" opens it at
  the course step with the budget set. Phones keep "Cuba Quick Match".
- **Fit:** Utama fits 1366x800 and 1280x720 without scrolling. With the
  Review strip on a screen 860px tall or less, the intro line is left out (the
  field labels say the same) and the gaps tighten.
- Tests: `tests/browser/hero-finder.cjs`; the shared helper
  (`motion-chat.cjs`) opens desktop pages in Tanya AI mode unless a test asks
  for the form.
- **Tanya AI first (owner, 2026-12-12):** desktop opens on the Ask box and
  chips, like phones, with a "Pilih kursus" link that swaps in the course +
  budget form (focus on the course). "Mula semula" and coming back from the
  Compact chat always return to the Ask box. With the advisor down, or out of
  messages (limited or capped, even before the first question), the form
  shows instead and the Tanya AI switches go; "Mula semula" then comes back to
  the form. With the advisor down after the first paint, the headline moves
  only by the Ask box/form swap (page-speed.cjs checks the exact place).
- **Out of messages on phones (owner, 2026-12-12):** before the first
  question, phones show "Cuba Quick Match" where the Ask box was, with one
  line under it: "Had harian AI telah dicapai. Cuba lagi esok." (as when the
  advisor is down). Mid-conversation the answer area says it, as before.
- **Bubble clear of the cap on phones (owner, 2026-12-12):** the bubble sits
  just above the mascot's box, never over its graduation cap or face; on
  phones shorter than ~780px with the Review strip there is no room for it
  inside the hero card, so it waits. The page putting the cursor back in the
  Ask box (after an answer, "Mula semula") doesn't make the mascot ask the
  budget; only the student's own tap or click does.
- **Form removed (owner, 2026-12-13):** the course + budget form, its intro
  line and the "Pilih kursus" / "Tanya AI" switches are gone; this replaces
  the form, Tanya AI and desktop-extras bullets above. Desktop keeps the two
  columns with the Ask box and chips on the left. With the advisor down or
  out of messages, desktop shows "Cuba Quick Match" where the Ask box was,
  like phones, lined up with the Headline, with the same one-line note.
  Clicking the mascot on desktop puts the cursor in the Ask box. Tests:
  `tests/browser/hero-entry.cjs` (replaces hero-finder.cjs).
