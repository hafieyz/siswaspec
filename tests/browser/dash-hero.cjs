// Hero redesign (docs/specs/hero-redesign.md): Headline, Ask box, Example
// chips and Floaters (Microsoft Fluent Emoji 3D images, MIT); the Compact hero after the first question (the same box); the
// advisor-down state; desktop, phones, light, dark and reduced motion.
const { chromium } = require('playwright');
const { FIXTURE } = require('../fixtures/fixture-api.cjs');
const { page, run, say } = require('./motion-chat.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const CHIPS = [
  ['Kejuruteraan, RM3000', 'Saya pelajar Kejuruteraan, bajet RM3000.'],
  ['Sains Komputer bawah RM2500', 'Saya pelajar Sains Komputer, bajet bawah RM2500.'],
  ['MacBook untuk Senibina?', 'Sesuai ke MacBook untuk pelajar Senibina?'],
];

// A page with the advisor mocked by motion-chat's page(), plus the list of
// requested URLs (to prove what phones never download).
async function open(browser, opts = {}) {
  const t = await page(browser, opts);
  return t;
}
const requestsOf = (t) => t.p.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name));
const mounted = (t) => t.p.waitForFunction(() => document.querySelector('[data-island="hero-floaters"]')?.dataset.islandState === 'mounted', null, { timeout: 10000 }).then(() => true, () => false);
const rect = (t, sel) => t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; });
const visible = (t, sel) => t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; }).catch(() => false);

// Records, every frame, whether the hero fades its Headline (is-leaving), the
// Ask box slides (a running animation on it) or the Floaters gather.
const watchMotion = (t) => t.p.evaluate(() => {
  window.__motion = { leaving: false, slide: false, gathered: false };
  const tick = () => {
    const h = document.getElementById('hero'), a = document.getElementById('hero-ask'), f = document.querySelector('.floaters');
    if (h && h.classList.contains('is-leaving')) window.__motion.leaving = true;
    if (a && a.getAnimations().some((x) => x.playState === 'running')) window.__motion.slide = true;
    if (f && f.dataset.state === 'gathering') window.__motion.gathered = true;
    requestAnimationFrame(tick);
  };
  tick();
});

// Floaters never sit on the Review invite, the Headline, the Ask box or the chips.
async function noOverlap(t, tag) {
  const bad = await t.p.evaluate(() => {
    const boxes = ['#hero-invite', '#hero h1', '#hero-ask', '.hero-chips'].map((s) => document.querySelector(s).getBoundingClientRect());
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return [...document.querySelectorAll('[data-floater]')].filter((f) => { const r = f.getBoundingClientRect(); return r.width && boxes.some((b) => hit(r, b)); }).map((f) => f.dataset.floater);
  });
  check(bad.length === 0, `${tag}: no Floater covers the Review invite, Headline, Ask box or chips${bad.length ? ' (' + bad.join(', ') + ')' : ''}`);
}

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop, light and dark: the full hero
  for (const scheme of ['light', 'dark']) {
    const tag = `desktop ${scheme}`;
    const t = await open(browser, { width: 1366 });
    await t.p.emulateMedia({ colorScheme: scheme });
    await t.p.evaluate((s) => document.documentElement.setAttribute('data-theme', s), scheme);
    check(await mounted(t), `${tag}: the hero-floaters island mounts`);
    await t.p.waitForTimeout(600);

    const h1 = await t.p.$eval('#hero h1', (e) => ({ text: e.textContent.replace(/\s+/g, ' ').trim(), accent: e.querySelector('.hero-accent')?.textContent, c1: getComputedStyle(e).color, c2: getComputedStyle(e.querySelector('.hero-accent') || e).color }));
    check(h1.text === 'Laptop yang ngam dengan kursus anda.', `${tag}: Headline reads "${h1.text}"`);
    check(h1.accent === 'kursus anda.' && h1.c1 !== h1.c2, `${tag}: "kursus anda." is in the accent colour`);
    check(await t.p.$$eval('.hero-lede, .hero-alt, #hero-visual', (e) => e.length) === 0, `${tag}: no lede, no Quick Match link, no laptop picture (the Review invite is not a lede)`);

    const ask = await t.p.$eval('#hero-input', (e) => ({ tag: e.tagName, ph: e.getAttribute('placeholder') }));
    check(ask.tag === 'TEXTAREA' && ask.ph === 'Kursus apa, bajet berapa?', `${tag}: Ask box is a textarea with "Kursus apa, bajet berapa?" (${ask.tag}, ${ask.ph})`);
    check((await t.p.textContent('#hero-ask .hero-ask-send')).trim() === 'Tanya', `${tag}: the button says Tanya`);
    const chips = await t.p.$$eval('.hero-chip', (els) => els.map((e) => [e.textContent.trim(), e.dataset.prompt, Math.round(e.getBoundingClientRect().top)]));
    check(JSON.stringify(chips.map((c) => [c[0], c[1]])) === JSON.stringify(CHIPS), `${tag}: the three Example chips and their questions`);
    // Two columns (Choice 2): the chips wrap in the left column, two rows at most.
    check(new Set(chips.map((c) => c[2])).size <= 2, `${tag}: chips sit on two rows at most`);
    // Audit 2026-12-12 (Hallmark 39b): Example chips stand 44px, a full touch target.
    const chipH = await t.p.$$eval('.hero-chip', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    check(chipH.length === 3 && chipH.every((h) => h >= 44), `${tag}: Example chips are at least 44px tall (${chipH.join(', ')})`);

    const hero = await rect(t, '#hero');
    const vh = await t.p.evaluate(() => innerHeight);
    check(hero.height / vh > 0.6 && hero.height / vh < 0.85, `${tag}: hero is about 75% of the first screen (${Math.round(100 * hero.height / vh)}%)`);
    check((await rect(t, '.stats-row')).top < vh, `${tag}: the stats peek out below the hero`);
    const bg = await t.p.$eval('#hero', (e) => ({ img: getComputedStyle(e).backgroundImage, anims: e.getAnimations().length }));
    check(/gradient/.test(bg.img) && bg.anims === 0, `${tag}: soft gradient background that doesn't move`);

    const fl = await t.p.evaluate(() => {
      const root = document.querySelector('.hero-floaters');
      return { hidden: root?.getAttribute('aria-hidden'), pe: root ? getComputedStyle(root).pointerEvents : null,
        n: document.querySelectorAll('[data-floater]').length,
        focusable: root ? root.querySelectorAll('a, button, input, [tabindex]').length : -1,
        drifting: [...document.querySelectorAll('[data-floater]')].some((f) => f.getAnimations({ subtree: true }).some((a) => a.playState === 'running')) };
    });
    check(fl.hidden === 'true' && fl.pe === 'none' && fl.focusable === 0, `${tag}: Floaters are aria-hidden, not clickable, not focusable`);
    check(fl.n === 4, `${tag}: 4 Floaters around the mascot on desktop (${fl.n})`);
    check(fl.drifting, `${tag}: Floaters drift`);
    const imgs = await t.p.$$eval('[data-floater] img', (els) => els.map((e) => ({ src: e.getAttribute('src'), ok: e.complete && e.naturalWidth > 0, alt: e.getAttribute('alt') })));
    check(imgs.length === 4 && imgs.every((i) => /^\/assets\/floaters\/[a-z-]+\.webp$/.test(i.src) && i.ok && i.alt === ''), `${tag}: every Floater is a loaded 3D image with empty alt`);
    check(!(await requestsOf(t)).some((u) => /three-0\.170\.0/.test(u)), `${tag}: no three.js`);
    check(!(await requestsOf(t)).some((u) => /hero3d\.js|hero-laptop-/.test(u)), `${tag}: the old 3D laptop and pictures are gone`);
    await noOverlap(t, tag);

    // The pointer pulls the Floaters a little.
    await t.p.mouse.move(80, 200); await t.p.waitForTimeout(100);
    await t.p.mouse.move(1300, 600); await t.p.waitForTimeout(150);
    const px = await t.p.$eval('.floaters', (e) => parseFloat(e.style.getPropertyValue('--px')) || 0);
    check(px > 0.3, `${tag}: Floaters lean toward the pointer (--px ${px})`);
    check(t.errors.length === 0, `${tag}: no page errors ${t.errors.join(' | ')}`);
    await t.ctx.close();
  }

  // Narrower desktops keep the Floaters off the content too.
  for (const width of [1024, 900]) {
    const t = await open(browser, { width });
    await mounted(t); await t.p.waitForTimeout(400);
    await noOverlap(t, `${width}px`);
    check(await t.p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${width}px: no sideways scroll`);
    await t.ctx.close();
  }

  // ---- The Ask box grows to 3 lines; Enter sends, Shift+Enter is a new line
  {
    const t = await open(browser, { width: 1366 });
    const one = (await rect(t, '#hero-input')).height;
    await t.p.click('#hero-input');
    await t.p.keyboard.type('Saya pelajar');
    await t.p.keyboard.press('Shift+Enter');
    check(await t.p.$eval('#hero-input', (e) => e.value.includes('\n')) && t.sent.agent.length === 0, 'Shift+Enter adds a line and sends nothing');
    await t.p.$eval('#hero-input', (e) => { e.value = 'a\nb\nc\nd\ne\nf'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await t.p.waitForTimeout(100);
    const grown = (await rect(t, '#hero-input')).height;
    const line = await t.p.$eval('#hero-input', (e) => parseFloat(getComputedStyle(e).lineHeight));
    check(grown > one + line * 1.5 && grown < one + line * 2.6, `the Ask box grows to 3 lines and stops (${Math.round(one)} → ${Math.round(grown)}px, line ${line})`);
    await t.ctx.close();
  }

  // ---- An empty Ask box is one line, even when its placeholder would wrap
  // (CI 2026-12-07: with a wide system font at 360px the placeholder wrapped,
  // Chrome counts it in scrollHeight, the empty box opened two lines tall and
  // Utama scrolled 13px). Clearing the text brings it back to one line.
  {
    const t = await open(browser, { width: 360 });
    const one = (await rect(t, '#hero-input')).height;
    await t.p.$eval('#hero-input', (e) => { e.placeholder = 'Kursus apa, bajet berapa? Kursus apa, bajet berapa? Kursus apa, bajet berapa?'; hero.fit(); });
    const empty = (await rect(t, '#hero-input')).height;
    check(Math.abs(empty - one) <= 1, `an empty Ask box stays one line when the placeholder wraps (${Math.round(one)} → ${Math.round(empty)}px)`);
    await t.p.$eval('#hero-input', (e) => { e.value = 'a\nb'; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await t.p.waitForTimeout(50);
    const two = (await rect(t, '#hero-input')).height;
    await t.p.$eval('#hero-input', (e) => { e.value = ''; e.dispatchEvent(new Event('input', { bubbles: true })); });
    await t.p.waitForTimeout(50);
    const cleared = (await rect(t, '#hero-input')).height;
    check(two > one + 10 && Math.abs(cleared - one) <= 1, `typed text still grows it, clearing brings it back (${Math.round(two)} → ${Math.round(cleared)}px)`);
    await t.ctx.close();
  }

  // ---- A chip sends its full question; the Compact hero is the same box
  // (owner's "unified hero to chat" prototype, 2026-12-05): the Headline,
  // chips and Floaters fade, the Ask box slides down to the bottom and the
  // Answer shows above it inside the box (Answer screen, 2026-12-05; the
  // sticking itself is checked in answer-screen.cjs). "Mula semula" plays it
  // in reverse.
  {
    // entry 'finder': the page starts on the form, as a real visitor's does, so
    // "Mula semula" can prove it comes back to the form.
    const t = await open(browser, { width: 1366, bodies: [run(say('Baik.'))], entry: 'finder' });
    await mounted(t); await t.p.waitForTimeout(300);
    await t.p.evaluate(() => hero.setEntry('ask'));
    await watchMotion(t);
    await t.p.click('.hero-chip >> nth=0');
    await t.p.waitForFunction(() => document.getElementById('hero').classList.contains('is-compact'), null, { timeout: 3000 }).catch(() => {});
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 10000 }).catch(() => {});
    await t.p.waitForTimeout(900);
    let seen = await t.p.evaluate(() => window.__motion);
    check(JSON.stringify(t.sent.agent[0] || {}).includes(CHIPS[0][1]), 'the chip sends its full question');
    check(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact')), 'Compact hero after the first question');
    check(seen.leaving, 'on send the Headline, chips and Floaters fade out first');
    check(seen.slide, 'then the Ask box slides to the bottom (animated)');
    check(!seen.gathered, 'the Floaters no longer gather into the Ask box');
    check(!(await visible(t, '#hero h1')) && !(await visible(t, '.hero-floaters')) && !(await visible(t, '.hero-chips')), 'Compact: the Headline, Floaters and chips go');
    check(await t.p.$eval('#hero h1', (e) => e.textContent.includes('Laptop yang ngam dengan kursus anda')), 'Compact: the Headline is still there for screen readers');
    check(await visible(t, '#hero-ask') && await visible(t, '#ai-answer'), 'Compact: the Ask box stays and the Answer shows');
    const box = await t.p.evaluate(() => {
      const h = document.getElementById('hero'), cs = getComputedStyle(h), a = document.getElementById('hero-ask');
      return { inside: h.contains(document.getElementById('ai-answer')), border: cs.borderTopWidth, bg: cs.backgroundImage,
        overflowY: cs.overflowY, scrolls: h.scrollHeight > h.clientHeight + 1,
        hw: h.getBoundingClientRect().width, aw: a.getBoundingClientRect().width, ph: document.getElementById('hero-input').getAttribute('placeholder') };
    });
    check(box.inside, 'Compact: the Answer is inside the hero box');
    check(box.border !== '0px' && box.bg !== 'none', `Compact: the box keeps its border and background (${box.border}, ${box.bg.slice(0, 20)})`);
    check(!/auto|scroll/.test(box.overflowY) && !box.scrolls, `Compact: the box grows with the Answer, no scroll area inside (${box.overflowY})`);
    const aw = await t.p.$eval('#ai-answer', (e) => e.getBoundingClientRect().width);
    check(aw > box.hw * 0.95, `Compact: the Answer fills the box's width (${Math.round(aw)} of ${Math.round(box.hw)}px)`);
    check(box.aw >= 700, `Compact: the Ask box widens to the 720px answer column (${Math.round(box.aw)} of ${Math.round(box.hw)}px)`);
    check(box.ph === 'Tanya susulan…', `Compact: the placeholder is "Tanya susulan…" (${box.ph})`);
    const [hr, ar, an] = [await rect(t, '#hero'), await rect(t, '#hero-ask'), await rect(t, '#ai-answer')];
    const gap = ar.top - an.bottom;
    check(gap >= 0 && gap < 80, `Compact: the Ask box sits right under the Answer (${Math.round(gap)}px)`);
    check(an.top >= hr.top && an.top - hr.top < 60 && ar.bottom <= hr.bottom + 1 && hr.bottom - ar.bottom < 60, `Compact: the Answer starts at the top of the box and the Ask box ends it (${Math.round(an.top - hr.top)}px, ${Math.round(hr.bottom - ar.bottom)}px)`);
    check(await t.p.$eval('#hero', (h) => h.contains(document.querySelector('[data-act="ai-new"]'))), 'Compact: "Mula semula" is inside the box');

    // A returning visitor mid-conversation opens straight in the Compact hero, without motion.
    await t.p.reload();
    await watchMotion(t);
    await t.p.waitForTimeout(600);
    seen = await t.p.evaluate(() => window.__motion);
    check(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact')), 'a returning mid-conversation visitor opens in the Compact hero');
    check(!seen.slide && !seen.leaving, 'the returning visitor sees no motion');

    await t.p.click('[data-act="ai-new"]');
    await t.p.waitForTimeout(1000);
    seen = await t.p.evaluate(() => window.__motion);
    check(seen.slide, '"Mula semula" plays the motion in reverse');
    check(!(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact'))) && await visible(t, '#hero h1') && await visible(t, '.hero-floaters') && await visible(t, '#hero-finder'), '"Mula semula" restores the full hero, on the course + budget form');
    check(await t.p.$eval('#hero-input', (e) => e.getAttribute('placeholder')) === 'Kursus apa, bajet berapa?', '"Mula semula" puts the first placeholder back');
    check(t.errors.length === 0, `compact: no page errors ${t.errors.join(' | ')}`);
    await t.ctx.close();
  }

  // ---- Reduced motion: still Floaters, an instant switch, no motion at all
  {
    const t = await open(browser, { width: 1366, reduced: true, bodies: [run(say('Baik.'))] });
    await mounted(t); await t.p.waitForTimeout(400);
    const moving = await t.p.evaluate(() => [...document.querySelectorAll('[data-floater]')].some((f) => f.getAnimations({ subtree: true }).some((a) => a.playState === 'running')));
    check(!moving, 'reduced: the Floaters stand still');
    check(await t.p.$$eval('[data-floater]', (e) => e.length) === 4, 'reduced: the Floaters are still there');
    await watchMotion(t);
    await t.p.click('.hero-chip >> nth=1');
    await t.p.waitForTimeout(100);
    check(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact')), 'reduced: Compact at once');
    await t.p.waitForTimeout(600);
    const seen = await t.p.evaluate(() => window.__motion);
    check(!seen.slide && !seen.leaving && !seen.gathered, 'reduced: no fade, no slide, no gather');
    await t.ctx.close();
  }

  // ---- Phones: 4 Floaters beside the mascot, above the Headline (owner's
  // hero mockup, 2026-12-12; the band below the chips is gone), no three.js,
  // everything on the first screen. Without a Review strip (fewer than 6
  // Reviews with text; review-strip.cjs covers it).
  for (const [width, height] of [[360, 740], [390, 780], [390, 844]]) {
    const tag = `${width}x${height}`;
    const t = await open(browser, { width, submissions: FIXTURE.submissions.slice(0, 5) });
    await t.p.setViewportSize({ width, height });
    await mounted(t); await t.p.waitForTimeout(500);
    check(await t.p.$$eval('[data-floater]', (e) => e.length) === 4, `${tag}: 4 Floaters on phones`);
    check(!(await requestsOf(t)).some((u) => /three-0\.170\.0|hero3d\.js|hero-laptop-/.test(u)), `${tag}: no three.js or old hero pictures downloaded`);
    check(new Set((await requestsOf(t)).filter((u) => /assets\/floaters\//.test(u))).size === 4, `${tag}: only the 4 Floater images are downloaded`);
    const beside = await t.p.evaluate(() => {
      const h1 = document.querySelector('#hero h1').getBoundingClientRect();
      const m = document.querySelector('.hero-mascot').getBoundingClientRect();
      const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const rs = [...document.querySelectorAll('[data-floater]')].map((f) => f.getBoundingClientRect());
      return { above: rs.filter((r) => r.bottom <= h1.top).length, onMascot: rs.filter((r) => hit(r, m)).length };
    });
    check(beside.above === 4 && beside.onMascot === 0, `${tag}: the 4 Floaters sit beside the mascot, above the Headline (${beside.above} above, ${beside.onMascot} on the mascot)`);
    const edge = await t.p.evaluate(() => {
      const h = document.getElementById('hero').getBoundingClientRect();
      return Math.min(...[...document.querySelectorAll('[data-floater] img')].map((i) => { const r = i.getBoundingClientRect(); return Math.min(r.left - h.left, h.right - r.right, r.top - h.top, h.bottom - r.bottom); }));
    });
    check(edge >= 20, `${tag}: every Floater keeps at least 20px from the hero's border (closest ${Math.round(edge)}px)`);
    const pos = () => t.p.$$eval('[data-floater] img', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top]; }));
    const running = await t.p.$$eval('[data-floater]', (els) => els.filter((f) => f.getAnimations({ subtree: true }).some((a) => a.playState === 'running')).length);
    check(running === 4, `${tag}: every Floater has a running drift animation (${running}/4)`);
    const before = await pos(), far = before.map(() => 0);
    for (let k = 0; k < 4; k++) { await t.p.waitForTimeout(600); (await pos()).forEach((a, i) => { far[i] = Math.max(far[i], Math.hypot(a[0] - before[i][0], a[1] - before[i][1])); }); }
    const moved = far.filter((d) => d >= 4).length;
    check(moved === 4, `${tag}: every Floater visibly moves on phones (${moved}/4 moved 4px+ within 2.4s)`);
    const chipsBottom = (await rect(t, '.hero-chips')).bottom;
    check(chipsBottom < height, `${tag}: Headline, Ask box and chips fit without scrolling (chips end at ${Math.round(chipsBottom)}px)`);
    await noOverlap(t, tag);
    const chips = await t.p.$eval('.hero-chips', (e) => { const cs = getComputedStyle(e); return { snap: cs.scrollSnapType, scrolls: e.scrollWidth > e.clientWidth, mask: cs.maskImage || cs.webkitMaskImage }; });
    check(chips.scrolls && /x/.test(chips.snap) && /gradient/.test(chips.mask), `${tag}: chips are one snapping row that fades at the edge`);
    await t.p.$eval('.hero-chips', (e) => { e.scrollLeft = 1000; });
    await t.p.waitForTimeout(200);
    check(await t.p.$eval('.hero-chips', (e) => e.classList.contains('at-end')), `${tag}: no fade once scrolled to the end`);
    check(await t.p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag}: the page doesn't scroll sideways`);
    await t.ctx.close();
  }

  // ---- Advisor down: Headline stays; the form on desktop, a big "Cuba Quick Match" on phones; Floaters stay
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
    await ctx.route(/railway\.app/, (r) => (r.request().url().endsWith('/health') ? r.fulfill({ status: 503, body: '' }) : r.abort()));
    await ctx.route(/shopee|susercontent|openstreetmap/, (r) => r.abort());
    await serveFixtureApi(ctx);
    const p = await ctx.newPage();
    await p.goto(SITE + '/index.html');
    await p.waitForTimeout(1500);
    const t = { p };
    check(await visible(t, '#hero h1') && !(await visible(t, '#hero-ask')) && !(await visible(t, '.hero-chips')), 'advisor down: the Headline stays, the Ask box and chips go');
    // Desktop keeps the course + budget form (it opens Quick Match itself, see
    // hero-finder.cjs); the big button is for phones.
    check(await visible(t, '#hero-finder') && !(await visible(t, '.hero-fallback')), 'advisor down, desktop: the course + budget form stays, no big button');
    check(await p.$$eval('[data-floater]', (e) => e.length) > 0, 'advisor down: the Floaters stay');
    await p.setViewportSize({ width: 390, height: 800 });
    await p.waitForTimeout(300);
    check(await visible(t, '.hero-fallback [data-arg="quickmatch"]') && (await p.textContent('.hero-fallback [data-arg="quickmatch"]')).trim() === 'Cuba Quick Match', 'advisor down, phone: a big "Cuba Quick Match" button');
    await p.click('.hero-fallback [data-arg="quickmatch"]');
    await p.waitForTimeout(600);
    check(await p.evaluate(() => app.state.activeTab === 'quickmatch'), 'advisor down: the button opens Quick Match');
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
