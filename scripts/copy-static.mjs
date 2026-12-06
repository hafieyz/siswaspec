// Copies the old site into dist/ unchanged, next to the islands Vite built
// (ADR 0003), then checks every local file index.html references is there.
import { cpSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const DIST = join(ROOT, 'dist');
const DIRS = ['assets', 'data', 'vendor'];
const FILES = ['_headers', '_redirects', 'robots.txt', 'sitemap.xml'];
const ROOT_EXT = /\.(html|js|css)$/; // index.html, app.js, styles.css … (config files are .ts/.json)

if (!existsSync(join(DIST, 'islands', 'loader.js'))) throw new Error('dist/islands/loader.js missing: run vite build first');
for (const d of DIRS) cpSync(join(ROOT, d), join(DIST, d), { recursive: true });
for (const f of [...FILES, ...readdirSync(ROOT).filter((f) => ROOT_EXT.test(f) && statSync(join(ROOT, f)).isFile())]) {
  cpSync(join(ROOT, f), join(DIST, f));
}

const html = (await import('node:fs')).readFileSync(join(DIST, 'index.html'), 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"#?]+)/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|mailto:|\/\/|#)/.test(u) && u !== '/');
const missing = refs.filter((u) => !existsSync(join(DIST, u.replace(/^\//, ''))));
if (missing.length) throw new Error(`index.html references files missing from dist/: ${missing.join(', ')}`);
console.log(`copied the static site into dist/ (${refs.length} local references checked)`);
