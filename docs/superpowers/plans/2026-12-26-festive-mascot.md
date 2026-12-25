# Festive mascot, step 1: Implementation Plan

**Goal:** Utama's mascot dresses up by date: New Year, Chinese New Year, Ramadan, Aidilfitri.
**Spec:** `docs/specs/festive-mascot.md`. **Execution:** native, in one session, one PR.

## Global constraints

Utama only. Islands JS at most 120 KB gzip. No CSP change. Nothing of a theme
downloads on a plain day. Reduced motion holds still. BM and EN. 320px up.
A theme with an unconfirmed date never shows.

## Tasks

- [x] **1. Dates and choice.** `src/islands/festive/festive.ts`, `festive.test.ts`.
  `themeOn(now: number, dates?: FestiveDate[], on?: boolean): ThemeId | null`
  and `currentTheme(): Theme | null` (reads `window.__festive`, a theme id, `none` or `auto`, for tests).
  Pins: first and last day, day before and after, 00:00 in Malaysia, the shorter wins, unconfirmed, off, unlisted year.
- [x] **2. Player hook.** `src/lib/siswa-motion.ts`: option `decorate(ctx, layers, pose, px)`, called between the fur
  and the eyes; `refresh()` redraws a still pose. Pin: called once per draw, before the eyes.
- [x] **3. Accessories.** `src/islands/festive/wear.ts` (own chunk), `assets/brand/mascot-fur-mask.webp`.
  `loadWear(id: ThemeId): Promise<Wear | null>`; null when the mask fails.
- [x] **4. Hero.** HeroMascot (greeting, accessory), HeroFloaters (pictures, places), spark colours, `mascot.fest.*` texts.
- [x] **5. Browser test** `tests/browser/festive-mascot.cjs`; `scripts/hermetic.cjs` pins every other test to a plain day.
- [ ] **6.** Glossary, spec status, full suite, drawing time with and without the accessory, screenshots, draft PR.

## Review focus

- A theme starts while old tests run on the real date: they must not break (hermetic pin).
- The mask or the accessory file fails: usual mascot, no error.
- The window crosses 900px: the accessory stays after the sheet is swapped.
- "Mula semula" after a chat: the festive greeting returns, not the usual one.
- Phones with the Review strip, 360x740: the shorter scene keeps its pictures off the text.
