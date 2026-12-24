// Mobile round PR 5: on phones the Teroka tabs fit (Ulasan · Kedai · Model),
// review specs are one line, and long quotes clamp to 2 lines with
// "Baca lagi" / "Tutup". Desktop cards unchanged.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, width, height = 780) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route(/railway\.app|shopee|susercontent|openstreetmap/, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(900);
  // The plain cards sit behind "Lihat semua ulasan" (the moving wall is the default).
  await p.click('#reviews-all'); await p.waitForTimeout(200);
  return { ctx, p };
}

(async () => {
  const browser = await chromium.launch();
  for (const width of [360, 320]) {
    const { ctx, p } = await load(browser, width);
    const tabs = await p.$$eval('.subtab-strip .subtab', (els) => els.map((e) => ({ t: e.innerText.trim(), cut: e.scrollWidth > e.clientWidth + 1 })));
    check(tabs.map((t) => t.t).join('|') === 'Ulasan|Kedai|Model', `${width}px: tabs read ${tabs.map((t) => t.t).join(' · ')}`);
    check(await p.$eval('.subtab-strip', (e) => e.scrollWidth <= e.clientWidth + 1) && tabs.every((t) => !t.cut), `${width}px: all three tabs fit, none clipped`);
    const widths = await p.$$eval('.subtab-strip .subtab', (els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
    check(Math.max(...widths) - Math.min(...widths) <= 2, `${width}px: tabs are equal width (${widths.join('/')})`);

    const spec = await p.$eval('.laptop-card .specs-line', (e) => ({ parts: [...e.querySelectorAll('.meta-part')].map((x) => x.textContent), lines: Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) }));
    check(spec.lines === 1 && spec.parts.length === 4, `${width}px: specs on one line as separate parts ("${spec.parts.join(' | ')}")`);
    // RAM and storage come first, so they're never the part the ellipsis hides.
    const cutNumbers = await p.$$eval('.laptop-card .specs-line', (els) => els.filter((e) => {
      const box = e.getBoundingClientRect();
      return [...e.querySelectorAll('.meta-part')].slice(0, 2).some((x) => x.getBoundingClientRect().right > box.right + 0.5 || x.scrollWidth > x.clientWidth + 1); }).length);
    check(cutNumbers === 0, `${width}px: RAM and storage are never cut off`);
    check(await p.$eval('.laptop-card .specs-list', (e) => getComputedStyle(e).display === 'none'), `${width}px: the long spec list is hidden`);

    const quotes = await p.$$eval('.laptop-card', (cards) => cards.map((c) => {
      const q = c.querySelector('.card-review'); const b = c.querySelector('.read-more');
      return { clamped: q.scrollHeight > q.clientHeight + 1, button: b && b.offsetParent !== null, lines: Math.round(q.clientHeight / parseFloat(getComputedStyle(q).lineHeight)) };
    }));
    check(quotes.every((q) => q.lines <= 2), `${width}px: every quote shows at most 2 lines`);
    check(quotes.every((q) => q.clamped === q.button), `${width}px: "Baca lagi" shows exactly where a quote is cut (${quotes.filter((q) => q.button).length} of ${quotes.length})`);
    const i = quotes.findIndex((q) => q.button);
    if (i >= 0) {
      const btn = p.locator('.laptop-card').nth(i).locator('.read-more');
      check((await btn.textContent()).trim() === 'Baca lagi' && (await btn.getAttribute('aria-expanded')) === 'false', `${width}px: button reads "Baca lagi", aria-expanded=false`);
      await btn.click(); await p.waitForTimeout(100);
      const open = await p.locator('.laptop-card').nth(i).evaluate((c) => { const q = c.querySelector('.card-review'); return { full: q.scrollHeight <= q.clientHeight + 1, label: c.querySelector('.read-more').textContent.trim(), exp: c.querySelector('.read-more').getAttribute('aria-expanded') }; });
      check(open.full && open.label === 'Tutup' && open.exp === 'true', `${width}px: tapping shows the whole quote, button reads "Tutup", aria-expanded=true`);
      await btn.click(); await p.waitForTimeout(100);
      check((await btn.textContent()).trim() === 'Baca lagi', `${width}px: tapping again clamps it back`);
    }
    if (width === 360) {
      const h = await p.$eval('#explore-grid, .explore-grid, #laptop-grid', (e) => e.getBoundingClientRect().height / 780).catch(() => null);
      const n = await p.$$eval('.laptop-card', (e) => e.length);
      console.log(`     (review list: ${n} cards, ${h && h.toFixed(2)} screens)`);
    }
    // Stars sit on the model name's row; the reviewer is one line with "UiTM".
    const row = await p.$eval('.laptop-card', (c) => {
      const h = c.querySelector('.laptop-model').getBoundingClientRect(), st = c.querySelector('.card-stars').getBoundingClientRect();
      const meta = c.querySelector('.user-meta'), name = c.querySelector('.user-name').getBoundingClientRect();
      return { sameRow: st.top < h.bottom && st.left > h.left, metaTop: meta.getBoundingClientRect().top, nameTop: name.top, nameH: name.height,
        metaLines: Math.round(meta.getBoundingClientRect().height / parseFloat(getComputedStyle(meta).lineHeight)), meta: meta.innerText };
    });
    check(row.sameRow, `${width}px: stars are on the model name's row`);
    check(row.metaLines === 1 && Math.abs(row.metaTop - row.nameTop) < row.nameH, `${width}px: reviewer on one line ("${row.meta}")`);
    check(/^(UM|USM|UKM|UPM|UTM|UiTM|UUM|UMS|UNIMAS|UPSI|UIAM|UniMAP|UTeM),/.test(row.meta), `${width}px: university shown by its short name`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px: no sideways scroll`);
    await ctx.close();
  }
  // The list re-rendering while its pane is hidden (an API refresh on a
  // #/explore/models deep link) still gets its buttons once Ulasan shows.
  {
    const { ctx, p } = await load(browser, 390);
    await p.click('#subtab-models'); await p.waitForTimeout(300);
    await p.evaluate(() => app.renderExploreView()); await p.waitForTimeout(200);
    await p.click('#subtab-reviews'); await p.waitForTimeout(400);
    const q = await p.$$eval('.laptop-card .card-review', (els) => els.map((e) => ({ clamped: e.scrollHeight > e.clientHeight + 1, button: !!e.nextElementSibling && e.nextElementSibling.matches('.read-more') && !e.nextElementSibling.classList.contains('hidden') })));
    check(q.some((x) => x.clamped) && q.every((x) => x.clamped === x.button), `re-rendered while hidden: "Baca lagi" still shows where quotes are cut (${q.filter((x) => x.button).length} of ${q.length})`);
    await ctx.close();
  }
  // Desktop unchanged: full tab labels, spec list, no clamp, no buttons.
  const { ctx, p } = await load(browser, 1366, 900);
  const tabs = await p.$$eval('.subtab-strip .subtab', (els) => els.map((e) => e.innerText.trim()).join('|'));
  check(tabs === 'Ulasan Graduan|Kedai Berdekatan|Cari Model', 'desktop: full tab labels');
  check(await p.$eval('.laptop-card .specs-list', (e) => getComputedStyle(e).display !== 'none'), 'desktop: spec list shows');
  check(await p.$$eval('.read-more', (els) => els.every((e) => e.offsetParent === null)), 'desktop: no "Baca lagi" buttons');
  check(await p.$eval('.user-meta', (e) => e.innerText.startsWith('Universiti')), 'desktop: university in full');
  await ctx.close();
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
