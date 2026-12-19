# Spec: Kongsi Laptop step (step 2) enhancement

Status: Phases 1, 2 and 3 live (2026-12-19) · layout polish in build · Decided in the grilling session of 2026-12-18 (Q1–Q15)

## Problem Statement

Step 2 of Kongsi ("Laptop") is where students type their laptop's specs. The
live reviews show it collects weak data:

- **Defaults get submitted as answers.** RAM started at 4 GB and storage at
  128 GB. About 3 of 13 live reviews kept them: a "Macbook Air" at 4/128, a
  model of "-" at 4/128 and a TUF F15 at 4 GB.
- **Students who don't know their CPU type filler** such as "Tidak Tahu", "-",
  "Amd ryzen" or "Same chip". The site then shows that text as if it were a CPU.
- **Brands are missing.** Microsoft, Gigabyte, Huawei, Xiaomi, Samsung and
  Infinix all sell in Malaysia but had to go under Lain-lain.
- **Nobody says where to find the specs.** Most students don't know where
  Windows or macOS lists the CPU, RAM or GPU.
- **Some prices are implausible**, for example a Legion 9i Pro with an RTX 5090
  at RM5,000.

A laptop-specs API would not fix this. No free API covers Malaysian models, and
the shop list (`data/model-specs.json`, 810 listings, 477 unique names) matched
no live review exactly, only by family, and has no Apple models at all.

## Solution

Three phases. Each ships as its own PR, and each starts only once the one
before is live (Q1).

### Phase 1: honest inputs (this PR)

1. **RAM and storage have no default** (Q2). Both selects start at
   "Pilih RAM…" / "Pilih storan…" (value `""`) and are required. There is no
   "not sure" option for them: every student can see RAM and storage.
2. **CPU has a "Saya tak pasti" checkbox** (Q3). Ticking it greys out (disables)
   the CPU box, clears its error and saves the CPU as `Tak pasti`.
3. **GPU has the same checkbox** (Q4). An empty GPU box still means no graphics
   card / integrated, and is sent as `null`.
4. **Model and CPU need at least 2 letters or digits** (Q5). In CPU, typing
   "tak tahu", "tidak tahu", "x", "not sure", "n/a" and similar gives an error
   that points to the checkbox.
5. **New brands** Microsoft, Gigabyte, Huawei, Xiaomi, Samsung and Infinix,
   before Lain-lain (Q6).
6. **"Cara semak?" guide** next to the CPU label (Q7): closed by default, three
   lines:
   - Windows: Tetapan → Sistem → Perihal (CPU dan RAM).
   - Mac: menu Apple → Perihal Mac Ini.
   - GPU: Windows, tekan Ctrl+Shift+Esc → Pengurus Tugas → Prestasi.
7. **Stored value and display** (Q9). The stored value is always `Tak pasti` in
   both languages. Teroka, compare and the spec line show it as
   "CPU tidak dinyatakan" / "GPU tidak dinyatakan" (English: "CPU not stated" /
   "GPU not stated"). The raw words "Tak pasti" never appear on a card.
8. **Quick Match** counts a laptop as having a graphics card only when GPU is
   real text: not empty and not `Tak pasti`.
9. **Drafts** keep both checkboxes across a reload.
10. **Existing reviews** are left as they are, including the 3 suspect ones (Q8).

### Phase 1b: advisor (no change needed)

Q15 asked the advisor to treat a review's CPU or GPU of `Tak pasti` as not
given. Checked on 2026-12-18: the advisor's review record keeps only brand,
model, course, rating, text, university and price. It never reads a review's
CPU or GPU (those come only from shop listings), so `Tak pasti` cannot reach
peer summaries or ranking. No advisor PR. If a later change starts reading
review specs, it must map `Tak pasti` (any letter case) to "not given".

### Phase 2: suggestions (after Phase 1 is live)

1. **A hand-made MacBook table** (Q10): Apple-chip models only, M1 to M5, Air and
   Pro, 2020 onwards, with CPU, GPU, and the RAM and storage sizes sold.
2. **Shop-list suggestions** (Q11): after a brand is picked and 2+ letters are
   typed in Model, show up to 6 matches from the MacBook table (Apple) or the
   shop list (others). Picking one:
   - fills only CPU, GPU, RAM and storage fields that are still empty;
   - drops the SKU code from the model name;
   - shows "Diisi automatik, sila semak" under the filled fields.
3. **Analytics** (Q12): a new event `share_spec_suggest`, tagged `mac` or `shop`.

#### Phase 2: how it was built (2026-12-18)

- **MacBook table:** `data/macbooks.json`, 28 rows from the M1 MacBook Air
  (2020) to the M5 MacBook Pro 14 (2025), one row per size and chip
  ("MacBook Pro 16 M3 Max"). It is edited by hand; add a row only once a model
  is on sale in Malaysia. A Mac row fills **model and CPU only**: its graphics
  are part of the chip (no graphics card, so GPU stays empty), and RAM and
  storage differ per unit, so filling them would bring back the guessed
  defaults Phase 1 removed.
- **Shop list:** built from `data/model-specs.json` at page time. A listing is
  used only with a display name and confidence other than "low". Its name is
  split into the form brand and the model, with trailing SKU codes dropped
  ("Acer Nitro V 15 ANV15-52-5914" becomes Acer / "Nitro V 15"; "OMEN 16-am2163TX"
  becomes HP / "OMEN 16"). Sub-brands (OMEN, ThinkPad, TUF, ROG, Redmi…) map to
  their form brand and stay in the model name. A plain code is kept when it is
  the model's own name ("Legion Y9000P").
- **One row per brand + model**, merging its listings. A field the listings
  disagree on is left empty, a multi-variant listing (its specs are the lowest
  option) never sets RAM or storage, and a GPU is filled only when it names a
  card (RTX, GTX, RX, Arc, Quadro, MX).
- **Matching:** every typed word must be in the name, in any order, ignoring
  case and spaces. Names starting with the typed text come first, then the
  most-listed.
- **The list** is the university box's combobox (same look and keys): arrows
  move, Enter picks (and never moves to step 3 while the list is open), Escape
  closes. The side text is the year (Mac) or the CPU (shop).
- **Picking** sets the model, fills only empty fields, and skips CPU or GPU when
  its "Saya tak pasti" box is ticked. Each filled field shows "Diisi automatik,
  sila semak" ("Filled in automatically, please check") until the student
  changes it.
- **Analytics:** the advisor's event endpoint has no tag field, so the tag is in
  the name: `share_spec_suggest_mac` and `share_spec_suggest_shop` (advisor PR).
- If a data file fails to load, that source simply has no suggestions.

### Phase 3: soft warnings (after Phase 2 is live)

Warnings that never block. They show when Seterusnya is pressed, and a second
press goes on (Q13):

- a MacBook with less than 8 GB RAM;
- an RTX x070 or higher (4070, 5070, 5080, 5090) under RM4,000;
- any price over RM15,000.

#### Phase 3: how it was built (2026-12-19)

- The checks run only once step 2 has no field errors: errors come first.
- **RTX x070 or higher** means the RTX 40 and 50 series at 70, 80 or 90
  (4070, 4080, 4090, 5070, 5080, 5090, Ti included), matched anywhere in the
  GPU text. A GPU marked "Saya tak pasti" is never checked. "Under RM4,000"
  is strictly below 4000; "over RM15,000" is strictly above 15000.
- **A MacBook** is any laptop with brand Apple.
- The warnings show in one box at the bottom of step 2 ("Semak sekali lagi",
  one line per warning, then "Jika betul, tekan Seterusnya sekali lagi."). The
  box takes focus so a screen reader reads it. It uses the accent colour, not
  the error colour, because nothing is wrong yet.
- A second Seterusnya with the same brand, model, RAM, GPU and price goes on.
  If any of those change, they are checked again. Going back to step 2 and on
  again with the same values does not warn twice.
- Nothing is counted or sent for a warning.

### Dropped

- A "detect my GPU" button (WebGL renderer string) (Q14): unreliable and
  confusing on phones.

## Implementation Decisions

- The sentinel is a constant on the `app` object (`SPEC_UNSURE`), so the
  validator, the payload, the display helpers and the tests agree on one value.
  The API stores it as plain text; no API or schema change.
- Display goes through two helpers (CPU text, GPU text) used by the Teroka card,
  the compare list and the spec line, so no view prints the raw value.
- A single "has a graphics card" helper replaces the old "GPU text is not empty"
  checks in Quick Match.
- The "real text" rule counts Unicode letters and digits, so "M1" passes and
  "-" or "x" fails.
- The filler-word pattern only applies to CPU; a model name like "X" fails on
  length anyway.
- The guide is a native `<details>` element, so it needs no script and works
  with the keyboard and screen readers. Each guide line is a `<strong>` lead
  plus a translated `<span>`, because the i18n build swaps only leaf text.
- Checkbox rows are at least 44px tall for touch.

## Testing Decisions

- One browser test, `tests/browser/kongsi-laptop-step.cjs`, drives the real form
  against the fixture API and checks what a student sees and what gets POSTed:
  empty RAM/storage errors, the new brands, the model and CPU rules, the
  checkboxes (disabled box, `Tak pasti` in the payload, `null` for empty GPU),
  the draft restore, the guide, the Teroka labels in Malay and English, and Quick
  Match's GPU check.
- Phase 2: `scripts/spec-suggest.test.mjs` (names, merging, the MacBook
  table, matching) and `tests/browser/kongsi-suggest.cjs` (the list, filling,
  notes, events, a missing shop list, English).
- Phase 3: `softWarnings` in `scripts/spec-suggest.test.mjs` and
  `tests/browser/kongsi-warnings.cjs` (once, again after a change, errors first,
  English).
- Prior art: `tests/browser/other-category.cjs` and
  `tests/browser/university-search.cjs`.
- No advisor test: the advisor never reads review CPU/GPU (see Phase 1b).

## Out of Scope

- Editing or deleting existing reviews.
- Any outside laptop-specs API.
- Scraping shop sites.
- Making GPU required.

## Layout polish (Hallmark audit, 2026-12-19)

Decided with the owner after a Hallmark audit of the live step. Looks and
wording only; validation, suggestions and warnings are unchanged.

- The GPU label sits in a 44px `.label-row` like the CPU label with its
  "Cara semak?", so the CPU and GPU fields start level in two columns.
- Each CPU and GPU error sits right under its field, above "Saya tak pasti".
- GPU label: "Kad Grafik (GPU)" with a muted "(pilihan)", no dash. The
  placeholder is just "Cth: NVIDIA RTX 3060"; a hint under the field says
  "Kosongkan jika tiada kad grafik berasingan." (linked by aria-describedby).
- Under the step heading: "Isi apa yang anda tahu. Tak pasti? Tandakan
  'Saya tak pasti'." The three step headings stay as they are.
- Dark mode `--control-border` goes from 2.2:1 to 3.6:1 on the card
  (WCAG 1.4.11). The token is shared, so every dark-mode input and chip
  edge gets the same fix.
- Left as they are: Harga alone in its row, the Model example, and the
  accent "Cara semak?".
