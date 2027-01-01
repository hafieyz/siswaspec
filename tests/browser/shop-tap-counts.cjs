// Admin overview: a shop tap carries the laptop id (never anything else) so the
// advisor can count taps per laptop per day. Picks count as pick_shopee_click.
// The link must still open: counting never delays or blocks it.
const { chromium } = require('playwright');
const { pickRow } = require('../fixtures/pick-row.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const LONG = 'x'.repeat(61);

const fixture = {
  generated_at: new Date().toISOString(),
  shopee_generated_at: new Date().toISOString(),
  lazada_generated_at: new Date().toISOString(),
  models: [
    pickRow({ id: 'm-1:1', name: 'ASUS Vivobook 14 Shopee', priceRm: 2100, ratingStar: 4.8, sold: 120, shopName: 'ASUS Store' }),
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3 Lazada', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', shopName: 'Lenovo Official' },
    { id: LONG, shop: 'lazada', name: 'HP Long Id Lazada', priceRm: 2400, url: 'https://s.lazada.com.my/s.BBB', shopName: 'HP' },
  ],
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  // Capture every beacon body before the page's own scripts run.
  await ctx.addInitScript(() => {
    window.__beacons = [];
    const orig = navigator.sendBeacon ? navigator.sendBeacon.bind(navigator) : null;
    navigator.sendBeacon = (url, data) => {
      try { window.__beacons.push(JSON.parse(String(data))); } catch (e) { /* ignore */ }
      return orig ? orig(url, data) : true;
    };
  });
  await ctx.route(/railway\.app/, (r) => (r.request().url().endsWith('/event') ? r.fulfill({ status: 204 }) : r.abort()));
  await ctx.route(/shopee\.com|lazada\.com|invl\.me/, (r) => r.abort());
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const beacons = () => p.evaluate(() => window.__beacons.slice());
  const last = async () => { const b = await beacons(); return b[b.length - 1] || null; };

  await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(600);
  await p.evaluate(() => app.switchTab('explore', 'models'));
  await p.waitForSelector('#model-grid .model-card'); await p.waitForTimeout(800);

  // A Lazada browse card.
  const lzHref = await p.getAttribute('#model-grid .model-card:has-text("Lenovo IdeaPad Slim 3") a.model-cta', 'href');
  const [popup] = await Promise.all([
    p.waitForEvent('popup', { timeout: 3000 }).catch(() => null),
    p.click('#model-grid .model-card:has-text("Lenovo IdeaPad Slim 3") a.model-cta'),
  ]);
  await p.waitForTimeout(300);
  let b = await last();
  check(b && b.name === 'listing_lazada_click' && b.laptop === 'lz-3', `Lazada tap sends name + laptop id (${JSON.stringify(b)})`);
  check(b && typeof b.phone === 'boolean', 'the phone flag is still sent');
  check(!!popup, 'the Lazada link still opens a new tab');
  check(lzHref === 'https://s.lazada.com.my/s.AAA', 'its href is unchanged');
  if (popup) await popup.close();

  // A browse row with a pickId.
  const [popup2] = await Promise.all([
    p.waitForEvent('popup', { timeout: 3000 }).catch(() => null),
    p.click('#model-grid .model-card:has-text("ASUS Vivobook 14") a.model-cta'),
  ]);
  await p.waitForTimeout(300);
  b = await last();
  check(b && b.name === 'pick_shopee_click' && b.laptop === 'm-1:1', `a pick row sends pick_shopee_click + laptop (${JSON.stringify(b)})`);
  check(!!popup2, 'the pick link still opens a new tab');
  if (popup2) await popup2.close();

  // 61-character id: counted, but no laptop key.
  await p.click('#model-grid .model-card:has-text("HP Long Id") a.model-cta'); await p.waitForTimeout(300);
  b = await last();
  check(b && b.name === 'listing_lazada_click' && !('laptop' in b), `a 61-character id sends no laptop key (${JSON.stringify(b)})`);

  // Tanya card and Quick Match card.
  const card = { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3 Lazada', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', score: 80, scoreParts: { headroom: 30, value: 20, shopee: 10, reviews: 20 } };
  await p.evaluate((a) => {
    const box = advisor.buildCards({ listings: [a], pricesAsOf: '2026-12-20T01:00:00Z' });
    box.id = 'test-cards'; document.body.prepend(box);
  }, card);
  await p.click('#test-cards .ai-card:first-child .ai-card-head'); await p.waitForTimeout(300);
  b = await last();
  check(b && b.name === 'card_lazada_click' && b.laptop === 'lz-3', `a Tanya card head sends card_* + laptop (${JSON.stringify(b)})`);
  await p.evaluate((a) => { document.getElementById('test-cards').remove(); app.renderQmSpecs({ listings: [a], pricesAsOf: '2026-12-20' }, 'engineering', 3000); }, card);
  await p.evaluate(() => document.querySelector('#qm-results-grid .ai-card-head').click()); await p.waitForTimeout(300);
  b = await last();
  check(b && b.name === 'quickmatch_lazada_click' && b.laptop === 'lz-3', `a Quick Match card head sends quickmatch_* + laptop (${JSON.stringify(b)})`);

  // track() with no laptop, or a bad one, sends none.
  const bodies = await p.evaluate(() => {
    window.__beacons.length = 0;
    advisor.track('hero_prompt'); advisor.track('x', ''); advisor.track('x', 'a'.repeat(60)); advisor.track('x', 'a'.repeat(61)); advisor.track('x', 5);
    return window.__beacons.slice();
  });
  check(!('laptop' in bodies[0]) && !('laptop' in bodies[1]) && bodies[2].laptop === 'a'.repeat(60) && !('laptop' in bodies[3]) && !('laptop' in bodies[4]),
    `track() adds laptop only for a 1 to 60 character string (${JSON.stringify(bodies.map((x) => 'laptop' in x))})`);

  await browser.close();
  if (failures.length) { console.log('\n' + failures.length + ' failure(s)'); process.exit(1); }
  console.log('\nall passed');
})().catch((e) => { console.error(e); process.exit(1); });
