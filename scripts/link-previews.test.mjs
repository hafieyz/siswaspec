// What WhatsApp, Threads and others show for a pasted link. The owner wants the
// Jadi Rakan link to look exactly like the main one (2026-12-29), so a change to
// the main preview must be made on both pages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const tags = (html) => Object.fromEntries([...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const main = tags(read('index.html'));

test('the Jadi Rakan link shows the same preview as the main link', () => {
  const html = read('jadi-rakan.html');
  const { 'og:url': address, ...shown } = tags(html);
  const { 'og:url': home, ...wanted } = main;
  assert.ok(wanted['og:image'] && wanted['og:title'] && wanted['twitter:image']);
  assert.deepEqual(shown, wanted);
  // Its own address: Facebook opens and counts the one named here.
  assert.equal(address, html.match(/<link rel="canonical" href="([^"]+)"/)[1]);
  assert.notEqual(address, home);
  // Search results still say what the page is about.
  assert.match(html, /<title>Jadi Rakan SiswaSpecs \| Untuk kedai komputer<\/title>/);
});

test('the shop login link has the same picture, and its own words', () => {
  const html = read('rakan.html');
  const shown = tags(html);
  const picture = (all) => Object.entries(all).filter(([name]) => /image|:card$|type|site_name|locale/.test(name));
  assert.deepEqual(picture(shown), picture(main));
  assert.equal(shown['og:url'], 'https://siswaspecs.com/rakan');
  assert.equal(shown['og:title'], 'Halaman rakan SiswaSpecs');
  assert.equal(shown['twitter:title'], shown['og:title']);
  assert.ok(shown['og:description'] && shown['twitter:description'] === shown['og:description']);
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
});
