// The chat's mascot (owner, 2026-12-12), as the avatar island: beside the
// newest answer on wide screens, 66px (owner, 2026-12-28; chat-page.cjs), else
// in the chat header, 44px.
// - Mood follows the advisor: "thinking" while an answer is worked out,
//   "replying" while its words stream in, "idle" when it is done.
// - A fixed size: the header band keeps its height.
// - It animates; with reduced motion it holds still.
// - Until the sprite sheet loads (or if it never does) the sparkle shows.
// - Decoration only: aria-hidden, the title names the AI.
const { chromium } = require('playwright');
const { say, run, page, askAndWait, noteShown, check, failures } = require('./motion-chat.cjs');

const recordMoods = (p) => p.addInitScript(() => {
  window.__moods = [];
  document.addEventListener('siswaspec:avatar-mood', (e) => window.__moods.push(e.detail.mood));
});
// A fingerprint of what the canvas shows now.
const snap = (t) => t.p.$eval('.ai-avatar canvas', (c) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 0, ink = 0;
  for (let i = 0; i < d.length; i += 4) { h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 3] * 7) >>> 0; if (d[i + 3] > 0) ink++; }
  return { h, ink };
});
const ready = (t) => t.p.waitForSelector('.ai-avatar canvas[data-avatar-ready]:not([hidden])', { timeout: 8000 }).then(() => true).catch(() => false);

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop: moods, size, animation
  {
    const t = await page(browser, { before: async (p) => { await recordMoods(p); await noteShown(p); }, bodies: [run(say('Ini cadangan saya.')), run(say('Ringkas.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    const moods = await t.p.evaluate(() => window.__moods.join(' > '));
    check(moods === 'thinking > replying > thinking > idle', `the mood follows the answer: thinking, replying, then idle (${moods})`);
    check(await t.p.evaluate(() => document.body.dataset.avatarMood) === 'idle', 'the mood is kept on <body data-avatar-mood> for a late island');

    check(await ready(t), 'the mascot loads and replaces the sparkle');
    const shown = await t.p.evaluate(() => window.__shown.filter((x) => x.css === 66));
    check(shown.length === 1 && shown[0].px === 66 && shown[0].ink > 800, `it is drawn before it is shown, so the square is never empty (${JSON.stringify(shown)})`);
    check(!(await t.p.$('.ai-avatar .ai-avatar-sparkle')), 'the sparkle is gone once the mascot shows');
    const box = await t.p.$eval('.ai-avatar canvas', (c) => { const r = c.getBoundingClientRect(); return { w: r.width, h: r.height, px: c.width, aria: c.getAttribute('aria-hidden'), host: c.closest('.ai-avatar').getAttribute('aria-hidden') }; });
    check(box.w === 66 && box.h === 66, `beside the answer the mascot is a 66px square (${box.w}x${box.h})`);
    check(box.px === 66, `the canvas draws at its shown size times the pixel ratio (${box.px}px at 1x)`);
    check(box.aria === 'true' && box.host === 'true', 'the mascot is decoration for screen readers');
    // Narrower: in the header, 44px. Chat baharu (44px) sets the band's
    // height, and the mascot fits inside it.
    await t.p.setViewportSize({ width: 800, height: 800 });
    await t.p.waitForFunction(() => { const c = document.querySelector('.ai-answer-head .ai-avatar canvas'); return c && c.width === c.clientWidth; }, null, { timeout: 10000 }).catch(() => {}); // its next drawing
    const small = await t.p.$eval('.ai-answer-head .ai-avatar canvas', (c) => ({ w: c.getBoundingClientRect().width, px: c.width })).catch(() => null);
    check(small && small.w === 44 && small.px === 44, `in the header it is a 44px square, drawn at that size (${JSON.stringify(small)})`);
    const band = await t.p.evaluate(() => {
      const h = document.querySelector('.ai-answer-head'), b = h.querySelector('[data-act="ai-new"]'), s = getComputedStyle(h);
      return { inner: h.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom), button: b.getBoundingClientRect().height };
    });
    check(band.inner === band.button, `the header band does not grow: its height is still the button's (${band.inner} vs ${band.button})`);
    check(await t.p.$eval('.ai-answer-title', (e) => e.textContent.trim()) === 'SiswaSpecs AI', 'the title still reads "SiswaSpecs AI"');
    await t.p.setViewportSize({ width: 1366, height: 800 }); await t.p.waitForTimeout(250);

    const a = await snap(t);
    check(a.ink > 200, `the canvas shows the mascot (${a.ink} painted pixels)`);
    const poses = new Set([a.h]);
    for (const end = Date.now() + 10000; poses.size < 4 && Date.now() < end;) { await t.p.waitForTimeout(50); poses.add((await snap(t)).h); }
    check(poses.size === 4, `the mascot moves (${poses.size} different pictures of 4)`);

    // The canvas follows the bridge mood.
    await t.p.evaluate(() => advisor.tellAvatar('thinking'));
    await t.p.waitForTimeout(100);
    check(await t.p.$eval('.ai-avatar canvas', (c) => c.dataset.avatarMood) === 'thinking', 'the mascot takes the advisor\'s mood');
    await t.p.evaluate(() => advisor.tellAvatar('idle'));

    // A second question runs the same moods again.
    await t.p.evaluate(() => { window.__moods = []; });
    await askAndWait(t, 'Ada lebih murah?');
    const again = await t.p.evaluate(() => window.__moods.join(' > '));
    check(again === 'thinking > replying > thinking > idle', `a follow-up runs the moods again (${again})`);
    check(t.errors.length === 0, `no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }

  // ---- Sample every simulated refresh across a full loop. The original
  // player held each sprite for 50ms and snapped back at the three-second mark.
  {
    const t = await page(browser, { before: (p) => p.clock.install({ time: new Date('2026-01-01T00:00:00Z') }) });
    await askAndWait(t, 'Kejuruteraan RM3000');
    check(await ready(t), 'animation timing: mascot loaded');
    await t.p.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
    await t.p.clock.runFor(200);
    for (const mood of ['idle', 'thinking', 'replying']) {
      await t.p.evaluate((mood) => {
        advisor.tellAvatar(mood);
        const c = document.querySelector('.ai-avatar canvas');
        const ctx = c.getContext('2d');
        const read = () => ctx.getImageData(0, 0, c.width, c.height).data;
        let prev = read();
        window.__changes = [];
        function measure() {
          const next = read();
          let change = 0;
          // Compare visible colour, ignoring RGB noise in transparent pixels.
          for (let i = 0; i < next.length; i += 4) {
            for (let j = i; j < i + 3; j++) change += Math.abs(next[j] * next[i + 3] - prev[j] * prev[i + 3]);
          }
          window.__changes.push(change);
          prev = next;
          if (window.__changes.length < 200) requestAnimationFrame(measure);
        }
        requestAnimationFrame(measure);
      }, mood);
      await t.p.clock.runFor(3300);
      const all = await t.p.evaluate(() => window.__changes);
      // It draws at most 30 times a second (speed audit 2026-12-18), so on a
      // 60 Hz screen every other display frame repeats the last drawing:
      // never two repeats in a row, and the drawn frames stay smooth. One
      // exception: the loop turns back every 2.95 s, and the drawings just
      // before and after a turn can be the same picture (three repeats). The
      // 200 frames hold at most two turns.
      const gaps = all.map((d) => (d ? 'x' : '0')).join('').split('x').filter((g) => g.length > 1);
      const twice = gaps.length > 2 || gaps.some((g) => g.length > 3);
      const changes = all.filter((d) => d > 0);
      const mean = changes.reduce((sum, d) => sum + d, 0) / changes.length;
      check(all.length === 200 && !twice && changes.length >= 90, `${mood}: smooth between source frames (${changes.length} of 200 display frames drawn)`);
      check(Math.max(...changes) < mean * 4, `${mood}: no sudden jump at the mood change or loop boundary`);
    }
    await t.ctx.close();
  }

  // ---- Reduced motion: one still pose
  {
    const t = await page(browser, { reduced: true, bodies: [run(say('Okay.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    check(await ready(t), 'reduced motion: the mascot still shows');
    await t.p.mouse.move(10, 10);
    const a = await snap(t); await t.p.mouse.move(900, 700); await t.p.waitForTimeout(700); const b = await snap(t);
    check(a.ink > 200 && a.h === b.h, 'reduced motion: the mascot holds still, eyes too');
    await t.ctx.close();
  }

  // ---- The sheet fails to load: the sparkle stays
  {
    const t = await page(browser, { before: (p) => p.route(/siswa-mascot\.webp/, (r) => r.fulfill({ status: 404 })), bodies: [run(say('Okay.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.waitForTimeout(800);
    const s = await t.p.evaluate(() => ({ sparkle: !!document.querySelector('.ai-avatar svg'), canvas: getComputedStyle(document.querySelector('.ai-avatar canvas') || document.body).display }));
    check(s.sparkle && s.canvas === 'none', `no sprite sheet: the sparkle stays and no blank canvas shows (${JSON.stringify(s)})`);
    await t.ctx.close();
  }

  // ---- Phone: same square, band unchanged
  {
    const t = await page(browser, { width: 390, bodies: [run(say('Okay.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    check(await ready(t), 'phone: the mascot shows');
    const r = await t.p.$eval('.ai-avatar canvas', (c) => c.getBoundingClientRect().width);
    const band = await t.p.evaluate(() => {
      const h = document.querySelector('.ai-answer-head'), b = h.querySelector('[data-act="ai-new"]'), s = getComputedStyle(h);
      return { inner: h.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom), button: b.getBoundingClientRect().height };
    });
    check(r === 44 && band.inner === band.button, `phone: 44px mascot, the band keeps the button's height (${r}px, ${band.inner} vs ${band.button})`);
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
