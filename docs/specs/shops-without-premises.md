# Partner shops without premises

Owner, 2026-12-28: "Wajib isi ke location? Sebab ada kedai tanpa physical
store", and a label for those shops. Agreed over 13 questions, then a clickable
mockup, then "Betul, mula bina".

**Why.** Jadi Rakan asked every shop for an address and a pin. Some businesses
repair laptops at the student's place or on campus. They could not apply, or
would have given a home address.

## Who and what

- **Who can apply:** a business that goes to the student or meets on campus.
  Taking laptops by post is an extra; post alone is not accepted.
- **What it gives instead of an address:** how it gives its service, its area,
  and 1 to 5 campuses it can reach. A campus we don't have can be typed; that
  application can only wait until the campus is added.
- **No home address, anywhere.** The form says not to write one. Since
  2026-12-28 the shop uploads its SSM certificate on its own page after the
  application is approved, and the owner checks the name and address there
  (docs/specs/ssm-certificate.md). The file is deleted; we keep the SSM number
  and the dates. The admin has no box for the address. `privasi.html` says this.
- **Five partner places per campus**, shared by both kinds of shop.
- Same terms and the same "Kedai rakan SiswaSpecs" badge as other partners.

## What students see

- The label **"Tiada kedai fizikal"** / "No physical shop" under the name, on
  the card and in the list. The area is "Sekitar Cheras, Kuala Lumpur".
- No pin on the map, no directions, no distance. The opened card has a short
  safety note: meet in a public place, copy your files first, pay afterwards.
- **When the card shows:** the student chose one of its campuses; or used their
  location within 10 km of one; or searched for its area, state or name (also a
  row in the list). Never in the list sorted by distance.
- **Order:** shops with premises first, by distance. Then those without, in an
  order that turns each day so that no shop is always last.
- "Waktu servis" and "Tiada servis hari ini" instead of opening hours and
  "Tutup hari ini". The photo labels "Depan kedai" and "Kaunter" are not offered.
- **Not in the chat's shop card.** It answers "which shops are near this campus".

## The other pages

- **Rakan page:** the shop's own words as above. "Minta ubah kampus atau
  kawasan" asks the same question as the form, so a shop can change campuses,
  close its premises or open some. The card changes when the owner approves.
- **Admin:** an application without premises has the campuses instead of the map.
  The owner can remove a campus that is full before approving. "Add a shop" and
  the Private tab ask the same question.

## How it is built

- The API stores `reach` (`ways`, `campuses`) instead of `address`, `lat` and
  `lon`. A partner has one or the other, never both. The site tells the two
  kinds apart by `reach` only.
- `rakan-reach.js` and `rakan-reach.css` hold the question, the ways and the
  campus picker for all three pages. The words shared with students are in
  `shop-info.js`.
- Partners from before this stay "Ada kedai", with nothing to do.

Tests: `rakan-form.cjs`, `rakan-cards.cjs` (noshop), `rakan-page.cjs` (noshop,
where), `admin-rakan.cjs` (goes, moves), `chat-shops.cjs`, and the rules in
`scripts/admin-rakan.test.mjs` and `scripts/shop-info.test.mjs`.
