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

- In the row Ulasan Graduan is "Ulasan" and Kedai Berdekatan is "Kedai".
  "Bantuan Laptop" stays in full from 1060px: "Bantuan" alone can read as help
  with the site. Page titles, the footer and the list behind the menu button
  always use the full name. An eighth item does not fit in the row.
- Only one menu is open at a time. It closes on a choice, a click outside and
  Escape (the focus returns to its button). Its button has the line while one of
  its pages shows.
- The number of laptops picked to compare is on "Cari Laptop", so it is seen
  from every page, and beside Bandingkan.
- From 641 to 767px the menu button lists every page, each group under its name.

Phones: the bar has Utama, Ulasan, Quick Match, Bantuan and Lagi. Lagi has three
headings: Cari Laptop (Cari Model, Bandingkan), Kedai (Kedai Berdekatan) and
Komuniti (Kongsi, Q&A, Leaderboard).

English: Home, Graduate Reviews (Reviews), Leaderboard, Laptop aid (Aid), Find a
laptop, Nearby Shops (Shops), Community.

## Room in the row (owner, 2027-01-02)

The first version had 18px between names, and 11px on upright tablets. Names of
two words have a space inside them too, so they ran together, and the filled box
of the current page reached the names beside it.

- 28px between names from 1024px, and 18 to 28px from 768 to 1023px, growing with
  the window. Text of 14px; 13px only under 800px.
- The current page has a line under its name instead of a box. A box is for the
  name under the mouse and for an open menu.
- From 768 to 1023px there is one language button, the other language.

Approaches, from a picture of each:

- **Shorter names in the row (chosen).** The logo stays above the page's left
  edge, and phones already say "Ulasan".
- A wider header with the full names: the logo leaves the page's left edge, and
  smaller laptop windows still need the short names.
- Shorter names and no Utama (the logo goes there): more room, but not everyone
  knows that a logo is a link.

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

`tests/browser/menu.cjs` (part `room` for the space between names), and
`tablet-header.cjs` for the width of the row.
