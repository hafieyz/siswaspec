# Shop and WhatsApp icons

Status: approved by the owner, 2026-12-12 (grilling Q1–Q14, "yes to all").

## Why

Students should see at a glance which shop a link opens and which button
shares on WhatsApp. The owner chose three Icons8 icons: Lazada, Shopee and the
WhatsApp logo.

## Decisions

1. **Icons and licence.** The three free Icons8 PNGs (100×100, transparent,
   about 12 KB in total) live in `assets/icons/` (`shopee.png`, `lazada.png`,
   `whatsapp.png`) and load from our own site; the CSP does not change. The free
   Icons8 licence needs a visible link, so the credit is not hidden.
2. **Credit.** Its own short line in the footer's small print, next to the ©
   line: "Ikon oleh Icons8" (English: "Icons by Icons8"), muted and small, with
   no " · " join (the site's style rule bans those), "Icons8" linking to https://icons8.com. Recorded in `THIRD_PARTY.md`.
3. **Where the shop logos go.** Every shop link: the Teroka model card's
   "Lihat di …" button (approved picks are ordinary rows there), the Bandingkan
   "Lihat di …" link, the shop line on Tanya answer cards, and the Teroka
   Shopee / Lazada filter chips. ("Semua" gets no logo.)
4. **Logo plus name.** The logo sits before the shop name, which stays as text.
   The ↗ arrow on the Teroka button and on the Tanya shop line goes; the logo
   does that job now.
5. **WhatsApp.** The green logo replaces the line icon on every WhatsApp share
   button. Changed on 2026-12-12 at the owner's request: the button says
   "Kongsi" ("Share") everywhere; screen readers still hear
   "Hantar … melalui WhatsApp".
   Changed again on 2026-12-26: "Kongsi" on Cari Model and chat cards has a
   share icon, because it opens a sheet (`listing-share.md`). The green logo
   stays on buttons that go straight to WhatsApp.
6. **Size.** 20px on buttons and links, 16px in the filter chips; chips stay
   at least 44px tall. Exception found while building: in a Tanya card's
   button row (Kenapa? / Bandingkan / WhatsApp) the WhatsApp logo matches the
   row's other icons, 16px (14px on the smallest phones), so the three still fit
   a 360px phone. The same goes for the Teroka card's button row on phones
   (Shopee or Lazada / WhatsApp / Bandingkan): its logos are 16px there so
   "Dalam Bandingkan" still fits.
7. **Screen readers.** `alt=""`: the shop name or "WhatsApp" is right there.
8. **Colours.** Real brand colours in light and dark mode; never recoloured,
   stretched, cropped or used as decoration.
9. **Failure.** A logo that fails to load is removed, so only the text shows,
   never a broken-image box.
10. **Not changing.** The WhatsApp message text, the advisor service, data and
    prices.

## Tests

`tests/browser/shop-icons.cjs`: the logo is on every surface above with the
right file and size, before the text; no ↗ arrow; the WhatsApp line icon is
gone; the footer credit links to Icons8 in both languages; dark mode keeps the
logos untinted; with the PNGs blocked, no broken image shows and the text
remains.
