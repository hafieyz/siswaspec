# Rakan page (/rakan) for a live partner shop

Owner, 2026-12-27: revamp the page. Critique, then a clickable mockup, then
"Build this design". The badge stays on its own page, as in the mockup.

**Why.** The old page was one long column (about 3 screens). The website badge
took a third of it, the card students see was only a link, and small daily
jobs sat among things a shop changes once.

## The page, top to bottom

1. **Name**, "Dipaparkan", the end date and the days left.
2. **The card** as students see it. "Buka kad penuh" shows prices, code and
   hours, and links to the real card. It is always the live card, never the
   unsent draft.
3. **Today:** a switch, "Buka hari ini", and a link to choose closing dates.
4. **One next step**, from the mascot, with the page's only gold button. The
   first that applies: rejected, changes not sent, 30 days or less left,
   confirm old prices, add an offer, add photos (under 3), the website badge.
   The last three can be put off with "Nanti" for 30 days, remembered in this
   browser only. Copying the badge code ends that tip.
5. **This month:** WhatsApp, directions and calls beside last month. "More than
   last month" shows only when it is; otherwise last month's number, plainly.
   Nobody tapped yet: a sentence, not zeros.
6. **Change your card:** photos, prices, offer and hours, each with a small
   picture of what is there now and its state (waiting, rejected, not sent).
7. **Other details:** name, phone, address, WhatsApp number, website badge,
   asking to continue. That last one is hidden while step 4 asks it.

"Menu" has the language and logging out, on every page once logged in. The
language is hidden while something typed would be lost.

**Opening hours:** one time for all chosen days, then only the days that
differ, with a sentence that reads the week back.

## Rules

- One gold button on a page. Things move once; none under reduced motion.
- Logging in, a new shop's checklist, "being checked" and ended pages keep
  their design. No API or database change.
- Day buttons show the full name (the mockup had three letters), so that what
  is seen and what a screen reader says are the same.

Tests: `tests/browser/rakan-page.cjs`.
