// Motion round PR 2 (docs/specs/motion-round.md, A3): the hero box's idle
// glow. The rotating example placeholders (A4) gave way to a fixed placeholder
// and the Example chips in the hero redesign (docs/specs/hero-redesign.md).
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

  // The placeholder (hero redesign spec): fixed, no rotating examples, since
  // the Example chips show what to ask.
  {
    const t = await page(browser, { bodies: [run(say('Okay.'))] });
    await t.p.waitForTimeout(3500); // the old rotator ticked every 3s
    const a = await rot(t, '#hero-input');
    ok(a.text === null && a.placeholder === 'Kursus apa, bajet berapa?', 'hero box: a fixed placeholder, no rotating examples ' + JSON.stringify(a));
    ok(await t.p.getByLabel('Tanya tentang laptop untuk kursus anda').evaluate((el) => el.id) === 'hero-input', 'hero input keeps its label');
    // An example chip asks; the box then reads "Tanya susulan…".
    await t.p.click('.hero-chip');
    await t.p.waitForTimeout(500);
    ok((await rot(t, '#hero-input')).placeholder === 'Tanya susulan…', 'after the first question the box reads "Tanya susulan…"');
    ok(t.errors.length === 0, 'no page errors ' + JSON.stringify(t.errors));
    await t.ctx.close();
  }
  {
    // A restored conversation reads "Tanya susulan…" at once.
    const t = await page(browser);
    await t.p.evaluate(() => { advisor.state.items.push({ kind: 'user', text: 'hai' }); advisor.save(); });
    await t.p.reload();
    await t.p.waitForTimeout(500);
    ok((await rot(t, '#hero-input')).placeholder === 'Tanya susulan…', 'a restored conversation reads "Tanya susulan…"');
    await t.ctx.close();
  }
  {
    // Reduced motion: no glow animation.
    const t = await page(browser, { reduced: true });
    await t.p.waitForTimeout(300);
    ok((await rot(t, '#hero-input')).placeholder === 'Kursus apa, bajet berapa?', 'reduced: same placeholder');
    ok((await heroState(t)).running === 0, 'reduced: hero glow not animating');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
