// Kedai map tiles (owner's report 2026-12-07: every tile said "403 Access
// blocked"). OpenStreetMap's tile servers refuse requests with no Referer, and
// the site sends none (Referrer-Policy: no-referrer). The tile images alone
// send the site's origin (not the page path); every other request still sends
// no Referer.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const HEADERS = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8');
const CSP = HEADERS.match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
// A 1x1 PNG stands in for a tile.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

(async () => {
  check(/Referrer-Policy:\s*no-referrer\s*$/m.test(HEADERS), 'the site as a whole still sends no Referer');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const tiles = [];
  const others = [];
  // Like OSM: a tile request without a Referer gets 403.
  await ctx.route('https://tile.openstreetmap.org/**', (r) => {
    const ref = r.request().headers().referer;
    tiles.push(ref || '');
    r.fulfill(ref ? { status: 200, contentType: 'image/png', body: PNG } : { status: 403, body: 'blocked' });
  });
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => { others.push(r.request().headers().referer || ''); r.abort(); });
  await ctx.route(/\/index\.html$/, async (r) => {
    const res = await r.fetch();
    r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP, 'referrer-policy': 'no-referrer' } });
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  await p.goto(SITE + '/index.html#/dashboard');
  await p.evaluate(() => app.switchTab('explore'));
  await p.evaluate(() => app.switchTab('explore', 'shops'));
  await p.waitForSelector('#shop-map .leaflet-tile', { state: 'attached', timeout: 10000 });
  await p.waitForTimeout(1500);
  const origin = new URL(SITE).origin + '/';
  check(tiles.length > 0, `the map asks for tiles (${tiles.length})`);
  check(tiles.length > 0 && tiles.every((r) => r === origin), `every tile request sends the site's origin only (${[...new Set(tiles)].join(', ') || 'none'})`);
  const loaded = await p.$$eval('#shop-map img.leaflet-tile', (els) => ({ all: els.length, ok: els.filter((e) => e.classList.contains('leaflet-tile-loaded') && e.naturalWidth > 0).length }));
  check(loaded.all > 0 && loaded.ok === loaded.all, `every tile loads (${loaded.ok} of ${loaded.all})`);
  check(others.every((r) => r === ''), `other outside requests still send no Referer (${others.length} checked)`);
  const attr = await p.$eval('#shop-map .leaflet-control-attribution', (e) => e.textContent);
  check(/OpenStreetMap/.test(attr), 'the map credits OpenStreetMap');
  check((await p.evaluate(() => window.__csp)).length === 0, 'no CSP violations');
  check(errors.length === 0, `no page errors (${errors.join('; ')})`);
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
