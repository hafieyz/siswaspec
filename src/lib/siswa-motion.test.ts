import { describe, expect, it } from 'vitest';
import { pickSheet } from './siswa-motion';

// The mascot has two sprite sheets: 192px frames (small, shared with the chat
// header) and 384px frames (the owner's frames AI-upscaled, about 2.4 MB). The big one
// is only worth its weight where the mascot shows bigger than 192 real pixels.
describe('pickSheet', () => {
  const small = '/s.webp', large = '/l.webp';

  it('keeps the small sheet for the chat header and phone hero', () => {
    expect(pickSheet(44, 3, small, large)).toBe(small);    // header avatar, 132 real px
    expect(pickSheet(96, 2, small, large)).toBe(small);    // phone hero, 192 real px
  });

  it('takes the large sheet for the desktop hero', () => {
    expect(pickSheet(370, 1, small, large)).toBe(large);   // 370 real px
    expect(pickSheet(370, 2, small, large)).toBe(large);
  });

  it('allows a little stretch before switching', () => {
    expect(pickSheet(110, 2, small, large)).toBe(small);   // 220 real px, under 15% over
    expect(pickSheet(115, 2, small, large)).toBe(large);   // 230 real px
  });

  it('falls back to the small sheet when it cannot measure', () => {
    expect(pickSheet(0, 2, small, large)).toBe(small);
  });
});
