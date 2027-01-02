// Turns a finished dist/ into a preview: the same site with made-up data and no
// way to reach the live API (docs/specs/preview-links.md, ADR 0024). Netlify
// runs it for pull requests only (netlify.toml); `npm run build` never does.
// node scripts/build-preview.mjs [dir=dist]
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = new URL('..', import.meta.url).pathname;
const LIVE = [['https://api-production-60dc.up.railway.app', '/preview-api'], ['https://advisor-production-097c33e1.up.railway.app', '/preview-advisor']];
// Found in no script or page of a preview: our servers, the photo bucket and the visit counter.
export const FORBIDDEN = /railway\.app|storageapi\.dev|cloudflareinsights/;
const TEXT = /\.(html|js|css)$|^_(headers|redirects)$/;

export function previewHeaders(text) {
  const out = text.replace(/(Content-Security-Policy:)(.+)/, (all, name, csp) => name + csp
    .replace(/script-src [^;]*/, "script-src 'self'")
    .replace(/connect-src [^;]*/, "connect-src 'self'")
    .replace(/img-src [^;]*/, (v) => v.split(' ').filter((s) => !FORBIDDEN.test(s)).join(' ')))
    .replace(/^\/\*\n/m, '/*\n  X-Robots-Tag: noindex, nofollow\n');
  if (!/connect-src 'self';/.test(out) || !/^\/\*\n {2}X-Robots-Tag/m.test(out)) throw new Error('build-preview: _headers has a shape this script does not know');
  return `${out.trimEnd()}\n\n/preview-api/*\n  Content-Type: image/jpeg\n`;
}

// Netlify reads _redirects before netlify.toml, so these win over its forwards
// of admin, the shop's page and the badge to the live API.
export const previewRedirects = (text) => `/admin-api/*  /404  404!\n/rakan-api/*  /404  404!\n/lencana      /404  404!\n${text}`;

const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SAYS = {
  'admin.html': ['Preview. Admin is off here.', 'Preview. Admin is off here.'],
  'rakan.html': ['Pratonton. Halaman kedai ditutup di sini.', 'Preview. The shop page is off here.'],
};
export function previewPage(file, html) {
  const [ms, en] = SAYS[file] || ['Pratonton, data contoh', 'Preview, sample data'];
  const strip = `<div class="preview-strip" role="note"><p><span lang="ms">${ms}</span><span lang="en">${en}</span></p>`
    + `<button type="button" aria-label="Tutup / Close">${CROSS}</button></div>`;
  let out = html.replace(/[ \t]*<script[^>]*static\.cloudflareinsights\.com[^>]*><\/script>\n?/g, '');
  // First in <head>, before any script of the page can ask for something.
  out = out.replace(/<head>/, '<head>\n    <link rel="stylesheet" href="/preview/preview.css">\n    <script src="/preview/data.js"></script>\n    <script src="/preview/preview.js"></script>');
  // After the skip link, which stays the first stop for the keyboard.
  out = out.replace(/(<body[^>]*>)(\s*<a [^>]*class="skip-link"[^>]*>[^<]*<\/a>)?/, (all, body, skip = '') => `${body}${skip}\n    ${strip}`);
  if (!out.includes('/preview/preview.js') || !out.includes('preview-strip')) throw new Error(`build-preview: ${file} has no <head> or <body> to add to`);
  return out;
}

export function buildPreview(dist) {
  if (!existsSync(join(dist, 'islands', 'loader.js'))) throw new Error(`build-preview: ${dist} is not a finished build`);
  const files = readdirSync(dist, { recursive: true }).map(String).filter((f) => TEXT.test(f));
  for (const f of files) {
    const was = readFileSync(join(dist, f), 'utf8');
    let now = was;
    if (f === '_headers') now = previewHeaders(was);
    else if (f === '_redirects') now = previewRedirects(was);
    else {
      for (const [from, to] of LIVE) now = now.replaceAll(from, to);
      if (f.endsWith('.html')) now = previewPage(f, now);
    }
    if (now !== was) writeFileSync(join(dist, f), now);
  }
  for (const f of ['data.js', 'preview.js', 'preview.css']) cpSync(join(ROOT, 'preview', f), join(dist, 'preview', f));

  // The pictures, at the addresses the pages ask the API for.
  const box = vm.createContext({ Intl, Date });
  vm.runInContext(readFileSync(join(ROOT, 'preview', 'data.js'), 'utf8'), box);
  const { submissions, partners } = box.PREVIEW_DATA;
  const put = (name, at) => { const to = join(dist, 'preview-api', 'api', at); mkdirSync(dirname(to), { recursive: true }); cpSync(join(ROOT, 'preview', 'photos', name + '.jpg'), to); };
  for (const s of submissions) if (s.photo) put(s.photo, `submissions/${s.id}/photo`);
  for (const p of partners.partners) for (const ph of [p, ...p.branches].flatMap((b) => b.photos)) put(ph.label, `partners/${p.id}/photo/${ph.id}`);

  const left = files.filter((f) => FORBIDDEN.test(readFileSync(join(dist, f), 'utf8')));
  if (left.length) throw new Error(`build-preview: still names a live server: ${left.join(', ')}`);
  return files.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dist = process.argv[2] || 'dist';
  console.log(`preview built in ${dist}/ (${buildPreview(dist)} files checked, no live server named)`);
}
