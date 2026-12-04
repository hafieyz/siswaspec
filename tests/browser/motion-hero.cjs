// Motion round PR 2 (docs/specs/motion-round.md, A3/A4): the hero box's idle
// glow and the rotating example placeholders in the hero box (the only input
// since the Dashboard AI spec removed the chat panel).
const { chromium } = require('playwright');
const { page, run, say, check } = require('./motion-chat.cjs');
const failures = [];
const ok = (cond, what) => { if (!cond) failures.push(what); check(cond, what); };

const heroState = (t) => t.p.evaluate(() => {
  const box = document.getElementById('hero-ask');
  return {
    beam: box.classList.contains('beam'), idle: box.classList.contains('is-idle'), paused: box.classList.contains('is-paused'),
    running: box.getAnimations({ subtree: true }).filter((a) => a.animationName === 'beam-spin' && a.playState === 'running').length,
    shadow: getComputedStyle(box).boxShadow, border: getComputedStyle(box).borderColor,
  };
});
const rot = (t, sel) => t.p.evaluate((s) => {
  const input = document.querySelector(s);
  const o = input && input.parentElement.querySelector('.ph-rotator');
  return { text: o ? o.textContent : null, placeholder: input ? input.getAttribute('placeholder') : null };
}, sel);

(async () => {
  const browser = await chromium.launch();
  for (const width of [1366, 360]) {
    for (const scheme of ['light', 'dark']) {
      const tag = `${width}px ${scheme}: `;
      const t = await page(browser, { width });
      await t.p.emulateMedia({ colorScheme: scheme });
      await t.p.waitForTimeout(300);
      let st = await heroState(t);
      ok(st.beam && st.idle && !st.paused, tag + 'hero box has beam + is-idle ' + JSON.stringify(st));
      ok(st.running > 0, tag + 'hero glow animates while idle (' + st.running + ')');
      // Review Focus 4: keyboard focus stops the glow and the focus ring stays.
      const before = st.shadow;
      for (let i = 0; i < 40; i++) {
        await t.p.keyboard.press('Tab');
        if (await t.p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input')) break;
      }
      st = await heroState(t);
      ok(await t.p.evaluate(() => document.activeElement.id) === 'hero-input', tag + 'Tab reaches the hero input');
      ok(!st.idle && st.running === 0, tag + 'focus stops the glow ' + JSON.stringify({ idle: st.idle, running: st.running }));
      ok(st.shadow !== before && /rgb|oklch|color/.test(st.shadow), tag + 'focus ring still drawn on the box: ' + st.shadow);
      await t.p.evaluate(() => document.activeElement.blur());
      await t.p.waitForTimeout(100);
      ok((await heroState(t)).idle, tag + 'an empty box glows again after blur');
      await t.p.fill('#hero-input', 'Senibina');
      await t.p.evaluate(() => document.activeElement.blur());
      ok(!(await heroState(t)).idle, tag + 'a box with text stays still after blur');
      await t.p.fill('#hero-input', '');
      await t.ctx.close();
    }
    // Paused when scrolled away.
    const t = await page(browser, { width });
    // Wait for the Dashboard data first: it changes the page length under a scroll.
    await t.p.waitForFunction(() => typeof app !== 'undefined' && app.state.allSubmissions.length > 0, null, { timeout: 15000 }).catch(() => {});
    await t.p.evaluate(() => { document.body.style.paddingBottom = '3000px'; window.scrollTo(0, 3000); }); // room to scroll the hero away, whatever the page length
    await t.p.waitForFunction(() => document.getElementById('hero-ask').classList.contains('is-paused'), null, { timeout: 2000 }).catch(() => {});
    ok((await heroState(t)).paused, `${width}px: hero glow pauses when scrolled away`);
    await t.p.evaluate(() => window.scrollTo(0, 0));
    await t.p.waitForFunction(() => !document.getElementById('hero-ask').classList.contains('is-paused'), null, { timeout: 2000 }).catch(() => {});
    ok(!(await heroState(t)).paused, `${width}px: and resumes when back`);
    await t.ctx.close();
  }

  // Rotating placeholders.
  {
    const t = await page(browser, { bodies: [run(say('Okay.'))] });
    const a = await rot(t, '#hero-input');
    ok(a.text && a.placeholder === '', 'hero rotator shows an example and hides the real placeholder ' + JSON.stringify(a));
    // The rotator ticks every 3s; allow a slow machine up to 6s to show the next one.
    let b = a;
    for (let i = 0; i < 24 && !(b.text && b.text !== a.text); i++) { await t.p.waitForTimeout(250); b = await rot(t, '#hero-input'); }
    ok(b.text && b.text !== a.text, 'hero example changes within 6s: ' + JSON.stringify([a.text, b.text]));
    ok(await t.p.evaluate(() => { const o = document.querySelector('#hero-input + .ph-rotator'); return o ? o.getAttribute('aria-hidden') : null; }) === 'true', 'rotator is aria-hidden');
    await t.p.focus('#hero-input');
    const c = await rot(t, '#hero-input');
    ok(c.text === null && c.placeholder === 'Cth: Senibina, bajet RM3500', 'focus stops the rotator and restores the placeholder ' + JSON.stringify(c));
    ok(await t.p.getByLabel('Tanya tentang laptop untuk kursus anda').evaluate((el) => el.id) === 'hero-input', 'hero input keeps its label');
    ok(t.errors.length === 0, 'no page errors ' + JSON.stringify(t.errors));
    await t.ctx.close();
  }
  {
    // A question asked without focusing the box (an example chip) stops the
    // examples too, and the box then reads "Tanya susulan…".
    const t = await page(browser, { bodies: [run(say('Okay.'))] });
    ok(!!(await rot(t, '#hero-input')).text, 'examples rotate before the first question');
    await t.p.click('.hero-chip');
    await t.p.waitForTimeout(500);
    const e = await rot(t, '#hero-input');
    ok(e.text === null && e.placeholder === 'Tanya susulan…', 'after the first question: no examples, "Tanya susulan…" ' + JSON.stringify(e));
    await t.ctx.close();
  }
  {
    // A restored conversation: no examples rotating.
    const t = await page(browser);
    await t.p.evaluate(() => { advisor.state.items.push({ kind: 'user', text: 'hai' }); advisor.save(); });
    await t.p.reload();
    await t.p.waitForTimeout(500);
    const f = await rot(t, '#hero-input');
    ok(f.text === null && f.placeholder === 'Tanya susulan…', 'a restored conversation has no rotator ' + JSON.stringify(f));
    await t.ctx.close();
  }
  {
    // Reduced motion: no rotators, original placeholders, no glow animation.
    const t = await page(browser, { reduced: true });
    await t.p.waitForTimeout(300);
    ok(await t.p.$$eval('.ph-rotator', (e) => e.length) === 0, 'reduced: no rotators');
    ok((await rot(t, '#hero-input')).placeholder === 'Cth: Senibina, bajet RM3500', 'reduced: hero placeholder unchanged');
    ok((await heroState(t)).running === 0, 'reduced: hero glow not animating');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
