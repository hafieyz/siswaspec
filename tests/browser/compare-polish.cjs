// Bandingkan polish (owner, 2026-12-07):
// - Each laptop card at the top shows its photo (Lazada on an allowed host,
//   Shopee thumbnail), a neutral laptop icon when it has none or it fails, and
//   a "Lihat di <shop>" link. The photo survives a reload (saved with the pick).
// - The bottom bar: no "Bandingkan" button while on the Bandingkan page (it
//   stays on other pages, where it is the way there); "Kosongkan" is a real
//   button; the share button sends the comparison by WhatsApp: every laptop
//   with its price, shop and link (a shared site link cannot carry shop
//   listings), then the SiswaSpecs link.
const { chromium } = require('playwright');
const { page, check, failures } = require('./motion-chat.cjs');

const SG = 'https://sg-test-11.slatic.net/p/d85e8629a02becf3d9a7b8c52e914baf.png';
const MODELS = {
  generated_at: '2026-12-06T09:00:00Z',
  models: [
    { id: 'lz-1', shop: 'lazada', name: 'LENOVO IDEAPAD SLIM 3 15IWC11 murah', priceRm: 3009, url: 'https://s.lazada.com.my/s.AAA', imageUrl: SG },
    { id: 'm-2:2', shop: 'shopee', name: 'ACER ASPIRE 5 laptop', priceRm: 2199, url: 'https://shopee.com.my/product/2/2?utm_source=an_1', imageHash: 'my-11134207-abcdefgh' },
    { id: 'm-3:3', shop: 'shopee', name: 'HP 15 laptop', priceRm: 1899, url: 'https://shopee.com.my/product/3/3?utm_source=an_1' },
  ],
};
const SPECS = { specs: {
  'lz-1': { displayName: 'Lenovo IdeaPad Slim 3 15IWC11', ramGb: 8, storageGb: 512, cpu: 'Core 3 304', gpu: null },
  'm-2:2': { displayName: 'Acer Aspire 5', ramGb: 8, storageGb: 512, cpu: 'Core i5', gpu: null },
  'm-3:3': { displayName: 'HP 15', ramGb: 8, storageGb: 256, cpu: 'Ryzen 5', gpu: null },
} };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const routes = async (p) => {
  await p.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MODELS) }));
  await p.route(/\/data\/model-specs\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SPECS) }));
  await p.route(/slatic\.net/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await p.route(/susercontent/, (r) => r.fulfill({ status: 404, body: '' })); // a broken photo
  await p.route(/wa\.me|lazada\.com|shopee\.com/, (r) => r.abort());
  await p.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
};
const pick = async (t) => {
  await t.p.evaluate(() => app.switchTab('explore', 'models'));
  await t.p.waitForSelector('#model-grid .model-card'); await t.p.waitForTimeout(500);
  for (const id of ['lz-1', 'm-2:2', 'm-3:3']) await t.p.click(`#model-grid .model-card[data-id="${id}"] button.model-compare`);
  await t.p.waitForTimeout(200);
};
const slots = (p) => p.$$eval('#compare-slots .compare-slot', (els) => els.map((e) => {
  const img = e.querySelector('img.compare-thumb');
  const a = e.querySelector('a.compare-shop');
  return {
    img: img ? img.getAttribute('src') : null, imgOk: !!(img && img.complete && img.naturalWidth > 0),
    ph: !!e.querySelector('.compare-thumb-ph'),
    link: a ? { href: a.getAttribute('href'), text: a.textContent.trim(), target: a.target, rel: a.rel } : null,
  };
}));
const bar = (p) => p.$$eval('#shortlist-bar .shortlist-bar-actions > *', (els) => els.filter((e) => e.offsetParent !== null).map((e) => {
  const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
  return { act: e.dataset.act, cls: e.className, name: e.getAttribute('aria-label') || e.textContent.trim(), text: e.innerText.trim(), w: r.width, h: r.height, top: Math.round(r.top), border: parseFloat(cs.borderTopWidth), deco: cs.textDecorationLine };
}));

(async () => {
  const browser = await chromium.launch();
  for (const width of [1280, 390]) {
    const tag = `${width}px`;
    const t = await page(browser, { width, before: routes });
    const errors = []; t.p.on('pageerror', (e) => errors.push(String(e)));
    await pick(t);

    // On Teroka the bar still has Bandingkan (the way to the page).
    const onTeroka = await bar(t.p);
    check(onTeroka.some((b) => b.act === 'tab'), `${tag}: on Teroka the bar keeps Bandingkan`);

    await t.p.evaluate(() => app.switchTab('compare')); await t.p.waitForTimeout(600);
    const s = await slots(t.p);
    check(s.length === 3, `${tag}: three laptops in Bandingkan (${s.length})`);
    check(s[0] && s[0].img === SG && s[0].imgOk, `${tag}: the Lazada laptop shows its photo from the Singapore CDN (${s[0] && s[0].img})`);
    check(s[1] && s[1].ph && !s[1].img, `${tag}: a photo that fails to load becomes the laptop icon`);
    check(s[2] && s[2].ph && !s[2].img, `${tag}: a laptop with no photo shows the laptop icon`);
    check(s[0] && s[0].link && s[0].link.href === 'https://s.lazada.com.my/s.AAA' && s[0].link.text === 'Lihat di Lazada'
      && s[0].link.target === '_blank' && /sponsored/.test(s[0].link.rel) && /noopener/.test(s[0].link.rel), `${tag}: "Lihat di Lazada" links to the shop (${JSON.stringify(s[0] && s[0].link)})`);
    check(s[1] && s[1].link && s[1].link.text === 'Lihat di Shopee' && /^https:\/\/shopee\.com\.my\//.test(s[1].link.href), `${tag}: "Lihat di Shopee" on the Shopee laptop`);

    const b = await bar(t.p);
    check(!b.some((x) => x.act === 'tab'), `${tag}: no Bandingkan button on the Bandingkan page (${b.map((x) => x.name).join(' · ')})`);
    const clear = b.find((x) => x.act === 'compare-clear');
    check(clear && /btn-secondary/.test(clear.cls) && clear.border > 0 && clear.deco === 'none', `${tag}: Kosongkan is a button, not an underlined link`);
    const share = b.find((x) => x.act === 'compare-share');
    check(share && /WhatsApp/.test(share.name), `${tag}: the share button says WhatsApp ("${share && share.name}")`);
    if (width === 1280) check(share && share.text === 'Kongsi di WhatsApp' && clear.text === 'Kosongkan', `${tag}: words on desktop ("${share && share.text}", "${clear && clear.text}")`);
    else check(b.length === 2 && b.every((x) => x.w >= 44 && x.h >= 44) && new Set(b.map((x) => x.top)).size === 1, `${tag}: two 44px actions in one row`);
    check(await t.p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag}: no sideways scroll`);

    await t.p.click('#shortlist-bar [data-act="compare-share"]'); await t.p.waitForTimeout(200);
    const opened = await t.p.evaluate(() => window.__opened);
    const u = opened[0] ? new URL(opened[0]) : null;
    const text = u ? u.searchParams.get('text') : '';
    check(u && u.origin + u.pathname === 'https://wa.me/', `${tag}: share opens WhatsApp (${opened[0] || 'nothing'})`);
    check(text === [
      'Tolong tengok, mana satu ok?', '',
      '1. Lenovo IdeaPad Slim 3 15IWC11', 'RM 3,009 di Lazada', 'https://s.lazada.com.my/s.AAA', '',
      '2. Acer Aspire 5', 'RM 2,199 di Shopee', 'https://shopee.com.my/product/2/2?utm_source=an_1', '',
      '3. HP 15', 'RM 1,899 di Shopee', 'https://shopee.com.my/product/3/3?utm_source=an_1', '',
      'Jumpa kat SiswaSpecs, cari laptop ikut course:', 'https://siswaspecs.com',
    ].join('\n'), `${tag}: the message lists every laptop with price, shop and link, then the site\n${text}`);

    // The photo is saved with the pick.
    await t.p.reload(); await t.p.waitForTimeout(900);
    await t.p.evaluate(() => app.switchTab('compare')); await t.p.waitForTimeout(500);
    const again = await slots(t.p);
    check(again[0] && again[0].img === SG, `${tag}: the photo is still there after a reload`);

    await t.p.click('#shortlist-bar [data-act="compare-clear"]'); await t.p.waitForTimeout(300);
    check(await t.p.evaluate(() => document.getElementById('shortlist-bar').classList.contains('hidden')), `${tag}: Kosongkan empties the list`);
    check(errors.length === 0, `${tag}: no page errors (${errors.join('; ')})`);
    await t.ctx.close();
  }

  // The "hide Bandingkan on its own page" rule must not be a body-wide :has()
  // (it made the home page restyle on every class change: Lighthouse 66 to 64).
  {
    const css = require('fs').readFileSync(require('path').join(__dirname, '../../styles.css'), 'utf8');
    check(!/:has\(#view-compare/.test(css), 'no body-wide :has() rule for the Bandingkan page');
  }

  // A saved pick with a photo on a host that is not allowed loses the photo.
  {
    const t = await page(browser, { width: 1280, before: routes, storage: null });
    await t.p.evaluate(() => app.addListingToCompare({ id: 'x1', shop: 'lazada', name: 'Evil laptop', priceRm: 999, url: 'https://s.lazada.com.my/s.B', imageUrl: 'https://evil.example/a.png', specs: {} }));
    await t.p.evaluate(() => app.switchTab('compare')); await t.p.waitForTimeout(300);
    const s = await slots(t.p);
    check(s[0] && !s[0].img && s[0].ph, 'a photo on a host that is not allowed is never shown');
    await t.ctx.close();
  }

  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
