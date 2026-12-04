import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { cspLine, cspVerdict } from './check-csp.mjs';
import { budgetVerdict, gzipBytes } from './check-budget.mjs';
import { median, lighthouseVerdict } from './lighthouse.mjs';

const headers = (csp) => `/*\n  Content-Security-Policy: ${csp}\n  X-Frame-Options: DENY\n`;

test('cspLine reads the policy from _headers', () => {
  assert.equal(cspLine(headers("default-src 'none'; script-src 'self'")), "default-src 'none'; script-src 'self'");
  assert.equal(cspLine('/*\n  X-Frame-Options: DENY\n'), null);
});

test('an unchanged CSP passes', () => {
  assert.equal(cspVerdict(headers("script-src 'self'"), headers("script-src 'self'"), []).ok, true);
});

test('a changed CSP fails without a new ADR in the same PR', () => {
  const v = cspVerdict(headers("script-src 'self'"), headers("script-src 'self' 'unsafe-inline'"), ['M\t_headers', 'M\tdocs/adr/0008-csp-stays-strict.md']);
  assert.equal(v.ok, false);
  assert.match(v.message, /ADR/);
});

test('a changed CSP passes with a new ADR added in the same PR', () => {
  const v = cspVerdict(headers("img-src 'self'"), headers("img-src 'self' https://x.example"), ['M\t_headers', 'A\tdocs/adr/0013-allow-x-images.md']);
  assert.equal(v.ok, true);
});

test('removing the CSP line counts as a change', () => {
  assert.equal(cspVerdict(headers("script-src 'self'"), '/*\n  X-Frame-Options: DENY\n', []).ok, false);
});

test('gzipBytes matches zlib', () => {
  const s = 'const a = 1;'.repeat(100);
  assert.equal(gzipBytes(Buffer.from(s)), gzipSync(s, { level: 9 }).length);
});

test('budget passes at the limit and fails one byte over', () => {
  assert.equal(budgetVerdict([{ file: 'a.js', gzip: 100 }, { file: 'b.js', gzip: 20 }], 120).ok, true);
  const over = budgetVerdict([{ file: 'a.js', gzip: 100 }, { file: 'b.js', gzip: 21 }], 120);
  assert.equal(over.ok, false);
  assert.equal(over.total, 121);
});

test('median of three runs', () => {
  assert.equal(median([71, 90, 80]), 80);
  assert.equal(median([0.5, 0.7]), 0.6);
});

test('lighthouse passes within 5 points of the baseline and fails beyond', () => {
  assert.equal(lighthouseVerdict(85, { baseline: 90, maxDrop: 5 }).ok, true);
  assert.equal(lighthouseVerdict(84, { baseline: 90, maxDrop: 5 }).ok, false);
});

test('lighthouse fails when no baseline is recorded', () => {
  const v = lighthouseVerdict(90, { baseline: null, maxDrop: 5 });
  assert.equal(v.ok, false);
  assert.match(v.message, /baseline/);
});
