// The SiswaSpecs mascot: pictures of its 3D model (docs/specs/mascot-3d.md,
// owner 2026-12-28; before that the owner's Variant 2, 2026-12-12), in a
// sprite sheet of 180 frames (15 x 12; three moods of 60 frames at 20 fps)
// with the eyes drawn on top, so they can follow the pointer.
//
// Adapted from the owner's siswa-motion.mjs:
// - the sheet is the site's own smaller copy (assets/brand/siswa-mascot.webp,
//   192px frames, shared by the hero and the chat header), or the full
//   384px sheet (siswa-mascot-hd.webp) for the big desktop hero; the
//   frame size is read from whichever loads;
// - the canvas draws at its shown size times the screen's pixel ratio;
// - it only animates while it is on screen and the tab is visible;
// - the sheet is decoded off the main thread (an ImageBitmap) and drawn at
//   most 30 times a second (speed audit 2026-12-18);
// - reduced motion: one still pose per mood, no loop, eyes straight ahead,
//   and the setting is followed live.

export type AvatarMood = 'idle' | 'thinking' | 'replying' | 'auto';
export interface AvatarPlayer {
  setMood(mood: AvatarMood): void;
  /** Redraws the still pose under reduced motion (an accessory has loaded). */
  refresh(): void;
  destroy(): void;
}

const COLS = 15;
const FRAMES_PER_MOOD = 60;
const FRAME_MS = 50;
const LOOP_MS = FRAMES_PER_MOOD * FRAME_MS;
const MOOD_CHANGE_MS = 150;
// The sheet plays at 20 fps; 30 draws a second keeps the blends smooth and
// halves the painting a 60 Hz screen would ask for (speed audit 2026-12-18).
const DRAW_MS = 1000 / 30;
// Pose coordinates are on a 660 x 660 canvas.
const SPACE = 660;
const MOODS: AvatarMood[] = ['auto', 'idle', 'thinking', 'replying'];
// Reduced motion: the still frame for each mood (auto shows idle).
const STILL = [0, 0, 81, 149];

// Per frame: left eye x, y, right eye x, y, and how open both are (1 open).
// Written by scripts/make-mascot.mjs, together with the pictures.
type Pose = [number, number, number, number, number];
const POSES: Pose[] = [[293,345.1,415.7,339.2,1],[296.7,346.4,419.2,338.9,1],[300.4,347.7,422.6,338.6,1],[304,348.9,425.9,338.3,1],[307.6,350.1,429.1,338,1],[311.1,351.3,432.2,337.6,1],[314.4,352.3,435.1,337.2,1],[317.6,353.3,437.9,336.8,1],[320.6,354.2,440.4,336.4,1],[323.3,355,442.7,336,1],[325.8,355.7,444.8,335.5,1],[328,356.3,446.7,335.1,1],[330,356.7,448.2,334.7,1],[331.6,357.1,449.5,334.4,1],[332.9,357.3,450.6,334,1],[333.8,357.4,451.3,333.7,1],[334.5,357.4,451.8,333.3,1],[334.7,357.3,452,333,1],[334.6,357.1,451.9,332.8,1],[334.1,356.7,451.5,332.5,1],[333.3,356.2,450.8,332.3,1],[332.2,355.6,449.9,332,1],[330.7,354.9,448.6,331.8,1],[328.9,354.1,447.1,331.6,1],[326.7,353.2,445.3,331.4,1],[324.3,352.3,443.3,331.3,1],[321.7,351.2,441.1,331.1,1],[318.7,350.1,438.6,330.9,1],[315.6,349,435.9,330.8,1],[312.3,347.8,433,330.7,1],[308.8,346.6,430,330.6,1],[305.3,345.4,426.8,330.6,1],[301.6,344.2,423.5,330.7,1],[297.8,343.1,420.1,330.8,1],[294.1,342,416.6,330.9,0.918],[290.4,341,413.1,331.2,0.489],[286.7,340.1,409.6,331.6,0.06],[283,339.2,406.2,332,0.489],[279.5,338.4,402.7,332.6,0.918],[276.1,337.8,399.4,333.3,1],[272.9,337.3,396.2,334,1],[269.9,336.9,393.1,334.9,1],[267,336.6,390.2,336,1],[264.4,336.5,387.5,337.1,1],[262.1,336.5,385,338.3,1],[260,336.6,382.8,339.5,1],[258.2,336.9,380.9,340.9,1],[256.6,337.2,379.2,342.3,1],[255.4,337.7,377.9,343.7,1],[254.4,338.3,376.8,345.2,1],[253.8,338.9,376.1,346.7,1],[253.5,339.7,375.8,348.1,1],[253.4,340.5,375.7,349.4,1],[253.7,341.3,376,350.7,1],[254.3,342.2,376.7,351.9,1],[255.3,343,377.7,353,1],[256.5,343.8,379,353.9,1],[258,344.6,380.6,354.7,1],[259.8,345.3,382.6,355.3,1],[261.9,345.9,384.8,355.6,1],[301.8,358.8,423.4,356,1],[297.4,359.3,419.7,356.8,1],[293,359.9,415.9,357.6,1],[288.7,360.5,412.1,358.5,1],[284.5,361,408.4,359.4,1],[280.5,361.7,404.8,360.3,1],[276.6,362.3,401.3,361.2,1],[273.1,362.9,398,362.1,1],[269.7,363.6,394.9,362.9,1],[266.7,364.2,392,363.7,1],[264,364.6,389.4,364.3,1],[261.6,365,387.1,364.7,1],[259.6,365.2,385.2,365,1],[258,365.2,383.6,364.9,1],[256.7,365,382.4,364.6,1],[255.9,364.6,381.5,364,1],[255.4,364,381.1,363.1,1],[255.3,363.2,381,362,1],[255.6,362.3,381.4,360.7,1],[256.4,361.4,382.2,359.3,1],[257.5,360.4,383.3,357.8,1],[259,359.5,384.8,356.4,1],[260.9,358.7,386.7,355,1],[263.2,358.1,388.9,353.7,1],[265.8,357.6,391.4,352.7,1],[268.7,357.4,394.2,351.8,1],[271.9,357.5,397.2,351.2,1],[275.4,357.8,400.5,350.8,1],[279.1,358.3,403.9,350.6,1],[283.1,358.9,407.4,350.6,1],[287.2,359.7,411,350.6,1],[291.4,360.5,414.7,350.8,1],[295.7,361.2,418.4,350.9,1],[300,362,422.1,351,1],[304.4,362.6,425.8,351,1],[308.7,363.1,429.4,350.9,1],[312.9,363.4,432.8,350.6,1],[317,363.6,436.1,350.3,1],[320.9,363.6,439.3,349.9,1],[324.7,363.5,442.2,349.4,1],[328.2,363.4,444.9,348.9,0.918],[331.5,363.1,447.5,348.4,0.489],[334.5,362.9,449.7,348,0.06],[337.1,362.6,451.7,347.7,0.489],[339.5,362.4,453.5,347.5,0.918],[341.5,362.2,454.9,347.5,1],[343.1,362,456.1,347.6,1],[344.3,361.9,457,347.8,1],[345.2,361.7,457.6,348.2,1],[345.7,361.6,458,348.6,1],[345.7,361.3,458,349,1],[345.4,360.9,457.8,349.4,1],[344.7,360.4,457.3,349.8,1],[343.6,359.8,456.5,350.2,1],[342.1,358.9,455.4,350.4,1],[340.3,358,454.1,350.6,1],[338.1,356.8,452.5,350.7,1],[335.6,355.6,450.6,350.7,1],[332.8,354.4,448.5,350.7,1],[329.7,353.2,446.2,350.8,1],[308.9,325.6,429.9,318.1,1],[311.6,329.5,432.3,319.5,1],[314.2,333.3,434.5,320.9,1],[316.7,337,436.6,322.4,1],[319,340.4,438.5,323.6,1],[321.1,343.3,440.3,324.6,1],[323,345.7,441.8,325.2,1],[324.7,347.3,443.2,325.5,1],[326.1,348.2,444.4,325.3,1],[327.3,348.4,445.3,324.7,1],[328.1,347.7,446.1,323.6,1],[328.8,346.4,446.6,322.2,1],[329.1,344.4,447,320.4,1],[329.1,341.9,447.1,318.5,1],[328.8,338.9,447,316.4,1],[328.3,335.8,446.7,314.3,1],[327.4,332.5,446.2,312.4,1],[326.3,329.4,445.4,310.7,1],[324.9,326.5,444.4,309.4,1],[323.3,324,443.2,308.6,1],[321.4,322,441.8,308.3,1],[319.3,320.6,440.1,308.7,1],[317,319.8,438.3,309.7,1],[314.5,319.6,436.2,311.3,1],[311.8,320.1,434,313.6,1],[309,321.1,431.6,316.3,1],[306.2,322.5,429,319.5,1],[303.2,324.3,426.2,323,1],[300.2,326.2,423.4,326.6,1],[297.1,328.2,420.4,330.2,1],[294,330,417.4,333.6,1],[290.9,331.7,414.3,336.6,1],[287.9,332.9,411.3,339.2,1],[284.9,333.8,408.2,341.2,1],[282,334.1,405.3,342.5,1],[279.2,333.8,402.4,343,1],[276.5,333,399.6,342.8,1],[273.9,331.7,397,341.9,1],[271.5,330,394.6,340.2,1],[269.3,327.9,392.3,337.9,1],[267.3,325.6,390.3,335.2,1],[265.5,323.2,388.5,332.1,1],[264,320.8,386.9,328.8,1],[262.7,318.6,385.6,325.4,1],[261.7,316.7,384.6,322.2,0.918],[261,315.3,383.9,319.3,0.489],[260.6,314.4,383.5,316.9,0.06],[260.5,314.1,383.3,314.9,0.489],[260.7,314.4,383.5,313.6,0.918],[261.2,315.4,384.1,312.9,1],[262,317.1,384.9,312.9,1],[263.2,319.4,386,313.5,1],[264.7,322.1,387.5,314.6,1],[266.5,325.2,389.2,316.2,1],[268.6,328.6,391.2,318.1,1],[270.9,332.1,393.5,320.3,1],[273.6,335.5,396.1,322.4,1],[276.4,338.6,398.9,324.4,1],[279.5,341.4,401.8,326.3,1],[282.8,343.7,405,327.7,1]];

// The small sheet has 192px frames; the full sheet has 384px frames
// (about 1.8 MB). Take the full one only where the mascot shows more than 15%
// bigger than 192 real pixels (the desktop hero), so phones and the chat
// header never download it.
const SMALL_FRAME = 192;
export function pickSheet(cssPx: number, dpr: number, small: string, large: string): string {
  return cssPx * (dpr || 1) > SMALL_FRAME * 1.15 ? large : small;
}

export type Layer = { index: number; weight: number };

/** Draws on top of the fur and under the eyes, in the 660 x 660 space, once per
 * draw: the frames on show, the eyes' pose, and the canvas's real width. */
export type Decorate = (ctx: CanvasRenderingContext2D, layers: Layer[], pose: readonly number[], px: number) => void;

export interface AvatarOptions { reducedQuery?: string; onReady?: () => void; decorate?: Decorate }

// Each mood loops ping-pong with soft turns (owner, 2026-12-13): its 60
// frames forward, then back, easing in and out at each end, at the natural
// 20 fps (about 6 s there and back). Every step blends neighbouring frames,
// so there is no jump from the last frame back to the first. Auto (not used
// on the site) still plays all 180 straight through.
export function sample(mode: number, elapsed: number): Layer[] {
  if (!mode) {
    const count = POSES.length;
    const time = elapsed % (count * FRAME_MS);
    const position = time / FRAME_MS;
    const i = Math.floor(position);
    const mix = position - i;
    return [{ index: i, weight: 1 - mix }, { index: (i + 1) % count, weight: mix }];
  }
  const offset = (mode - 1) * FRAMES_PER_MOOD;
  const last = FRAMES_PER_MOOD - 1;
  const sweep = last * FRAME_MS;
  const u = (elapsed % (2 * sweep)) / sweep;
  const there = u <= 1 ? u : 2 - u;
  const position = (0.5 - 0.5 * Math.cos(Math.PI * there)) * last;
  const i = Math.min(Math.floor(position), last - 1);
  const mix = position - i;
  return [
    { index: offset + i, weight: 1 - mix },
    { index: offset + i + 1, weight: mix },
  ];
}

// One eye, in the 660 x 660 space. gx and gy are where it looks, -1 to 1.
export function drawEye(c: CanvasRenderingContext2D, x: number, y: number, open: number, gx: number, gy: number) {
  c.save();
  c.translate(x + gx * 21, y + gy * 14);
  c.scale(1, open);
  const grad = c.createRadialGradient(-10, -18, 1, -2, -3, 31);
  grad.addColorStop(0, '#4a4143'); grad.addColorStop(0.34, '#1a1214'); grad.addColorStop(1, '#080506');
  c.fillStyle = grad;
  c.beginPath(); c.ellipse(0, 0, 21, 29.5, 0, 0, Math.PI * 2); c.fill();
  if (open > 0.24) {
    const dot = (dx: number, dy: number, r: number) => {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(dx, dy, r, 0, Math.PI * 2); c.fill();
    };
    dot(-6 + gx * 7, -11 + gy * 7, 6.2);
    dot(7 + gx * 6, -2.5 + gy * 6, 2.9);
  }
  c.restore();
}

export function mountAvatar(canvas: HTMLCanvasElement, src: string, { reducedQuery = '(prefers-reduced-motion: reduce)', onReady, decorate }: AvatarOptions = {}): AvatarPlayer {
  const ctx = canvas.getContext('2d');
  let atlas: ImageBitmap | HTMLImageElement | null = null;
  const cleanup = new AbortController();
  const signal = cleanup.signal;
  const reduced = window.matchMedia(reducedQuery);
  let mode = 1;            // index in MOODS
  let elapsed = 0, last = 0, gx = 0, gy = 0, frame = 0, drawn = -Infinity;
  let shown: Layer[] = [], outgoing: Layer[] = [];
  let pointer: [number, number] | null = null;
  let onScreen = false, ready = false, cell = 0;
  canvas.dataset.avatarMood = 'idle';

  const listen = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) =>
    window.addEventListener(type, fn, { passive: true, signal });
  const track = (e: PointerEvent) => { pointer = [e.clientX, e.clientY]; };
  listen('pointermove', track);
  listen('pointerdown', track);
  listen('pointerup', (e) => { if (e.pointerType === 'touch') pointer = null; });
  listen('blur', () => { pointer = null; });
  listen('pointercancel', () => { pointer = null; });
  listen('pointerout', (e) => { if (!e.relatedTarget) pointer = null; });

  // The canvas has no size while it is hidden, but it will fill its box: the
  // element round it, past an island's host, which has no box (mount.tsx).
  function boxWidth(): number {
    let box = canvas.parentElement;
    while (box && !box.clientWidth && getComputedStyle(box).display === 'contents') box = box.parentElement;
    return box?.clientWidth || 44;
  }

  // Backing store: the shown size times the pixel ratio (at least 1px).
  function fit(): number {
    const px = Math.max(1, Math.round((canvas.clientWidth || boxWidth()) * (window.devicePixelRatio || 1)));
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    return px / SPACE;
  }

  function draw(layers: Layer[]) {
    if (!ctx) return;
    const s = fit();
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.clearRect(0, 0, SPACE, SPACE);
    // Chrome's default smoothing is "low", which makes the upscaled fur soft.
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Add weighted pixels on clear canvas so opaque areas stay opaque.
    // Draw one pair of eyes at the blended pose to keep them sharp.
    const pose: Pose = [0, 0, 0, 0, 0];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const { index: i, weight } of layers) {
      if (!weight || !atlas) continue;
      ctx.globalAlpha = weight;
      ctx.drawImage(atlas, (i % COLS) * cell, Math.floor(i / COLS) * cell, cell, cell, 0, 0, SPACE, SPACE);
      for (let j = 0; j < pose.length; j++) pose[j] += POSES[i][j] * weight;
    }
    ctx.restore();
    decorate?.(ctx, layers, pose, canvas.width);
    const [x, y, u, v, open] = pose;
    drawEye(ctx, x, y, open, gx, gy);
    drawEye(ctx, u, v, open, gx, gy);
    shown = layers;
  }

  function still() {
    gx = 0; gy = 0;
    draw([{ index: STILL[mode], weight: 1 }]);
    outgoing = shown;
    elapsed = 0;
  }

  function tick(now: number) {
    frame = 0;
    // Skip display frames until a draw is due; a little slack keeps a 60 Hz
    // screen on every second frame instead of drifting.
    if (now - drawn < DRAW_MS - 2) { frame = requestAnimationFrame(tick); return; }
    drawn = now;
    // Resume from the visible pose after a pause or long main-thread task.
    const dt = Math.min(FRAME_MS, Math.max(0, now - last));
    last = now;
    elapsed += dt;
    const mood = mode || 1 + (Math.floor(elapsed / LOOP_MS) % 3);
    const layers = sample(mode, elapsed);
    if (outgoing.length && elapsed >= MOOD_CHANGE_MS) outgoing = [];
    if (outgoing.length) {
      const mix = elapsed / MOOD_CHANGE_MS;
      for (const layer of layers) layer.weight *= mix;
      for (const { index, weight } of outgoing) layers.push({ index, weight: weight * (1 - mix) });
    }
    let tx = 0, ty = 0;
    // Thinking looks at the laptop; idle and replying follow the pointer.
    if (pointer && mood !== 2) {
      const box = canvas.getBoundingClientRect();
      const x = pointer[0] - box.left - box.width * 0.53;
      const y = pointer[1] - box.top - box.height * 0.52;
      const d = Math.hypot(x, y, box.width * 0.48);
      tx = x / d; ty = y / d;
    }
    const k = 1 - Math.exp(-dt / 82);
    gx += (tx - gx) * k; gy += (ty - gy) * k;
    draw(layers);
    frame = requestAnimationFrame(tick);
  }

  function stop() { if (frame) cancelAnimationFrame(frame); frame = 0; }

  // Animate only when it can be seen; reduced motion draws one still frame.
  function update() {
    if (!ready) return;
    if (reduced.matches) { stop(); still(); return; }
    if (onScreen && document.visibilityState === 'visible') {
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
    } else stop();
  }

  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => { onScreen = entries.some((e) => e.isIntersecting); update(); })
    : null;
  if (io) io.observe(canvas); else onScreen = true;
  document.addEventListener('visibilitychange', update, { signal });
  reduced.addEventListener('change', update, { signal });

  // Decode the sheet off the main thread before the first draw. A canvas
  // that draws an <img> decodes it again on the main thread, even after
  // img.decode() (a 430 ms task on a mid phone, speed audit 2026-12-18), so
  // the sheet becomes an ImageBitmap; old browsers keep the <img> path.
  function start(sheet: ImageBitmap | HTMLImageElement, width: number) {
    if (signal.aborted) { if ('close' in sheet) sheet.close(); return; }
    atlas = sheet;
    cell = Math.floor(width / COLS);
    if (!cell) return;
    ready = true;
    // Drawn first, then shown: an empty canvas in place of the still picture
    // is a blink (2026-12-29).
    if (reduced.matches) still(); else draw(sample(mode, 0));
    canvas.dataset.avatarReady = 'true';
    onReady?.();
    update();
  }
  function fromImage() {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const decoded = typeof img.decode === 'function' ? img.decode() : Promise.resolve();
      decoded.catch(() => {}).then(() => start(img, img.naturalWidth));
    };
    signal.addEventListener('abort', () => { img.onload = null; });
    img.src = src;
  }
  if (typeof createImageBitmap === 'function' && typeof fetch === 'function') {
    fetch(src, { signal })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
      .then((blob) => createImageBitmap(blob))
      .then((bmp) => start(bmp, bmp.width))
      .catch(() => { if (!signal.aborted) fromImage(); });
  } else fromImage();

  return {
    setMood(value) {
      const next = MOODS.indexOf(value);
      if (next < 0 || next === mode) return;
      mode = next;
      elapsed = 0;
      last = performance.now();
      outgoing = shown;
      canvas.dataset.avatarMood = value;
      if (ready && reduced.matches) still();
    },
    refresh: update,
    destroy() {
      cleanup.abort();
      io?.disconnect();
      stop();
      if (atlas && 'close' in atlas) atlas.close();
      atlas = null;
    },
  };
}
