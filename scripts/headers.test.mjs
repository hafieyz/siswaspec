// Cache and HSTS rules in _headers (site audit, 2026-12-08).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

// Netlify _headers: a path line, then indented "Name: value" lines.
function parseHeaders(text) {
  const rules = [];
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ path: line.trim(), headers: {} });
    else {
      const i = line.indexOf(':');
      rules.at(-1).headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    }
  }
  return rules;
}
const rules = parseHeaders(readFileSync(new URL('../_headers', import.meta.url), 'utf8'));
const rule = (path) => rules.find((r) => r.path === path);
const matches = (pattern, path) => new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(path);
const cacheFor = (path) => rules.filter((r) => matches(r.path, path) && r.headers['cache-control']).map((r) => r.headers['cache-control']);

test('hashed island chunks are cached for a year', () => {
  assert.equal(rule('/islands/c/*')?.headers['cache-control'], 'public, max-age=31536000, immutable');
});

test('files without a hash in their name never get the year-long cache', () => {
  for (const path of ['/islands/loader.js', '/app.js', '/styles.css', '/index.html', '/', '/data/models.json']) {
    assert.deepEqual(cacheFor(path), [], `${path} has a cache rule: ${cacheFor(path)}`);
  }
});

test('fonts are cached for 30 days (their names carry no hash)', () => {
  assert.equal(rule('/vendor/fonts/*')?.headers['cache-control'], 'public, max-age=2592000');
});

test('HSTS covers subdomains', () => {
  assert.equal(rule('/*')?.headers['strict-transport-security'], 'max-age=31536000; includeSubDomains');
});

// Only /lencana, which the API answers, may be shown inside other websites.
test('no page of this site may be shown inside another website', () => {
  assert.match(rule('/*').headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(rule('/*').headers['x-frame-options'], 'DENY');
  for (const r of rules.slice(1)) {
    assert.equal(r.headers['x-frame-options'], undefined, r.path);
    assert.equal(r.headers['content-security-policy'], undefined, r.path);
  }
});

test('pages here may show only pages of this site inside them', () => {
  assert.match(rule('/*').headers['content-security-policy'], /frame-src 'self';/);
});

// The admin page and a partner shop's own page are private: kept out of search results and never cached.
// Netlify applies every matching block, so /* still supplies the CSP and the
// other security headers; these blocks only add to it.
test('/admin and /rakan are noindex and no-store', () => {
  for (const path of ['/admin', '/admin.html', '/rakan', '/rakan.html']) {
    assert.equal(rule(path)?.headers['x-robots-tag'], 'noindex, nofollow', path);
    assert.equal(rule(path)?.headers['cache-control'], 'no-store', path);
    assert.ok(matches('/*', path) && rule('/*')?.headers['content-security-policy'], `${path} still gets the site-wide CSP`);
    assert.deepEqual(cacheFor(path), ['no-store'], `${path} must get exactly one cache rule`);
  }
});

// After `npm run build`: every hashed file Vite emits is under islands/c/,
// and only the unhashed entries (loader.js, and page-mascot.js for Jadi Rakan)
// sit directly in islands/, where they are revalidated every time.
test('dist/islands holds only the two entries; hashed chunks are in islands/c/', (t) => {
  const dir = new URL('../dist/islands/', import.meta.url);
  if (!existsSync(dir)) return t.skip('no dist/ yet: run npm run build');
  const top = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => d.name);
  assert.deepEqual(top.sort(), ['loader.js', 'page-mascot.js']);
  assert.deepEqual(cacheFor('/islands/page-mascot.js'), cacheFor('/islands/loader.js'));
  const chunks = readdirSync(new URL('c/', dir));
  assert.ok(chunks.length > 5 && chunks.every((f) => /-[\w-]{8}\.(js|css)$/.test(f)), `unexpected: ${chunks.join(', ')}`);
});
