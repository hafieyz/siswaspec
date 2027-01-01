// Shopee in Teroka (docs/specs/shopee-picks.md, What visitors see; Whole feed).
// Cari Model is the browse list; course guidance lives in Tanya.
// - No picks section above the list, on any shop filter.
// - Shopee in the list is the whole Involve Asia feed: any Shopee row, pick
//   or not, with an invl.me link and a price checked within 48 hours. A row
//   with a plain shopee.com.my link (the July import's kind) never shows.
// - "Dari RM X" when the row's price is a from-price (priceFrom); a used
//   laptop says "Terpakai" by its price.
// - No "Pilihan pelajar" tag and no commission line on any card (removed
//   11 Dec): a pick card reads like any other card.
// - Photos: the price job writes a pick's imageHash only once the owner has
//   approved that exact photo, so a pick row with one shows it; without one,
//   the placeholder.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const CHECKED = '2026-12-12T00:17:00.000Z';
const PAGE_NOW = Date.parse('2026-12-12T02:17:00.000Z');
const STALE = '2026-12-09T23:00:00.000Z'; // 51h before PAGE_NOW
const row = (pickId, priceRm, checked, url = 'https://invl.me/' + pickId, extra = {}) => ({
  id: 'm-1:' + pickId, shop: 'shopee', pickId, name: 'Laptop ' + pickId + ' 16GB, 512GB', variant: '16GB, 512GB',
  priceRm, priceCheckedAt: checked, url, shopName: 'Kedai ' + pickId, ...extra,
});
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAQUBAf8z1zUAAAAASUVORK5CYII=', 'base64');
const models = {
  generated_at: CHECKED, shopee_generated_at: CHECKED, lazada_generated_at: CHECKED,
  image_base: 'https://down-my.img.susercontent.com/file/',
  shopee_picks: { checkedAt: CHECKED, priced: ['a', 'f'], linkOnly: ['h'], missing: ['g'] },
  models: [
    row('a', 2299, CHECKED, undefined, { imageHash: 'my-11134207-approveda' }),
    row('b', 2499, CHECKED),
    row('f', 2999, STALE),
    row('z', 1999, CHECKED, 'https://evil.test/z'),
    // Whole-feed rows: no pickId.
    { id: 'm-5:n', shop: 'shopee', name: 'USED Avita Pura 14', priceRm: 1250, priceFrom: true, used: true, priceCheckedAt: CHECKED,
      url: 'https://invl.me/n', shopName: 'UncleJeff' },
    { id: 'm-5:s', shop: 'shopee', name: 'Stale feed laptop', priceRm: 2100, priceCheckedAt: STALE, url: 'https://invl.me/s' },
    // A July-style row: Shopee, no pickId, a plain shopee.com.my link.
    { id: 'm-9:9', shop: 'shopee', name: 'Old July laptop', priceRm: 1500, url: 'https://shopee.com.my/product/9/9' },
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA' },
  ],
};
const P = (id) => ({ id, name: 'Laptop ' + id, variant: '16GB, 512GB', shopId: '1', itemId: '2', modelId: '3', shopName: 'Kedai ' + id,
  courses: ['CS'], why: 'Good ' + id, whyMs: 'Sesuai ' + id, url: 'https://shopee.com.my/product/1/2', deeplink: 'https://invl.me/' + id });
const PICKS = { picks: [P('a'), P('f'), P('g'), P('h')] };

async function open(browser, { lang = 'ms', width = 1280 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.route(/railway\.app/, (r) => r.abort());
  await ctx.route(/susercontent/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route(/shopee\.com|lazada\.com|slatic|invl\.me/, (r) => r.abort());
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(models) }));
  await ctx.route(/\/data\/shopee-picks\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PICKS) }));
  await serveFixtureApi(ctx);
  const asked = [];
  ctx.on('request', (r) => { if (/susercontent/.test(r.url())) asked.push(r.url()); });
  const p = await ctx.newPage();
  p.asked = asked;
  await p.clock.setFixedTime(PAGE_NOW);
  await p.goto(SITE + (lang === 'en' ? '/en/index.html' : '/index.html') + '#/explore');
  await p.waitForTimeout(500);
  await p.evaluate(() => app.switchTab('explore', 'models'));
  await p.waitForTimeout(900);
  return { ctx, p };
}

const grid = (p) => p.$$eval('#model-grid .model-card', (els) => els.map((e) => {
  return {
    id: e.getAttribute('data-id'),
    href: (e.querySelector('a.model-cta') || {}).href || '',
    tag: (e.querySelector('.model-pick-tag') || {}).textContent || '',
    price: ((e.querySelector('.model-price') || {}).textContent || '').replace(/\s+/g, ' ').trim(),
    text: e.innerText,
  };
}));

(async () => {
  const browser = await chromium.launch();
  {
    const { ctx, p } = await open(browser);
    const section = await p.evaluate(() => ({ sec: !!document.getElementById('shopee-picks'), all: document.querySelectorAll('.pick-card').length }));
    check(!section.sec && section.all === 0, `no picks section and no pick cards in Teroka (${JSON.stringify(section)})`);

    const g = await grid(p);
    const ids = g.map((x) => x.id).sort().join(',');
    check(ids === 'lz-3,m-1:a,m-1:b,m-5:n', `the list: the fresh Shopee rows, pick or not, and Lazada; not the stale, off-host or July-style rows (${ids})`);
    const n = g.find((x) => x.id === 'm-5:n') || {};
    check(n.price === 'Dari RM 1,250 Terpakai', `a feed row: "Dari" price and "Terpakai" (${n.price})`);
    check(((g.find((x) => x.id === 'm-1:a') || {}).price) === 'RM 2,299', `one price: no "Dari", not used (${(g.find((x) => x.id === 'm-1:a') || {}).price})`);
    const a = g.find((x) => x.id === 'm-1:a') || {};
    const lz = g.find((x) => x.id === 'lz-3') || {};
    check(a.href === 'https://invl.me/a', `the pick row links through invl.me (${a.href})`);
    const tags = await p.$$eval('.model-pick-tag', (els) => els.length);
    check(!a.tag && !lz.tag && tags === 0, `no "Pilihan pelajar" tag on any card (${a.tag} / ${tags})`);
    const said = g.map((x) => x.text).join('\n');
    check(!/komisen|commission|afiliat|affiliat/i.test(said), `no commission or affiliate words on any card`);

    const thumb = (id) => p.$eval(`#model-grid .model-card[data-id="${id}"] .model-thumb`, (f) => ({
      placeholder: f.classList.contains('is-placeholder'), img: (f.querySelector('img') || {}).src || '' })).catch(() => null);
    const ta = await thumb('m-1:a'), tb = await thumb('m-1:b');
    check(ta && !ta.placeholder && /my-11134207-approveda/.test(ta.img), `a pick with an approved photo shows it (${JSON.stringify(ta)})`);
    check(tb && tb.placeholder && !tb.img, `a pick with no approved photo shows the placeholder (${JSON.stringify(tb)})`);
    check(p.asked.every((u) => /approveda/.test(u)), `no other Shopee photo is requested (${p.asked.join(', ')})`);

    // The Shopee filter shows just the picks; Lazada hides them; no section either way.
    for (const [shop, want] of [['shopee', 'm-1:a,m-1:b,m-5:n'], ['lazada', 'lz-3']]) {
      await p.evaluate((s) => app.setShopFilter(s), shop);
      await p.waitForTimeout(200);
      const got = (await grid(p)).map((x) => x.id).sort().join(',');
      const cards = await p.$$eval('.pick-card', (els) => els.length);
      check(got === want && cards === 0, `${shop} filter: ${want} only, no pick cards (${got}, ${cards})`);
    }
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser, { lang: 'en' });
    const a = (await grid(p)).find((x) => x.id === 'm-1:a') || {};
    check(a.id && !a.tag && !/commission|affiliat/i.test(a.text), `English: no tag, no commission line (${a.tag} / ${a.text})`);
    const n = (await grid(p)).find((x) => x.id === 'm-5:n') || {};
    check(n.price === 'From RM 1,250 Used', `English: "From" and "Used" (${n.price})`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser, { width: 390 });
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(wide <= 0, `390px: no sideways scroll (${wide}px)`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
