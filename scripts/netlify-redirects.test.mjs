// /admin-api is forwarded to the API so the admin cookie belongs to siswaspecs.com.
// Public /api calls go straight to Railway from the browser and must stay unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toml = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
const redirects = toml
  .split('[[redirects]]')
  .slice(1)
  .map((block) => {
    const body = block.split(/^\[(?!\[redirects\]\])/m)[0];
    const fields = {};
    for (const m of body.matchAll(/^\s*(\w+)\s*=\s*(?:"([^"]*)"|(\w+))\s*$/gm)) fields[m[1]] = m[2] ?? m[3];
    return fields;
  });
const matches = (pattern, path) => new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(path);

test('/admin-api/* is forwarded to the API with a 200 rewrite', () => {
  const r = redirects.filter((x) => x.from === '/admin-api/*');
  assert.equal(r.length, 1);
  assert.deepEqual(r[0], {
    from: '/admin-api/*',
    to: 'https://api-production-60dc.up.railway.app/admin-api/:splat',
    status: '200',
    force: 'true',
  });
});

test('no redirect matches /api/* or any non-admin-api path', () => {
  for (const path of ['/api/questions', '/api/posts/1', '/admin', '/admin.html', '/', '/app.js']) {
    const hit = redirects.filter((x) => matches(x.from, path));
    assert.deepEqual(hit, [], `${path} matched ${JSON.stringify(hit)}`);
  }
});

// Netlify reads _redirects first, then netlify.toml; check both for /api/*.
test('no rule in _redirects matches /api/* or the admin paths', () => {
  const lines = readFileSync(new URL('../_redirects', import.meta.url), 'utf8')
    .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  for (const path of ['/api/questions', '/api/posts/1', '/admin', '/admin.html', '/admin-api/login']) {
    const hit = lines.filter((l) => matches(l.split(/\s+/)[0], path));
    assert.deepEqual(hit, [], `${path} matched ${hit}`);
  }
});
