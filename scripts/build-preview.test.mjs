// Previews (docs/specs/preview-links.md): a pull request's copy of the site has
// made-up data and cannot reach the live API; the live site has none of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { FORBIDDEN, buildPreview, previewHeaders, previewPage, previewRedirects } from './build-preview.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const DIST = join(ROOT, 'dist');
const built = existsSync(join(DIST, 'islands', 'loader.js'));

test('Netlify builds previews with sample data, and production without', () => {
  const toml = read('netlify.toml');
  for (const c of ['deploy-preview', 'branch-deploy']) assert.match(toml, new RegExp(`\\[context\\.${c}\\]\\n  command = "npm run build:preview"`), c);
  assert.match(toml, /^\[build\]\n  command = "npm run build"$/m);
  assert.doesNotMatch(toml, /context\.production/);
  const { scripts } = JSON.parse(read('package.json'));
  assert.doesNotMatch(scripts.build, /preview/);
  assert.equal(scripts['build:preview'], 'npm run build && node scripts/build-preview.mjs');
});

test('the security rules of a preview allow no server but its own', () => {
  const out = previewHeaders(read('_headers'));
  const csp = out.match(/Content-Security-Policy:\s*(.+)/)[1];
  assert.match(csp, /; connect-src 'self';/);
  assert.match(csp, /; script-src 'self';/);
  assert.doesNotMatch(csp, FORBIDDEN);
  // Everything else stays as on the live site.
  const rest = (v) => v.split('; ').filter((d) => !/^(connect|script|img)-src/.test(d));
  assert.deepEqual(rest(csp), rest(read('_headers').match(/Content-Security-Policy:\s*(.+)/)[1]));
  assert.match(out, /^\/\*\n {2}X-Robots-Tag: noindex, nofollow$/m);
});

test('admin, the shop page and the badge are not forwarded from a preview', () => {
  const lines = previewRedirects(read('_redirects')).split('\n');
  for (const from of ['/admin-api/*', '/rakan-api/*', '/lencana']) {
    const first = lines.find((l) => l.split(/\s+/)[0] === from);
    assert.equal(first.split(/\s+/).slice(1).join(' '), '/404 404!', from);
  }
  // Every forward to a live server in netlify.toml has such a line.
  const forwards = [...read('netlify.toml').matchAll(/from = "([^"]+)"\n\s*to = "https:\/\/[^"]*railway\.app/g)].map((m) => m[1]);
  assert.ok(forwards.length >= 3);
  for (const f of forwards) assert.ok(lines.slice(0, 3).some((l) => l.startsWith(f + ' ')), `${f} would reach the live API from a preview`);
});

test('every page gets the sample data before any other script', () => {
  for (const f of readdirSync(ROOT).filter((n) => n.endsWith('.html'))) {
    const out = previewPage(f, read(f));
    assert.equal(out.match(/<script[^>]*src="([^"]+)"/)[1], '/preview/data.js', f);
    assert.equal(out.match(/class="preview-strip"/g).length, 1, f);
    assert.doesNotMatch(out, /<script[^>]*cloudflareinsights/, f);
  }
});

test('the sample data is made up, and its links are ones a preview never opens', () => {
  const box = vm.createContext({ Intl, Date });
  vm.runInContext(read('preview/data.js'), box);
  const d = box.PREVIEW_DATA;
  assert.ok(d.submissions.length >= 12 && d.submissions.some((s) => s.hasPhoto) && d.qa.length && d.partners.partners.length === 3 && d.aid.length);
  for (const s of d.submissions) assert.match(s.name + s.university, /Contoh.*Contoh/, s.id);
  for (const q of d.qa) for (const who of [q.askedBy, ...q.answers.map((a) => a.answeredBy)]) assert.match(who, /Contoh/);
  for (const p of d.partners.partners) {
    assert.match(p.name, /Contoh/);
    for (const b of [p, ...p.branches]) for (const n of [b.phone, b.whatsapp]) assert.ok(n === null || n === '60123456789', `${p.name} ${n}`);
    for (const v of Object.values(p.links || {})) assert.match(v, /contoh/);
  }
  for (const a of d.aid) { assert.match(a.giver, /Contoh/); assert.match(a.url, /contoh/); }
});

test('a real preview names no live server, and has its pictures', { skip: !built && 'no dist/ yet: run npm run build' }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(DIST, dir, { recursive: true });
  buildPreview(dir); // throws when a live server is still named
  for (const f of ['preview/preview.js', 'preview-api/api/submissions/contoh-1/photo', 'preview-api/api/partners/rk-contoh-1/photo/contoh-front']) assert.ok(existsSync(join(dir, f)), f);
});

test('the live site has none of it', { skip: !built && 'no dist/ yet: run npm run build' }, () => {
  const names = readdirSync(DIST, { recursive: true }).map(String);
  assert.deepEqual(names.filter((f) => /preview/i.test(f)), []);
  for (const f of names.filter((n) => /\.(html|js)$/.test(n) && !/^vendor/.test(n))) assert.doesNotMatch(readFileSync(join(DIST, f), 'utf8'), /PREVIEW_DATA|preview-strip|\/preview-(api|advisor)/, f);
});
