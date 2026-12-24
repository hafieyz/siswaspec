# Photos on reviews: design

Status: waiting for the owner's approval (2026-12-24). Nothing is built.

## Why

Reviews in Teroka are text only, and a junior can do little with them. The
owner wants them to be more interactive, starting with an optional photo from
the senior. Our reading: a photo of the real laptop on a real desk makes a
review easier to trust.

## What we are making

A senior can add one photo of their own laptop when posting a review. The owner
approves it. Then it shows on that review's card in Teroka and opens large when
tapped.

**Goals**
- Adding a photo is optional and never blocks a review.
- No photo is public before the owner approves it.
- The owner can remove a photo and keep the review.

**Not in this piece**
- "Tanya senior ini" and quick taps ("Saya pun guna laptop ni"): later, each
  with its own design.
- Photos on Utama, in Bandingkan or in WhatsApp shares.
- More than one photo, adding a photo to an old review, email alerts.

**This has failed if**
- a face, student card or rude picture appears without approval;
- a photo's hidden location reaches the site or our storage;
- a senior loses a written review because of a photo problem.

## Approaches

**Teroka card** (the owner chose A from mockups)
- **A. Wide photo at the top edge: chosen.** Most eye-catching. Accepted cost:
  empty space in cards beside it that have no photo, and about 200px more
  scrolling per photo card on phones.
- B. Wide photo under the name: names line up, same empty space.
- C. Small photo beside the review: no gaps, less eye-catching. Recommended,
  not chosen. Changing to it later needs no change to stored photos.

**Storage** (the owner chose Railway)
- **Railway bucket: chosen.** Private, beside the API, US$0.015 per GB a month,
  rounded up to a whole GB, so about 1.5 US cents a month until 1 GB. No charge
  for downloads straight from the bucket. Railway keeps no backups of buckets;
  accepted, because a lost photo leaves the review intact.
- Cloudflare R2: 10 GB free, but another service and set of keys.
- Inside the database: no new service, but it makes the database and its
  backups large.

**Checking** (the owner chose approval first)
- **Owner approves first: chosen.** Safe; a small job, and seniors wait.
- Show at once, hide after 3 reports: a bad photo is public until then.

## What people see

Malay and English for everything below. English copy is the builder's call.

### Kongsi, step 3 "Pengalaman"
- Under the review text: "Gambar laptop anda (pilihan)", a "Tambah gambar"
  button, "JPG, PNG atau WebP, sehingga 10 MB".
- Hint: "Elakkan muka, kad pelajar atau skrin peribadi. Gambar disemak dahulu
  sebelum dipaparkan."
- After choosing: preview, "Tukar", "Buang".
- Wrong type, over 10 MB or unreadable (some iPhone files): a clear message at
  the field. The senior can choose another or post without one.
- The photo is not kept in the saved draft. After a page reload it must be
  chosen again.

### After posting
| What happened | Message |
|---|---|
| No photo | today's message |
| Photo sent | "Ulasan anda sudah dipaparkan. Gambar akan muncul selepas disemak." |
| Review saved, photo failed or paused | "Ulasan anda sudah dipaparkan, tetapi gambar tidak dapat dihantar." |
| Review failed | today's error; the form and photo stay |

### Teroka
- A card with an approved photo shows it across the top edge, 16:9, cropped to
  fit. The space is reserved so nothing jumps. Photos load only when near the
  screen.
- Cards without a photo do not change. No grey placeholder.
- Tapping opens the full, uncropped photo with the laptop name and
  "Gambar oleh {nama}, {universiti}". Close with the button, Escape or a tap
  outside; focus returns to the card.
- Screen readers hear "Gambar {laptop} oleh {nama}".
- If a photo fails to load, it is removed and the card looks like any other.

### Admin page: new "Photos" tab
- Count of waiting photos on the tab. Oldest first, each with the photo, laptop,
  reviewer's name and review text.
- **Approve** shows it in Teroka. **Reject** asks once, then deletes it for good.
- Below: approved photos, newest first, each with **Remove photo** (asks once,
  deletes the photo, keeps the review).
- Every action goes in the admin log.

## Rules

- **One photo per review,** sent only by the browser that has just posted it.
  There are no accounts, so the reply to a new review includes a one-time code
  that allows one upload within 30 minutes. Only a scrambled copy of the code is
  stored. The code is never listed with reviews.
- **Shrunk twice.** The phone turns the photo the right way up and shrinks it to
  1,600px on its long side before sending. The server does not trust that: it
  checks the file is a real picture, sets a size limit in bytes and in pixels,
  and makes fresh copies (1,600px and about 800px). The file as received is
  never stored, so hidden details such as location are gone.
- **Limits:** 3 uploads a minute and 20 a day per connection. When 200 photos
  are waiting, uploads pause; reviews keep working.
- **Who can see a photo:** the public only when both the photo and its review
  are approved. A review hidden by 3 reports or by the owner hides its photo;
  unhiding brings it back.
- **How it is served:** the site asks our API, which checks the rule above and
  passes the browser to a short-lived private link (10 minutes) to the bucket.
  So a hidden photo's old link can work for up to 10 minutes. A rejected or
  removed photo is deleted, so its link stops at once, though a browser that
  already loaded it may keep its own copy.
- **Reject and Remove** delete both copies in the bucket. If the bucket cannot be
  reached, the photo stays hidden, the owner sees an error and can try again.
- **Off switch:** without bucket settings, the API answers "photos not
  available" and everything else works.
- Names and reviews still render as text, never HTML.

## Privacy page
Add, in both languages: what we store, that location details are removed, that
the owner checks photos first, that rejected photos are deleted, and that
hello@siswaspecs.com is where to ask for removal.

## Build order: three pull requests
1. **API and storage** (`siswaspec-api`). A new table for photos and upload
   codes, upload and view routes, admin routes. Reviews gain "has an approved
   photo".
2. **Admin tab** (`siswaspec`).
3. **Kongsi, Teroka and privacy page** (`siswaspec`). Students see nothing new
   until this one.

The site's security rules must allow pictures from the API and from the
bucket's exact address, with no wildcard.

**The owner does, with written steps**
- Before PR 1 goes live: create the bucket in Railway, connect its settings to
  the API service, run one database change. No keys in chat.
- Right after PR 3 goes live: post a real review of their own laptop with a photo,
  approve it, then try Remove photo. (The API accepts posts only from the live
  site, so this cannot be tried earlier.)

## Checks
- API tests use a throwaway database and a pretend bucket, never production.
  They cover: code missing, wrong, used, expired; not a picture; too large;
  location removed; not public while waiting, rejected or review hidden; limits;
  bucket down.
- Browser tests cover each message above, no sideways scroll at 320px, keyboard
  use, both languages, light and dark.
- Live checks never post. The owner's own test photo is the only real upload.

## Checked in Railway's documentation (2026-12-24)
- Buckets are private; redirecting to a short-lived link is Railway's own
  suggested way to serve files.
- The address is `https://<bucket name>.t3.storageapi.dev`, so the site can allow
  that one address exactly. Copy the real one from the bucket's Credentials tab.
- Settings: `BUCKET`, `ENDPOINT`, `REGION`, `ACCESS_KEY_ID`,
  `SECRET_ACCESS_KEY`, connected to the API service inside Railway.
- Passing the project's hard usage limit suspends the bucket. Photos then fail
  to load, and cards fall back to no photo.

## Left to the builder
Table and route names, picture format and quality, wording of small errors, and
the look of the admin tab, following what each repo already does.
