// The mascot sprite sheets: 15 x 12 frames each, smoothed so the fur does not
// shimmer (owner, 2026-12-13). Keeps their shape and weight from drifting
// when they are replaced: the player reads the frame size from the width.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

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

for (const { file, frame, maxBytes } of SHEETS) {
  test(`${file} is 15 x 12 frames of ${frame}px`, () => {
    assert.deepEqual(webpSize(file), { w: 15 * frame, h: 12 * frame });
  });
  test(`${file} stays under ${maxBytes} bytes`, () => {
    assert.ok(statSync(file).size <= maxBytes, `${statSync(file).size} bytes`);
  });
}
