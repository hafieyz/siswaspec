# Mobile round: SiswaSpecs on a phone

Status: approved 2026-12-03. Follows `docs/specs/ui-ux-redesign.md`, whose four
phases are all live.

## Problem Statement

Most students will open SiswaSpecs on a phone. On a 360px-wide screen (a common
Android width in Malaysia), the site works but makes them dig:

- **Every page is behind the ☰ menu**, including Tanya AI and Quick Match, the two
  ways to get an answer. The only shortcut is the round chat button.
- **Pages are long.**
  - Dashboard: about 5 screens.
  - Teroka reviews: 10 screens for 15 reviews (each card is nearly a screen).
  - Cari Model: 36 screens for the first 60 listings even with photos
    blocked. With photos, each card is more than a screen tall: a full-width
    square photo, a long Shopee title and a full-width button.
- **The 3D laptop** fills most of a screen on the Dashboard between the hero and
  the stats, although it was meant as a desktop feature.
- **Things are cut off.** The hero example chips run off the right edge with no
  sign they scroll. Teroka's third tab reads "Cari Mo…".
- **Things are small to tap or read.**
  - Inputs and buttons: 35px tall.
  - "Berguna": 22px. "👍 Helpful": 29px. The Bandingkan checkbox: 13px.
  - Many labels are 12px.
- **Nothing measures phone use.** The anonymous daily event counts don't say
  whether a visitor was on a phone, so there's no way to tell whether this work
  helps.

## Goal

A student on a phone reaches "three laptops for my course" without opening a
menu or scrolling past content they don't need.

- **Goals:**
  - Tanya AI and Quick Match are one tap away on every page.
  - The Dashboard and Teroka are much shorter.
  - Nothing is too small to tap or read.
  - We can measure phone use, before and after.
- **Non-goals:**
  - a separate mobile site or app
  - changes to desktop layouts
  - reworking pages Phase 3 already rebuilt for phones (Quick Match, Kongsi,
    the Teroka filter sheet, the Leaderboard) beyond the site-wide size fixes
- **Anti-goals (failure even if it "works"):**
  - Anything that adds sideways scrolling to a page.
  - Hiding content students need. Shortening must always leave the full text
    or chart one tap away.
  - A bar that moves while scrolling and causes mis-taps.
  - Tracking that identifies anyone.

## Constraints

- **Stack:** plain HTML/CSS/JS, no build step, deployed on Netlify. The UI
  language is Bahasa Melayu.
- **Phone layout** applies at **640px wide or less**, the breakpoint Phase 3
  already uses (`SHEET_QUERY` in `app.js`).
- **Sizes:**
  - Design for **360px**, check at **390px** (iPhone 13/14).
  - At **320px** nothing may break or scroll sideways; it doesn't need to look
    polished.
- **Light and dark** both have to work. Colours come from the existing tokens.
- **Measurement stays anonymous:** daily totals per event in the advisor's
  existing `advisor_counters` table. No cookies, IDs, IPs or user agents.

## Approaches considered

Getting around on phones was the one choice with real alternatives:

| Approach | Trade-off | Decision |
|---|---|---|
| **(a) A fixed bottom bar** with 5 items, Tanya AI in the centre | Costs about 56px of screen; familiar from Shopee and other local apps; puts the AI one tap away everywhere | **Chosen** |
| (b) Keep ☰, add Tanya AI and Quick Match buttons to the header | Smaller change, but the header gets crowded at 360px | Rejected |
| (c) Leave it as it is and rely on the round chat button | No work; Quick Match stays buried | Rejected |

Everything else had one sensible way and is decided below.

## Solution

### Getting around (phones only)

**Bottom bar.** A bar is fixed to the bottom of the screen with five items, each
an icon with a label that is always shown:

| Utama | Teroka | **Tanya AI** | Quick Match | Lagi |
|---|---|---|---|---|

- **Utama, Teroka, Quick Match:** switch tabs the same way the current nav does.
- **Tanya AI:**
  - sits in the centre and is visually highlighted
  - opens the existing chat panel, which is already full screen on phones; it
    is not a separate page, so the conversation carries on wherever you are
  - shows as active while the panel is open
  - when the AI is off (`advisor.enabled()` false), it is hidden and the other
    four items share the width
- **Lagi:** opens a bottom sheet (below).
- **When it shows:** always visible, except while the chat panel or any bottom
  sheet (Teroka filters, "Lagi") is open. It never hides or moves on scroll.
- **Current page:** marked with `aria-current="page"`.
- **iPhone home bar:** extra bottom padding, using
  `env(safe-area-inset-bottom)`.
- **Page padding:** page content gets enough bottom padding to scroll clear of
  the bar.

**"Lagi" sheet.** It reuses the bottom-sheet component built for the Teroka
filters, so it gets the same behaviour: a modal dialog with a focus trap that
closes on Escape, a backdrop tap or a swipe down. It contains:

- **Bandingkan,** with the number of laptops picked, if any
- **Kongsi, Q&A, Leaderboard**
- **the light/dark switch**

Choosing a page closes the sheet and switches tab.

**Header on phones.** Just the logo. The ☰ button and its menu go away on phones,
and the theme switch moves into "Lagi". Desktop keeps today's header.

**Round chat button.** Hidden on phones; the bar replaces it. Desktop keeps it.

**Compare bar.** The "Senarai pilihan" bar (`#shortlist-bar`), which appears
once a laptop is ticked for Bandingkan, sits directly above the bottom bar on
phones as one compact row: `2 dipilih · [Bandingkan →] [share] [✕]`. It keeps
all three of today's actions: **Bandingkan**, **Kongsi pautan** (as a share
icon button) and **Kosongkan** (as an ✕ icon button). Each is at least 44px,
and the icon buttons have accessible names. At 320px the label shortens to the
number alone. It still only appears when something is ticked.

### Dashboard (phones only)

1. **3D laptop** (`#hero-visual`): hidden below 640px. On phones it is not
   initialised at all, to save the download and rendering work. The stats strip
   moves up into the first screen.
2. **Hero chips** (`.hero-chips`): stay one row that scrolls sideways, with:
   - a fade at the right edge, so it's clear there's more
   - scroll snapping, so chips stop neatly
   - side padding, so the first and last chips aren't cut against the screen
     edge
3. **Graduate-data charts** (`#analytics-container`, 4 charts: RAM, price range,
   brand, GPU): become one card with four tabs, **RAM · Harga · Jenama · GPU**,
   showing one chart at a time.
   - The tabs use the standard tab pattern: `role="tablist"`, arrow keys move
     between tabs.
   - The sample-size note (`#analytics-basis`) stays above the card.
4. **Freshman Survival Tips** (6 cards): each shows only its title. Tapping it
   opens the body in place, using `<details>`/`<summary>` or an equivalent
   control with `aria-expanded`.

Target: the Dashboard shrinks from about 5 screens to about 2.

### Teroka (all three sub-pages; phones only unless stated)

1. **Tabs:** three equal-width buttons named **Ulasan · Kedai · Model**. They fit
   at 320px without scrolling. The headings inside each sub-page keep their full
   names.
2. **Review cards (Ulasan):**
   - **Specs on one line**, as short labels: `Apple M2 Pro · Integrated · 16GB ·
     512GB`. They replace the CPU / GPU / RAM-and-storage lines.
   - **Review quote** cut to 2 lines (CSS line clamp), with a **"Baca lagi"**
     button that expands the full text in place. The button is shown only when
     the text is actually cut off. It has `aria-expanded`, and its label
     becomes "Tutup" when expanded.
   - Target: each card is about half its current height.
3. **Shopee listings (Model): compact rows** instead of big cards. Today each
   card (`.model-card`) is already a whole-card link to Shopee. Its parts are:
   - a full-width square photo
   - the tidied Shopee title
   - price, rating and seller
   - a full-width "Lihat di Shopee" label

   That makes each card more than a screen tall on a phone once the photo
   loads. Each row will instead have:
   - **A small photo** on the left, about 72px, from the existing
     `modelImageUrl(imageHash)`.
     - If the photo fails, the row keeps its layout and shows the chat cards'
       neat placeholder, instead of removing the photo and collapsing.
   - **The clean name** (`displayName` from `data/model-specs.json`) when spec
     extraction found one; otherwise today's tidied title, cut to 2 lines.
     - The site doesn't load `model-specs.json` yet. It is about 90KB, so it is
       loaded the first time the Model tab opens, not on page load.
     - Until it arrives, or if it fails, rows use the tidied title.
   - **Price, rating and number sold** on one line.
   - **Shop name** on its own small line (13px), because it is a trust signal
     ("MSI Official Store").
   - **`specNote`** (e.g. "SSD 512GB · i7-10750") only when there is no clean
     name, since the two mostly overlap. *(Builder's call.)*
   - These extra lines make rows slightly taller, so the target becomes about 4
     rows per screen.
   - **The whole row stays the Shopee link,** as today. The full-width "Lihat di
     Shopee" label is replaced by a small "Shopee ↗" cue.
     - The full Shopee title stays reachable through the link's `title` and
       accessible name, as today.
     - Search still matches the raw title.
     - Clicks are counted as a new event, `listing_shopee_click` (see
       Measuring). Nothing counts them today.
4. **Kedai** gets only the site-wide size fixes.

### Every page: touch and text sizes (phones)

- **Tap targets:** everything tappable is at least **44px** tall (and wide, for
  icon buttons). This includes inputs, selects, buttons, "Berguna", "👍 Helpful",
  "Baca lagi" and the step and nav controls.
- **Bandingkan checkbox:** the whole label becomes the tap target, so the box
  itself can stay small.
- **Text:** body text at least **14px**. Small labels (sample counts like "n=5",
  shop and university names, dates) at least **13px**.

### Measuring phone use

- **Events:** the site sends a phone flag with each event (`window.matchMedia(
  '(max-width: 640px)')` at send time). The advisor stores it in the event's key
  as a suffix:
  - `hero_prompt@phone` for phone, `hero_prompt@desktop` for desktop
  - a request with no flag (or a flag that isn't true/false) keeps today's
    unsuffixed `hero_prompt`, so it can be told apart as "unknown"
  - the same for `card_shopee_click`, `quickmatch_completed` and
    `quickmatch_shopee_click`
- **New event:** `listing_shopee_click`, sent when a Teroka Model listing is
  opened, and split the same way. It is added to the advisor's allowlist in
  PR 1, so the listing page has a "before" number before PR 5 changes it.

  The allowlist check runs on the base name, so no migration is needed: rows
  stay `name = 'event'` in `advisor_counters`.
- **Chats started:** the site sends the same flag with the first chat message.
  The advisor stores `chat_started` with key `phone` or `desktop`, where today
  the key is empty.
- **No flag:** requests without the flag (for example from a browser still
  running the old cached `advisor.js`) are counted exactly as today: unsuffixed
  event keys and an empty `chat_started` key. They are never rejected and never
  counted as desktop. The README queries show this group as "unknown". Because
  the key comes only from a true/false value, a client can't put any other text
  into it.
  *(Builder's call.)*
- **What is sent:** one true/false value. Nothing else is added to the request
  or stored.
- **README queries:** the advisor README's example queries are updated to show
  phone vs desktop totals.

## User Stories

1. As a student on a phone, I want Tanya AI one tap away on every page, so that I can ask without hunting for it.
2. As a student on a phone, I want Quick Match one tap away on every page, so that I can use the guided option whenever I like.
3. As a phone user, I want the bottom bar to stay still while I scroll, so that I don't tap the wrong thing.
4. As a phone user, I want the bar out of the way while chatting or using a filter sheet, so that I have the whole screen.
5. As a phone user, I want Bandingkan, Kongsi, Q&A, Leaderboard and the theme switch in "Lagi", so that every page is still reachable.
6. As a phone user who ticked laptops to compare, I want a compact "2 dipilih · Bandingkan →" row above the bar, with share and clear still there, so that I don't forget what I picked and can still send the link to whoever is paying.
7. As a screen-reader user, I want the bar to announce the current page and the "Lagi" sheet to behave like a dialog, so that I can navigate it.
8. As an iPhone user, I want the bar clear of the home indicator, so that I can tap every item.
9. As a phone visitor to the Dashboard, I want the stats on the first screen instead of a 3D laptop, so that I see what the site knows straight away.
10. As a phone visitor, I want to see that the example chips scroll, so that I find all of them.
11. As a phone visitor, I want the graduate-data charts in one tabbed card, so that I can compare RAM, price, brand and GPU without scrolling three screens.
12. As a first-year student, I want tip titles I can open one at a time, so that I can skim them quickly.
13. As a phone user on Teroka, I want all three tabs visible, so that I know Model exists.
14. As a student reading reviews, I want specs on one line and quotes cut to 2 lines with "Baca lagi", so that I can scan many reviews quickly.
15. As a student browsing Shopee listings, I want compact rows with a photo, a clean name, price, rating and sales, so that I can compare many at a glance.
16. As a student, I want the full Shopee title available on the link, so that I can still check the exact listing.
17. As a phone user, I want every button and field at least 44px tall, so that I can tap them easily.
18. As a phone user, I want text no smaller than 13–14px, so that I can read without zooming.
19. As a user of a small phone (320px), I want nothing to scroll sideways or break, so that the site still works.
20. As a dark-mode user, I want the bar and sheets to match the dark theme, so that nothing glares.
21. As the site owner, I want event and chat-started totals split by phone and desktop, so that I can see whether this round helps phone users.
22. As the site owner, I want clicks from Teroka's Shopee listings counted, so that I can see whether the compact rows lead to more clicks.
23. As a visitor, I want that split to add nothing that identifies me, so that my privacy is unchanged.

## Delivery

One PR per step, opened and merged only when the owner says. The phone/desktop
split goes first so there is a "before" number.

| # | PR | Repos | Notes |
|---|---|---|---|
| 1 | Phone/desktop split in counts, plus the new `listing_shopee_click` event | advisor + site | Merge first, then wait about a week to collect a baseline |
| 2 | Touch and text sizes | site | Site-wide |
| 3 | Bottom bar, "Lagi" sheet, compare bar | site | Removes ☰ and the round chat button on phones |
| 4 | Dashboard | site | 3D hidden, chips, tabbed charts, tips you tap to open |
| 5 | Teroka | site | Tabs, review cards, compact listing rows |

PRs 2–5 can be built during the baseline week; they are merged after it, in that
order.

## Testing

Each site PR follows the Phase 3 routine:

- **Screenshots:** before/after at 360px and 390px in light and dark, plus a
  320px no-break check. Shared in the session, not committed.
- **axe:** 0 violations (WCAG 2.2 AA plus best-practice) on every view, plus the
  new states: "Lagi" open, a chart tab switched, a tip opened, a review
  expanded.
- **End-to-end chat check:** hero chip, then chat, then a card, then the Shopee
  click, with events counted.
- **Playwright behaviour checks** for each change. For example:
  - the bar is hidden while chat or a sheet is open
  - "Lagi" traps focus and closes on Escape and on swipe
  - "Baca lagi" appears only on cut-off text
  - listing rows open Shopee and are counted
  - no element is wider than the screen at 320px
  - every visible tappable element is at least 44px
- **A page-length measurement** before and after for the Dashboard and Teroka,
  reported in the PR.

PR 1 adds advisor tests at the `/event` and `/agent` endpoints:

- the suffix is stored for phone
- desktop is unchanged
- a client can't inject arbitrary key text; only the exact `@phone` suffix or
  the `phone`/`desktop` keys are accepted
- `chat_started` gets its key
- `listing_shopee_click` is accepted, and other unknown names are still
  refused

## Out of scope

- **Desktop layout changes.**
- **Reworking** Quick Match, Kongsi, the Teroka filter sheet, the Leaderboard,
  Q&A, Bandingkan or Kedai beyond the site-wide size fixes.
- **Stale prices** (`models.json` last refreshed 2026-07-30). That is a separate
  issue.
- **Listing trust,** such as unbranded listings that rank high. Also separate.
- **Real-device testing** beyond emulation is recommended but not part of these
  PRs.

## Left to the builder

- **Icons:** the bottom-bar icons (simple inline SVG line icons) and the exact
  bar height. Each item must stay at least 44px.
- **Animations:** the "Lagi" sheet, chart tabs and tip expansion, all turned off
  under reduced motion.
- **The fade technique** for the chips row (mask or gradient overlay).
- **Class and ID names,** and how the shared sheet code is factored between
  Teroka filters and "Lagi".
