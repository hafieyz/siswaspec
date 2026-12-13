// Keyboard use of the chat parts on Utama (owner, 2026-12-12): everything a
// student can click in the hero and the answer can be reached and used from
// the keyboard alone, with a visible focus ring.
// - Ask box: Enter sends, Shift+Enter starts a new line; Tab goes to "Tanya",
//   then the example chips; Enter on a chip asks it.
// - After an answer the cursor is back in the Ask box (desktop).
// - The answer: Tab reaches "Mula semula", every card's shop link and
//   "Kenapa ini?", and the follow-up chips, in reading order. Enter and Space
//   open and close "Kenapa ini?" (aria-expanded follows). Enter on a
//   follow-up chip asks it.
// - "Mula semula" from the keyboard leaves the cursor in the Ask box, not
//   lost on the page.
// - Desktop: Tab reaches "Pilih kursus"; the form works from the keyboard
//   (course with the arrow keys, budget, "Cari laptop").
// - The mascot scene is decoration: nothing in it takes focus.
const { chromium } = require('playwright');
const { L, tool, say, run, page, check, failures } = require('./motion-chat.cjs');

// Cards with their reasons, so each has a "Kenapa ini?" button.
const why = { reason: 'RAM 16GB cukup untuk SolidWorks.', score: 80, scoreParts: { headroom: 30, value: 20, shopee: 10, reviews: 20 } };
const cards3 = () => tool('c1', 'show_laptops', { listings: [L('1', why), L('2', why), L('3', why)], pricesAsOf: '2026-12-01', category: 'Engineering', budgetRm: 3000 });
// What has the focus, in words a failure message can show.
const focus = (p) => p.evaluate(() => {
  const e = document.activeElement;
  if (!e || e === document.body) return 'body';
  return (e.id ? '#' + e.id : '') + '.' + [...e.classList].join('.') + ' "' + (e.textContent || e.value || '').trim().slice(0, 30) + '"';
});
// The focused element shows a ring (outline or box-shadow) after keyboard use.
const ring = (p) => p.evaluate(() => {
  const e = document.activeElement;
  if (!e || e === document.body) return false;
  const cs = getComputedStyle(e);
  const wrap = e.closest('.hero-ask, .hero-control');
  const ws = wrap ? getComputedStyle(wrap) : null;
  const has = (s) => s && ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none'));
  return has(cs) || has(ws);
});
const settle = async (p) => {
  await p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 15000 }).catch(() => {});
  await p.waitForFunction(() => { const h = document.getElementById('hero'); return !/is-leaving|is-moving|is-entering/.test(h.className)
    && h.getAnimations({ subtree: true }).every((x) => x.playState !== 'running' || x.effect.getTiming().iterations === Infinity); }, null, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(200);
};
// Press Tab until the focus matches, at most n times; returns what it passed.
async function tabTo(p, test, n = 40, key = 'Tab') {
  const seen = [];
  for (let i = 0; i < n; i++) {
    await p.keyboard.press(key);
    const hit = await p.evaluate(test);
    seen.push(await focus(p));
    if (hit) return { ok: true, seen };
  }
  return { ok: false, seen };
}

(async () => {
  const browser = await chromium.launch();

  // ---- Ask box, chips, the answer, "Kenapa ini?", follow-ups, Mula semula
  {
    const t = await page(browser, { bodies: [run(cards3(), say('Ini tiga pilihan.')), run(say('Jawapan kedua.'))] });
    const { p } = t;
    await p.waitForTimeout(600);
    await p.focus('#hero-input');
    await p.keyboard.type('Saya pelajar');
    await p.keyboard.press('Shift+Enter');
    await p.keyboard.type('Kejuruteraan');
    check(await p.$eval('#hero-input', (e) => e.value) === 'Saya pelajar\nKejuruteraan' && t.sent.agent.length === 0, 'Shift+Enter starts a new line and sends nothing');
    await p.fill('#hero-input', '');

    // Tab: Ask box -> Tanya -> the first chip.
    await p.focus('#hero-input');
    await p.keyboard.type('x');
    await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.matches('.hero-ask-send')), `Tab from the Ask box goes to "Tanya" (${await focus(p)})`);
    check(await ring(p), '"Tanya" shows a focus ring');
    await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.matches('.hero-chip')), `then to the first example chip (${await focus(p)})`);
    check(await ring(p), 'the chip shows a focus ring');
    await p.fill('#hero-input', '').catch(() => {});
    await p.focus('.hero-chip');
    await p.keyboard.press('Enter');
    await settle(p);
    check(t.sent.agent.length === 1, 'Enter on an example chip asks it');
    check(await p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input'), `after the answer the cursor is back in the Ask box (${await focus(p)})`);

    // Into the answer, backwards from the Ask box: follow-up chips, then each
    // card's links and "Kenapa ini?", then "Mula semula".
    const back = await tabTo(p, () => document.activeElement.matches('#ai-answer [data-act="ai-new"]'), 60, 'Shift+Tab');
    check(back.ok, `Shift+Tab from the Ask box reaches "Mula semula" (${back.seen.length} steps)`);
    const passed = back.seen.join(' | ');
    check(/ai-chip/.test(passed), `on the way: the follow-up chips (${passed.slice(0, 300)})`);
    check((passed.match(/ai-why-btn/g) || []).length === 3, `on the way: all three "Kenapa ini?" buttons (${(passed.match(/ai-why-btn/g) || []).length})`);
    check(await ring(p), '"Mula semula" shows a focus ring');

    // "Kenapa ini?" with Enter and Space.
    const why = await tabTo(p, () => document.activeElement.matches('.ai-why-btn'), 20);
    check(why.ok, 'Tab reaches the first "Kenapa ini?"');
    check(await ring(p), '"Kenapa ini?" shows a focus ring');
    await p.keyboard.press('Enter');
    check(await p.evaluate(() => document.activeElement.getAttribute('aria-expanded') === 'true' && !document.getElementById(document.activeElement.getAttribute('aria-controls')).classList.contains('hidden')), 'Enter opens "Kenapa ini?" (aria-expanded true, the reasons show)');
    await p.keyboard.press('Space');
    check(await p.evaluate(() => document.activeElement.getAttribute('aria-expanded') === 'false'), 'Space closes it again');

    // A follow-up chip with Enter ("Bandingkan 3 ini" opens Bandingkan
    // instead of asking, so take "Ada lebih murah?").
    const chip = await tabTo(p, () => document.activeElement.matches('.ai-followups .ai-chip') && /Ada lebih murah/.test(document.activeElement.textContent), 40);
    check(chip.ok, 'Tab reaches the follow-up chips');
    check(await ring(p), 'the follow-up chip shows a focus ring');
    await p.keyboard.press('Enter');
    await settle(p);
    check(t.sent.agent.length === 2, 'Enter on a follow-up chip asks it');

    // "Mula semula" from the keyboard: the cursor lands in the Ask box.
    await p.focus('#ai-answer [data-act="ai-new"]');
    await p.keyboard.press('Enter');
    await settle(p);
    check(await p.evaluate(() => !document.getElementById('hero').classList.contains('is-compact')), '"Mula semula": back to the full hero');
    check(await p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input'), `"Mula semula" from the keyboard: the cursor is in the Ask box (${await focus(p)})`);
    await t.ctx.close();
  }

  // ---- Desktop: "Pilih kursus" and the form from the keyboard
  {
    const t = await page(browser, { bodies: [run(say('Ini cadangan saya.'))] });
    const { p } = t;
    await p.waitForTimeout(600);
    await p.focus('#hero-input');
    const sw = await tabTo(p, () => document.activeElement.matches('.hero-switch-back'), 8);
    check(sw.ok, `Tab from the Ask box reaches "Pilih kursus" (${sw.seen.join(' | ')})`);
    check(await ring(p), '"Pilih kursus" shows a focus ring');
    await p.keyboard.press('Enter');
    check(await p.evaluate(() => document.activeElement.id === 'hero-course'), `Enter on "Pilih kursus": the cursor is in the course (${await focus(p)})`);
    check(await ring(p), 'the course field shows a focus ring');
    // Kejuruteraan is the third course in the list.
    for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowDown');
    check(await p.$eval('#hero-course', (e) => e.value) === 'Engineering', `arrow keys pick the course (${await p.$eval('#hero-course', (e) => e.value)})`);
    await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.id === 'hero-budget'), 'Tab goes to the budget');
    await p.keyboard.type('3000');
    check(await p.$eval('#hero-budget', (e) => e.value) === '3,000', 'the budget takes digits and adds the comma');
    await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.matches('.hero-finder-send')), `Tab goes to "Cari laptop" (${await focus(p)})`);
    check(await ring(p), '"Cari laptop" shows a focus ring');
    await p.keyboard.press('Enter');
    await settle(p);
    const asked = t.sent.agent[0] ? JSON.stringify(t.sent.agent[0]) : '';
    check(/Kejuruteraan, bajet RM3,000/.test(asked), 'Enter on "Cari laptop" asks "Kejuruteraan, bajet RM3,000"');
    await t.ctx.close();
  }

  // ---- The mascot scene takes no focus
  {
    const t = await page(browser, {});
    await t.p.waitForTimeout(600);
    const n = await t.p.$$eval('.hero-scene a, .hero-scene button, .hero-scene input, .hero-scene select, .hero-scene textarea, .hero-scene [tabindex]:not([tabindex="-1"])', (els) => els.length);
    check(n === 0, `nothing in the mascot scene takes focus (${n})`);
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
