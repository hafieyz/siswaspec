// Review invite and the new Headline (docs/specs/hero-redesign.md, "Review
// invite", owner approved 2026-12-06):
// - The Headline reads "Laptop yang ngam dengan course anda. Meh tanya.",
//   with "Meh tanya." in the accent colour.
// - Above it, a small pill "Senior? Kongsi spec laptop anda →" opens Kongsi and
//   counts hero_review_click. The arrow is a line icon, not a "→" glyph
//   (hallmark-fixes: no symbol glyphs as icons).
// - Full Hero only: hidden in the Compact hero; still shown when the advisor
//   is down. Hidden on a device once a Review was sent from it.
// - Phones: no Floater covers the pill (360px and 390px).
const { chromium } = require('playwright');
const { page, run, say, askAndWait, check, failures } = require('./motion-chat.cjs');
const { FIXTURE } = require('../fixtures/fixture-api.cjs');
// Fewer than 6 Reviews with text: no Review strip, so the invite keeps its
// first text (review-strip.cjs covers the invite next to the strip).
const FEW = FIXTURE.submissions.slice(0, 5);

const visible = (t, sel) => t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && !e.closest('[hidden]'); }).catch(() => false);
const mounted = (t) => t.p.waitForFunction(() => document.querySelector('[data-island="hero-floaters"]')?.dataset.islandState === 'mounted', null, { timeout: 10000 }).catch(() => {});

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop: Headline, the pill, its link and count
  {
    const t = await page(browser, { submissions: FEW, bodies: [run(say('Baik.'))] });
    const h1 = await t.p.$eval('#hero h1', (e) => ({ text: e.textContent.replace(/\s+/g, ' ').trim(), accent: e.querySelector('.hero-accent')?.textContent, c1: getComputedStyle(e).color, c2: getComputedStyle(e.querySelector('.hero-accent') || e).color }));
    check(h1.text === 'Laptop yang ngam dengan course anda. Meh tanya.', `Headline reads "${h1.text}"`);
    check(h1.accent === 'Meh tanya.' && h1.c1 !== h1.c2, '"Meh tanya." is in the accent colour');

    check(await visible(t, '#hero-invite'), 'the Review invite shows on the full Hero');
    const inv = await t.p.evaluate(() => {
      const a = document.getElementById('hero-invite'), h = document.querySelector('#hero h1');
      const r = a.getBoundingClientRect(), hr = h.getBoundingClientRect();
      return { tag: a.tagName, href: a.getAttribute('href'), text: a.textContent.replace(/\s+/g, ' ').trim(), arrow: !!a.querySelector('svg.hero-invite-arrow[aria-hidden="true"]'), anySvg: !!a.querySelector('svg'), above: r.bottom <= hr.top, centred: Math.abs((r.left + r.right) / 2 - (hr.left + hr.right) / 2) <= 2, h: r.height, before: a.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING };
    });
    check(inv.tag === 'A' && inv.href === '#/share', `it is a link to Kongsi (${inv.tag} ${inv.href})`);
    // Audit 2026-12-12 (Hallmark 63): no arrow glued to the link text.
    check(inv.text === 'Senior? Kongsi spec laptop anda' && !inv.arrow && !inv.anySvg, `it reads "${inv.text}" with no arrow icon`);
    check(inv.above && inv.centred && inv.before, 'it sits centred above the Headline, and before it in reading order');
    check(inv.h >= 32 && inv.h <= 44, `it is a small pill (${inv.h}px tall)`);

    await t.p.click('#hero-invite');
    await t.p.waitForTimeout(500);
    check(await t.p.evaluate(() => !document.getElementById('view-share').classList.contains('hidden')), 'clicking it opens Kongsi');
    check(t.sent.events.some((e) => e.name === 'hero_review_click'), 'and counts hero_review_click');

    // Compact hero: hidden
    await t.p.evaluate(() => app.switchTab('dashboard')); await t.p.waitForTimeout(400);
    await askAndWait(t, 'Kejuruteraan RM3000');
    check(!(await visible(t, '#hero-invite')), 'hidden in the Compact hero');
    await t.p.click('#ai-answer [data-act="ai-new"]'); await t.p.waitForTimeout(900);
    check(await visible(t, '#hero-invite'), 'back with the full Hero after "Mula semula"');
    await t.ctx.close();
  }

  // ---- Advisor down: still shown
  {
    const t = await page(browser, { submissions: FEW, before: (p) => p.route(/railway\.app\/health/, (r) => r.fulfill({ status: 503, body: '' })) });
    await t.p.waitForTimeout(800);
    check(await visible(t, '#hero-invite'), 'advisor down: the Review invite still shows');
    await t.ctx.close();
  }

  // ---- A Review was sent from this device: hidden
  {
    const t = await page(browser, { submissions: FEW, storage: { siswaSpecs_shared: '1' } });
    check(!(await visible(t, '#hero-invite')), 'after sharing a Review on this device: hidden');
    await t.ctx.close();
  }
  {
    const t = await page(browser, { submissions: FEW });
    await t.p.evaluate(() => app.markShared());
    check(!(await visible(t, '#hero-invite')), 'a successful Kongsi hides it at once');
    check(await t.p.evaluate(() => localStorage.getItem('siswaSpecs_shared')) === '1', 'and remembers it on this device');
    await t.ctx.close();
  }

  // ---- Phones: no Floater covers the pill; one line
  for (const width of [360, 390]) {
    const t = await page(browser, { submissions: FEW, width });
    await t.p.setViewportSize({ width, height: width === 360 ? 740 : 844 });
    await mounted(t); await t.p.waitForTimeout(400);
    const r = await t.p.evaluate(() => {
      const a = document.getElementById('hero-invite').getBoundingClientRect();
      const hit = (x, b) => x.left < b.right && x.right > b.left && x.top < b.bottom && x.bottom > b.top;
      return { bad: [...document.querySelectorAll('[data-floater]')].filter((f) => { const b = f.getBoundingClientRect(); return b.width && hit(a, b); }).map((f) => f.dataset.floater), h: a.height };
    });
    check(r.bad.length === 0, `${width}px: no Floater covers the Review invite${r.bad.length ? ' (' + r.bad.join(', ') + ')' : ''}`);
    check(r.h <= 44, `${width}px: the pill stays on one line (${r.h}px)`);
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
