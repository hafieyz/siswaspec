// Real data only (docs/specs/real-data-only.md): the site shows only what the
// API returns. Empty API → empty states with a call to action; API down → an
// error message with Cuba lagi; no sample reviews anywhere; the old
// localStorage copies are removed and never shown.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, { api = {}, storage, hold, width = 1280, height = 900 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap|slatic|lazada/, (r) => r.abort());
  const calls = { submissions: 0, qa: 0 };
  if (hold) {
    // Never answer: the page stays in its loading state.
    await ctx.route(/railway\.app\/api\/(submissions|qa)$/, () => {});
  } else {
    await serveFixtureApi(ctx, api);
    await ctx.route(/railway\.app\/api\/(submissions|qa)$/, (r) => { calls[/qa$/.test(r.request().url()) ? 'qa' : 'submissions']++; return r.fallback(); });
  }
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  if (storage) await p.addInitScript((s) => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); } }, storage);
  await p.goto(SITE + '/index.html');
  await p.waitForTimeout(hold ? 800 : 1500);
  return { ctx, p, errors, calls };
}
const text = (p, sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const go = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(500); };

(async () => {
  const browser = await chromium.launch();

  // ------------------------------------------------ nothing shipped ----
  {
    const seed = fs.readFileSync(path.join(__dirname, '../../dist/seedData.js'), 'utf8');
    check(!/laptopSubmissions|qaDiscussions/.test(seed), 'the shipped seedData.js has no sample reviews or Q&A');
    check(/survivalTips/.test(seed) && /courseRequirements/.test(seed), 'the shipped seedData.js keeps tips and course requirements');
    const html = fs.readFileSync(path.join(__dirname, '../../dist/index.html'), 'utf8');
    check(!/hero-lede[^<]*dan ulasan graduan/.test(html), 'the hero lede no longer promises graduate reviews');
  }

  // ------------------------------------------------ empty API ----
  {
    const t = await load(browser, { api: { submissions: [], qa: [] } });
    check(await t.p.evaluate(() => app.state.allSubmissions.length) === 0, 'an empty API list leaves no reviews in state (no samples)');
    check(await text(t.p, '#stat-reviews') === '0', `Dashboard reviews count is 0 (${await text(t.p, '#stat-reviews')})`);
    check(await text(t.p, '#stat-universities') === '0', 'Dashboard universities count is 0');
    check(await text(t.p, '#stat-rating') === '–', `Dashboard average rating is "–" (${await text(t.p, '#stat-rating')})`);
    // Owner, 2026-12-07: no second invite under the stats; the Leaderboard's
    // own card already has "Kongsi spesifikasi anda".
    check(await t.p.$eval('.stats-note', (e) => e.classList.contains('hidden') && getComputedStyle(e).display === 'none'), 'no stats note when there are no reviews yet');
    // No made-up top 3: the vanilla podium stays empty and hidden, and the
    // podium island (if it has mounted) shows its empty "?" podium.
    check(await t.p.evaluate(() => { const v = document.getElementById('podium'), i = document.querySelector('.podium-island');
      return (!v || (v.classList.contains('hidden') && !v.children.length)) && (!i || (i.dataset.podiumState === 'empty' && !i.querySelector('.uni-link'))); }), 'no made-up podium (empty until there is a real top 3)');
    const lb = await text(t.p, '#leaderboard-insufficient');
    check(/Belum ada ulasan graduan/.test(lb) && await t.p.$('#leaderboard-insufficient [data-arg="share"]') !== null, `Leaderboard invites a first review (${lb.slice(0, 80)})`);
    // With no reviews, a bare #/explore opens Cari Model (site audit, D1:
    // tests/browser/audit-ux.cjs); the Ulasan pane keeps its empty state.
    await go(t.p, '#/explore/reviews');
    const g = await text(t.p, '#explore-grid');
    check(/Belum ada ulasan graduan\. Jadilah yang pertama/.test(g), `Teroka → Ulasan shows the empty state (${g.slice(0, 80)})`);
    check(await t.p.$('#explore-grid [data-act="tab"][data-arg="share"]') !== null, 'Teroka empty state has a Kongsi button');
    // "Tanya AI tentang laptop untuk kursus anda" is a button like Kongsi, not
    // a text link (owner, 2026-12-06), side by side, 44px.
    const ai = await t.p.$eval('#explore-grid [data-act="ai-open"]', (b) => { const k = document.querySelector('#explore-grid [data-arg="share"]').getBoundingClientRect(), r = b.getBoundingClientRect(), s = getComputedStyle(b);
      return { text: b.textContent.trim(), tag: b.tagName, cls: b.className, deco: s.textDecorationLine, border: s.borderTopStyle, h: r.height, kh: k.height }; }).catch(() => null);
    check(ai && ai.tag === 'BUTTON' && ai.text === 'Tanya AI tentang laptop untuk kursus anda' && /btn-secondary/.test(ai.cls) && !/btn-link/.test(ai.cls)
      && ai.deco === 'none' && ai.border === 'solid' && ai.h >= 44 && Math.abs(ai.h - ai.kh) <= 1, `Teroka empty state: "Tanya AI…" is an outlined button like Kongsi (${JSON.stringify(ai)})`);
    await go(t.p, '#/qa');
    const q = await text(t.p, '#qa-list');
    check(/Belum ada soalan\. Tanya soalan pertama\./.test(q), `Q&A shows its empty state (${q})`);
    check(t.errors.length === 0, `no page errors ${t.errors.join(' | ')}`);
    await t.ctx.close();
  }

  // ------------------------------------------------ fixture API ----
  {
    const t = await load(browser);
    check(await t.p.evaluate(() => app.state.allSubmissions.length) === FIXTURE.submissions.length, 'reviews come from the API');
    check(await text(t.p, '#stat-reviews') === String(FIXTURE.submissions.length) || (await text(t.p, '#stat-reviews')).includes(String(FIXTURE.submissions.length)), 'Dashboard counts the API reviews');
    const note = await text(t.p, '.stats-note');
    check(note.includes(`${FIXTURE.submissions.length} ulasan graduan`), `stats note counts the API reviews (${note})`);
    await t.ctx.close();
  }

  // ------------------------------------------------ API down, Cuba lagi ----
  {
    const t = await load(browser, { api: { submissions: 503, qa: 'abort' } });
    await go(t.p, '#/explore');
    const g = await text(t.p, '#explore-grid');
    check(/Ulasan tidak dapat dimuatkan sekarang/.test(g), `Teroka shows the API-down message (${g.slice(0, 80)})`);
    check(await t.p.$('#explore-grid [data-act="reload-data"]') !== null, 'with a Cuba lagi button');
    check(await text(t.p, '#stat-reviews') === '–' && await text(t.p, '#stat-rating') === '–', 'Dashboard stats show "–" when the API is down');
    await go(t.p, '#/qa');
    check(/Soalan tidak dapat dimuatkan sekarang/.test(await text(t.p, '#qa-list')), 'Q&A shows its API-down message');
    check(await t.p.$('#qa-list [data-act="reload-data"]') !== null, 'Q&A has a Cuba lagi button');
    // The API comes back: Cuba lagi retries once and recovers.
    const before = { ...t.calls };
    await t.ctx.unroute(/railway\.app\/api\/(submissions|qa)$/);
    await serveFixtureApi(t.ctx);
    await t.p.click('#qa-list [data-act="reload-data"]');
    await t.p.waitForTimeout(1000);
    check(await t.p.$$eval('#qa-list .qa-item', (a) => a.length) === FIXTURE.qa.length, 'after Cuba lagi the Q&A list loads');
    await go(t.p, '#/explore');
    check(await t.p.$$eval('#explore-grid .laptop-card', (a) => a.length) > 0, 'after Cuba lagi the reviews load');
    check(before.submissions === 1 && before.qa === 1, `each endpoint was tried once on load, no retry loop (${JSON.stringify(before)})`);
    check(t.errors.length === 0, `no page errors ${t.errors.join(' | ')}`);
    await t.ctx.close();
  }

  // ------------------------------------------------ loading ----
  {
    const t = await load(browser, { hold: true });
    await go(t.p, '#/explore');
    check(/Memuatkan/.test(await text(t.p, '#explore-grid')), 'Teroka says it is loading while the API has not answered');
    check(!/Belum ada ulasan/.test(await text(t.p, '#explore-grid')), 'no empty-state flash while loading');
    await t.ctx.close();
  }

  // ------------------------------------------------ old localStorage copies ----
  {
    const fake = [{ ...FIXTURE.submissions[0], id: 'old-local', laptopModel: 'Model Lama Tempatan' }];
    const real = FIXTURE.submissions[3].id;
    const t = await load(browser, {
      api: { submissions: FIXTURE.submissions.slice(1) },
      storage: {
        siswaSpecs_submissions: JSON.stringify(fake),
        siswaSpecs_qa: JSON.stringify([]),
        siswaSpecs_schema: '2',
        siswaSpecs_compare: JSON.stringify([FIXTURE.submissions[0].id, real])
      }
    });
    check(!(await t.p.evaluate(() => app.state.allSubmissions.some((s) => s.id === 'old-local'))), 'a stored copy of the reviews is never shown');
    const keys = await t.p.evaluate(() => ['siswaSpecs_submissions', 'siswaSpecs_qa', 'siswaSpecs_schema'].filter((k) => localStorage.getItem(k) !== null));
    check(keys.length === 0, `old copies are removed from localStorage (${keys.join(', ')})`);
    const cmp = await t.p.evaluate(() => app.state.compareList);
    check(JSON.stringify(cmp) === JSON.stringify([real]), `a Bandingkan pick survives until the API resolves it; unknown ids are dropped (${JSON.stringify(cmp)})`);
    await t.p.evaluate(() => app.saveToStorage());
    check(await t.p.evaluate(() => localStorage.getItem('siswaSpecs_submissions')) === null, 'saving never writes the reviews back');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
