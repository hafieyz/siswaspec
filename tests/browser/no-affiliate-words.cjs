// No affiliate wording anywhere a visitor can see or hear it (owner,
// 2026-12-08): no "afiliat", "affiliate", "komisen" or "commission" in page
// text, in screen-reader labels, in the AI answer cards or in Quick Match.
// The footer already says SiswaSpecs is not a seller. Invisible markers stay:
// shop links keep rel="sponsored nofollow" for search engines.
// One exception (docs/specs/shopee-picks.md): the commission line under each
// Shopee pick's buttons (Teroka list cards, Tanya pick cards), "Kami mungkin
// terima komisen. Harga anda sama." It is left out of the scan here;
// teroka-picks.cjs and chat-picks.cjs check it sits only there.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { pickRow } = require('../fixtures/pick-row.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const BAD = /afiliat|affiliat|komisen|commission/i;

const models = {
  generated_at: new Date().toISOString(), shopee_generated_at: new Date().toISOString(), lazada_generated_at: new Date().toISOString(),
  models: [
    pickRow({ id: 'm-1:1', name: 'ASUS Vivobook 14', priceRm: 2100, ratingStar: 4.8, sold: 120 }),
    { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA' },
  ],
};
const picks = { picks: [{ id: 'sp-1-2-3', name: 'Acer Aspire Lite 15', variant: '8GB, 512GB', courses: ['CS'], why: 'Light.', whyMs: 'Ringan.', shopName: 'Acer', url: 'https://shopee.com.my/product/1/2', deeplink: 'https://invl.me/abc' }] };
const card = { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', score: 80, scoreParts: { headroom: 30, value: 20, shopee: 10, reviews: 20 } };

// Everything a visitor sees or a screen reader says, in the current page.
const said = (p) => p.evaluate(() => {
  document.querySelectorAll('details').forEach((d) => { d.open = true; });
  const allowed = [...document.querySelectorAll('.pick-card > a.pick-cta + p.pick-commission, .model-card > .model-actions + p.model-commission')];
  allowed.forEach((e) => { e.dataset.keep = e.textContent; e.textContent = ''; });
  const restore = () => allowed.forEach((e) => { e.textContent = e.dataset.keep; });
  const attrs = [...document.querySelectorAll('[aria-label], [title], [alt], [placeholder]')]
    .flatMap((e) => ['aria-label', 'title', 'alt', 'placeholder'].map((a) => e.getAttribute(a) || ''));
  const text = document.body.innerText;
  restore();
  return [text, ...attrs].join('\n');
});
const hits = (text) => text.split('\n').filter((l) => /afiliat|affiliat|komisen|commission/i.test(l)).map((l) => l.trim().slice(0, 90));

(async () => {
  // The shipped page, before any script: its text, without comments or tags.
  const html = fs.readFileSync(path.join(__dirname, '../../dist/index.html'), 'utf8');
  const shipped = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]*\b(aria-label|title|alt)="([^"]*)"[^>]*>/g, ' $2 ').replace(/<[^>]+>/g, ' ');
  check(!BAD.test(shipped), `index.html has no affiliate wording in its text (${hits(shipped.replace(/\s{2,}/g, '\n')).join(' | ')})`);
  check(!/id="model-disclosure"/.test(html), 'the "Perhatian" banner above Teroka\'s listings is gone');

  const browser = await chromium.launch();
  for (const width of [1280, 390]) {
    const tag = `${width}px`;
    const ctx = await browser.newContext({ viewport: { width, height: 900 } });
    await ctx.route(/railway\.app/, (r) => r.abort());
    await ctx.route(/shopee\.com|lazada\.com|susercontent|slatic/, (r) => r.abort());
    await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(models) }));
    await ctx.route(/\/data\/shopee-picks\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(picks) }));
    await serveFixtureApi(ctx);
    const p = await ctx.newPage();
    await p.goto(SITE + '/index.html#/dashboard'); await p.waitForTimeout(800);

    const seen = [];
    const scan = async (where) => { const h = hits(await said(p)); if (h.length) seen.push(`${where}: ${h.join(' | ')}`); };
    await scan('Utama');
    for (const tab of ['leaderboard', 'quickmatch', 'compare', 'share', 'qa']) { await p.evaluate((t) => app.switchTab(t), tab); await p.waitForTimeout(300); await scan(tab); }
    await p.evaluate(() => app.switchTab('explore'));
    for (const sub of ['reviews', 'models', 'shops']) { await p.click('#subtab-' + sub); await p.waitForTimeout(800); await scan('Teroka/' + sub); }

    // AI answer cards (with "Kenapa ini" open) and Quick Match results.
    await p.evaluate((c) => {
      const box = advisor.buildCards({ listings: [c], pricesAsOf: '2026-12-20T01:00:00Z', pricesAsOfByShop: { lazada: '2026-12-20T01:00:00Z' } });
      document.body.prepend(box);
      app.switchTab('quickmatch');
      app.renderQmSpecs({ listings: [c], pricesAsOf: '2026-12-20' }, 'engineering', 3000);
    }, card);
    await p.waitForTimeout(300);
    await scan('AI cards and Quick Match');
    check(seen.length === 0, `${tag}: no affiliate wording on any page, label or card${seen.length ? ' (' + seen.join('; ') + ')' : ''}`);

    // The invisible marker for search engines stays on shop links.
    const rels = await p.$$eval('a[href]', (as) => as.filter((a) => { try { return /(^|\.)(shopee\.com\.my|lazada\.com\.my)$|^invl\.me$/.test(new URL(a.href).hostname); } catch { return false; } }).map((a) => a.rel));
    check(rels.length > 0 && rels.every((r) => /sponsored/.test(r) && /nofollow/.test(r)), `${tag}: shop links keep rel="sponsored nofollow" (${[...new Set(rels)].join(', ')})`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
