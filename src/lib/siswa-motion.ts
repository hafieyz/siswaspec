// The SiswaSpecs mascot (Variant 2, supplied by the owner, 2026-12-12): a
// sprite sheet of 180 frames (15 x 12; three moods of 60 frames at 20 fps)
// with the eyes drawn on top, so they can follow the pointer.
//
// Adapted from the owner's siswa-motion.mjs:
// - the sheet is the site's own smaller copy (assets/brand/siswa-mascot.webp,
//   192px frames, shared by the hero and the chat header), or the full
//   384px sheet (siswa-mascot-hd.webp, the owner's frames AI-upscaled) for
//   the big desktop hero. Both are smoothed, each frame together with its
//   neighbours, so the fur doesn't shimmer (owner, 2026-12-13); the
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
type Pose = [number, number, number, number, number];
const POSES: Pose[] = [[289.182, 344.702, 412.223, 344.702, 1.0], [290.748, 345.992, 413.71, 345.521, 1.0], [292.296, 347.123, 415.174, 346.182, 1.0], [293.796, 348.09, 416.586, 346.686, 1.0], [295.206, 348.899, 417.907, 347.039, 1.0], [296.462, 349.572, 419.079, 347.265, 1.0], [297.457, 350.155, 420.002, 347.413, 1.0], [298.013, 350.741, 420.514, 347.577, 1.0], [297.853, 351.496, 420.357, 347.925, 1.0], [296.63, 352.691, 419.205, 348.727, 1.0], [294.133, 354.666, 416.853, 350.326, 1.0], [290.659, 357.627, 413.559, 352.929, 1.0], [287.085, 361.293, 410.143, 356.261, 1.0], [284.26, 364.826, 407.42, 359.485, 1.0], [282.421, 367.414, 405.634, 361.792, 1.0], [281.326, 368.817, 404.564, 362.943, 1.0], [280.635, 369.262, 403.883, 363.164, 1.0], [280.096, 369.086, 403.349, 362.796, 1.0], [279.561, 368.554, 402.819, 362.101, 1.0], [278.962, 367.828, 402.227, 361.244, 1.0], [278.282, 366.995, 401.556, 360.312, 1.0], [277.547, 366.087, 400.83, 359.337, 1.0], [276.831, 365.092, 400.124, 358.308, 1.0], [276.279, 363.939, 399.58, 357.155, 1.0], [276.134, 362.48, 399.438, 355.729, 1.0], [276.728, 360.464, 400.024, 353.779, 1.0], [278.33, 357.569, 401.597, 350.985, 1.0], [280.8, 353.614, 404.009, 347.163, 1.0], [283.395, 348.903, 406.525, 342.618, 1.0], [285.227, 344.298, 408.292, 338.209, 0.996], [285.932, 340.628, 408.971, 334.763, 0.918], [285.682, 338.143, 408.738, 332.528, 0.489], [284.827, 336.619, 407.924, 331.281, 0.06], [283.653, 335.72, 406.804, 330.684, 0.489], [282.348, 335.186, 405.556, 330.476, 0.918], [281.023, 334.853, 404.285, 330.494, 0.996], [279.743, 334.629, 403.054, 330.641, 1.0], [278.548, 334.462, 401.903, 330.865, 1.0], [277.463, 334.321, 400.855, 331.135, 1.0], [276.507, 334.19, 399.93, 331.429, 1.0], [275.693, 334.057, 399.141, 331.735, 1.0], [275.029, 333.915, 398.497, 332.043, 1.0], [274.524, 333.759, 398.006, 332.347, 1.0], [274.181, 333.586, 397.674, 332.64, 1.0], [274.004, 333.395, 397.503, 332.922, 1.0], [273.994, 333.188, 397.495, 333.188, 1.0], [274.149, 332.966, 397.649, 333.44, 1.0], [274.468, 332.733, 397.961, 333.678, 1.0], [274.945, 332.494, 398.428, 333.906, 1.0], [275.575, 332.254, 399.043, 334.126, 1.0], [276.35, 332.022, 399.798, 334.345, 1.0], [277.262, 331.806, 400.684, 334.567, 1.0], [278.3, 331.614, 401.691, 334.8, 1.0], [279.453, 331.457, 402.808, 335.051, 1.0], [280.713, 331.347, 404.023, 335.331, 1.0], [282.072, 331.299, 405.331, 335.651, 1.0], [283.529, 331.335, 406.729, 336.029, 1.0], [285.093, 331.489, 408.224, 336.492, 1.0], [286.784, 331.816, 409.837, 337.089, 1.0], [288.624, 332.42, 411.586, 337.904, 0.996], [290.585, 333.477, 413.445, 339.085, 0.918], [292.478, 335.28, 415.235, 340.874, 0.489], [293.735, 338.233, 416.423, 343.607, 0.06], [293.287, 342.699, 416.009, 347.581, 0.489], [290.045, 348.603, 412.956, 352.73, 0.918], [284.23, 355.091, 407.416, 358.344, 0.996], [278.022, 360.929, 401.415, 363.399, 1.0], [274.101, 365.39, 397.58, 367.289, 1.0], [273.981, 368.525, 397.467, 370.055, 1.0], [277.834, 370.742, 401.251, 372.033, 1.0], [285.03, 372.427, 408.223, 373.543, 1.0], [294.532, 373.825, 417.25, 374.784, 1.0], [305.091, 375.061, 427.049, 375.858, 1.0], [315.379, 376.186, 436.363, 376.804, 1.0], [324.127, 377.217, 444.107, 377.636, 1.0], [330.27, 378.158, 449.452, 378.355, 1.0], [333.071, 379.012, 451.87, 378.965, 1.0], [332.188, 379.787, 451.126, 379.471, 1.0], [327.71, 380.493, 447.272, 379.881, 1.0], [320.145, 381.143, 440.653, 380.204, 1.0], [310.372, 381.74, 431.911, 380.446, 1.0], [299.532, 382.28, 421.966, 380.606, 1.0], [288.883, 382.744, 411.937, 380.67, 1.0], [279.622, 383.1, 403.002, 380.61, 1.0], [272.734, 383.307, 396.223, 380.389, 1.0], [268.886, 383.318, 392.38, 379.959, 1.0], [268.376, 383.088, 391.856, 379.278, 1.0], [271.12, 382.583, 394.582, 378.313, 1.0], [276.664, 381.785, 400.051, 377.051, 1.0], [284.219, 380.7, 407.395, 375.503, 1.0], [292.726, 379.36, 415.514, 373.708, 1.0], [300.985, 377.826, 423.243, 371.728, 1.0], [307.8, 376.179, 429.506, 369.642, 1.0], [312.152, 374.51, 433.445, 367.536, 1.0], [313.329, 372.911, 434.486, 365.492, 1.0], [311.021, 371.459, 432.371, 363.584, 1.0], [305.364, 370.206, 427.172, 361.865, 1.0], [296.922, 369.17, 419.297, 360.366, 1.0], [286.629, 368.33, 409.489, 359.081, 1.0], [275.659, 367.636, 398.779, 357.973, 1.0], [265.264, 367.01, 388.372, 356.974, 1.0], [256.6, 366.369, 379.498, 355.999, 1.0], [250.588, 365.634, 373.223, 354.958, 1.0], [247.833, 364.739, 370.303, 353.779, 1.0], [248.594, 363.641, 371.079, 352.411, 1.0], [252.767, 362.312, 375.423, 350.835, 1.0], [259.875, 360.734, 382.744, 349.056, 1.0], [269.034, 358.877, 392.008, 347.079, 1.0], [278.925, 356.667, 401.802, 344.875, 1.0], [287.807, 353.942, 410.416, 342.34, 1.0], [293.722, 350.463, 416.071, 339.291, 1.0], [295.212, 346.073, 417.515, 335.599, 1.0], [292.544, 341.074, 415.049, 331.505, 1.0], [288.078, 336.39, 410.858, 327.756, 1.0], [284.478, 333.002, 407.451, 325.153, 0.996], [282.846, 331.254, 405.91, 323.976, 0.918], [282.885, 330.894, 405.97, 324.021, 0.489], [283.913, 331.501, 406.981, 324.945, 0.06], [285.412, 332.723, 408.44, 326.469, 0.489], [287.092, 334.287, 410.07, 328.379, 0.918], [288.816, 335.906, 411.74, 330.459, 0.996], [290.521, 337.19, 413.393, 332.42, 1.0], [292.181, 337.693, 415.004, 333.972, 1.0], [293.808, 337.359, 416.583, 335.253, 1.0], [295.433, 337.362, 418.136, 337.558, 1.0], [296.981, 340.198, 419.558, 343.219, 1.0], [298.199, 347.343, 420.584, 353.204, 1.0], [298.967, 356.583, 421.133, 364.794, 1.0], [299.58, 363.34, 421.539, 373.251, 1.0], [300.44, 364.301, 422.224, 375.384, 1.0], [301.686, 359.176, 423.324, 371.095, 1.0], [303.143, 350.302, 424.659, 362.871, 1.0], [304.485, 341.363, 425.897, 354.487, 1.0], [305.403, 335.909, 426.725, 349.542, 1.0], [305.694, 336.093, 426.94, 350.215, 1.0], [305.298, 341.963, 426.481, 356.561, 1.0], [304.32, 351.465, 425.452, 366.536, 1.0], [303.045, 361.179, 424.138, 376.718, 1.0], [301.868, 367.525, 422.934, 383.528, 1.0], [301.133, 368.028, 422.183, 384.489, 1.0], [300.964, 362.157, 422.009, 379.068, 1.0], [301.204, 351.504, 422.253, 368.855, 1.0], [301.495, 339.26, 422.557, 357.039, 1.0], [301.438, 329.109, 422.52, 347.303, 1.0], [300.73, 323.933, 421.837, 342.525, 1.0], [299.243, 324.811, 420.381, 343.783, 1.0], [297.066, 330.669, 418.238, 350.001, 1.0], [294.509, 338.662, 415.716, 358.331, 1.0], [292.036, 345.173, 413.279, 365.155, 1.0], [290.099, 347.098, 411.379, 367.367, 1.0], [288.952, 342.943, 410.268, 363.472, 1.0], [288.543, 333.34, 409.893, 354.099, 1.0], [288.547, 320.853, 409.93, 341.814, 1.0], [288.506, 309.102, 409.919, 330.232, 1.0], [288.0, 301.479, 409.442, 322.747, 1.0], [286.785, 299.976, 408.255, 321.349, 1.0], [284.87, 304.525, 406.366, 325.969, 1.0], [282.524, 313.035, 404.046, 334.517, 1.0], [280.21, 322.107, 401.758, 343.593, 1.0], [278.425, 328.214, 400.0, 349.672, 1.0], [277.516, 328.959, 399.118, 350.354, 1.0], [277.542, 323.912, 399.173, 345.212, 1.0], [278.264, 314.767, 399.927, 335.939, 1.0], [279.24, 304.753, 400.937, 325.764, 1.0], [279.994, 297.483, 401.727, 318.3, 1.0], [280.189, 295.678, 401.962, 316.269, 0.996], [279.733, 300.243, 401.549, 320.57, 0.918], [278.805, 309.956, 400.669, 329.976, 0.489], [277.793, 321.847, 399.71, 341.503, 0.06], [277.162, 332.187, 399.141, 351.393, 0.489], [277.276, 337.831, 399.335, 356.444, 0.918], [278.23, 337.456, 400.398, 355.231, 0.996], [279.761, 332.314, 402.082, 348.844, 1.0], [281.319, 326.078, 403.848, 340.766, 1.0], [282.426, 323.169, 405.199, 335.332, 1.0], [283.121, 325.63, 406.113, 334.824, 1.0], [283.851, 331.473, 406.979, 337.801, 1.0], [284.895, 337.215, 408.068, 341.234, 1.0], [286.211, 341.154, 409.368, 343.519, 1.0], [287.679, 343.501, 410.786, 344.715, 1.0]];

// The small sheet has 192px frames; the full sheet has 384px frames (the
// owner's 256px frames AI-upscaled, owner 2026-12-12; about 2.4 MB). Take the full one only where the mascot shows more than 15%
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

  // Backing store: the shown size times the pixel ratio (at least 1px).
  function fit(): number {
    const px = Math.max(1, Math.round((canvas.clientWidth || 44) * (window.devicePixelRatio || 1)));
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    return px / SPACE;
  }

  function eye(c: CanvasRenderingContext2D, x: number, y: number, open: number) {
    c.save();
    c.translate(x + gx * 21, y + gy * 14);
    c.scale(1, open);
    const grad = c.createRadialGradient(-8, -19, 1, 0, 0, 32);
    grad.addColorStop(0, '#615057'); grad.addColorStop(0.54, '#170f14'); grad.addColorStop(1, '#080507');
    c.fillStyle = grad;
    c.beginPath(); c.ellipse(0, 0, 20.5, 29, 0, 0, Math.PI * 2); c.fill();
    if (open > 0.24) {
      const dot = (dx: number, dy: number, r: number, color: string) => {
        c.fillStyle = color; c.beginPath(); c.arc(dx, dy, r, 0, Math.PI * 2); c.fill();
      };
      dot(-6 + gx * 7, -12 + gy * 7, 5, '#fffdf4');
      dot(6 + gx * 6, -4 + gy * 6, 2.6, '#fff9');
    }
    c.restore();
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
    eye(ctx, x, y, open);
    eye(ctx, u, v, open);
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
