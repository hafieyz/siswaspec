import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountAvatar } from './siswa-motion';

// mountAvatar in a fake browser: a canvas that counts draws, an image whose
// decode() we resolve by hand, and requestAnimationFrame driven by the test.
// Speed audit 2026-12-18: the mascot decoded its sheet on the main thread at
// the first draw (a 230 ms task) and redrew on every display frame.
let frames: Array<(t: number) => void>;
let draws: number;
let decodeDone: () => void;
let lastImage: FakeImage;

class FakeImage {
  naturalWidth = 15 * 192;
  decoding = '';
  onload: (() => void) | null = null;
  src = '';
  decode = vi.fn(() => new Promise<void>((resolve) => { decodeDone = resolve; }));
  constructor() { lastImage = this; }
}

function fakeCanvas() {
  const ctx = new Proxy({}, {
    get: (_t, key) => (key === 'clearRect' ? () => { draws++; }
      : key === 'createRadialGradient' ? () => ({ addColorStop() {} })
      : () => {}),
    set: () => true,
  });
  return {
    dataset: {} as Record<string, string>, width: 0, height: 0, clientWidth: 96,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 96, height: 96 }),
  } as unknown as HTMLCanvasElement;
}

beforeEach(() => {
  frames = []; draws = 0; lastImage = undefined as unknown as FakeImage;
  vi.stubGlobal('createImageBitmap', undefined);
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, devicePixelRatio: 1,
  });
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener() {} });
  vi.stubGlobal('requestAnimationFrame', (fn: (t: number) => void) => { frames.push(fn); return frames.length; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('performance', { now: () => 0 });
});
afterEach(() => vi.unstubAllGlobals());

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('mountAvatar with createImageBitmap', () => {
  it('fetches the sheet and draws from a bitmap decoded off the main thread', async () => {
    const bitmap = { width: 15 * 192, height: 12 * 192, close: vi.fn() };
    const blob = { size: 1 };
    const fetchSheet = vi.fn(async () => ({ ok: true, blob: async () => blob }));
    const toBitmap = vi.fn(async () => bitmap);
    vi.stubGlobal('fetch', fetchSheet);
    vi.stubGlobal('createImageBitmap', toBitmap);
    const made = vi.fn();
    vi.stubGlobal('Image', class { constructor() { made(); } });
    const ready = vi.fn();
    const player = mountAvatar(fakeCanvas(), '/s.webp', { onReady: ready });
    await flush(); await flush();
    expect(fetchSheet).toHaveBeenCalledWith('/s.webp', expect.anything());
    expect(toBitmap).toHaveBeenCalledWith(blob);
    expect(made).not.toHaveBeenCalled();
    expect(ready).toHaveBeenCalled();
    expect(frames.length).toBe(1);
    player.destroy();
    expect(bitmap.close).toHaveBeenCalled();
  });

  it('falls back to an <img> when the fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));
    vi.stubGlobal('createImageBitmap', vi.fn());
    mountAvatar(fakeCanvas(), '/s.webp');
    await flush(); await flush();
    expect(lastImage?.src).toBe('/s.webp');
  });
});

describe('mountAvatar', () => {
  it('waits for the sheet to decode off the main thread before drawing', async () => {
    const ready = vi.fn();
    mountAvatar(fakeCanvas(), '/s.webp', { onReady: ready });
    lastImage.onload?.();
    await flush();
    expect(lastImage.decode).toHaveBeenCalled();
    expect(ready).not.toHaveBeenCalled();
    expect(frames.length).toBe(0);
    decodeDone();
    await flush();
    expect(ready).toHaveBeenCalled();
    expect(frames.length).toBe(1);
  });

  // The page shows the canvas when it is ready, so it must not be empty then
  // (2026-12-29: the mascot was gone for two frames when it took over from the
  // still picture). Hidden, a canvas has no size: its box says how big it will be.
  it.each([false, true])('is drawn, at the size of its box, before it says it is ready (reduced motion: %s)', async (matches) => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches, addEventListener() {} }), addEventListener() {}, devicePixelRatio: 2 });
    const canvas = Object.assign(fakeCanvas(), { clientWidth: 0, parentElement: { clientWidth: 305 } });
    const seen: number[][] = [];
    mountAvatar(canvas, '/s.webp', { onReady: () => seen.push([draws, canvas.width]) });
    lastImage.onload?.(); decodeDone();
    await flush();
    expect(seen).toEqual([[1, 610]]);
  });

  it('looks past an island\'s host for its box, but never past a hidden one', async () => {
    const inside = async (display: string) => {
      vi.stubGlobal('getComputedStyle', (e: { display: string }) => ({ display: e.display }));
      const canvas = Object.assign(fakeCanvas(), { clientWidth: 0, parentElement: { clientWidth: 0, display, parentElement: { clientWidth: 66 } } });
      mountAvatar(canvas, '/s.webp');
      lastImage.onload?.(); decodeDone();
      await flush();
      return canvas.width;
    };
    expect(await inside('contents')).toBe(66);
    expect(await inside('none')).toBe(44);
  });

  it('still starts if decode fails', async () => {
    const ready = vi.fn();
    mountAvatar(fakeCanvas(), '/s.webp', { onReady: ready });
    lastImage.decode.mockImplementationOnce(() => Promise.reject(new Error('EncodingError')));
    lastImage.onload?.();
    await flush();
    expect(ready).toHaveBeenCalled();
  });

  it('draws at most 30 times a second on a 60 Hz screen', async () => {
    mountAvatar(fakeCanvas(), '/s.webp');
    lastImage.onload?.();
    decodeDone();
    await flush();
    draws = 0;
    for (let i = 1; i <= 60; i++) {
      const next = frames.shift();
      expect(next).toBeTypeOf('function');
      next!(i * (1000 / 60));
    }
    expect(draws).toBeGreaterThanOrEqual(28);
    expect(draws).toBeLessThanOrEqual(31);
  });
});

describe('mountAvatar with an accessory', () => {
  it('draws it once per draw, after the fur and before the eyes', async () => {
    const order: string[] = [];
    const ctx = new Proxy({}, {
      get: (_t, key) => (key === 'createRadialGradient' ? () => { order.push('eye'); return { addColorStop() {} }; }
        : key === 'drawImage' ? () => { order.push('fur'); } : () => {}),
      set: () => true,
    });
    const canvas = Object.assign(fakeCanvas(), { getContext: () => ctx });
    const seen: unknown[][] = [];
    const player = mountAvatar(canvas, '/s.webp', { decorate: (...a) => { order.push('cloth'); seen.push(a); } });
    lastImage.onload!(); decodeDone();
    await flush(); await flush();
    order.length = seen.length = 0; // the first drawing, before it is shown
    frames.shift()!(1000);
    expect(order.filter((x, i) => x !== order[i - 1])).toEqual(['fur', 'cloth', 'eye']);
    const [, layers, pose, px] = seen[0] as [unknown, { index: number }[], number[], number];
    expect(layers.length).toBeGreaterThan(0);
    expect(pose).toHaveLength(5);
    expect(px).toBe(96);
    player.destroy();
  });
});
