# 0024 Previews run on sample data and cannot reach the live API

Status: Accepted (2027-01-02). Amends 0012.

## Context
Rule 0012 asks the owner to check a Netlify preview before each merge. The live
API and the advisor only answer siswaspecs.com, so a plain preview would be
empty. And `netlify.toml` forwards `/admin-api`, `/rakan-api` and `/lencana` to
the live API from any address, so admin on a preview would change real data.

## Decision
- Netlify builds pull requests and other branches with `npm run build:preview`:
  the live build, then `scripts/build-preview.mjs` on top of it.
- A preview answers itself from made-up data. Its security rules allow requests
  to its own address only, its forwards are off, and its build fails if any file
  still names a live server.
- `npm run build`, which production uses, has none of this. Tests check both.
- No sample data for admin and a shop's own page yet: they are off.

## Considered
- Let previews read the live API: real reviews, but the API would have to trust
  every preview address, and one missed form would write to the real database.
- A second API and database: the only way to try SQL, uploads and admin. Costs
  money each month and more keys. Still open for later.

## Consequences
- The `_headers` of the live site do not change.
- A page that asks for something new needs an answer in `preview/preview.js`.
