import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEnglishPage, addAlternates, checkDictionaries, htmlKeys, dictionaryScript, sitemapWithEnglish } from './build-i18n.mjs';

const ORIGIN = 'https://siswaspecs.com';
const page = (body, head = '') => `<!DOCTYPE html>
<html lang="ms">
<head>
    <meta name="viewport" content="width=device-width">
    <title data-i18n="t.title">Portal</title>
    <link rel="canonical" href="${ORIGIN}/">
    <meta property="og:locale" content="ms_MY">
    <meta property="og:url" content="${ORIGIN}/">
    <meta name="description" content="Malay desc" data-i18n-attr="content:t.desc">
    <script type="application/ld+json">
    {"@graph": [{"@type": "WebSite", "inLanguage": "ms-MY", "alternateName": "Portal", "description": "Malay desc"}]}
    </script>
    <meta name="i18n-live" content="0">
    <script src="i18n.js"></script>
    <script defer src="/i18n/ms.js"></script>
    <link rel="stylesheet" href="styles.css">${head}
</head>
<body>${body}</body>
</html>`;
const EN = { 't.title': 'Portal EN', 't.desc': 'English & "desc"' };
const build = (body, extra = {}, opts = {}) => buildEnglishPage(page(body), { ...EN, ...extra }, { origin: ORIGIN, live: false, ...opts });

test('swaps leaf text for English and escapes it', () => {
  const out = build('<a data-i18n="nav.qa">Soal jawab</a><b data-i18n="x">Mod</b>', { 'nav.qa': 'Q&A <now>', x: 'Mode' });
  assert.match(out, /<a data-i18n="nav.qa">Q&amp;A &lt;now&gt;<\/a>/);
  assert.match(out, /<b data-i18n="x">Mode<\/b>/);
  assert.match(out, /<title data-i18n="t.title">Portal EN<\/title>/);
});

test('swaps translatable attributes and escapes quotes', () => {
  const out = build('<input placeholder="Cari" aria-label="Cari laptop" data-i18n-attr="placeholder:p;aria-label:a">', { p: 'Search', a: 'Find "laptop"' });
  assert.match(out, /placeholder="Search"/);
  assert.match(out, /aria-label="Find &quot;laptop&quot;"/);
  assert.match(out, /content="English &amp; &quot;desc&quot;"/);
});

test('fails on a missing English key and names it', () => {
  assert.throws(() => build('<p data-i18n="missing.key">Tiada</p>'), /missing\.key/);
  assert.throws(() => build('<p aria-label="x" data-i18n-attr="aria-label:missing.attr">y</p>'), /missing\.attr/);
});

test('fails when a data-i18n element has child tags', () => {
  assert.throws(() => build('<p data-i18n="x">Teks <b>tebal</b></p>', { x: 'Text' }), /child tags|leaf/);
});

test('rebuilds the wave letters from the English text', () => {
  const body = '<span aria-hidden="true" data-i18n-wave="w"><span class="wave-letter" style="--i:0">M</span><span class="wave-letter" style="--i:1">e</span> <span class="wave-letter" style="--i:2">h</span></span>';
  const out = build(body, { w: 'Go on.' });
  assert.ok(out.includes('<span aria-hidden="true" data-i18n-wave="w"><span class="wave-letter" style="--i:0">G</span><span class="wave-letter" style="--i:1">o</span> <span class="wave-letter" style="--i:2">o</span><span class="wave-letter" style="--i:3">n</span><span class="wave-letter" style="--i:4">.</span></span>'), out);
});

test('marks the page as English: lang, canonical, og, JSON-LD, dictionary', () => {
  const out = build('');
  assert.match(out, /<html lang="en">/);
  assert.match(out, new RegExp(`<link rel="canonical" href="${ORIGIN}/en/">`));
  assert.match(out, new RegExp(`<meta property="og:url" content="${ORIGIN}/en/">`));
  assert.match(out, /<meta property="og:locale" content="en_MY">/);
  assert.match(out, /<script defer src="\/i18n\/en.js"><\/script>/);
  const ld = JSON.parse(out.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const site = ld['@graph'][0];
  assert.equal(site.inLanguage, 'en-MY');
  assert.equal(site.alternateName, 'Portal EN');
  assert.equal(site.description, 'English & "desc"');
});

test('makes relative src and href root-absolute, leaves the rest', () => {
  const out = build('<img src="assets/a.png"><a href="#/teroka">x</a><a href="mailto:a@b.c">m</a><a href="https://x.y/">h</a><script src="/islands/loader.js"></script>');
  assert.match(out, /src="\/assets\/a.png"/);
  assert.match(out, /href="\/styles.css"/);
  assert.match(out, /src="\/i18n.js"/);
  assert.match(out, /href="#\/teroka"/);
  assert.match(out, /href="mailto:a@b.c"/);
  assert.match(out, /href="https:\/\/x.y\/"/);
  assert.match(out, /src="\/islands\/loader.js"/);
});

test('keeps /en/ out of search engines until English is live', () => {
  const hidden = build('');
  assert.match(hidden, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(hidden, /hreflang/);
  assert.match(hidden, /<meta name="i18n-live" content="0">/);
  const live = build('', {}, { live: true });
  assert.doesNotMatch(live, /noindex/);
  assert.match(live, /<meta name="i18n-live" content="1">/);
  for (const [l, href] of [['ms', '/'], ['en', '/en/'], ['x-default', '/']]) {
    assert.ok(live.includes(`<link rel="alternate" hreflang="${l}" href="${ORIGIN}${href}">`), `${l} alternate`);
  }
});

test('addAlternates gives the Malay page the same hreflang links', () => {
  const out = addAlternates(page(''), ORIGIN);
  assert.ok(out.includes(`<link rel="alternate" hreflang="en" href="${ORIGIN}/en/">`));
  assert.match(out, /<html lang="ms">/);
  assert.match(out, /<meta name="i18n-live" content="1">/);
});

test('htmlKeys lists every key the page uses', () => {
  const keys = htmlKeys(page('<a data-i18n="a">x</a><i aria-label="y" data-i18n-attr="aria-label:b"></i><span data-i18n-wave="c"></span>'));
  assert.deepEqual([...keys].sort(), ['a', 'b', 'c', 't.desc', 't.title']);
});

test('checkDictionaries fails on a missing English key and on an unused one', () => {
  assert.doesNotThrow(() => checkDictionaries(new Set(['html.a']), { 'js.b': 'B' }, { 'html.a': 'A', 'js.b': 'B' }));
  assert.throws(() => checkDictionaries(new Set(['html.a']), { 'js.b': 'B' }, { 'html.a': 'A' }), /js\.b/);
  assert.throws(() => checkDictionaries(new Set(['html.a']), {}, {}), /html\.a/);
  assert.throws(() => checkDictionaries(new Set([]), {}, { 'old.key': 'x' }), /old\.key/);
  assert.throws(() => checkDictionaries(new Set(['html.a']), {}, { 'html.a': '  ' }), /html\.a/);
});

test('checkDictionaries fails when English drops or invents a placeholder', () => {
  assert.doesNotThrow(() => checkDictionaries(new Set(), { a: '{n} ulasan' }, { a: '{n} reviews' }));
  assert.throws(() => checkDictionaries(new Set(), { a: '{n} ulasan' }, { a: 'reviews' }), /a.*\{n\}/);
  assert.throws(() => checkDictionaries(new Set(), { a: 'ulasan' }, { a: '{n} reviews' }), /a.*\{n\}/);
});

test('dictionaryScript sets window.I18N_DATA', () => {
  const s = dictionaryScript('en', { 'a.b': 'C' });
  const w = {};
  new Function('window', s)(w);
  assert.deepEqual(w.I18N_DATA, { lang: 'en', strings: { 'a.b': 'C' } });
});

test('sitemapWithEnglish adds /en/ once', () => {
  const xml = `<urlset>\n  <url>\n    <loc>${ORIGIN}/</loc>\n  </url>\n</urlset>\n`;
  const out = sitemapWithEnglish(xml, ORIGIN);
  assert.equal([...out.matchAll(/<loc>/g)].length, 2);
  assert.ok(out.includes(`<loc>${ORIGIN}/en/</loc>`));
  assert.equal(sitemapWithEnglish(out, ORIGIN), out);
});

test('the Malay survival tips in ms.json match seedData.js, and each has English', async () => {
  const fs = await import('node:fs');
  const vm = await import('node:vm');
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(new URL('../seedData.js', import.meta.url), 'utf8') + ';this.S = SEED_DATA;', ctx);
  const ms = JSON.parse(fs.readFileSync(new URL('../i18n/ms.json', import.meta.url), 'utf8'));
  const en = JSON.parse(fs.readFileSync(new URL('../i18n/en.json', import.meta.url), 'utf8'));
  for (const tip of ctx.S.survivalTips) {
    for (const field of ['question', 'title', 'content']) {
      const key = `tip.${tip.id}.${field}`;
      assert.equal(ms[key], tip[field], `${key} drifted from seedData.js`);
      assert.ok(en[key], `${key} has no English`);
    }
  }
});
