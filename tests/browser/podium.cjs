// The Leaderboard podium (owner, 2026-12-07): a React island in the style of
// 21st.dev's "Leaderboard Podium", built from scratch. Three blocks, 1st
// tallest, shown 2-1-3, short-name badges ("UTM", "UiTM", "UM") with a crown on
// 1st place, and scores that count up. It plays once, when it first comes into
// view, and stands still with reduced motion. While there is no real top 3 it
// shows an empty podium ("?"), never made-up data. The old vanilla podium
// stays as the fallback (ADR 0007), and the space is reserved so nothing
// below it moves when the island arrives.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const CHUNK = /\/islands\/c\/Podium-[^/]+\.js$/;

// Three universities with three reviews each: UTM 119, UiTM 90, UM 61.
const TOP3 = [['Universiti Teknologi Malaysia', 5, 10], ['Universiti Teknologi MARA', 4.5, 6], ['Universiti Malaya', 4, 2]];
const seed = (p, unis) => p.evaluate((unis) => {
  const subs = [];
  unis.forEach(([u, rating, helpful], k) => { for (let i = 0; i < 3; i++) subs.push({ id: `s${k}-${i}`, university: u, rating, helpfulCount: helpful, model: 'M', brand: 'B', course: 'C', price: 3000, ram: 16, gpu: 'iGPU' }); });
  app.state.allSubmissions = subs;
  app.renderLeaderboard();
}, unis);

async function open(browser, { width, theme = 'light', reduced = false, block = false, hold = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  await ctx.route(/railway\.app\/api\/(submissions|qa)$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  if (block) await ctx.route(CHUNK, (r) => r.abort());
  if (hold) await ctx.route(CHUNK, async (r) => { await hold; r.continue(); });
  await ctx.route(/\/index\.html$/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + '/index.html#/leaderboard');
  await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
  return { ctx, p, errors };
}
const state = (p) => p.$eval('[data-island="podium"]', (e) => e.dataset.islandState).catch(() => null);
const waitState = (p, s) => p.waitForFunction((s) => document.querySelector('[data-island="podium"]')?.dataset.islandState === s, s, { timeout: 15000 }).catch(() => {});
const places = (p) => p.$$eval('.podium-island .podium-place', (els) => els.map((li) => {
  const r = li.getBoundingClientRect(), b = li.querySelector('.podium-block').getBoundingClientRect();
  return {
    place: li.dataset.place, x: Math.round(r.left), badge: li.querySelector('.podium-badge')?.textContent.trim(),
    crown: !!li.querySelector('.podium-crown'), name: li.querySelector('.podium-name')?.textContent.trim(),
    uni: li.querySelector('.uni-link')?.getAttribute('data-uni') || null,
    score: li.querySelector('.podium-score')?.textContent.trim(), said: li.textContent.replace(/\s+/g, ' ').trim(),
    blockH: Math.round(b.height),
  };
}));

(async () => {
  const browser = await chromium.launch();

  for (const [width, theme] of [[1280, 'light'], [390, 'dark']]) {
    const tag = `${width}px ${theme}`;
    const { ctx, p, errors } = await open(browser, { width, theme });
    await waitState(p, 'mounted');
    check(await state(p) === 'mounted', `${tag}: the podium island mounts on the Leaderboard`);

    // No reviews yet: an empty podium, no made-up names.
    await p.waitForTimeout(1500);
    check(await p.$eval('.podium-island', (e) => e.dataset.podiumState).catch(() => null) === 'empty', `${tag}: with no ranking it shows the empty podium`);
    let ps = await places(p);
    check(ps.length === 3 && ps.every((x) => !x.uni) && !ps[0].badge && ps[1].badge === '?' && ps[2].badge === '?', `${tag}: the mascot's place and two "?" badges, no university (${JSON.stringify(ps.map((x) => x.badge))})`);
    check(ps.length === 3 && /Tempat pertama/.test(ps[0].said) && /belum ada/i.test(ps[0].said), `${tag}: screen readers hear "Tempat pertama: belum ada" (${ps[0] && ps[0].said})`);
    // Critique follow-up (owner, 2026-12-08): the empty podium shows only the
    // "?" badges; "Belum ada" and "–" are for screen readers, not repeated on screen.
    const shown = await p.evaluate(() => [...document.querySelectorAll('.podium-island .podium-head *')]
      .filter((e) => !e.children.length && /Belum ada|–/.test(e.textContent))
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== 'hidden'; })
      .map((e) => e.textContent.trim()));
    check(shown.length === 0, `${tag}: the empty podium shows only "?" badges (also on screen: ${JSON.stringify(shown)})`);
    // The podium is on top, above the "Belum ada ulasan graduan" card (owner, 2026-12-07).
    const tops = await p.evaluate(() => ({ podium: Math.round(document.querySelector('.podium-island').getBoundingClientRect().top), note: Math.round(document.getElementById('leaderboard-insufficient').getBoundingClientRect().top) }));
    check(tops.podium < tops.note, `${tag}: the podium sits above the "no reviews yet" card (${JSON.stringify(tops)})`);
    // Owner, 2026-12-08: the podium is the top of the Leaderboard page, right
    // under its title and above the stats cards. With no reviews the stats row
    // of zeros is hidden (site audit, D4: tests/browser/audit-ux.cjs), so only
    // the podium's place under the title is checked here.
    const top = await p.evaluate(() => { const r = (s) => Math.round(document.querySelector(s).getBoundingClientRect().top), b = (s) => Math.round(document.querySelector(s).getBoundingClientRect().bottom);
      const st = document.querySelector('#view-leaderboard .stats-row');
      return { title: b('#leaderboard-page-title'), podium: r('[data-island="podium"]'), stats: st.offsetParent ? r('#view-leaderboard .stats-row') : null }; });
    check(top.podium >= top.title && top.podium - top.title < 80 && (top.stats === null || top.podium < top.stats), `${tag}: the podium is right under the page title, above the stats (${JSON.stringify(top)})`);
    // No empty band above the empty podium: it holds only the height it needs.
    const gap = await p.evaluate(() => Math.round(document.querySelector('.podium-pal').getBoundingClientRect().top - document.getElementById('leaderboard-page-title').getBoundingClientRect().bottom));
    check(gap < 70, `${tag}: the empty podium starts close under the title (${gap}px below it)`);

    // A real top 3 arrives.
    await seed(p, TOP3);
    await p.waitForTimeout(2500);
    check(await p.$eval('.podium-island', (e) => e.dataset.podiumState).catch(() => null) === 'ready', `${tag}: with a top 3 it shows the filled podium`);
    ps = await places(p);
    check(ps.map((x) => x.place).join() === '1,2,3', `${tag}: read in order 1, 2, 3 (${ps.map((x) => x.place).join()})`);
    check(ps.length === 3 && ps[1].x < ps[0].x && ps[0].x < ps[2].x, `${tag}: shown 2-1-3, winner in the middle (${ps.map((x) => x.x).join()})`);
    check(ps.map((x) => x.badge).join() === 'UTM,UiTM,UM', `${tag}: short-name badges (${ps.map((x) => x.badge).join()})`);
    check(ps.map((x) => x.crown).join() === 'true,false,false', `${tag}: the crown is on 1st place only`);
    check(ps.map((x) => x.uni).join('|') === TOP3.map((t) => t[0]).join('|'), `${tag}: each place links its full university name`);
    check(ps.map((x) => x.score).join() === '119,90,61', `${tag}: the scores end on their real values (${ps.map((x) => x.score).join()})`);
    check(ps.length === 3 && ps[0].blockH > ps[1].blockH && ps[1].blockH > ps[2].blockH, `${tag}: 1st block tallest, then 2nd, then 3rd (${ps.map((x) => x.blockH).join()})`);
    // Critique follow-up: 3rd place's ring is bronze, its own colour, not
    // the gold of 1st (in dark mode --accent-deep is gold too).
    const rings = await p.evaluate(() => {
      const probe = (v) => { const d = document.createElement('div'); d.style.borderTop = `2px solid var(${v})`; document.body.appendChild(d); const c = getComputedStyle(d).borderTopColor; d.remove(); return c; };
      const ring = (n) => getComputedStyle(document.querySelector(`.podium-place[data-place="${n}"] .podium-badge`)).borderTopColor;
      return { third: ring(3), first: ring(1), bronze: probe('--bronze'), accent: probe('--accent'), deep: probe('--accent-deep') };
    });
    check(rings.third === rings.bronze && rings.third !== rings.first && rings.third !== rings.accent && rings.third !== rings.deep, `${tag}: 3rd place's ring is bronze (${JSON.stringify(rings)})`);
    check(ps.length === 3 && /Tempat pertama/.test(ps[0].said) && /119/.test(ps[0].said), `${tag}: place and score are in the accessible text (${ps[0] && ps[0].said})`);

    await p.click('.podium-island .podium-place[data-place="2"] .uni-link', { timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(500);
    check(await p.evaluate(() => { const m = document.querySelector('.modal.active, .modal.show, [role="dialog"]:not([hidden])'); return !!m && /Universiti Teknologi MARA/.test(m.textContent); }), `${tag}: clicking a name opens that university`);

    check(errors.length === 0, `${tag}: no page errors (${errors.join(' | ')})`);
    check(await p.evaluate(() => window.__csp.length) === 0, `${tag}: no CSP violations (${await p.evaluate(() => window.__csp.join(' | '))})`);
    await ctx.close();
  }

  // It plays: right after the top 3 arrives the scores are still counting,
  // and the 1st block is still rising.
  {
    const { ctx, p } = await open(browser, { width: 1280 });
    await waitState(p, 'mounted');
    await p.waitForTimeout(1500);
    await seed(p, TOP3);
    await p.waitForTimeout(200);
    const mid = await p.evaluate(() => ({ score: document.querySelector('.podium-place[data-place="1"] .podium-score')?.textContent.trim(), t: getComputedStyle(document.querySelector('.podium-place[data-place="1"] .podium-block')).transform }));
    check(mid.score !== '119' || mid.t !== 'none', `the podium animates in (at 200ms: score ${mid.score}, block ${mid.t})`);
    await p.waitForTimeout(2500);
    check(await p.$eval('.podium-place[data-place="1"] .podium-score', (e) => e.textContent.trim()) === '119', 'and settles on the real score');
    await ctx.close();
  }

  // Reduced motion: final at once, nothing moves.
  {
    const { ctx, p } = await open(browser, { width: 1280, reduced: true });
    await waitState(p, 'mounted');
    await p.waitForTimeout(500);
    await seed(p, TOP3);
    await p.waitForTimeout(120);
    const now = await p.evaluate(() => [...document.querySelectorAll('.podium-place')].map((li) => ({ s: li.querySelector('.podium-score').textContent.trim(), t: getComputedStyle(li.querySelector('.podium-block')).transform, o: getComputedStyle(li.querySelector('.podium-head')).opacity })));
    check(now.map((x) => x.s).join() === '119,90,61', `reduced motion: the scores show their values at once (${now.map((x) => x.s).join()})`);
    check(now.every((x) => (x.t === 'none' || x.t === 'matrix(1, 0, 0, 1, 0, 0)') && x.o === '1'), `reduced motion: blocks and names are in place at once (${JSON.stringify(now)})`);
    await ctx.close();
  }

  // No layout shift: what follows the podium stays put when the island
  // replaces the fallback, with and without a top 3.
  for (const filled of [false, true]) {
    for (const width of [1280, 390]) {
      const tag = `${width}px ${filled ? 'top 3' : 'empty'}`;
      let release;
      const hold = new Promise((r) => { release = r; });
      const { ctx, p } = await open(browser, { width, hold });
      await p.waitForFunction(() => app && app.state, null, { timeout: 10000 });
      await p.waitForTimeout(800);
      if (filled) await seed(p, TOP3);
      const below = () => p.evaluate(() => { const h = document.querySelector('[data-island="podium"]'); const r = h.getBoundingClientRect(); return { h: Math.round(r.height), next: Math.round(h.nextElementSibling.getBoundingClientRect().top) }; });
      const before = await below();
      check(await state(p) === 'loading' || await state(p) === 'waiting', `${tag}: measured before the island arrives (${await state(p)})`);
      release();
      await waitState(p, 'mounted');
      await p.waitForTimeout(2500);
      const after = await below();
      check(before.h === after.h && before.next === after.next, `${tag}: nothing below the podium moves (${JSON.stringify(before)} → ${JSON.stringify(after)})`);
      await ctx.close();
    }
  }

  // The island fails to load: the old podium still shows the top 3.
  {
    const { ctx, p } = await open(browser, { width: 1280, block: true });
    await waitState(p, 'failed');
    check(await state(p) === 'failed', 'blocked island: it reports failed');
    await seed(p, TOP3);
    const old = await p.$$eval('#podium .podium-bar .uni-link', (els) => els.map((e) => e.textContent.trim()));
    check(old.join('|') === TOP3.map((t) => t[0]).join('|'), `blocked island: the old podium shows the top 3 (${old.join('|')})`);
    await seed(p, []);
    check(await p.$eval('[data-island="podium"]', (e) => e.getBoundingClientRect().height) < 5, 'blocked island, no ranking: no empty space is held');
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
