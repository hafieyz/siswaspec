# Partner shops with many branches

Status: approved 2026-12-30 ("Lulus dan mula bina").
Agreed over 22 questions, then a clickable mockup ("Lulus, tulis dokumen", 2026-12-30):
https://claude.ai/artifact/6ZxgVynru6i7JxoYnQWqyC

## Why

Owner: "kedai yang banyak branch macam mana? create dulu main branch. nanti dalam page
kedai rakan boleh update another branch and wait admin approve?"

**Goals.** A student sees the branch closest to them, on one card for each shop. The shop
adds its branches by itself. The owner has checked every branch before students see it.

**Not goals.** No login for branch workers. No price for each branch, and no price sum by
the system. No branches for shops without premises. No automatic change of an application
into a branch. No badge for each branch.

**It would be a failure if** a card sent a student to a place the owner never checked, one
campus got more than 5 partner shops because of branches, or a waiting branch held back a
change to the shop's prices.

## What is shared, and what each branch has

| Same for every branch | Each branch's own |
|---|---|
| name, services, prices, offer and code, website and social media | area, address, pin, hours, phone, WhatsApp, photos (1 to 3), days closed |

- The shop's first place is the **main branch** ("Cawangan utama"). Up to 5 more.
  Waiting and rejected ones count.
- A branch has no name of its own: the area tells them apart, so no two may have the same.
- WhatsApp is the main branch's unless the shop gives another, and follows it when it
  changes. Phone is optional.
- Same SSM business: the shop ticks a box, and sends no new certificate. A franchise under
  another company applies on its own.
- One login, one term and one payment, with the main branch's end date.

## The shop's page

- "Cawangan" shows once the main card is live: a row for each with its state, and "Tambah
  cawangan". One short form, with the hours filled in from the main branch.
- **At once:** hours, phone, closed today or for some days, and removing a branch (asked
  once more first).
- **After the owner's check:** a new branch, and a changed area, address, pin, WhatsApp or
  photo. The old details stay until then.
- **Rejected:** the form keeps everything with the reason on top, to fix and send again.
  "Batalkan perubahan" drops a change that waits or was rejected. The old details stay.
- "Bulan ini" gets a small table: WhatsApp, directions and calls for each branch.
- The bell tells when a branch is approved or rejected, or when the owner adds, changes or
  removes one.

## What students see

- **Card:** the nearest branch within 10 km, open or closed. A quiet line says "2 cawangan
  lain", and names one that is open when this one is shut. The open card lists the others
  with distance and hours, nearest first. Tapping one turns the whole card to it, so there
  is always one WhatsApp button. Only that branch's photos show.
- **WhatsApp:** the message names the branch, as branches may share a number.
- **"Semua kedai" and the map:** a row and a pin for each branch. A search for another area
  finds the branch there.
- **Chat:** looks the same, with the nearest branch only. The badge stays one for the shop.

## Admin

- **Today:** "New branch in Kajang", or "Changed its Kajang branch" with the old details.
  The owner ticks that the address, the pin and the shop-front photo match, then approves,
  or rejects with a reason.
- **Already in our list:** when a listed shop is within 1 km, the owner says whether it is
  this branch, as for a new shop. Otherwise students would see the place twice. (Not in the
  mockup.)
- **Places at a campus:** a shop takes one of the 5 places at a campus, however many of its
  branches are near. A branch near another campus takes one there. If that campus is full,
  the branch cannot be approved, and the page says why.
- **A shop's page:** a "Branches" tab to see, add, edit and remove. The shop adds the photos
  itself. Summary and the monthly
  report have a line for each branch. Period and a request to continue say how many places
  the shop has, for agreeing on one total.
- **Jadi Rakan:** one sentence tells shops to register the main branch first. An application
  with a partner's SSM number is marked "May be a branch", with a rejection reason whose
  message sends the shop to its own page.
- **OpenBot** says that a branch waits.

If the shop is hidden or its term ends, its branches leave with it. They are kept with the
shop's details, return when it does, and are deleted with it.

## Approaches

- **A table of branches that belong to a partner (picked).** Each branch is checked and
  removed alone. Shared parts are kept once.
- **Each branch as a partner.** Uses the table we have. But login, certificate, term and
  prices would repeat for each, and could stop matching.
- **Branches inside the card.** Least change to the database. But the card is approved as
  one piece, so one waiting branch would hold back everything else.

## How it is built

**API first**, with one SQL file that runs before the merge:

- `partner_branches`: the partner, `draft` and `live` in one JSON shape, `rev`, `sent_at`,
  the reason, closed days, and the listed shop it is, if any. Approving copies draft to
  live, for the version the owner looked at.
- `partner_branch_photos` holds the photos sent for branches, apart from those of the main
  card, so that saving the card does not delete them. One that is uploaded but never sent
  goes after a day.
- A new rejection reason for applications, and new kinds of lines in the admin log.
- `rakan_branches.py` holds the rules. The count at a campus takes the same lock as
  publishing, and looks at all places of a shop.
- `/api/partners` gets `branches` in each card, with public fields only. The address stays
  private, as for the main branch. Taps are counted under the branch's own id.

**Site second:**

- `rakan-cards.js` draws one shop with many places; `app.js` picks the nearest, and gives
  the list and the map a row for each.
- `rakan-branches.js` (the shop's page) and `admin-branches.js` (admin), new files, so the
  two big ones do not grow much.
- A line about branches on the Privacy page, in both languages.

The pages that are live now keep working with the new API: they show the main branch only.

## Checked by tests

- Two shops cannot take the last place at a campus at the same moment, one with a branch.
- A second branch near the same campus takes no new place.
- Nothing about a waiting or rejected branch, and no branch's address, is in the public
  answer.
- One shop cannot read, change or remove another shop's branch.
- Saving the main card keeps the branches' photos; removing a branch deletes its photos.
- The card turns to another branch with a keyboard, and says so to a screen reader.
