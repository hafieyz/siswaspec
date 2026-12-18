import { describe, expect, it } from 'vitest';
import { pickSheet, sample } from './siswa-motion';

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

// Each mood loops ping-pong with soft turns (owner, 2026-12-13): frames 1 to
// 60 and back to 1, slowing at each end, at the sheet's natural 20 fps, so a
// round trip is about 6 s and it never jumps from frame 60 back to frame 1.
describe('sample: ping-pong with soft turns', () => {
  const SWEEP = 59 * 50;              // one way, 2.95 s
  const at = (mode: number, t: number) => sample(mode, t);
  const frameOf = (mode: number, t: number) =>
    at(mode, t).reduce((sum, l) => sum + l.index * l.weight, 0);

  it('starts on the mood\'s first frame and turns on its last', () => {
    expect(frameOf(1, 0)).toBeCloseTo(0, 5);
    expect(frameOf(1, SWEEP)).toBeCloseTo(59, 5);
    expect(frameOf(1, 2 * SWEEP)).toBeCloseTo(0, 5);
    expect(frameOf(2, 0)).toBeCloseTo(60, 5);
    expect(frameOf(3, SWEEP)).toBeCloseTo(179, 5);
  });

  it('plays back the way it came', () => {
    for (const t of [120, 700, 1475, 2400]) {
      expect(frameOf(1, 2 * SWEEP - t)).toBeCloseTo(frameOf(1, t), 5);
    }
  });

  it('only ever blends neighbouring frames inside the mood', () => {
    for (let mode = 1; mode <= 3; mode++) {
      for (let t = 0; t < 4 * SWEEP; t += 17) {
        const layers = at(mode, t).filter((l) => l.weight > 0);
        for (const l of layers) {
          expect(l.index).toBeGreaterThanOrEqual((mode - 1) * 60);
          expect(l.index).toBeLessThan(mode * 60);
        }
        if (layers.length === 2) expect(Math.abs(layers[0].index - layers[1].index)).toBe(1);
        expect(layers.reduce((s, l) => s + l.weight, 0)).toBeCloseTo(1, 5);
      }
    }
  });

  it('slows down at each turn', () => {
    const step = (t: number) => Math.abs(frameOf(1, t + 50) - frameOf(1, t));
    const middle = step(SWEEP / 2 - 25);
    expect(step(0)).toBeLessThan(middle / 4);
    expect(step(SWEEP - 50)).toBeLessThan(middle / 4);
    expect(middle).toBeGreaterThan(1);      // about 1.57 frames per 50 ms
  });
});
