// The hero does not jump when the Reviews arrive (speed audit 2026-12-18).
// Live, the Review strip switched on about 2s after load and moved the whole
// hero up by ~97px on a phone (layout shift 0.076). The full hero now starts
// laid out for the strip, with its space kept, and only gives it back when
// the Reviews say there is no strip (too few, or the API failed).
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');

const SITE = process.env.SITE || 'http://127.0.0.1:8765';
let failures = 0;
const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) failures++; };

async function load(browser, { width, height, submissions, delayMs = 1500 }) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route(/railway\.app/, (r) => {
    const url = r.request().url();
    if (url.endsWith('/health')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' });
    if (url.endsWith('/event')) return r.fulfill({ status: 204 });
    return r.abort();
  });
  await serveFixtureApi(ctx, submissions === undefined ? { delayMs } : { delayMs, submissions });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.__shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shift += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await p.goto(SITE + '/index.html');
  await p.waitForFunction(() => typeof app !== 'undefined' && app.state.reviewsStatus !== 'loading', null, { timeout: 15000 });
  await p.waitForTimeout(800);
  const r = await p.evaluate(() => ({
    shift: window.__shift,
    strip: !document.getElementById('review-strip').hidden,
    hasStrip: document.getElementById('hero').classList.contains('has-strip'),
    cards: document.querySelectorAll('#review-strip .review-card').length,
  }));
  await ctx.close();
  return { ...r, errors };
}

(async () => {
  const browser = await chromium.launch();

  for (const [width, height] of [[390, 844], [360, 740], [412, 823], [1366, 800], [1280, 720]]) {
    const r = await load(browser, { width, height });
    check(r.strip && r.cards > 0, `${width}x${height}: the Review strip shows once the Reviews arrive`);
    check(r.shift < 0.01, `${width}x${height}: the page does not jump when they arrive (shift ${r.shift.toFixed(4)})`);
    check(r.errors.length === 0, `${width}x${height}: no page errors ${JSON.stringify(r.errors)}`);
  }

  // No strip after all: the hero gives the space back.
  {
    const r = await load(browser, { width: 390, height: 844, submissions: 500 });
    check(!r.strip && !r.hasStrip, 'Reviews fail to load: no strip and no reserved space');
  }
  {
    const r = await load(browser, { width: 390, height: 844, submissions: FIXTURE.submissions.slice(0, 3) });
    check(!r.strip && !r.hasStrip, 'only 3 Reviews: no strip and no reserved space');
  }

  await browser.close();
  if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
  console.log('all passed');
})();
