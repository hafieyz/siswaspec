// Shopee pick prices on the site (docs/specs/shopee-picks.md, Prices and What
// visitors see). The daily price job writes pick rows into models.json
// (pickId, priceRm, priceCheckedAt, url on invl.me) and shopee_picks.missing.
// - A pick priced within 48 hours: its card shows the price, "Harga disemak
//   12 Dis, 8:17 pagi" (Malaysia time) and "Beli di Shopee", then the
//   commission line. Older than 48 hours: back to "Semak harga di Shopee",
//   no price, and its row leaves the model list.
// - A pick in shopee_picks.missing is hidden.
// - A pick row's invl.me link is a valid shop link in the model list.
// - English: "Price checked 12 Dec, 8:17 am", "Buy on Shopee".
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

// Checked at 00:17 UTC = 08:17 MYT, 12 Dec. The page's clock is set 2h later.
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
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA' },
  ],
};
const P = (id) => ({ id, name: 'Laptop ' + id, variant: '16GB, 512GB', shopId: '1', itemId: '2', modelId: '3', shopName: 'Kedai ' + id,
  courses: ['CS'], why: 'Good ' + id, whyMs: 'Sesuai ' + id, url: 'https://shopee.com.my/product/1/2', deeplink: 'https://invl.me/' + id });
const PICKS = { picks: [P('a'), P('f'), P('g'), P('h')] };

async function open(browser, { lang = 'ms', picks = PICKS } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/railway\.app/, (r) => r.abort());
  await ctx.route(/shopee\.com|lazada\.com|susercontent|slatic|invl\.me/, (r) => r.abort());
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(models) }));
  await ctx.route(/\/data\/shopee-picks\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(picks) }));
  await serveFixtureApi(ctx);
  const asked = [];
  ctx.on('request', (r) => { if (/promo/.test(r.url())) asked.push(r.url()); });
  const p = await ctx.newPage();
  p.asked = asked;
  // Date.now is fixed; timers run as normal.
  await p.clock.setFixedTime(PAGE_NOW);
  await p.goto(SITE + (lang === 'en' ? '/en/index.html' : '/index.html') + '#/explore');
  await p.waitForTimeout(500);
  await p.click('#subtab-models');
  await p.waitForTimeout(900);
  return { ctx, p };
}

const cards = (p) => p.$$eval('#shopee-picks .pick-card', (cs) => cs.map((c) => {
  const a = c.querySelector('a.pick-cta');
  const ch = [...c.children];
  const line = c.querySelector('.pick-commission');
  return {
    id: c.getAttribute('data-id'),
    price: (c.querySelector('.pick-price') || {}).textContent || '',
    checked: (c.querySelector('.pick-checked') || {}).textContent || '',
    cta: a ? a.textContent.trim() : '', href: a ? a.href : '',
    after: !!(a && line && ch.indexOf(line) === ch.indexOf(a) + 1),
  };
}));

(async () => {
  const browser = await chromium.launch();
  {
    const { ctx, p } = await open(browser);
    const cs = await cards(p);
    check(cs.map((c) => c.id).join(',') === 'a,f,h', `the missing pick is hidden (${cs.map((c) => c.id).join(',')})`);
    const a = cs.find((c) => c.id === 'a') || {};
    check(a.price === 'RM 2,299', `a fresh price shows (${a.price})`);
    check(a.checked === 'Harga disemak 12 Dis, 8:17 pagi', `with when it was checked, Malaysia time (${a.checked})`);
    check(a.cta === 'Beli di Shopee' && a.href === 'https://invl.me/a' && a.after, `"Beli di Shopee", then the commission line (${a.cta})`);
    const f = cs.find((c) => c.id === 'f') || {};
    check(!f.price && !f.checked && f.cta === 'Semak harga di Shopee', `a price older than 48h is not shown (${f.price || '-'} / ${f.cta})`);
    const h = cs.find((c) => c.id === 'h') || {};
    check(!h.price && h.cta === 'Semak harga di Shopee', 'a link-only pick has no price');

    const grid = await p.$$eval('#model-grid .model-card', (els) => els.map((e) => ({
      id: e.getAttribute('data-id'), href: (e.querySelector('a.model-cta') || {}).href || '' })));
    const ids = grid.map((g) => g.id).sort().join(',');
    check(ids === 'lz-3,m-1:a', `model list: the fresh pick row and Lazada, not the stale or off-host row (${ids})`);
    const ga = grid.find((g) => g.id === 'm-1:a') || {};
    check(ga.href === 'https://invl.me/a', `the pick row's invl.me link is its shop link (${ga.href})`);

    // Feed photos are often promos (a free bag, an RTX 4060 banner on an
    // RTX 2050 laptop), so a pick row never shows one.
    const thumb = await p.$eval('#model-grid .model-card[data-id="m-1:a"] .model-thumb', (f) => ({
      placeholder: f.classList.contains('is-placeholder'), img: !!f.querySelector('img') })).catch(() => null);
    check(thumb && thumb.placeholder && !thumb.img && p.asked.length === 0, `a pick row in the list shows the placeholder and never loads the feed photo (${JSON.stringify(thumb)}, ${p.asked.length} asked)`);
    const tags = await p.$$eval('#model-grid .model-card', (els) => els.map((e) => [e.getAttribute('data-id'), (e.querySelector('.model-pick-tag') || {}).textContent || '']));
    check(JSON.stringify(tags.filter((t) => t[1])) === JSON.stringify([['m-1:a', 'Pilihan pelajar']]), `the pick's list copy is tagged "Pilihan pelajar", Lazada is not (${JSON.stringify(tags)})`);

    const intro = await p.$eval('#shopee-picks .picks-intro', (e) => e.textContent).catch(() => '');
    check(intro === 'Dipilih ikut kesesuaian kursus. Harga disemak setiap hari dari Shopee.', `intro says prices are checked daily (${intro})`);
    const more = await p.$$eval('#shopee-picks .picks-more', (b) => b.length);
    check(more === 0, `three picks or fewer: no "see all" button (${more})`);
    await ctx.close();
  }
  {
    const many = { picks: ['a', 'h', 'k', 'l', 'n'].map(P) };
    const { ctx, p } = await open(browser, { picks: many });
    let cs = await cards(p);
    const btn = await p.$eval('#shopee-picks button.picks-more', (b) => ({ text: b.textContent.trim(), h: b.getBoundingClientRect().height, exp: b.getAttribute('aria-expanded') })).catch(() => null);
    check(cs.map((c) => c.id).join(',') === 'a,h,k', `five picks: the first three show (${cs.map((c) => c.id).join(',')})`);
    check(btn && btn.text === 'Lihat semua 5 pilihan' && btn.h >= 44 && btn.exp === 'false', `with "Lihat semua 5 pilihan" (${JSON.stringify(btn)})`);
    await p.click('#shopee-picks button.picks-more');
    await p.waitForTimeout(200);
    cs = await cards(p);
    const after = await p.evaluate(() => ({ btn: document.querySelectorAll('#shopee-picks .picks-more').length,
      focus: document.activeElement && document.activeElement.closest('.pick-card') ? document.activeElement.closest('.pick-card').getAttribute('data-id') : null }));
    check(cs.length === 5 && after.btn === 0, `after the click all five show and the button is gone (${cs.length}, ${after.btn})`);
    check(after.focus === 'l', `focus moves to the first newly shown pick (${after.focus})`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser, { lang: 'en' });
    const a = (await cards(p)).find((c) => c.id === 'a') || {};
    check(a.checked === 'Price checked 12 Dec, 8:17 am' && a.cta === 'Buy on Shopee', `English (${a.checked} / ${a.cta})`);
    const tag = await p.$eval('#model-grid .model-card[data-id="m-1:a"] .model-pick-tag', (e) => e.textContent).catch(() => '');
    const intro = await p.$eval('#shopee-picks .picks-intro', (e) => e.textContent).catch(() => '');
    check(tag === 'Student pick' && intro === 'Chosen for course fit. Prices checked daily from Shopee.', `English tag and intro (${tag} / ${intro})`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
