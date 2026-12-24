# 0022 Allow our API in `img-src` for review photos

Status: Accepted (2026-12-24).

## Context
Teroka shows approved review photos. They live in a private bucket
([0021](0021-review-photo-bucket.md)), so every picture needs a signed link
that stops working after 10 minutes.

## Decision
- Review cards load pictures from our API
  (`/api/submissions/{id}/photo?size=card` or `full`). The API checks that the
  photo is approved, then redirects to a signed bucket link. The CSP checks
  both addresses, so `https://api-production-60dc.up.railway.app` joins the
  bucket in `img-src`.
- Putting signed links in the review list was rejected: they would run out
  while the page is open, and a hidden photo would stay reachable for longer.

## Consequences
- Removing or hiding a photo takes effect within about 10 minutes, even for
  someone who already has the page open.
- If the API moves to another address, `img-src` changes with `connect-src`.
