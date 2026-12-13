// Design-fixes round (from the Dashboard design critique, stacked on Dashboard
// AI): control border contrast, empty "Tanya", tips alignment, desktop target
// sizes, skip link and landmarks, Malay wording, "Utama", theme toggle
// placement, the "Kongsi ulasan anda" line, axe.
const fs = require('fs');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, width, height, scheme) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme || 'light' });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap|slatic/, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(1500);
  // The Ask box checks below: on desktop it sits behind "Tanya AI" (the full
  // hero opens on the course + budget form, Choice 2 mockup, 2026-12-12).
  await p.evaluate(() => hero.setEntry('ask'));
  return { ctx, p, errors };
}

// Contrast of a CSS colour pair, computed in the page (handles oklch()).
async function contrast(p, sel, prop, bgVar) {
  return p.evaluate(([sel, prop, bgVar]) => {
    const rgb = (c) => { const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const el = document.querySelector(sel);
    const fg = getComputedStyle(el)[prop];
    const bg = getComputedStyle(document.documentElement).getPropertyValue(bgVar).trim();
    const [a, b] = [lum(rgb(fg)), lum(rgb(bg))].sort((m, n) => n - m);
    return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
  }, [sel, prop, bgVar]);
}

async function axe(p) {
  await p.addScriptTag({ content: fs.readFileSync(AXE, 'utf8') });
  return p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => v.id));
}

(async () => {
  const browser = await chromium.launch();

  // ---------------------------------------------------------------- desktop, light ----
  {
    const { ctx, p, errors } = await load(browser, 1280, 720);
    for (const [sel, name] of [['#hero-ask', 'ask box'], ['.hero-chip', 'example chip'], ['.hero-control', 'course + budget field'], ['#search-input', 'text input'], ['.shop-chip', 'shop filter chip']]) {
      for (const bg of ['--paper', '--card']) {
        const r = await contrast(p, sel, 'borderTopColor', bg);
        check(r >= 3, `light: ${name} border vs ${bg} is at least 3:1 (${r}:1)`);
      }
    }

    // Empty "Tanya": a message under the box, announced, cleared on typing.
    await p.click('#hero-ask .hero-ask-send'); await p.waitForTimeout(200);
    const hint = await p.evaluate(() => {
      const h = document.getElementById('hero-ask-hint');
      const input = document.getElementById('hero-input');
      return h && { text: h.textContent.trim(), shown: !h.hidden && h.offsetHeight > 0, live: h.getAttribute('aria-live') || h.getAttribute('role'),
        invalid: input.getAttribute('aria-invalid'), describedBy: (input.getAttribute('aria-describedby') || '').includes('hero-ask-hint'),
        flagged: document.getElementById('hero-ask').classList.contains('is-empty'), focused: document.activeElement === input };
    });
    check(hint && hint.shown && hint.text === 'Tulis kursus dan bajet anda, atau pilih contoh di bawah.', `empty Tanya shows the message (${hint && hint.text})`);
    check(hint && /polite|status/.test(hint.live), 'the message is announced (aria-live polite)');
    check(hint && hint.invalid === 'true' && hint.describedBy && hint.flagged && hint.focused, 'the box is flagged, described by the message and focused');
    await p.type('#hero-input', 'C'); await p.waitForTimeout(100);
    const cleared = await p.evaluate(() => ({ hidden: document.getElementById('hero-ask-hint').hidden,
      invalid: document.getElementById('hero-input').getAttribute('aria-invalid'), flagged: document.getElementById('hero-ask').classList.contains('is-empty') }));
    check(cleared.hidden && cleared.invalid !== 'true' && !cleared.flagged, 'typing clears the message and the flag');
    await p.fill('#hero-input', '');

    // Desktop targets.
    const sizes = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#nav-tabs > .nav-tab:not(.hidden), #nav-komuniti-toggle')].map((t) => Math.round(t.getBoundingClientRect().height)) }));
    check(sizes.tabs.every((h) => h >= 40), `desktop nav tabs are at least 40px tall (${sizes.tabs.join(', ')})`);

    // Theme toggle at the right edge of the header.
    const edge = await p.evaluate(() => { const c = document.querySelector('.nav-container'); return { t: document.getElementById('theme-toggle').getBoundingClientRect().right, c: c.getBoundingClientRect().right - parseFloat(getComputedStyle(c).paddingRight) }; });
    check(edge.c - edge.t <= 2, `theme toggle sits at the right edge (${Math.round(edge.c - edge.t)}px gap)`);

    // Names and wording. The stats, leaderboard and tips are on the
    // Leaderboard page since 2026-12-05 (Utama is the hero only).
    await p.evaluate(() => app.switchTab('leaderboard')); await p.waitForTimeout(600);
    const words = await p.evaluate(() => ({ tab: document.getElementById('tab-dashboard').textContent.trim(),
      tips: [...document.querySelectorAll('#view-leaderboard .section-title')].map((h) => h.textContent.trim()),
      text: document.getElementById('view-leaderboard').innerText + ' ' + document.getElementById('leaderboard-formula-body').textContent,
      topNav: document.querySelector('nav.navbar').getAttribute('aria-label'), bottomNav: document.getElementById('bottom-nav').getAttribute('aria-label') }));
    check(words.tab === 'Utama', `the home tab is "Utama" on desktop (${words.tab})`);
    check(words.tips.includes('Tip Pelajar Baharu') && !/Freshman/i.test(words.text), 'tips heading is "Tip Pelajar Baharu"');
    check(/Purata Penilaian/.test(words.text) && !/purata rating/i.test(words.text), 'ratings read "purata penilaian", not "purata rating"');
    check(words.topNav === 'Navigasi utama' && words.bottomNav && words.bottomNav !== words.topNav, `nav landmarks are named and distinct (${words.topNav} / ${words.bottomNav})`);

    // Skip link: first Tab stop, moves focus to the main content.
    await p.reload(); await p.waitForTimeout(1500); // a fresh page: Tab starts at the top
    await p.keyboard.press('Tab');
    const skip = await p.evaluate(() => ({ text: document.activeElement.textContent.trim(), visible: document.activeElement.getBoundingClientRect().height > 0 && getComputedStyle(document.activeElement).opacity !== '0' }));
    check(skip.text === 'Langkau ke kandungan utama' && skip.visible, `first Tab stop is a visible skip link (${skip.text})`);
    await p.keyboard.press('Enter'); await p.waitForTimeout(150);
    check(await p.evaluate(() => document.activeElement && document.activeElement.id === 'main-content'), 'the skip link moves focus to the main content');

    // Stats line with Kongsi (Leaderboard page; the reload above kept it).
    const note = await p.evaluate(() => { const n = document.querySelector('.stats-note'); return n && { text: n.textContent.replace(/\s+/g, ' ').trim(), reviews: String(app.state.allSubmissions.length) }; });
    check(note && note.text.startsWith(`Berdasarkan ${note.reviews} ulasan graduan`) && /Kongsi ulasan anda/.test(note.text), `stats line names the review count and Kongsi (${note && note.text})`);

    // Tips: desktop titles take the same height, so the text lines up.
    const rows = await p.$$eval('.tip-card', (cs) => { const by = {}; cs.forEach((c) => { const k = Math.round(c.getBoundingClientRect().top); (by[k] = by[k] || []).push(Math.round(c.querySelector('p').getBoundingClientRect().top)); }); return Object.values(by); });
    check(rows.length >= 2 && rows.every((r) => new Set(r).size === 1), `desktop: tip text starts at the same height in each row (${JSON.stringify(rows)})`);

    const v = await axe(p);
    check(v.length === 0, `desktop light: axe finds nothing (${v.join(', ')})`);
    check(errors.length === 0, `desktop: no page errors ${errors.join(' | ')}`);
    await ctx.close();
  }

  // ---------------------------------------------------------------- desktop, dark ----
  {
    const { ctx, p } = await load(browser, 1280, 720, 'dark');
    const v = await axe(p);
    check(v.length === 0, `desktop dark: axe finds nothing (${v.join(', ')})`);
    await ctx.close();
  }

  // ---------------------------------------------------------------- phone ----
  for (const scheme of ['light', 'dark']) {
    const { ctx, p, errors } = await load(browser, 375, 812, scheme);
    if (scheme === 'light') {
      const label = await p.evaluate(() => document.querySelector('#bottom-nav [data-arg="dashboard"]').textContent.trim());
      check(label === 'Utama', `the home tab is "Utama" on phones (${label})`);
      // A wrapped tip title keeps its second line under the first, not under the marker.
      await p.evaluate(() => app.switchTab('leaderboard')); await p.waitForTimeout(600);
      const lines = await p.evaluate(() => {
        const h = [...document.querySelectorAll('.tip-card summary h3')].find((x) => /Perniagaan/.test(x.textContent));
        const r = document.createRange(); r.selectNodeContents(h);
        const rects = [...r.getClientRects()].filter((x) => x.width > 2);
        const tops = [...new Set(rects.map((x) => Math.round(x.top)))];
        const lefts = tops.map((t) => Math.min(...rects.filter((x) => Math.round(x.top) === t).map((x) => x.left)));
        return { n: tops.length, lefts: lefts.map(Math.round) };
      });
      check(lines.n >= 2, `the long tip title wraps at 375px (${lines.n} lines)`);
      check(lines.n >= 2 && Math.abs(lines.lefts[0] - lines.lefts[1]) <= 1, `its lines start at the same left edge (${lines.lefts.join(', ')})`);
      const kongsi = await p.$eval('.stats-note [data-arg="share"]', (b) => Math.round(b.getBoundingClientRect().height));
      check(kongsi >= 44, `phones: "Kongsi ulasan anda" is a 44px target (${kongsi})`);
      await p.click('.stats-note [data-arg="share"]'); await p.waitForTimeout(600);
      check(await p.evaluate(() => !document.getElementById('view-share').classList.contains('hidden')), '"Kongsi ulasan anda" opens the Kongsi form');
      await p.goto(SITE + '/index.html'); await p.waitForTimeout(1500);
    }
    const v = await axe(p);
    check(v.length === 0, `phone ${scheme}: axe finds nothing (${v.join(', ')})`);
    check(errors.length === 0, `phone ${scheme}: no page errors ${errors.join(' | ')}`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
