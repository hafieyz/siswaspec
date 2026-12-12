// Shop and WhatsApp icons (docs/specs/shop-icons.md, owner 2026-12-12): the
// Icons8 Shopee / Lazada logos sit before the shop name on every shop link, the
// green WhatsApp logo replaces the line icon, the footer credits Icons8, and a
// logo that fails to load leaves only the text.
const { chromium } = require('playwright');
const { pickRow } = require('../fixtures/pick-row.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAQUBAf8z1zUAAAAASUVORK5CYII=', 'base64');

const models = {
  generated_at: new Date().toISOString(), shopee_generated_at: new Date().toISOString(), lazada_generated_at: new Date().toISOString(),
  models: [
    pickRow({ id: 'm-1:1', name: 'ASUS Vivobook 14', priceRm: 2100, ratingStar: 4.8, sold: 120 }),
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', imageUrl: 'https://my-live-01.slatic.net/p/a.jpg' },
  ],
};

async function open(browser, url, { theme = 'light', blockIcons = false, width = 1200 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme });
  await ctx.route(/railway\.app|cloudflareinsights|shopee\.com|lazada\.com/, (r) => r.abort());
  await ctx.route(/slatic\.net|susercontent/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(models) }));
  if (blockIcons) await ctx.route(/\/assets\/icons\//, (r) => r.abort());
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + url);
  await p.waitForTimeout(700);
  return { ctx, p, errors };
}
// The logo inside `sel`: its file, size, whether it comes before the text, and any leftover line icon.
const logo = (p, sel) => p.$eval(sel, (el) => {
  const img = el.querySelector('img.shop-icon');
  const r = img && img.getBoundingClientRect();
  const first = el.querySelector('img, svg, span, strong') ;
  return {
    src: img ? new URL(img.src).pathname : null, alt: img ? img.getAttribute('alt') : null,
    w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
    loaded: img ? img.complete && img.naturalWidth > 0 : false,
    first: first === img, svg: !!el.querySelector('svg'), text: el.textContent.replace(/\s+/g, ' ').trim(),
    filter: img ? getComputedStyle(img).filter : null, chipH: Math.round(el.getBoundingClientRect().height),
  };
}).catch(() => null);

(async () => {
  const browser = await chromium.launch();

  // Light at phone width (where the 44px rule applies), dark at desktop width.
  for (const [theme, width] of [['light', 390], ['dark', 1200]]) {
    const { ctx, p, errors } = await open(browser, '/index.html#/explore/models', { theme, width });
    await p.waitForSelector('#model-grid .model-card').catch(() => {});

    // Teroka model cards
    for (const [shop, idx] of [['shopee', 0], ['lazada', 1]]) {
      const l = await logo(p, `#model-grid .model-card:nth-child(${idx + 1}) .model-cta`);
      check(l && l.src === `/assets/icons/${shop}.png`, `${theme}: Teroka ${shop} button has the ${shop} logo (${l && l.src})`);
      const want = width <= 480 ? 16 : 20; // phones: 16px in the three-button row (spec decision 6)
      check(l && l.w === want && l.h === want && l.loaded, `${theme}: it is ${want}px and loads (${l && l.w}x${l && l.h})`);
      check(l && l.alt === '' && l.first, `${theme}: empty alt, before the text`);
      check(l && !l.svg, `${theme}: no ↗ arrow on the ${shop} button`);
      check(l && /(Shopee|Lazada)$/.test(l.text), `${theme}: the shop name stays as text (${l && l.text})`);
      check(l && (l.filter === 'none' || l.filter === null), `${theme}: real colours, no filter (${l && l.filter})`);
    }
    const wa = await logo(p, '#model-grid .model-card:first-child .model-whatsapp');
    check(wa && wa.src === '/assets/icons/whatsapp.png' && wa.w === (width <= 480 ? 16 : 20) && wa.first, `${theme}: WhatsApp button has the green logo, ${width <= 480 ? 16 : 20}px, first (${JSON.stringify(wa)})`);
    check(wa && !wa.svg && wa.text === 'Kongsi dengan Rakan', `${theme}: no line icon; it reads "Kongsi dengan Rakan" (${wa && wa.text})`);

    // Filter chips
    for (const shop of ['shopee', 'lazada']) {
      const c = await logo(p, `.shop-chip[data-arg="${shop}"]`);
      check(c && c.src === `/assets/icons/${shop}.png` && c.w === 16 && c.first && c.loaded, `${theme}: ${shop} chip has a 16px logo (${c && c.src} ${c && c.w})`);
      if (width <= 480) check(c && c.chipH >= 44, `${theme}: on a phone the ${shop} chip is still ≥44px tall (${c && c.chipH})`);
    }
    check(!(await p.$('.shop-chip[data-arg="all"] img')), `${theme}: Semua has no logo`);

    // Tanya answer card
    const card = await p.evaluate(() => {
      const el = advisor.buildCard({ id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', specs: {} });
      el.id = 'test-card'; document.body.appendChild(el); return true;
    }).catch((e) => String(e));
    check(card === true, `${theme}: a Tanya card builds (${card})`);
    const ac = await logo(p, '#test-card .ai-card-shop');
    check(ac && ac.src === '/assets/icons/lazada.png' && ac.w === 20 && ac.first && !ac.svg, `${theme}: Tanya card shop line has the Lazada logo, no arrow (${JSON.stringify(ac)})`);
    const aw = await logo(p, '#test-card a[href^="https://wa.me/"]');
    check(aw && aw.src === '/assets/icons/whatsapp.png' && !aw.svg, `${theme}: Tanya card WhatsApp has the green logo (${aw && aw.src})`);

    // Bandingkan
    await p.evaluate(() => app.addListingToCompare({ id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', specs: {} }));
    await p.goto(SITE + '/index.html#/compare'); await p.waitForTimeout(700);
    const cs = await logo(p, 'a.compare-shop');
    check(cs && cs.src === '/assets/icons/lazada.png' && cs.w === 20 && cs.first, `${theme}: Bandingkan link has the Lazada logo (${JSON.stringify(cs)})`);

    // Footer credit
    const credit = await p.$eval('.footer-credit', (e) => ({ text: e.textContent.replace(/\s+/g, ' ').trim(), href: e.querySelector('a') && e.querySelector('a').getAttribute('href'), link: e.querySelector('a') && e.querySelector('a').textContent.trim() }));
    check(/Ikon oleh Icons8/.test(credit.text) && credit.href === 'https://icons8.com' && credit.link === 'Icons8', `${theme}: footer credits Icons8 (${JSON.stringify(credit)})`);
    check(errors.length === 0, `${theme}: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // English footer
  {
    const { ctx, p } = await open(browser, '/en/index.html');
    const t = await p.$eval('.footer-credit', (e) => e.textContent.replace(/\s+/g, ' ').trim());
    check(/Icons by Icons8/.test(t), `English footer says "Icons by Icons8" (${t})`);
    await ctx.close();
  }

  // Logos blocked: text only, no broken image
  {
    const { ctx, p, errors } = await open(browser, '/index.html#/explore/models', { blockIcons: true, width: 390 });
    await p.waitForSelector('#model-grid .model-card').catch(() => {});
    await p.waitForTimeout(500);
    const left = await p.$$eval('img.shop-icon', (els) => els.length);
    check(left === 0, `blocked: no broken logo images left (${left})`);
    const chip = await p.$eval('.shop-chip[data-arg="shopee"]', (e) => e.textContent.trim());
    const cta = await p.$eval('#model-grid .model-card:first-child .model-cta', (e) => e.textContent.replace(/\s+/g, ' ').trim());
    check(chip === 'Shopee' && /Shopee$/.test(cta), `blocked: the text remains (${chip} / ${cta})`);
    check(errors.length === 0, `blocked: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
