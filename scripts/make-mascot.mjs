// Takes every picture of the mascot from its 3D model (scripts/mascot/) and writes the eye
// positions into the two players. Run it after changing the model or its moves:
//
//   npm install --no-save three@0.187.0     (used here only, the site never loads it)
//   node scripts/make-mascot.mjs            (a few minutes; add "idle 0 4" to only look at a few frames)
//
// Writes assets/brand/siswa-mascot*.webp, mascot-*.webp and the POSES and EYES lists in
// src/lib/siswa-motion.ts and mascot.js. See docs/specs/mascot-3d.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { chromium } from 'playwright';
import { chromiumExecutable } from './chromium.cjs';
import { FRAMES, MOODS } from './mascot/moves.js';

const root = fileURLToPath(new URL('..', import.meta.url)), HOST = 'http://mascot.local/';
const [onlyMood, onlyFrom, onlyTo] = process.argv.slice(2);
const QUALITY = { hd: 0.85, small: 0.85, move: 0.85, fur: 0.6, still: 0.9 };

const js = (body) => ({ contentType: 'text/javascript', body });
const FILES = {
  '': () => ({ contentType: 'text/html', body: '<!doctype html><script type="importmap">{"imports":{"three":"/three.module.js"}}</script>' }),
  'eye.js': () => js(stripTypeScriptTypes(readFileSync(root + 'src/lib/siswa-motion.ts', 'utf8'))),
};
const launch = () => chromium.launch({ executablePath: chromiumExecutable() || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function open(browser) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
  await page.route(HOST + '**', (route) => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (FILES[name]) return route.fulfill(FILES[name]());
    return route.fulfill(js(readFileSync(root + (name.startsWith('three') ? 'node_modules/three/build/' : 'scripts/mascot/') + name, 'utf8')));
  });
  await page.goto(HOST);
  return page;
}

// Three browsers work through strips of ten frames: each has its own drawing process.
const jobs = [];
if (onlyMood) jobs.push({ mood: onlyMood, from: +onlyFrom, to: +onlyTo });
else for (const mood of MOODS) for (let from = 0; from < FRAMES; from += 10) jobs.push({ mood, from, to: from + 10 });
const strips = [], poses = [], queue = [...jobs];
await Promise.all(jobs.slice(0, 3).map(async () => {
  const browser = await launch();
  for (let job = queue.shift(); job; job = queue.shift()) {
    const page = await open(browser);
    const { png, poses: seen } = await page.evaluate(async ([mood, from, to]) => (await import('/camera.js')).take(mood, from, to), [job.mood, job.from, job.to]);
    seen.forEach((p, i) => { poses[MOODS.indexOf(job.mood) * FRAMES + job.from + i] = p; });
    strips.push({ ...job, png: Buffer.from(png, 'base64') });
    await page.close();
    console.log(`${job.mood} ${job.from}-${job.to - 1}`);
  }
  await browser.close();
}));

if (onlyMood) {
  writeFileSync('mascot-look.png', strips[0].png);
  console.log('wrote mascot-look.png (pictures above, fur below)', JSON.stringify(poses.filter(Boolean)));
} else {
  const browser = await launch(), page = await open(browser);
  await page.route(HOST + 'strip/*', (route) => route.fulfill({ contentType: 'image/png', body: strips[+route.request().url().split('/').pop()].png }));
  const out = await page.evaluate(async ([list, eyes, quality]) => (await import('/camera.js')).assemble(list, eyes, quality),
    [strips.map(({ mood, from, to }, i) => ({ mood, from, to, url: `/strip/${i}` })), poses, QUALITY]);
  for (const [name, data] of Object.entries(out)) {
    const file = `assets/brand/${name}.webp`, bytes = Buffer.from(data, 'base64');
    writeFileSync(root + file, bytes);
    console.log(`${file} ${Math.round(bytes.length / 1000)} KB`);
  }
  const put = (file, find, text) => { const old = readFileSync(root + file, 'utf8'); if (!find.test(old)) throw new Error(`${file}: list not found`); writeFileSync(root + file, old.replace(find, () => text)); };
  put('src/lib/siswa-motion.ts', /const POSES: Pose\[\] = \[\[.*\]\];/, `const POSES: Pose[] = ${JSON.stringify(poses)};`);
  await browser.close();
  MOODS.forEach((mood, b) => put('mascot.js', new RegExp(`( {8}${mood}: )\\[\\[.*\\]\\]`), `        ${mood}: ${JSON.stringify(poses.slice(b * FRAMES, (b + 1) * FRAMES).map((p) => p.slice(0, 4).map(Math.round)))}`));
}
