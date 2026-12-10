# 0019 MakaKami listing badge: one outside image host

Status: Accepted (2026-12-10). Widens `img-src` under ADR 0008.

## Context
SiswaSpecs is listed on MakaKami, a directory of Malaysian apps. The owner
asked for the listing badge in the footer, using MakaKami's own snippet: a
link to the listing page with an image served by MakaKami, in a light and a
dark version (`?theme=dark`).

Options considered:
- **Load the badge from MakaKami** (chosen): the snippet as given, and the
  badge stays whatever MakaKami serves.
- **Copy the SVGs into the site**: no CSP change, but the copy would go out
  of date if MakaKami changes the badge, and the files could not be fetched
  from the build environment.

## Decision
- `_headers`: add `https://makakami.com.my` to `img-src`. Exact host, images
  only; no script, style or connect permission.
- Placement (owner's choice): under the contact line in the footer's brand
  block on desktop, after the trust rows on phones (640px and below). Two
  copies in the markup, one shown by CSS.
- One image per theme (CSS on `data-theme`). All four images are
  `loading="lazy"`, so only the one shown is fetched, and only once the
  footer is near.
- The alt text is translated (`html.footer.makakami`).

## Consequences
- Visitors who scroll to the footer make a request to makakami.com.my, which
  sees their IP address and the page as referrer, as with the shop images
  already allowed. An image cannot run code on the page.
- If MakaKami is down, the 150x40 space stays reserved (width and height are
  set) and shows the alt text; nothing else on the page changes.
