// Design and UX fixes from the site audit (2026-12-08), Phase 3:
// D1 Teroka opens on Cari Model while there are no reviews, Ulasan once there are;
//    a link or a click that names a pane always wins.
// D2 Quick Match has one name: its page title says "Quick Match" like the nav.
// D3 Teroka desktop filters: no control alone on a second row, no text cut off.
// D4 Leaderboard with no reviews hides the row of zero stats; the podium and the
//    empty-state card stay. With reviews, or while loading or down, it shows.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, { api = {}, hash = '', width = 1280, hold = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap|slatic|lazada|cloudflareinsights/, (r) => r.abort());
  if (hold) await ctx.route(/railway\.app\/api\/(submissions|qa)$/, () => {});
  else await serveFixtureApi(ctx, api);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + '/index.html' + hash);
  await p.waitForTimeout(1500);
  return { ctx, p, errors };
}
const go = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(600); };
const pane = (p) => p.evaluate(() => ({
  hash: location.hash,
  shown: ['reviews', 'shops', 'models'].filter((k) => !document.getElementById('pane-' + k).classList.contains('hidden')),
  selected: ['reviews', 'shops', 'models'].filter((k) => document.getElementById('subtab-' + k).getAttribute('aria-selected') === 'true'),
}));
const visible = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && r.height > 0; }).catch(() => false);

(async () => {
  const browser = await chromium.launch();

  // ---------------------------------------------------------------- D1 ----
  {
    const t = await load(browser, { api: { submissions: [] } });
    await go(t.p, '#/explore');
    let s = await pane(t.p);
    check(s.shown.join() === 'models' && s.selected.join() === 'models', `D1 no reviews: #/explore opens Cari Model (${JSON.stringify(s)})`);
    check(s.hash === '#/explore/models', `D1 the address says Cari Model (${s.hash})`);
    check(await t.p.$$eval('#pane-models .model-card', (a) => a.length) > 0, 'D1 Cari Model shows laptops');
    // The visitor picks Ulasan: that choice sticks, also after leaving and coming back.
    await t.p.click('#subtab-reviews'); await t.p.waitForTimeout(300);
    await go(t.p, '#/quickmatch'); await go(t.p, '#/explore');
    s = await pane(t.p);
    check(s.shown.join() === 'reviews', `D1 after choosing Ulasan, Teroka stays on Ulasan (${s.shown})`);
    check(t.errors.length === 0, `D1 no page errors (${t.errors})`);
    await t.ctx.close();
  }
  {
    // A link straight to Teroka, answered with no reviews after the page has loaded.
    const t = await load(browser, { api: { submissions: [] }, hash: '#/explore' });
    const s = await pane(t.p);
    check(s.shown.join() === 'models', `D1 a direct #/explore link with no reviews lands on Cari Model (${s.shown})`);
    await t.ctx.close();
  }
  {
    // A link that names Ulasan always gets Ulasan.
    const t = await load(browser, { api: { submissions: [] }, hash: '#/explore/reviews' });
    const s = await pane(t.p);
    check(s.shown.join() === 'reviews' && s.hash === '#/explore/reviews', `D1 #/explore/reviews stays on Ulasan with no reviews (${JSON.stringify(s)})`);
    check(/Belum ada ulasan/.test(await t.p.textContent('#explore-grid')), 'D1 and shows the empty state there');
    await t.ctx.close();
  }
  {
    const t = await load(browser, {});
    await go(t.p, '#/explore');
    const s = await pane(t.p);
    check(s.shown.join() === 'reviews', `D1 with reviews, #/explore opens Ulasan as before (${s.shown})`);
    await t.ctx.close();
  }
  {
    // API down: Ulasan keeps its error and Cuba lagi, rather than hiding them.
    const t = await load(browser, { api: { submissions: 503 } });
    await go(t.p, '#/explore');
    const s = await pane(t.p);
    check(s.shown.join() === 'reviews', `D1 with the API down, #/explore stays on Ulasan (${s.shown})`);
    await t.ctx.close();
  }

  // ---------------------------------------------------------------- D2 ----
  {
    const t = await load(browser, {});
    await go(t.p, '#/quickmatch');
    const h1 = (await t.p.textContent('#view-quickmatch h1')).trim();
    const nav = (await t.p.textContent('#tab-quickmatch')).trim();
    check(h1 === nav && h1 === 'Quick Match', `D2 the Quick Match page title matches the nav ("${h1}" / "${nav}")`);
    await t.ctx.close();
  }

  // ---------------------------------------------------------------- D3 ----
  for (const width of [1100, 1280, 1440]) {
    const t = await load(browser, { width });
    await go(t.p, '#/explore/reviews');
    const f = await t.p.evaluate(() => {
      const els = ['#search-input', '#filter-category', '#filter-brand', '#filter-price'].map((q) => document.querySelector(q));
      const input = els[0], cs = getComputedStyle(input), probe = document.createElement('span');
      probe.style.cssText = `font:${cs.font};position:absolute;visibility:hidden;white-space:nowrap`;
      probe.textContent = input.placeholder; document.body.appendChild(probe);
      const need = probe.getBoundingClientRect().width + 8; probe.remove();
      return { rows: new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size, need: Math.round(need),
        room: Math.round(input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), overflow: document.documentElement.scrollWidth > innerWidth };
    });
    check(f.rows === 1, `D3 ${width}: search and the three filters share one row (${f.rows})`);
    check(f.room >= f.need, `D3 ${width}: the search hint shows in full (room ${f.room}px, needs ${f.need}px)`);
    check(!f.overflow, `D3 ${width}: no sideways scroll`);
    await t.ctx.close();
  }

  // ---------------------------------------------------------------- D4 ----
  {
    const t = await load(browser, { api: { submissions: [] } });
    await go(t.p, '#/leaderboard');
    check(!(await visible(t.p, '#view-leaderboard .stats-row')), 'D4 no reviews: the row of zero stats is hidden');
    check(await visible(t.p, '#view-leaderboard [data-island="podium"]'), 'D4 the podium still shows');
    check(/Belum ada ulasan/.test(await t.p.textContent('#dash-leaderboard')), 'D4 the empty-state card still shows');
    await t.ctx.close();
  }
  {
    const t = await load(browser, {});
    await go(t.p, '#/leaderboard');
    check(await visible(t.p, '#view-leaderboard .stats-row'), 'D4 with reviews the stats show');
    await t.ctx.close();
  }
  {
    const t = await load(browser, { api: { submissions: 503 } });
    await go(t.p, '#/leaderboard');
    check(await visible(t.p, '#view-leaderboard .stats-row'), 'D4 with the API down the stats show their dashes');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
