// Festive themes for Utama's mascot (spec: docs/specs/festive-mascot.md):
// which theme shows today, and what it changes. Atmosphere only.
//
// To turn every theme off (a day of mourning): set ON to false.
//
// The date list is written out by hand and checked against the government's
// schedule every November. `confirmed: false` never shows: it waits for the
// owner to check the date. Ramadan and Aidilfitri are corrected once more
// after the official announcement. No date for today = the usual mascot.
export const ON = true;

export type ThemeId = 'ny' | 'cny' | 'ramadan' | 'raya';

export interface FestiveDate {
  theme: ThemeId;
  /** First and last day, both included, as Malaysian days. */
  from: string;
  to: string;
  confirmed: boolean;
}

export const DATES: FestiveDate[] = [
  { theme: 'ny', from: '2026-12-28', to: '2027-01-03', confirmed: true },
  // The day itself: 6 February 2027. 7 days before to 2 days after.
  { theme: 'cny', from: '2027-01-30', to: '2027-02-08', confirmed: false },
  // The whole month, estimated from 8 February 2027.
  { theme: 'ramadan', from: '2027-02-08', to: '2027-03-09', confirmed: false },
  // 14 days from 1 Syawal, estimated 10 March 2027.
  { theme: 'raya', from: '2027-03-10', to: '2027-03-23', confirmed: false },
  { theme: 'ny', from: '2027-12-28', to: '2028-01-03', confirmed: true },
];

export interface Theme {
  id: ThemeId;
  /** The first greeting's text key. */
  hello: string;
  /** Around the mascot: top left, top right, then the lower two. */
  pictures: [string, string, string, string];
}

const pic = (name: string) => `/assets/festive/${name}`;

export const THEMES: Record<ThemeId, Theme> = {
  ny: { id: 'ny', hello: 'mascot.fest.ny', pictures: [pic('popper.webp'), pic('balloon.webp'), pic('star.webp'), pic('confetti.webp')] },
  cny: { id: 'cny', hello: 'mascot.fest.cny', pictures: [pic('lantern.webp'), pic('envelope.webp'), pic('tangerine.webp'), pic('firecracker.webp')] },
  ramadan: { id: 'ramadan', hello: 'mascot.fest.ramadan', pictures: [pic('moon.webp'), pic('sparkles.webp'), pic('diya.webp'), pic('star.webp')] },
  raya: { id: 'raya', hello: 'mascot.fest.raya', pictures: [pic('ketupat.svg'), pic('moon.webp'), pic('diya.webp'), pic('sparkles.webp')] },
};

const DAY_MS = 86_400_000;
const MALAYSIA_MS = 8 * 3_600_000; // UTC+8, no summer time

const length = (d: FestiveDate) => Date.parse(d.to) - Date.parse(d.from) + DAY_MS;

/** The theme for a moment in time. Where two overlap, the shorter one wins. */
export function themeOn(now: number, dates: FestiveDate[] = DATES, on = ON): ThemeId | null {
  if (!on) return null;
  const day = new Date(now + MALAYSIA_MS).toISOString().slice(0, 10);
  const today = dates.filter((d) => d.confirmed && d.from <= day && day <= d.to);
  today.sort((a, b) => length(a) - length(b));
  return today[0]?.theme ?? null;
}

/** Today's theme. Browser tests set window.__festive to a theme's id, or to
 * 'none' (scripts/hermetic.cjs), so they do not change with the calendar. */
export function currentTheme(): Theme | null {
  const forced = (globalThis as { __festive?: string }).__festive ?? 'auto';
  const id = forced === 'auto' ? themeOn(Date.now()) : forced;
  return THEMES[id as ThemeId] ?? null;
}
