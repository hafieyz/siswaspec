// English page and runtime dictionaries (docs/specs/english-support.md).
// Runs after copy-static.mjs. index.html stays the Malay source: its static
// text carries data-i18n="key" (leaf text), data-i18n-attr="attr:key;..." and
// data-i18n-wave="key" (the headline's letter-by-letter wave). From it this
// writes:
//   dist/en/index.html   the same page with i18n/en.json swapped in
//   dist/i18n/ms.js      window.I18N_DATA for the Malay page (i18n/ms.json)
//   dist/i18n/en.js      the same for the English page (JS keys of en.json)
// and, once English is live, sets <meta name="i18n-live" content="1"> on both
// pages (i18n.js then shows the switch and follows a remembered choice).
// and fails the build on a missing English key or a tagged element that is not
// a leaf. While i18n/config.json has englishLive false, /en/ carries noindex and
// no page or sitemap points at it.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const LEAF = /<([a-zA-Z][\w-]*)\b([^>]*?\sdata-i18n="([^"]+)"[^>]*)>([^<]*)<\/\1>/g;
const ATTR_TAG = /<[a-zA-Z][^>]*\sdata-i18n-attr="([^"]+)"[^>]*>/g;
const WAVE = /(<span\b[^>]*\sdata-i18n-wave="([^"]+)"[^>]*>)((?:<span class="wave-letter"[^>]*>[^<]*<\/span>|\s)*)(<\/span>)/g;
const LD = /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;

const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function lookup(en, key) {
  const v = en[key];
  if (typeof v !== 'string' || !v.trim()) throw new Error(`i18n: no English for "${key}" in i18n/en.json`);
  return v;
}

const attrPairs = (spec) => spec.split(';').filter(Boolean).map((p) => {
  const i = p.indexOf(':');
  return [p.slice(0, i), p.slice(i + 1)];
});

export function htmlKeys(html) {
  const keys = new Set();
  for (const m of html.matchAll(/\sdata-i18n="([^"]+)"/g)) keys.add(m[1]);
  for (const m of html.matchAll(/\sdata-i18n-attr="([^"]+)"/g)) for (const [, k] of attrPairs(m[1])) keys.add(k);
  for (const m of html.matchAll(/\sdata-i18n-wave="([^"]+)"/g)) keys.add(m[1]);
  return keys;
}

// Every key the page or the scripts use has English, and English has nothing
// that nothing uses (a renamed key leaves its old one behind otherwise).
export function checkDictionaries(pageKeys, ms, en) {
  const need = new Set([...pageKeys, ...Object.keys(ms)]);
  const missing = [...need].filter((k) => typeof en[k] !== 'string' || !en[k].trim());
  if (missing.length) throw new Error(`i18n: i18n/en.json is missing ${missing.join(', ')}`);
  const unused = Object.keys(en).filter((k) => !need.has(k));
  if (unused.length) throw new Error(`i18n: i18n/en.json has keys nothing uses: ${unused.join(', ')}`);
  // {name} placeholders are filled by I18n.t(); English must have the same set.
  const holes = (s) => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join(' ');
  const off = Object.keys(ms).filter((k) => holes(ms[k]) !== holes(en[k]));
  if (off.length) throw new Error(`i18n: placeholders differ between ms and en for ${off.map((k) => `${k} (${holes(ms[k]) || 'none'} vs ${holes(en[k]) || 'none'})`).join(', ')}`);
}

const waveLetters = (text) => {
  let i = 0;
  return [...text].map((c) => (c === ' ' ? ' ' : `<span class="wave-letter" style="--i:${i++}">${escText(c)}</span>`)).join('');
};

function alternates(origin) {
  return [['ms', '/'], ['en', '/en/'], ['x-default', '/']]
    .map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${origin}${p}">`).join('\n    ');
}

// The live page set: hreflang links and the live flag i18n.js reads.
export function addAlternates(html, origin) {
  return html
    .replace(/(<link rel="canonical"[^>]*>)/, `$1\n    ${alternates(origin)}`)
    .replace('<meta name="i18n-live" content="0">', '<meta name="i18n-live" content="1">');
}

export function buildEnglishPage(html, en, { origin, live }) {
  let out = html;

  const tagged = [...out.matchAll(/\sdata-i18n="([^"]+)"/g)].length;
  let swapped = 0;
  out = out.replace(LEAF, (m, tag, attrs, key) => {
    swapped++;
    return `<${tag}${attrs}>${escText(lookup(en, key))}</${tag}>`;
  });
  if (swapped !== tagged) {
    const leafKeys = new Set([...html.matchAll(LEAF)].map((m) => m[3]));
    const bad = [...html.matchAll(/\sdata-i18n="([^"]+)"/g)].map((m) => m[1]).filter((k) => !leafKeys.has(k));
    throw new Error(`i18n: data-i18n must sit on a leaf element (no child tags): ${bad.join(', ')}`);
  }

  out = out.replace(ATTR_TAG, (tag, spec) => {
    let t = tag;
    for (const [attr, key] of attrPairs(spec)) {
      const re = new RegExp(`(\\s${reEsc(attr)}=")[^"]*(")`);
      if (!re.test(t)) throw new Error(`i18n: data-i18n-attr names ${attr}, which the tag does not have: ${tag}`);
      t = t.replace(re, (_, a, b) => `${a}${escAttr(lookup(en, key))}${b}`);
    }
    return t;
  });

  const waves = [...out.matchAll(/\sdata-i18n-wave="/g)].length;
  let waved = 0;
  out = out.replace(WAVE, (m, open, key, _inner, close) => {
    waved++;
    return open + waveLetters(lookup(en, key)) + close;
  });
  if (waved !== waves) throw new Error('i18n: a data-i18n-wave element holds something other than wave letters');

  out = out.replace('<html lang="ms">', '<html lang="en">');
  out = out.replace(`<link rel="canonical" href="${origin}/">`, `<link rel="canonical" href="${origin}/en/">`);
  out = out.replace(`<meta property="og:url" content="${origin}/">`, `<meta property="og:url" content="${origin}/en/">`);
  out = out.replace('<meta property="og:locale" content="ms_MY">', '<meta property="og:locale" content="en_MY">');
  out = out.replace('<script defer src="/i18n/ms.js"></script>', '<script defer src="/i18n/en.js"></script>');
  for (const [needle, what] of [['<html lang="en">', 'html lang'], [`href="${origin}/en/"`, 'canonical'], ['content="en_MY"', 'og:locale'], ['/i18n/en.js', 'dictionary script']]) {
    if (!out.includes(needle)) throw new Error(`i18n: could not set the English ${what}`);
  }

  out = out.replace(LD, (m, open, json, close) => {
    const data = JSON.parse(json);
    for (const node of data['@graph'] || []) {
      if (node['@type'] !== 'WebSite') continue;
      node.inLanguage = 'en-MY';
      const title = out.match(/<title[^>]*>([^<]*)<\/title>/);
      if (title) node.alternateName = title[1].replace(/&amp;/g, '&');
      const desc = out.match(/<meta name="description" content="([^"]*)"/);
      if (desc) node.description = desc[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    }
    return `${open}\n    ${JSON.stringify(data, null, 2).replace(/\n/g, '\n    ')}\n    ${close}`;
  });

  // /en/ is one level down: a relative URL would point into /en/.
  out = out.replace(/(\s(?:src|href)=")(?![a-zA-Z][\w+.-]*:|\/|#)/g, '$1/');

  if (live) out = addAlternates(out, origin);
  else out = out.replace(/(<meta name="viewport"[^>]*>)/, '$1\n    <meta name="robots" content="noindex">');
  return out;
}

export const dictionaryScript = (lang, strings) =>
  `window.I18N_DATA=${JSON.stringify({ lang, strings })};\n`;

export function sitemapWithEnglish(xml, origin) {
  if (xml.includes(`<loc>${origin}/en/</loc>`)) return xml;
  return xml.replace('</urlset>', `  <url>\n    <loc>${origin}/en/</loc>\n  </url>\n</urlset>`);
}

const jsKeys = (dict) => Object.fromEntries(Object.entries(dict).filter(([k]) => !k.startsWith('html.')));

if (import.meta.url === `file://${process.argv[1]}`) {
  const ROOT = new URL('..', import.meta.url).pathname;
  const DIST = join(ROOT, 'dist');
  const ORIGIN = 'https://siswaspecs.com';
  const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
  const ms = read('i18n/ms.json');
  const en = read('i18n/en.json');
  const { englishLive } = read('i18n/config.json');
  const live = englishLive === true;

  const indexPath = join(DIST, 'index.html');
  if (!existsSync(indexPath)) throw new Error('dist/index.html missing: run copy-static first');
  const html = readFileSync(indexPath, 'utf8');
  checkDictionaries(htmlKeys(html), ms, en);

  const english = buildEnglishPage(html, en, { origin: ORIGIN, live });
  mkdirSync(join(DIST, 'en'), { recursive: true });
  writeFileSync(join(DIST, 'en', 'index.html'), english);
  mkdirSync(join(DIST, 'i18n'), { recursive: true });
  writeFileSync(join(DIST, 'i18n', 'ms.js'), dictionaryScript('ms', ms));
  writeFileSync(join(DIST, 'i18n', 'en.js'), dictionaryScript('en', jsKeys(en)));
  if (live) {
    writeFileSync(indexPath, addAlternates(html, ORIGIN));
    const sm = join(DIST, 'sitemap.xml');
    writeFileSync(sm, sitemapWithEnglish(readFileSync(sm, 'utf8'), ORIGIN));
  }

  const refs = [...english.matchAll(/(?:src|href)="(\/[^"#?]*)/g)].map((m) => m[1]).filter((u) => u !== '/' && u !== '/en/' && !u.startsWith('//'));
  const missing = refs.filter((u) => !existsSync(join(DIST, u)));
  if (missing.length) throw new Error(`en/index.html references files missing from dist/: ${missing.join(', ')}`);
  console.log(`built dist/en/index.html (${htmlKeys(html).size} keys, ${refs.length} local references checked, English ${live ? 'live' : 'hidden'})`);
}
