# Real data only

Status: approved 2026-12-04 (grilling Q1–Q14).

## Why

The Teroka reviews, the Leaderboard, the Dashboard numbers and the Q&A show 15
sample reviews and 5 sample threads written by us. A visitor can't tell these
apart from real graduates. From now on the site shows only what real people sent.

## What changes

1. **No sample reviews or Q&A in the site.** `seedData.js` keeps only
   `survivalTips` and `courseRequirements`. The samples move to
   `tests/fixtures/api/`, which the browser tests serve as a mock API.
2. **The API is the only source.** The site no longer keeps copies of the reviews
   or Q&A in localStorage. On load it removes the old copies
   (`siswaSpecs_submissions`, `siswaSpecs_qa`, `siswaSpecs_schema`) once.
   Bandingkan picks that are reviews wait for the API. Picks the API doesn't know
   (the old sample ids) are dropped.
3. **Three states per list** (reviews, Q&A):
   - *Loading*: "Memuatkan …" until the API answers.
   - *Ok*: what the API returned, **including an empty list**. An empty list shows
     an empty state, never sample data.
   - *Error* (network, timeout, non-2xx, bad body): "Ulasan tidak dapat dimuatkan
     sekarang" (Q&A: "Soalan tidak dapat dimuatkan sekarang") with a **Cuba lagi**
     button. Each press retries once. The rest of the site works normally.
4. **Empty states with a call to action:**
   - Teroka → Ulasan: "Belum ada ulasan graduan. Jadilah yang pertama." + Kongsi.
   - Leaderboard: the rule of 3 reviews to be ranked stays. With no reviews: an
     invite to share, never an empty podium.
   - Q&A: "Belum ada soalan. Tanya soalan pertama."
5. **Dashboard:** real counts. The average rating shows "–" when there are no
   reviews (and all three stats show "–" while loading or after an error). With
   0 reviews there is no note under the stats (owner, 2026-12-07: the
   Leaderboard's empty card already has "Kongsi spesifikasi anda"; this note
   read "Belum ada ulasan graduan · Kongsi ulasan anda" before).
6. **Hero lede** drops "dan ulasan graduan".

## Unchanged

Quick Match (already falls back to listings below `QM_REVIEW_MIN` reviews),
instant publishing of new reviews, survival tips, course requirements.

## Follow-ups (separate PRs)

- siswaspec-api: never return `is_seed = true` rows (submissions, Q&A, answers).
  Nothing is deleted.
- User-run SQL: hide the two test entries (review `s303b7a47061d`, the empty
  question of 2026-07-30) by changing `status`.
- The advisor evals are run once afterwards.

## Tests

`tests/browser/real-data.cjs`: empty API → empty states and "–"; API down →
error message, Cuba lagi retries and recovers; loading state; old localStorage
copies removed and never used; sample ids absent from the shipped bundle. The
other browser files get the fixture through `tests/fixtures/fixture-api.cjs`.
