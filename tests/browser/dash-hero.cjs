// Mobile round PR 4: on phones the Dashboard hero has no laptop picture (not
// even downloaded), the stats start on the first screen, and the example
// chips are one snapping row that scrolls sideways on its own.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 780 } });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap/, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  const requested = [];
  p.on('request', (r) => requested.push(r.url()));
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(1500);
  return { ctx, p, requested };
}

(async () => {
  const browser = await chromium.launch();
  for (const width of [360, 390]) {
    const { ctx, p, requested } = await load(browser, width);
    check(await p.$eval('#hero-visual', (e) => getComputedStyle(e).display === 'none'), `${width}px: no laptop picture in the hero`);
    check(!requested.some((u) => /hero-laptop-|three-.*\.js|hero3d\.js/.test(u)), `${width}px: hero images and 3D code are not downloaded`);
    const statsTop = await p.$eval('.stats-row', (e) => e.getBoundingClientRect().top);
    check(statsTop < 780, `${width}px: the stats start on the first screen (top ${Math.round(statsTop)}px)`);
    const chips = await p.$eval('.hero-chips', (e) => { const cs = getComputedStyle(e); return { snap: cs.scrollSnapType, scrolls: e.scrollWidth > e.clientWidth, mask: cs.maskImage || cs.webkitMaskImage, align: getComputedStyle(e.firstElementChild).scrollSnapAlign }; });
    check(chips.scrolls && /x/.test(chips.snap) && /start/.test(chips.align), `${width}px: chips are one snapping row (${chips.snap} / ${chips.align})`);
    check(/gradient/.test(chips.mask), `${width}px: the row fades at the right edge`);
    await p.$eval('.hero-chips', (e) => { e.scrollLeft = 1000; });
    await p.waitForTimeout(200);
    const fadeAtEnd = await p.$eval('.hero-chips', (e) => e.classList.contains('at-end'));
    check(fadeAtEnd, `${width}px: no fade once scrolled to the end`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px: the page itself doesn't scroll sideways`);
    await ctx.close();
  }
  // Desktop keeps the picture.
  const { ctx, p, requested } = await load(browser, 1366);
  check(await p.$eval('#hero-visual', (e) => getComputedStyle(e).display !== 'none'), 'desktop: hero picture still shows');
  check(requested.some((u) => /hero-laptop-/.test(u)), 'desktop: hero image still loads');
  await ctx.close();
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
