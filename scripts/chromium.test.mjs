import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { pickChromium } = createRequire(import.meta.url)('./chromium.cjs');

const has = (...paths) => (p) => paths.includes(p);

test("uses Playwright's own browser when it is installed", () => {
  assert.equal(pickChromium({ playwrightPath: '/pw/chrome', exists: has('/pw/chrome', '/opt/pw-browsers/chromium'), env: {} }), null);
});

test('falls back to CHROMIUM_PATH when Playwright has no browser of its version', () => {
  assert.equal(pickChromium({ playwrightPath: '/pw/chrome', exists: has('/my/chrome'), env: { CHROMIUM_PATH: '/my/chrome' } }), '/my/chrome');
});

test('falls back to the preinstalled /opt/pw-browsers/chromium', () => {
  assert.equal(pickChromium({ playwrightPath: '/pw/chrome', exists: has('/opt/pw-browsers/chromium'), env: {} }), '/opt/pw-browsers/chromium');
});

test('returns null when nothing is installed, so Playwright reports its own error', () => {
  assert.equal(pickChromium({ playwrightPath: '/pw/chrome', exists: has(), env: { CHROMIUM_PATH: '/missing' } }), null);
});
