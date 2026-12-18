// Desktop hero entry (owner, 2026-12-13: "Pilih kursus can remove"): the
// course + budget form and its "Pilih kursus" / "Tanya AI" switches are gone.
// - Desktop's full hero is two columns: the Headline, the Ask box and chips
//   on the left, the mascot on the right, all on one screen at 1366x800.
// - Advisor down, or out of messages before the first question: "Cuba Quick
//   Match" where the Ask box was, as on phones, with one line saying why when
//   out of messages; it opens Quick Match.
// - Back from the Compact hero stays on the Ask box.
const { chromium } = require('playwright');
const { page, check, failures } = require('./motion-chat.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');

const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const shows = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden'; }).catch(() => false);
const capped = (pg) => pg.route(/railway\.app\/health/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"capped":true}' }));

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop: the Ask box and chips, no form, no switches
  {
    const t = await page(browser, {});
    const { p } = t;
    await p.waitForTimeout(600);
    check(await p.$('#hero-finder') === null && await p.$('.hero-intro') === null, 'desktop: no course + budget form or its intro line in the page');
    check(await p.$('[data-act="hero-entry"]') === null, 'desktop: no "Pilih kursus" or "Tanya AI" switch in the page');
    check(await shows(p, '#hero-ask') && await shows(p, '.hero-chips'), 'desktop: the Ask box and chips show');
    check(!(await shows(p, '.hero-fallback')), 'desktop: no Quick Match button while the advisor is up');
    const cols = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      return { scene: r('.hero-scene').left, h1: r('#hero h1').right, ask: r('#hero-ask').right, wide: document.documentElement.scrollWidth <= innerWidth, fits: document.documentElement.scrollHeight <= innerHeight + 1 };
    });
    check(cols.scene >= cols.h1 - 1 && cols.scene >= cols.ask - 1, 'desktop: two columns, the mascot right of the Headline and the Ask box');
    check(cols.wide && cols.fits, 'desktop: no scrolling at 1366x800');
    await p.evaluate(() => { hero.setCompact(true); hero.setCompact(false); });
    check(await shows(p, '#hero-ask') && await shows(p, '.hero-chips'), 'back to the full hero: the Ask box and chips');
    check(t.errors.length === 0, `no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }

  // ---- Desktop and phones, out of messages before the first question:
  // "Cuba Quick Match" with one line saying why, on the first screen.
  for (const [width, height, label] of [[1366, 800, 'desktop'], [390, 844, 'phone']]) {
    const t = await page(browser, { width, before: capped });
    const { p } = t;
    await p.setViewportSize({ width, height });
    await p.waitForFunction(() => advisor.state.status === 'capped', null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(400);
    check(!(await shows(p, '#hero-ask')) && !(await shows(p, '.hero-chips')), `${label}, capped: no closed Ask box or chips`);
    check(await shows(p, '.hero-fallback-btn'), `${label}, capped: "Cuba Quick Match" shows`);
    const note = await p.$eval('.hero-fallback-note', (e) => ({ text: e.textContent.trim(), bottom: e.getBoundingClientRect().bottom, shown: !e.hidden && e.getClientRects().length > 0 })).catch(() => ({}));
    check(note.shown && note.text === 'Had harian AI telah dicapai. Cuba lagi esok.', `${label}, capped: one line says why (${note.text})`);
    check(note.bottom < height - 80, `${label}, capped: the line is on the first screen (${Math.round(note.bottom)})`);
    check(!(await shows(p, '#ai-answer')), `${label}, capped: no empty answer card`);
    if (label === 'desktop') {
      const pos = await p.evaluate(() => ({ btn: document.querySelector('.hero-fallback-btn').getBoundingClientRect().left, h1: document.querySelector('#hero h1').getBoundingClientRect().left }));
      check(Math.abs(pos.btn - pos.h1) < 4, `desktop, capped: the button lines up with the Headline (${Math.round(pos.btn)} vs ${Math.round(pos.h1)})`);
    }
    await t.ctx.close();
  }

  // ---- Advisor down on desktop: "Cuba Quick Match" opens Quick Match
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
    await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
    await serveFixtureApi(ctx, {});
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + '/index.html');
    await p.waitForFunction(() => document.getElementById('hero').classList.contains('is-ai-down'), null, { timeout: 15000 }).catch(() => {});
    check(await shows(p, '.hero-fallback-btn') && !(await shows(p, '#hero-ask')), 'advisor down, desktop: "Cuba Quick Match" instead of the Ask box');
    await p.click('.hero-fallback-btn');
    // Wait for the tab, not a fixed 400ms: the switch runs inside a view
    // transition, whose callback waits for a frame, and a long task early in
    // the load (the motion island) can hold that frame back about 450ms.
    await p.waitForFunction(() => app.state.activeTab === 'quickmatch', null, { timeout: 5000 }).catch(() => {});
    check(await p.evaluate(() => app.state.activeTab) === 'quickmatch', 'advisor down: the button opens Quick Match');
    check(errors.length === 0, `advisor down: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
