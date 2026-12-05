// Hero redesign (docs/specs/hero-redesign.md): Headline, Ask box, Example
// chips and Floaters (Microsoft Fluent Emoji 3D images, MIT); the Compact hero after the first question; the
// advisor-down state; desktop, phones, light, dark and reduced motion.
const { chromium } = require('playwright');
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

// Floaters never sit on the Headline, the Ask box or the chips.
async function noOverlap(t, tag) {
  const bad = await t.p.evaluate(() => {
    const boxes = ['#hero h1', '#hero-ask', '.hero-chips'].map((s) => document.querySelector(s).getBoundingClientRect());
    const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    return [...document.querySelectorAll('[data-floater]')].filter((f) => { const r = f.getBoundingClientRect(); return r.width && boxes.some((b) => hit(r, b)); }).map((f) => f.dataset.floater);
  });
  check(bad.length === 0, `${tag}: no Floater covers the Headline, Ask box or chips${bad.length ? ' (' + bad.join(', ') + ')' : ''}`);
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
    check(h1.text === 'Laptop untuk kursus anda. Tanya je.', `${tag}: Headline reads "${h1.text}"`);
    check(h1.accent === 'Tanya je.' && h1.c1 !== h1.c2, `${tag}: "Tanya je." is in the accent colour`);
    check(await t.p.$$eval('.hero-lede, .hero-alt, #hero-visual', (e) => e.length) === 0, `${tag}: no lede, no Quick Match link, no laptop picture`);

    const ask = await t.p.$eval('#hero-input', (e) => ({ tag: e.tagName, ph: e.getAttribute('placeholder') }));
    check(ask.tag === 'TEXTAREA' && ask.ph === 'Kursus apa, bajet berapa?', `${tag}: Ask box is a textarea with "Kursus apa, bajet berapa?" (${ask.tag}, ${ask.ph})`);
    check((await t.p.textContent('#hero-ask .hero-ask-send')).trim() === 'Tanya', `${tag}: the button says Tanya`);
    const chips = await t.p.$$eval('.hero-chip', (els) => els.map((e) => [e.textContent.trim(), e.dataset.prompt, Math.round(e.getBoundingClientRect().top)]));
    check(JSON.stringify(chips.map((c) => [c[0], c[1]])) === JSON.stringify(CHIPS), `${tag}: the three Example chips and their questions`);
    check(new Set(chips.map((c) => c[2])).size === 1, `${tag}: chips sit on one line`);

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
    check(fl.n === 10, `${tag}: 10 Floaters on desktop (${fl.n})`);
    check(fl.drifting, `${tag}: Floaters drift`);
    const imgs = await t.p.$$eval('[data-floater] img', (els) => els.map((e) => ({ src: e.getAttribute('src'), ok: e.complete && e.naturalWidth > 0, alt: e.getAttribute('alt') })));
    check(imgs.length === 10 && imgs.every((i) => /^assets\/floaters\/[a-z-]+\.webp$/.test(i.src) && i.ok && i.alt === ''), `${tag}: every Floater is a loaded 3D image with empty alt`);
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

  // ---- A chip sends its full question; the hero goes Compact; Mula semula
  {
    const t = await open(browser, { width: 1366, bodies: [run(say('Baik.'))] });
    await mounted(t); await t.p.waitForTimeout(300);
    await t.p.click('.hero-chip >> nth=0');
    const gathered = await t.p.waitForFunction(() => document.querySelector('.floaters')?.dataset.state === 'gathering', null, { timeout: 1500 }).then(() => true, () => false);
    check(gathered, 'on send the Floaters gather into the Ask box');
    await t.p.waitForFunction(() => document.getElementById('hero').classList.contains('is-compact'), null, { timeout: 3000 }).catch(() => {});
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 10000 }).catch(() => {});
    await t.p.waitForTimeout(800);
    check(JSON.stringify(t.sent.agent[0] || {}).includes(CHIPS[0][1]), 'the chip sends its full question');
    check(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact')), 'Compact hero after the first question');
    check(!(await visible(t, '#hero h1')) && !(await visible(t, '.hero-floaters')) && !(await visible(t, '.hero-chips')), 'Compact: the Headline, Floaters and chips go');
    check(await t.p.$eval('#hero h1', (e) => e.textContent.includes('Laptop untuk kursus anda')), 'Compact: the Headline is still there for screen readers');
    check(await visible(t, '#hero-ask') && await visible(t, '#ai-answer'), 'Compact: the Ask box stays and the Answer shows');
    const gap = (await rect(t, '#ai-answer')).top - (await rect(t, '#hero-ask')).bottom;
    check(gap >= 0 && gap < 80, `Compact: the Answer sits right under the Ask box (${Math.round(gap)}px)`);

    // A returning visitor mid-conversation opens straight in the Compact hero.
    await t.p.reload();
    check(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact')), 'a returning mid-conversation visitor opens in the Compact hero');

    await t.p.click('[data-act="ai-new"]');
    await t.p.waitForTimeout(800);
    check(!(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact'))) && await visible(t, '#hero h1') && await visible(t, '.hero-floaters'), '"Mula semula" restores the full hero');
    check(t.errors.length === 0, `compact: no page errors ${t.errors.join(' | ')}`);
    await t.ctx.close();
  }

  // ---- Reduced motion: still Floaters, no gathering, straight to Compact
  {
    const t = await open(browser, { width: 1366, reduced: true, bodies: [run(say('Baik.'))] });
    await mounted(t); await t.p.waitForTimeout(400);
    const moving = await t.p.evaluate(() => [...document.querySelectorAll('[data-floater]')].some((f) => f.getAnimations({ subtree: true }).some((a) => a.playState === 'running')));
    check(!moving, 'reduced: the Floaters stand still');
    check(await t.p.$$eval('[data-floater]', (e) => e.length) === 10, 'reduced: the Floaters are still there');
    await t.p.click('.hero-chip >> nth=1');
    await t.p.waitForTimeout(100);
    check(await t.p.$eval('#hero', (e) => e.classList.contains('is-compact')) && await t.p.$eval('.floaters', (e) => e.dataset.state !== 'gathering'), 'reduced: Compact at once, without the gather');
    await t.ctx.close();
  }

  // ---- Phones: 5 Floaters, no three.js, everything on the first screen
  for (const width of [360, 390]) {
    const tag = `${width}px`;
    const t = await open(browser, { width });
    await t.p.setViewportSize({ width, height: 780 });
    await mounted(t); await t.p.waitForTimeout(500);
    check(await t.p.$$eval('[data-floater]', (e) => e.length) === 5, `${tag}: 5 Floaters on phones`);
    check(!(await requestsOf(t)).some((u) => /three-0\.170\.0|hero3d\.js|hero-laptop-/.test(u)), `${tag}: no three.js or old hero pictures downloaded`);
    check((await requestsOf(t)).filter((u) => /assets\/floaters\//.test(u)).length === 5, `${tag}: only the 5 phone Floater images are downloaded`);
    const chipsBottom = (await rect(t, '.hero-chips')).bottom;
    check(chipsBottom < 780, `${tag}: Headline, Ask box and chips fit without scrolling (chips end at ${Math.round(chipsBottom)}px)`);
    check((await rect(t, '.stats-row')).top < 780, `${tag}: the stats start on the first screen`);
    await noOverlap(t, tag);
    const chips = await t.p.$eval('.hero-chips', (e) => { const cs = getComputedStyle(e); return { snap: cs.scrollSnapType, scrolls: e.scrollWidth > e.clientWidth, mask: cs.maskImage || cs.webkitMaskImage }; });
    check(chips.scrolls && /x/.test(chips.snap) && /gradient/.test(chips.mask), `${tag}: chips are one snapping row that fades at the edge`);
    await t.p.$eval('.hero-chips', (e) => { e.scrollLeft = 1000; });
    await t.p.waitForTimeout(200);
    check(await t.p.$eval('.hero-chips', (e) => e.classList.contains('at-end')), `${tag}: no fade once scrolled to the end`);
    check(await t.p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag}: the page doesn't scroll sideways`);
    await t.ctx.close();
  }

  // ---- Advisor down: Headline plus a big "Cuba Quick Match"; Floaters stay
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
    check(await visible(t, '.hero-fallback [data-arg="quickmatch"]') && (await p.textContent('.hero-fallback [data-arg="quickmatch"]')).trim() === 'Cuba Quick Match', 'advisor down: a big "Cuba Quick Match" button');
    check(await p.$$eval('[data-floater]', (e) => e.length) > 0, 'advisor down: the Floaters stay');
    await p.click('.hero-fallback [data-arg="quickmatch"]');
    await p.waitForTimeout(600);
    check(await p.evaluate(() => app.state.activeTab === 'quickmatch'), 'advisor down: the button opens Quick Match');
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
