// Page speed (2026-12-07: main's Lighthouse mobile score sat at 63-65, the
// floor is 65). Two causes, both measured: every site script was parser
// blocking, and the 144 KB map library (Leaflet) plus its CSS loaded on every
// page although only Kedai berdekatan uses it. Fix: site scripts are `defer`,
// Leaflet loads the first time the shop map is shown.
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  const requested = [];
  p.on('request', (r) => requested.push(r.url()));

  await p.goto(SITE + '/index.html#/dashboard');
  await p.waitForLoadState('load');
  await p.waitForTimeout(800);

  // Every same-origin classic script in the page is deferred (or async),
  // except theme.js: it sets light or dark before the first paint, on
  // purpose, so the page never flashes the wrong theme.
  const blocking = await p.$$eval('script[src]', (els) => els
    .filter((s) => !s.type || s.type === 'text/javascript')
    .filter((s) => new URL(s.src, location.href).origin === location.origin)
    .filter((s) => !s.defer && !s.async)
    .filter((s) => !/(^|\/)theme\.js$/.test(s.getAttribute('src')))
    .map((s) => s.getAttribute('src')));
  check(blocking.length === 0, `no site script blocks the first paint (blocking: ${blocking.join(', ') || 'none'})`);

  check(!requested.some((u) => /leaflet\.(js|css)/.test(u)), 'Utama does not download the map library');
  check(await p.evaluate(() => typeof L === 'undefined'), 'Leaflet is not loaded on Utama');
  check(await p.locator('#hero h1').isVisible(), 'Utama headline shows');
  check(await p.evaluate(() => typeof app === 'object' && typeof advisor === 'object' && typeof hero === 'object'), 'site scripts still run');

  // Opening Kedai berdekatan loads the map once and shows it.
  await p.evaluate(() => app.switchTab('explore'));
  await p.click('#subtab-shops');
  await p.waitForSelector('#shop-map .leaflet-tile', { state: 'attached', timeout: 10000 });
  check(await p.locator('#shop-map .leaflet-control-zoom').count() === 1, 'shop map shows with its zoom control');
  check(await p.evaluate(() => getComputedStyle(document.querySelector('#shop-map .leaflet-pane')).position === 'absolute'), 'map CSS is applied');
  check(await p.locator('#shop-list li, #shop-list .shop-item, #shop-list > *').count() > 0, 'shop list still shows');

  // Leaving and coming back does not load Leaflet twice.
  await p.click('#subtab-models');
  await p.click('#subtab-shops');
  await p.waitForTimeout(500);
  const leafletLoads = requested.filter((u) => /leaflet\.js/.test(u)).length;
  check(leafletLoads === 1, `Leaflet downloaded once (${leafletLoads})`);
  check(await p.locator('#shop-map .leaflet-container, #shop-map.leaflet-container').count() === 1, 'one map, not two');

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
