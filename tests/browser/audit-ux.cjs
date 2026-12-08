// Design and UX fixes from the site audit (2026-12-08), Phase 3:
// D1 Teroka opens on Cari Model while there are no reviews, Ulasan once there are;
//    a link or a click that names a pane always wins.
// D2 Quick Match has one name: its page title says "Quick Match" like the nav.
// D3 Teroka desktop filters sit on one row at 1280px, the sort select unclipped.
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
      const ids = ['#search-input', '#filter-category', '#filter-brand', '#pane-reviews .budget-filter', '#sort-select'];
      const r = ids.map((s) => document.querySelector(s)).map((e) => e && e.getBoundingClientRect());
      const textWidth = (font, text) => {
        const probe = document.createElement('span');
        probe.style.cssText = `font:${font};position:absolute;visibility:hidden;white-space:nowrap`;
        probe.textContent = text; document.body.appendChild(probe);
        const w = probe.getBoundingClientRect().width; probe.remove(); return w;
      };
      // Each select must show its longest option in full, and the search box its hint.
      const fits = ['#search-input', '#filter-category', '#filter-brand', '#sort-select'].map((sel) => {
        const e = document.querySelector(sel), cs = getComputedStyle(e);
        const texts = e.tagName === 'SELECT' ? [...e.options].map((o) => o.text) : [e.placeholder];
        const need = Math.max(...texts.map((x) => textWidth(cs.font, x)));
        // A select's right padding holds its arrow.
        const room = e.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        return { sel, need: Math.round(need), room: Math.round(room) };
      });
      const label = document.querySelector('#pane-reviews .budget-filter label');
      const lh = parseFloat(getComputedStyle(label).lineHeight) || 20;
      fits.push({ sel: 'budget label (one line)', need: Math.round(lh * 1.5), room: Math.round(lh * 1.5) - (label.getBoundingClientRect().height > lh * 1.5 ? 1 : 0) });
      return { missing: r.some((x) => !x), bottoms: r.map((x) => x && Math.round(x.bottom)), tops: r.map((x) => x && Math.round(x.top)), fits, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    check(!f.missing, `D3 ${width}: all five filters exist`);
    check(Math.max(...f.tops) < Math.min(...f.bottoms), `D3 ${width}: the five filters share one row (tops ${f.tops}, bottoms ${f.bottoms})`);
    for (const x of f.fits) check(x.room >= x.need, `D3 ${width}: ${x.sel} shows its longest text in full (room ${x.room}px, needs ${x.need}px)`);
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
