// WhatsApp share and the Teroka card's buttons (docs/specs/whatsapp-share.md,
// owner approved 2026-12-06):
// - Teroka Listing cards: the photo and name still open the shop; under them
//   "Lihat di <shop>" (full width), then WhatsApp and Bandingkan side by side.
//   Phones: one row of the three, each at least 44px tall.
// - The WhatsApp button opens wa.me with one message, the same from Teroka and
//   from Answer cards: the name, "RM 3,009 di Lazada (harga pada 6 Dis)", the
//   affiliate link with "(pautan affiliate)", and the site's address.
//   Counted as listing_whatsapp_share / answer_card_whatsapp_share.
// - Bandingkan on a Teroka card toggles the laptop in Bandingkan
//   ("Dalam Bandingkan", aria-pressed), with the usual limit; adding counts
//   listing_compare_add.
const { chromium } = require('playwright');
const { page, run, say, tool, askAndWait, check, failures } = require('./motion-chat.cjs');

const SHOPEE_AT = '2026-12-05T09:00:00Z';
const LAZADA_AT = '2026-12-06T09:00:00Z';
const MODELS = {
  generated_at: SHOPEE_AT, shopee_generated_at: SHOPEE_AT, lazada_generated_at: LAZADA_AT,
  models: [
    { id: 'lz-1', shop: 'lazada', name: 'LENOVO IDEAPAD SLIM 3 15IWC11 murah', priceRm: 3009, url: 'https://s.lazada.com.my/s.AAA?aff=1', imageUrl: 'https://my-live-01.slatic.net/p/a.jpg', shopName: 'Lenovo Official' },
    { id: 'm-2:2', shop: 'shopee', name: 'ACER ASPIRE 5 laptop', priceRm: 2199, url: 'https://shopee.com.my/product/2/2?utm_source=an_123', ratingStar: 4.6, sold: 40 },
    { id: 'm-3:3', shop: 'shopee', name: 'HP 15 laptop', priceRm: 1899, url: 'https://shopee.com.my/product/3/3?utm_source=an_123' },
    { id: 'm-4:4', shop: 'shopee', name: 'Dell Inspiron laptop', priceRm: 2599, url: 'https://shopee.com.my/product/4/4?utm_source=an_123' },
    { id: 'm-5:5', shop: 'shopee', name: 'Asus Vivobook laptop', priceRm: 2299, url: 'https://shopee.com.my/product/5/5?utm_source=an_123' },
    { id: 'm-6:6', shop: 'shopee', name: 'MSI Modern laptop', priceRm: 2799, url: 'https://shopee.com.my/product/6/6?utm_source=an_123' },
  ],
};
const SPECS = { specs: {
  'lz-1': { displayName: 'Lenovo IdeaPad Slim 3 15IWC11', ramGb: 16, storageGb: 512, cpu: 'Core 5 120U', gpu: null },
  'm-2:2': { displayName: 'Acer Aspire 5 <img src=x onerror="window.__pwned=1">', ramGb: 8, storageGb: 512, cpu: 'Core i5', gpu: null },
} };
const routes = async (p) => {
  await p.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MODELS) }));
  await p.route(/\/data\/model-specs\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SPECS) }));
  await p.route(/slatic\.net|susercontent/, (r) => r.abort());
};
const openModels = async (t) => {
  await t.p.evaluate(() => app.switchTab('explore', 'models'));
  await t.p.waitForSelector('#model-grid .model-card'); await t.p.waitForTimeout(600);
};
const card = (name) => `#model-grid .model-card:has(h2:text-is("${name}"))`;
const day = (iso) => new Date(iso).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short' });
const message = (name, price, shop, iso, url) => `Laptop ni ok tak?\n${name}\n${price} di ${shop} (harga pada ${day(iso)})\n${url} (pautan affiliate)\n\nJumpa kat SiswaSpecs, cari laptop ikut course:\nhttps://siswaspec.netlify.app`;
const waText = (href) => { const u = new URL(href); return u.origin + u.pathname === 'https://wa.me/' ? u.searchParams.get('text') : null; };

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop: the Teroka card
  {
    const t = await page(browser, { width: 1280, before: routes });
    await t.p.route(/wa\.me|lazada\.com|shopee\.com/, (r) => r.abort());
    await openModels(t);
    const c = '#model-grid .model-card[data-id="lz-1"]';
    const info = await t.p.$eval(c, (e) => {
      const main = e.querySelector('a.model-card-main'), cta = e.querySelector('a.model-cta'), wa = e.querySelector('a.model-whatsapp'), cmp = e.querySelector('button.model-compare');
      const r = (x) => x && x.getBoundingClientRect();
      return {
        tag: e.tagName, main: main && main.getAttribute('href'), mainHasPhoto: !!(main && main.querySelector('.model-thumb') && main.querySelector('h2')),
        cta: cta && { href: cta.getAttribute('href'), text: cta.textContent.trim(), target: cta.target, rel: cta.rel, label: cta.getAttribute('aria-label') },
        wa: wa && { href: wa.href, text: wa.textContent.trim(), icon: !!wa.querySelector('svg[aria-hidden="true"]'), target: wa.target, rel: wa.rel, label: wa.getAttribute('aria-label') },
        cmp: cmp && { text: cmp.textContent.trim(), pressed: cmp.getAttribute('aria-pressed') },
        box: { card: r(e), cta: r(cta), wa: r(wa), cmp: r(cmp) },
      };
    });
    check(info.tag === 'DIV', `the card is no longer one big link (${info.tag})`);
    check(info.main === MODELS.models[0].url && info.mainHasPhoto, 'the photo and name still open the shop');
    check(await t.p.$eval(`${c} a.model-cta`, (e) => e.innerText.replace(/\n/g, ' ').trim()) === 'Lihat di Lazada', 'the shop button reads "Lihat di Lazada", one space');
    check(info.cta && info.cta.href === MODELS.models[0].url && info.cta.text === 'Lihat di Lazada' && info.cta.target === '_blank' && /sponsored/.test(info.cta.rel), `"Lihat di Lazada" is the shop link (${JSON.stringify(info.cta)})`);
    check(info.cta && info.cta.label === 'Lenovo IdeaPad Slim 3 15IWC11, buka di Lazada (pautan afiliat)', `and names the laptop for screen readers (${info.cta && info.cta.label})`);
    check(info.wa && info.wa.text === 'WhatsApp' && info.wa.icon && info.wa.target === '_blank' && /noopener/.test(info.wa.rel), `a WhatsApp button with a line icon (${JSON.stringify(info.wa && { ...info.wa, href: undefined })})`);
    check(info.wa && info.wa.label === 'Hantar Lenovo IdeaPad Slim 3 15IWC11 melalui WhatsApp', `it says what it sends (${info.wa && info.wa.label})`);
    const expect = message('Lenovo IdeaPad Slim 3 15IWC11', 'RM 3,009', 'Lazada', LAZADA_AT, MODELS.models[0].url);
    const got = info.wa && waText(info.wa.href);
    check(got === expect, `WhatsApp opens with the message:\n${got}\n---expected---\n${expect}`);
    check(info.cmp && info.cmp.text === 'Bandingkan' && info.cmp.pressed === 'false', `a Bandingkan button (${JSON.stringify(info.cmp)})`);
    const b = info.box;
    check(b.cta && Math.abs(b.cta.left - b.wa.left) <= 1 && Math.abs(b.cta.right - b.cmp.right) <= 1 && b.wa.top >= b.cta.bottom && Math.abs(b.wa.top - b.cmp.top) <= 1 && Math.abs(b.wa.width - b.cmp.width) <= 2 && b.cmp.right <= b.card.right && b.cta.left >= b.card.left,
      'layout: "Lihat di Lazada" full width, WhatsApp and Bandingkan side by side under it');

    // The Shopee row's date is Shopee's own
    const s = await t.p.$eval(card('HP 15 laptop'), (e) => e.querySelector('a.model-whatsapp').href).catch(() => null);
    check(s && waText(s) === message('HP 15 laptop', 'RM 1,899', 'Shopee', SHOPEE_AT, MODELS.models[2].url), 'a Shopee row: "di Shopee" and Shopee\'s fetch date');

    // Counted
    await t.p.click(`${c} a.model-whatsapp`); await t.p.waitForTimeout(400);
    check(t.sent.events.some((e) => e.name === 'listing_whatsapp_share'), 'a WhatsApp tap counts listing_whatsapp_share');
    check(!t.sent.events.some((e) => /listing_(lazada|shopee)_click/.test(e.name)), 'and not as a shop click');

    // Bandingkan toggle
    await t.p.click(`${c} button.model-compare`); await t.p.waitForTimeout(300);
    let st = await t.p.evaluate((sel) => { const b = document.querySelector(sel + ' button.model-compare'); return { text: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), list: app.state.compareList.slice(), badge: document.getElementById('compare-count').textContent }; }, c);
    check(st.pressed === 'true' && st.text === 'Dalam Bandingkan' && st.list.includes('shopee:lz-1') && st.badge === '1', `Bandingkan adds it ("${st.text}", ${st.list}, badge ${st.badge})`);
    check(t.sent.events.some((e) => e.name === 'listing_compare_add'), 'and counts listing_compare_add');
    const item = await t.p.evaluate(() => app.compareItem('shopee:lz-1'));
    check(item && item.laptopModel === 'Lenovo IdeaPad Slim 3 15IWC11' && item.ramGb === 16 && item.priceRm === 3009, `Bandingkan gets its name, specs and price (${JSON.stringify(item)})`);
    await t.p.click(`${c} button.model-compare`); await t.p.waitForTimeout(300);
    st = await t.p.evaluate((sel) => ({ pressed: document.querySelector(sel + ' button.model-compare').getAttribute('aria-pressed'), list: app.state.compareList.slice() }), c);
    check(st.pressed === 'false' && !st.list.includes('shopee:lz-1'), 'a second tap takes it out');
    // The limit
    const max = await t.p.evaluate(() => app.COMPARE_MAX);
    for (const id of ['m-2:2', 'm-3:3', 'm-4:4', 'm-5:5', 'm-6:6'].slice(0, max)) { await t.p.click(`#model-grid .model-card[data-id="${id}"] button.model-compare`); await t.p.waitForTimeout(150); }
    await t.p.click(`${c} button.model-compare`); await t.p.waitForTimeout(300);
    st = await t.p.evaluate((sel) => ({ pressed: document.querySelector(sel + ' button.model-compare').getAttribute('aria-pressed'), n: app.state.compareList.length, toast: document.body.innerText.includes('Maksimum') }), c);
    check(st.pressed === 'false' && st.n === max && st.toast, `full Bandingkan: not added, with the usual message (${st.n}/${max})`);
    // State survives a re-render
    await t.p.evaluate(() => app.renderModels()); await t.p.waitForTimeout(200);
    check(await t.p.$eval('#model-grid .model-card[data-id="m-3:3"] button.model-compare', (e) => e.getAttribute('aria-pressed')) === 'true', 'a laptop already in Bandingkan shows as pressed');

    // Text stays text
    const evil = await t.p.evaluate(() => ({ pwned: !!window.__pwned, img: !!document.querySelector('#model-grid img[src="x"]') }));
    check(!evil.pwned && !evil.img, 'names are shown as text, also in the message');
    check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
    await t.ctx.close();
  }

  // ---- Phones: one row of three, 44px, no sideways scroll
  for (const [width, height] of [[360, 740], [390, 844]]) {
    const t = await page(browser, { width, before: routes });
    await t.p.setViewportSize({ width, height });
    await openModels(t);
    await t.p.click('#model-grid .model-card[data-id="m-2:2"] button.model-compare'); await t.p.waitForTimeout(300);
    const spill = await t.p.$$eval('#model-grid .model-actions > *', (els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 || [...e.querySelectorAll('*')].some((c) => { const r = c.getBoundingClientRect(), b = e.getBoundingClientRect(); return r.width > 0 && (r.right > b.right + 1 || r.left < b.left - 1); })).map((e) => e.textContent.trim()));
    check(spill.length === 0, `${width}px: every label fits its button, also "Dalam Bandingkan" (${spill.join(', ')})`);
    const r = await t.p.$eval(card('Lenovo IdeaPad Slim 3 15IWC11'), (e) => {
      const bs = ['a.model-cta', 'a.model-whatsapp', 'button.model-compare'].map((s) => e.querySelector(s).getBoundingClientRect());
      const c = e.getBoundingClientRect();
      const vis = ['a.model-cta', 'a.model-whatsapp', 'button.model-compare'].every((s) => getComputedStyle(e.querySelector(s)).display !== 'none');
      return { vis, oneRow: bs.every((b) => Math.abs(b.top - bs[0].top) <= 1), tall: bs.map((b) => Math.round(b.height)), inside: bs.every((b) => b.left >= c.left && b.right <= c.right), sideways: document.documentElement.scrollWidth - innerWidth };
    });
    check(r.vis && r.oneRow, `${width}px: the three buttons in one row`);
    check(r.tall.every((h) => h >= 44), `${width}px: each at least 44px tall (${r.tall})`);
    check(r.inside && r.sideways <= 0, `${width}px: inside the card, no sideways scroll (${r.sideways}px)`);
    await t.ctx.close();
  }

  // ---- Answer cards: the same WhatsApp button
  {
    const L = { id: 'lz-1', shop: 'lazada', name: 'LENOVO IDEAPAD SLIM 3 15IWC11 murah', displayName: 'Lenovo IdeaPad Slim 3 15IWC11', priceRm: 3009, url: 'https://s.lazada.com.my/s.AAA?aff=1',
      specs: { ramGb: 16, storageGb: 512, cpu: 'Core 5 120U', gpu: null, os: 'windows' }, overBudget: false };
    const body = run(tool('c1', 'show_laptops', { listings: [L], pricesAsOf: '2026-12-05', pricesAsOfByShop: { shopee: SHOPEE_AT, lazada: LAZADA_AT }, category: 'Engineering', budgetRm: 3500 }), say('Ini pilihan saya.'));
    const t = await page(browser, { width: 1280, bodies: [body], before: routes });
    await t.p.route(/wa\.me|lazada\.com/, (r) => r.abort());
    await askAndWait(t, 'Kejuruteraan RM3500');
    await t.p.waitForSelector('#ai-answer .ai-card a.ai-card-whatsapp', { timeout: 8000 }).catch(() => {});
    const wa = await t.p.$eval('#ai-answer .ai-card a.ai-card-whatsapp', (e) => ({ href: e.href, text: e.textContent.trim(), label: e.getAttribute('aria-label'), inActions: !!e.closest('.ai-card-actions') })).catch(() => null);
    check(wa && wa.text === 'WhatsApp' && wa.inActions && wa.label === 'Hantar Lenovo IdeaPad Slim 3 15IWC11 melalui WhatsApp', `an Answer card has the WhatsApp button (${JSON.stringify(wa && { ...wa, href: undefined })})`);
    check(wa && waText(wa.href) === message('Lenovo IdeaPad Slim 3 15IWC11', 'RM 3,009', 'Lazada', LAZADA_AT, L.url), `with the same message (${wa && waText(wa.href)})`);
    await t.p.click('#ai-answer .ai-card a.ai-card-whatsapp'); await t.p.waitForTimeout(400);
    check(t.sent.events.some((e) => e.name === 'answer_card_whatsapp_share'), 'a tap counts answer_card_whatsapp_share');
    check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
