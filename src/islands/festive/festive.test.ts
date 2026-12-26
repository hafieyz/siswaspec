import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentTheme, DATES, THEMES, themeOn, type FestiveDate } from './festive';

// A moment in Malaysian time.
const my = (s: string) => Date.parse(`${s}+08:00`);
const LIST: FestiveDate[] = [
  { theme: 'cny', from: '2027-01-30', to: '2027-02-08', confirmed: true },
  { theme: 'ramadan', from: '2027-02-08', to: '2027-03-09', confirmed: true },
  { theme: 'raya', from: '2027-03-10', to: '2027-03-23', confirmed: false },
];

describe('themeOn', () => {
  it('starts at 00:00 on the first day and ends after the last, in Malaysia', () => {
    expect(themeOn(my('2027-01-29T23:59:59'), LIST)).toBeNull();
    expect(themeOn(my('2027-01-30T00:00:00'), LIST)).toBe('cny');
    expect(themeOn(my('2027-03-09T23:59:59'), LIST)).toBe('ramadan');
    expect(themeOn(my('2027-03-10T00:00:00'), LIST)).toBeNull();
  });
  it('lets the shorter theme win where two overlap, whatever the order', () => {
    expect(themeOn(my('2027-02-08T12:00:00'), LIST)).toBe('cny');
    expect(themeOn(my('2027-02-08T12:00:00'), [...LIST].reverse())).toBe('cny');
    expect(themeOn(my('2027-02-09T00:00:00'), LIST)).toBe('ramadan');
  });
  it('never shows a date that is not confirmed', () => {
    expect(themeOn(my('2027-03-15T12:00:00'), LIST)).toBeNull();
  });
  it('shows nothing when switched off, or in a year nobody listed', () => {
    expect(themeOn(my('2027-02-01T12:00:00'), LIST, false)).toBeNull();
    expect(themeOn(my('2040-02-01T12:00:00'))).toBeNull();
  });
});

describe('the date list', () => {
  it('shows New Year from 28 December to 3 January', () => {
    expect(themeOn(my('2026-12-27T23:59:59'))).toBeNull();
    expect(themeOn(my('2026-12-28T00:00:00'))).toBe('ny');
    expect(themeOn(my('2027-01-03T23:59:59'))).toBe('ny');
    expect(themeOn(my('2027-01-04T00:00:00'))).toBeNull();
  });
  it('has real days in order, and a theme for each', () => {
    for (const d of DATES) {
      for (const day of [d.from, d.to]) expect(new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10)).toBe(day);
      expect(d.from <= d.to).toBe(true);
      expect(THEMES[d.theme].hello).toMatch(/^mascot\.fest\./);
      if (THEMES[d.theme].look) expect(THEMES[d.theme].pictures).toHaveLength(4);
    }
  });
  it('shows the days the owner fixed in 2027', () => {
    const on = (day: string) => themeOn(my(`${day}T12:00:00`));
    expect([on('2027-08-24'), on('2027-08-25'), on('2027-08-31')]).toEqual([null, 'merdeka', 'merdeka']);
    expect([on('2027-09-01'), on('2027-09-16'), on('2027-09-17')]).toEqual(['malaysia', 'malaysia', null]);
    expect([on('2027-09-30'), on('2027-10-01'), on('2027-10-20')]).toEqual([null, 'grad', 'grad']);
    expect([on('2027-12-17'), on('2027-12-18'), on('2027-12-27'), on('2027-12-28')]).toEqual([null, 'xmas', 'xmas', 'ny']);
  });
  it('shows the festivals the owner checked for 2027, one theme a day', () => {
    const on = (day: string) => themeOn(my(`${day}T12:00:00`));
    expect([on('2027-01-21'), on('2027-01-22'), on('2027-01-23')]).toEqual([null, 'thaipusam', null]);
    expect([on('2027-01-29'), on('2027-01-30'), on('2027-02-06'), on('2027-02-08')]).toEqual([null, 'cny', 'cny', 'cny']);
    expect([on('2027-02-09'), on('2027-03-09'), on('2027-03-10'), on('2027-03-23'), on('2027-03-24')]).toEqual(['ramadan', 'ramadan', 'raya', 'raya', null]);
    expect([on('2027-05-09'), on('2027-05-10'), on('2027-05-17'), on('2027-05-19')]).toEqual([null, 'haji', 'haji', 'haji']);
    expect([on('2027-05-20'), on('2027-05-21')]).toEqual(['wesak', null]);
    expect([on('2027-10-20'), on('2027-10-21'), on('2027-10-28'), on('2027-10-30'), on('2027-10-31')]).toEqual(['grad', 'deepavali', 'deepavali', 'deepavali', null]);
  });
  it('keeps Kaamatan and Gawai back until their dates are confirmed', () => {
    const all = DATES.map((d) => ({ ...d, confirmed: true }));
    for (const [day, theme] of [['2027-05-31', 'kaamatan'], ['2027-06-01', 'gawai']]) {
      expect(themeOn(my(`${day}T12:00:00`))).toBeNull();
      expect(themeOn(my(`${day}T12:00:00`), all)).toBe(theme);
    }
  });
});

describe('the themes', () => {
  it('Merdeka and Malaysia Day, Kaamatan and Gawai differ only in the greeting', () => {
    for (const [a, b] of [['merdeka', 'malaysia'], ['kaamatan', 'gawai']] as const) {
      expect(THEMES[a].hello).not.toBe(THEMES[b].hello);
      expect({ ...THEMES[a], id: '', hello: '' }).toEqual({ ...THEMES[b], id: '', hello: '' });
    }
  });
  it('Thaipusam and Wesak are a greeting and nothing else', () => {
    for (const id of ['thaipusam', 'wesak'] as const) expect(Object.keys(THEMES[id]).sort()).toEqual(['hello', 'id']);
  });
});

describe('currentTheme', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('goes by the date, unless a test names a theme or none', () => {
    vi.useFakeTimers({ now: my('2026-12-31T09:00:00') });
    expect(currentTheme()?.id).toBe('ny');
    vi.stubGlobal('__festive', 'none');
    expect(currentTheme()).toBeNull();
    vi.stubGlobal('__festive', 'raya');
    expect(currentTheme()?.id).toBe('raya');
    vi.stubGlobal('__festive', 'auto');
    expect(currentTheme()?.id).toBe('ny');
  });
});
