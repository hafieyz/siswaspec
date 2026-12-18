# Spec: Kongsi Laptop step (step 2) enhancement

Status: Phase 1 in build · Decided in the grilling session of 2026-12-18 (Q1–Q15)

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

### Phase 3: soft warnings (after Phase 2 is live)

Warnings that never block. They show when Seterusnya is pressed, and a second
press goes on (Q13):

- a MacBook with less than 8 GB RAM;
- an RTX x070 or higher (4070, 5070, 5080, 5090) under RM4,000;
- any price over RM15,000.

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
- Prior art: `tests/browser/other-category.cjs` and
  `tests/browser/university-search.cjs`.
- No advisor test: the advisor never reads review CPU/GPU (see Phase 1b).

## Out of Scope

- Editing or deleting existing reviews.
- Any outside laptop-specs API.
- Scraping shop sites.
- Making GPU required.
