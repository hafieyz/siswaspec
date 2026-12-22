// Cari Model cards (docs/specs/cari-model.md, PR 1): a spec line on every
// card, "semak di kedai" when the specs are unknown, a note on listings that
// sell several versions, and "Spesifikasi jelas dahulu" as the first order.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const NOW = new Date().toISOString();
const row = (id, name, priceRm, extra = {}) => ({ id, shop: 'lazada', name, priceRm, url: 'https://c.lazada.com.my/t/c.' + id, shopName: 'Kedai Ujian', brand: 'X', ...extra });
const spec = (displayName, ramGb, extra = {}) => ({ displayName, ramGb, storageGb: 512, cpu: 'Ryzen 5 7520U', gpu: null, confidence: 'high', multiVariant: false, ...extra });
const MODELS = [
  row('old', 'Old Laptop', 500), row('used', 'Used Book', 900, { used: true }), row('four', 'Four Book', 1000),
  row('gamer', 'Gamer Book', 4000, { commRate: 0.01 }), row('eight', 'Eight Book', 2000, { commRate: 0.01 }), row('multi', 'Multi Book', 3000, { commRate: 0.9, priceFrom: true }),
];
const SPECS = {
  old: spec('Old Laptop', null, { storageGb: null, cpu: null, confidence: 'low' }), used: spec('Used Book', 16), four: spec('Four Book', 4),
  gamer: spec('Gamer Book', 16, { storageGb: 1024, cpu: 'Snapdragon X Plus X1P-42-100', gpu: 'RTX 5070 Ti 12GB' }),
  eight: spec('Eight Book', 8, { gpu: 'NVIDIA (unspecified)' }), multi: spec('Multi Book', 16, { multiVariant: true }),
};

async function open(browser, url, width, specs) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 } });
  await ctx.route(/railway\.app/, (r) => r.abort());
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ json: { generated_at: NOW, shopee_generated_at: NOW, lazada_generated_at: NOW, status: 'ok', has_product_links: true, models: MODELS } }));
  await ctx.route(/\/data\/model-specs\.json/, specs || ((r) => r.fulfill({ json: { specs: SPECS } })));
  await serveFixtureApi(ctx);
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + url); await p.waitForTimeout(500);
  await p.evaluate(() => app.switchTab('explore', 'models'));
  return { ctx, p, errors };
}
const cards = (p) => p.$$eval('#model-grid .model-card', (els) => els.map((e) => {
  const t = (s) => { const x = e.querySelector(s); return x ? x.textContent.trim() : null; };
  const line = e.querySelector('.model-spec');
  return { id: e.getAttribute('data-id'), spec: t('.model-spec'), note: t('.model-variants'), cut: !!line && line.scrollWidth > line.clientWidth + 1 };
}));
const TEXT = {
  '/': { unknown: 'Spesifikasi: semak di kedai', multi: 'Ada beberapa pilihan, semak harga di kedai', sort: 'Spesifikasi jelas dahulu' },
  '/en/': { unknown: 'Specs: check at the shop', multi: 'Several options, check the price at the shop', sort: 'Clear specs first' },
};

(async () => {
  const browser = await chromium.launch();
  for (const url of ['/', '/en/']) for (const width of [360, 1280]) {
    const { ctx, p, errors } = await open(browser, url, width);
    await p.waitForSelector('#model-grid .model-card'); await p.waitForTimeout(500);
    const T = TEXT[url]; const at = `${url} ${width}px:`;
    const c = await cards(p); const by = Object.fromEntries(c.map((x) => [x.id, x]));
    check(c.map((x) => x.id).join() === 'eight,multi,gamer,old,used,four', `${at} clear specs first, then the rest, cheapest first in each (${c.map((x) => x.id)})`);
    check(await p.$eval('#model-sort', (s) => s.selectedOptions[0].textContent) === T.sort, `${at} "${T.sort}" is the starting order`);
    check(by.eight.spec === '8GB, 512GB, Ryzen 5 7520U', `${at} RAM, storage and CPU, no vague GPU ("${by.eight.spec}")`);
    check(by.gamer.spec === '16GB, 1TB, Snapdragon X Plus X1P-42-100, RTX 5070 Ti 12GB' && !by.gamer.cut, `${at} a long line with a real GPU is not cut ("${by.gamer.spec}")`);
    check(by.old.spec === T.unknown, `${at} unknown specs say so ("${by.old.spec}")`);
    check(by.multi.note === T.multi && c.filter((x) => x.note).length === 1, `${at} only the several-versions listing has the note ("${by.multi.note}")`);
    await p.selectOption('#model-sort', 'price-asc'); await p.waitForTimeout(200);
    check((await cards(p)).map((x) => x.id).join() === 'old,used,four,eight,multi,gamer', `${at} lowest price first still works`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at} no sideways scroll`);
    check(errors.length === 0, `${at} no page errors (${errors})`);
    await ctx.close();
  }
  // The order needs the specs: the list waits for them instead of jumping.
  {
    let release; const gate = new Promise((r) => { release = r; });
    const { ctx, p } = await open(browser, '/', 390, async (r) => { await gate; await r.fulfill({ json: { specs: SPECS } }); });
    await p.waitForTimeout(700);
    check(await p.$$eval('#model-grid .model-card', (e) => e.length) === 0, 'no list while the specs are still loading');
    release(); await p.waitForSelector('#model-grid .model-card');
    check((await cards(p))[0].id === 'eight', 'then it shows in the right order at once');
    await ctx.close();
  }
  for (const [what, route] of [['fail', (r) => r.fulfill({ status: 500, body: 'x' })], ['never arrive', () => {}]]) {
    const { ctx, p } = await open(browser, '/', 390, route);
    await p.waitForSelector('#model-grid .model-card', { timeout: 6000 }).catch(() => {});
    const c = await cards(p);
    check(c.length === 6 && c.every((x) => x.spec === null), `if the specs ${what}, the list still shows, with no spec line (${c.length})`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} FAILED`); process.exit(1); }
  console.log('\nall passed');
})();
