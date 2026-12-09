# Verified reviews by university email (parked)

Status: **parked, 2026-12-09.** Not agreed yet. Pick up from "Open decisions".

## Why

This is a defence against fake reviews, from the site audit (Dec 2026). A reviewer
who proves they have a university email gets a badge, and the AI advisor weights
their review higher. Posting without verifying stays allowed.

## What exists today

- **siswaspec-api:** `POST /api/submissions` takes no identity. The existing
  defences are per-IP and global write caps, a honeypot, one counted helpful vote
  per visitor per day, and a `status` column for takedowns.
- **siswaspec-advisor:** `catalog.py` loads reviews from `GET /api/submissions`, so
  a new `verified` field reaches the advisor with no new plumbing.
  `ranking.score_all` averages the ratings of matching reviews equally, at
  `WEIGHTS['reviews'] = 15`. `agent._review_snippets` is where `verified` would
  be added.
- **siswaspec (this site):** Kongsi is a 3-step form (`#share-form`). The university
  is picked from a dropdown (`#share-university`).

## Findings that shape the design

1. **No email provider is set up** in any repo. One must be chosen, and its API
   key stored as a Railway secret, never in code. Until then, build and test with
   a fake sender.
2. **The email domain and the dropdown can disagree.** Proposal: lock the
   university to whatever the verified domain says.
3. **Nothing links a verification to a review yet.** Proposal: a successful code
   check returns a token that expires after a short time, and the review submit
   carries it. The API stores only `verified` and the university, plus a salted
   hash of the email for rate limits. The email address itself is never stored.
4. **Domains:** use an allowlist of university email domains, matched as a suffix
   (`utm.my`, `usm.my`, `siswa.um.edu.my`, ...), not a plain `.edu.my` check.
5. **Rate-limit code requests** per IP and per email hash, following the
   per-IP-plus-global pattern already in `main.py`.
6. **No CSP change** is needed if only the API calls the email provider.

## Open decisions (for the owner)

- **Graduates who have lost their university email.** Proposed: verify while you
  still have the email, and also accept alumni domains where a university offers
  them. Skip the manual convocation-photo path for now: it creates admin work, and
  the photo is itself personal data under PDPA.
- **Badge wording.** Proposed: "Disahkan: e-mel universiti". It describes what was
  checked, so it is true for both students and graduates.
- **Which email provider**, and its free-tier limits.
- **How much more a verified review counts** in `score_all`.

## Tests wanted when built

- A verified review shows the badge.
- An unverified review still posts.
- A non-university domain is refused.
- The email address is never stored.
- The advisor ranks a verified review's laptop above an otherwise equal
  unverified one.

The changes go in as draft PRs in all three repos. The owner merges.
