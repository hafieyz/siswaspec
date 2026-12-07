// Fonts served by the site itself (ADR 0016, 2026-12-07): Bricolage
// Grotesque and Geist come from vendor/fonts/ (byte-identical to the files
// Google Fonts served), preloaded, so the page waits on no third-party
// stylesheet and no visit contacts Google. The CSP allows fonts and styles
// from the site only.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const ROOT = path.join(__dirname, '../..');
const HEADERS = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8');
const CSP = HEADERS.match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const directive = (name) => (CSP.split(';').map((d) => d.trim()).find((d) => d.startsWith(name + ' ')) || '');

(async () => {
  // The CSP itself.
  check(!/googleapis|gstatic/.test(CSP), 'the CSP names no Google Fonts host');
  check(directive('font-src') === "font-src 'self'", `fonts only from the site (${directive('font-src')})`);
  check(directive('style-src') === "style-src 'self'", `stylesheets only from the site (${directive('style-src')})`);

  // The files and their licences are in the repo.
  for (const f of ['bricolage-grotesque-latin-opsz-normal.woff2', 'geist-latin-wght-normal.woff2', 'OFL-bricolage-grotesque.txt', 'OFL-geist.txt']) {
    check(fs.existsSync(path.join(ROOT, 'vendor/fonts', f)), `vendor/fonts/${f} is there`);
  }

  const browser = await chromium.launch();
  for (const width of [1280, 390]) {
    const tag = `${width}px`;
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
    // Serve the page with the real CSP, so a violation shows up here.
    await ctx.route(/\/index\.html$/, async (r) => {
      const res = await r.fetch();
      r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
    });
    const p = await ctx.newPage();
    const requests = [];
    p.on('request', (r) => requests.push(r.url()));
    await p.addInitScript(() => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
    });
    await p.goto(SITE + '/index.html#/dashboard');
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(500);

    check(!requests.some((u) => /fonts\.(googleapis|gstatic)\.com/.test(u)), `${tag}: nothing is requested from Google Fonts`);
    const fontFiles = requests.filter((u) => u.startsWith(SITE) && /\/vendor\/fonts\/[^/]+\.woff2$/.test(u)).map((u) => u.split('/').pop());
    check(fontFiles.includes('bricolage-grotesque-latin-opsz-normal.woff2') && fontFiles.includes('geist-latin-wght-normal.woff2'), `${tag}: both fonts load from the site (${[...new Set(fontFiles)].join(', ') || 'none'})`);
    const preloads = await p.$$eval('link[rel="preload"][as="font"]', (ls) => ls.map((l) => ({ href: l.getAttribute('href'), type: l.type, cors: l.hasAttribute('crossorigin') })));
    check(preloads.length === 2 && preloads.every((l) => /^vendor\/fonts\/.+\.woff2$/.test(l.href) && l.type === 'font/woff2' && l.cors), `${tag}: both fonts are preloaded (${JSON.stringify(preloads)})`);
    const loaded = await p.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')));
    check(loaded.includes('Bricolage Grotesque') && loaded.includes('Geist'), `${tag}: Bricolage Grotesque and Geist are in use (${[...new Set(loaded)].join(', ')})`);
    const headlineFont = await p.$eval('#hero h1', (e) => getComputedStyle(e).fontFamily);
    check(/^"?Bricolage Grotesque"?,/.test(headlineFont), `${tag}: the headline is set in Bricolage Grotesque`);
    const csp = await p.evaluate(() => window.__csp);
    check(csp.length === 0, `${tag}: no CSP violations${csp.length ? ': ' + csp.join(' | ') : ''}`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
