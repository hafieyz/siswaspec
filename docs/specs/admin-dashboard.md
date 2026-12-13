# Admin dashboard, version 1: moderation behind a password and Google Authenticator

Agreed with the owner in a grilling session, 2026-12-13. Status: approved
design, not built.

## Why

Students' reviews, questions and answers hide themselves after 3 reports
(`post_reports`, 2026-12-12), but everything else is done by hand in the
Railway database: hiding junk (the 2 test entries, 2026-12-04), bringing back
a post hidden by mistake. That is slow and one wrong `update` changes what
every visitor sees. The owner wants a private page to do this safely, signed
in with a password and a Google Authenticator code.

## Goals

- One admin (the owner) signs in with a password and a 6-digit Google
  Authenticator code (TOTP), or a one-time recovery code instead of the code.
- A private page at `siswaspecs.com/admin` lists posts and hides or unhides
  them; every action and every login (failed ones too) is written to a log the
  page shows.
- No new service, no new domain, no Netlify, Railway or Cloudflare setting
  changes beyond adding four Railway variables.

## Non-goals (version 1)

- More than one admin, sign-up, roles.
- Advisor numbers (messages per day, AI spend) and listing-job health: second
  round, once login is proven.
- Email or message alerts.
- Permanent deletion of posts.
- A Malay version of the page.

## Anti-goals (a failure even if it works)

- The authenticator secret, password or recovery codes passing through chat,
  GitHub, CI logs or the repo.
- Anything an outsider can learn or change by finding `/admin`.
- Students' text rendered as HTML.
- Tests or development runs touching the production database or API.
- Any change that affects the public site's speed, CSP or behaviour.

## Decisions

### Signing in

- Login takes the **password and then the 6-digit code**. A code alone is not
  enough (a glimpsed screen would be).
- **10 recovery codes**, each usable once in place of the authenticator code.
  Shown once at setup; only their hashes are stored.
- **5 wrong tries lock login for 15 minutes, for everyone** (a global lock, so
  it can't be dodged by changing connection). A wrong password and a wrong code
  both count.
- A code can't be used twice: the API remembers the last 30-second step it
  accepted.
- A sign-in lasts **8 hours**. **Sign out** ends it on that device. Changing
  the session key in Railway (`ADMIN_SESSION_KEY`) signs out every session at
  once (the lost-laptop lever).
- The session is a **cookie scripts can't read** (`__Host-ss_admin`, HttpOnly,
  Secure, SameSite=Strict, Path=/). For that to work on `siswaspecs.com`, the
  site forwards `/admin-api/*` to the Railway API with a rule in the repo's
  `netlify.toml` (a repo change through a PR, not a dashboard setting).
- If any of the four Railway variables is missing, every admin route answers
  503 and the public API carries on unchanged.

### First-time setup

A one-off script the owner runs on their own computer with `node` (no
installs): it asks for a password (typed twice, at least 12 characters), makes
the authenticator secret and 10 recovery codes, shows a QR code to scan into
Google Authenticator (or the setup key to type in), shows the recovery codes,
and prints the four values to paste into Railway's variables:
`ADMIN_PASSWORD_HASH`, `ADMIN_TOTP_SECRET`, `ADMIN_RECOVERY_HASHES`,
`ADMIN_SESSION_KEY`. Nothing is written to disk or sent anywhere. Running it
again replaces everything (a reset).

### The page

- `siswaspecs.com/admin`, not linked from the site, `noindex` (meta tag and an
  `X-Robots-Tag` header). The page holds no data until signed in.
- English only, works on a phone as well as a desktop, in the site's fonts and
  colours, within the site's existing Content-Security-Policy (no new hosts).
- Three lists:
  - **Reported**: posts still showing that have at least one report, most
    reports first, with the count.
  - **Hidden**: posts not showing (hidden by reports or by the admin), newest
    first.
  - **Latest 50**: the 50 newest posts across reviews, questions and answers.
- Each post shows its kind (review, question, answer), author name, date, the
  text (plain text, never HTML) and, for answers, the question it belongs to.
  One button: **Hide** or **Unhide**.
- **Hide and unhide only, no delete.** Unhide also clears that post's reports,
  so old reports don't hide it again.
- **Admin log** at the bottom: the latest 100 entries (time, action, post,
  success or failure).

## Approaches considered

1. **Admin routes in the existing API, page on the same site, Netlify forwards
   `/admin-api/*` (chosen).** No new service; the API already owns the posts;
   the cookie belongs to `siswaspecs.com`, so page scripts can't read it.
2. Token kept in the page (sessionStorage) and sent to the Railway address
   directly. No `netlify.toml` change, but any injected script could steal the
   token. Rejected for that reason.
3. A separate admin service or a hosted admin tool. More to run, pay for and
   secure, for one user. Rejected.

## How it works (the builder's frame)

### API (`siswaspec-api`)

- New module `admin.py` (a FastAPI router mounted at `/admin-api`) and
  `admin_auth.py` (password check, TOTP, recovery codes, session cookie),
  standard library only (`hashlib.scrypt`, `hmac`, `base64`, `secrets`): no
  new dependencies.
- Password hash format: `scrypt$16384$8$1$<salt b64>$<hash b64>`, compared in
  constant time. TOTP: RFC 6238, SHA-1, 6 digits, 30 s steps, accepts the
  previous, current and next step. Recovery hashes: SHA-256 of each code,
  comma-separated.
- Session cookie value: `<expiry unix seconds>.<HMAC-SHA256(ADMIN_SESSION_KEY,
  expiry)>`. Valid while unexpired and the HMAC matches.
- Writes (`login`, `logout`, `hide`, `unhide`) also require the header
  `X-Admin: 1` and an `Origin` of the site (`SISWASPEC_ALLOWED_ORIGINS`), on
  top of SameSite=Strict.
- Routes:
  - `POST /admin-api/login` `{password, code}` → 204 and the cookie; 401 on a
    wrong password or code (one message for both); 429 while locked.
  - `POST /admin-api/logout` → 204, clears the cookie.
  - `GET /admin-api/session` → 200 `{expiresAt}` or 401.
  - `GET /admin-api/posts?list=reported|hidden|latest` → posts as described.
  - `POST /admin-api/posts/{kind}/{id}/hide` and `/unhide` → 200 `{status}`;
    `kind` is `submission`, `question` or `answer`; 404 for an unknown post.
  - `GET /admin-api/log` → latest 100 entries.
- Hide sets `status = 'rejected'`; unhide sets `status = 'approved'` and
  deletes the post's `post_reports` rows. Seed rows (`is_seed`) never appear.
- New migration `migrations/2026-12-13_admin.sql`: `admin_log` (time, action,
  kind, post id, ok, short detail, salted IP hash) and `admin_state` (one row:
  failed tries, locked until, last accepted TOTP step) plus
  `admin_used_recovery` (hashes already used). Run once in Railway before
  merging, like the earlier migrations.
- Setup script `scripts/admin-setup.mjs` (Node standard library; the QR code
  is drawn with `npx qrcode-terminal` on the owner's machine if they choose,
  otherwise they type the setup key).

### Site (`siswaspec`)

- `admin.html`, `admin.js`, `admin.css` at the site root (copied to `dist/` by
  the existing copy script), outside the i18n build and the islands.
- `netlify.toml`: a forwarding rule `/admin-api/*` →
  `https://api-production-60dc.up.railway.app/admin-api/:splat` (status 200).
- `_headers`: `X-Robots-Tag: noindex` for `/admin` and `/admin.html`.

### Tests

- API: new `test_admin.py`, run with `dev/test-local.sh` against a throwaway
  local Postgres, with made-up secrets, **never production**. Covers: wrong
  password, wrong code, reused code, recovery code works once, lockout after
  5 and release after 15 minutes, expired session, changed session key, write
  without `X-Admin` or with a foreign `Origin` refused, hide and unhide change
  what the public `GET` routes return, unhide clears reports, all routes 503
  when unconfigured, TOTP against the RFC 6238 test vectors.
- Site: a browser test with the `/admin-api` calls faked in the test (no real
  API): sign-in errors and lock message, the three lists, a post containing
  HTML shows as text, hide and unhide update the list, sign out, works at
  390px wide, no page errors.

## Delivery

Two PRs, drafts first, neither merged without the owner's yes:

1. **API**: auth, admin routes, migration, setup script, tests.
2. **Site**: the page, the `netlify.toml` rule, the noindex header, the test.
   The page's look may start from a design the owner gets elsewhere; it is
   adapted to the rules above (no inline scripts, no outside hosts, text never
   as HTML).

Then the owner runs the migration, runs the setup script, pastes the four
values into Railway, and signs in.

## Left to the builder

- Exact wording of messages and empty states (plain, short, English).
- Page layout details within the site's style.
- Internal function names.
