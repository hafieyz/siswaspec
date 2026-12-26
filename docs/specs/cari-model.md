# Cari Model: specs on cards, a better order, and filters

Status: PR 1 in build. PR 2 not started. Agreed 2026-12-22 ("Yes to all").

Why: the Model tab showed a photo, a name and a price, cheapest first. A
student could not see RAM or storage, and the first screen was RM500 to
RM1,000 old laptops.

## PR 1: cards and order

1. **Spec line** under the price: RAM, storage, CPU, and the GPU only when it
   names a real graphics card. Example: "8GB, 512GB, Ryzen 3 7320U". From
   `data/model-specs.json`, and only when RAM, storage and CPU are all known
   and the row's confidence is not low.
2. **Unknown specs** say "Spesifikasi: semak di kedai". Never guessed.
3. **Listings that sell several versions** (`multiVariant`) add "Ada beberapa
   pilihan, semak harga di kedai", because the price may be another version's.
4. **"Spesifikasi jelas dahulu"** is the starting order: listings not marked
   used, with known specs and 8GB RAM or more, then the rest. Cheapest first
   in each group. The three older orders stay. Commission never plays a part.

The list waits up to 3 seconds for the spec file, so it does not jump. If the
file is late or fails, the list shows without spec lines, cheapest first.

The rules live in `spec-suggest.js` (`listingSpec`, `clearFirst`).

## PR 2: filters

5. **Price ranges:** Semua, Bawah RM2,000, RM2,000–3,000, RM3,000–4,000,
   RM4,000–6,000, RM6,000+. Starts on RM2,000–3,000; typing a search moves to
   Semua unless the student has picked a range. Check the starting range
   against the live list first: on 2026-12-22 it held 12 laptops.
6. **RAM:** Semua, 8GB+, 16GB+. Starts on Semua. When on, say how many
   listings are hidden because their RAM is unknown.
7. **Used:** a "Sembunyikan yang ditanda terpakai" checkbox, off by default.
   No "Baharu" filter: many used laptops are not marked.
8. **Phone:** search and price ranges stay visible (ranges scroll sideways);
   RAM, shop, order and used sit behind "Tapis". Always show a count.

## Not included

Changes to the daily data jobs, the advisor or Quick Match.
