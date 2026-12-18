// The university list's pure logic (docs/specs/university-list.md):
// folding, search, typed-name matching and short names, against the real list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// package.json is "type": "module", so require() would load universities.js
// as ESM. Run it the way the browser does: a classic script on a window.
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../universities.js', import.meta.url), 'utf8'), sandbox);
const U = sandbox.window.Universities;
const doc = JSON.parse(readFileSync(new URL('../data/universities.json', import.meta.url), 'utf8'));
const ix = U.buildIndex(doc);

test('fold drops case, spaces and punctuation', () => {
  assert.equal(U.fold(' Poly-Tech  MALAYSIA '), 'polytechmalaysia');
});

test('canonical maps every live UPTM spelling but one', () => {
  for (const t of ['Universiti polytech malaysia', 'Universiti Poly Tech Malaysia', 'UNIVERSITI POLY-TECH MALAYSIA',
    'UPTM', 'University Poly-Tech Malaysia', 'kuptm']) {
    assert.equal(U.canonical(ix, t), 'Universiti Poly-Tech Malaysia', t);
  }
  assert.equal(U.canonical(ix, 'University Poly-Tech Malaysia UPTM'), null);
});

test('canonical keeps unknown names and blanks out', () => {
  assert.equal(U.canonical(ix, 'Kolej Komuniti Ampang'), null);
  assert.equal(U.canonical(ix, '   '), null);
});

test('search ranks a short-name match first', () => {
  assert.equal(U.search(ix, 'uitm')[0].name, 'Universiti Teknologi MARA');
  assert.equal(U.search(ix, 'poly tech')[0].name, 'Universiti Poly-Tech Malaysia');
  assert.equal(U.search(ix, 'iukl')[0].name, 'Kuala Lumpur University of Science and Technology');
  assert.equal(U.search(ix, 'malaya')[0].name, 'Universiti Malaya');
  assert.equal(U.search(ix, '   ').length, 0);
  assert.equal(U.search(ix, 'zzzz').length, 0);
  assert.ok(U.search(ix, 'universiti').length <= 30);
});

test('grouped gives 20 awam and 106 swasta, each A to Z', () => {
  const g = U.grouped(ix);
  assert.equal(g.awam.length, 20);
  assert.equal(g.swasta.length, 106);
  for (const list of [g.awam, g.swasta]) {
    const names = list.map((u) => u.name);
    assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, 'ms')));
  }
  assert.equal(g.awam[0].name, 'Universiti Islam Antarabangsa Malaysia');
});

test('shortName falls back to the full name', () => {
  assert.equal(U.shortName(ix, 'Universiti Teknologi MARA'), 'UiTM');
  assert.equal(U.shortName(ix, 'Universiti Poly-Tech Malaysia'), 'UPTM');
  assert.equal(U.shortName(ix, 'Monash University Malaysia'), 'Monash University Malaysia');
  assert.equal(U.shortName(ix, 'Some Other Place'), 'Some Other Place');
});

test('list data: unique names, no key shared by two entries, the 13 old form names kept', () => {
  const names = doc.universities.map((u) => u.name);
  assert.equal(new Set(names).size, names.length);
  const owner = new Map();
  for (const u of doc.universities) {
    for (const k of [u.name, u.short, ...u.aliases].filter(Boolean).map(U.fold)) {
      assert.ok(!owner.has(k) || owner.get(k) === u.name, `${k} is shared by ${owner.get(k)} and ${u.name}`);
      owner.set(k, u.name);
    }
    assert.ok(u.type === 'awam' || u.type === 'swasta');
  }
  for (const old of ['Universiti Malaya', 'Universiti Sains Malaysia', 'Universiti Kebangsaan Malaysia',
    'Universiti Putra Malaysia', 'Universiti Teknologi Malaysia', 'Universiti Teknologi MARA',
    'Universiti Utara Malaysia', 'Universiti Malaysia Sabah', 'Universiti Malaysia Sarawak',
    'Universiti Pendidikan Sultan Idris', 'Universiti Islam Antarabangsa Malaysia',
    'Universiti Malaysia Perlis', 'Universiti Teknikal Malaysia Melaka']) {
    assert.ok(names.includes(old), old);
  }
});
