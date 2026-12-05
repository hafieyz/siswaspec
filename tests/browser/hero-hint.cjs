// Changing hint in the Ask box (docs/specs/hero-redesign.md, "Changing hint",
// owner's decision 2026-12-05, after the 21st.dev "placeholders and vanish
// input"): only the hint changes, no vanish effect, the pills stay.
// - Every 3s the hint slides up and the next slides in; after one round it
//   rests on "Kursus apa, bajet berapa?".
// - Stops once the visitor types; pauses while the tab is hidden; never
//   changes with reduced motion or in the Compact hero.
// - Screen readers keep the box's own placeholder; the changing text is
//   aria-hidden and doesn't take taps.
// Time is driven with Playwright's clock (fastForward), not real waits.
const { chromium } = require('playwright');
const { page, run, say, check, failures } = require('./motion-chat.cjs');

const HINTS = ['Kursus apa, bajet berapa?', 'Perubatan, RM3000?', 'Perlu GPU untuk Senibina?',
  'RAM berapa, Data Sains?', 'Ringan untuk Perakaunan?', 'Multimedia, RM2000?'];
const START = HINTS[0];

const open = async (browser, opts = {}) => {
  const t = await page(browser, { ...opts, before: (p) => p.clock.install() });
  await t.p.setViewportSize({ width: opts.width || 390, height: 844 });
  await t.p.waitForSelector('#hero-ask:not(.hidden)');
  return t;
};
// What a sighted visitor reads as the hint right now ('' when none shows).
const shown = (t) => t.p.evaluate(() => {
  const input = document.getElementById('hero-input');
  const roll = document.querySelector('.hero-hint-roll');
  const vis = (e) => { if (!e) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5 && r.width > 0; };
  if (input.value) return '';
  if (roll && vis(roll)) { const cur = roll.querySelector('.hero-hint:not(.is-out)'); return cur ? cur.textContent : ''; }
  return getComputedStyle(input, '::placeholder').color === 'rgba(0, 0, 0, 0)' ? '' : input.getAttribute('placeholder');
});
const tick = async (t, n = 1) => { for (let i = 0; i < n; i++) await t.p.clock.fastForward(3000); await t.p.waitForTimeout(400); };

(async () => {
  const browser = await chromium.launch();

  // ---- One round through the six, then rest on the first
  {
    const t = await open(browser);
    check(await shown(t) === START, `starts on "${START}" (got "${await shown(t)}")`);
    const seen = [await shown(t)];
    for (let i = 1; i < HINTS.length; i++) { await tick(t); seen.push(await shown(t)); }
    check(JSON.stringify(seen) === JSON.stringify(HINTS), `shows the six hints in order, one every 3s (${seen.join(' | ')})`);
    await tick(t);
    check(await shown(t) === START, 'after one round it comes back to the first hint');
    await tick(t, 3);
    check(await shown(t) === START, 'and stays there (no second round)');
    check(await t.p.$eval('#hero-input', (e) => e.getAttribute('placeholder')) === START, 'the box\'s own placeholder (what screen readers get) stays the first hint');
    check(await t.p.$eval('.hero-hint-roll', (e) => e.getAttribute('aria-hidden') === 'true'), 'the changing text is aria-hidden');
    check(!t.errors.length, `no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }

  // ---- The slide: old hint moves up and fades, new one comes from below
  {
    const t = await open(browser);
    await t.p.clock.fastForward(3000);
    const mid = await t.p.evaluate(() => [...document.querySelectorAll('.hero-hint-roll .hero-hint')].map((e) => ({ out: e.classList.contains('is-out'), anims: e.getAnimations().length + (getComputedStyle(e).animationName !== 'none' ? 1 : 0) })));
    check(mid.length === 2 && mid.some((m) => m.out) && mid.every((m) => m.anims > 0), `during a change two hints animate, the old one leaving (${JSON.stringify(mid)})`);
    await t.p.waitForTimeout(500);
    check(await t.p.$$eval('.hero-hint-roll .hero-hint', (e) => e.length) === 1, 'after the slide only the new hint is left');
    await t.ctx.close();
  }

  // ---- Typing stops it for good; clearing shows the first hint, still
  {
    const t = await open(browser);
    await tick(t);
    await t.p.fill('#hero-input', 'a');
    check(await shown(t) === '', 'no hint while there is text');
    await tick(t, 2);
    await t.p.fill('#hero-input', '');
    await t.p.dispatchEvent('#hero-input', 'input');
    const after = await shown(t);
    check(after === START, `cleared box shows "${START}" (got "${after}")`);
    await tick(t, 2);
    check(await shown(t) === START, 'and it no longer changes');
    await t.ctx.close();
  }

  // ---- Hidden tab: no change while hidden, carries on when back
  {
    const t = await open(browser);
    await t.p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await tick(t, 3);
    check(await shown(t) === START, 'no change while the tab is hidden');
    await t.p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await tick(t);
    check(await shown(t) === HINTS[1], `carries on once the tab is back (got "${await shown(t)}")`);
    await t.ctx.close();
  }

  // ---- Reduced motion: never changes
  {
    const t = await open(browser, { reduced: true });
    await tick(t, 4);
    check(await shown(t) === START, 'reduced motion: the hint never changes');
    await t.ctx.close();
  }

  // ---- Compact hero: "Tanya susulan…", no changing
  {
    const t = await open(browser, { bodies: [run(say('Okay.'))] });
    await t.p.fill('#hero-input', 'Saya pelajar Kejuruteraan, bajet RM3000.');
    await t.p.press('#hero-input', 'Enter');
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming');
    await t.p.waitForTimeout(900);
    check(await shown(t) === 'Tanya susulan…', `Compact: the hint is "Tanya susulan…" (got "${await shown(t)}")`);
    await tick(t, 3);
    check(await shown(t) === 'Tanya susulan…', 'Compact: it doesn\'t change');
    await t.ctx.close();
  }

  // ---- The hint layer sits exactly on the real placeholder (no jump when it
  // hands back at the end of the round), desktop and phone
  for (const width of [1366, 390]) {
    const t = await open(browser, { width });
    const d = await t.p.evaluate(() => {
      const i = document.getElementById('hero-input'), cs = getComputedStyle(i), ir = i.getBoundingClientRect();
      const rr = document.querySelector('.hero-hint-roll').getBoundingClientRect(), rs = getComputedStyle(document.querySelector('.hero-hint-roll'));
      return { dx: rr.left - (ir.left + parseFloat(cs.paddingLeft)), dy: rr.top - (ir.top + parseFloat(cs.paddingTop)), font: rs.fontSize === cs.fontSize && rs.lineHeight === cs.lineHeight };
    });
    check(Math.abs(d.dx) <= 1 && Math.abs(d.dy) <= 1 && d.font, `${width}px: the hint layer lines up with the box's placeholder (dx ${d.dx.toFixed(1)}, dy ${d.dy.toFixed(1)}, same font ${d.font})`);
    await t.ctx.close();
  }

  // ---- Fits one line on a 360px phone; a tap on the hint only focuses the box
  {
    const t = await open(browser, { width: 360 });
    const fits = await t.p.evaluate((hints) => {
      const roll = document.querySelector('.hero-hint-roll'), cur = roll.querySelector('.hero-hint');
      const was = cur.textContent;
      const out = hints.map((h) => { cur.textContent = h; return { h, ok: cur.scrollWidth <= roll.clientWidth + 1 && cur.getBoundingClientRect().height < 40 }; });
      cur.textContent = was;
      return out.filter((o) => !o.ok).map((o) => o.h);
    }, HINTS);
    check(fits.length === 0, `every hint fits one line beside "Tanya" at 360px${fits.length ? ' (too long: ' + fits.join(', ') + ')' : ''}`);
    const r = await t.p.$eval('.hero-hint-roll', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + 20, y: b.top + b.height / 2 }; });
    await t.p.mouse.click(r.x, r.y);
    check(await t.p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input' && document.getElementById('hero-input').value === ''), 'tapping the hint puts the cursor in the box and fills nothing in');
    check(await t.p.evaluate(() => advisor.state.items.length === 0), 'tapping the hint sends nothing');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('all passed');
})().catch((e) => { console.error(e); process.exit(1); });
