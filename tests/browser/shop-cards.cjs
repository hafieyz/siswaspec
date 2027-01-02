// Lazada round PR 2: Teroka Model shows Shopee and Lazada listings in one list,
// labelled by shop, with a Semua / Shopee / Lazada filter. Lazada photos load
// under the real CSP; a photo on any other host shows the placeholder.
const { chromium } = require('playwright');
const { pickRow } = require('../fixtures/pick-row.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const fs = require('fs');
const path = require('path');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAQUBAf8z1zUAAAAASUVORK5CYII=', 'base64');
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();

const fixture = {
  // As the Lazada fetch writes it: the shown date stays Shopee's (older) one.
  // Shopee 20 days old: stale enough to warn, inside the 60-day limit after
  // which a shop's listings are hidden (stale-shop.cjs).
  generated_at: new Date(Date.now() - 20 * 864e5).toISOString(),
  shopee_generated_at: new Date(Date.now() - 20 * 864e5).toISOString(),
  lazada_generated_at: new Date().toISOString(),
  models: [
    // Sellers decorate titles and shop names with emoji; the site shows none.
    pickRow({ id: 'm-1:1', name: '🔥ASUS Vivobook 14 i5 Shopee🔥', priceRm: 2100, ratingStar: 4.8, sold: 120, shopName: '👨‍💻💻ASUS Shopee Store 💻👩‍💻' }),
    pickRow({ id: 'm-2:2', name: 'Acer Aspire 5 Shopee', priceRm: 2200, ratingStar: 4.6, sold: 40 }),
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3 Lazada', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', imageUrl: 'https://my-live-01.slatic.net/p/a.jpg', shopName: 'Lenovo Official' },
    { id: 'lz-4', shop: 'lazada', name: 'HP 15 Laptop Lazada', priceRm: 2400, url: 'https://s.lazada.com.my/s.BBB', imageUrl: 'https://evil.example/b.jpg' },
    { id: 'lz-5', shop: 'lazada', name: 'Dell Inspiron 15 Lazada', priceRm: 2500, url: 'https://s.lazada.com.my/s.CCC', imageUrl: 'https://sg-test-11.slatic.net/p/c.jpg' },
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
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  const cspErrors = [];
  const requested = [];
  p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) cspErrors.push(m.text()); });
  p.on('request', (r) => requested.push(r.url()));

  await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(600);
  await p.evaluate(() => app.switchTab('explore', 'models'));
  await p.waitForSelector('#model-grid .model-card'); await p.waitForTimeout(800);

  const cards = await p.$$eval('#model-grid .model-card', (els) => els.map((e) => ({
    // WhatsApp share spec: the shop link is "Lihat di …" (a.model-cta); on
    // phones it reads just the shop's name with the shop's logo.
    text: e.textContent, href: (e.querySelector('a.model-cta') || { getAttribute: () => null }).getAttribute('href'),
    cta: (e.querySelector('.model-cta') || {}).textContent, cue: ((e.querySelector('.model-cta') || {}).textContent || '').replace('Lihat di ', ''), cueIcon: !!e.querySelector('.model-cta img.shop-icon[src$="/assets/icons/lazada.png"]') && !e.querySelector('.model-cta svg'),
    meta: (e.querySelector('.model-meta') || {}).textContent || '', label: (e.querySelector('a.model-cta') || { getAttribute: () => null }).getAttribute('aria-label'),
    img: (e.querySelector('.model-thumb img') || {}).src || null, placeholder: !!e.querySelector('.model-thumb.is-placeholder'),
  })));
  // Cards found by name (main's Teroka cards carry no data-id).
  const NAMES = { 'm-1:1': 'ASUS Vivobook 14', 'm-2:2': 'Acer Aspire 5', 'lz-3': 'Lenovo IdeaPad Slim 3', 'lz-4': 'HP 15 Laptop', 'lz-5': 'Dell Inspiron 15' };
  const by = Object.fromEntries(Object.entries(NAMES).map(([id, n]) => [id, cards.find((c) => c.text.toLowerCase().includes(n.toLowerCase()))]));
  check(cards.length === 5, `Semua shows all 5 listings (${cards.length})`);
  const lz = by['lz-3'];
  check(lz && lz.cta === 'Lihat di Lazada' && lz.cue === 'Lazada' && lz.cueIcon, 'a Lazada card says "Lihat di Lazada" and, on phones, "Lazada" with the Lazada logo (no glued arrows)');
  check(lz && lz.href === 'https://s.lazada.com.my/s.AAA', 'a Lazada card links to its tracking link');
  check(lz && !lz.meta.includes('★') && !lz.text.includes('★'), 'a Lazada card has no rating line');
  check(lz && /buka di Lazada/.test(lz.label), 'its accessible name says it opens Lazada');
  const sp = by['m-1:1'];
  check(sp && sp.cta === 'Lihat di Shopee' && sp.cue === 'Shopee' && sp.meta.includes('★ 4.8') && /buka di Shopee/.test(sp.label), 'a Shopee row without shop is shown as Shopee, as before');
  check(sp && !/\p{Emoji_Presentation}|\uFE0F|\u200D/u.test(sp.text) && sp.text.includes('ASUS Shopee Store') && /asus vivobook 14/i.test(sp.text), `seller emoji are dropped from the name and shop name: "${sp && sp.text}"`);
  check(by['m-2:2'] && by['m-2:2'].cta === 'Lihat di Shopee', 'a shop: shopee row is shown as Shopee');
  check(lz && lz.img === 'https://my-live-01.slatic.net/p/a.jpg', 'the Lazada photo is shown');
  check(by['lz-4'] && by['lz-4'].img === null && by['lz-4'].placeholder, 'a photo on another host shows the placeholder');
  check(by['lz-5'] && by['lz-5'].img === 'https://sg-test-11.slatic.net/p/c.jpg' && !by['lz-5'].placeholder, `a photo on sg-test-11.slatic.net is shown (2026-12-06) (${JSON.stringify(by['lz-5'] && { img: by['lz-5'].img, ph: by['lz-5'].placeholder })})`);
  check(!requested.some((u) => u.includes('evil.example')), 'the off-host photo is never requested');
  check(cspErrors.length === 0, `no CSP errors (${cspErrors.length}) ${cspErrors[0] || ''}`);

  const fresh = await p.textContent('#model-freshness');
  check(/Harga Shopee diambil 20 hari lepas \(/.test(fresh) && /Harga Lazada diambil hari ini/.test(fresh) && /Semak di kedai/.test(fresh),
    `freshness gives each shop its own date: "${fresh}"`);
  const attrib = await p.textContent('#model-attrib');
  check(/Shopee \d{4}-\d{2}-\d{2}/.test(attrib) && /Lazada \d{4}-\d{2}-\d{2}/.test(attrib) && !/Harga di Shopee/.test(attrib), `footnote dates both shops: "${attrib}"`);
  check(!/Sumber:/.test(attrib) && !/boleh berubah/.test(attrib), `footnote names no source and no "prices change" line: "${attrib}"`);

  const count = async (arg) => {
    await p.click(`[data-act="shop-filter"][data-arg="${arg}"]`); await p.waitForTimeout(200);
    const pressed = await p.getAttribute(`[data-act="shop-filter"][data-arg="${arg}"]`, 'aria-pressed');
    return { n: await p.$$eval('#model-grid .model-card', (els) => els.length), pressed };
  };
  const lzOnly = await count('lazada');
  check(lzOnly.n === 3 && lzOnly.pressed === 'true', `"Lazada" shows 3 (${lzOnly.n})`);
  const spOnly = await count('shopee');
  check(spOnly.n === 2 && spOnly.pressed === 'true', `"Shopee" shows 2 (${spOnly.n})`);
  const all = await count('all');
  check(all.n === 5 && all.pressed === 'true', `"Semua" shows 5 (${all.n})`);
  const labels = await p.$$eval('[data-act="shop-filter"]', (els) => els.map((e) => e.textContent.trim()));
  check(labels.join('/') === 'Semua/Shopee/Lazada', `filter reads Semua / Shopee / Lazada (${labels.join('/')})`);

  await p.click('#model-grid .model-card:has-text("Lenovo IdeaPad Slim 3") a.model-cta'); await p.waitForTimeout(400);
  check(events.includes('listing_lazada_click'), 'clicking a Lazada card counts listing_lazada_click');
  check(!events.includes('listing_shopee_click'), 'and not listing_shopee_click');

  const disc = (await p.textContent('.ai-disclaimer')).trim();
  check(disc === 'AI boleh silap. Sahkan spesifikasi dan harga di kedai sebelum beli.', `disclaimer: "${disc}"`);
  // No "Perhatian" affiliate banner above the listings (owner, 2026-12-08; no-affiliate-words.cjs).
  check(!(await p.$('#model-disclosure')), 'no affiliate banner above the listings');

  // Dashboard answer cards and Quick Match (advisor card fields: shop, imageUrl).
  const lzCard = { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3 Lazada', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA',
    imageUrl: 'https://my-live-01.slatic.net/p/a.jpg', score: 80, scoreParts: { headroom: 30, value: 20, shopee: 10, reviews: 20 } };
  const spCard = { id: 'm-1:1', name: 'ASUS Vivobook 14 i5 Shopee', priceRm: 2100, url: 'https://shopee.com.my/a',
    imageUrl: 'https://down-my.img.susercontent.com/file/abcdefgh1234', score: 79, scoreParts: { headroom: 30, value: 20, shopee: 9, reviews: 20 } };
  await p.setViewportSize({ width: 1200, height: 900 });
  const dash = await p.evaluate(([a, b]) => {
    const box = advisor.buildCards({ listings: [a, b], pricesAsOf: '2026-12-20T01:00:00Z' });
    box.id = 'test-cards'; document.body.prepend(box);
    const cards = [...box.querySelectorAll('.ai-card')].map((c) => ({
      href: (c.querySelector('.ai-card-head') || {}).href || null, img: (c.querySelector('.ai-card-head img') || {}).src || null,
      shop: (c.querySelector('.ai-card-shop') || {}).textContent || '', why: c.querySelector('.ai-why').textContent,
      label: (c.querySelector('.ai-card-head') || {}).getAttribute('aria-label') || '',
    }));
    return { cards, note: box.querySelector('.ai-cards-note').textContent };
  }, [lzCard, spCard]);
  const [dl, ds] = dash.cards;
  check(dl.shop === 'Lihat di Lazada' && ds.shop === 'Lihat di Shopee', `answer cards are labelled by shop (${dl.shop} / ${ds.shop})`);
  check(dl.href === 'https://s.lazada.com.my/s.AAA' && /buka di Lazada/.test(dl.label), 'a Lazada answer card links to Lazada');
  check(dl.img === 'https://my-live-01.slatic.net/p/a.jpg', 'a Lazada answer card shows its photo');
  check(ds.img && ds.img.startsWith('https://down-my.img.susercontent.com/file/abcdefgh1234'), 'a Shopee answer card shows its photo as before');
  // Tanya cards no longer show the score breakdown (tanya-decision-flow spec);
  // Quick Match's copy of the card still does, with the shop's own line.
  check(!dl.why.includes('Rating dan jualan Shopee') && !ds.why.includes('Rating dan jualan Shopee'), 'answer cards show no score breakdown');
  const qmWhy = await p.evaluate(([a, b]) => [a, b].map((l) => advisor.buildCard(l, { clickSource: 'quickmatch', idPrefix: 'qm-test-' }).querySelector('.ai-why').textContent), [lzCard, spCard]);
  check(!qmWhy[0].includes('Rating dan jualan Shopee') && qmWhy[1].includes('Rating dan jualan Shopee'), 'Quick Match: the Shopee rating line is only on Shopee cards');
  check(dash.note === 'Harga Lazada dan Shopee pada 2026-12-20. Sahkan spesifikasi dan harga di kedai sebelum beli.', `card note: "${dash.note}"`);
  await p.click('#test-cards .ai-card:first-child .ai-card-head'); await p.waitForTimeout(400);
  check(events.includes('card_lazada_click'), 'clicking a Lazada answer card counts card_lazada_click');

  await p.evaluate((a) => { document.getElementById('test-cards').remove(); app.renderQmSpecs({ listings: [a], pricesAsOf: '2026-12-20' }, 'engineering', 3000); }, lzCard);
  const qmNote = await p.textContent('#qm-results-grid .ai-cards-note');
  check(qmNote === 'Harga Lazada pada 2026-12-20. Sahkan spesifikasi dan harga di kedai sebelum beli.', `Quick Match note: "${qmNote}"`);
  await p.evaluate(() => document.querySelector('#qm-results-grid .ai-card-head').click()); await p.waitForTimeout(400);
  check(events.includes('quickmatch_lazada_click'), 'clicking a Quick Match Lazada card counts quickmatch_lazada_click');

  // Price dates per shop (advisor pricesAsOfByShop): only shops on the cards, in card order.
  const notes = await p.evaluate(([a, b]) => {
    const by = { shopee: '2026-07-01T00:00:00Z', lazada: '2026-12-04T01:00:00Z' };
    const note = (payload) => advisor.buildCards(payload).querySelector('.ai-cards-note').textContent;
    app.renderQmSpecs({ listings: [b], pricesAsOf: '2026-07-01', pricesAsOfByShop: by }, 'engineering', 3000);
    return {
      both: note({ listings: [a, b], pricesAsOf: '2026-07-01', pricesAsOfByShop: by }),
      lazadaOnly: note({ listings: [a], pricesAsOf: '2026-07-01', pricesAsOfByShop: by }),
      sameDay: note({ listings: [a, b], pricesAsOf: '2026-12-04', pricesAsOfByShop: { shopee: '2026-12-04T05:00:00Z', lazada: '2026-12-04T01:00:00Z' } }),
      oldAdvisor: note({ listings: [a, b], pricesAsOf: '2026-07-01' }),
      junk: note({ listings: [a], pricesAsOf: '2026-07-01', pricesAsOfByShop: { lazada: '<b>x</b>' } }),
      qm: document.querySelector('#qm-results-grid .ai-cards-note').textContent,
    };
  }, [lzCard, spCard]);
  const tail = ' Sahkan spesifikasi dan harga di kedai sebelum beli.';
  check(notes.both === 'Harga pada: Lazada 2026-12-04, Shopee 2026-07-01.' + tail, `two shops, two dates: "${notes.both}"`);
  check(notes.lazadaOnly === 'Harga Lazada pada 2026-12-04.' + tail, `Lazada cards use the Lazada date: "${notes.lazadaOnly}"`);
  check(notes.sameDay === 'Harga Lazada dan Shopee pada 2026-12-04.' + tail, `same day, one date: "${notes.sameDay}"`);
  check(notes.oldAdvisor === 'Harga Lazada dan Shopee pada 2026-07-01.' + tail, `an older advisor still shows pricesAsOf: "${notes.oldAdvisor}"`);
  check(notes.junk === 'Harga Lazada pada 2026-07-01.' + tail, `a bad date falls back to pricesAsOf: "${notes.junk}"`);
  check(notes.qm === 'Harga Shopee pada 2026-07-01.' + tail, `Quick Match uses the date of its shop: "${notes.qm}"`);

  // The real Quick Match request keeps pricesAsOfByShop (review finding on #47).
  await p.route('**/match?**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ listings: [lzCard], cheapestMeetingMinimum: null, pricesAsOf: '2026-07-01T00:00:00Z',
      pricesAsOfByShop: { shopee: '2026-07-01T00:00:00Z', lazada: '2026-12-04T01:00:00Z' } }) }));
  const fetched = await p.evaluate(async () => app.fetchQmMatch('engineering', 3000, 'balanced'));
  check(fetched && fetched.pricesAsOfByShop && fetched.pricesAsOfByShop.lazada === '2026-12-04T01:00:00Z',
    `Quick Match keeps the per-shop dates from /match (${JSON.stringify(fetched && fetched.pricesAsOfByShop)})`);
  const odd = await p.evaluate(() => [app.qmShopDates('x'), app.qmShopDates(['a']), app.qmShopDates({ lazada: 5, shopee: '2026-07-01' })]);
  check(odd[0] === null && odd[1] === null && JSON.stringify(odd[2]) === '{"shopee":"2026-07-01"}', `bad per-shop dates are dropped (${JSON.stringify(odd)})`);
  await p.unroute('**/match?**');

  const cmp = await p.evaluate((a) => { app.addListingToCompare(a); const it = app.compareItem(app.COMPARE_LISTING_PREFIX + a.id); app.clearCompare && app.clearCompare(); return it; }, lzCard);
  check(cmp && cmp.laptopBrand === 'Lazada' && cmp.url === 'https://s.lazada.com.my/s.AAA', `a Lazada listing in Bandingkan keeps its shop and link (${cmp && cmp.laptopBrand}, ${cmp && cmp.url})`);

  // Phone: the filter buttons are 44px tap targets.
  await p.setViewportSize({ width: 360, height: 780 }); await p.waitForTimeout(300);
  const hs = await p.$$eval('[data-act="shop-filter"]', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  check(hs.every((h) => h >= 44), `filter buttons are at least 44px on phones (${hs.join(', ')})`);

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
