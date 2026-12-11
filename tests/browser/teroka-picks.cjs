// Shopee picks in Teroka (docs/specs/shopee-picks.md, What visitors see).
// Cari Model is the browse list; course guidance lives in Tanya.
// - No picks section above the list, on any shop filter.
// - Shopee in the list means Involve Asia picks only: a pick row with an
//   invl.me link and a price checked within 48 hours. A Shopee row without a
//   pickId (the July import's kind) never shows, whatever its link.
// - A pick's list card says "Pilihan pelajar" and, under its buttons, "Kami
//   mungkin terima komisen. Harga anda sama." Lazada cards have neither.
// - Feed photos are often promos, so a pick row shows the placeholder.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const CHECKED = '2026-12-12T00:17:00.000Z';
const PAGE_NOW = Date.parse('2026-12-12T02:17:00.000Z');
const STALE = '2026-12-09T23:00:00.000Z'; // 51h before PAGE_NOW
const row = (pickId, priceRm, checked, url = 'https://invl.me/' + pickId) => ({
  id: 'm-1:' + pickId, shop: 'shopee', pickId, name: 'Laptop ' + pickId + ' 16GB, 512GB', variant: '16GB, 512GB',
  priceRm, priceCheckedAt: checked, url, shopName: 'Kedai ' + pickId, imageHash: 'my-11134207-promo' + pickId,
});
const models = {
  generated_at: CHECKED, shopee_generated_at: CHECKED, lazada_generated_at: CHECKED,
  shopee_picks: { checkedAt: CHECKED, priced: ['a', 'f'], linkOnly: ['h'], missing: ['g'] },
  models: [
    row('a', 2299, CHECKED),
    row('f', 2999, STALE),
    row('z', 1999, CHECKED, 'https://evil.test/z'),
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
  await ctx.route(/shopee\.com|lazada\.com|susercontent|slatic|invl\.me/, (r) => r.abort());
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(models) }));
  await ctx.route(/\/data\/shopee-picks\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(PICKS) }));
  await serveFixtureApi(ctx);
  const asked = [];
  ctx.on('request', (r) => { if (/promo/.test(r.url())) asked.push(r.url()); });
  const p = await ctx.newPage();
  p.asked = asked;
  await p.clock.setFixedTime(PAGE_NOW);
  await p.goto(SITE + (lang === 'en' ? '/en/index.html' : '/index.html') + '#/explore');
  await p.waitForTimeout(500);
  await p.click('#subtab-models');
  await p.waitForTimeout(900);
  return { ctx, p };
}

const grid = (p) => p.$$eval('#model-grid .model-card', (els) => els.map((e) => {
  const kids = [...e.children];
  const actions = e.querySelector('.model-actions');
  const line = e.querySelector('.model-commission');
  return {
    id: e.getAttribute('data-id'),
    href: (e.querySelector('a.model-cta') || {}).href || '',
    tag: (e.querySelector('.model-pick-tag') || {}).textContent || '',
    line: line ? line.textContent : '',
    lineAfterActions: !!(line && actions && kids.indexOf(line) === kids.indexOf(actions) + 1),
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
    check(ids === 'lz-3,m-1:a', `the list: the fresh pick row and Lazada; not the stale, off-host or July-style Shopee row (${ids})`);
    const a = g.find((x) => x.id === 'm-1:a') || {};
    const lz = g.find((x) => x.id === 'lz-3') || {};
    check(a.href === 'https://invl.me/a', `the pick row links through invl.me (${a.href})`);
    check(a.tag === 'Pilihan pelajar' && !lz.tag, `the pick is tagged "Pilihan pelajar", Lazada is not (${a.tag} / ${lz.tag})`);
    check(a.line === 'Kami mungkin terima komisen. Harga anda sama.' && a.lineAfterActions, `the pick card's commission line sits right under its buttons (${a.line}, ${a.lineAfterActions})`);
    check(!lz.line, `no commission line on the Lazada card (${lz.line})`);
    const lines = await p.$$eval('.model-commission, .pick-commission', (els) => els.length);
    check(lines === 1, `one commission line, on the one pick card (${lines})`);

    const thumb = await p.$eval('#model-grid .model-card[data-id="m-1:a"] .model-thumb', (f) => ({
      placeholder: f.classList.contains('is-placeholder'), img: !!f.querySelector('img') })).catch(() => null);
    check(thumb && thumb.placeholder && !thumb.img && p.asked.length === 0, `a pick row shows the placeholder and never loads the feed photo (${JSON.stringify(thumb)}, ${p.asked.length} asked)`);

    // The Shopee filter shows just the picks; Lazada hides them; no section either way.
    for (const [shop, want] of [['shopee', 'm-1:a'], ['lazada', 'lz-3']]) {
      await p.evaluate((s) => app.setShopFilter(s), shop);
      await p.waitForTimeout(200);
      const got = (await grid(p)).map((x) => x.id).join(',');
      const cards = await p.$$eval('.pick-card', (els) => els.length);
      check(got === want && cards === 0, `${shop} filter: ${want} only, no pick cards (${got}, ${cards})`);
    }
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser, { lang: 'en' });
    const a = (await grid(p)).find((x) => x.id === 'm-1:a') || {};
    check(a.tag === 'Student pick' && a.line === 'We may earn a commission. Your price is the same.', `English tag and commission line (${a.tag} / ${a.line})`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser, { width: 390 });
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const a = (await grid(p)).find((x) => x.id === 'm-1:a') || {};
    check(a.lineAfterActions && wide <= 0, `390px: the commission line under the buttons, no sideways scroll (${a.lineAfterActions}, ${wide}px)`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
