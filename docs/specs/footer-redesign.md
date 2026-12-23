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
2. **Links**, in a named navigation with two columns:
   - Cari laptop: Teroka, Quick Match, Bandingkan, Cari model
   - Komuniti: Kongsi ulasan, Soal jawab, Leaderboard, Kedai berdekatan
3. **Trust points**, folded shut by default, each a short title with a tag;
   tapping opens the full original text:
   - Skor dari spesifikasi graduan sebenar (Metodologi)
   - Komisen tidak mengubah harga atau susunan (Pendedahan afiliat)
   - Data dari graduan, Shopee, Lazada dan OpenStreetMap (Sumber data)
   - Nama anda dipaparkan secara awam (Privasi)
   Beside the MakaKami badge: Ko-fi's button (docs/adr/0020-kofi-button.md).
4. **Bottom line**: © current year SiswaSpecs, and the "not a seller"
   disclaimer.

The GitHub "halaman isu projek" link is removed (approved by the owner).

## Rules

- Rows and links are at least 44px tall on phones; text keeps the site's
  13px floor; the trust rows keep the native disclosure marker.
- On desktop the footer's edges line up with the page content.
- On a short page the footer sits at the bottom of the screen (or just
  above the phone bottom bar), with no blank space under it.
- No sideways scroll at 390px.

## Tests

`tests/browser/footer.cjs` at 1280px and 390px.
