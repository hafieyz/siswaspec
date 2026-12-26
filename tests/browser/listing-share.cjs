// Kongsi for one laptop, from Cari Model and from a chat card
// (docs/specs/listing-share.md): what a friend and a seller get, and what a
// seller must not see.
const fs = require('fs');
const { chromium } = require('playwright');
const { pickRow } = require('../fixtures/pick-row.cjs');
const { page, run, say, tool, askAndWait, check, failures } = require('./motion-chat.cjs');
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const AT = { shopee: '2026-12-05T09:00:00Z', lazada: '2026-12-06T09:00:00Z' };
const LONG = 'Laptop Gaming Murah Untuk Pelajar Universiti Dengan Skrin Besar Dan Bateri Tahan Lama Sekali';
const MODELS = { generated_at: AT.shopee, shopee_generated_at: AT.shopee, lazada_generated_at: AT.lazada, models: [
  { id: 'lz-1', shop: 'lazada', name: 'LENOVO IDEAPAD SLIM 3 15IWC11 murah', priceRm: 3009, url: 'https://s.lazada.com.my/s.AAA?aff=1', shopName: 'Lenovo Official' },
  pickRow({ id: 'm-2:2', name: 'ThinkPad X230 used', priceRm: 516, priceFrom: true, used: true }),
  pickRow({ id: 'm-3:3', name: LONG, priceRm: 1899 }),
  { ...pickRow({ id: 'm-4:4', name: 'HP 15 laptop' }), priceRm: null },
] };
const SPECS = { specs: {
  'lz-1': { displayName: 'Lenovo IdeaPad Slim 3 15IWC11', ramGb: 16, storageGb: 1024, cpu: 'Core 5 120U', gpu: 'NVIDIA (unspecified)' },
  'm-2:2': { displayName: 'Lenovo ThinkPad X230 <img src=x onerror="window.__pwned=1">', ramGb: null, storageGb: null, cpu: 'i5', gpu: null },
  'm-3:3': { displayName: LONG.slice(0, 78), ramGb: 32, storageGb: 512, cpu: 'Intel Core i7-13620H', gpu: 'NVIDIA GeForce RTX 4050 6GB' },
} };
const before = async (p) => {
  await p.addInitScript(() => {
    window.copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copied.push(t); } } });
  });
  await p.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MODELS) }));
  await p.route(/\/data\/model-specs\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SPECS) }));
  await p.route(/slatic\.net|susercontent|wa\.me|lazada\.com|shopee\.com/, (r) => r.abort());
};
const openModels = async (t) => {
  await t.p.evaluate(() => app.switchTab('explore', 'models'));
  await t.p.waitForSelector('#model-grid .model-card'); await t.p.waitForTimeout(600);
};
const share = async (p, id) => { await p.click(`#model-grid .model-card[data-id="${id}"] .model-share`); await p.waitForSelector('#share-sheet[open]'); };
const sheet = (p) => p.evaluate(() => {
  const d = document.getElementById('share-sheet');
  return { card: d.querySelector('canvas').getAttribute('aria-label'), msg: d.querySelector('pre').textContent, side: d.querySelector('[aria-pressed="true"]').dataset.side,
    wa: new URL(d.querySelector('a[href^="https://wa.me/"]').href).searchParams.get('text'), copy: d.querySelector('[data-do="copy"]').textContent.trim() };
});
const axeOn = async (p) => {
  await p.evaluate(fs.readFileSync(AXE, 'utf8'));
  return p.evaluate(async () => (await axe.run({ include: ['#share-sheet'] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => v.id + ' ' + v.nodes[0].target));
};
const day = (iso, l = 'ms-MY') => new Date(iso).toLocaleDateString(l, { day: 'numeric', month: 'short' });
const shares = (t) => t.sent.events.map((e) => e.name).filter((n) => /share/.test(n));

(async () => {
  const browser = await chromium.launch();

  // ---- Cari Model
  {
    const t = await page(browser, { width: 390, before });
    const { p } = t;
    await openModels(t); await share(p, 'lz-1');
    let s = await sheet(p);
    check(s.side === 'friend' && /Kongsi laptop ini/.test(await p.textContent('#share-sheet h2')), 'opens on Kawan');
    const want = `Laptop ni ok tak?\nLenovo IdeaPad Slim 3 15IWC11\nRM 3,009 di Lazada (harga pada ${day(AT.lazada)})\n${MODELS.models[0].url}\n\nJumpa kat SiswaSpecs, cari laptop ikut course:\nhttps://siswaspecs.com`;
    check(s.msg === want && s.wa === want, `friend message:\n${s.msg}`);
    check(/RM 3,009 di Lazada, /.test(s.card) && /RAM: 16GB/.test(s.card) && /Storan: 1TB/.test(s.card) && /CPU: Core 5 120U/.test(s.card), `friend card: price, shop, day and specs (${s.card})`);
    check(!/unspecified|GPU|Keadaan|\/100/.test(s.card), 'friend card: no unknown GPU, no score, not marked used');
    let a = await axeOn(p); check(!a.length, `axe: friend (${a})`);
    await p.click('#share-sheet [data-do="copy"]');
    check(await p.evaluate(() => window.copied.at(-1)) === MODELS.models[0].url, '"Salin pautan" copies the laptop\'s shop link');

    await p.click('#share-sheet [data-side="seller"]');
    s = await sheet(p);
    check(s.msg === 'Hai, saya pelajar. Ada laptop ini, atau yang serupa?\nLenovo IdeaPad Slim 3 15IWC11\nBerapa harganya?\n\nJumpa kat SiswaSpecs, cari laptop ikut course:\nhttps://siswaspecs.com', `seller message:\n${s.msg}`);
    check(!/RM|3,009|Lazada|Shopee/i.test(s.card + s.msg + s.wa) && /RAM: 16GB/.test(s.card), 'seller: no price, shop or shop link');
    a = await axeOn(p); check(!a.length, `axe: seller (${a})`);
    check(s.copy === 'Salin mesej', `seller: "${s.copy}"`);
    await p.click('#share-sheet [role="switch"]');
    s = await sheet(p);
    check(/Harga dijumpai: RM 3,009/.test(s.card) && /\nHarga dijumpai: RM 3,009\n/.test(s.msg) && !/Lazada/.test(s.card + s.msg), 'seller: the switch adds the price, still not the shop');
    await p.click('#share-sheet [data-do="copy"]');
    check(await p.evaluate(() => window.copied.at(-1)) === s.msg && s.copy === 'Salin mesej', '"Salin mesej" copies the whole message');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(await p.evaluate(() => document.activeElement.matches('[data-id="lz-1"] .model-share')), 'focus goes back to the card');
    check(shares(t).join() === 'listing_share_friend,listing_share_seller', `counted once per side (${shares(t)})`);

    // Used, a "Dari" price, one known spec, and a name that is code
    await share(p, 'm-2:2'); s = await sheet(p);
    check(/\nTerpakai\nDari RM 516 di Shopee/.test(s.msg) && /Dari RM 516/.test(s.card) && /Keadaan: Terpakai/.test(s.card), 'a used laptop: "Dari" and "Terpakai" for a friend');
    check(!/RAM|Storan/.test(s.card), 'specs we don\'t know are left out');
    check(!(await p.evaluate(() => window.__pwned)) && !(await p.$('#share-sheet img[src="x"]')), 'names are text');
    await p.click('#share-sheet [data-side="seller"]');
    check(!/RM|Terpakai/.test((await sheet(p)).card), 'the price is hidden again for the next laptop');
    await p.click('#share-sheet [role="switch"]');
    check(/Harga dijumpai: Dari RM 516/.test((await sheet(p)).card) && /Terpakai/.test((await sheet(p)).msg), 'the price of a used laptop says it is used');
    await p.keyboard.press('Escape');

    await share(p, 'm-3:3');
    check((await sheet(p)).msg.includes(LONG.slice(0, 78)), 'a long name is whole in the message');
    await p.keyboard.press('Escape');

    await share(p, 'm-4:4'); s = await sheet(p);
    check(/\nDi Shopee \(/.test(s.msg) && !/RM/.test(s.card), 'no price: says only where');
    await p.click('#share-sheet [data-side="seller"]');
    check(!(await p.isVisible('#share-sheet [role="switch"]')), 'no price: no switch');
    check(!t.errors.length, `no page errors (${t.errors})`);
    await t.ctx.close();
  }

  // ---- Chat cards
  {
    const l = { id: 'lz-1', shop: 'lazada', name: MODELS.models[0].name, displayName: 'Lenovo IdeaPad Slim 3 15IWC11', priceRm: 3009, url: MODELS.models[0].url,
      specs: { ramGb: 16, storageGb: 512, cpu: 'Core 5 120U', gpu: null, os: 'windows' }, overBudget: false };
    const body = run(tool('c1', 'show_laptops', { listings: [l], pricesAsOf: '2026-12-05', pricesAsOfByShop: AT, category: 'Engineering', budgetRm: 3500 }), say('Ini pilihan saya.'));
    for (const width of [1280, 390]) {
      const t = await page(browser, { width, bodies: [body], before });
      const { p } = t;
      await askAndWait(t, 'Kejuruteraan RM3500');
      const b = '#ai-answer .ai-card .ai-card-actions button.ai-card-share';
      await p.waitForSelector(b);
      check((await p.innerText(b)).trim() === 'Kongsi' && !(await p.$(b + ' img')), `${width}px chat: "Kongsi" with a share icon`);
      await p.click(b); await p.waitForSelector('#share-sheet[open]');
      const s = await sheet(p);
      check(s.msg.startsWith('Laptop ni ok tak?\nLenovo IdeaPad Slim 3 15IWC11\nRM 3,009 di Lazada') && s.msg.includes(l.url) && /Storan: 512GB/.test(s.card), `${width}px chat: the same card and message`);
      check(await p.evaluate(() => { const r = document.querySelector('#share-sheet canvas').getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).tagName; }) === 'CANVAS', `${width}px chat: the sheet is above the chat`);
      await p.click('#share-sheet [data-do="copy"]'); await p.waitForTimeout(150);
      check(shares(t).join() === 'answer_card_share_friend', `${width}px chat: counted as a chat card (${shares(t)})`);
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
      check(!(await p.$('#share-sheet[open]')) && await p.isVisible(b), `${width}px chat: Escape closes the sheet and leaves the chat`);
      check(!t.errors.length, `${width}px chat: no page errors (${t.errors})`);
      await t.ctx.close();
    }
  }

  // ---- English, and no internet
  {
    const t = await page(browser, { width: 390, before, path: '/en/index.html' });
    await openModels(t);
    await t.p.route(/listing-share\.js/, (r) => r.abort());
    await t.p.click('#model-grid .model-card[data-id="lz-1"] .model-share'); await t.p.waitForTimeout(500);
    check(/Check your internet/.test(await t.p.innerText('body')) && !(await t.p.$('#share-sheet[open]')), 'no internet: says so');
    await t.p.unroute(/listing-share\.js/);
    await share(t.p, 'lz-1');
    let s = await sheet(t.p);
    check(s.msg.startsWith(`Is this laptop ok?\nLenovo IdeaPad Slim 3 15IWC11\nRM 3,009 at Lazada (price on `), `English, and it works on the next try (${JSON.stringify(s.msg)})`);
    await t.p.click('#share-sheet [data-side="seller"]'); s = await sheet(t.p);
    check(/^Hi, I’m a student\. Do you have this laptop/.test(s.msg) && s.copy === 'Copy message', 'English for a seller');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
