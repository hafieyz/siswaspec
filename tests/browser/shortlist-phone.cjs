// Mobile round PR 3: on phones the compare bar is one compact row,
// "2 dipilih · [Bandingkan] [WhatsApp] [✕]", sitting just above the bottom bar.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

(async () => {
  const browser = await chromium.launch();
  for (const width of [360, 320]) {
    const ctx = await browser.newContext({ viewport: { width, height: 700 } });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: SITE });
    await ctx.route(/railway\.app|shopee|susercontent|openstreetmap/, (r) => r.abort());
    await serveFixtureApi(ctx); // reviews and Q&A come from the API only
    const p = await ctx.newPage();
    const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(700); await p.click('#reviews-all'); /* the plain cards */
    await p.locator('.compare-check').nth(0).click();
    await p.locator('.compare-check').nth(1).click();
    await p.waitForTimeout(300);

    const g = await p.evaluate(() => {
      const bar = document.getElementById('shortlist-bar').getBoundingClientRect();
      const nav = document.getElementById('bottom-nav').getBoundingClientRect();
      const btns = [...document.querySelectorAll('#shortlist-bar button')].filter((b) => b.offsetParent !== null)
        .map((b) => { const r = b.getBoundingClientRect(); return { name: b.getAttribute('aria-label') || b.textContent.trim(), w: r.width, h: r.height, top: r.top }; });
      return { bar: { top: bar.top, bottom: bar.bottom, h: bar.height }, navTop: nav.top, btns,
        // Visible words only: the narrowest layout keeps "dipilih" for screen readers but clips it.
        label: [...document.querySelectorAll('#shortlist-bar-label span')].filter((e) => e.getBoundingClientRect().width > 1 && getComputedStyle(e).display !== 'none').map((e) => e.textContent).join('').trim(),
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    check(Math.abs(g.bar.bottom - g.navTop) < 1, `${width}px: compare bar sits directly on the bottom bar (gap ${Math.round(g.navTop - g.bar.bottom)}px)`);
    check(g.bar.h <= 64, `${width}px: one row (${Math.round(g.bar.h)}px tall)`);
    check(g.btns.length === 3 && new Set(g.btns.map((b) => Math.round(b.top))).size === 1, `${width}px: three actions in one row: ${g.btns.map((b) => b.name).join(' · ')}`);
    check(g.btns.every((b) => b.h >= 44 && b.w >= 44), `${width}px: each action at least 44x44`);
    check(g.label === (width <= 340 ? '2' : '2 dipilih'), `${width}px: label reads "${g.label}"`);
    check(g.over <= 0, `${width}px: no sideways scroll`);

    // Share sends the comparison by WhatsApp (owner, 2026-12-07; details in compare-polish.cjs).
    await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; });
    await p.click('#shortlist-bar [data-act="compare-share"]'); await p.waitForTimeout(300);
    const opened = await p.evaluate(() => window.__opened[0] || '');
    check(opened.startsWith('https://wa.me/?text='), `${width}px: share opens WhatsApp (${opened.slice(0, 40)})`);
    // A toast (here "Ditambah ke ruang perbandingan.") clears the compare bar too.
    // Sonner's toast once the toaster island has mounted, else the fallback #toast.
    const tb = await p.evaluate(() => { const t = document.querySelector('[data-sonner-toast][data-front="true"]:not([data-removed="true"])') || document.querySelector('.toast'); return t.getBoundingClientRect().bottom; });
    check(tb <= g.bar.top + 1, `${width}px: toast sits above the compare bar`);

    await p.click('#shortlist-bar [data-act="tab"][data-arg="compare"]'); await p.waitForTimeout(300);
    check(await p.evaluate(() => !document.getElementById('view-compare').classList.contains('hidden')), `${width}px: Bandingkan opens the compare view`);
    await p.click('#shortlist-bar [data-act="compare-clear"]'); await p.waitForTimeout(300);
    check(await p.evaluate(() => document.getElementById('shortlist-bar').classList.contains('hidden')), `${width}px: clear empties the list and hides the bar`);
    check(errors.length === 0, `${width}px: no page errors ${JSON.stringify(errors)}`);
    await ctx.close();
  }

  // Desktop keeps the full bar.
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
  await ctx.route(/railway\.app|shopee|susercontent|openstreetmap/, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  await p.goto(SITE + '/index.html#explore'); await p.waitForTimeout(700); await p.click('#reviews-all'); /* the plain cards */
  await p.locator('.compare-check').nth(0).click(); await p.waitForTimeout(200);
  const d = await p.evaluate(() => ({ label: document.getElementById('shortlist-bar-label').innerText.trim(),
    text: [...document.querySelectorAll('#shortlist-bar button')].map((b) => b.innerText.trim()).join('|'),
    bottom: document.getElementById('shortlist-bar').getBoundingClientRect().bottom }));
  check(d.label === '1 laptop dipilih', `desktop: label "${d.label}"`);
  check(d.text === 'Bandingkan|Kongsi di WhatsApp|Kosongkan', `desktop: buttons keep their words (${d.text})`);
  check(Math.abs(d.bottom - 800) < 1, 'desktop: bar at the bottom edge');
  await ctx.close();

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
