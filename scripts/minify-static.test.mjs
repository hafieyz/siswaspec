import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minifyJs, minifyCss } from './minify-static.mjs';

// The old site's scripts are classic <script defer> files that share globals
// (app, advisor, siswaSeed ...), so the minifier must never rename or drop a
// top-level name.
test('minifyJs keeps top-level globals and drops comments', async () => {
  const src = `// a long comment that should go\nconst app = {\n    /* block */\n    greet: function(name) { const longLocalName = 'hi ' + name; return longLocalName; }\n};\nfunction helper(x) { return x * 2; }\nvar shared = 1;\n`;
  const out = await minifyJs('a.js', src);
  assert.ok(out.length < src.length / 2, `not smaller: ${out.length} vs ${src.length}`);
  assert.ok(!out.includes('long comment') && !out.includes('block'), 'comments kept');
  const scope = {};
  new Function('scope', `${out}; scope.app = app; scope.helper = helper; scope.shared = shared;`)(scope);
  assert.equal(scope.app.greet('x'), 'hi x');
  assert.equal(scope.helper(3), 6);
  assert.equal(scope.shared, 1);
});

test('minifyJs keeps code that only another script calls', async () => {
  const out = await minifyJs('b.js', 'function onlyUsedElsewhere() { return 42; }\n');
  assert.match(out, /onlyUsedElsewhere/);
});

test('minifyCss drops comments and whitespace and keeps the rules', () => {
  const src = `/* tokens */\n:root {\n    --accent: oklch(70% 0.15 70);\n}\n\n.btn:hover {\n    color: var(--accent);\n}\n@media (prefers-reduced-motion: reduce) {\n    .btn { transition: none; }\n}\n`;
  const out = minifyCss('s.css', src);
  assert.ok(out.length < src.length * 0.8, `not smaller: ${out.length} vs ${src.length}`);
  assert.ok(!out.includes('tokens'), 'comment kept');
  for (const part of ['--accent', 'oklch(', '.btn:hover', 'prefers-reduced-motion']) assert.ok(out.includes(part), `lost ${part}`);
});

// Without targets Lightning CSS rewrites (min-width: 641px) as (width>=641px),
// which Safari before 16.4 ignores, dropping every media query on older
// iPhones. The output must never be newer than the source.
test('minifyCss keeps min-width media queries for older Safari', () => {
  const out = minifyCss('m.css', '@media (min-width: 641px) { .a { color: red } }\n@media (max-width: 640px) { .b { color: blue } }');
  assert.match(out, /\(min-width:\s?641px\)/);
  assert.match(out, /\(max-width:\s?640px\)/);
  assert.doesNotMatch(out, /width\s?[<>]=?/);
});

// (An unclosed block is valid CSS: browsers close it. A broken selector is not.)
test('minifyCss fails loudly on broken CSS instead of shipping it', () => {
  assert.throws(() => minifyCss('bad.css', 'a[ { color: red }'));
});

// After `npm run build` (CI builds before this runs): the copies in dist/ are
// the minified ones.
test('dist/ holds minified copies of the site scripts and styles', async (t) => {
  const { existsSync, readFileSync } = await import('node:fs');
  const dist = new URL('../dist/', import.meta.url);
  if (!existsSync(new URL('app.js', dist))) return t.skip('no dist/ yet: run npm run build');
  for (const f of ['app.js', 'advisor.js', 'theme.js', 'styles.css']) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    const out = readFileSync(new URL(f, dist), 'utf8');
    assert.ok(out.length < src.length * 0.75, `${f} is not minified (${out.length} of ${src.length})`);
  }
});

// Audit 2026-12-18: HTML comments are notes for us, not for visitors' View
// Source (one mentioned "affiliate-linked prices").
test('stripHtmlComments drops comments and keeps the markup', async () => {
  const { stripHtmlComments } = await import('./minify-static.mjs');
  const out = stripHtmlComments('<p>a</p>\n    <!-- note\n  two lines -->\n<p title="x<!--y">b</p><!---->');
  assert.equal(out, '<p>a</p>\n<p title="x<!--y">b</p>');
});

test('dist/ pages carry no HTML comments', async (t) => {
  const { existsSync, readFileSync } = await import('node:fs');
  const dist = new URL('../dist/', import.meta.url);
  if (!existsSync(new URL('index.html', dist))) return t.skip('no dist/ yet: run npm run build');
  for (const f of ['index.html', 'en/index.html', '404.html', 'privasi.html', 'jadi-rakan.html', 'rakan.html', 'admin.html']) {
    const html = readFileSync(new URL(f, dist), 'utf8');
    assert.ok(!/<!--/.test(html), `${f} still has an HTML comment`);
    assert.ok(!/affiliat/i.test(html), `${f} mentions affiliates`);
  }
});
