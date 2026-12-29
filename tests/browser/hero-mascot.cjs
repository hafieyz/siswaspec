// The hero mascot (owner's hero mockup, approved 2026-12-12; docs/specs/hero-redesign.md):
// - The mascot sits above the Headline in a scene with orbit lines (desktop:
//   beside it, in the right column, Choice 2 mockup); all of it is
//   decoration (aria-hidden).
// - First paint is a small still picture; the animation (the same sheet as
//   the chat header mascot) loads after the page and replaces it.
// - The bubble reacts only to the student: hello, "Bajet anda berapa?" on
//   focus (then back to hello), "Saya dengar…" while typing, hello when
//   cleared, "Sekejap, saya semak…" when a question is sent. No idle lines.
// - Clicking the mascot: desktop focuses the Ask box in Tanya AI mode (this
//   file's pages start there); phones only change the bubble (no keyboard
//   popping up).
// - The scene fades out in the Compact hero and comes back with "Chat baharu".
// - Reduced motion: the mascot holds still.
const { chromium } = require('playwright');
const { say, run, page, askAndWait, noteShown, neverBlank, check, failures } = require('./motion-chat.cjs');

const bubble = (t) => t.p.$eval('.hero-bubble', (e) => e.textContent.trim());
const ready = (t) => t.p.waitForSelector('.hero-mascot canvas[data-avatar-ready]:not([hidden])', { timeout: 10000 }).then(() => true).catch(() => false);
const visible = (t, sel) => t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05; }).catch(() => false);
const snap = (t) => t.p.$eval('.hero-mascot canvas', (c) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0, ink = 0;
  for (let i = 0; i < d.length; i += 4) { h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 3] * 7) >>> 0; if (d[i + 3] > 0) ink++; }
  return { h, ink, full: c.width === Math.round(c.clientWidth * devicePixelRatio) };
});
// Looks again until the picture is as asked, or gives back the last one after
// 10 seconds. "Ready" only means that the mascot's pictures have loaded: the
// canvas is empty until the first drawing, later still on a busy machine.
const until = async (t, ok) => {
  let s = await snap(t);
  for (const end = Date.now() + 10000; !ok(s) && Date.now() < end; s = await snap(t)) await t.p.waitForTimeout(50);
  return s;
};
const drawn = (t) => until(t, (s) => s.ink > 500 && s.full);
const sheetRequests = (t, name = 'siswa-mascot') => t.p.evaluate((n) => performance.getEntriesByType('resource').filter((e) => e.name.endsWith('/' + n + '.webp')).length, name);
// The nine twinkling sparks (owner's Choice 2 mockup, 2026-12-12).
const sparks = (t) => t.p.$$eval('.hero-spark', (els) => els.map((e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return { anim: cs.animationName, w: r.width, star: getComputedStyle(e, '::before').content }; }));

(async () => {
  const browser = await chromium.launch();

  // ---- First paint, before any script: the still picture and the greeting
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 }, javaScriptEnabled: false });
    await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto((process.env.SITE || 'http://127.0.0.1:8765') + '/index.html');
    const first = await p.evaluate(() => {
      const scene = document.querySelector('.hero-scene'), img = scene && scene.querySelector('img.hero-mascot-img');
      const h1 = document.querySelector('#hero h1').getBoundingClientRect();
      return { hidden: scene && scene.getAttribute('aria-hidden'), src: img && img.getAttribute('src'), alt: img && img.getAttribute('alt'), w: img && img.width, beside: scene.getBoundingClientRect().left >= h1.right - 1, bubble: scene.querySelector('.hero-bubble').textContent.trim() };
    });
    check(first.hidden === 'true', 'the mascot scene is decoration (aria-hidden)');
    check(/siswa-mascot-still\.webp$/.test(first.src || '') && first.alt === '' && first.w > 0, `first paint shows the still picture (${first.src})`);
    check(first.beside, 'desktop: the scene sits beside the Headline (two columns)');
    check(first.bubble === 'Hai, saya SiswaSpecs!', `the bubble greets before any script runs (${first.bubble})`);
    const still = await p.evaluate(async (u) => (await fetch(u)).blob().then((b) => b.size), first.src);
    check(still <= 15 * 1024, `the still picture is small (${Math.round(still / 1024)} KB)`);
    await ctx.close();
  }

  // ---- Desktop: animation, bubble, click, compact and back
  {
    const t = await page(browser, { before: noteShown, bodies: [run(say('Ini cadangan saya.'))] });
    check(await ready(t), 'the animation replaces the still picture once its sheet loads');
    const [solid, shown] = await neverBlank(t.p, 1);
    check(solid, `it is drawn before it is shown, so the mascot never blinks (${shown})`);
    check(!(await t.p.$('.hero-mascot img')), 'the still picture is gone');
    // Sharp on desktop: the full 384px sheet, not the 192px copy.
    check(await sheetRequests(t, 'siswa-mascot-hd') === 1, 'desktop: the hero loads the full-size sheet (384px frames)');
    const sp = await sparks(t);
    check(sp.length === 9 && sp.every((x) => x.anim === 'hero-twinkle' && x.w > 0 && /\u2726|✦/.test(x.star)), `desktop: nine sparks twinkle around the mascot (${sp.length}, ${sp[0] && sp[0].anim})`);
    const poses = new Set([(await drawn(t)).h]);
    for (let i = 0; i < 3; i++) poses.add((await until(t, (s) => s.ink > 500 && !poses.has(s.h))).h);
    check(poses.size === 4, `the mascot moves (${poses.size} different pictures of 4)`);
    check(await bubble(t) === 'Hai, saya SiswaSpecs!', 'it greets');

    await t.p.focus('#hero-input');
    check(await bubble(t) === 'Bajet anda berapa?', `focusing the empty Ask box asks the budget (${await bubble(t)})`);
    await t.p.waitForTimeout(2700);
    check(await bubble(t) === 'Hai, saya SiswaSpecs!', 'then rests back to the greeting');
    await t.p.type('#hero-input', 'Kej');
    check(await bubble(t) === 'Saya dengar…', `typing: "Saya dengar…" (${await bubble(t)})`);
    await t.p.fill('#hero-input', '');
    await t.p.dispatchEvent('#hero-input', 'input');
    check(await bubble(t) === 'Hai, saya SiswaSpecs!', 'clearing the box greets again');

    // No idle chatter: nothing changes while the student does nothing.
    await t.p.evaluate(() => document.activeElement.blur());
    const quiet = [];
    for (let i = 0; i < 11; i++) { quiet.push(await bubble(t)); await t.p.waitForTimeout(1000); }
    check(new Set(quiet).size === 1, `no idle lines over 11 seconds (${[...new Set(quiet)].join(' / ')})`);

    await t.p.click('.hero-mascot-stage');
    check(await t.p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input'), 'desktop: clicking the mascot puts the cursor in the Ask box');
    check(await bubble(t) === 'Anda ambil kursus apa?', `and asks the course (${await bubble(t)})`);

    await t.p.evaluate(() => { window.__lines = []; new MutationObserver(() => window.__lines.push(document.querySelector('.hero-bubble')?.textContent.trim())).observe(document.querySelector('.hero-mascot'), { subtree: true, childList: true, characterData: true }); });
    await askAndWait(t, 'Kejuruteraan RM3000');
    check(await t.p.evaluate(() => window.__lines.includes('Sekejap, saya semak…')), 'sending a question: "Sekejap, saya semak…"');
    check(!(await visible(t, '.hero-scene')), 'the Compact hero has no mascot scene (the chat header mascot takes over)');
    check(await sheetRequests(t) === 1 && await sheetRequests(t, 'siswa-mascot-hd') === 1, `the chat header loads the small sheet once; the hero's full sheet is not loaded again (${await sheetRequests(t)}, ${await sheetRequests(t, 'siswa-mascot-hd')})`);

    await t.p.click('#ai-answer [data-act="ai-new"]'); await t.p.waitForTimeout(900);
    check(await visible(t, '.hero-scene') && await bubble(t) === 'Hai, saya SiswaSpecs!', `"Chat baharu" brings the mascot back, greeting (${await bubble(t)})`);
    check(t.errors.length === 0, `no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }

  // ---- Phone: no keyboard from a tap, everything on the first screen
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.route(/railway\.app\/health/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' }));
    await ctx.route(/railway\.app\/(?!health)|cloudflareinsights/, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto((process.env.SITE || 'http://127.0.0.1:8765') + '/index.html');
    const t = { p };
    check(await ready(t), 'phone: the mascot animates');
    check(await sheetRequests(t, 'siswa-mascot-hd') === 0 && await sheetRequests(t) === 1, 'phone: the small sheet only (spares mobile data)');
    check((await sparks(t)).filter((x) => x.w > 0).length === 9, 'phone: the sparks show too');
    await p.tap('.hero-mascot-stage');
    check(await p.evaluate(() => !document.activeElement || document.activeElement.id !== 'hero-input'), 'phone: tapping the mascot does not open the keyboard');
    check(await bubble(t) === 'Anda ambil kursus apa?', 'phone: it asks the course');
    const fold = await p.evaluate(() => ({ ask: document.getElementById('hero-ask').getBoundingClientRect().bottom, vh: innerHeight, wide: document.documentElement.scrollWidth <= document.documentElement.clientWidth }));
    check(fold.ask < fold.vh - 60, `phone: the Ask box is on the first screen (${Math.round(fold.ask)} of ${fold.vh})`);
    check(fold.wide, 'phone: no sideways scroll');
    await ctx.close();
  }

  // ---- Phones with the Review strip: the mascot gets the spare height, and
  // the bubble never covers its face or its cap (owner's phone checks,
  // 2026-12-12: the cap starts about 4% down the mascot's box)
  for (const [w, h] of [[390, 844], [412, 915], [360, 740]]) {
    const t = await page(browser, { width: w });
    await t.p.setViewportSize({ width: w, height: h });
    await t.p.waitForTimeout(1200);
    const m = await t.p.evaluate(() => {
      const box = (s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return { top: r.top, h: r.height, shown: r.height > 0 && getComputedStyle(e).display !== 'none' }; };
      const ask = document.getElementById('hero-ask').getBoundingClientRect();
      return { strip: document.getElementById('hero').classList.contains('has-strip'), mascot: box('.hero-mascot'), bubble: box('.hero-bubble'), heroTop: document.getElementById('hero').getBoundingClientRect().top, askBottom: ask.bottom, vh: innerHeight };
    });
    const tag = `${w}x${h} with the strip`;
    check(m.strip, `${tag}: the Review strip shows`);
    if (h >= 780) {
      check(m.mascot.h >= 120, `${tag}: the mascot gets the spare height (${Math.round(m.mascot.h)}px)`);
      check(m.bubble.shown && m.bubble.top + m.bubble.h <= m.mascot.top + m.mascot.h * 0.03, `${tag}: the bubble sits above the cap (bubble bottom ${Math.round(m.bubble.top + m.bubble.h)}, mascot top ${Math.round(m.mascot.top)})`);
      check(m.bubble.top >= m.heroTop + 4, `${tag}: the bubble stays inside the hero card`);
    } else {
      check(m.mascot.h >= 60, `${tag}: the mascot shows (${Math.round(m.mascot.h)}px)`);
      check(!m.bubble.shown, `${tag}: no room for the bubble without covering the face, so it waits`);
    }
    check(m.askBottom < m.vh - 60, `${tag}: the Ask box is on the first screen (${Math.round(m.askBottom)} of ${m.vh})`);
    await t.ctx.close();
  }

  // ---- A window that grows past 900px swaps to the full sheet, and back
  {
    const t = await page(browser, { width: 700, before: noteShown });
    check(await ready(t), 'narrow window: the mascot animates');
    check(await sheetRequests(t, 'siswa-mascot-hd') === 0, 'narrow window: the small sheet');
    await t.p.setViewportSize({ width: 1366, height: 800 });
    await t.p.waitForFunction(() => performance.getEntriesByType('resource').some((e) => e.name.endsWith('/siswa-mascot-hd.webp')), null, { timeout: 5000 }).catch(() => {});
    check(await sheetRequests(t, 'siswa-mascot-hd') === 1, 'window widened past 900px: the full sheet loads');
    check(await ready(t), 'window widened: the mascot still animates');
    const [solid, shown] = await neverBlank(t.p, 2);
    check(solid, `each sheet is drawn before it is shown (${shown})`);
    await t.ctx.close();
  }

  // ---- Reduced motion: still
  {
    const t = await page(browser, { reduced: true, before: noteShown });
    check(await ready(t), 'reduced motion: the mascot shows');
    const [solid, shown] = await neverBlank(t.p, 1);
    check(solid, `reduced motion: drawn before it is shown (${shown})`);
    await t.p.mouse.move(10, 10);
    const a = await drawn(t); await t.p.mouse.move(1000, 600); await t.p.waitForTimeout(700); const b = await snap(t);
    check(a.ink > 500 && a.h === b.h, 'reduced motion: the mascot holds still');
    check((await sparks(t)).every((x) => x.anim === 'none'), 'reduced motion: the sparks hold still');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
