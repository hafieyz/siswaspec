# Admin Dashboard v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private `siswaspecs.com/admin` page where the owner signs in with a password and a Google Authenticator code and hides or unhides students' posts, with every action logged.

**Architecture:** Admin routes live in the existing FastAPI service (`siswaspec-api`) under `/admin-api`, with standard-library auth (scrypt password, RFC 6238 TOTP, HMAC-signed cookie). The site serves a static `admin.html` and Netlify forwards `/admin-api/*` to Railway, so the session cookie belongs to `siswaspecs.com` and is HttpOnly.

**Tech Stack:** Python 3 / FastAPI / psycopg 3 / Postgres (API); vanilla HTML/CSS/JS, Netlify, Playwright (site); Node standard library (setup script).

**Spec:** `docs/specs/admin-dashboard.md` (site repo)

## Global Constraints

- No new Python or npm dependencies. Standard library only for auth.
- Never run tests or scripts against the production database or API; API tests run only through `dev/test-local.sh`.
- Secrets never in the repo, chat, CI logs or test fixtures (tests use made-up values generated in the test).
- Railway variables: `ADMIN_PASSWORD_HASH`, `ADMIN_TOTP_SECRET`, `ADMIN_RECOVERY_HASHES`, `ADMIN_SESSION_KEY`. Any missing → every `/admin-api` route answers 503.
- Password hash format `scrypt$16384$8$1$<salt b64>$<hash b64>`, dklen 32. TOTP: SHA-1, 6 digits, 30 s step, accept steps −1, 0, +1. Recovery hash: SHA-256 hex of the code.
- Cookie `__Host-ss_admin`, HttpOnly, Secure, SameSite=Strict, Path=/, no Domain, 8 hours. Value `<expiry>.<hex HMAC-SHA256(ADMIN_SESSION_KEY, str(expiry))>`.
- Writes need header `X-Admin: 1` and `Origin` in `SISWASPEC_ALLOWED_ORIGINS`.
- Lockout: 5 failures (password or code) → login locked 15 minutes, globally.
- Hide → `status='rejected'`; unhide → `status='approved'` and delete that post's `post_reports` rows. `is_seed` rows never listed or changed.
- Students' text is rendered with `textContent`, never `innerHTML`.
- Site page: English only, no inline scripts or styles blocks needing new CSP, no outside hosts, works at 390px.
- Commits end with the session's Co-Authored-By / Claude-Session trailers; PRs are drafts; no merge without the owner's yes.

## Review Focus

1. Cookie not sent back over the test client's http base URL (Secure flag) → tests must use `TestClient(app, base_url='https://testserver')`; covered in Task 3.
2. Clock skew at a step boundary: a code from the previous 30 s step must still work, and a used step must not work again even inside the window → Task 1 and Task 2 tests.
3. A hidden question whose answers are still `approved`: the Hidden list shows the question; answers are untouched (no cascade) → Task 4 test asserts answers keep their status.
4. Concurrent wrong logins racing the counter → failures are counted with a single `update ... returning` so 5 is exact → Task 2 test.
5. A post text containing `<img src=x onerror=...>` must show as text on the page → Task 7 browser test.

---

## PR 1: API (`/home/user/siswaspec-api`, branch `feat/admin-api`)

### Task 1: Auth primitives (`admin_auth.py`)

**Files:**
- Create: `admin_auth.py`
- Test: `test_admin_auth.py` (pure, no database; runs with plain `pytest test_admin_auth.py`)

**Interfaces:**
- Produces:
  - `hash_password(password: str, salt: bytes | None = None) -> str`
  - `verify_password(password: str, stored: str) -> bool` (constant time, False on malformed `stored`)
  - `totp(secret_b32: str, step: int) -> str` (6 digits)
  - `matching_step(secret_b32: str, code: str, now: float) -> int | None` (the step in −1..+1 whose code matches, else None)
  - `recovery_hash(code: str) -> str`
  - `make_session(key: str, now: float, ttl: int = 8 * 3600) -> str`
  - `session_expiry(key: str, value: str, now: float) -> int | None` (expiry if valid and unexpired, else None)

- [ ] **Step 1: Write the failing tests** in `test_admin_auth.py`:
  - `test_totp_rfc6238_vectors`: secret `GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ` (ASCII `12345678901234567890`); `totp(s, 59 // 30) == '287082'`; `totp(s, 1111111109 // 30) == '081804'`; `totp(s, 1234567890 // 30) == '005924'`.
  - `test_matching_step_accepts_neighbours`: at `now=1111111109`, the code for step `now//30 - 1` returns that step; code for `now//30 + 2` returns None; `'abc'` and `'12345'` return None.
  - `test_password_roundtrip`: `verify_password('correct horse 12', hash_password('correct horse 12'))` is True; wrong password False; `stored='garbage'` False; hash starts with `scrypt$16384$8$1$`.
  - `test_session`: `v = make_session('k1', 1000)`; `session_expiry('k1', v, 1001) == 1000 + 28800`; `session_expiry('k1', v, 1000 + 28801) is None`; `session_expiry('k2', v, 1001) is None`; tampered expiry (`'99999999999.' + v.split('.')[1]`) is None; `'x'` is None.
  - `test_recovery_hash`: equals `hashlib.sha256(b'abcd-efgh').hexdigest()` for `'abcd-efgh'`.
- [ ] **Step 2:** `pytest test_admin_auth.py -q` → FAIL (`ModuleNotFoundError: admin_auth`).
- [ ] **Step 3:** Implement with `hashlib.scrypt(n=16384, r=8, p=1, dklen=32, maxmem=64*2**20)`, `hmac.compare_digest`, `base64.b32decode(secret, casefold=True)`, RFC 4226 dynamic truncation.
- [ ] **Step 4:** `pytest test_admin_auth.py -q` → all pass.
- [ ] **Step 5:** Commit `Admin: auth primitives (password, TOTP, recovery, session)`.

### Task 2: Migration and admin state store

**Files:**
- Create: `migrations/2026-12-13_admin.sql`, `admin_store.py`
- Test: `test_admin.py` (database; via `dev/test-local.sh`, which loads every migration)

**Interfaces:**
- Consumes: `db.pool()`.
- Produces (`admin_store.py`, each takes `now: float`):
  - `locked_until(now) -> float | None` (None when not locked)
  - `record_failure(now) -> int` (returns the failure count after this one; at 5 sets `locked_until = now + 900` and resets count)
  - `record_success() -> None` (count to 0)
  - `claim_step(step: int) -> bool` (True and stores it only if `step > last_step`)
  - `claim_recovery(hash_hex: str) -> bool` (True once per hash)
  - `log(action: str, ok: bool, kind: str | None = None, post_id: str | None = None, detail: str = '', ip_hash: str = '') -> None`
  - `recent_log(limit: int = 100) -> list[dict]` (`at, action, ok, kind, postId, detail`)

Migration: `admin_log(id bigserial pk, at timestamptz default now(), action text check (action in ('login','logout','hide','unhide')), ok boolean, kind text, post_id text, detail text check (length(detail) <= 200), ip_hash text)`; `admin_state(id int primary key check (id = 1), failures int not null default 0, locked_until timestamptz, last_step bigint not null default 0)` with `insert ... values (1) on conflict do nothing`; `admin_used_recovery(hash text primary key, used_at timestamptz default now())`. Wrapped in `begin; … commit;`, header comment saying to run it in Railway before merging.

- [ ] **Step 1: Write failing tests** in `test_admin.py` (each test resets `admin_state` row and truncates the two tables in a fixture):
  - `test_lockout_after_five`: four `record_failure(t)` → `locked_until(t) is None`; fifth → `locked_until(t) == t + 900`; `locked_until(t + 901) is None`.
  - `test_failures_counted_exactly`: 5 threads call `record_failure(t)` at once → locked (Review Focus 4).
  - `test_step_used_once`: `claim_step(100)` True, again False, `claim_step(99)` False, `claim_step(101)` True.
  - `test_recovery_once`: same hash True then False.
  - `test_log_roundtrip`: `log('hide', True, 'submission', 's1')` → `recent_log()[0]` has `action='hide', ok=True, postId='s1'`.
- [ ] **Step 2:** `dev/test-local.sh` → new tests FAIL (import error).
- [ ] **Step 3:** Implement; `record_failure` is one `update admin_state set failures = failures + 1 ... returning failures`, then the lock in the same transaction.
- [ ] **Step 4:** `dev/test-local.sh` → all pass (old and new).
- [ ] **Step 5:** Commit `Admin: migration and state store (lockout, used codes, log)`.

### Task 3: Login, logout, session routes and guards (`admin.py`)

**Files:**
- Create: `admin.py` (`router = APIRouter(prefix='/admin-api')`)
- Modify: `main.py` (`app.include_router(admin.router)`; leave every public route as is)
- Test: `test_admin.py`

**Interfaces:**
- Consumes: Task 1 and Task 2 functions; `main.ALLOWED_ORIGINS`, `main.reporter_hash`-style salted hash for `ip_hash` (reuse `main.IP_SALT` via a small helper, don't import main circularly: read `SISWASPEC_IP_SALT` the same way).
- Produces: `admin.now: Callable[[], float] = time.time` (tests monkeypatch it); dependency `require_admin(request) -> int` (returns expiry or raises 401); `require_write(request)` (403 unless `X-Admin: 1` and Origin allowed); `configured() -> bool`.
- Routes: `POST /login` `{password: str, code: str}` (pydantic, `max_length` 200 / 20) → 204 + cookie; 401 `{"detail":"Wrong password or code"}`; 429 `{"detail":"Locked","until":<iso>}`. `POST /logout` → 204 + expired cookie. `GET /session` → `{"expiresAt": <iso>}` or 401. Rate limit login `10/minute` per IP with the existing limiter.
- Login order: 503 if not configured → 429 if locked → check password and code (code: 6 digits via `matching_step` + `claim_step`; else recovery format `xxxx-xxxx` via `recovery_hash` in `ADMIN_RECOVERY_HASHES` + `claim_recovery`) → on failure `record_failure`, log `login` ok=False, 401 → on success `record_success`, log, set cookie.

- [ ] **Step 1: Write failing tests** (fixture sets the four env vars from values generated in the test: `hash_password('test-pass-1234')`, a random base32 secret, two recovery hashes, a random session key; `client = TestClient(main.app, base_url='https://testserver')`; headers `{'X-Admin': '1', 'Origin': 'https://siswaspecs.com'}`):
  - `test_unconfigured_503`: with `ADMIN_TOTP_SECRET` unset, `GET /admin-api/session` and `POST /admin-api/login` → 503; `GET /api/submissions` still 200.
  - `test_login_ok_then_session`: right password + `totp(secret, now//30)` → 204, `Set-Cookie` contains `__Host-ss_admin=`, `HttpOnly`, `Secure`, `SameSite=strict`, `Path=/`; then `GET /session` → 200.
  - `test_wrong_password_and_wrong_code_same_401` (same body for both).
  - `test_code_reuse_refused`: second login with the same code → 401.
  - `test_previous_step_accepted` (Review Focus 2): code for step −1 → 204.
  - `test_recovery_code_once`: recovery code works, second time 401.
  - `test_lockout_429`: 5 bad logins → 6th with right credentials → 429; after `admin.now` advances 901 s → 204.
  - `test_session_expires`: advance `admin.now` by 8 h + 1 s → `/session` 401.
  - `test_session_key_change_signs_out`: change `ADMIN_SESSION_KEY` → `/session` 401.
  - `test_write_needs_header_and_origin`: login without `X-Admin` → 403; with `Origin: https://evil.example` → 403.
  - `test_logout_clears`: `/logout` → 204, cookie cleared, `/session` 401.
  - `test_login_logged`: failed and good logins appear in `recent_log()`.
- [ ] **Step 2:** `dev/test-local.sh` → FAIL.
- [ ] **Step 3:** Implement. Env is read on each request (so tests and key rotation work without restart).
- [ ] **Step 4:** `dev/test-local.sh` → all pass.
- [ ] **Step 5:** Commit `Admin: login, logout, session and write guards`.

### Task 4: Post lists, hide, unhide, log routes

**Files:**
- Modify: `admin.py`
- Test: `test_admin.py`

**Interfaces:**
- Consumes: `require_admin`, `require_write`, `admin_store.log/recent_log`, `main.REPORT_TABLES` (copy the mapping into `admin.py` as `TABLES` to avoid importing main).
- Produces routes:
  - `GET /posts?list=reported|hidden|latest` (422 for other values) → `[{kind, id, author, title, text, questionTitle, status, reports, createdAt}]`. Author: `name` / `asked_by` / `answered_by`. Text: `review_text` (with `laptop_brand laptop_model` as `title`) / `question_title` as title + `question_body` / `body` (with `questionTitle` from the joined question). `reports` = count from `post_reports`. Reported: status `approved` and reports ≥ 1, by reports desc then newest. Hidden: status in (`pending`,`rejected`), newest first, limit 200. Latest: any status, newest 50. Always `is_seed = false` (all three tables have the column).
  - `POST /posts/{kind}/{id}/hide` and `/unhide` → `{"status": "rejected"|"approved"}`; 404 unknown kind or id; seed rows → 404. Unhide also `delete from post_reports where kind=%s and post_id=%s`. Logged.
  - `GET /log` → `recent_log(100)`.

- [ ] **Step 1: Write failing tests** (insert own rows, clean up after, like `test_api.py`):
  - `test_lists_need_login`: `/posts?list=latest` without cookie → 401.
  - `test_reported_list_order`: two approved posts with 1 and 2 reports → reported list order [2-report, 1-report], `reports` values right.
  - `test_hide_removes_from_public_and_unhide_restores`: hide a submission → `GET /api/submissions` lacks it and Hidden list has it; unhide → public has it again, its `post_reports` rows gone.
  - `test_hidden_question_keeps_answers` (Review Focus 3): hide a question → its answer row still `approved`.
  - `test_unknown_post_404` and `test_bad_list_422`.
  - `test_seed_rows_never_listed_or_changed`.
  - `test_hide_without_header_403`.
  - `test_log_route_lists_actions`.
- [ ] **Step 2:** `dev/test-local.sh` → FAIL.
- [ ] **Step 3:** Implement with parameterised SQL only; table names come only from the fixed `TABLES` map.
- [ ] **Step 4:** `dev/test-local.sh` → all pass.
- [ ] **Step 5:** Commit `Admin: post lists, hide, unhide and log`.

### Task 5: Setup script, README, PR

**Files:**
- Create: `scripts/admin-setup.mjs`
- Modify: `README.md` (an "Admin dashboard" section: run the migration, run the script, paste four variables, sign in; how to reset; how to sign everyone out)
- Test: `test_admin_setup.py` (skipped when `node` is missing)

**Interfaces:**
- Produces: `node scripts/admin-setup.mjs` (interactive: password twice, hidden input, ≥ 12 chars). Prints: the `otpauth://totp/SiswaSpecs:admin?secret=<B32>&issuer=SiswaSpecs` URI, the setup key, the line `npx qrcode-terminal '<uri>'` as an optional way to see a QR, 10 recovery codes `xxxx-xxxx` (lowercase letters and digits, no look-alikes `0o1l`), and the four `NAME=value` lines. Writes nothing to disk. Non-interactive mode for the test only: `ADMIN_SETUP_PASSWORD` env + `--json` prints `{"env": {...}, "recovery": [...], "secret": "..."}`.
- Hash parity: Node `crypto.scryptSync(password, salt, 32, {N: 16384, r: 8, p: 1})`, same string format as Task 1.

- [ ] **Step 1: Write failing test** `test_setup_output_verifies`: run the script with `ADMIN_SETUP_PASSWORD='setup-pass-1234'` and `--json`; assert `verify_password('setup-pass-1234', env['ADMIN_PASSWORD_HASH'])`; 10 recovery codes, all unique, matching `^[a-km-np-z2-9]{4}-[a-km-np-z2-9]{4}$`, and their `recovery_hash` values equal `env['ADMIN_RECOVERY_HASHES'].split(',')`; `matching_step(env['ADMIN_TOTP_SECRET'], totp(secret, int(time.time())//30), time.time())` is not None; `len(env['ADMIN_SESSION_KEY']) >= 43`. Also: a password of 11 chars exits non-zero.
- [ ] **Step 2:** `pytest test_admin_setup.py -q` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `pytest test_admin_setup.py test_admin_auth.py -q` and `dev/test-local.sh` → all pass.
- [ ] **Step 5:** Commit, push `feat/admin-api`, open a **draft** PR whose body lists: run `migrations/2026-12-13_admin.sql` in Railway before merging; then the setup steps.

## PR 2: Site (`/home/user/siswaspec`, branch `feat/admin-page`)

### Task 6: Forwarding rule and noindex header

**Files:**
- Modify: `netlify.toml`, `_headers`, `scripts/headers.test.mjs`
- Test: `scripts/headers.test.mjs`, new `scripts/netlify-redirects.test.mjs`

**Interfaces:**
- Produces: `[[redirects]] from = "/admin-api/*"`, `to = "https://api-production-60dc.up.railway.app/admin-api/:splat"`, `status = 200`, `force = true`. `_headers` blocks for `/admin` and `/admin.html`: `X-Robots-Tag: noindex, nofollow` and `Cache-Control: no-store`.

- [ ] **Step 1:** Tests: `rule('/admin')?.headers['x-robots-tag'] === 'noindex, nofollow'` (and for `/admin.html`); a small TOML parse in the new test (regex over the `[[redirects]]` block) asserts the four fields exactly, and that no other redirect matches `/api/*` (public API calls unchanged).
- [ ] **Step 2:** `npm run test:scripts` → FAIL.
- [ ] **Step 3:** Edit the two files.
- [ ] **Step 4:** `npm run test:scripts` and `npm run check:csp` → pass (CSP unchanged: `connect-src 'self'` already covers `/admin-api`).
- [ ] **Step 5:** Commit `Admin: forward /admin-api to the API, noindex the page`.

### Task 7: The admin page

**Files:**
- Create: `admin.html`, `admin.js`, `admin.css` (site root; `scripts/copy-static.mjs` already copies root `.html/.js/.css`, confirm `admin.html` lands in `dist/`)
- Create: `tests/browser/admin.cjs`; Modify: `tests/browser/README.md` (one row)
- The look may start from the owner's ChatGPT design; adapt it to the rules in Global Constraints.

**Interfaces:**
- Consumes: Task 3/4 routes via same-origin `fetch('/admin-api/...', {credentials: 'same-origin', headers: {'X-Admin': '1', 'Content-Type': 'application/json'}})`.
- Produces states: signed out (password field, 6-digit code field with `inputmode="numeric" autocomplete="one-time-code"`, "Use a recovery code" toggle, error line `aria-live="polite"`: "Wrong password or code." / "Too many tries. Try again at HH:MM."); signed in (tabs Reported / Hidden / Latest 50 with counts, post cards, Hide/Unhide button, admin log, Sign out, "Signed in until HH:MM"); session expired → back to sign-in with "Signed out. Please sign in again."; API 503 → "Admin is not set up yet."
- `<meta name="robots" content="noindex, nofollow">`; site fonts from `vendor/fonts`; no inline `<script>` content.

- [ ] **Step 1: Write the failing browser test** `tests/browser/admin.cjs` (Playwright `page.route('**/admin-api/**')` fakes every call; no real API):
  - sign-in with fake 401 shows "Wrong password or code." and keeps the password field focused; fake 429 shows the lock time.
  - fake 204 + session → Reported tab lists the fake posts in order with report counts.
  - a fake post with text `<img src=x onerror=window.__pwned=1>` shows that literal text and `window.__pwned` is undefined (Review Focus 5).
  - Hide sends `POST /admin-api/posts/submission/s1/hide` with `X-Admin: 1`, the card leaves Reported and appears under Hidden; Unhide reverses.
  - Sign out calls `/admin-api/logout` and shows the sign-in form.
  - a fake 401 on `/posts` after sign-in returns to the sign-in form with the expired message.
  - at 390×844 no horizontal scroll and buttons ≥ 44px tall; no page errors.
- [ ] **Step 2:** `npm run build`, serve `dist`, `SITE=http://127.0.0.1:8766 node --require ./scripts/hermetic.cjs tests/browser/admin.cjs` → FAIL (404 page).
- [ ] **Step 3:** Build the page.
- [ ] **Step 4:** Same command → all checks ok; then `npm run test:scripts`, `npm run check:csp`, `npm run check:budget` and the full suite `node scripts/run-browser-tests.mjs` (which includes `no-affiliate-words.cjs`) → pass.
- [ ] **Step 5:** Commit, `graphify update .`, push `feat/admin-page`, open a **draft** PR noting it depends on the API PR being merged and set up.
