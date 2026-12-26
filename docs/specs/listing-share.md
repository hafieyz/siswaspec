# Kongsi for one laptop

Status: approved 2026-12-26 (grill-me, mockup, final round). Terms in
`GLOSSARY.md`. The sheet itself is described in `quickmatch-share.md`.

## Where

"Kongsi" on Cari Model cards and on laptop cards in the chat, with a share
icon. It opens the Kongsi sheet, **Kawan** first. Quick Match's own cards and
Bandingkan's "Kongsi di WhatsApp" are unchanged.

## Kawan

- Picture: "Laptop ni ok tak?", the mascot (not the laptop's photo), the name,
  the price ("Dari" kept), the shop and the day the price was read, "Terpakai"
  for a used one, and the specs we know (CPU, GPU, RAM, storage). No score.
- Message: the same as the old WhatsApp button, with the laptop's shop link.
- "Salin pautan" copies the shop link.

## Penjual

- Picture: "Ada laptop ini? atau yang serupa", the name and the known specs.
- Message: asks if they have it and how much it is, then siswaspecs.com.
- "Tunjuk harga yang saya jumpa" is off every time. On, it adds "Harga
  dijumpai" to the picture and message, and "Terpakai" when the laptop is used,
  since that price means little without it. No price: no switch.
- Never a shop name or shop link.
- "Salin mesej" copies the message; there is no page to link to.

## Names and specs

The name is the one the card shows, cut after two lines in the picture and
whole in the message. A spec we don't know, or an "unspecified" GPU, is left out.

## Counts

`listing_share_friend|seller` (Cari Model) and `answer_card_share_friend|seller`
(chat), once per side per opening. They replace `listing_whatsapp_share` and
`answer_card_whatsapp_share`.

Tests: `tests/browser/listing-share.cjs`.
