// What a festive theme puts on the mascot (spec: docs/specs/festive-mascot.md).
// Drawn on the mascot's own canvas (660 x 660 space) after each frame of fur: a
// cloth round the body, below the chin, that follows the face. A mask of the
// fur cuts it, so it sits behind the laptop and its edge is furry. Loaded only
// while a theme shows.
import type { Decorate } from '@/lib/siswa-motion';
import type { Look } from './festive';

export const MASK = '/assets/brand/mascot-fur-mask.webp';

type Ctx = CanvasRenderingContext2D;
type Box = [x: number, y: number, width: number, height: number];
type At = (angle: number, down: number) => [number, number];

interface Cloth {
  fill: string;
  /** The thin line along both edges. */
  edge?: string;
  /** Half the cloth's height. */
  half?: number;
  pattern?: (c: Ctx) => void;
  /** Drawn in place of the cloth. */
  garland?: boolean;
  /** The knot and two loose ends on the left. */
  ends?: { fringe?: string; pattern?: (c: Ctx, width: number, length: number) => void };
}

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const SPACE = 660;
const COLS = 15;
const GOLD = '#f3c64e';
const EMERALD = '#0d5a4a';
const SHADE = (a: number) => `rgba(30,8,0,${a})`;
const LIGHT = (a: number) => `rgba(255,255,255,${a})`;
const ARRIVE_MS = 420;
// What the cloth's picture covers, in the space round its middle.
const PICTURE: Box = [-260, -40, 520, 200];
// Only the strip of the mascot the cloth can reach is worked on, at most this
// many pixels wide: a soft cloth needs no more, and it halves the work.
const TOP = 300, DEEP = 270, SHARP = 400;

// Points on the cloth, from its middle: the angle round the body (0 is the
// front), and how far down.
const at: At = (angle, down) => [250 * Math.sin(angle), 34 * Math.cos(angle) + down];
const KNOT = at(-43 * RAD, 2);

// Where that middle goes for a pose. It moves and tilts a little less than the
// face does.
function follow(c: Ctx, scale: number, [x, y, u, v]: readonly number[]) {
  const tilt = Math.atan2(v - y, u - x) * 0.5;
  c.setTransform(scale, 0, 0, scale, 0, -TOP * scale);
  c.transform(Math.cos(tilt), Math.sin(tilt), -0.4 * Math.sin(tilt), 1,
    331 + ((x + u) / 2 - 350) * 0.35, 387 + ((y + v) / 2 - 345) * 0.8);
}

function band(c: Ctx, top: number, bottom: number) {
  c.beginPath();
  for (let a = -90; a <= 90; a += 6) c.lineTo(...at(a * RAD, top));
  for (let a = 90; a >= -90; a -= 6) c.lineTo(...at(a * RAD, bottom));
  c.closePath();
}

// Calls draw at even steps round the body, squeezed toward the sides.
function around(c: Ctx, step: number, down: number, draw: (i: number) => void, from = -84) {
  for (let a = from, i = 0; a <= 84; a += step, i++) {
    c.save();
    c.translate(...at(a * RAD, down));
    c.scale(Math.max(0.2, Math.cos(a * RAD)), 1);
    draw(i);
    c.restore();
  }
}

function dot(c: Ctx, r: number, color: string) {
  c.fillStyle = color; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
}
function diamond(c: Ctx, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.beginPath(); c.moveTo(0, -h); c.lineTo(w, 0); c.lineTo(0, h); c.lineTo(-w, 0); c.closePath(); c.fill();
}
function star(c: Ctx, r: number, color: string) {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const q = i % 2 ? r * 0.42 : r, a = -Math.PI / 2 + (i * Math.PI) / 5;
    c.lineTo(q * Math.cos(a), q * Math.sin(a));
  }
  c.closePath(); c.fill();
}

// A flower seen from the front: three rings of petals.
function flower(c: Ctx, r: number, outer: string, inner: string) {
  for (const [k, petals, color] of [[1, 9, outer], [0.68, 7, inner], [0.36, 5, outer]] as const) {
    c.fillStyle = color;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * TAU + k;
      c.beginPath(); c.arc(Math.cos(a) * r * k * 0.62, Math.sin(a) * r * k * 0.62, r * 0.4 * (0.55 + k * 0.45), 0, TAU); c.fill();
    }
  }
  c.fillStyle = 'rgba(70,10,0,.16)'; c.beginPath(); c.arc(r * 0.2, r * 0.3, r * 0.75, 0, TAU); c.fill();
}
const JASMINE = ['#fffaf0', '#f3e3bd'], ROSE = ['#e0357f', '#f774ac'], MARIGOLD = ['#ffcf3a', '#ffe17a'];
const FLOWERS = [ROSE, JASMINE, MARIGOLD, JASMINE];

// Merdeka has no entry: its flag stands beside the mascot (HeroMascot.tsx).
const CLOTHS: Partial<Record<Look, Cloth>> = {
  // Midnight blue sash with stars.
  ny: { fill: '#26346f', edge: GOLD,
    pattern: (c) => around(c, 13, 0, (i) => star(c, i % 2 ? 8 : 12, i % 2 ? '#fff4cf' : GOLD)) },
  // Red scarf with old coins.
  cny: { fill: '#c5202a', edge: GOLD, ends: { fringe: GOLD },
    pattern: (c) => around(c, 14, 0, () => { dot(c, 10, GOLD); c.fillStyle = '#c5202a'; c.fillRect(-3.4, -3.4, 6.8, 6.8); }) },
  // Soft green scarf with crescents.
  ramadan: { fill: '#5f9f83', edge: '#f1dd9a', ends: {},
    pattern: (c) => around(c, 16, 0, () => { dot(c, 9, '#fbeeb8'); c.translate(4, -2); dot(c, 7.4, '#5f9f83'); }) },
  // Emerald songket.
  raya: { fill: EMERALD, edge: GOLD, half: 27,
    pattern: (c) => {
      around(c, 11, 0, () => { diamond(c, 15, 15, GOLD); diamond(c, 8, 8, EMERALD); diamond(c, 3.5, 3.5, '#ffe9a6'); });
      for (const row of [-14, 14]) around(c, 11, row, () => diamond(c, 4, 4, GOLD), -78.5);
    },
    ends: { fringe: GOLD, pattern: (c, _w, length) => {
      for (let y = 18; y < length; y += 24) for (const x of [-9, 9]) {
        c.save(); c.translate(x, y); diamond(c, 8, 10, GOLD); diamond(c, 4, 5, EMERALD); c.restore();
      }
    } } },
  // Plain white scarf.
  haji: { fill: '#fbf8f0', edge: '#cdb98a',
    ends: { pattern: (c, w, length) => { c.fillStyle = '#cdb98a'; c.fillRect(-w, length - 17, w * 2, 4); c.fillRect(-w, length - 9, w * 2, 3); } } },
  // Black sash with triangles: a general pattern, not one community's own.
  harvest: { fill: '#1f1a1c', edge: '#e2a62b', half: 26,
    pattern: (c) => around(c, 9, 0, (i) => {
      const y = i % 2 ? 14 : -14;
      c.fillStyle = ['#d8412f', '#f5c33f', '#fff3da'][i % 3];
      c.beginPath(); c.moveTo(-11, y); c.lineTo(0, -y); c.lineTo(11, y); c.closePath(); c.fill();
    }) },
  // Navy graduation stole with a star on its ends.
  grad: { fill: '#23407c', edge: GOLD,
    ends: { fringe: GOLD, pattern: (c, w, length) => {
      c.fillStyle = GOLD; c.fillRect(-w, length - 12, w * 2, 4);
      c.translate(0, length * 0.52); star(c, 11, GOLD); c.translate(0, -length * 0.52);
    } } },
  // Garland of marigold, jasmine and roses.
  deepavali: { fill: '#2f7034', garland: true },
  // Red knitted scarf with white stripes.
  xmas: { fill: '#b9232f',
    pattern: (c) => {
      around(c, 15, 0, () => { c.fillStyle = '#fff6ea'; c.fillRect(-6, -30, 12, 60); });
      around(c, 3, 0, () => { c.fillStyle = 'rgba(60,0,0,.16)'; c.fillRect(-1, -30, 2, 60); });
    },
    ends: { fringe: '#fff6ea', pattern: (c, w, length) => {
      c.fillStyle = '#fff6ea'; c.fillRect(-w, length - 40, w * 2, 11); c.fillRect(-w, length - 18, w * 2, 11);
    } } },
};

function drawBand(c: Ctx, o: Cloth) {
  const half = o.half ?? 24;
  // Its soft shadow on the fur below.
  for (const [d, a] of [[14, 0.07], [10, 0.09], [6, 0.12]]) {
    band(c, 0, half + d); c.fillStyle = `rgba(110,40,0,${a})`; c.fill();
  }
  if (o.garland) {
    around(c, 11, 14, (i) => {
      c.fillStyle = i % 2 ? '#3f8a3a' : o.fill;
      c.rotate(i % 2 ? 0.5 : -0.5); c.beginPath(); c.ellipse(0, 6, 8, 18, 0, 0, TAU); c.fill();
    }, -79);
    around(c, 8.5, 0, (i) => { const [a, b] = FLOWERS[i % 4]; flower(c, i % 2 ? 18 : 23, a, b); });
    return;
  }
  band(c, -half, half); c.fillStyle = o.fill; c.fill();
  c.save(); c.clip(); o.pattern?.(c); c.restore();
  if (o.edge) for (const top of [-half, half - 5]) { band(c, top, top + 5); c.fillStyle = o.edge; c.fill(); }
  // Round: light along the top, dark along the bottom and toward the sides.
  band(c, -half, -half * 0.3); c.fillStyle = LIGHT(0.16); c.fill();
  band(c, half * 0.4, half); c.fillStyle = SHADE(0.2); c.fill();
  const g = c.createLinearGradient(-250, 0, 250, 0);
  g.addColorStop(0, SHADE(0.3)); g.addColorStop(0.18, SHADE(0)); g.addColorStop(0.6, SHADE(0)); g.addColorStop(1, SHADE(0.38));
  band(c, -half, half); c.fillStyle = g; c.fill();
}

// The knot is at 0, 0.
function drawEnds(c: Ctx, o: Cloth) {
  if (!o.ends) return;
  const { fringe, pattern } = o.ends;
  for (const [turn, length, w] of [[0.34, 56, 38], [-0.02, 64, 40]]) {
    const shape = () => {
      c.beginPath(); c.moveTo(-w * 0.32, 0);
      c.bezierCurveTo(-w * 0.5, length * 0.4, -w * 0.62, length * 0.7, -w * 0.55, length);
      c.lineTo(w * 0.5, length);
      c.bezierCurveTo(w * 0.56, length * 0.7, w * 0.42, length * 0.4, w * 0.32, 0);
      c.closePath();
    };
    c.save();
    c.rotate(turn);
    c.save(); c.translate(5, 6); shape(); c.fillStyle = 'rgba(80,30,0,.2)'; c.fill(); c.restore();
    shape(); c.fillStyle = o.fill; c.fill();
    c.save(); c.clip();
    if (pattern) pattern(c, w, length); else if (o.edge) { c.fillStyle = o.edge; c.fillRect(-w, length - 15, w * 2, 5); }
    const g = c.createLinearGradient(-w * 0.6, 0, w * 0.6, 0);
    g.addColorStop(0, SHADE(0.22)); g.addColorStop(0.45, LIGHT(0.14)); g.addColorStop(1, SHADE(0.2));
    c.fillStyle = g; c.fillRect(-w, 0, w * 2, length);
    c.restore();
    if (fringe) {
      c.strokeStyle = fringe; c.lineWidth = 2.6; c.lineCap = 'round';
      c.beginPath();
      for (let i = -4; i <= 4; i++) { c.moveTo(i * w * 0.12, length); c.lineTo(i * w * 0.125, length + 12 + (i % 2) * 2); }
      c.stroke();
    }
    c.restore();
  }
  // The knot.
  c.beginPath(); c.ellipse(0, -2, 17, 21, 0.15, 0, TAU); c.fillStyle = o.fill; c.fill();
  const g = c.createRadialGradient(-5, -9, 2, 0, 0, 24);
  g.addColorStop(0, LIGHT(0.3)); g.addColorStop(1, SHADE(0.32)); c.fillStyle = g; c.fill();
}

// The cloth is drawn once for a canvas size; after that only the picture moves,
// which keeps the animation smooth on slow phones.
function picture(scale: number, [x, y, w, h]: Box, draw: (c: Ctx) => void): HTMLCanvasElement {
  const e = document.createElement('canvas');
  e.width = Math.ceil(w * scale); e.height = Math.ceil(h * scale);
  const c = e.getContext('2d');
  if (c) { c.setTransform(scale, 0, 0, scale, -x * scale, -y * scale); draw(c); }
  return e;
}

// Decoded off the main thread, as the mascot's sheet is; old browsers take
// the <img> path.
async function loadMask(): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    const r = await fetch(MASK);
    if (!r.ok) throw new Error(String(r.status));
    return createImageBitmap(await r.blob());
  }
  const img = new Image();
  img.src = MASK;
  await img.decode();
  return img;
}

/** The accessory, ready to draw, or null when it can't be: then the mascot
 * looks as usual. `still` (reduced motion) draws it without arriving. */
export async function loadWear(look: Look, still: () => boolean): Promise<Decorate | null> {
  const cloth = CLOTHS[look];
  if (!cloth) return null;
  const layer = document.createElement('canvas');
  const c = layer.getContext('2d');
  const mask = await loadMask().catch(() => null);
  if (!mask || !c) return null;
  const cell = Math.floor(mask.width / COLS);
  const y0 = (TOP / SPACE) * cell, tall = (DEEP / SPACE) * cell;
  let since = 0, size = 0, scale = 1, drawn = layer;
  return (ctx, layers, pose, px) => {
    const now = performance.now();
    since ||= now;
    if (size !== px) {
      size = px;
      scale = Math.min(px, SHARP) / SPACE;
      layer.width = Math.ceil(SPACE * scale);
      layer.height = Math.ceil(DEEP * scale);
      drawn = picture(scale, PICTURE, (p) => {
        drawBand(p, cloth);
        p.translate(...KNOT);
        drawEnds(p, cloth);
      });
    }
    // The fur of the frames on show, blended as the player blends them...
    c.setTransform(scale, 0, 0, scale, 0, -TOP * scale);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, TOP, SPACE, DEEP);
    c.globalCompositeOperation = 'lighter';
    for (const { index: i, weight } of layers) {
      if (!weight) continue;
      c.globalAlpha = weight;
      c.drawImage(mask, (i % COLS) * cell, Math.floor(i / COLS) * cell + y0, cell, tall, 0, TOP, SPACE, DEEP);
    }
    // ...then the cloth, only where there is fur.
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-in';
    follow(c, scale, pose);
    c.drawImage(drawn, ...PICTURE);
    const k = still() ? 1 : 1 - (1 - Math.min(1, (now - since) / ARRIVE_MS)) ** 3;
    ctx.save();
    ctx.globalAlpha = k;
    ctx.drawImage(layer, 0, TOP + (k - 1) * 26, SPACE, DEEP);
    ctx.restore();
  };
}
