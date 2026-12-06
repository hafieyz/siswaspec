# 0014 Allow Lazada's Singapore image host

Status: Accepted (2026-12-06). Widens `img-src` under ADR 0008.

## Context
Teroka showed the grey placeholder for many Lazada listings. The Lazada fetch
keeps a listing's photo only when it is on an allowed image host, and writes
`null` otherwise. Its report (added the same day) said, for the run of
2026-12-06: "Photos left out: 87 (sg-test-11.slatic.net 87)", out of 261
Lazada listings. `slatic.net` is Lazada's own image CDN; the site already
allows `my-live-01.slatic.net`.

## Decision
- Add `https://sg-test-11.slatic.net` to `img-src` in `_headers`.
- Add `sg-test-11.slatic.net` to the image allowlists that must match it:
  `LAZADA_IMAGE_HOSTS` in `.github/scripts/lazada-listings.mjs` (what the fetch
  writes, checked by `check-models.mjs`) and in `app.js` (what the page shows).
- Exact host only, https only; no wildcard such as `*.slatic.net`.
- The photos appear after the next Lazada fetch writes their URLs.

## Consequences
- Images only; no script, style or connection is allowed from the host.
- If the fetch report names another host later, it gets the same treatment:
  a new ADR, the same three places, an exact host.
