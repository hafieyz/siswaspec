// Mobile round PR 3: the phone bottom bar and the "Lagi" sheet. Since the
// Dashboard AI spec, Tanya AI lands in the Dashboard's ask box. Since
// 2026-12-05 Leaderboard takes Tanya AI's slot in the bar and the header.
// Since 2026-12-08 the dock island (tests/browser/dock.cjs) takes the bar's
// place on phones; these checks hold for both, whichever is showing.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
// The old bar's items or the dock's tiles, whichever is showing.
const ITEMS = '#bottom-nav .bottom-nav-item, #bottom-nav [data-tile]';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function open(browser, { width = 360, height = 780, ai = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route(/railway\.app/, (r) => {
    const url = r.request().url();
    if (url.endsWith('/health')) return ai
      ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
      : r.abort();
    if (url.endsWith('/event')) return r.fulfill({ status: 204 });
    return r.abort();
  });
  await ctx.route(/shopee|susercontent|openstreetmap/, (r) => r.abort());
  // AI off: serve advisor.js with its public switch turned off and no ?ai=1,
  // which is how the site hides every AI entry point.
  if (!ai) await ctx.route(/\/advisor\.js/, async (r) => {
    const res = await r.fetch();
    const body = (await res.text()).replace(/AI_PUBLIC\s*=\s*true/, 'AI_PUBLIC = false');
    return r.fulfill({ response: res, body });
  });
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(SITE + '/index.html');
  await p.waitForTimeout(700);
  return { ctx, p, errors };
}
const shown = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
const focused = (p) => p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.getAttribute('data-arg') || a.className) : null; });

(async () => {
  const browser = await chromium.launch();

  // ---- Phone, AI on
  const { p, errors } = await open(browser);
  check(await shown(p, '#bottom-nav'), 'bar is visible on a phone');
  const items = await p.$$eval(ITEMS, (els) => els.filter((e) => e.offsetParent !== null).map((e) => (e.matches('[data-tile]') ? e.getAttribute('aria-label') : e.textContent.trim())));
  check(items.join('|') === 'Utama|Ulasan|Quick Match|Bantuan|Lagi', 'five items in order: ' + items.join(' · '));
  for (const sel of ['.menu-toggle', '#nav-tabs']) check(!(await shown(p, sel)), `${sel} hidden on a phone`);
  check(await shown(p, '#theme-toggle') && await shown(p, '.lang-switch-nav'), 'phone: the header keeps the theme button and BM | EN');
  const bar = await p.$eval('#bottom-nav', (e) => { const r = e.getBoundingClientRect(); return { bottom: r.bottom, h: r.height }; });
  check(Math.abs(bar.bottom - 780) < 1 && bar.h >= 44, `bar sits at the bottom edge, ${bar.h}px tall`);

  await p.click('#bottom-nav [data-arg="explore"]');
  await p.waitForTimeout(300);
  check(await p.$eval('#bottom-nav [data-arg="explore"]', (e) => e.getAttribute('aria-current')) === 'page', 'Ulasan gets aria-current after tapping it');
  check(await p.$eval('#bottom-nav [data-arg="dashboard"]', (e) => !e.hasAttribute('aria-current')), 'Utama loses aria-current');
  check(await shown(p, '#view-explore'), 'Ulasan Graduan shows');

  // Last item on the page is not hidden behind the bar.
  const covered = await p.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); const f = document.querySelector('footer') || document.querySelector('main').lastElementChild; return f.getBoundingClientRect().bottom > document.getElementById('bottom-nav').getBoundingClientRect().top + 1; });
  check(!covered, 'the end of the page scrolls clear of the bar');
  await p.evaluate(() => scrollTo(0, 0));

  // ---- Lagi sheet
  await p.click('#bottom-nav-more');
  await p.waitForTimeout(300);
  const sheet = await p.$eval('#more-sheet', (e) => ({ role: e.getAttribute('role'), modal: e.getAttribute('aria-modal') }));
  check(sheet.role === 'dialog' && sheet.modal === 'true', 'Lagi opens a modal dialog');
  check(await p.evaluate(() => document.getElementById('more-sheet').contains(document.activeElement)), 'focus moves into the sheet');
  check(await p.$eval('#bottom-nav-more', (e) => e.getAttribute('aria-expanded')) === 'true', 'Lagi has aria-expanded=true');
  check(!(await shown(p, '#bottom-nav')), 'bar hides while the sheet is open');
  const rows = await p.$$eval('#more-sheet .more-item', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  check(['Bandingkan', 'Kongsi', 'Q&A'].every((t) => rows.some((r) => r.startsWith(t))), 'sheet lists ' + rows.join(', '));
  check(!rows.some((r) => /Mod gelap|Bahasa/.test(r)), 'the sheet no longer repeats dark mode or language (they are in the header)');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  check(await focused(p) === 'bottom-nav-more', 'Escape closes it and focus returns to Lagi');

  await p.click('#bottom-nav-more'); await p.waitForTimeout(250);
  await p.click('#more-sheet [data-arg="qa"]'); await p.waitForTimeout(300);
  check(await shown(p, '#view-qa') && !(await shown(p, '#more-sheet')), 'choosing Q&A closes the sheet and shows Q&A');
  check(await p.$eval('#bottom-nav-more', (e) => e.classList.contains('active') || e.dataset.current === 'true'), 'Lagi is marked while a Lagi page is showing');

  const before = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  await p.click('#theme-toggle'); await p.waitForTimeout(200);
  const after = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const pressed = await p.$eval('#theme-toggle', (e) => e.getAttribute('aria-pressed'));
  check(before !== after && pressed === String(after === 'dark'), `phone: the header theme button toggles (${before} -> ${after}, aria-pressed ${pressed})`);

  // Compare count reaches the sheet.
  await p.evaluate(() => { app.toggleCompare(app.state.allSubmissions[0].id, true); app.toggleCompare(app.state.allSubmissions[1].id, true); });
  check((await p.$eval('#more-compare-count', (e) => e.textContent.trim())) === '2', 'Bandingkan row shows the count (2)');

  // lagi-resize-closes
  await p.click('#bottom-nav-more'); await p.waitForTimeout(250);
  await p.setViewportSize({ width: 1024, height: 780 }); await p.waitForTimeout(300);
  const after1024 = await p.evaluate(() => ({ open: document.getElementById('more-sheet').classList.contains('is-open'), locked: document.body.classList.contains('sheet-open') }));
  check(!after1024.open && !after1024.locked, 'widening past 640px closes the sheet and unlocks the page');
  await p.setViewportSize({ width: 360, height: 780 }); await p.waitForTimeout(200);

  // ---- Leaderboard is in Lagi (docs/specs/menu.md); a Tanya AI link
  // elsewhere still lands in the Utama box (no chat panel)
  await p.click('#bottom-nav-more'); await p.waitForTimeout(300); await p.click('#more-sheet [data-arg="leaderboard"]'); await p.waitForTimeout(400);
  check(await shown(p, '#view-leaderboard') && await p.$eval('#more-sheet [data-arg="leaderboard"]', (e) => e.getAttribute('aria-current')) === 'page', 'Leaderboard opens from Lagi and is marked there');
  check(!(await p.$('#bottom-nav-ai')), 'no Tanya AI item in the bar');
  await p.evaluate(() => app.switchTab('explore')); await p.waitForTimeout(300);
  await p.evaluate(() => advisor.focusAsk('nav'));
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'hero-input', null, { timeout: 2000 }).catch(() => {});
  check(await focused(p) === 'hero-input' && await shown(p, '#view-dashboard'), 'a Tanya AI link lands focused in the Utama box');
  check(!(await p.$('#ai-panel')), 'no chat panel');
  check(!(await shown(p, '#bottom-nav')), 'the bar steps aside while the Ask box has focus (Answer screen)');
  await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(450);
  check(await shown(p, '#bottom-nav'), 'and comes back once it loses focus');
  // Back with a sheet open: the sheet closes and the page is usable (review finding).
  await p.evaluate(() => app.switchTab('explore')); await p.waitForTimeout(300);
  await p.click('#filter-open'); await p.waitForTimeout(250);
  await p.goBack(); await p.waitForTimeout(400);
  const back = await p.evaluate(() => ({ sheet: !!app._openSheet, locked: document.body.classList.contains('sheet-open') }));
  check(!back.sheet && !back.locked, 'Back with the filter sheet open closes it and unlocks the page');
  check(await shown(p, '#bottom-nav'), 'the bar is back after Back');

  // Tanya AI reached with the Lagi sheet open: the sheet closes first.
  await p.click('#bottom-nav-more'); await p.waitForTimeout(250);
  await p.evaluate(() => advisor.focusAsk('nav'));
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'hero-input', null, { timeout: 2000 }).catch(() => {});
  check(await p.evaluate(() => !app._openSheet && !document.body.classList.contains('sheet-open')) && await focused(p) === 'hero-input', 'Tanya AI with a sheet open closes the sheet and lands in the box');

  check(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
  await p.context().close();

  // ---- bar-without-ai
  const off = await open(browser, { ai: false });
  const offItems = await off.p.$$eval(ITEMS, (els) => els.filter((e) => e.offsetParent !== null).map((e) => { const row = e.parentElement, cs = getComputedStyle(row); return { t: e.matches('[data-tile]') ? e.getAttribute('aria-label') : e.textContent.trim(), w: e.getBoundingClientRect().width, row: row.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), gap: parseFloat(cs.columnGap) || 0 }; }));
  check(offItems.map((i) => i.t).join('|') === 'Utama|Ulasan|Quick Match|Bantuan|Lagi', 'AI off: the same five items (Leaderboard is not an AI item)');
  const total = offItems.reduce((a, i) => a + i.w, 0) + (offItems[0]?.gap || 0) * (offItems.length - 1);
  check(offItems.length > 0 && Math.abs(total - offItems[0].row) < 2, `AI off: the items fill their row (${Math.round(total)} of ${Math.round(offItems[0]?.row)}px)`);
  await off.ctx.close();

  // ---- Desktop unchanged
  const desk = await open(browser, { width: 1366 });
  check(!(await shown(desk.p, '#bottom-nav')) && !(await shown(desk.p, '#more-sheet')), 'desktop: no bar, no sheet');
  // (The round chat button hides on the homepage while the hero prompt is in view, so check on Ulasan Graduan.)
  await desk.p.evaluate(() => app.switchTab('explore')); await desk.p.waitForTimeout(400);
  check(await shown(desk.p, '#nav-tabs') && await shown(desk.p, '#theme-toggle') && !(await desk.p.$('#ai-fab')), 'desktop: nav tabs and theme toggle there; no floating chat button');
  await desk.p.evaluate(() => app.switchTab('explore')); await desk.p.waitForTimeout(300);
  check(!(await desk.p.$('.nav-tabs .nav-ai')), 'desktop: no Tanya AI in the header');
  await desk.p.click('#tab-leaderboard'); await desk.p.waitForTimeout(400);
  check(await shown(desk.p, '#view-leaderboard'), 'desktop: the header Leaderboard opens its page');
  await desk.ctx.close();

  // The Kedai map never draws over the bottom bar or the header when it
  // scrolls under them (Leaflet's own z-indexes, 400-1000, must stay inside
  // the map). Checked where the zoom control (z-index 800) is.
  // A short screen, so the bottom of the map can still sit behind the bar.
  {
    const { ctx, p } = await open(browser, { width: 390, height: 560 });
    await p.evaluate(() => app.switchTab('explore'));
    await p.evaluate(() => app.switchTab('explore', 'shops'));
    await p.click('#shop-map-toggle'); // phones: the map opens on request
    await p.waitForSelector('#shop-map .leaflet-control-attribution', { timeout: 10000 });
    // Scroll so a Leaflet control sits behind the bar, then ask what is on top there.
    const onTop = async (control, bar) => {
      const c = await p.$eval(control, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + window.scrollY + r.height / 2 }; });
      const barY = await p.$eval(bar, (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
      await p.evaluate((y) => window.scrollTo(0, y), c.y - barY);
      await p.waitForTimeout(150);
      return p.evaluate(({ control, x, y, bar }) => {
        const r = document.querySelector(control).getBoundingClientRect();
        return { behind: r.top <= y && r.bottom >= y, bar: !!document.elementFromPoint(x, y)?.closest(bar) };
      }, { control, x: c.x, y: barY, bar });
    };
    // Phone: the map sits on top and the shop list below it, full width.
    const lay = await p.evaluate(() => {
      const m = document.querySelector('#shop-map').getBoundingClientRect();
      const l = document.querySelector('#shop-list').getBoundingClientRect();
      return { mapBottom: m.bottom, listTop: l.top, mapW: m.width, listW: l.width, vw: document.documentElement.clientWidth, mapH: m.height };
    });
    check(lay.listTop >= lay.mapBottom, `phone: the shop list is below the map (map ends ${Math.round(lay.mapBottom)}, list starts ${Math.round(lay.listTop)})`);
    check(lay.mapW > lay.vw * 0.8 && lay.listW > lay.vw * 0.8, `phone: map and list are full width (${Math.round(lay.mapW)} / ${Math.round(lay.listW)} of ${lay.vw})`);
    check(lay.mapH <= 320, `phone: the map is short so the list shows below it (${Math.round(lay.mapH)}px)`);
    const low = await onTop('#shop-map .leaflet-control-attribution', '#bottom-nav');
    check(low.behind, 'setup: a map control is scrolled behind the bottom bar');
    check(low.bar, 'phone: the Kedai map scrolls under the bottom bar, not over it');
    const high = await onTop('#shop-map .leaflet-control-zoom', '.navbar');
    check(high.behind, 'setup: a map control is scrolled behind the header');
    check(high.bar, 'phone: the Kedai map scrolls under the header, not over it');
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
