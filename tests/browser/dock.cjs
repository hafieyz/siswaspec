// The phone dock (owner, 2026-12-08): 21st.dev's Live Activity Dock replaces
// the phone bottom bar as a React island; the old #bottom-nav is its fallback
// (ADR 0007) and desktop keeps its navbar. The 21st.dev look: the same five
// items as square icon tiles in a compact, centred dock, named for screen
// readers, the current page marked, Lagi opens the Lagi sheet, it floats above the bottom
// edge, and it hides while a sheet is open or while typing. Tanya's live state
// sits on the Utama tile only once you have left Utama while an answer is
// coming: a running dot, then a check or "!", a card on tap (never by itself),
// and it clears when you are back on Utama.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const CHUNK = /\/islands\/Dock-[^/]+\.js$/;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function open(browser, { width = 390, height = 800, theme = 'light', block = false, csp = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
  await ctx.route(/railway\.app/, (r) => {
    const url = r.request().url();
    if (url.endsWith('/health')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' });
    if (url.endsWith('/event')) return r.fulfill({ status: 204 });
    return r.abort();
  });
  await ctx.route(/shopee|susercontent|openstreetmap|cloudflareinsights/, (r) => r.abort());
  if (block) await ctx.route(CHUNK, (r) => r.abort());
  if (csp) await ctx.route(/\/index\.html$/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + '/index.html');
  await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
  return { ctx, p, errors };
}
const islandState = (p) => p.$eval('[data-island="dock"]', (e) => e.dataset.islandState).catch(() => null);
const waitMounted = (p) => p.waitForFunction(() => document.querySelector('[data-island="dock"]')?.dataset.islandState === 'mounted', null, { timeout: 15000 }).catch(() => {});
const shown = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const tile = (arg) => `#bottom-nav.is-dock [data-id="${arg}"]`;
const home = tile('dashboard');
const homeState = (p) => p.$eval(home, (e) => ({
  dot: !!e.querySelector('[data-running-dot]'), glyph: e.querySelector('[data-glyph]')?.dataset.glyph || null,
  label: e.getAttribute('aria-label'), popup: e.getAttribute('aria-haspopup'),
}));
const card = (p) => p.$('#bottom-nav [data-live-card]');
const said = (p) => p.$eval('#bottom-nav [data-announce]', (e) => e.textContent);

(async () => {
  const browser = await chromium.launch();

  // ---- Phone: the dock replaces the bar
  {
    const { ctx, p, errors } = await open(browser);
    await waitMounted(p);
    check(await islandState(p) === 'mounted', 'phone: the dock island mounts');
    check(await p.$$eval('#bottom-nav', (e) => e.length) === 1 && await shown(p, '#bottom-nav.is-dock [data-dock]'), 'phone: one #bottom-nav, and it is the dock');
    const tiles = await p.$$eval('#bottom-nav [data-tile]', (els) => els.map((e) => ({ t: e.getAttribute('aria-label'), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width, text: [...e.querySelectorAll('span')].filter((x) => x.textContent.trim() && getComputedStyle(x).opacity !== '0').map((x) => x.textContent.trim()).join('') })));
    check(tiles.map((t) => t.t).join('|') === 'Utama|Teroka|Leaderboard|Quick Match|Lagi', 'five tiles, named for screen readers: ' + tiles.map((t) => t.t).join(' · '));
    check(tiles.every((t) => t.text === ''), 'icon tiles: no visible labels (the 21st.dev look)');
    check(tiles.every((t) => t.h === 44 && t.w === 44), 'every tile is a 44px square: ' + tiles.map((t) => `${Math.round(t.w)}x${Math.round(t.h)}`).join(' '));
    const centre = await p.$eval('#bottom-nav [data-dock]', (d) => { const r = d.getBoundingClientRect(); return { mid: r.left + r.width / 2, w: r.width }; });
    check(Math.abs(centre.mid - 195) < 1 && centre.w < 320, `a compact dock, centred (${Math.round(centre.w)}px wide)`);
    check(await p.$$eval(`${home} [data-current-dot]`, (e) => e.length) === 1, 'the current page has a dot under its tile');
    const geo = await p.evaluate(() => { const d = document.querySelector('#bottom-nav [data-dock]').getBoundingClientRect(); return { left: d.left, right: innerWidth - d.right, gap: innerHeight - d.bottom, sideways: document.documentElement.scrollWidth - innerWidth }; });
    check(geo.left >= 4 && geo.right >= 4 && geo.gap >= 4, `the dock floats clear of the edges (left ${Math.round(geo.left)}, right ${Math.round(geo.right)}, bottom ${Math.round(geo.gap)})`);
    check(geo.sideways <= 0, 'no sideways scroll');
    const tall = await p.evaluate(() => ({ nav: document.getElementById('bottom-nav').getBoundingClientRect().height, want: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bottom-nav-h')) * 16 }));
    check(Math.abs(tall.nav - tall.want) < 1 && tall.want === 66, `the dock takes exactly --bottom-nav-h, so nothing moves (${tall.nav} of ${tall.want}px)`);
    check(await p.$eval(home, (e) => e.getAttribute('aria-current')) === 'page', 'Utama is marked as the current page');
    check(await p.$eval('#bottom-nav [data-dock]', (e) => e.getAttribute('role') === 'toolbar' && e.closest('nav').getAttribute('aria-label') === 'Navigasi bawah'), 'inside the "Navigasi bawah" nav');

    // The end of the page scrolls clear of the dock.
    const covered = await p.evaluate(() => { scrollTo(0, document.documentElement.scrollHeight); const f = document.querySelector('footer'); return f.getBoundingClientRect().bottom > document.querySelector('#bottom-nav [data-dock]').getBoundingClientRect().top + 1; });
    check(!covered, 'the end of the page scrolls clear of the dock');
    // Taps beside the dock reach the page (the nav around it lets them through).
    check(await p.evaluate(() => { const n = document.getElementById('bottom-nav'); return getComputedStyle(n).pointerEvents === 'none' && getComputedStyle(n).backgroundColor === 'rgba(0, 0, 0, 0)'; }), 'around the dock the nav is see-through and lets taps through');
    await p.evaluate(() => scrollTo(0, 0));

    // Switching pages
    await p.click(tile('explore')); await p.waitForTimeout(300);
    check(await shown(p, '#view-explore') && await p.$eval(tile('explore'), (e) => e.getAttribute('aria-current')) === 'page', 'tapping Teroka shows Teroka and marks it');
    check(await p.$eval(home, (e) => !e.hasAttribute('aria-current')), 'Utama is no longer marked');
    const colours = await p.$eval(tile('explore'), (e) => { const s = getComputedStyle(e); return { c: s.color, bg: s.backgroundColor }; });
    const want = await p.evaluate(() => { const t = document.createElement('i'); t.style.color = 'var(--accent-deep)'; t.style.backgroundColor = 'var(--accent-wash)'; document.body.append(t); const s = getComputedStyle(t); const r = { c: s.color, bg: s.backgroundColor }; t.remove(); return r; });
    check(colours.c === want.c && colours.bg === want.bg, `the current tile is --accent-deep on --accent-wash (${colours.c} on ${colours.bg})`);

    // Lagi
    await p.click('#bottom-nav-more'); await p.waitForTimeout(300);
    check(await p.$eval('#more-sheet', (e) => e.getAttribute('role')) === 'dialog' && await p.$eval('#bottom-nav-more', (e) => e.getAttribute('aria-expanded')) === 'true', 'Lagi opens the Lagi sheet (aria-expanded=true)');
    check(!(await shown(p, '#bottom-nav')), 'the dock hides while the sheet is open');
    await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    check(await p.evaluate(() => document.activeElement?.id) === 'bottom-nav-more', 'Escape closes it and focus is back on Lagi');
    await p.click('#bottom-nav-more'); await p.waitForTimeout(250);
    await p.click('#more-sheet [data-arg="qa"]'); await p.waitForTimeout(300);
    check(await shown(p, '#view-qa') && await p.$eval('#bottom-nav-more', (e) => e.dataset.current) === 'true', 'on a Lagi page (Q&A), Lagi is marked');
    check(await p.$eval('#bottom-nav-more', (e) => !e.hasAttribute('aria-current')), 'Lagi is marked by look only (it is not itself the page)');

    // Typing in the Ask box
    await p.evaluate(() => advisor.focusAsk('nav'));
    await p.waitForFunction(() => document.activeElement?.id === 'hero-input', null, { timeout: 2000 }).catch(() => {});
    check(!(await shown(p, '#bottom-nav')), 'the dock steps aside while typing in the Ask box');
    await p.evaluate(() => document.activeElement.blur()); await p.waitForTimeout(450);
    check(await shown(p, '#bottom-nav'), 'and comes back after');

    // ---- Tanya on the Utama tile
    await p.evaluate(() => app.switchTab('dashboard')); await p.waitForTimeout(200);
    await p.evaluate(() => advisor.setStatus('streaming')); await p.waitForTimeout(150);
    check(!(await homeState(p)).dot, 'on Utama while Tanya answers: no dot (the orb shows it)');
    await p.evaluate(() => app.switchTab('explore')); await p.waitForTimeout(200);
    let s = await homeState(p);
    check(s.dot && !s.glyph, 'left Utama while an answer is coming: running dot on Utama');
    check(/Jawapan Tanya sedang disediakan/.test(s.label), 'its label says so: ' + s.label);
    check(await p.$eval(home, (e) => e.dataset.act) === 'tab', 'while running, tapping Utama still goes to Utama');
    await p.evaluate(() => advisor.setStatus('ready')); await p.waitForTimeout(300);
    s = await homeState(p);
    check(s.glyph === 'done' && !s.dot && s.popup === 'dialog', 'the answer arrives: a check on Utama, which now opens a card');
    check(/Jawapan Tanya sedia/.test(await said(p)), 'screen readers hear "Jawapan Tanya sedia"');
    check(!(await card(p)), 'the card does not open by itself');
    check(await shown(p, '#view-explore'), 'and you stay on Teroka');
    await p.click(home); await p.waitForTimeout(500);
    check(await shown(p, '#view-explore'), 'tapping the tile opens the card, not Utama');
    const c = await p.$eval('#bottom-nav [data-live-card]', (e) => ({ role: e.getAttribute('role'), text: e.textContent, r: e.getBoundingClientRect() }));
    check(c.role === 'dialog' && /Jawapan sedia/.test(c.text) && /Lihat jawapan/.test(c.text), 'the card: "Jawapan sedia" with "Lihat jawapan"');
    check(c.r.left >= 0 && c.r.right <= 390 && c.r.bottom <= await p.$eval('#bottom-nav [data-dock]', (e) => e.getBoundingClientRect().top), 'the card sits above the dock, on screen');
    await p.click('#bottom-nav [data-live-card] [data-action]'); await p.waitForTimeout(600);
    s = await homeState(p);
    check(await shown(p, '#view-dashboard') && !s.glyph && !s.dot && !(await card(p)), '"Lihat jawapan" goes to Utama; the check and the card are gone');

    // Staying on Utama the whole time: nothing on the tile afterwards.
    await p.evaluate(() => { advisor.setStatus('streaming'); advisor.setStatus('ready'); }); await p.waitForTimeout(150);
    await p.evaluate(() => app.switchTab('explore')); await p.waitForTimeout(300);
    s = await homeState(p);
    check(!s.glyph && !s.dot, 'an answer that arrived while you were on Utama leaves no mark');

    // A failed answer
    await p.evaluate(() => app.switchTab('dashboard')); await p.waitForTimeout(300);
    await p.evaluate(() => advisor.setStatus('streaming')); await p.waitForTimeout(100);
    await p.evaluate(() => app.switchTab('quickmatch')); await p.waitForTimeout(300);
    await p.evaluate(() => advisor.fail('interrupted')); await p.waitForTimeout(300);
    s = await homeState(p);
    check(s.glyph === 'error' && /gagal/.test(s.label), 'failed while away: "!" on Utama (' + s.label + ')');
    await p.click(home); await p.waitForTimeout(500);
    const fc = await p.$eval('#bottom-nav [data-live-card]', (e) => ({ text: e.textContent, acts: [...e.querySelectorAll('[data-action]')].map((b) => ({ t: b.textContent, act: b.dataset.act || null, h: b.getBoundingClientRect().height })) }));
    check(/Jawapan tidak sampai/.test(fc.text) && /Jawapan terputus\./.test(fc.text), 'the card says what went wrong: ' + fc.text);
    check(fc.acts.map((a) => a.t).join('|') === 'Lihat|Cuba lagi' && fc.acts[1].act === 'ai-retry', 'with "Lihat" and "Cuba lagi" (ai-retry)');
    check(fc.acts.every((a) => a.h >= 36), 'card buttons are at least 36px tall');
    await p.evaluate(() => { window.__retried = 0; advisor.retry = () => { window.__retried++; }; });
    await p.click('#bottom-nav [data-live-card] [data-act="ai-retry"]'); await p.waitForTimeout(200);
    check(await p.evaluate(() => window.__retried) === 1, '"Cuba lagi" retries the question');
    // Escape closes the card and focus goes back to the tile.
    await p.evaluate(() => { advisor.setStatus('error'); }); await p.waitForTimeout(200);
    await p.click(home); await p.waitForTimeout(400);
    await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    check(!(await card(p)) && await p.evaluate(() => document.activeElement?.dataset.id) === 'dashboard', 'Escape closes the card, focus back on Utama');
    await p.evaluate(() => app.switchTab('dashboard')); await p.waitForTimeout(300);
    check(!(await homeState(p)).glyph, 'back on Utama: the "!" clears');

    check(await p.evaluate(() => window.__csp).then((v) => v.length === 0), 'no CSP violations');
    check(errors.length === 0, 'no page errors ' + JSON.stringify(errors));
    await ctx.close();
  }

  // ---- Light and dark: axe with the card open
  for (const theme of ['light', 'dark']) {
    const { ctx, p } = await open(browser, { theme, csp: false }); // axe is injected inline
    await waitMounted(p);
    await p.evaluate(() => advisor.setStatus('streaming')); await p.waitForTimeout(100);
    await p.evaluate(() => app.switchTab('explore')); await p.waitForTimeout(300);
    await p.evaluate(() => advisor.setStatus('ready')); await p.waitForTimeout(300);
    await p.click(home); await p.waitForTimeout(500);
    const axePath = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
    await p.addScriptTag({ content: fs.readFileSync(axePath, 'utf8') });
    const v = await p.evaluate(async () => (await axe.run('#bottom-nav', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`));
    check(v.length === 0, `${theme}: axe finds nothing in the dock with the card open ${JSON.stringify(v)}`);
    await ctx.close();
  }

  // ---- 360px: still fits, nothing sideways
  {
    const { ctx, p } = await open(browser, { width: 360 });
    await waitMounted(p);
    const g = await p.evaluate(() => { const d = document.querySelector('#bottom-nav [data-dock]').getBoundingClientRect(); return { left: d.left, right: innerWidth - d.right, sideways: document.documentElement.scrollWidth - innerWidth }; });
    check(g.left >= 8 && g.right >= 8 && g.sideways <= 0, `360px: the dock fits with room either side (${Math.round(g.left)} / ${Math.round(g.right)})`);
    await ctx.close();
  }

  // ---- The fallback: if the dock cannot load, the old bar stays and works
  {
    const { ctx, p } = await open(browser, { block: true });
    await p.waitForFunction(() => document.querySelector('[data-island="dock"]')?.dataset.islandState === 'failed', null, { timeout: 15000 }).catch(() => {});
    check(await islandState(p) === 'failed' && await shown(p, '#bottom-nav:not(.is-dock)'), 'dock blocked: the old bar is there');
    await p.click('#bottom-nav [data-arg="explore"]'); await p.waitForTimeout(300);
    check(await shown(p, '#view-explore') && await p.$eval('#bottom-nav [data-arg="explore"]', (e) => e.getAttribute('aria-current')) === 'page', 'and it still switches pages');
    await ctx.close();
  }

  // ---- Desktop: no dock, never loaded
  {
    const { ctx, p } = await open(browser, { width: 1280 });
    await p.waitForTimeout(2500);
    check(!(await shown(p, '#bottom-nav')) && await islandState(p) === 'waiting', 'desktop: no dock, and it never loads');
    check(await shown(p, '#nav-tabs'), 'desktop: the header navbar is there');
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
