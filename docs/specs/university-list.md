# University list and search

Owner decisions, 2026-12-18 (grilling rounds 1 and 2, all "yes").

## Why

The share form ("Kongsi Spesifikasi Anda") offers a plain `<select>` of 13
public universities plus "Lain-lain" with a free-text box. Every other student
types their own university, the API accepts any text up to 120 characters, and
the leaderboard groups by the exact text. On 2026-12-18 the live API had 13
posts: 9 from UPTM written 6 different ways, 2 UiTM, 1 TAR UMT. Spelled one way,
UPTM would already be ranked (the bar is 3 posts); split six ways it is not.

Goal: students find their university by searching, almost nobody has to type
one, and the leaderboard counts each university once.

## Goals

- A list of public universities and private universities and university
  colleges in Malaysia, foreign branch campuses included (roughly 80 to 100).
- A search box instead of the dropdown: matches full name, short name and
  common spellings.
- Existing UPTM posts merged into one name.
- Names typed outside the list are visible to the owner, so the list can grow.

## Non-goals

- Polytechnics, kolej komuniti and matrikulasi colleges (later, as one group).
- Campuses: one entry per university (all UiTM campuses count as UiTM).
- Translated names: every name stays as officially registered, on both the
  Malay and English pages.
- No API or database schema change for the form: the university is still a
  text field.

## Anti-goals

- A student who cannot find their university must still be able to post.
- No guessing: a typed name is only replaced by an official one when it
  matches a listed short name or spelling exactly (after case, space and
  punctuation folding), never by fuzzy similarity.

## Approaches considered

1. **Site-side list, official full name saved** (chosen). One file on the
   site, the form saves the official name, nothing changes in the API or
   database. The leaderboard keeps grouping by text, which is now consistent.
2. University ids stored in the database. Cleaner joins, but needs a schema
   change, an API change and a migration of every row, for no gain the
   students see.
3. Keep free text and merge names at display time with aliases. Leaves the
   database dirty forever and every reader (site, advisor peers, admin) has
   to repeat the merging.

## Design

### 1. The list: `data/universities.json`

Built from the Malaysian Qualifications Register (MQA, www2.mqa.gov.my/mqr,
data as of 16 Dec 2026): public universities, private universities and private
university colleges, campuses merged into one entry. MQA's "Previously known
as" names become aliases. The owner reviews the full list
(`university-list-review.md`) before anything ships.

Each entry:

```json
{ "name": "Universiti Poly-Tech Malaysia", "short": "UPTM", "type": "swasta",
  "aliases": ["Poly-Tech MARA", "Kolej Universiti Poly-Tech MARA", "KUPTM", "KPTM", "Poly Tech Malaysia"] }
```

- `name`: official registered name, never translated. Saved as-is.
- `short`: the usual short name (UM, UiTM, UPTM, TAR UMT).
- `type`: `awam` or `swasta`.
- `aliases`: other spellings and former names students use.

Owner ruling: UPTM is **Universiti Poly-Tech Malaysia** (MOHE recognition,
Feb 2022). "Poly-Tech MARA", "KUPTM" and "KPTM" are aliases.

### 2. Site: the search box

- Replaces `#share-university` (the `<select>`) with an accessible combobox:
  type to filter, arrow keys and Enter to choose, screen-reader labels,
  works at phone width.
- Matches full name, short name and aliases, case- and punctuation-folded.
  "uptm", "poly tech" and "UiTM" all find the right entry. Best match first.
- Before typing: two headed groups, "Universiti Awam" and
  "Universiti & Kolej Universiti Swasta", each A to Z. While typing, matches
  from both groups show together.
- Last row: "Tak jumpa? Taip nama penuh", which opens the existing free-text
  field (`#share-university-custom`).
- Saves the official `name`.
- A typed name (fallback) that matches a `short` or an alias exactly after
  folding is saved as that entry's official `name`.
- Review cards take short names from the list file, replacing the hard-coded
  `UNI_SHORT` map in app.js. The leaderboard shows the full name with the
  short name beside it.

### 3. API: admin panel "Nama universiti belum dalam senarai"

In the admin Overview: each university name on a post that is not an official
name in the list, with its post count. The API returns every name with its
count; the admin page, which already loads site data files, drops the names
that are in `/data/universities.json` (plan ruling, 2026-12-18: no outbound
fetch from the API).
When the owner sees one, Claude adds it to the list and writes a matching SQL
fix.

### 4. Data fix (owner runs it)

One SQL update renaming the 6 UPTM spellings to "Universiti Poly-Tech
Malaysia". Claude shows the exact rows first; the owner runs it as the database
owner. UPTM then has 9 posts and joins the ranked leaderboard.

## Decisions, grilling round 3 (2026-12-18)

- Build: native execution, one fresh whole-branch review at the end.
- Phone: the list opens as a dropdown under the box, at most about half the
  screen tall, scrolling inside itself; no full-screen sheet.
- Admin panel counts every non-seed post, whatever its status.
- A university rename is a list change (new `name`, old name added to
  `aliases`) plus one SQL update moving old posts to the new name; Claude
  writes both in a PR, the owner runs the SQL.
- Each option shows the full name and the short name only (no state).

## Follow-ups (audit small fixes, 2026-12-18)

- The list opens on a click, typing or ArrowDown, not on focus alone, so a
  "Seterusnya" error that moves focus to the box stays visible.
- "Seterusnya" with a name typed before the list has loaded waits for the
  list instead of turning the name down.
- Drafts keep "Tak jumpa" even with nothing typed yet, and save a typed
  name as the official name once it resolves.
- Reopening the list marks the current pick; the group headings are hidden
  from screen readers (they still name their groups).
- The open list is no taller than the visible screen below the box (phone
  keyboard up), and at least about three rows.

## Order

1. Claude publishes the full list for the owner to check.
2. Site draft PR: list file, search box, short names, typed-name matching.
3. API draft PR: the admin panel.
4. SQL fix for UPTM, any time after the owner has checked the rows.

## Left to the builder

- Combobox markup and keyboard details (follow the WAI-ARIA combobox pattern).
- Ranking of matches (prefix of short name, then prefix of a word in the
  name, then substring).
- How the API caches the list file.
