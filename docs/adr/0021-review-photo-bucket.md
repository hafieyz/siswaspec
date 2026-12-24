# 0021 Allow the review photo bucket in `img-src`

Status: Accepted (2026-12-24).

## Context
Seniors will be able to add a photo to a review (design:
`docs/superpowers/specs/2026-12-24-review-photos-design.md`). Photos live in a
private Railway bucket. The admin page shows them through signed links that
last 10 minutes, and our CSP blocks pictures from other hosts.

## Decision
- Add the bucket's exact address to `img-src`:
  `https://contained-briefcase-c7syhq.t3.storageapi.dev`. No wildcard, because
  `*.t3.storageapi.dev` would also allow other people's buckets.
- Passing the pictures through our API instead was rejected: it would tie up
  the API's few threads and pay for the traffic twice.

## Consequences
- The bucket's name is public. That is safe: without a signed link the bucket
  answers nothing.
- A new bucket has a new address, so replacing it needs a change here too.
