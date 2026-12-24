# Footer redesign

> **Owner, 2026-12-08:** the site no longer mentions affiliate links or commission anywhere (no disclosure banner, trust item, card note or screen-reader label). The footer's "SiswaSpecs bukan penjual" line stays. Commission still never affects ranking; it is just not stated on the site. Shop links keep `rel="sponsored nofollow"`. Test: `tests/browser/no-affiliate-words.cjs`.

## Why

The old footer was a long wall of text: four trust paragraphs with icons,
a contact line and a link to the GitHub issues page. It took a full phone
screen, gave no way back to the main pages, and the GitHub link sent
students somewhere they could not use.

## What the footer shows

1. **Brand**: the SiswaSpecs logo (links to Utama), a one-line tagline and
   the contact e-mail for wrong prices, wrong specs, misleading reviews,
   questions or partnerships.
2. **Links**, in a named navigation with three columns:
   - Cari laptop: Teroka, Quick Match, Bandingkan, Cari model
   - Komuniti: Kongsi ulasan, Soal jawab, Leaderboard, Kedai berdekatan
   - Tentang (owner, 2026-12-23, replaces the three folded trust rows): Cara
     skor dikira, Sumber data, Nama & privasi. These are buttons: each opens
     its full text in a box below the columns, one at a time. The same button
     or the × closes it, and × puts focus back on the button.
3. **Badges**:
   Beside the MakaKami badge: Ko-fi's button (docs/adr/0020-kofi-button.md).
4. **Bottom line**: © current year SiswaSpecs, "Ikuti kami" with Instagram and
   Threads icons (owner, 2026-12-24; right end on desktop, own row above the ©
   line on phones), and the "not a seller" disclaimer.

The GitHub "halaman isu projek" link is removed (approved by the owner).

## Rules

- Rows and links are at least 44px tall on phones; text keeps the site's
  13px floor.
- "Nama ini dipaparkan secara awam" is shown under the name box in Kongsi,
  because the footer no longer says it at a glance.
- On phones Tentang sits on its own row under the other two columns, and an
  opened box scrolls clear of the bottom bar.
- On desktop the footer's edges line up with the page content.
- On a short page the footer sits at the bottom of the screen (or just
  above the phone bottom bar), with no blank space under it.
- No sideways scroll at 390px.

## Tests

`tests/browser/footer.cjs` at 1280px and 390px.
