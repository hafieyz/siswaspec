# Preview links

Owner, 2027-01-02: every change students can see is tried on the owner's own
phone before it is merged. Decision: `docs/adr/0024-preview-builds.md`.

## What a preview is

Each site pull request, drafts included, gets its own address from Netlify. It is
the whole site, in Malay and English, with:

| Part | On a preview |
| --- | --- |
| Reviews, questions, partner shops, laptop aid | Made up (`preview/data.js`) |
| Laptops and prices | Real, from the site's files; dates are set to now, because the site hides prices that were not checked lately |
| Sending a form, a photo, a vote, a report | Looks done, is not kept, gone after a refresh |
| Tanya | Sample answers, which say so. No message is used |
| Quick Match | Real laptops, with a simple stand-in for the ranking |
| Shopee and Lazada buttons, sample shops' numbers and pages | Do not open: "Off in preview" |
| Counts of taps and visits | Dropped |
| Admin and a shop's own page (`/rakan`) | Off |

A strip at the very top says "Preview, sample data". Closing it shows the exact
live layout, until the tab is closed. Search engines are told not to list it.

## How it is kept apart from the live site

1. Both server addresses in the built files become addresses on the preview
   itself, and `preview.js` answers those. It is the first script on every page.
2. Any other server is refused by `preview.js` and by the preview's own security
   rules (`connect-src 'self'`).
3. `_redirects` closes the forwards of `netlify.toml`; Netlify reads it first.
4. The build stops if a file still names a live server.
5. The live build never runs any of this.

## Keeping it right

- New address asked by a page: add its answer to `preview/preview.js`. Without one
  it gets a 404, never the live API.
- New forward in `netlify.toml`: close it in `previewRedirects`; a test fails
  otherwise.
- Sample people, shops and aid carry "Contoh", with the number 012-345 6789, and
  "contoh" in every link.
- A pull request opened before this was merged must be brought up to date with
  `main` before its preview is used.

Try one here: `npm run build:preview && node scripts/serve.mjs dist 8765`. Run
`npm run build` again afterwards: the other tests expect the live build.

## Checked by

`scripts/build-preview.test.mjs` and `tests/browser/preview-links.cjs`. That
Netlify itself follows step 3 is checked on the first real preview.
