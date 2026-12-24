# Kedai Berdekatan and Rakan shops: design

Status: waiting for the owner's approval. Nothing is built.
Mockup: `2026-12-24-rakan-shops-mockup.html` (open in a browser; shops named
"Contoh", their prices and codes are made up).

## Why

Students near a campus need a shop they can trust for repairs, upgrades and
checks. Today the page shows 84 shops on a map, and a tap only moves the map.
Shops could pay to be found, but only once SiswaSpecs can show it sends them
students. The first three months are to prove that, not to earn.

**Success:** after a 3-month free trial, at least 2 of 3 partner shops agree to
pay. Hoped for, not known: 10 or more WhatsApp taps per shop per month.
If fewer than 2 agree, stop selling and keep the better page.

**A failure even if it works:** students stop trusting the page because paid
shops look like recommendations.

## Rules that do not bend

1. Partners are labelled. While free, the note says it is a free trial; once
   any shop pays, it says partner shops pay a fee.
2. Payment never changes nearest order, reviews or laptop recommendations.
   Partners also appear in the full list, at their true distance.
3. Nobody can pay for a higher place, or to remove a report or review.
4. A serious or repeated problem costs the label, even if paid. Unused months
   are refunded.
5. This is an exception to "no affiliate wording on the site". It covers
   partner shops only.

## Step 1: a better page for every shop

- **Dekat kampus:** pick a campus, shops sort by distance from it. The heading
  names the starting point ("Semua kedai, terdekat dari UPTM"). "Guna Lokasi
  Saya" does the same from the student's position. Choosing one clears the
  other. Name and state search sit under "Cari kawasan lain". That is the slim
  "show more" button described in step 2, so it is built in step 1 and reused.
- **Each shop:** name, place, distance, hours in plain Malay or English, "Arah"
  (opens Google Maps directions) and "Telefon" where a number is known, else
  "Tiada nombor telefon".
- **Phones:** the list comes first; "Lihat peta" opens the map.
- **Nothing within 5 km:** say so, then list the closest shops.
- **Location refused:** keep the campus order and say so beside the button.
- **Wrong states:** shops in Kuala Lumpur now listed under Selangor are fixed.
- **Jadi Rakan page:** its own page, linked from the footer and under the shop
  list. It has the offer, joining rules, trust rules and one button that opens
  WhatsApp with a ready message (shop name, area, services). Until the owner
  has a business number, the button opens Instagram.
- **Tap totals for every shop**, see "Counting".

## Step 2: Rakan shops (starts when the first shop says yes)

### What students see

The section "Kedai rakan berdekatan UPTM" sits above the full list, nearest
first. It shows only partners within 10 km of the starting point, and is
hidden when there are none.

Each card: name, gold "Kedai rakan SiswaSpecs" badge at the top right above the
buttons, place and distance, student offer, WhatsApp, Arah, Telefon. "Servis dan harga" opens services, hours, the code and "Laporkan
masalah". On computers the three buttons line up with the "Servis dan harga" row, and opening a card never changes its width. On computers the nearest card starts open; on phones all start
closed.

**Photo:** closed, a small shop photo sits beside the name. Open, the same photo
fills the top of the card behind the name, address and buttons, with a dark layer
so white text stays readable on any photo (at least 4.5:1 on a pure white one).
Prices, the code and hours stay on the plain card. A shop with no photo gets the
same card without it, never an empty box. No movement under reduced motion.

**Offer:** shown once. Closed, it is one line under the address. Open, that line
is hidden and the offer box ("Tawaran pelajar", the offer, the code) takes over.
On computers the buttons must not move when the card opens or closes.

**Offer code:** hidden behind a "Lihat kod" button that peels back like a sticker
(after 21st.dev, Coupon Reveal Button, the owner's example). First tap shows the
code and it stays shown until the page is reloaded; the next tap copies it and
says "Kod disalin." If copying fails, it says to show the code instead. "Tunjuk
kod di kaunter bersama kad pelajar" is always visible. The code is a help for
counting, not a secret: anyone can open it. Brown, never the WhatsApp gold; no
movement under reduced motion; plain CSS and JavaScript.

**More photos:** a shop may have up to 5. The closed card shows "5 foto" on the
cover. The open card shows a round thumbnail for each. Tapping the cover (closed)
or a thumbnail (open) opens a large carousel: arrows, round thumbnails, swipe,
arrow keys, a label and "foto 2 daripada 5". The next photo opens in a circle.
It never plays by itself, and has no movement under reduced motion. One photo
means no arrows or thumbnails. The carousel shows the whole photo, never
cropped (the mockup crops its drawings). Large photos load only when opened.
Labels: Depan kedai, Kaunter, Ruang servis, Laptop dijual, Alat ganti,
Lain-lain. The cover shows the shop front with its signboard. No customers'
faces, screens with personal data, or price posters that can go out of date.
Plain CSS and JavaScript, based on the look of the owner's example (21st.dev,
carousel-circular-image-gallery), not its React code.

**"Servis dan harga" button:** opens and closes the card; the words stay the same
and the arrow turns. A slim round-ended button, 34px tall inside a 44px tap area,
with a pale circle round the arrow. With the mouse over it, or on press on
phones, brown spreads from the circle and fills it (after 21st.dev, Arrow Fill
Button, picked by the owner). It stays quieter than WhatsApp and never uses its
gold. No movement under reduced motion. Plain CSS.

**Badge:** gold only. It tilts and shines with the mouse, shines once on
phones, and stays still under reduced motion. Tapping it goes to the note about
what a partner is. The full list uses the small "Rakan" version. Plain CSS and
a little JavaScript, no React.

**Laporkan masalah:** one of four reasons, no free text: Harga berbeza, Tawaran
tidak diterima, Servis bermasalah, Maklumat salah. One report per visitor per
shop. A report never hides a shop. The page points to Instagram for a serious
case.

### The Rakan tab in admin

| Group | Fields |
|---|---|
| Shop | name, link to an existing listing or a map position, place, hours, WhatsApp, phone |
| Photos | up to 5, each with a label from a fixed list; the first is the cover; order can be changed; cleaned and stored like review photos |
| Services | up to 6 from a fixed list, each a starting price or "Ikut sebut harga", with the date confirmed |
| Offer | text in Malay (English optional) and one code |
| Checks | SSM number, date checked, address confirmed, date the shop agreed (listing and photo) |
| Money | trial or paid, amount, date paid, end date |

- States: draft, published, ended. New and edited listings wait for Preview,
  then Publish. A published shop stays as it was until the edit is published.
- Fixed services: format and Windows, SSD, RAM, battery, screen, keyboard,
  cleaning, data recovery, used laptop check, software help.
- Reminder 14 days before the end date, then 7 extra days, then the partner
  card stops by itself. The details stay for a shop that returns.
- Reminder to recheck prices after 3 months. After 4 months the page shows
  "Tanya kedai" instead of the price.
- Most 5 partners within 10 km of a campus: Publish refuses a sixth.
- One subscription is one location.
- "Salin laporan" copies the month's totals as text for WhatsApp.
- Reports show per shop with reason and date.
- Every change is written to the admin log.

### Private, never sent to the site

SSM number, check dates, payment details and reports. No IC, documents, bank
details or payment slips are stored anywhere.

## Counting

Daily totals per shop: card opened and code shown (partners), WhatsApp, Arah,
Telefon. "Code shown" is interest, not a sale; the shop counts codes used. No
name, no course, no IP kept with the count. Repeated taps are limited so totals
are hard to inflate. The privacy page gains one line about it.

## Prices and joining

3 months free for the first 3 shops, then RM30 a month or RM300 a year as a
test price. No automatic charge, no commission. The owner visits or messages
shops, approves each one and collects by bank transfer or DuitNow. Shops need
SSM registration, a confirmed address, clear starting prices, and must quote
before a repair.

## Approaches considered

| | Trade-off |
|---|---|
| **Admin tab plus a public join page (picked)** | The owner types in details; right for 3 shops |
| Shops log in and edit their page | Accounts, resets, online payment and checking every edit, for 3 shops |
| A data file edited by hand | Quickest, but needs a code change for every price, and no reminders |

## Pieces of work

1. API: tap totals (small, one migration).
2. Site: step 1.
3. API: partners, reports, admin routes, photos (one migration).
4. Site: Rakan section, badge and admin tab.

Each is its own draft PR. The owner runs migrations before the API merge. New
API parts answer "unavailable" until their migration has run, and the site then
shows the plain list.

## Not now

Shop logins and online payment (about 10 paying shops), website widget, counter
poster, service filter, other cities, shop reviews.

## Calls made while writing, for the owner to check

1. Tap totals start in step 1, for every shop. The earlier table had them in
   step 2. This way there are real numbers to show before visiting a shop.
2. "Near" for the partner section means 10 km.
3. The ten services in the fixed list.
4. Campuses start with UPTM and the larger public universities. A campus is
   left out until its position is confirmed.

## Needed from the owner

- A WhatsApp Business number (step 1 can launch without it).
- A check on business registration before the first payment.
