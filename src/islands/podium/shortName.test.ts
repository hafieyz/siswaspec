import { describe, expect, it } from 'vitest';
import { shortName } from './shortName';

describe('shortName', () => {
  it('uses the name students know for well-known universities', () => {
    expect(shortName('Universiti Teknologi Malaysia')).toBe('UTM');
    expect(shortName('Universiti Teknologi MARA')).toBe('UiTM');
    expect(shortName('Universiti Malaya')).toBe('UM');
    expect(shortName('Universiti Malaysia Sarawak')).toBe('UNIMAS');
    expect(shortName('Universiti Teknikal Malaysia Melaka')).toBe('UTeM');
    expect(shortName('Universiti Islam Antarabangsa Malaysia')).toBe('UIAM');
  });

  it('ignores case and extra spaces', () => {
    expect(shortName('  universiti   teknologi mara ')).toBe('UiTM');
  });

  it('keeps an acronym written in brackets', () => {
    expect(shortName('Kolej Contoh Hebat (KCH)')).toBe('KCH');
  });

  it('keeps a name that is already short', () => {
    expect(shortName('UNITEN')).toBe('UNITEN');
    expect(shortName("Taylor's")).toBe("Taylor's");
  });

  it('falls back to initials, skipping small words, at most 5 letters', () => {
    expect(shortName('Universiti Sains dan Teknologi Contoh')).toBe('USTC');
    expect(shortName('Akademi Seni Budaya Dan Warisan Kebangsaan Malaysia')).toBe('ASBWK');
  });

  it('never returns an empty badge', () => {
    expect(shortName('')).toBe('?');
    expect(shortName('   ')).toBe('?');
  });
});
