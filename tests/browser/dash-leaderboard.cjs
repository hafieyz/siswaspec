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
      return { stats: pos(v.querySelector('.stats-grid, .stat-card')), lb: pos(document.getElementById('dash-leaderboard')) };
    });
    ok(order.lb > order.stats, `${width}: order is stats, Leaderboard ${JSON.stringify(order)}`);
    ok((await t.p.textContent('#leaderboard-title').catch(() => '')).trim() === 'Leaderboard Universiti', `${width}: heading "Leaderboard Universiti"`);
    ok(/bukan penilaian kualiti universiti/.test(await t.p.textContent('#dash-leaderboard').catch(() => '')), `${width}: not-a-quality-ranking line`);
    ok(!!(await t.p.$('#dash-leaderboard details.qm-formula')), `${width}: score formula disclosure`);
    // The podium island (podium.cjs) or, until it mounts, the vanilla podium.
    await t.p.waitForFunction(() => document.querySelectorAll('#view-leaderboard .podium-island[data-podium-state="ready"] .podium-place, #view-leaderboard #podium .podium-bar').length === 3, null, { timeout: 3000 }).catch(() => {});
    ok(await t.p.$$eval('#view-leaderboard .podium-island[data-podium-state="ready"] .podium-place, #view-leaderboard #podium .podium-bar', (e) => e.length) === 3, `${width}: podium of 3`);
    ok(await t.p.$$eval('#ranking-tbody tr', (e) => e.length) === 10, `${width}: 10 rows on show`);
    ok(await t.p.$eval('#leaderboard-more', (e) => !e.open && !e.classList.contains('hidden')).catch(() => false), `${width}: ranks 11+ closed`);
    ok((await t.p.textContent('#leaderboard-more summary').catch(() => '')).trim() === 'Lihat kedudukan 11 dan seterusnya', `${width}: summary text`);
    await t.p.click('#leaderboard-more summary').catch(() => {});
    ok(await t.p.$eval('#ranking-more-tbody tr td', (e) => e.textContent.trim() === '#11').catch(() => false), `${width}: rank 11 inside the expander`);
    ok(await t.p.$$eval('#lb-almost .almost-card', (e) => e.length).catch(() => 0) === 2, `${width}: 2 waiting campuses, no tap needed`);
    ok(await t.p.isVisible('#lb-almost').catch(() => false), `${width}: waiting campuses on show`);
    await seed(t.p, 10, 2);
    ok(await t.p.$eval('#leaderboard-more', (e) => e.classList.contains('hidden')), `${width}: 10 ranked: no expander, whoever waits`);
    // Review Focus 5: exactly 10 ranked, none unranked: no empty expander.
    await seed(t.p, 10, 0);
    ok(await t.p.$eval('#leaderboard-more', (e) => e.classList.contains('hidden')).catch(() => false), `${width}: 10 ranked, 0 unranked: no expander`);
    ok(await t.p.$eval('#lb-almost', (e) => e.classList.contains('hidden')).catch(() => false), `${width}: nobody waiting: no section`);
    ok(await t.p.$$eval('#ranking-tbody tr', (e) => e.length) === 10, `${width}: all 10 on show`);
    if (width === 360) {
      // Page length (Ruling, Task 2): today's data (no university ranked yet)
      // stays within 2.0 screens (1.86 with the charts); a full top 10 within 2.75.
      const screens = () => t.p.evaluate(() => { document.querySelectorAll('#leaderboard-more').forEach((d) => { d.open = false; }); return document.querySelector('#view-leaderboard').getBoundingClientRect().height / 780; });
      await seed(t.p, 11, 2);
      const full = await screens();
      ok(full <= 2.75, `phone Leaderboard page with a full top 10 is ${full.toFixed(2)} screens (≤ 2.75)`);
      await t.p.reload(); await t.p.waitForTimeout(800);
      const today = await screens();
      ok(today <= 2.0, `phone Leaderboard page with today's data is ${today.toFixed(2)} screens (≤ 2.0)`);
    }
    await t.ctx.close();
  }

  // ---- Almost on the Leaderboard (docs/specs/leaderboard-almost.md)
  // counts: { university: number of reviews }
  const put = (p, counts) => p.evaluate((counts) => {
    app.state.reviewsStatus = 'ok';
    app.state.allSubmissions = Object.entries(counts).flatMap(([university, n]) => Array.from({ length: n }, (_, k) => ({ id: university + k, university, rating: 4, helpfulCount: 0, model: 'M', brand: 'B', course: 'C', price: 3000, ram: 16, gpu: 'iGPU' })));
    app.renderDashboard();
  }, counts);
  const UITM = 'Universiti Teknologi MARA', TAR = 'Tunku Abdul Rahman University of Management and Technology', UPTM = 'Universiti Poly-Tech Malaysia';
  const NOW = { [TAR]: 1, [UPTM]: 11, [UITM]: 2 };
  for (const [width, lang] of [[390, 'ms'], [1280, 'ms'], [1280, 'en']]) {
    const t = await page(browser, { width });
    const p = t.p, at = `${width} ${lang}`, en = lang === 'en';
    const text = (sel) => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    const open = async () => { await p.evaluate(() => app.switchTab('leaderboard')); await p.waitForTimeout(300); };
    if (en) await p.evaluate(() => I18n.setLang('en'));
    await p.waitForTimeout(en ? 800 : 0);
    await p.evaluate(() => app.loadUniversities());
    await open();
    await put(p, NOW);
    const cards = await p.$$eval('#lb-almost .almost-card', (e) => e.map((c) => c.innerText.replace(/\s+/g, ' ').trim()));
    ok(cards.length === 2 && cards[0].startsWith('UiTM ' + UITM) && cards[1].startsWith('TAR UMT ' + TAR), `${at}: closest first, short name first ${JSON.stringify(cards)}`);
    ok(en ? /\b1 more review\b(?!s)/.test(cards[0]) && /2 more reviews/.test(cards[1]) : /1 ulasan lagi/.test(cards[0]) && /2 ulasan lagi/.test(cards[1]), `${at}: how many more`);
    ok(await p.$$eval('#lb-almost .almost-card', (e) => e.map((c) => c.querySelectorAll('.almost-steps i.is-on').length + '/' + c.querySelectorAll('.almost-steps i').length).join()) === '2/3,1/3', `${at}: steps`);
    ok((en ? /Just 3 more reviews to open the podium/ : /Tinggal 3 ulasan lagi untuk buka podium/).test(await text('#lb-almost-note')), `${at}: podium line "${await text('#lb-almost-note')}"`);
    ok(await p.$eval('#leaderboard-insufficient', (e) => e.classList.contains('hidden')), `${at}: no "not enough data" box`);
    ok(!(await p.isVisible('#lb-almost img')), `${at}: podium empty: the mascot stands there, not here`);
    ok((await text('#ranking-tbody tr td:nth-child(2)')) === 'UPTM ' + UPTM, `${at}: table: short name, then full name`);
    if (width < 641) ok(await p.$eval('#ranking-tbody .uni-two', (e) => e.children[1].getBoundingClientRect().top >= e.children[0].getBoundingClientRect().bottom - 1), `${at}: table: full name under the short one`);
    ok((await p.$eval('#ranking-table-wrap th:nth-child(3)', (e) => e.textContent.trim())) === (en ? 'Reviews' : 'Ulasan'), `${at}: column says reviews`);
    const small = await p.$$eval('#lb-almost a, #lb-almost button:not(.hidden)', (e) => e.filter((x) => x.getBoundingClientRect().height < 43.5).map((x) => x.textContent));
    ok(small.length === 0, `${at}: tap targets 44px ${small}`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at}: no sideways scroll`);
    // A place no waiting campus can fill counts as 3.
    await put(p, { [UPTM]: 3, [UITM]: 2 });
    ok(/\b4\b/.test(await text('#lb-almost-note')), `${at}: 1 + 3 = 4 to open the podium`);
    await put(p, { [UPTM]: 3, [UITM]: 3, [TAR]: 3, X: 1 });
    ok(!/podium/.test(await text('#lb-almost-note')) && await p.isVisible('#lb-almost img'), `${at}: podium full: no podium line, mascot here`);
    // More than fit.
    await put(p, Object.fromEntries(Array.from({ length: 9 }, (_, i) => ['Kampus ' + (i + 1), i < 2 ? 1 : 2])));
    const max = width < 641 ? 3 : 6, n = () => p.$$eval('#lb-almost .almost-card', (e) => e.length);
    ok(await n() === max && (await text('#lb-almost-more')).includes(String(9 - max)), `${at}: ${max} first, button says ${9 - max}`);
    await p.click('#lb-almost-more');
    ok(await n() === 9 && await p.getAttribute('#lb-almost-more', 'aria-expanded') === 'true', `${at}: all 9`);
    await p.click('#lb-almost-more');
    ok(await n() === max, `${at}: fewer again`);
    // WhatsApp.
    await put(p, NOW);
    const wa = decodeURIComponent(await p.getAttribute('#lb-almost .almost-card a[href^="https://wa.me"]', 'href'));
    ok(wa.includes('UiTM') && wa.includes('1') && wa.endsWith(en ? 'https://siswaspecs.com/en/#/share' : 'https://siswaspecs.com/#/share'), `${at}: ${wa}`);
    // The form.
    const tap = async (name) => { await open(); await p.click(`#lb-almost [data-act="share-uni"][data-uni-name="${name}"]`); await p.waitForTimeout(400); };
    const form = () => p.evaluate(() => ({ hash: location.hash, uni: app.shareUniversity(), custom: app.uniCustomMode() }));
    await tap(UITM);
    let f = await form();
    ok(f.hash === '#/share' && f.uni === UITM && !f.custom, `${at}: form has UiTM ${JSON.stringify(f)}`);
    await tap(TAR);
    ok((await form()).uni === TAR, `${at}: another card replaces a name only a card filled in`);
    await p.fill('#share-university', 'UM'); await p.press('#share-university', 'Tab');
    const mine = (await form()).uni;
    await tap(UITM);
    ok(mine === 'Universiti Malaya' && (await form()).uni === mine, `${at}: the student's own choice stays (${mine})`);
    await p.evaluate(() => { app.resetUniversity(); });
    await put(p, { 'Kolej Contoh Tiada Dalam Senarai': 1 });
    await tap('Kolej Contoh Tiada Dalam Senarai');
    f = await form();
    ok(f.custom && f.uni === 'Kolej Contoh Tiada Dalam Senarai', `${at}: unlisted name in the free-text field ${JSON.stringify(f)}`);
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
