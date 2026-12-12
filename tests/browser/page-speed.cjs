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
  // purpose, so the page never flashes the wrong theme; and i18n.js, which
  // sends a remembered English choice to /en/ before paint (english-support).
  const blocking = await p.$$eval('script[src]', (els) => els
    .filter((s) => !s.type || s.type === 'text/javascript')
    .filter((s) => new URL(s.src, location.href).origin === location.origin)
    .filter((s) => !s.defer && !s.async)
    .filter((s) => !/(^|\/)(theme|i18n)\.js$/.test(s.getAttribute('src')))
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

  // Deferred scripts run after the first paint, so nothing they reveal may
  // move Utama (Lighthouse CLS 0.016 on the headline, 2026-12-07: the Ask
  // box and chips were revealed by advisor.js after the page had painted,
  // and the vertically centred hero jumped). With the advisor up, Utama is
  // laid out the same before and after the scripts run.
  const heroTops = async (js, { up = true, width = 412, height = 823, form = false } = {}) => {
    const c = await browser.newContext({ viewport: { width, height }, javaScriptEnabled: js });
    await c.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
    // Registered last, so tried first: the advisor is up.
    if (up) await c.route(/railway\.app\/health/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
    const pg = await c.newPage();
    await pg.goto(SITE + '/index.html#/dashboard');
    await pg.waitForTimeout(1200);
    if (form) { await pg.evaluate(() => hero.setEntry('finder')); await pg.waitForTimeout(200); }
    const tops = await pg.evaluate(() => ['.hero-invite', '#hero h1', '#hero-ask', '.hero-chips'].map((s) => {
      const e = document.querySelector(s);
      return e && e.offsetParent && getComputedStyle(e).visibility !== 'hidden' ? Math.round(e.getBoundingClientRect().top) : null;
    }));
    const down = js && !up ? await pg.evaluate(() => {
      const btn = document.querySelector('.hero-fallback-btn');
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      // Everything the student could tab to inside the hero copy.
      const tabbable = [...document.querySelectorAll('.hero-copy button, .hero-copy textarea')]
        .filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden')
        .map((e) => e.textContent.trim() || e.id);
      return { btnTop: Math.round(r.top), clickable: btn.contains(hit), tabbable };
    }) : null;
    await c.close();
    return { tops, down };
  };
  const before = (await heroTops(false)).tops;
  const after = (await heroTops(true)).tops;
  check(JSON.stringify(before) === JSON.stringify(after), `Utama does not move when the scripts run (invite, headline, Ask box, chips at ${before.join(', ')} before, ${after.join(', ')} after)`);

  // The advisor down (CI's Lighthouse: the health check is refused, so the
  // swap to Cuba Quick Match came after the first paint and the centred
  // headline jumped, 2026-12-07). Down, the Ask box and chips keep their
  // space, unseen, and Quick Match sits where the box was: nothing moves.
  for (const [width, height] of [[412, 823], [1280, 800]]) {
    const tag = `${width}px, advisor down`;
    const shipped = (await heroTops(false, { width, height })).tops;
    const { tops, down } = await heroTops(true, { up: false, width, height });
    // Desktop shows the course + budget form when the advisor is down, so
    // the reference is the page as shipped with the form open: down, nothing
    // may move beyond that swap. Phones keep the exact shipped place.
    const ref = width < 900 ? shipped : (await heroTops(true, { width, height, form: true })).tops;
    check(tops[0] === ref[0] && tops[1] === ref[1], `${tag}: invite and headline stay put (${ref.slice(0, 2).join(', ')} expected, ${tops.slice(0, 2).join(', ')} down)`);
    check(tops[2] === null && tops[3] === null, `${tag}: the Ask box and chips are not shown`);
    if (width < 900) {
      check(Math.abs(down.btnTop - shipped[2]) <= 2, `${tag}: Cuba Quick Match is where the Ask box was (${down.btnTop} vs ${shipped[2]})`);
      check(down.clickable, `${tag}: Cuba Quick Match can be clicked`);
      check(JSON.stringify(down.tabbable) === '["Cuba Quick Match"]', `${tag}: Quick Match is the only control in the hero (${JSON.stringify(down.tabbable)})`);
    } else {
      // Desktop keeps the course + budget form, which opens Quick Match itself
      // (hero-finder.cjs); no big button, no Tanya AI switch.
      check(JSON.stringify(down.tabbable) === '["Cari laptop"]', `${tag}: the form's "Cari laptop" is the hero's button (${JSON.stringify(down.tabbable)})`);
    }
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
