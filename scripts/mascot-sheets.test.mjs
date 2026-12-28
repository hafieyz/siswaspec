// The mascot sprite sheets: 15 x 12 frames each, pictures of the 3D model
// (docs/specs/mascot-3d.md, owner 2026-12-28). Keeps their shape and weight from drifting
// when they are replaced: the player reads the frame size from the width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { globSync, readFileSync, statSync } from 'node:fs';
import { MOODS, STILLS } from './mascot/moves.js';

// WebP canvas size from the VP8X header (animated or alpha WebP).
function webpSize(file) {
  const b = readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  assert.equal(b.toString('ascii', 12, 16), 'VP8X', `${file}: expected an extended WebP (with alpha)`);
  return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
}

const SHEETS = [
  { file: 'assets/brand/siswa-mascot.webp', frame: 192, maxBytes: 630_000 },
  { file: 'assets/brand/siswa-mascot-hd.webp', frame: 384, maxBytes: 2_500_000 },
];

// Which part of each frame is fur (docs/specs/festive-mascot.md): the festive
// accessories are cut by it, so its frames must line up with the sheet's.
test('mascot-fur-mask.webp lines up with the small sheet and is under 160 KB', () => {
  const file = 'assets/brand/mascot-fur-mask.webp';
  assert.deepEqual(webpSize(file), webpSize('assets/brand/siswa-mascot.webp'));
  assert.ok(statSync(file).size <= 160_000, `${statSync(file).size} bytes`);
});

// The moods of the mascot on empty pages (mascot.js, owner 2026-12-25): one
// sheet each, 10 x 6 frames of the same 192px, and the still pictures.
for (const mood of ['idle', 'think', 'talk']) {
  test(`mascot-move-${mood}.webp is 10 x 6 frames and under 300 KB`, () => {
    const file = `assets/brand/mascot-move-${mood}.webp`;
    assert.deepEqual(webpSize(file), { w: 1920, h: 1152 });
    assert.ok(statSync(file).size <= 300_000, `${statSync(file).size} bytes`);
  });
}
for (const mood of ['idle', 'think', 'look', 'talk']) {
  test(`mascot-${mood}.webp stays under 18 KB`, () => {
    assert.ok(statSync(`assets/brand/mascot-${mood}.webp`).size <= 18_000);
  });
}
test("mascot.js draws the eyes where the owner's player does", () => {
  const poses = JSON.parse(readFileSync('src/lib/siswa-motion.ts', 'utf8').match(/POSES: Pose\[\] = (\[\[.*?\]\]);/)[1]);
  const js = readFileSync('mascot.js', 'utf8');
  ['idle', 'think', 'talk'].forEach((mood, m) => {
    const eyes = JSON.parse(js.match(new RegExp(`${mood}: (\\[\\[[^\\n]*\\]\\])`))[1]);
    assert.equal(eyes.length, 60);
    eyes.forEach((e, i) => e.forEach((v, k) => assert.ok(Math.abs(v - poses[m * 60 + i][k]) <= 0.51, `${mood} frame ${i}`)));
  });
});

for (const { file, frame, maxBytes } of SHEETS) {
  test(`${file} is 15 x 12 frames of ${frame}px`, () => {
    assert.deepEqual(webpSize(file), { w: 15 * frame, h: 12 * frame });
  });
  test(`${file} stays under ${maxBytes} bytes`, () => {
    assert.ok(statSync(file).size <= maxBytes, `${statSync(file).size} bytes`);
  });
}

// The still picture is the frame each player starts from, so nothing jumps when it takes over.
test('the still pictures are the frames the players start from', () => {
  const js = readFileSync('mascot.js', 'utf8');
  for (const [, pal, sheet, start] of js.matchAll(/^ {8}(\w+): \{ sheet: '(\w+)', start: (\d+)/gm)) {
    // The search mood borrows the idle picture (emptyPal in app.js).
    assert.deepEqual(STILLS[`mascot-${pal === 'search' ? 'idle' : pal}`], [sheet, +start], pal);
  }
  assert.deepEqual(STILLS['siswa-mascot-still'], ['idle', 0]);
  assert.deepEqual(MOODS, ['idle', 'think', 'talk'], 'the order of the moods in the sheets');
});

test('only the script that takes the pictures uses three.js, never the site', () => {
  const files = [...globSync('*.js'), ...globSync('*.html'), ...globSync('src/**/*.{ts,tsx}'), 'package.json'];
  assert.ok(files.length > 20);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /['"]three['"/]|three\.module/, f);
});
