// Shopee picks in Teroka (docs/specs/shopee-picks.md, Delivery 2).
// - "Pilihan pelajar di Shopee" above the model list, built from
//   data/shopee-picks.json. Only picks whose deeplink is https on invl.me show;
//   a null, http or lookalike link hides that pick, and no picks hides the
//   whole section.
// - Each card: name, variant, course groups, why, shop, "Semak harga di
//   Shopee" (no price in phase 1), then the commission line right under it.
// - The link opens in a new tab with rel sponsored nofollow noopener.
// - The Lazada shop filter hides the section; the English page says it in
//   English, including the why.
// - Text from the file is text, never HTML. Phones: 44px button, no sideways
//   scroll at 320px.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const models = {
  generated_at: new Date().toISOString(), shopee_generated_at: new Date().toISOString(), lazada_generated_at: new Date().toISOString(),
  models: [
    { id: 'm-1:1', shop: 'shopee', name: 'ASUS Vivobook 14', priceRm: 2100, url: 'https://shopee.com.my/a' },
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA' },
  ],
};
const P = (id, deeplink, extra = {}) => ({
  id, name: 'Laptop ' + id, variant: '16GB, 512GB SSD', shopId: '1', itemId: '2', modelId: '3', shopName: 'Kedai Rasmi ' + id,
  courses: ['CS', 'Business-Humanities'], why: 'Good for coding.', whyMs: 'Sesuai untuk pengaturcaraan.',
  url: 'https://shopee.com.my/product/1/2', deeplink, ...extra,
});
const PICKS = {
  note: 'n', updated: '2026-12-11',
  picks: [
    P('a', 'https://invl.me/abc'),
    P('b', null),
    P('c', 'http://invl.me/plain'),
    P('d', 'https://invl.me.evil.test/x'),
    P('e', 'javascript:alert(1)'),
    P('f', 'https://invl.me/def', { name: '<img src=x onerror=window.__pwned=1>Evil', whyMs: '<b>tebal</b>' }),
  ],
};

async function open(browser, { width = 1280, lang = 'ms', picks = PICKS } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.route(/railway\.app/, (r) => r.abort());
  await ctx.route(/shopee\.com|lazada\.com|susercontent|slatic|invl\.me/, (r) => r.abort());
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(models) }));
  await ctx.route(/\/data\/shopee-picks\.json/, (r) => (picks === 404
    ? r.fulfill({ status: 404, body: 'nope' })
    : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(picks) })));
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  await p.goto(SITE + (lang === 'en' ? '/en/index.html' : '/index.html') + '#/explore');
  await p.waitForTimeout(500);
  await p.click('#subtab-models');
  await p.waitForTimeout(800);
  return { ctx, p };
}

const cards = (p) => p.$$eval('#shopee-picks .pick-card', (cs) => cs.map((c) => {
  const a = c.querySelector('a.pick-cta');
  const kids = [...c.children];
  const line = c.querySelector('.pick-commission');
  return {
    name: (c.querySelector('.pick-name') || {}).textContent || '',
    variant: (c.querySelector('.pick-variant') || {}).textContent || '',
    courses: [...c.querySelectorAll('.pick-courses li')].map((li) => li.textContent.trim()),
    why: (c.querySelector('.pick-why') || {}).textContent || '',
    shop: (c.querySelector('.pick-shop') || {}).textContent || '',
    cta: a ? a.textContent.trim() : '', href: a ? a.href : '', target: a ? a.target : '', rel: a ? a.rel : '',
    line: line ? line.textContent.trim() : '',
    lineRightAfterCta: !!(a && line && kids.indexOf(line) === kids.indexOf(a) + 1),
    price: /RM\s?\d/.test(c.textContent),
  };
}));

(async () => {
  const browser = await chromium.launch();
  {
    const { ctx, p } = await open(browser);
    const sec = await p.$eval('#shopee-picks', (s) => ({ hidden: s.classList.contains('hidden') || s.offsetParent === null, title: (s.querySelector('h2') || {}).textContent || '' })).catch(() => null);
    check(sec && !sec.hidden, 'the picks section shows on Teroka → model list');
    check(sec && /Pilihan pelajar di Shopee/.test(sec.title), `heading says "Pilihan pelajar di Shopee" (${sec && sec.title})`);
    const order = await p.evaluate(() => {
      const s = document.getElementById('shopee-picks'); const g = document.getElementById('model-grid');
      return !!(s && g && (s.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    check(order, 'the picks sit above the model list');

    const cs = await cards(p);
    check(cs.length === 2, `only picks with an https invl.me link show (${cs.length}: ${cs.map((c) => c.href).join(', ')})`);
    const a = cs[0] || {};
    check(a.name === 'Laptop a' && a.variant === '16GB, 512GB SSD', `card names the laptop and its variant (${a.name} / ${a.variant})`);
    check(a.courses.join('|') === 'Sains Komputer|Perniagaan & Kemanusiaan' || (a.courses.length === 2 && a.courses[0] === 'Sains Komputer'), `course groups in Malay (${a.courses.join(', ')})`);
    check(a.why === 'Sesuai untuk pengaturcaraan.', `the Malay why (${a.why})`);
    check(/Kedai Rasmi a/.test(a.shop), `the shop name (${a.shop})`);
    check(a.cta === 'Semak harga di Shopee', `button says "Semak harga di Shopee" (${a.cta})`);
    check(a.href === 'https://invl.me/abc', `button goes to the deeplink (${a.href})`);
    check(a.target === '_blank' && /sponsored/.test(a.rel) && /nofollow/.test(a.rel) && /noopener/.test(a.rel), `new tab, rel sponsored nofollow noopener (${a.rel})`);
    check(a.line === 'Kami mungkin terima komisen. Harga anda sama.', `commission line (${a.line})`);
    check(cs.every((c) => c.lineRightAfterCta), 'the commission line sits right under the Shopee button on every card');
    check(cs.every((c) => !c.price), 'no price on a pick in phase 1');

    const lines = await p.$$eval('.pick-commission', (ls) => ls.length);
    check(lines === cs.length, `one commission line per card and nowhere else (${lines})`);
    const evil = cs[1] || {};
    const pwned = await p.evaluate(() => window.__pwned === 1 || !!document.querySelector('#shopee-picks img, #shopee-picks b'));
    check(!pwned && /<img/.test(evil.name) && evil.why === '<b>tebal</b>', 'text from the file stays text, never HTML');

    await p.click('.shop-chip[data-arg="lazada"]');
    await p.waitForTimeout(200);
    const hiddenLz = await p.$eval('#shopee-picks', (s) => s.classList.contains('hidden') || s.offsetParent === null);
    check(hiddenLz, 'the Lazada filter hides the Shopee picks');
    await p.click('.shop-chip[data-arg="shopee"]');
    await p.waitForTimeout(200);
    const shownSp = await p.$eval('#shopee-picks', (s) => !s.classList.contains('hidden') && s.offsetParent !== null);
    check(shownSp, 'the Shopee filter shows them');
    await ctx.close();
  }
  for (const [what, picks] of [['no picks with a link', { picks: [P('b', null)] }], ['the picks file missing', 404]]) {
    const { ctx, p } = await open(browser, { picks });
    const hidden = await p.$eval('#shopee-picks', (s) => s.classList.contains('hidden') || s.offsetParent === null).catch(() => true);
    const grid = await p.$$eval('#model-grid .model-card', (c) => c.length);
    check(hidden && grid === 2, `${what}: no picks section, the model list still shows (${grid})`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser, { lang: 'en' });
    const title = await p.$eval('#shopee-picks h2', (h) => h.textContent).catch(() => '');
    const a = (await cards(p))[0] || {};
    check(/Student picks on Shopee/.test(title), `English heading (${title})`);
    check(a.cta === 'Check the price on Shopee' && a.why === 'Good for coding.' && a.courses[0] === 'Computer Science', `English card (${a.cta} / ${a.why} / ${a.courses[0]})`);
    check(a.line === 'We may earn a commission. Your price is the same.', `English commission line (${a.line})`);
    await ctx.close();
  }
  for (const width of [390, 320]) {
    const { ctx, p } = await open(browser, { width });
    const h = await p.$eval('#shopee-picks a.pick-cta', (e) => Math.round(e.getBoundingClientRect().height)).catch(() => 0);
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(h >= 44, `${width}px: the Shopee button is at least 44px tall (${h})`);
    check(wide <= 0, `${width}px: no sideways scroll (${wide}px)`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
