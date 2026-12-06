# 0015 Cloudflare Web Analytics: the one outside script

Status: Accepted (2026-12-06). Widens `script-src` and `connect-src` under
ADR 0008. Supersedes, for this one script, the rule in `index.html` (the
Leaflet comment) that no script is loaded from another origin, and the
"no third-party analytics scripts" line in `docs/specs/ui-ux-redesign.md`,
which was scoped to that round.

## Context
The owner wants to see site traffic: visitors, page views, referrers (WhatsApp,
Google, Threads), countries, devices. The only counts so far are the advisor's
cookieless event totals, which cover AI use, not visits.

Options considered:
- **Cloudflare Web Analytics** (chosen): free, cookieless (no consent banner
  under the PDPA), the domain is already on Cloudflare. The DNS is "DNS only"
  so Netlify can issue the certificate, which means automatic injection is not
  possible: the beacon script has to be in the page.
- **Netlify Analytics**: server-side, no script, so no CSP change, but paid
  (about US$9 a month) and fewer dimensions.
- **Google Analytics 4**: sets cookies (consent banner), heavier script.

## Decision
- `index.html` loads `https://static.cloudflareinsights.com/beacon.min.js`,
  deferred, last in the body, with the site token in `data-cf-beacon`.
- `_headers`: add `https://static.cloudflareinsights.com` to `script-src` and
  `https://cloudflareinsights.com` (where the beacon reports) to `connect-src`.
  Exact hosts only.
- The site must work the same when the beacon is blocked (ad blockers, school
  networks). `tests/browser/web-analytics.cjs` checks this and the CSP.

## Consequences
- A script from another origin can read the page. The risk was weighed and
  accepted by the owner: the provider is Cloudflare, and the site holds no
  logins, passwords or payments; reviews are public and questions to the AI
  are not personal data.
- Subresource integrity is not possible: Cloudflare updates the script in place.
- Every view is a hash route, so most visits count against the home page;
  totals, referrers, countries, devices and real-user speed are reliable,
  per-view numbers are not.
- Any further outside script needs its own ADR. This one is not a precedent.
- To remove it: delete the script tag and the two CSP hosts, with a new ADR.
