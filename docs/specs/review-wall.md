# Spec: Moving review wall in Teroka

Status: in build · Decided by the owner on 2026-12-24 (mockup option A)

Teroka > Ulasan opens on a wall of review cards that drift up and down, after
21st.dev's Marquee 03. Real reviews only.

## Behaviour

- **Columns**: 3 from 960px, 2 from 640px, 1 on phones; neighbours move
  opposite ways. 640px tall, 560px on phones. The 30 newest reviews move.
- **Card**: first name, short university and course, laptop, price, stars and
  the first 150 characters or so. An approved photo runs 16:9 across the top;
  a photo that fails leaves a text card.
- **Tap a card**: the whole review opens in a dialog, with the whole photo,
  specs, full text, Helpful, Laporkan and Bandingkan. Messages show inside it,
  because a toast would be hidden behind it.
- **It stops** under the mouse, with keyboard focus, for 4 seconds after a
  touch, behind an open review, and off screen. No pause button (owner).
- **Plain cards instead** when the student searches or filters (review-filter.md),
  after "Lihat semua ulasan" (until the page is loaded again; "Papar ulasan
  bergerak" undoes it), with reduced motion, with fewer than 6 reviews, and
  when the island cannot load.

## Hallmark audit (2026-12-24)

The owner approved: plain cards and the open review do not react to the mouse;
the open review names brand and model in one title beside the price; a tall
photo is kept short enough to leave the name and buttons in view; Helpful and
Bandingkan are 44px high at every width; each spec has its own row; the same
quote marks as the wall; the x lines up with the text. Kept: no pause button
("Lihat semua ulasan" stops the wall for good).

## Parts

- `review-wall.js`: when the wall shows, its data, the dialog.
- `src/islands/review-wall/` and `src/components/ui/marquee.tsx`: the wall.
- `src/lib/bridge.ts`: `siswaspec:review-wall`, `readReviewWall`.
- `app.reviewCard`: the one builder for whole cards, list and dialog.
- Test: `tests/browser/review-wall.cjs`.
