// Accessibility fixes from the site audit (2026-12-08):
// - the map attribution links are underlined, so they are told apart from the
//   text around them without colour (axe link-in-text-block, light and dark);
// - #shop-map is a labelled region, not role="img", since Leaflet puts
//   focusable zoom buttons and links inside it (axe nested-interactive);
// - answer card titles are h2, so the outline goes h1 > h2 (axe heading-order).
const fs = require('fs');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const RULES = { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] };

async function load(browser, width, scheme) {
  const ctx = await browser.newContext({ viewport: { width, height: 860 }, colorScheme: scheme });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap|slatic|lazada|cloudflareinsights/, (r) => r.abort());
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(1500);
  await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), scheme);
  await p.addScriptTag({ content: fs.readFileSync(AXE, 'utf8') });
  return { ctx, p, errors };
}

const axeOn = (p, include) => p.evaluate(async ([inc, rules]) =>
  (await axe.run(inc ? { include: [inc] } : document, rules)).violations.map((v) => `${v.id}(${v.nodes.map((n) => n.target.join(' ')).join('|')})`), [include, RULES]);

(async () => {
  const browser = await chromium.launch();
  for (const [width, scheme] of [[390, 'light'], [390, 'dark'], [1280, 'light'], [1280, 'dark']]) {
    const tag = `${width} ${scheme}`;
    const { ctx, p, errors } = await load(browser, width, scheme);

    // ---- Kedai Berdekatan: the map ----
    await p.evaluate(() => app.switchTab('explore'));
    await p.evaluate(() => app.switchTab('explore', 'shops'));
    if (await p.isVisible('#shop-map-toggle')) await p.click('#shop-map-toggle'); // phones open the map on request
    await p.waitForTimeout(1200);
    const map = await p.evaluate(() => {
      const m = document.getElementById('shop-map');
      const a = m.querySelector('.leaflet-control-attribution a');
      return {
        role: m.getAttribute('role'), label: m.getAttribute('aria-label'),
        focusables: m.querySelectorAll('a[href], button, [tabindex]:not([tabindex="-1"])').length,
        attribLine: a ? getComputedStyle(a).textDecorationLine : null,
      };
    });
    check(map.focusables > 0, `${tag}: the map has focusable controls (${map.focusables})`);
    check(map.role !== 'img', `${tag}: #shop-map is not role="img" (role=${map.role})`);
    check(map.role === 'region' && !!map.label, `${tag}: #shop-map is a labelled region`);
    check(map.attribLine === 'underline', `${tag}: attribution links are underlined (${map.attribLine})`);
    const mapAxe = await axeOn(p, '#view-explore');
    check(mapAxe.length === 0, `${tag}: axe finds nothing on Kedai Berdekatan (${mapAxe.join(', ')})`);

    // ---- Answer screen with a card ----
    await p.evaluate(() => {
      app.switchTab('dashboard');
      advisor.state.items.push({ kind: 'user', text: 'Laptop kejuruteraan bawah RM3000?' }, { kind: 'assistant', text: 'Ini pilihan yang sesuai untuk kursus anda.' });
      if (advisor.renderLog) advisor.renderLog();
      const card = { id: 'lz-3', shop: 'lazada', name: 'Lenovo IdeaPad Slim 3', priceRm: 2300, url: 'https://s.lazada.com.my/s.AAA', score: 80, scoreParts: { headroom: 30, value: 20, shopee: 10, reviews: 20 } };
      document.getElementById('ai-answer').append(advisor.buildCards({ listings: [card], pricesAsOf: '2026-12-08T01:00:00Z', pricesAsOfByShop: { lazada: '2026-12-08T01:00:00Z' } }));
    });
    // Desktop opens on the Ask box, so the answer screen fades in from it:
    // let the fade end before measuring contrast.
    await p.waitForTimeout(300);
    await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 5000 });
    const head = await p.evaluate(() => {
      const t = document.querySelector('.ai-card-title > :first-child');
      const s = getComputedStyle(t);
      return { tag: t.tagName, look: [s.fontSize, s.fontWeight, s.lineHeight, s.letterSpacing, s.marginTop, s.marginBottom, s.textWrap].join(' ') };
    });
    check(head.tag === 'H2', `${tag}: answer card title is an h2 (${head.tag})`);
    // The exact look the h3 had, measured before the change, at both widths.
    check(head.look === '15px 700 17.25px -0.3px 0px 4px balance', `${tag}: card title looks as before (${head.look})`);
    const ansAxe = await axeOn(p, '#view-dashboard');
    check(ansAxe.length === 0, `${tag}: axe finds nothing on the answer screen (${ansAxe.join(', ')})`);

    check(errors.length === 0, `${tag}: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
