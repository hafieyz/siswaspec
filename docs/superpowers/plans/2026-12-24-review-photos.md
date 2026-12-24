# Photos on Reviews Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A senior can add one optional photo to a review; the owner approves it in the admin page; it then shows across the top of the review's card in Teroka.

**Architecture:** The API returns a one-time upload code with a new review, cleans the uploaded photo, and stores two copies in a private Railway bucket. Public photos are served by redirecting to a 10-minute signed link after checking that photo and review are both approved. The admin page and the site only talk to our API.

**Tech Stack:** FastAPI, psycopg, slowapi, Pillow 13.0.0, boto3 1.45.8 (`siswaspec-api`); vanilla JS, Playwright (`siswaspec`).

**Spec:** `docs/superpowers/specs/2026-12-24-review-photos-design.md` (repo `siswaspec`)

## Global Constraints

- Three draft PRs, in order: A `siswaspec-api`, B admin tab, C Kongsi/Teroka/privacy (both `siswaspec`). Never merge, mark ready or change Railway/Netlify without the owner's word.
- Tests use a throwaway Postgres and a fake bucket. Never production, never a real upload.
- Photos off (any bucket setting missing) or migration not run: reading and posting reviews must work exactly as today.
- One photo per review; code valid 30 minutes, one use; only its hash stored; never listed with reviews.
- Limits: 3 uploads a minute and 20 a day per connection; uploads pause at 200 waiting.
- Picker: JPG, PNG, WebP up to 10 MB; shrunk to 1,600px on the phone. Server: at most 3 MB and 12 million pixels; stores 1,600px and 800px copies only; never the file as received.
- Signed links last 600 seconds.
- User text renders as text, never HTML. Malay and English for all site copy. No sideways scroll at 320px; touch targets 44px.
- CSP: exact hosts, no wildcard, one new ADR per PR that changes it.
- Commit trailers and `graphify update .` as in earlier work.

## Review Focus

1. API deployed with bucket settings but before the migration: reviews still load and post (Task 3 test).
2. A phone photo taken sideways: shown the right way up (Task 1 test).
3. The same upload sent twice (slow network, double tap): one photo, no error page (Task 3 test).
4. The bucket fails halfway through a delete: photo is not public, the owner can retry (Task 4 test).
5. Senior chooses a photo, then the review is refused: text and photo both stay for the retry (Task 7 test).

## Files

| Repo | File | Job |
|---|---|---|
| api | `migrations/2026-12-24_review_photos.sql` | tables, wider admin log actions |
| api | `photo_image.py` | bytes in, clean copies out; no I/O |
| api | `photo_store.py` | the bucket: put, delete, signed link |
| api | `photos.py` | codes, status rules, database work |
| api | `main.py`, `admin.py`, `db.py`, `models.py` | routes and `hasPhoto` |
| api | `docs/review-photos-setup.md` | the owner's steps |
| site | `admin.html`, `admin.js`, `admin.css` | Photos tab |
| site | `review-photo.js` | shrink, picker, card photo, large view |
| site | `app.js`, `index.html`, `styles.css`, `i18n/*.json`, `privasi.html`, `_headers` | wiring, copy, privacy, CSP |

---

# PR A: `siswaspec-api`, branch `feat/review-photos`

### Task 1: Clean an uploaded picture

**Files:** Create `photo_image.py`; modify `requirements.txt` (`pillow==13.0.0`), `dev/test-local.sh` (add `test_photos.py` to the pytest line); test `test_photos.py`.

**Interfaces produced:**
- `MAX_BYTES = 3_000_000`, `MAX_PIXELS = 12_000_000`
- `class BadPhoto(ValueError)`
- `clean(data: bytes) -> tuple[bytes, bytes]`: (full 1,600px, card 800px), both WebP quality 80, long side capped, never enlarged.

- [ ] **Step 1: Failing tests** (build pictures in memory with Pillow)

```python
def test_clean_sizes():            # 3000x2000 JPEG in
    full, card = clean(jpeg(3000, 2000))
    assert size(full) == (1600, 1067) and size(card) == (800, 533)
    assert fmt(full) == fmt(card) == 'WEBP'
def test_small_not_enlarged():     assert size(clean(jpeg(600, 400))[0]) == (600, 400)
def test_location_removed():       # JPEG with GPS EXIF, bytes b'SECRETGPS' in UserComment
    assert all(not opened(b).getexif() and b'SECRETGPS' not in b for b in clean(jpeg_with_gps()))
def test_sideways_turned():        # 400x300 with EXIF Orientation 6
    assert size(clean(jpeg_oriented(400, 300, 6))[0]) == (300, 400)
def test_png_and_webp_accepted():  # transparent PNG becomes opaque
@pytest.mark.parametrize('data', [b'', b'<svg/>', b'<html>', jpeg(100, 100)[:200], gif()])
def test_not_a_photo(data):        # raises BadPhoto
def test_too_many_pixels():        # 4000x3001 raises BadPhoto, checked before decoding
```

- [ ] **Step 2:** `python -m pytest -q test_photos.py` → FAIL, no module `photo_image`.
- [ ] **Step 3:** Implement. `Image.open(..., formats=['JPEG', 'PNG', 'WEBP'])`; check `width * height` before `load()`; `ImageOps.exif_transpose`; paste on white; save without `exif`, `icc_profile` or `xmp`. Turn every Pillow, `OSError` and decompression-bomb error into `BadPhoto`.
- [ ] **Step 4:** Same command → PASS. **Step 5:** Commit `feat: clean uploaded review photos`.

### Task 2: Bucket and migration

**Files:** Create `photo_store.py`, `migrations/2026-12-24_review_photos.sql`; modify `requirements.txt` (`boto3==1.45.8`); test `test_photos.py`.

**Interfaces produced:**
- `photo_store.enabled() -> bool`: all of `PHOTO_BUCKET`, `PHOTO_ENDPOINT`, `PHOTO_REGION`, `PHOTO_ACCESS_KEY_ID`, `PHOTO_SECRET_ACCESS_KEY` set, read on each call.
- `put(key: str, data: bytes) -> None`, `delete(keys: list[str]) -> None`, `signed_url(key: str) -> str`, `class StoreDown(Exception)`, `LINK_SECONDS = 600`.
- Object keys: `reviews/<file_key>-full.webp`, `reviews/<file_key>-card.webp`.

Migration (idempotent, one transaction):

```sql
create table if not exists submission_photos (
    submission_id text primary key references laptop_submissions(id) on delete cascade,
    file_key      text not null unique check (file_key ~ '^[0-9a-f]{32}$'),
    status        text not null default 'pending' check (status in ('pending','approved','deleting')),
    created_at    timestamptz not null default now(),
    approved_at   timestamptz
);
create table if not exists photo_upload_codes (
    submission_id text primary key references laptop_submissions(id) on delete cascade,
    code_hash     text not null check (length(code_hash) = 64),
    expires_at    timestamptz not null
);
alter table admin_log drop constraint if exists admin_log_action_check;
alter table admin_log add constraint admin_log_action_check check (action in
    ('login','logout','hide','unhide','photo-approve','photo-reject','photo-remove'));
```

- [ ] **Step 1: Failing tests** (a stub client in place of boto3, no network)

```python
def test_enabled_needs_all_five():  # each missing in turn -> False
def test_signed_url_host_and_life(): # real boto3 signing, made-up keys
    u = urlsplit(photo_store.signed_url('reviews/a-card.webp'))
    assert u.netloc == 'photos-x1.t3.storageapi.dev' and 'X-Amz-Expires=600' in u.query
def test_put_is_webp():             # ContentType == 'image/webp'
def test_errors_become_store_down(): # put and delete, including per-key errors in the delete reply
```

- [ ] **Step 2:** `python -m pytest -q test_photos.py` → the four new tests FAIL.
- [ ] **Step 3:** Implement with virtual-host addressing, `s3v4`, 5 s connect and 15 s read timeouts, 2 attempts.
- [ ] **Step 4:** `bash dev/test-local.sh` → all pass, migration applied. Then apply the migration file a second time to a throwaway database → no error. **Step 5:** Commit `feat: photo bucket and tables`.

### Task 3: Upload and view

**Files:** Create `photos.py`; modify `main.py`, `db.py` (`submission_out`), `models.py` (`SubmissionOut.hasPhoto: bool = False`); test `test_photos.py`.

**Interfaces**
- Consumes: Tasks 1 and 2.
- Produces, in `photos.py`: `issue_code(submission_id) -> str | None` (None when off or on any database error, logged); `save(submission_id, code, data) -> None`; `public_url(submission_id, size) -> str | None`; `class BadCode`, `class Paused`; `WAITING_MAX = 200`.
- Routes:
  - `POST /api/submissions` adds `photoCode` to its reply when `issue_code` returns one. Issued after the review is committed. Honeypot replies never carry one.
  - `POST /api/submissions/{id}/photo`, raw body, header `X-Photo-Code` → 201 `{"accepted": true}`; 403 bad code; 413 over `MAX_BYTES` (stop reading at the cap); 422 not a photo; 429; 503 off, paused, or bucket down.
  - `GET /api/submissions/{id}/photo?size=card|full` → 302 to the signed link with `Cache-Control: private, max-age=300`; 404 otherwise.
- CORS `allow_headers` gains `X-Photo-Code`. Limits from env with defaults `SISWASPEC_PHOTO_LIMIT='3/minute;20/day'`, `SISWASPEC_GLOBAL_PHOTO_LIMIT='30/minute'`, `SISWASPEC_PHOTO_READ_LIMIT='600/minute'` (a campus shares one connection and a page shows many photos).

Order inside `save`, so that no failure loses the code or leaves a public photo: check waiting count → check code hash and expiry with `hmac.compare_digest` → `clean` → `put` both → one transaction that deletes the code row `returning` and inserts the photo as `pending`. If that delete returns nothing, delete the two new objects and raise `BadCode`. Run it off the event loop.

- [ ] **Step 1: Failing tests** (`FakeStore`, a dict with a `down` switch, patched over `photo_store`)

```python
def test_review_reply_has_code_only_when_on()
def test_upload_waits_for_approval():     # 201; hasPhoto False; GET photo 404
def test_code_rules():                    # missing, wrong, other review's, expired (31 min) -> 403
def test_failed_upload_keeps_code():      # 422 then a good photo with the same code -> 201
def test_same_upload_twice():             # second -> 403, one row, two objects in the store
def test_two_uploads_at_once():           # two threads -> [201, 403], two objects left
def test_too_big_413(); def test_not_photo_422(); def test_bucket_down_503_keeps_code()
def test_paused_at_200():                 # 503, and POST /api/submissions still 201
def test_public_needs_both_approved():    # pending 404; approved 302; review hidden 404 and unlisted; unhidden 302
def test_redirect_headers():              # max-age=300, Location from the store
def test_code_never_listed():             # 'photoCode' not in GET /api/submissions text
def test_off_or_no_tables():              # settings missing; then settings present with both tables renamed:
                                          # GET 200, POST 201 without photoCode, upload 503
def test_limits():                        # defaults parse to 3/minute and 20/day; 4th upload in a minute 429
def test_cors_allows_code_header()
```

- [ ] **Step 2:** `bash dev/test-local.sh` → new tests FAIL.
- [ ] **Step 3:** Implement. `GET /api/submissions` joins `submission_photos` only when `enabled()`, and on `UndefinedTable` runs today's query instead.
- [ ] **Step 4:** `bash dev/test-local.sh` → all pass. **Step 5:** Commit `feat: upload and serve review photos`.

### Task 4: Admin routes and owner's steps

**Files:** Modify `admin.py`, `photos.py`, `README.md`; create `docs/review-photos-setup.md`; test `test_photos.py` (reuse `env`, `client`, `signed_in` from `test_admin`).

**Interfaces produced** (all behind `require_admin`; writes also `require_write`):
- `GET /admin-api/photos` → `{"waiting": [...], "approved": [...]}`. Waiting = `pending` and `deleting`, oldest first; approved newest first; 200 each. Item: `{submissionId, author, title, text, status, reviewStatus, createdAt, cardUrl, fullUrl}` with signed links.
- `POST /admin-api/photos/{submission_id}/approve` → `{"status": "approved"}`; only from `pending`.
- `POST /admin-api/photos/{submission_id}/delete` → `{"status": "deleted"}`. Commit `deleting`, delete both objects, then delete the row. Bucket down → 503 and the row stays `deleting`.
- Unknown photo 404. Photos off or tables missing 503. Log `photo-approve`, `photo-reject` (was pending) or `photo-remove` (was approved), kind `submission`.

- [ ] **Step 1: Failing tests**

```python
def test_admin_photos_need_login_and_write_headers()   # 401, 403
def test_lists_and_order()
def test_approve_makes_public()                         # then GET photo 302, hasPhoto True
def test_reject_deletes_for_good()                      # row gone, store empty, log photo-reject
def test_remove_keeps_review()                          # review still listed, hasPhoto False, log photo-remove
def test_bucket_down_during_delete():                   # 503; GET photo 404; listed as 'deleting'; retry succeeds
def test_cannot_approve_deleting()                      # 404
```

- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement.
- [ ] **Step 4:** Write the setup guide: create the bucket (region cannot be changed later); run the migration; add the five `PHOTO_*` variables as references to the bucket's `BUCKET`, `ENDPOINT`, `REGION`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`; copy only the bucket's public address for the site's CSP; how to switch photos off (remove `PHOTO_BUCKET`); remove a photo in the admin page before deleting a review by SQL. No keys in chat.
- [ ] **Step 5:** `bash dev/test-local.sh` → all pass. Commit, push, open draft PR A.

**Owner, before merging A:** migration first, then bucket and variables. With no variables, merging changes nothing.

---

# PR B: `siswaspec`, branch `feat/admin-photos` (after A is live)

### Task 5: Photos tab

**Files:** Modify `admin.html`, `admin.js`, `admin.css`, `_headers`; create `docs/adr/0021-review-photo-bucket.md`, `tests/browser/admin-photos.cjs`; modify `tests/browser/admin.cjs` (its fake API answers `photos`), `tests/browser/README.md`.

**Interfaces:** Consumes Task 4's routes. CSP `img-src` gains the bucket's exact address, which the owner copies from its Credentials tab. **Stop and ask if it is not known.**

- [ ] **Step 1: Failing browser test** with a fake `/admin-api` and a data-URL picture. Assert:
  - a fourth tab "Photos (2)" counting waiting only; arrow keys, Home and End reach it;
  - each waiting card shows photo, laptop, name, review text, **Approve**, **Reject**; markup in a name shows as text;
  - Approve moves the card to "Approved photos" without a reload; count drops;
  - Reject and **Remove photo** first show "Delete this photo for good?" with **Delete** and **Cancel**; Cancel sends nothing and returns focus;
  - 503 on delete: "Couldn't delete. Try again.", card stays; a `deleting` card offers only **Delete**;
  - list 503: "Photos are not set up yet."; the other tabs still work;
  - a photo that fails to load says "Photo didn't load."; a hidden review is labelled "Review hidden";
  - the log reads "Approve photo", "Reject photo", "Remove photo"; no sideways scroll at 320px; served with the real CSP, the bucket address is allowed.
- [ ] **Step 2:** Run it → FAIL. **Step 3:** Implement with the page's own `element`, `authenticated`, `notify` and `setSaving`.
- [ ] **Step 4:** Run `admin-photos`, `admin`, `admin-overview`, `npm run check:csp`, `npm run test:scripts` → pass. **Step 5:** Commit, push, open draft PR B.

---

# PR C: `siswaspec`, branch `feat/review-photos` (after B is live)

### Task 6: Photo picker in Kongsi

**Files:** Create `review-photo.js` (loaded before `app.js`); modify `index.html`, `styles.css`, `i18n/ms.json`, `i18n/en.json`; test `tests/browser/share-photo.cjs`.

**Interfaces produced** on `window.ReviewPhoto`:
- `init()`, `clear()`, `current() -> Blob | null` (JPEG, long side at most 1,600px, at most 3 MB), `ready() -> Promise<void>` (settles when shrinking ends).

Read the file as a `data:` address and preview on a canvas, so the CSP needs no `blob:`.

Copy: "Gambar laptop anda (pilihan)", "Tambah gambar", "JPG, PNG atau WebP, sehingga 10 MB", "Gambar sedia dihantar", "Tukar", "Buang", "Elakkan muka, kad pelajar atau skrin peribadi. Gambar disemak dahulu sebelum dipaparkan." Errors: "Pilih gambar JPG, PNG atau WebP.", "Gambar melebihi 10 MB. Pilih gambar lain.", "Gambar ini tidak dapat dibaca. Cuba gambar lain, atau hantar ulasan tanpa gambar."

- [ ] **Step 1: Failing browser test:** field sits after the review box in step 3; a 3000x2000 JPEG gives a preview and a blob 1,600px wide; a sideways JPEG comes out upright; a JPEG with GPS gives a blob without it; Buang clears and returns focus to "Tambah gambar"; the three errors appear at the field and are announced; a bad second choice keeps the first photo; posting with no photo is unchanged; draft after reload has text but no photo; both languages, light/dark, 320px, 44px targets, keyboard only.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run with every browser test that opens the Kongsi form (`grep -l share-form tests/browser/*.cjs`) → pass. **Step 5:** Commit.

### Task 7: Send the photo

**Files:** Modify `app.js` (`handleFormSubmit`, `apiFetch` takes an optional `timeoutMs`); test `tests/browser/share-photo.cjs`.

**Interfaces:** Consumes `ReviewPhoto`, and `photoCode` and the upload route from Task 3.

- [ ] **Step 1: Failing tests** with a faked API:
  - no photo: one POST, today's message;
  - photo: review first, then the photo to `/api/submissions/<server id>/photo` with `X-Photo-Code`; "Ulasan anda sudah dipaparkan. Gambar akan muncul selepas disemak.";
  - no `photoCode`, or upload 403/413/422/429/503/no network: "Ulasan anda sudah dipaparkan, tetapi gambar tidak dapat dihantar."; the review was posted once and the form is cleared;
  - review 422 or no network: today's error, text and photo both still there, retry sends both;
  - button stays disabled until both finish; the code is never saved in the browser.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; upload timeout 30,000 ms; await `ready()` first. **Step 4:** Run → PASS. **Step 5:** Commit.

### Task 8: Photo on the Teroka card (option A)

**Files:** Modify `app.js` (`coerceSubmissions` keeps `hasPhoto: s.hasPhoto === true`; card render), `review-photo.js`, `index.html` (one `<dialog id="photo-view">`), `styles.css`, `_headers` (`img-src` gains `https://api-production-60dc.up.railway.app`), i18n; create `docs/adr/0022-review-photos-from-api.md`; test `tests/browser/review-photos.cjs`.

**Interfaces produced:** `ReviewPhoto.cardButton(submission) -> HTMLElement | null`, `ReviewPhoto.open(submission, returnTo: HTMLElement)`.

- [ ] **Step 1: Failing browser test:**
  - `hasPhoto` card: a button is the card's first child, reaching both side edges and the top, 16:9, `loading="lazy"`, alt "Gambar {laptop} oleh {nama}"; card height does not change when the photo arrives;
  - other cards have the same HTML and height as before; no placeholder;
  - only `size=card` is asked for until a tap, then `size=full`;
  - the large view is uncropped with laptop name and "Gambar oleh {nama}, {universiti}"; closes by button, Escape and a tap outside; focus returns to the card;
  - failed card photo: the button is removed; failed large photo: "Gambar tidak dapat dibuka.";
  - markup in names stays text; nothing in Utama, Bandingkan or shared text; both languages, light/dark, 1280, 390, 320px; real CSP.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run with `audit-a11y`, `hallmark-fixes`, `sizes`, `i18n` → pass. **Step 5:** Commit.

### Task 9: Privacy page and finish

**Files:** Modify `privasi.html` (both languages, new date), `tests/browser/README.md`; test `tests/browser/privacy.cjs`.

- [ ] **Step 1: Failing test:** both languages say photos are optional, location details are removed, photos are checked first, rejected photos are deleted, and email hello@siswaspecs.com for removal.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Add a "Gambar laptop" / "Laptop photos" section, and photos to the "how long we keep it" and removal lines. **Step 4:** All normal local checks → pass. **Step 5:** Commit, push, open draft PR C.

**Owner, right after merging C:** the API accepts posts only from the live site, so the first real photo is sent there. Post a real review of your own laptop with a photo, approve it, look at it in Teroka, then try Remove photo. If anything is wrong, removing `PHOTO_BUCKET` in Railway switches photos off without touching reviews.

**After each merge:** live checks in both languages, desktop and phone, with every POST blocked.
