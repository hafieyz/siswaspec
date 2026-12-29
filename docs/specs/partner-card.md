# Partner shop card

Owner, 2026-12-29: a design critique of the open card on Kedai Berdekatan,
then a clickable mockup, approved the same day ("Build this design").

**Why.** A shop with ten services and no prices said "Ikut sebut harga" ten
times, in the boldest text on the card, and the hours only showed once the card
was open. Students want to know what the shop does, whether it is open, and how
to ask.

## The card, open or closed

- **Open now.** Under the place: "Buka sekarang, tutup 9:30 malam" or "Tutup
  sekarang, buka esok 10:00 pagi", in Malaysian time, kept right while the page
  stays open. Partners without premises: "Ada servis sekarang, hingga ..." and
  "Tiada servis sekarang, mula ...".
- **Never a guess.** No hours, or hours we cannot read: no status. A shop that
  said it is closed for some days shows only that, as before.
- **The button** says what is inside: "10 servis", or "10 servis, dari RM30"
  with the shop's lowest price.

## Open

- **One list of services**, two columns, each with an icon. Those with a price
  come first; only prices are bold. The quote note is said once above the list.
  (A separate "Tanya harga" group was tried in the mockup: longer than before.)
- **Tap a service** and WhatsApp opens with it in the message, ending in "Model
  laptop saya:". Counted as a WhatsApp tap. A shop with no WhatsApp number has
  the same list, not tappable.
- **Hours in full** beside the heading; above it on phones.
- **Photos.** One photo can be opened too ("Lihat foto"). Up to 940px, several
  photos are one button ("5 foto"); wider screens keep the small round ones.
- The student offer, its code, the safety advice, the buttons and the photo
  view are unchanged, and opening still moves no button on computers.
- **Up to 860px** (was 760px) the card uses the phone layout: beside a closed
  photo, "10 services, from RM30" and the WhatsApp button do not fit one line.

## Limits

- A public holiday is not known: the status follows the weekday, and the full
  hours say "Tutup cuti umum" when the shop told us.
- The preview on the shop's own page keeps its simpler list.

## Tests

`scripts/shop-info.test.mjs` (the status, minute by minute) and
`tests/browser/rakan-cards.cjs`.
