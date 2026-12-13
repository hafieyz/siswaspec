// Utama is the hero only; the rest moves to a Leaderboard page (owner's
// decision, 2026-12-05). Leaderboard replaces "Tanya AI" in the top nav and in
// the phones' bottom bar. Utama has no footer; every other page keeps it.
const { chromium } = require('playwright');
const { page } = require('./motion-chat.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const shown = (t, sel) => t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).display !== 'none'; }).catch(() => false);
const within = (t, sel, view) => t.p.evaluate(([s, v]) => { const e = document.querySelector(s); return !!e && !!e.closest('#view-' + v); }, [sel, view]);

(async () => {
  const browser = await chromium.launch();

  for (const [width, height] of [[1280, 720], [1366, 900], [390, 844], [360, 740]]) {
    const tag = `${width}px`;
    const t = await page(browser, { width });
    await t.p.setViewportSize({ width, height });
    await t.p.goto(SITE + '/index.html#/dashboard'); await t.p.waitForTimeout(1200);
    // Measure the fullest Utama: with the review strip in (the fixture has
    // reviews). Without this wait the check passed only when the reviews
    // happened to arrive late.
    await t.p.waitForSelector('.hero.has-strip', { timeout: 5000 }).catch(() => {});

    // Utama: the hero only, filling the screen; no footer.
    const moved = ['.stats-row', '.stats-note', '#dash-leaderboard', '.tips-container'];
    for (const sel of moved) check(await within(t, sel, 'leaderboard'), `${tag}: ${sel} lives on the Leaderboard page`);
    check(!(await shown(t, '.site-footer')), `${tag}: Utama has no footer`);
    const fill = await t.p.evaluate(() => {
      const h = document.getElementById('hero').getBoundingClientRect();
      const nav = document.getElementById('bottom-nav');
      const navTop = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().top : innerHeight;
      return { bottom: Math.round(h.bottom), limit: Math.round(navTop), scroll: document.documentElement.scrollHeight - innerHeight };
    });
    check(fill.bottom <= fill.limit && fill.limit - fill.bottom <= 40, `${tag}: the hero fills the screen (ends ${fill.limit - fill.bottom}px above the bottom)`);
    check(fill.scroll <= 2, `${tag}: Utama does not scroll (${fill.scroll}px)`);
    // page() puts the desktop hero in Tanya AI mode; the course + budget form
    // (what a visitor sees first) must fit too.
    const formScroll = await t.p.evaluate(() => { hero.setEntry('finder'); return document.documentElement.scrollHeight - innerHeight; });
    check(formScroll <= 2, `${tag}: Utama does not scroll on the course + budget form either (${formScroll}px)`);
    await t.p.evaluate(() => hero.setEntry('ask'));

    // Navigation: Leaderboard, no "Tanya AI".
    if (width > 640) {
      const nav = await t.p.$$eval('#nav-tabs > .nav-tab, #nav-tabs > .nav-group > .nav-tab', (els) => els.filter((e) => e.offsetParent !== null).map((e) => (e.matches('[data-tile]') ? e.getAttribute('aria-label') : e.textContent.trim())));
      check(JSON.stringify(nav) === JSON.stringify(['Utama', 'Teroka', 'Quick Match', 'Bandingkan', 'Leaderboard', 'Komuniti']), `${tag}: top nav reads ${nav.join(' | ')}`);
      await t.p.click('#tab-leaderboard');
    } else {
      const bar = await t.p.$$eval('#bottom-nav .bottom-nav-item, #bottom-nav [data-tile]', (els) => els.filter((e) => getComputedStyle(e).display !== 'none').map((e) => (e.matches('[data-tile]') ? e.getAttribute('aria-label') : e.textContent.trim())));
      check(JSON.stringify(bar) === JSON.stringify(['Utama', 'Teroka', 'Leaderboard', 'Quick Match', 'Lagi']), `${tag}: bottom bar reads ${bar.join(' | ')}`);
      const cut = await t.p.$$eval('#bottom-nav .bottom-nav-item span, #bottom-nav [data-tile-label]', (els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      check(cut.length === 0, `${tag}: no bottom-bar label is cut off (${cut.join(', ')})`);
      await t.p.click('#bottom-nav [data-arg="leaderboard"]');
    }
    await t.p.waitForTimeout(800);

    // The Leaderboard page: heading, then stats, leaderboard, tips; footer back.
    check(await t.p.evaluate(() => location.hash) === '#/leaderboard', `${tag}: the Leaderboard page is #/leaderboard`);
    const order = await t.p.evaluate(() => ['#view-leaderboard h1', '.stats-row', '#dash-leaderboard', '.tips-container'].map((s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top) : -1; }));
    check(order.every((y, i) => y >= 0 && (i === 0 || y > order[i - 1])), `${tag}: heading, stats, leaderboard, tips in that order (${order.join(', ')})`);
    check((await t.p.textContent('#view-leaderboard h1')).trim() === 'Leaderboard', `${tag}: the page is headed "Leaderboard"`);
    check(await shown(t, '.site-footer'), `${tag}: the Leaderboard page keeps the footer`);
    check(!(await shown(t, '#hero')), `${tag}: no hero on the Leaderboard page`);
    const current = width > 640
      ? await t.p.$eval('#tab-leaderboard', (e) => e.getAttribute('aria-current'))
      : await t.p.$eval('#bottom-nav [data-arg="leaderboard"]', (e) => e.getAttribute('aria-current'));
    check(current === 'page', `${tag}: the Leaderboard nav item is marked current`);
    check(t.errors.length === 0, `${tag}: no page errors ${t.errors.join(' | ')}`);
    await t.ctx.close();
  }

  // Old links and other pages.
  {
    const t = await page(browser, { width: 1366 });
    await t.p.goto(SITE + '/index.html#/leaderboard/anything'); await t.p.waitForTimeout(1000);
    check(await shown(t, '#view-leaderboard') && !(await shown(t, '#view-dashboard')), 'an old #/leaderboard link opens the Leaderboard page');
    await t.p.goto(SITE + '/index.html#/explore'); await t.p.waitForTimeout(800);
    check(await shown(t, '.site-footer'), 'other pages keep the footer');
    // A "Tanya AI tentang laptop..." link elsewhere still opens Utama with the cursor in the box.
    await t.p.evaluate(() => { const b = document.createElement('button'); b.setAttribute('data-act', 'ai-open'); b.id = 'probe-ai'; b.textContent = 'x'; document.getElementById('view-explore').appendChild(b); });
    await t.p.click('#probe-ai'); await t.p.waitForTimeout(1500);
    check(await t.p.evaluate(() => location.hash) === '#/dashboard' && await t.p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input'), 'a Tanya AI link elsewhere opens Utama with the cursor in the box');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
