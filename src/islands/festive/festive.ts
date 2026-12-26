// Festive themes for Utama's mascot (spec: docs/specs/festive-mascot.md):
// which theme shows today, and what it changes. Atmosphere only.
//
// To turn every theme off (a day of mourning): set ON to false.
//
// The date list is written out by hand and checked against the government's
// schedule every November. `confirmed: false` never shows: it waits for the
// owner to check the date. Ramadan, Aidilfitri and Aidiladha are corrected once
// more after the official announcement. No date for today = the usual mascot.
export const ON = true;

/** What the mascot has on and around it; styles.css has a spark colour for each. */
export type Look =
  | 'ny' | 'cny' | 'ramadan' | 'raya' | 'haji' | 'harvest' | 'merdeka' | 'grad' | 'deepavali' | 'xmas';

export type ThemeId =
  | Exclude<Look, 'harvest'>
  | 'kaamatan' | 'gawai'     // one look, two greetings
  | 'malaysia'               // Merdeka's look
  | 'thaipusam' | 'wesak';   // a greeting only, on the day itself

export interface FestiveDate {
  theme: ThemeId;
  /** First and last day, both included, as Malaysian days. */
  from: string;
  to: string;
  confirmed: boolean;
}

export const DATES: FestiveDate[] = [
  { theme: 'ny', from: '2026-12-28', to: '2027-01-03', confirmed: true },
  { theme: 'thaipusam', from: '2027-01-22', to: '2027-01-22', confirmed: false },
  // The day itself: 6 February 2027. 7 days before to 2 days after.
  { theme: 'cny', from: '2027-01-30', to: '2027-02-08', confirmed: false },
  // The whole month, estimated from 8 February 2027.
  { theme: 'ramadan', from: '2027-02-08', to: '2027-03-09', confirmed: false },
  // 14 days from 1 Syawal, estimated 10 March 2027.
  { theme: 'raya', from: '2027-03-10', to: '2027-03-23', confirmed: false },
  // Estimated 17 May 2027.
  { theme: 'haji', from: '2027-05-10', to: '2027-05-19', confirmed: false },
  { theme: 'wesak', from: '2027-05-20', to: '2027-05-20', confirmed: false },
  // Kaamatan is 30 and 31 May, Gawai 1 and 2 June.
  { theme: 'kaamatan', from: '2027-05-23', to: '2027-05-31', confirmed: false },
  { theme: 'gawai', from: '2027-06-01', to: '2027-06-04', confirmed: false },
  { theme: 'merdeka', from: '2027-08-25', to: '2027-08-31', confirmed: true },
  { theme: 'malaysia', from: '2027-09-01', to: '2027-09-16', confirmed: true },
  { theme: 'grad', from: '2027-10-01', to: '2027-10-20', confirmed: true },
  // The day itself: 28 October 2027.
  { theme: 'deepavali', from: '2027-10-21', to: '2027-10-30', confirmed: false },
  { theme: 'xmas', from: '2027-12-18', to: '2027-12-27', confirmed: true },
  { theme: 'ny', from: '2027-12-28', to: '2028-01-03', confirmed: true },
];

type Pictures = readonly [string, string | null, string, string];

export interface Theme {
  id: ThemeId;
  /** The first greeting's text key. */
  hello: string;
  /** Without a look the theme is its greeting and nothing else. */
  look?: Look;
  /** Around the mascot: top left, top right, lower right, lower left. */
  pictures?: Pictures;
}

const pics = (...names: (string | null)[]) =>
  names.map((n) => n && `/assets/festive/${n}${/\./.test(n) ? '' : '.webp'}`) as unknown as Pictures;

// One row per theme: the look, then its pictures.
const LOOKS: Record<Look, Pictures> = {
  ny: pics('popper', 'balloon', 'star', 'confetti'),
  cny: pics('lantern', 'envelope', 'tangerine', 'firecracker'),
  ramadan: pics('moon', 'sparkles', 'diya', 'star'),
  raya: pics('ketupat.svg', 'moon', 'diya', 'sparkles'),
  haji: pics('mosque', 'moon', 'star', 'sparkles'),
  harvest: pics('rice', 'sunflower', 'rice', 'hibiscus'),
  merdeka: pics('wau.svg', null, 'star', 'hibiscus'), // the flag is in the top right
  grad: pics('bouquet', 'trophy', 'star', 'scroll'),
  deepavali: pics('diya', 'blossom', 'sparkles', 'sunflower'),
  xmas: pics('tree', 'snow', 'gift', 'bell'),
};
export const FLAG = '/assets/festive/jalur-gemilang.svg';

const theme = (id: ThemeId, look?: Look): Theme =>
  ({ id, hello: `mascot.fest.${id}`, ...(look && { look, pictures: LOOKS[look] }) });

export const THEMES: Record<ThemeId, Theme> = {
  ny: theme('ny', 'ny'),
  cny: theme('cny', 'cny'),
  ramadan: theme('ramadan', 'ramadan'),
  raya: theme('raya', 'raya'),
  haji: theme('haji', 'haji'),
  kaamatan: theme('kaamatan', 'harvest'),
  gawai: theme('gawai', 'harvest'),
  merdeka: theme('merdeka', 'merdeka'),
  malaysia: theme('malaysia', 'merdeka'),
  grad: theme('grad', 'grad'),
  deepavali: theme('deepavali', 'deepavali'),
  xmas: theme('xmas', 'xmas'),
  thaipusam: theme('thaipusam'),
  wesak: theme('wesak'),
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
