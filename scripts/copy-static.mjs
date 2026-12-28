// Copies the old site into dist/ next to the islands Vite built (ADR 0003),
// minifies its scripts and stylesheet there (scripts/minify-static.mjs), then
// checks every local file index.html references is there.
import { cpSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { minifyCss, minifyJs, stripHtmlComments } from './minify-static.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const DIRS = ['assets', 'data', 'vendor'];
const FILES = ['_headers', '_redirects', 'robots.txt', 'sitemap.xml'];
const ROOT_EXT = /\.(html|js|css)$/; // index.html, app.js, styles.css … (config files are .ts/.json)

if (!existsSync(join(DIST, 'islands', 'loader.js'))) throw new Error('dist/islands/loader.js missing: run vite build first');
for (const d of DIRS) cpSync(join(ROOT, d), join(DIST, d), { recursive: true });
// Reads a PDF in the browser on a partner shop's page (rakan-ssm.js); nothing
// else loads it. .js, not .mjs, so that every server gives the right type.
const PDFJS = join(ROOT, 'node_modules', 'pdfjs-dist');
for (const [from, to] of [
  ['legacy/build/pdf.min.mjs', 'pdf.min.js'], ['legacy/build/pdf.worker.min.mjs', 'pdf.worker.min.js'], ['LICENSE', 'LICENSE.txt'],
  // Pictures inside scanned PDFs, without WebAssembly (our CSP does not allow it).
  ...['jbig2_nowasm_fallback.js', 'openjpeg_nowasm_fallback.js', 'LICENSE_JBIG2', 'LICENSE_PDFJS_JBIG2', 'LICENSE_OPENJPEG', 'LICENSE_PDFJS_OPENJPEG'].map((f) => ['wasm/' + f, f.endsWith('.js') ? f : f + '.txt']),
]) cpSync(join(PDFJS, from), join(DIST, 'vendor', 'pdfjs', to));
const rootFiles = readdirSync(ROOT).filter((f) => ROOT_EXT.test(f) && statSync(join(ROOT, f)).isFile());
for (const f of [...FILES, ...rootFiles]) {
  cpSync(join(ROOT, f), join(DIST, f));
}

// The pages keep their markup but lose their comments (notes for us, not for
// View Source: audit 2026-12-18); the scripts and the stylesheet are minified.
for (const f of rootFiles.filter((f) => f.endsWith('.html'))) {
  writeFileSync(join(DIST, f), stripHtmlComments(readFileSync(join(ROOT, f), 'utf8')));
}
let before = 0, after = 0;
for (const f of rootFiles.filter((f) => /\.(js|css)$/.test(f))) {
  const src = readFileSync(join(ROOT, f), 'utf8');
  const out = f.endsWith('.css') ? minifyCss(f, src) : await minifyJs(f, src);
  writeFileSync(join(DIST, f), out);
  before += src.length; after += out.length;
}
console.log(`minified the site's scripts and styles: ${Math.round(before / 1024)} KB to ${Math.round(after / 1024)} KB`);

const html = (await import('node:fs')).readFileSync(join(DIST, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"#?]+)/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|mailto:|\/\/|#)/.test(u) && u !== '/')
  .filter((u) => !u.startsWith('/i18n/')); // written next by build-i18n.mjs, which checks it
const missing = refs.filter((u) => !existsSync(join(DIST, u.replace(/^\//, ''))));
if (missing.length) throw new Error(`index.html references files missing from dist/: ${missing.join(', ')}`);
console.log(`copied the static site into dist/ (${refs.length} local references checked)`);
