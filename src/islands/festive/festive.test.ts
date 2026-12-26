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
      expect(THEMES[d.theme].pictures).toHaveLength(4);
    }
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
