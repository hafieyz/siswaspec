# Almost on the Leaderboard

Owner, 2026-12-27: redo "Lihat semua universiti". Approved from a clickable
mockup: style A, cards.

**Why.** The label promised every university but opened only the unranked
ones, squeezed into narrow columns. How close a campus is to being ranked is
the best reason to add a review, and it was hidden behind a tap. The purpose
(moving students to help their campus) is our reading, not the owner's words.

## What it does

- "Hampir masuk Leaderboard" sits under the ranking table, always open, in
  place of "Belum disenaraikan". Hidden when no campus is waiting.
- One card per campus with 1 or 2 reviews: short name, full name (opens its
  reviews, as now), three steps, "1 ulasan lagi", two links. Closest first,
  then by name. Campuses without reviews are not shown.
- Six cards show first, three on phones; "Lihat N kampus lagi" opens the rest.
- While the podium is empty, one line gives the fewest reviews that would
  open it ("Tinggal 3 ulasan lagi untuk buka podium"). A place no waiting
  campus can fill counts as three reviews.
- **Kongsi ulasan** opens the share form with that university filled in. A
  university the student already chose or typed there stays. A name outside
  the official list goes in the free-text field.
- **Ajak kawan** opens WhatsApp with a ready message and the link to the share
  form, in the page's language. The student picks who gets it.
- The mascot stands beside the heading only when the podium is full; until
  then it is already on the podium.
- The "Data belum mencukupi" box goes once any campus has a review. It still
  covers no reviews at all, and reviews that failed to load.
- The words on this page and the score note say "ulasan", not "sumbangan".
- Ranking table: short name first, full name small beside or below it;
  "Sumbangan" becomes "Ulasan". Every column stays.
- Ranks 11 and below fold under "Lihat kedudukan 11 dan seterusnya", which
  shows only when there are more than ten ranked campuses.

## Approaches

- **A, open cards (chosen).** Seen without a tap; the page gets longer.
- **B, folded list.** Shorter page, but few would open it.

## Not included

No change to the minimum of three reviews, the score, the podium's look or
the API. No tracking, no university logos.

## Tests

`tests/browser/dash-leaderboard.cjs`: order, counts, the podium line, more and
fewer cards, form filled in and an earlier choice kept, unlisted name,
WhatsApp text in both languages, hidden states, ranks 11 and below, the page
length limits, phone and computer widths.
