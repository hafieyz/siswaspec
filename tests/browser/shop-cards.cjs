// Lazada round PR 2: Teroka Model shows Shopee and Lazada listings in one list,
// labelled by shop, with a Semua / Shopee / Lazada filter. Lazada photos load
// under the real CSP; a photo on any other host shows the placeholder.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAQUBAf8z1zUAAAAASUVORK5CYII=', 'base64');
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();

const fixture = {
  generated_at: '2026-12-20T01:00:00.000Z',
  models: [
    { id: 'm-1:1', name: 'ASUS Vivobook 14 i5 Shopee', priceRm: 2100, url: 'https://shopee.com.my/a', ratingStar: 4.8, sold: 120, shopName: 'ASUS Shopee Store' },
    { id: 'm-2:2', shop: 'shopee', name: 'Acer Aspire 5 Shopee', priceRm: 2200, url: 'https://shopee.com.my/b', ratingStar: 4.6, sold: 40 },
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3 Lazada', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', imageUrl: 'https://my-live-01.slatic.net/p/a.jpg', shopName: 'Lenovo Official' },
    { id: 'lz-4', shop: 'lazada', name: 'HP 15 Laptop Lazada', priceRm: 2400, url: 'https://s.lazada.com.my/s.BBB', imageUrl: 'https://evil.example/b.jpg' },
  ],
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const events = [];
  await ctx.route(/railway\.app/, (r) => {
    const u = r.request().url();
    if (u.endsWith('/event')) { try { events.push(JSON.parse(r.request().postData() || "{}").name); } catch (e) {} return r.fulfill({ status: 204 }); }
    return r.abort();
  });
  await ctx.route(/shopee\.com|lazada\.com/, (r) => r.abort());
  await ctx.route(/slatic\.net|evil\.example|susercontent/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
  // Serve the page with the production CSP, so a host missing from img-src shows up.
  await ctx.route(/\/index\.html/, async (r) => {
    const res = await r.fetch();
    r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  const p = await ctx.newPage();
  const cspErrors = [];
  const requested = [];
  p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) cspErrors.push(m.text()); });
  p.on('request', (r) => requested.push(r.url()));

  await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(600);
  await p.click('#subtab-models');
  await p.waitForSelector('#model-grid .model-card'); await p.waitForTimeout(800);

  const cards = await p.$$eval('#model-grid .model-card', (els) => els.map((e) => ({
    id: e.getAttribute('data-id'), text: e.textContent, href: e.getAttribute('href'),
    cta: (e.querySelector('.model-cta') || {}).textContent, cue: (e.querySelector('.model-cue') || {}).textContent,
    meta: (e.querySelector('.model-meta') || {}).textContent || '', label: e.getAttribute('aria-label'),
    img: (e.querySelector('.model-thumb img') || {}).src || null, placeholder: !!e.querySelector('.model-thumb.is-placeholder'),
  })));
  const by = Object.fromEntries(cards.map((c) => [c.id, c]));
  check(cards.length === 4, `Semua shows all 4 listings (${cards.length})`);
  const lz = by['lz-3'];
  check(lz && lz.cta === 'Lihat di Lazada →' && lz.cue === 'Lazada ↗', 'a Lazada card says "Lihat di Lazada →" and "Lazada ↗"');
  check(lz && lz.href === 'https://s.lazada.com.my/s.AAA', 'a Lazada card links to its tracking link');
  check(lz && !lz.meta.includes('⭐') && !lz.text.includes('⭐'), 'a Lazada card has no rating line');
  check(lz && /buka di Lazada/.test(lz.label), 'its accessible name says it opens Lazada');
  const sp = by['m-1:1'];
  check(sp && sp.cta === 'Lihat di Shopee →' && sp.cue === 'Shopee ↗' && sp.meta.includes('⭐ 4.8') && /buka di Shopee/.test(sp.label), 'a Shopee row without shop is shown as Shopee, as before');
  check(by['m-2:2'] && by['m-2:2'].cta === 'Lihat di Shopee →', 'a shop: shopee row is shown as Shopee');
  check(lz && lz.img === 'https://my-live-01.slatic.net/p/a.jpg' && !lz.placeholder, 'the Lazada photo is shown');
  check(by['lz-4'] && by['lz-4'].img === null && by['lz-4'].placeholder, 'a photo on another host shows the placeholder');
  check(!requested.some((u) => u.includes('evil.example')), 'the off-host photo is never requested');
  check(cspErrors.length === 0, `no CSP errors (${cspErrors.length}) ${cspErrors[0] || ''}`);

  const count = async (arg) => {
    await p.click(`[data-act="shop-filter"][data-arg="${arg}"]`); await p.waitForTimeout(200);
    const pressed = await p.getAttribute(`[data-act="shop-filter"][data-arg="${arg}"]`, 'aria-pressed');
    return { n: await p.$$eval('#model-grid .model-card', (els) => els.length), pressed };
  };
  const lzOnly = await count('lazada');
  check(lzOnly.n === 2 && lzOnly.pressed === 'true', `"Lazada" shows 2 (${lzOnly.n})`);
  const spOnly = await count('shopee');
  check(spOnly.n === 2 && spOnly.pressed === 'true', `"Shopee" shows 2 (${spOnly.n})`);
  const all = await count('all');
  check(all.n === 4 && all.pressed === 'true', `"Semua" shows 4 (${all.n})`);
  const labels = await p.$$eval('[data-act="shop-filter"]', (els) => els.map((e) => e.textContent.trim()));
  check(labels.join('/') === 'Semua/Shopee/Lazada', `filter reads Semua / Shopee / Lazada (${labels.join('/')})`);

  await p.click('#model-grid .model-card[data-id="lz-3"]'); await p.waitForTimeout(400);
  check(events.includes('listing_lazada_click'), 'clicking a Lazada card counts listing_lazada_click');
  check(!events.includes('listing_shopee_click'), 'and not listing_shopee_click');

  const disc = (await p.textContent('.ai-disclaimer')).trim();
  check(disc === 'AI boleh silap. Sahkan spesifikasi dan harga di kedai sebelum beli.', `disclaimer: "${disc}"`);
  const lede = await p.textContent('.hero-lede');
  check(lede.includes('harga terkini di Shopee dan Lazada'), 'hero lede names Shopee and Lazada');
  const notice = await p.textContent('#model-disclosure');
  check(notice.includes('program afiliat Shopee dan Lazada'), 'the Model notice names both programs');

  // Phone: the filter buttons are 44px tap targets.
  await p.setViewportSize({ width: 360, height: 780 }); await p.waitForTimeout(300);
  const hs = await p.$$eval('[data-act="shop-filter"]', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check(hs.every((h) => h >= 44), `filter buttons are at least 44px on phones (${hs.join(', ')})`);

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
