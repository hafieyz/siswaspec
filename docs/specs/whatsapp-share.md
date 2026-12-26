# WhatsApp share

> Since 2026-12-26 "Kongsi" on Cari Model and chat cards opens a sheet for a
> friend or a seller: see `listing-share.md`. The friend's message below is kept,
> with "Dari" and "Terpakai" where they apply. Bandingkan's WhatsApp button is
> unchanged.

Status: approved 2026-12-06 (grill-me, rounds 1 to 4). Terms in `GLOSSARY.md`.

## Why

A student who finds a laptop wants a second opinion, often from the parent
paying for it: "Laptop ni ok tak?". WhatsApp is where that conversation
happens. A WhatsApp share sends the **Listing** with its affiliate link, so a
purchase from the shared link still counts for SiswaSpecs, and the message
names the site so the friend can find it.

## What the visitor sees

### Teroka Listing cards (Model tab)

```
┌───────────────────────┐
│       [ photo ]       │  ← photo and name still open the shop
│ Lenovo IdeaPad Slim 3 │
│ RM 3,009              │
│ [   Lihat di Lazada  ]│  ← full width
│ [WhatsApp][Bandingkan]│  ← side by side, icon + label
└───────────────────────┘
```

- The card is no longer one link (a link can't hold buttons). The photo, name
  and price are a shop link for the mouse; "Lihat di <shop>" is the named link
  for keyboards and screen readers ("<name>, buka di <shop> (pautan afiliat)"),
  so the photo link is skipped by both.
- **Phones** (up to 640px): the compact row stays (photo, name, price, shop
  name), with one row of three buttons under it, each 44px tall: "<shop> ↗"
  (the shop's name and an external-link icon), WhatsApp, Bandingkan. The shop
  button takes the width it needs and the other two share the rest. This
  replaced the small "Shopee ↗" cue. Owner approved the same layout on phones;
  one row instead of two keeps about 3 to 4 cards on a screen.
- **Bandingkan** toggles: the first tap adds the laptop ("Dalam Bandingkan",
  pressed, tick icon; phones say just "Bandingkan" with the tick and colour),
  a second tap takes it out. The usual limit and message apply ("Maksimum N
  laptop sahaja untuk perbandingan."). The laptop goes in with its clean name,
  price, shop link and the extracted specs; missing specs show "–". A laptop
  the AI already added shows as pressed. A Listing with no price can't be
  added and says so.

### Answer cards

The same WhatsApp button, in the card's actions next to "+ Bandingkan". Not on
Quick Match's copy of the card.

## The message

The WhatsApp button opens `https://wa.me/?text=…` (WhatsApp on a phone,
WhatsApp Web or the desktop app on a computer) with this message, the same
from both cards:

```
Laptop ni ok tak?
Lenovo IdeaPad Slim 3 15IWC11
RM 3,009 di Lazada (harga pada 6 Dis)
https://s.lazada.com.my/…

Jumpa kat SiswaSpecs, cari laptop ikut course:
https://siswaspecs.com
```

- The name is the clean name the card shows.
- The price follows the house style ("RM 3,009"). The date is that shop's last
  fetch (Teroka: the data file's date for the shop; Answer cards: the advisor's
  `pricesAsOfByShop`, else `pricesAsOf`), left out when unknown. No price:
  "Di Lazada".
- The link is the Listing's own affiliate link, so the commission still
  counts. No "(pautan affiliate)" note after it (owner, 2026-12-06, after
  seeing a real share: the note was unneeded in a personal message; the site's
  cards still say they are affiliate links).
- No course: the AI's course isn't stored where the card can read it. Can be
  added later.
- The button says "WhatsApp" with a drawn WhatsApp-style icon (no emoji as
  icons), and its accessible name is "Hantar <name> melalui WhatsApp".

## Counts (advisor event allowlist, siswaspec-advisor#21)

- `listing_whatsapp_share`: WhatsApp on a Teroka Listing card
- `answer_card_whatsapp_share`: WhatsApp on an Answer card
- `listing_compare_add`: Bandingkan on a Teroka Listing card added a laptop

A WhatsApp tap is not a shop click.

## Not in this round

- A SiswaSpecs page for one Listing (Listings change daily; old shares would
  break).
- The phone's share menu (Telegram, IG and others).
- The course in the message.

Tests: `tests/browser/whatsapp-share.cjs`.

## Bandingkan polish (2026-12-07)
Owner's requests on the Bandingkan page:

- **Photos.** Each laptop card at the top shows its photo, 64px, on the left:
  the Lazada image (allowed hosts only, the same list as Teroka) or the Shopee
  thumbnail. No photo, or one that fails to load: the laptop icon, so cards
  keep their shape. The photo is saved with the pick (and checked again on
  load). Under the price: "Lihat di Lazada" / "Lihat di Shopee" (affiliate
  link, new tab). Graduate review laptops have neither.
- **Bottom bar.** On the Bandingkan page the bar has no "Bandingkan" button;
  on other pages it stays, since it is the way there. "Kosongkan" is a button
  like the others, not an underlined link.
- **Share by WhatsApp.** "Kongsi pautan" became "Kongsi di WhatsApp" (an icon
  on phones). It opens wa.me with:

  ```
  Tolong tengok, mana satu ok?

  1. Lenovo IdeaPad Slim 3 15IWC11
  RM 3,009 di Lazada
  https://s.lazada.com.my/...

  2. ...

  Jumpa kat SiswaSpecs, cari laptop ikut course:
  https://siswaspecs.com
  ```

  Every laptop is listed with its price, shop and link because a shared site
  link carries only graduate review laptops, never shop listings. When the
  comparison has review laptops, the last lines are "Banding sebelah
  menyebelah di SiswaSpecs:" and the comparison link instead.
- Tests: `tests/browser/compare-polish.cjs`.
