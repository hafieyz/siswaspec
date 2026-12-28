# SSM certificate of partner shops

Status: approved 2026-12-28 ("Lulus dan mula bina"), approach A. Agreed over 16 questions on
2026-12-28, then a clickable mockup:
https://claude.ai/artifact/LKXwXGnumMtd4dfAHs9Djh

## Why

Owner: "upload ssm document supaya kita boleh sahkan ssm masih aktif". Today we
check an SSM number once, by hand, when a shop applies. Nothing tells us when a
registration runs out, and shops without premises send their certificate on
WhatsApp. After this, every partner shop uploads its certificate on its own
page, the owner checks it in the admin, and both are reminded before it expires.

**Goals.** No new card goes live without a checked certificate. The owner knows
when one is about to expire. We keep as little as possible.

**Not goals.** No automatic check with SSM. No reading of the certificate by a
program. No automatic WhatsApp messages. Nothing about SSM is shown to students.

**It would be a failure if** a card disappeared by itself, a certificate stayed
stored after checking, or anyone but the owner could open one.

## What we ask for

The registration certificate only: Form D for a business, the certificate of
incorporation for a Sdn. Bhd., the certificate of registration for a PLT.

| Document | Expiry date | Address | IC number |
|---|---|---|---|
| Business certificate (Form D) | yes, "registered until" | yes | no |
| Sdn. Bhd. or PLT certificate | no | no | no |
| Business Information ("Maklumat Perniagaan") | yes | yes | **yes, with home address and birth date** |

So the page asks for the certificate and says not to send Business Information.
This table comes from samples on a reseller's site, dated 2021 to 2022, not from
SSM itself. A certificate issued today may look a little different.

A certificate can't show that a business was closed early. The owner still
checks the number with SSM, as now. If there is a serial number under the QR
code, SSM4U can confirm the copy.

## The states

One state per shop, worked out from the dates each time, in Malaysian time.
The first line that fits wins.

| State | When | The shop sees |
|---|---|---|
| Being checked | a file waits for the owner | "Sedang disemak", may change the file |
| Rejected | the last file was refused, or deleted after 30 days unchecked | the reason and "Muat naik semula" |
| Not checked | never checked | new shop: a step. Live shop: a reminder card |
| Expired | today is the expiry date or later | a red reminder card |
| Asked | the owner asked, or 12 months passed since checking a certificate with no expiry date | a reminder card |
| Ends soon | 30 days or less before the expiry date | a reminder card |
| Valid | otherwise | only the "Sijil SSM" row, with the date |

- **A live card never goes off by itself**, in any state.
- **A card that is not live can be published only** with a checked certificate
  that has not expired, or has no expiry date. This includes a card that was
  taken off the site and one that comes back after its partnership ended.
  Giving a card more days (a new end date) never needs one.
- Only a shop that may edit its page can upload: not live yet, or live. A shop
  whose partnership ended comes back through "I saw the certificate".
- A new file does not undo the last check. The old date counts until the new
  one is verified. If the new file is refused while the old check is still
  good, the reason shows in the row and on the upload page, not as a reminder.

## The shop's page (BM and EN)

**New shop.** "Sijil SSM" is step 5 of 5. It counts as done once sent, so the
shop can send its page without waiting for us. A refused certificate opens the
step again.

**Live shop.** The reminder card is at the very top with the mascot. While it
shows, the usual "next" box is hidden, so there is one gold button. If that box
holds something the shop must act on, it stays, with a plain button. The card
has no "Nanti". The "Sijil SSM" row under "Maklumat lain" is always there, and a shop
may upload a new certificate at any time.

**Upload page.** First the example with four marks: name, number, expiry date,
address. Then a line for Sdn. Bhd. and PLT, the warning about Business
Information, and "Pilih gambar atau PDF". "Hantar sijil" appears only after a
file is chosen. Below it: the file is deleted after checking.

**The example** is drawn by the page itself (no picture file), with a made-up shop and "CONTOH" across it. Grey
shapes stand where the SSM logo, stamp, QR code and signature are. We don't use
the reseller's sample: it has the SSM logo, a real official's name and signature,
and another company's watermark.

**Files.** JPG, PNG, WebP or PDF, up to 10 MB, a PDF up to 2 pages. Messages the
mockup did not have:

| Problem | BM | EN |
|---|---|---|
| PDF over 2 pages | PDF ini ada lebih 2 halaman. Hantar sijil sahaja, bukan Maklumat Perniagaan. | This PDF has more than 2 pages. Send only the certificate, not Business Information. |
| PDF can't be read | PDF ini tidak dapat dibuka. Ambil gambar sijil itu dan hantar gambarnya. | This PDF can't be opened. Take a picture of the certificate and send that. |
| Not sent | Sijil belum dihantar. Semak internet anda, kemudian cuba lagi. | Not sent. Check your internet, then try again. |
| Asked by us (reminder) | Hantar sijil SSM terkini. Kami perlu semak semula sijil anda. Kad anda kekal dipaparkan. | Send your latest SSM certificate. We need to check it again. Your card stays up. |
| Deleted after 30 days | Fail tadi sudah dipadam kerana belum disemak dalam 30 hari. Sila hantar semula. | We deleted the file because we had not checked it in 30 days. Please send it again. |

All other words are in the mockup.

## The admin (English)

**Today, a certificate to check.** The picture ("Open large") beside the shop's
name, number and address or campuses. To verify: tick "The name and number
match", fill in the expiry date or tick "No expiry date (Sdn. Bhd. or PLT)".
For a shop without premises also tick "The SSM address is confirmed". A date of
today or earlier is not accepted: reject it as "Already expired". A date more
than 10 years away is taken for a typing mistake: "Check the year." The large
picture can be zoomed. If the picture can't be loaded, the certificate can't be
verified; "Try again" gets a new link.

**Reject** asks for one reason, then shows a ready WhatsApp message:

| Reason | What the shop reads |
|---|---|
| Blurry picture | Gambar kabur. Ambil semula di tempat terang, dengan seluruh sijil dalam gambar. |
| Already expired | Sijil itu sudah luput. Perbaharui di SSM, kemudian hantar sijil baharu. |
| Name or number doesn't match | Nama atau nombor tidak sama dengan maklumat kedai anda. |
| Shows an IC number | Fail itu menunjukkan nombor IC. Hantar helaian sijil sahaja. |
| Not an SSM certificate | Fail itu bukan sijil pendaftaran SSM. Lihat contoh di halaman muat naik. |

**Today, an expired certificate of a live card.** Three choices: send the ready
message, "Give 14 days", or "Take off the site" (asks first). After "Give 14
days" the shop leaves Today and comes back on that date if nothing was uploaded.
This depends only on the last check: a refused file or a request for a new one
does not take an expired shop out of Today. A file that waits does, because the
shop then has the other card.

**Shop page before live.** "SSM certificate" is a step before Publish, and
Publish is locked until it is done.

**Private tab.** The state and dates, "Ask for a new certificate" (at any time),
and "I saw the certificate" for one shown in person or on WhatsApp: a tick and
the expiry date, no file. "Add a shop" has the same tick; it is optional there.
Before anything was checked, or after it expired, the first button is "Send a
reminder" instead: the shop's page already asks, so there is nothing to ask for
again.

**Messages for WhatsApp.** The owner copies or opens them; nothing is sent by
itself. There is one for a new shop, a card that was taken off the site, a live
card that was never checked, "Ask for a new certificate", an expired one and a
rejected one.

**Shops without premises.** The owner approves the application first, without the
address. The certificate and the address are checked once, after the upload. The
WhatsApp message that asked for a photo of the certificate goes away. A shop that
wants to close its premises is asked for a new certificate on its page, and the
owner ticks "The SSM address is confirmed" as now. A Sdn. Bhd. or PLT
certificate has no address, so the owner checks that with SSM before ticking.

**OpenBot** tells the owner, once each:

- "{shop} hantar sijil SSM untuk disemak."
- "Sijil SSM {shop} luput pada 23 Januari 2027." (30 days before)
- "Sijil SSM {shop} sudah luput pada 23 Januari 2027. Kad masih dipaparkan."
- "{shop} belum hantar sijil SSM baharu. Kad masih dipaparkan." (14 days after,
  or on the date given with "Give 14 days")
- "Sijil SSM {shop} perlu disemak semula." (12 months, no expiry date)

The last four are only for live cards. The daily list counts certificates to
check and expired ones. The script on the owner's side does not change.

## What we keep

- **The file:** deleted as soon as the owner verifies or rejects it, when the
  shop replaces it, when the partnership ends, and after 30 days unchecked. If
  the bucket can't be reached, the file can't be opened any more and the daily
  tidy-up tries again.
- **Kept:** the SSM number, the expiry date, the date we checked. The address on
  the certificate is never typed or stored.
- **Who can open it:** the owner only, by a link that stops after 10 minutes. The
  shop's page never gets a link.

`privasi.html` changes in both languages. The sentences about a photo on WhatsApp
go away and this paragraph comes in:

> Setiap kedai rakan memuat naik sijil pendaftaran SSM di halaman kedainya supaya
> kami boleh mengesahkan perniagaan itu. PDF ditukar menjadi gambar dalam pelayar
> anda, dan gambar itu sahaja yang dihantar. Pelajar dan kedai lain tidak boleh
> melihatnya. Kami padam gambar itu selepas semakan, atau selepas 30 hari jika
> belum disemak. Kami simpan nombor SSM, tarikh luput dan tarikh semakan sahaja,
> bukan alamat pada sijil itu. Sijil yang ditunjukkan melalui WhatsApp juga kami
> padam selepas semakan.

> Every partner shop uploads its SSM registration certificate on its own page so
> that we can confirm the business. A PDF is turned into a picture in your
> browser, and only the picture is sent. Students and other shops can't see it.
> We delete the picture after checking, or after 30 days if we have not checked
> it. We keep only the SSM number, the expiry date and the date we checked, not
> the address on the certificate. A certificate shown on WhatsApp is also deleted
> after checking.

`rakan-reach.js` says the address will be checked on WhatsApp. It will say: "Jangan
tulis alamat rumah di sini. Selepas permohonan diluluskan, kami semak alamat SSM
pada sijil anda dan tidak menyimpannya."

## Approaches

**A. Turn the PDF into a picture in the shop's browser (recommended).** The API
receives one picture, as it does for shop photos.
- No PDF reader next to our database. No new part in the API.
- A Business Information PDF has more than 2 pages in the sample, so it is
  refused before it leaves the phone.
- Uploads stay small. Our pages reach the API through Netlify, which stops a
  request after 26 seconds
  ([docs](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies)); a
  10 MB PDF on a slow phone could fail there.
- Cost: a PDF library of about 550 KB compressed. It is downloaded only when a
  shop chooses a PDF. A very old phone may fail; then the shop sends a picture.

**B. Turn it into a picture on the server.** What was said during the questions.
Works on any phone, but adds a PDF reader to the API and sends the whole PDF
through Netlify's time limit.

**C. Pictures only.** Simplest, but SSM gives certificates as PDF, so most shops
would have to photograph a screen.

*A was tried in Chromium with three sample PDFs, under the site's own security
header: all were readable, 0.4 seconds each, under 2 seconds with the processor
slowed 6 times, 230 to 600 KB per certificate. Not yet tried on a real phone.*

## How it is built

**One picture per certificate.** The browser draws each page at 2,000 pixels on
the long side; two pages go under each other in one JPEG of at most 3 MB. A
photographed certificate is made smaller the same way. The API redraws it like
every upload, so nothing hidden in the file survives.

**Database** (one SQL, safe to run twice, run by the owner before the API merge):
- `partner_certificates`: `id`, `partner_id`, `gone`, `created_at`. At most one
  row per shop that is not `gone`. The file is `certificates/{id}.webp` in the
  existing private bucket.
- `partners` gets `cert_checked_on`, `cert_expires_on`, `cert_asked_on`,
  `cert_wait_until`, `cert_reason`. `address_checked_on` may be empty: a shop
  without premises has none until its certificate is checked.
- `admin_log` accepts five new actions: verify, reject, ask, seen, wait.

**API**

| Route | Does |
|---|---|
| `POST /rakan-api/certificate` | the shop's picture; replaces one that waits. 5 a minute, 20 a day |
| `GET /rakan-api/me` | also gives the state, dates and reason; never a link |
| `GET /admin-api/partners/{id}/certificate` | a fresh 10-minute link, made when the owner opens the card |
| `POST …/certificate/verify`, `/reject` | name the file that was looked at; refused if the shop has sent another since |
| `POST …/certificate/ask`, `/seen`, `/wait` | the other three admin actions |

- One function gives the state; the shop's page, the admin, the publish check and
  OpenBot all use it.
- `publish()` adds `certificate` to what is missing, unless the card is already
  live. Approving changes of a live card is never blocked.
- Changing the SSM number in the Private tab clears the check, because it was
  for the old number. A live card stays live.

**Site**
- `rakan-ssm.js`, `rakan-ssm.css`: the upload page and the reminder card.
  `rakan-shop.js` gets the step and the row.
- The PDF library is Mozilla's pdf.js, build for older browsers, exact version,
  Apache-2.0, served from our own site and listed in `THIRD_PARTY.md`. The
  security header does not change.
- `admin-ssm.js`, `admin-ssm.css`: the two Today cards, the step, the box in the
  Private tab, the messages. `admin-rakan.js` only places them.
- `docs/specs/shops-without-premises.md` changes where it speaks of WhatsApp.
- **Also fixed here:** red badges in the admin ("Rejected", "Off, date passed")
  are squeezed into a 32-pixel circle, because the step numbers use the same
  class name.

**Order.** SQL by the owner, API PR, then the site PR. The two PRs are merged one
after the other: in between, a new shop can't be published, and live cards are
not affected. To go back, undo the site PR and the API PR; the new columns do no
harm.

**Existing shops.** Live shops stay live and see the reminder card. Approved
shops that are not live yet must upload first. Nothing is moved or changed by
hand.

## Tests

- **API:** every state on its first and last day; publishing with none, valid,
  expired and no-date certificates; a live card in every state stays live; one
  shop can't reach another's certificate; no link in the shop's answers; a file
  replaced while the owner looks at it; the file is gone after verify, reject,
  replace, end and 30 days, and when the bucket is down; the OpenBot notices.
- **Site:** every state of the mockup in BM and EN, light and dark, phone and
  computer; picture, PDF, 3-page PDF, broken PDF, wrong type, over 10 MB; lost
  internet; the PDF library is not downloaded before a PDF is chosen; no step or
  reminder without the API's answer; accessibility and tap sizes; `privacy.cjs`.
- **By the owner after going live:** upload a PDF and a photo from a real phone
  with the test shop, verify one and reject one.

## Decided while writing this

Not asked in the 16 questions; approved with this document.

1. PDF is turned into a picture in the browser, not on the server (approach A).
2. A card that was taken off the site needs a checked certificate to come back.
3. A new SSM number needs a new check.
4. A certificate that expires today can't be verified.
5. A Sdn. Bhd. or PLT without premises: the owner checks the address with SSM.
6. The tick "I saw the certificate" is optional in "Add a shop"; without it the
   shop uploads like the others.
