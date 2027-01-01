// A shop whose prices are more than 60 days old is hidden from Cari Model, so
// students never compare against a stale price (owner's decision, 2026-12-05:
// the Shopee data stopped on 30 Jul and cannot be refreshed). It comes back by
// itself once that shop's data is fresh again. The advisor applies the same
// limit to Quick Match and the AI (siswaspec-advisor, LISTING_MAX_AGE_DAYS).
const { chromium } = require('playwright');
const { pickRow } = require('../fixtures/pick-row.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();

const ROWS = [
  pickRow({ id: 'm-1:1', name: 'ASUS Vivobook 14 Shopee', priceRm: 2100, ratingStar: 4.8, sold: 120 }),
  pickRow({ id: 'm-2:2', name: 'Acer Aspire 5 Shopee', priceRm: 2200 }),
  { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3 Lazada', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA' },
  { id: 'lz-4', shop: 'lazada', name: 'HP 15 Laptop Lazada', priceRm: 2400, url: 'https://s.lazada.com.my/s.BBB' },
];
const doc = (shopeeDays, lazadaDays) => ({
  generated_at: ago(shopeeDays), shopee_generated_at: ago(shopeeDays), lazada_generated_at: ago(lazadaDays),
  source: 'Shopee Affiliate Product Offer API (offer/product/list)', models: ROWS,
});

async function open(browser, data) {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  await ctx.route(/railway\.app/, (r) => (r.request().url().endsWith('/event') ? r.fulfill({ status: 204 }) : r.abort()));
  await ctx.route(/shopee|susercontent|lazada|slatic|openstreetmap/, (r) => r.abort());
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) }));
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(500);
  await p.evaluate(() => app.switchTab('explore', 'models')); await p.waitForTimeout(900);
  const s = await p.evaluate(() => ({
    names: [...document.querySelectorAll('#model-grid .model-card h2')].map((e) => e.textContent),
    grid: document.getElementById('model-grid').textContent.replace(/\s+/g, ' ').trim(),
    filter: (() => { const f = document.querySelector('.shop-filter'); return !!f && f.offsetParent !== null; })(),
    fresh: document.getElementById('model-freshness').textContent,
    attrib: document.getElementById('model-attrib').textContent,
  }));
  return { ctx, p, s, errors };
}

(async () => {
  const browser = await chromium.launch();

  // Shopee 128 days old, Lazada today: Lazada only.
  {
    const { ctx, s, errors } = await open(browser, doc(128, 0));
    check(s.names.length === 2 && s.names.every((n) => /Lazada/.test(n)), `old Shopee is hidden, Lazada shown (${s.names.join(' | ')})`);
    check(!s.filter, 'the Semua / Shopee / Lazada filter is hidden when one shop is left');
    check(/Harga diambil hari ini/.test(s.fresh) && !/Shopee diambil/.test(s.fresh), `the price date is Lazada's ("${s.fresh}")`);
    check(/Senarai Shopee disembunyikan kerana harganya lebih 60 hari/.test(s.fresh), 'it says why Shopee is missing');
    check(!/Shopee Affiliate/.test(s.attrib), `the footnote no longer names the Shopee source ("${s.attrib}")`);
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }
  // Both fresh enough: both shown, filter back.
  {
    const { ctx, s } = await open(browser, doc(20, 0));
    check(s.names.length === 4, `inside 60 days both shops are listed (${s.names.length})`);
    check(s.filter, 'the shop filter shows when both shops are listed');
    check(!/disembunyikan/.test(s.fresh), 'no hidden-shop note');
    await ctx.close();
  }
  // Exactly the other way round: old Lazada is hidden too.
  {
    const { ctx, s } = await open(browser, doc(1, 61));
    check(s.names.length === 2 && s.names.every((n) => /Shopee/.test(n)), `old Lazada is hidden the same way (${s.names.join(' | ')})`);
    check(/Senarai Lazada disembunyikan/.test(s.fresh), 'it says why Lazada is missing');
    await ctx.close();
  }
  // Both old: an honest empty state, not stale prices.
  {
    const { ctx, s } = await open(browser, doc(90, 90));
    check(s.names.length === 0 && /Tiada senarai dengan harga terkini/.test(s.grid), `both old: no cards, and it says why ("${s.grid.slice(0, 90)}")`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
