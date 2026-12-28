// Runs in the browser that scripts/make-mascot.mjs opens: takes the pictures.
import { createMascot } from './model.js';
import { FRAMES, MOODS, POSE, STILLS, openAt } from './moves.js';
import { drawEye } from './eye.js';

// The part of the scene that fills a frame. It puts the laptop and the head where the earlier
// pictures had them, so nothing on the pages has to move.
const CROP = [960, 960, 60.5, 104, 825, 825];
const BIG = 768, SPACE = 660;

const surface = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return x; };

export const webp = async (x, quality) => {
  const blob = await new Promise((done) => x.canvas.toBlob(done, 'image/webp', quality));
  return new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(blob); });
};

// Rounds how see-through each pixel is to a few steps. Nobody can see it on hair this thin, and
// it takes a quarter off the size of a sheet.
const round = (x, steps) => {
  const px = x.getImageData(0, 0, x.canvas.width, x.canvas.height), d = px.data;
  for (let i = 3; i < d.length; i += 4) d[i] = (Math.round((d[i] / 255) * steps) / steps) * 255;
  x.putImageData(px, 0, 0);
  return x;
};

/** Takes some frames of one mood and returns them as pictures, with the eye positions. */
export async function take(mood, from, to) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = BIG;
  const m = createMascot(canvas, { manual: true, still: false, crop: CROP, shells: 64, handShells: 24, ground: false });
  const at = (i) => POSE[mood](i / (FRAMES - 1));
  // Let the tassel settle in the first pose, then play up to the frames we need.
  for (let k = 0; k < 60; k++) m.direct(at(0), 0.05);
  const n = to - from, x = surface(BIG * n, BIG * 2), poses = [];
  for (let i = 0; i < to; i++) {
    m.direct(at(i), 0.05);
    if (i < from) continue;
    poses.push([...m.eyes().map((v) => +(v * SPACE).toFixed(1)), openAt(mood, i)]);
    m.shoot(); x.drawImage(canvas, (i - from) * BIG, 0);
    m.shootFur(); x.drawImage(canvas, (i - from) * BIG, BIG);
  }
  const blob = await new Promise((done) => x.canvas.toBlob(done, 'image/png'));
  canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  return { poses, png: await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.readAsDataURL(blob); }) };
}

/** Puts the strips together into the sheets and still pictures the site ships. */
export async function assemble(strips, poses, quality) {
  const hd = surface(15 * 384, 12 * 384), small = surface(15 * 192, 12 * 192), fur = surface(15 * 192, 12 * 192), moves = MOODS.map(() => surface(1920, 1152)), stills = {};
  for (const { mood, from, to, url } of strips) {
    const img = new Image(); img.src = url; await img.decode(); const b = MOODS.indexOf(mood);
    for (let i = from; i < to; i++) {
      const all = b * FRAMES + i, cut = [img, (i - from) * BIG, 0, BIG, BIG];
      hd.drawImage(...cut, (all % 15) * 384, Math.floor(all / 15) * 384, 384, 384);
      small.drawImage(...cut, (all % 15) * 192, Math.floor(all / 15) * 192, 192, 192);
      moves[b].drawImage(...cut, (i % 10) * 192, Math.floor(i / 10) * 192, 192, 192);
      fur.drawImage(img, (i - from) * BIG, BIG, BIG, BIG, (all % 15) * 192, Math.floor(all / 15) * 192, 192, 192);
      for (const [name, [m, f]] of Object.entries(STILLS)) if (m === mood && f === i) {
        const s = surface(320, 320); s.drawImage(...cut, 0, 0, 320, 320); s.scale(320 / SPACE, 320 / SPACE);
        const [lx, ly, rx, ry] = poses[all]; drawEye(s, lx, ly, 1, 0, 0); drawEye(s, rx, ry, 1, 0, 0); stills[name] = s;
      }
    }
    img.src = '';
  }
  // White on black becomes black that is solid where the fur is: the festive outfits are cut by it.
  const px = fur.getImageData(0, 0, fur.canvas.width, fur.canvas.height), d = px.data;
  for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 0; }
  fur.putImageData(px, 0, 0);
  const out = { 'siswa-mascot-hd': await webp(round(hd, 31), quality.hd), 'siswa-mascot': await webp(round(small, 15), quality.small), 'mascot-fur-mask': await webp(round(fur, 11), quality.fur) };
  for (const [b, mood] of MOODS.entries()) out[`mascot-move-${mood}`] = await webp(round(moves[b], 15), quality.move);
  for (const [name, s] of Object.entries(stills)) out[name] = await webp(s, quality.still);
  return out;
}
