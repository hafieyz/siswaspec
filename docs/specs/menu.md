# The menu

Owner, 2027-01-01. Approved from a clickable mockup.

## Why

The pages students need most were hidden: graduate reviews, shops and model
search sat in three tabs under "Teroka", a name that did not say what was in it.
Laptop aid sat third inside Komuniti.

## What it is

Computers (768px and wider), in this order:

1. Utama
2. Ulasan Graduan
3. Leaderboard
4. Bantuan Laptop
5. Cari Laptop, a menu: Quick Match, Cari Model, Bandingkan
6. Kedai Berdekatan
7. Komuniti, a menu: Kongsi, Q&A

- From 768 to 1099px the names are short: Ulasan, Bantuan, Kedai. Page titles
  always use the full name. An eighth item does not fit in the row.
- Only one menu is open at a time. It closes on a choice, a click outside and
  Escape (the focus returns to its button). Its button is highlighted while one
  of its pages shows.
- The number of laptops picked to compare is on "Cari Laptop", so it is seen
  from every page, and beside Bandingkan.
- From 641 to 767px the menu button lists every page, each group under its name.

Phones: the bar has Utama, Ulasan, Quick Match, Bantuan and Lagi. Lagi has three
headings: Cari Laptop (Cari Model, Bandingkan), Kedai (Kedai Berdekatan) and
Komuniti (Kongsi, Q&A, Leaderboard).

English: Home, Graduate Reviews (Reviews), Leaderboard, Laptop aid (Aid), Find a
laptop, Nearby Shops (Shops), Community.

## Teroka is gone

- Students no longer see the word. Ulasan Graduan, Kedai Berdekatan and Cari
  Model each have a visible title and one line under it.
- Addresses did not change, so old links work: `#/explore` (and
  `#/explore/reviews`), `#/explore/shops`, `#/explore/models`. In the code the
  three still share `#view-explore`; older specs, comments and test names say
  "Teroka" for it.
- The bare `#/explore` is always Ulasan Graduan. With no reviews it shows its
  own empty message; it used to send the visitor to Cari Model.
- Buttons that said "Teroka" name Cari Model and open it.

## Approaches

- **Keep one view with three pages in it (chosen).** Addresses, filters, the map
  and the moving wall stay as they are; only what chooses between them changed.
- Three separate views: the same for a visitor, with every script and test that
  knows `#view-explore` to change.

## Checked by

`tests/browser/menu.cjs`, and `tablet-header.cjs` for the width of the row.
