# University List and Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Students pick their university from a searchable list of 126 Malaysian universities, the leaderboard counts each university once, and names typed outside the list show up in the admin Overview.

**Architecture:** The approved list is `data/universities.json` (site). A small classic script `universities.js` holds the pure logic (folding, search, typed-name matching, short names) and is unit-tested with `node --test`. The share form's `<select>` becomes a WAI-ARIA combobox in app.js/index.html. The API adds one Overview panel listing every university name on posts with its count; the admin page hides names that are in the list file. A one-time SQL file renames the existing UPTM spellings.

**Tech Stack:** Vanilla JS site (Vite build, `node --test`, Playwright browser tests in `tests/browser/*.cjs`), FastAPI + psycopg API (tests only via `dev/test-local.sh`).

**Spec:** `docs/specs/university-list.md` (site repo, branch `feat/university-list`). Approved list: `data/universities.json`, review copy `docs/specs/university-list-review.md`.

## Global Constraints

- The saved value is the entry's official `name`, exactly as in `data/universities.json`; never translated, on Malay and English pages.
- No API or database schema change for the form: `university` stays a text field (API caps it at 120 chars; the form at 100).
- Typed-name matching is exact after folding (lowercase, drop everything that is not a-z or 0-9); never fuzzy.
- Folding: `fold(s) = s.toLowerCase().replace(/[^a-z0-9]/g, '')`.
- A student who cannot find their university must still be able to post ("Tak jumpa? Taip nama penuh").
- If `/data/universities.json` fails to load, the form still works: the free-text field is shown and required.
- Group headings, before typing: "Universiti Awam" and "Universiti & Kolej Universiti Swasta", each A to Z by `name` (locale compare).
- Other students' text renders as text, never HTML (`textContent` / `this.el`, never `innerHTML`).
- No affiliate or commission wording anywhere.
- Never run API tests against production; API tests run only via `dev/test-local.sh`.
- Commit trailers on every commit:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01KZVhuqy48iMTGv338xB3o3`
- Site: run `graphify update .` after code changes.

## Ruling against the spec

Spec §3 says the API reads the list from the site. This plan has the API return every name with its count, and the admin page (which already loads site data files) drops names that are in the list. Same panel for the owner; the API needs no outbound fetch, cache or new failure mode.

## Review Focus

1. A share-form draft saved before this change (`share-university` = an old `<select>` value, or `Lain-lain` plus custom text) is restored into the new box without losing the university.
2. `/data/universities.json` fails (404 or offline): the form shows the free-text field, required, and posting works.
3. A query with no match: the list shows only the "Tak jumpa? Taip nama penuh" row, and Enter with nothing highlighted never saves the half-typed query as a university.
4. The fallback field gets an official name in other casing or a short name ("universiti malaya", "uptm"): saved as the official name.
5. Phone width (360px): the open list fits the screen, scrolls inside itself, and the page does not scroll sideways.

---

### Task 1: Pure university logic

**Files:**
- Create: `universities.js` (repo root; copy-static picks up root `.js` files automatically)
- Test: `scripts/universities.test.mjs` (already in `npm run test:scripts`' glob)

**Interfaces:**
- Produces, on `window.Universities` in the browser and `module.exports` in Node (guard with `typeof module !== 'undefined'`):
  - `fold(s: string) -> string`
  - `buildIndex(doc: {universities: Entry[]}) -> Index` where `Entry = {name, short, type: 'awam'|'swasta', aliases: string[]}`; Index exposes `entries` (Entry[]) and a folded-key map.
  - `search(index, query: string) -> Entry[]`: empty/blank query returns `[]`.
  - `grouped(index) -> {awam: Entry[], swasta: Entry[]}`: each A to Z by `name`.
  - `canonical(index, typed: string) -> string | null`: official name when `fold(typed)` equals the fold of a name, short or alias; else null.
  - `shortName(index, name: string) -> string`: the entry's `short`, else `name` itself (also for names not in the list).

- [ ] **Step 1: Write the failing tests** in `scripts/universities.test.mjs`, loading the module with `createRequire(import.meta.url)('../universities.js')` and the real `data/universities.json`:

```js
test('fold drops case, spaces and punctuation', () => assert.equal(U.fold(' Poly-Tech  MALAYSIA '), 'polytechmalaysia'));
test('canonical maps every live UPTM spelling but one', () => {
  for (const t of ['Universiti polytech malaysia', 'Universiti Poly Tech Malaysia', 'UNIVERSITI POLY-TECH MALAYSIA', 'UPTM', 'University Poly-Tech Malaysia', 'kuptm'])
    assert.equal(U.canonical(ix, t), 'Universiti Poly-Tech Malaysia');
  assert.equal(U.canonical(ix, 'University Poly-Tech Malaysia UPTM'), null);
});
test('canonical keeps unknown names out', () => assert.equal(U.canonical(ix, 'Kolej Komuniti Ampang'), null));
test('search ranks a short-name prefix first', () => {
  assert.equal(U.search(ix, 'uitm')[0].name, 'Universiti Teknologi MARA');
  assert.equal(U.search(ix, 'poly tech')[0].name, 'Universiti Poly-Tech Malaysia');
  assert.equal(U.search(ix, 'iukl')[0].name, 'Kuala Lumpur University of Science and Technology');
  assert.deepEqual(U.search(ix, '   '), []);
});
test('grouped gives 20 awam and 106 swasta, A to Z', () => {
  const g = U.grouped(ix);
  assert.equal(g.awam.length, 20); assert.equal(g.swasta.length, 106);
  assert.equal(g.awam[0].name, 'Universiti Islam Antarabangsa Malaysia');
});
test('shortName falls back to the full name', () => {
  assert.equal(U.shortName(ix, 'Universiti Teknologi MARA'), 'UiTM');
  assert.equal(U.shortName(ix, 'Monash University Malaysia'), 'Monash University Malaysia');
  assert.equal(U.shortName(ix, 'Some Other Place'), 'Some Other Place');
});
test('list data: unique names, no key shared by two entries, the 13 old form names kept', () => { /* assert over the JSON */ });
```

(Check `g.awam[0]` against the real sorted list when writing; the assertion is "first by locale compare".)

- [ ] **Step 2: Run** `node --test scripts/universities.test.mjs` — Expected: FAIL, cannot find `../universities.js`.
- [ ] **Step 3: Implement `universities.js`.** Ranking in `search`: score each entry by the best of its keys (short, name, aliases) on the folded query — 0 exact short, 1 short prefix, 2 a word of the name or an alias starts with the query (compare folded words), 3 folded substring of any key; drop non-matches; sort by score then `name`. Return at most 30.
- [ ] **Step 4: Run** `node --test scripts/universities.test.mjs` then `npm run test:scripts` — Expected: all pass.
- [ ] **Step 5: Commit** `universities.js scripts/universities.test.mjs` — "University list: search, typed-name matching and short names".

### Task 2: Search box in the share form, short names from the list

**Files:**
- Modify: `index.html` (the `#share-university` form group; add `<script defer src="universities.js">` before `app.js`)
- Modify: `app.js` (`handleUniversityChange`, share validation ~line 3192, submit ~line 3346, draft restore ~line 3308, `UNI_SHORT`/`uniShort` ~line 2702, leaderboard name cell ~line 3505)
- Modify: `styles.css` (combobox and list)
- Modify: `i18n/ms.json`, `i18n/en.json` (new `share.uni-*` keys; remove unused ones)
- Test: `tests/browser/university-search.cjs` (new); update any test that drives the old `<select>` (`grep -rn "share-university" tests/browser`)

**Interfaces:**
- Consumes: `Universities.buildIndex/search/grouped/canonical/shortName` (Task 1).
- Produces: `app.uniIndex` (Index or null), `app.loadUniversities() -> Promise<void>` (loads `/data/universities.json` once via `this.loadJson`), `app.uniShort(name) -> string` (same name and signature as today, now via `Universities.shortName`). The form keeps the ids `share-university` (now the text input with `role="combobox"`) and `share-university-custom`, so drafts, errors and focus code keep working.

Markup and behaviour (WAI-ARIA combobox with listbox popup):
- `<input id="share-university" role="combobox" aria-autocomplete="list" aria-expanded aria-controls="share-university-list">`, placeholder `share.uni-search-ph` ("Cari universiti, cth: UiTM, UPTM").
- `<ul id="share-university-list" role="listbox">`: before typing, two `role="group"` blocks with headings "Universiti Awam" / "Universiti & Kolej Universiti Swasta"; while typing, `search()` results flat. Each option shows the full name and the short name. Last option always: "Tak jumpa? Taip nama penuh" (`share.uni-not-found`).
- Arrow keys move `aria-activedescendant`, Enter or click picks, Escape closes. Picking sets the input to the official name and stores it in `dataset.official`; editing the text afterwards clears `dataset.official`.
- Picking "Tak jumpa" reveals `#share-university-custom` (required), as `Lain-lain` does today.
- Validation: valid when `dataset.official` is set, or the custom field is filled. A typed query that `canonical()` resolves on blur counts as picked.
- Submit: saved university = `dataset.official`, else `canonical(index, custom) || custom` (custom capped at 100 as today).
- Draft restore: a stored `share-university` value that is an official name restores as picked; `Lain-lain` + custom restores into the fallback field.
- List load failure: hide the combobox list, show the custom field as required, with label text unchanged.
- Review cards: `uniShort` uses the list (delete `UNI_SHORT`). Leaderboard: full name plus the short name beside it when the short name differs from the name.

- [ ] **Step 1: Write the failing browser test** `tests/browser/university-search.cjs` (pattern: `tests/browser/review-invite.cjs`; serve `dist` on 8766 with `scripts/hermetic.cjs`). Checks:
  1. typing "uptm" lists "Universiti Poly-Tech Malaysia" first; Enter picks it; submitting posts `university: "Universiti Poly-Tech Malaysia"` (capture the POST body).
  2. with nothing typed, the list shows both headings and 20 options under "Universiti Awam".
  3. "zzzz" shows only the "Tak jumpa" option; Enter without moving to it does not set `dataset.official`; validation blocks submit with the uni error.
  4. fallback field "universiti malaya" posts "Universiti Malaya"; "Kolej Komuniti Ampang" posts as typed.
  5. route `/data/universities.json` to 404: the custom field is visible and required; a post with it succeeds.
  6. a draft in localStorage with `share-university: "Universiti Malaya"` restores as picked; one with `Lain-lain` + "Kolej X" restores into the fallback field.
  7. keyboard only: ArrowDown/Enter picks; the input has `aria-expanded` true while open; options have `role="option"`.
  8. at 360x740 the open list is within the viewport width and `document.documentElement.scrollWidth <= 360`.
  9. a review card for "Universiti Poly-Tech Malaysia" shows "UPTM"; the leaderboard row shows the full name and "UPTM".
  10. English page (`?lang=en`): headings and "not found" row are in English; option names unchanged.
- [ ] **Step 2: Run** `npm run build && SITE=http://127.0.0.1:8766 node --require ./scripts/hermetic.cjs tests/browser/university-search.cjs` (server: `nohup node scripts/serve.mjs dist 8766`) — Expected: FAIL (no combobox).
- [ ] **Step 3: Implement** the markup, app.js changes, CSS and i18n keys above.
- [ ] **Step 4: Run** the new test, then `npm run typecheck && npm run test:scripts && npm run check:csp && npm run check:budget`, then the full suite `node scripts/run-browser-tests.mjs` — Expected: all pass (note any known flake by name and re-run it once).
- [ ] **Step 5: Commit** — "Share form: search the university list; short names from the list"; then `graphify update .` and commit the graph if it changed.

### Task 3: API Overview panel: university names on posts

**Repo:** `/home/user/siswaspec-api`, new branch `feat/university-names` from `origin/main`.

**Files:**
- Modify: `admin_overview.py` (new `_universities`, wired into `overview()` as `'universities'`)
- Test: `test_admin_overview.py`

**Interfaces:**
- Produces: `overview()['universities'] = [{'name': str, 'count': int}, ...]`, every distinct `university` over `_POSTS` (seed rows excluded, all statuses), sorted by count desc then name; `None` when the query fails (existing `_panel` behaviour).

- [ ] **Step 1: Write failing tests**: `test_universities_panel_counts_each_exact_name` (insert 2 posts "UPTM", 1 "Universiti Malaya", 1 seed row "Universiti Malaya"; expect `[{'name':'UPTM','count':2},{'name':'Universiti Malaya','count':1}]`), and `test_universities_panel_counts_hidden_posts` (a `pending` post is counted).
- [ ] **Step 2: Run** `dev/test-local.sh` — Expected: the two new tests FAIL with a KeyError on `'universities'`.
- [ ] **Step 3: Implement `_universities(conn, now, first, today) -> list[dict]`** with one `select university as name, count(*)::int ... from (_POSTS) p group by university order by 2 desc, 1`.
- [ ] **Step 4: Run** `dev/test-local.sh` — Expected: exit 0, all API checks and pytest pass.
- [ ] **Step 5: Commit** — "Overview: university names on posts".

### Task 4: Admin page: "Nama universiti belum dalam senarai"

**Files (site):**
- Modify: `admin.html` (new panel section after Listings), `admin.js` (`renderUnlisted(data, officialNames)`), `admin.css` if needed
- Test: `tests/browser/admin-overview.cjs` and its fixture `tests/browser/fixtures/admin-overview.json`

**Interfaces:**
- Consumes: `overview.universities` (Task 3); `/data/universities.json` loaded in parallel with the overview, like `/data/models.json` today.
- Produces: a panel listing names from `overview.universities` whose exact `name` is not an official name in the list, each with "N siaran"; empty state "Semua nama universiti ada dalam senarai."; panel `None` → the existing per-panel unavailable line; list file failure → the existing per-panel unavailable line for this panel only.

- [ ] **Step 1: Add failing checks** to `admin-overview.cjs`: with fixture universities `[{UPTM,2},{Universiti Malaya,1},{Kolej X,1}]` the panel shows "UPTM" and "Kolej X" (not "Universiti Malaya") with their counts, as text (a name containing `<b>` renders literally); empty list shows the empty state; `universities: null` shows the unavailable line.
- [ ] **Step 2: Run** `SITE=http://127.0.0.1:8766 node --require ./scripts/hermetic.cjs tests/browser/admin-overview.cjs` after `npm run build` — Expected: the new checks FAIL.
- [ ] **Step 3: Implement** `renderUnlisted` and the panel.
- [ ] **Step 4: Run** `admin-overview.cjs` and `admin.cjs` — Expected: pass.
- [ ] **Step 5: Commit** — "Admin Overview: university names not in the list"; `graphify update .`.

### Task 5: One-time SQL fix for UPTM

**Files:**
- Create (API repo, same branch as Task 3): `dev/fixes/2026-12-18-uptm-university-names.sql`

Content: in one transaction, a `select id, university, status from laptop_submissions where university in (...)` preview, then `update laptop_submissions set university = 'Universiti Poly-Tech Malaysia' where university in (...)`, then a `select university, count(*) ... group by 1` check, then `commit`. The `in (...)` list is exactly the six live spellings:
`'Universiti polytech malaysia'`, `'University Poly-Tech Malaysia UPTM'`, `'Universiti Poly Tech Malaysia'`, `'UNIVERSITI POLY-TECH MALAYSIA'`, `'UPTM'`, `'University Poly-Tech Malaysia'`.

- [ ] **Step 1: Write a failing local test** in `test_admin_overview.py` (or a new `test_fixes.py`): insert the six spellings plus one "Universiti Malaya" into the throwaway DB, run the SQL file, assert 6 rows now read "Universiti Poly-Tech Malaysia" and "Universiti Malaya" is untouched.
- [ ] **Step 2: Run** `dev/test-local.sh` — Expected: FAIL (file missing).
- [ ] **Step 3: Write the SQL file.**
- [ ] **Step 4: Run** `dev/test-local.sh` — Expected: exit 0.
- [ ] **Step 5: Commit** — "One-time fix: merge UPTM spellings". The owner runs it against production; Claude never does.

## Order and PRs

1. Tasks 1, 2, 4 → one site draft PR from `feat/university-list`.
2. Tasks 3, 5 → one API draft PR from `feat/university-names`.
3. Merge the API PR before the site PR (the admin panel needs the field; it shows "unavailable" until then, nothing breaks).
4. The owner runs the SQL file any time after checking the preview rows.
