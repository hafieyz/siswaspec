// Dashboard AI spec, PR A: the graduate charts are gone and the Leaderboard
// shows the top 10 with the rest folded. Since 2026-12-05 it lives on its own
// Leaderboard page again (Utama is the hero only; leaderboard-page.cjs).
const { chromium } = require('playwright');
const { page, check } = require('./motion-chat.cjs');
const failures = [];
const ok = (cond, what) => { if (!cond) failures.push(what); check(cond, what); };

(async () => {
  const browser = await chromium.launch();

  // ---- Task 1: charts removed
  for (const width of [360, 1366]) {
    const t = await page(browser, { width });
    ok(!(await t.p.$('#analytics-container')), `${width}: no charts`);
    ok(!(await t.p.$('#analytics-tabs')), `${width}: no chart tabs`);
    ok(!/Analisis Data Graduan/.test(await t.p.textContent('#view-dashboard')), `${width}: "Analisis Data Graduan" heading gone`);
    await t.ctx.close();
  }

  // ---- Task 2: Leaderboard on the Dashboard
  // n universities with 3 contributions each (ranked), plus u with 1 (unranked).
  const seed = (p, n, u) => p.evaluate(([n, u]) => {
    const subs = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) subs.push({ university: 'U' + String(i + 1).padStart(2, '0'), rating: 5 - (i % 5) * 0.5, helpfulCount: 20 - i });
    for (let j = 0; j < u; j++) subs.push({ university: 'Kecil ' + (j + 1), rating: 4, helpfulCount: 0 });
    app.state.allSubmissions = subs.map((s, i) => Object.assign({ id: 'x' + i, model: 'M', brand: 'B', course: 'C', price: 3000, ram: 16, gpu: 'iGPU' }, s));
    app.renderDashboard();
  }, [n, u]);
  for (const width of [360, 1366]) {
    const t = await page(browser, { width });
    await t.p.evaluate(() => app.switchTab('leaderboard')); await t.p.waitForTimeout(500);
    await seed(t.p, 11, 2);
    const order = await t.p.evaluate(() => {
      const v = document.getElementById('view-leaderboard');
      const pos = (el) => el ? el.getBoundingClientRect().top + scrollY : -1;
      return { stats: pos(v.querySelector('.stats-grid, .stat-card')), lb: pos(document.getElementById('dash-leaderboard')), tips: pos(document.querySelector('.tips-container')) };
    });
    ok(order.lb > order.stats && order.tips > order.lb, `${width}: order is stats, Leaderboard, tips ${JSON.stringify(order)}`);
    ok((await t.p.textContent('#leaderboard-title').catch(() => '')).trim() === 'Leaderboard Universiti', `${width}: heading "Leaderboard Universiti"`);
    ok(/bukan penilaian kualiti universiti/.test(await t.p.textContent('#dash-leaderboard').catch(() => '')), `${width}: not-a-quality-ranking line`);
    ok(!!(await t.p.$('#dash-leaderboard details.qm-formula')), `${width}: score formula disclosure`);
    // The podium island (podium.cjs) or, until it mounts, the vanilla podium.
    await t.p.waitForFunction(() => document.querySelectorAll('#view-leaderboard .podium-island[data-podium-state="ready"] .podium-place, #view-leaderboard #podium .podium-bar').length === 3, null, { timeout: 3000 }).catch(() => {});
    ok(await t.p.$$eval('#view-leaderboard .podium-island[data-podium-state="ready"] .podium-place, #view-leaderboard #podium .podium-bar', (e) => e.length) === 3, `${width}: podium of 3`);
    ok(await t.p.$$eval('#ranking-tbody tr', (e) => e.length) === 10, `${width}: 10 rows on show`);
    ok(await t.p.$eval('#leaderboard-more', (e) => !e.open && !e.classList.contains('hidden')).catch(() => false), `${width}: "Lihat semua universiti" closed`);
    ok((await t.p.textContent('#leaderboard-more summary').catch(() => '')).trim() === 'Lihat semua universiti', `${width}: summary text`);
    await t.p.click('#leaderboard-more summary').catch(() => {});
    ok(await t.p.$eval('#ranking-more-tbody tr td', (e) => e.textContent.trim() === '#11').catch(() => false), `${width}: rank 11 inside the expander`);
    ok(await t.p.$$eval('#leaderboard-more #unranked-list li', (e) => e.length).catch(() => 0) === 2, `${width}: unranked list (2) inside the expander`);
    // Review Focus 5: exactly 10 ranked, none unranked: no empty expander.
    await seed(t.p, 10, 0);
    ok(await t.p.$eval('#leaderboard-more', (e) => e.classList.contains('hidden')).catch(() => false), `${width}: 10 ranked, 0 unranked: no expander`);
    ok(await t.p.$$eval('#ranking-tbody tr', (e) => e.length) === 10, `${width}: all 10 on show`);
    if (width === 360) {
      // Page length (Ruling, Task 2): today's data (no university ranked yet)
      // stays within 2.0 screens (1.86 with the charts); a full top 10 within 2.75.
      const screens = () => t.p.evaluate(() => { document.querySelectorAll('.tips-container details, #leaderboard-more').forEach((d) => { d.open = false; }); return document.querySelector('#view-leaderboard').getBoundingClientRect().height / 780; });
      await seed(t.p, 11, 2);
      const full = await screens();
      ok(full <= 2.75, `phone Leaderboard page with a full top 10 is ${full.toFixed(2)} screens (≤ 2.75)`);
      await t.p.reload(); await t.p.waitForTimeout(800);
      const today = await screens();
      ok(today <= 2.0, `phone Leaderboard page with today's data is ${today.toFixed(2)} screens (≤ 2.0)`);
    }
    await t.ctx.close();
  }

  // ---- Old links: #/leaderboard is the page again; anything after it too
  {
    const t = await page(browser, { width: 360 });
    const SITE = process.env.SITE || 'http://127.0.0.1:8765';
    const lands = async (hash, what) => {
      await t.p.goto(SITE + '/index.html' + hash);
      await t.p.waitForTimeout(1200);
      const st = await t.p.evaluate(() => ({ hash: location.hash, shown: !document.getElementById('view-leaderboard').classList.contains('hidden') }));
      ok(st.hash === '#/leaderboard' && st.shown, `${what} opens the Leaderboard page ${JSON.stringify(st)}`);
    };
    await lands('#/leaderboard', '#/leaderboard');
    await lands('#/leaderboard/x', '#/leaderboard/x');
    // One Back press from a #/leaderboard/x landing leaves the site (no extra history entry).
    await t.p.goto('about:blank');
    await t.p.goto(SITE + '/index.html#/leaderboard/x'); await t.p.waitForTimeout(1000);
    await t.p.goBack(); await t.p.waitForTimeout(500);
    ok(t.p.url() === 'about:blank', 'one Back press leaves the site: ' + t.p.url());
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(failures.length + ' failure(s)'); process.exit(1); }
  console.log('all ok');
})();
