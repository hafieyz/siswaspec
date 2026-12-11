# English support (Bahasa Melayu stays the default)

Status: agreed with the owner on 2026-12-09 in a grilling round. This replaces
the "An English UI or a language toggle" out-of-scope line in
`docs/specs/ui-ux-redesign.md` and the "UI language is Bahasa Melayu" lines in
`docs/specs/mobile-round.md` and `docs/specs/react-tailwind.md`: the UI is
Bahasa Melayu by default and English on request.

## Why

Real students first: international and non-Malay-speaking students at
Malaysian universities, then parents and evaluators. So English covers the
whole site, not a demo.

## What the visitor gets

- **The site always opens in Bahasa Melayu.** No guessing from the browser.
- **A BM | EN switch** in the header (on phones too, beside the logo and the dark mode button);
  removed from the footer at the owner's request (2026-12-10). The choice is remembered on the device (`localStorage`
  `siswaSpecs_lang`). Switching reloads on the same view (same hash).
- **English lives at `siswaspecs.com/en/`.** A remembered English choice sends a
  plain `siswaspecs.com` to `/en/` before the page paints (in `i18n.js`, loaded
  in `<head>` like `theme.js`; no inline script, ADR 0008).
- **Shared links keep the language** they were shared from (WhatsApp share,
  Bandingkan shortlist, Q&A links).
- **Google can find English**: `/en/` has its own canonical, `hreflang` pairs
  on both pages, an `x-default` of `/`, a sitemap entry, `og:locale en_MY`,
  JSON-LD `inLanguage en-MY`, and `<html lang="en">`.

## What is translated, what is not

- **Translated**: every piece of the site's own text: labels, buttons, errors,
  empty states, page title and meta, aria labels, the AI chat's chips and step
  labels, course names, the Dashboard survival tips (English in the site's
  dictionary, keyed by tip id; `seedData.js` stays the Malay source and a
  test keeps `ms.json` in step with it), and the shop notes and attribution
  in `data/shops.json` (`note_en` / `attribution_en` next to the Malay; the
  Malay field is used when there is no English one). The course descriptions
  in `seedData.js` and the `note` in `data/models.json` are not shown
  anywhere on the site, so they are left alone; no API change.
- **Kept as is**: **SiswaSpecs**, **SiswaSpecs AI**, **Quick Match** (brand
  names); seniors' reviews and Q&A (shown as written, never machine
  translated); Shopee/Lazada listing titles (as the shops wrote them). The
  fallbacks stored with a review or question ("Anonim", "Tidak dinyatakan")
  are part of that data and stay as they are; WhatsApp share text follows the
  page it was sent from.
- **Numbers and dates**: prices stay "RM 4,000" in both; dates use `ms-MY` or
  `en-MY` ("9 Dec 2026").
- **Copy**: natural English for students, not word for word. Claude drafts; the
  owner reviews home, Quick Match, the AI chat and Kongsi before switch-on.

## The AI

The advisor already replies in the student's language (`language.py`). The
site sends the page language in `forwardedProps.lang`; the advisor uses it only
when the message's language is unclear ("4k CS"). An English question on the
Malay site still gets English, and the reverse. English eval cases are added.

## How it is built

- **Two dictionaries**: `i18n/ms.json` (the scripts' Malay strings) and
  `i18n/en.json` (English for those keys plus every `html.*` key the page
  uses). No library (no JS budget or CSP cost). Keys are dotted, by area
  (`qm.next`, `html.hero.laptop-yang-ngam`). `ms.json` starts empty; step 2
  fills it as `app.js` moves to `t()`.
- **Static HTML**: elements in `index.html` carry `data-i18n="key"` (text of a
  leaf element) or `data-i18n-attr="attr:key;attr:key"`. The Malay text stays
  in `index.html` as written (it is the Malay source for `html.*` keys, so it
  cannot drift); `en.json` holds the English. Claude's call: duplicating the
  page's Malay into `ms.json` would give two copies to keep in step.
- **Build**: `scripts/build-i18n.mjs` runs after `copy-static`. It writes
  `dist/en/index.html` (English text and attributes swapped in at build time,
  so there is no flash; relative `src`/`href` made root-absolute so `/en/`
  loads the same files) and `dist/i18n/{ms,en}.js` (the JS strings as
  `window.I18N_DATA = {lang, live, strings}`). It fails the build on a missing
  English key, an English key nothing uses, or a `data-i18n` element that is
  not a leaf. The headline's wave letters (`data-i18n-wave`) are rebuilt from
  the English text. Left as written, so not tagged: brand names (SiswaSpecs,
  Quick Match, laptop brands, Shopee, Lazada), prices, sizes like "16 GB",
  and the official university names in the Kongsi form.
- **Runtime**: `i18n.js` exposes `I18n.lang`, `I18n.t(key, vars)`,
  `I18n.locale` and `I18n.setLang(lang)`. Scripts and islands use `t()`. Only
  `i18n.js` is synchronous in `<head>` (about 1 KB, like `theme.js`); it reads
  the language from `<html lang>` and the live flag from
  `<meta name="i18n-live">`. The dictionary `/i18n/<lang>.js` is deferred,
  before `app.js`, so it never blocks the first paint as it grows.
- **Islands**: the React islands read text through `src/lib/i18n.ts`
  (`t(key, vars)`, which calls `I18n.t`); the dictionary loads before them.
- **Paths**: scripts fetch root-absolute paths (`/data/models.json`), so both
  pages load the same files.
- **Live flag**: `i18n/config.json` `{"englishLive": false}`. While false the
  switch stays hidden, `/en/` is `noindex`, and there is no `hreflang` or
  sitemap entry, so nobody (and no search engine) meets a half-English site.
  Step 4 flips it. For the owner's review before then, `?lang-preview=1`
  shows the switch and turns the redirect on in that browser only
  (`?lang-preview=0` turns it off again).

## How it ships

1. **Foundation** (this PR): dictionaries, `i18n.js`, build step, `/en/` page,
   hidden switch, redirect, date locale, root-absolute paths, every
   `index.html` string, SEO tags behind the live flag.
2. **`app.js` text** to `t()`.
3. **The rest**: `advisor.js`, `hero.js`, `review-strip.js`, the survival
   tips, the shop notes, the React islands (dock, podium); the chat sends
   `forwardedProps.lang`. Advisor PR for `forwardedProps.lang` and English
   evals.
4. **Owner review and switch-on**: flip `englishLive`, update
   `tests/browser/seo-basics.cjs` for two URLs. Done: English is live, the
   switch shows, `/en/` is indexable with `hreflang` and a sitemap entry.
   `?lang-preview` still works but no longer changes anything.

Every PR keeps the Malay page exactly as it was (the existing 46 browser test
files guard it) and adds English tests.

## Tests

- `scripts/build-i18n.test.mjs`: every key used has English; no unused keys;
  leaf-only `data-i18n`; live flag off means noindex and no hreflang.
- `tests/browser/i18n.cjs`: `/` is `lang="ms"` with the switch hidden; `/en/`
  is `lang="en"`, English title, nav and hero, no failed requests, the app
  works; a remembered English choice redirects `/#/leaderboard` to
  `/en/#/leaderboard` (only once live, or in preview); the switch keeps the
  view; on phones the switch and the dark mode button are in the header and fit at 320px; axe clean on `/en/`.
