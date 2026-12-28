# Spec: Search and filters for reviews in Teroka

Status: in build · Approved by the owner on 2026-12-28 (mockup "Review filter")

The old box had five controls in two rows for 14 reviews. Searching "lenovo
ideapad" found nothing, 6 of 9 categories led nowhere, and a desktop had no reset.

## Behaviour

- **One row:** search, then Kursus, Jenama and Bajet. On phones (640px and
  less) search and "Tapis"; the three are in the bottom sheet.
- **Search:** every word must be somewhere in the brand, model, course,
  category (either language), university (full or short name), chip, RAM or
  storage; the order of the words does not matter. Another spelling of the
  course still matches, for the chat's peer strip.
- **Counts:** each choice says how many reviews it would leave with the search
  and the other filters as they are. A choice with none is dimmed and off;
  "Semua" and the choice in use never are. No numbers until the reviews are in.
- **Brands:** the seven usual ones, any other brand that has a review, then
  Lain-lain.
- **Budget:** three ranges (to RM 3,000, to RM 4,000, above). They fit the first
  14 reviews (4, 7 and 3): look again when there are many more (`PRICES`).
- **Tags** for what is picked, each with an x, and "Kosongkan semua", which
  clears the search too. "Tetapkan semula" in the sheet clears only the filters.
- **Order** ("Susun: Terbaru") sits beside the list and only shows when there is
  a list of two or more; the moving wall has none. Newest first by default.
- **Nothing found:** what was searched, "Kosongkan semua" and "Tanya AI", with the
  mascot searching with a magnifying glass. Unlike the other empty pages it goes
  on while it is on screen (owner); typing on makes the same mascot hop. Reduced
  motion or data saving: the still picture.

A course without reviews can no longer be picked, so its old invitation to share
the first one is gone (the owner was told).

## Parts

- `review-filter.js`: what is picked, what matches, the menus, tags and sheet.
- `app.renderExploreView`: calls `apply`, `render`, `drawNone`.
- `mascot.js`: the `search` mood.
- Test: `tests/browser/review-filter.cjs`.
