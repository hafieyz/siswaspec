# 0016 Serve the fonts from the site, not Google Fonts

Status: Accepted (2026-12-07). Narrows `style-src` and `font-src` under ADR 0008.

## Context
The page loaded Bricolage Grotesque and Geist from Google Fonts: a stylesheet
from `fonts.googleapis.com`, then font files from `fonts.gstatic.com`. The
stylesheet blocked the first paint (Lighthouse: about 1 s on the mobile test),
it needed two extra connections, and every visit contacted Google. The owner
chose to serve the fonts from the site (2026-12-07), after the page-speed work
in #96 and #97.

## Decision
- Vendor the two Latin variable font files in `vendor/fonts/`, verbatim from
  Fontsource 5.3.1 (`@fontsource-variable/bricolage-grotesque`, `opsz` file;
  `@fontsource-variable/geist`, `wght` file), with their SIL OFL 1.1 licence
  files. They are byte-identical to what Google Fonts served the site, so
  nothing on the page changes shape.
- Declare them with `@font-face` in `styles.css`: the same Latin
  `unicode-range` Google used, `font-display: swap`, the matched fallback
  faces from #97 behind them.
- Preload both from `index.html` (both are on the first screen).
- Remove the Google Fonts stylesheet and its two preconnects.
- CSP: `style-src 'self'` (was `'self' https://fonts.googleapis.com`) and
  `font-src 'self'` (was `https://fonts.gstatic.com`).
- Checked by `tests/browser/fonts-self-hosted.cjs`.

## Consequences
- No third-party request for fonts; the CSP is narrower.
- The site now owns font updates: replace the files whole (see
  `vendor/fonts/README.md`), never edit them.
- Latin only: a character outside the range (e.g. Vietnamese, Cyrillic)
  shows in the fallback face. Malay and English, RM, © and curly quotes are
  inside it.
- `tests/fixtures/google-fonts` and its route in `scripts/hermetic.cjs` are
  no longer used by the page; they stay until a later clean-up.
