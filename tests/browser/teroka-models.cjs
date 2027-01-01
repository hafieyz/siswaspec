// Mobile round PR 5: Teroka Model rows on phones are compact (72px photo,
// clean name, price · rating · sold, shop, "Shopee" + icon), clean names load only
// when the Model tab first opens, and a broken photo leaves a placeholder.
const { chromium } = require('playwright');
const { serveFreshModels } = require('../fixtures/fresh-models.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const fs = require('fs');
const path = require('path');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAQUBAf8z1zUAAAAASUVORK5CYII=', 'base64');
const models = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/models.json'), 'utf8')).models;
const specs = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/model-specs.json'), 'utf8')).specs;

async function load(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 780 } });
  await serveFreshModels(ctx);
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/event') ? r.fulfill({ status: 204 }) : r.abort());
  await ctx.route(/shopee\.com/, (r) => r.abort());
  // Every photo loads except the cheapest listing's, to see the placeholder.
  const cheapest = models.filter((m) => typeof m.priceRm === 'number').sort((a, b) => a.priceRm - b.priceRm)[0];
  await ctx.route(/susercontent/, (r) => r.request().url().includes(cheapest.imageHash) ? r.fulfill({ status: 404 }) : r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  const requested = [];
  p.on('request', (r) => requested.push(r.url()));
  await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(800);
  return { ctx, p, requested, cheapest };
}

(async () => {
  const browser = await chromium.launch();
  const { ctx, p, requested, cheapest } = await load(browser, 360);
  check(!requested.some((u) => u.includes('model-specs.json')), 'clean names are not downloaded until the Model tab opens');
  await p.evaluate(() => app.switchTab('explore', 'models'));
  await p.waitForSelector('#model-grid .model-card'); await p.waitForTimeout(800);
  check(requested.filter((u) => u.includes('model-specs.json')).length === 1, 'opening the Model tab downloads them once');
  await p.evaluate(() => app.switchTab('explore', 'reviews')); await p.evaluate(() => app.switchTab('explore', 'models')); await p.waitForTimeout(300);
  check(requested.filter((u) => u.includes('model-specs.json')).length === 1, 'reopening the tab does not download them again');

  const rows = await p.$$eval('#model-grid .model-card', (els) => els.slice(0, 12).map((e) => ({
    name: e.querySelector('h2').textContent, title: e.querySelector('h2').title, h: e.getBoundingClientRect().height,
    spec: !!e.querySelector('.model-spec'), thumb: !!e.querySelector('.model-thumb'), placeholder: !!e.querySelector('.model-thumb.is-placeholder'),
    thumbW: e.querySelector('.model-thumb') ? Math.round(e.querySelector('.model-thumb').getBoundingClientRect().width) : 0,
    // The shop button on phones: the shop's name and an icon ("Lihat di" hidden).
    cue: !!e.querySelector('.model-cta') && getComputedStyle(e.querySelector('.model-cta')).display !== 'none' && getComputedStyle(e.querySelector('.model-cta .cta-long')).display === 'none' ? e.querySelector('.model-cta').innerText.trim() : '',
    nameLines: Math.round(e.querySelector('h2').getBoundingClientRect().height / parseFloat(getComputedStyle(e.querySelector('h2')).lineHeight)),
  })));
  // Map each shown row back to its listing (sorted by price, cheapest first).
  const sorted = models.slice().sort((a, b) => (a.priceRm ?? Infinity) - (b.priceRm ?? Infinity)).slice(0, 12);
  const named = sorted.map((m, i) => ({ m, row: rows[i], dn: specs[m.id] && specs[m.id].displayName }));
  check(named.filter((x) => x.dn).every((x) => x.row.name === x.dn), `rows use the clean name where there is one (${named.filter((x) => x.dn).length} of 12)`);
  check(named.filter((x) => x.dn).every((x) => x.row.title === (x.m.name === x.dn ? '' : x.m.name)), 'the full Shopee title is kept as the tooltip, unless the row already says it all');
  check(named.filter((x) => x.dn).every((x) => !x.row.spec), 'no spec note on rows with a clean name');
  check(rows.every((r) => r.thumb && r.thumbW >= 64 && r.thumbW <= 80), 'every row has a ~72px photo slot');
  check(rows[0].placeholder && named[0].m.id === cheapest.id, 'a broken photo leaves a placeholder in its slot');
  check(rows.every((r) => r.nameLines <= 2), 'names are at most 2 lines');
  // Each row's button names its own shop: "Shopee" or "Lazada".
  check(named.every((x) => x.row.cue === (x.m.shop === 'lazada' ? 'Lazada' : 'Shopee')), `each row shows its shop's name as the cue (${rows.map((r) => r.cue).join(', ')})`);
  const perScreen = 780 / (rows.reduce((a, r) => a + r.h, 0) / rows.length);
  check(perScreen >= 3.5, `about 4 rows per screen (${perScreen.toFixed(1)})`);

  // Search still matches the raw Shopee title.
  const word = (named.find((x) => x.dn && !x.m.name.toLowerCase().includes(x.dn.toLowerCase())) || named[1]).m.name.split(/\s+/).find((w) => w.length > 5);
  await p.fill('#model-search', word); await p.waitForTimeout(400);
  check(await p.$$eval('#model-grid .model-card', (e) => e.length) > 0, `search still matches words from the raw title ("${word}")`);
  // Leaving the box must not draw the list again: that loses the tap that left it.
  check(await p.evaluate(() => {
    const row = document.querySelector('#model-list > *, #models-list > *, .model-card');
    document.getElementById('model-search').dispatchEvent(new Event('change', { bubbles: true }));
    return !!row && row.isConnected;
  }), 'the first tap after typing a search is not lost');
  await p.fill('#model-search', ''); await p.waitForTimeout(300);

  // A keyboard user on a card stays on it when the grid rebuilds (the clean
  // names arriving after the first render do exactly this).
  await p.focus('#model-grid .model-card a.model-cta >> nth=2');
  const cardId = () => p.evaluate(() => { const a = document.activeElement; return a && a.closest('.model-card') && a.classList.contains('model-cta') ? a.closest('.model-card').getAttribute('data-id') : null; });
  const before = await cardId();
  await p.evaluate(() => app.renderModels()); await p.waitForTimeout(100);
  check(await cardId() === before && before, 'focus stays on the same card when the grid rebuilds');

  // "Nama Model" sorts by the name you see, not the hidden Shopee title.
  await p.selectOption('#model-sort', 'name'); await p.waitForTimeout(300);
  const names = await p.$$eval('#model-grid .model-card h2', (els) => els.map((e) => e.textContent));
  check(names.every((n, i) => i === 0 || names[i - 1].localeCompare(n) <= 0), 'Nama Model sort follows the shown names');
  await p.selectOption('#model-sort', 'price-asc'); await p.waitForTimeout(300);

  // A row click counts and opens Shopee.
  const beacons = [];
  await ctx.route(/railway\.app\/event/, (r) => { beacons.push(r.request().postData()); r.fulfill({ status: 204 }); });
  const [popup] = await Promise.all([ctx.waitForEvent('page', { timeout: 3000 }).catch(() => null), p.click('#model-grid .model-card a.model-cta >> nth=1')]);
  await p.waitForTimeout(300);
  check(!!popup && beacons.some((b) => /listing_shopee_click/.test(b)), 'tapping a row counts listing_shopee_click and opens Shopee');
  check(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'no sideways scroll');
  await ctx.close();

  // If the clean names fail to load, the next Model-tab visit tries again.
  {
    const r = await load(browser, 360);
    let n = 0;
    await r.ctx.route(/model-specs\.json/, (rt) => (++n === 1 ? rt.fulfill({ status: 500, body: 'x' }) : rt.continue()));
    await r.p.evaluate(() => app.switchTab('explore', 'models')); await r.p.waitForTimeout(600);
    await r.p.evaluate(() => app.switchTab('explore', 'reviews')); await r.p.evaluate(() => app.switchTab('explore', 'models')); await r.p.waitForTimeout(800);
    check(n === 2 && await r.p.evaluate(() => Object.keys(app.state.modelDisplayNames || {}).length > 0), 'a failed clean-name download is retried on the next visit');
    await r.ctx.close();
  }

  // Desktop: grid of cards with the big button, clean names too.
  const d = await load(browser, 1366);
  await d.p.evaluate(() => app.switchTab('explore', 'models')); await d.p.waitForSelector('#model-grid .model-card'); await d.p.waitForTimeout(800);
  const dk = await d.p.$eval('#model-grid .model-card-link', (e) => ({ cta: e.querySelector('.model-cta').innerText.trim() === 'Lihat di Shopee', cue: !e.querySelector('.model-cta svg') && !!e.querySelector('.model-cta img.shop-icon[src$="/assets/icons/shopee.png"]') }));
  check(dk.cta && dk.cue, 'desktop: cards keep "Lihat di Shopee", with the Shopee logo and no line icon');
  await d.ctx.close();
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
