# Hero redesign

Status: approved 2026-12-04 (grilling Q1–Q24). Pilot round of the React +
Tailwind move (ADR 0012, amended).

## Why

The Dashboard opens with too much text and nothing that catches the eye. A new
visitor should know at a glance what to do: ask about a laptop for their
course. Inspiration: the 21st.dev "prompt bond" component, with a laptop theme.

## What the visitor sees (terms in `GLOSSARY.md`)

1. **Headline:** "Laptop untuk kursus anda." with "Tanya je." in the accent
   colour. No lede paragraph.
2. **Ask box:** large, centred, pill shaped. Placeholder "Kursus apa, bajet
   berapa?". It grows to 3 lines. The button says "Tanya".
3. **Example chips:** three on one line:
   - "Kejuruteraan, RM3000" → "Saya pelajar Kejuruteraan, bajet RM3000."
   - "Sains Komputer bawah RM2500" → "Saya pelajar Sains Komputer, bajet bawah RM2500."
   - "MacBook untuk Senibina?" → "Sesuai ke MacBook untuk pelajar Senibina?"
   A chip sends its full question at once.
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

## States

- **Full hero:** as above, on first load.
- **Compact hero**, after the first question (amended 2026-12-05, owner's
  prototype "unified hero to chat"): everything stays inside the same hero box.
  - On send, in one motion of about 650ms: the Headline, chips and Floaters
    fade out, then the Ask box slides to the top of the box and widens to its
    full width, with a thin divider under it.
  - The Answer appears under the Ask box, inside the box. The box keeps its
    border and background, and grows with the Answer; the page scrolls, there
    is no scroll area inside the box. The Ask box does not stick to the screen.
  - Only the latest turn shows; "Sebelum ini (n)" and "Mula semula" sit inside
    the box between the Ask box and the Answer.
  - The placeholder becomes "Tanya susulan…".
  - "Mula semula" plays the same motion in reverse and restores the full hero.
  - No motion for a visitor who comes back mid-conversation (they open
    straight in the Compact hero) or with reduced motion (an instant switch).
  - Phones behave the same, and keep the "Tanya lagi" pill.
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
  Ask box, and phones keep the "Tanya lagi" pill.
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

## Send button (2026-12-05)

The owner's decision, after the 21st.dev "flame button". The effect is
rebuilt on the existing button in CSS and a few lines of hero.js: no React
component, no lucide-react, so the Ask box still works before any island
loads.

- **Label:** "Tanya" with an arrow on desktop; on phones (≤640px) the arrow
  alone, still named "Tanya" for screen readers.
- **Size:** looks 40px (round on phones), but takes taps across 44px, the
  site's minimum: the amber is painted inside a 2px transparent border.
- **Colour:** stays amber like the site's other main buttons.
- **Effect:** on mouse hover a hot spot follows the pointer inside the button
  and flames flare at the nearer edge (none in the middle). On touch, a
  short flare on tap. None with reduced motion or while the button is
  disabled. It replaces the site's primary-button shimmer on this button.
- It only sends; it never opens a link (the original opened x.com).
- Only the Ask box's button (also in the Compact hero). Tests:
  `flame-send.cjs`.
