// Hallmark audit of the Tanya button (2026-12-05, owner approved the fixes):
// - 39a/26b: a disabled button looks disabled (dimmed, not-allowed cursor,
//   no hover change, no shimmer), site-wide for main and secondary buttons.
// - F15: the Tanya button is a pill, so its corners nest inside the box's.
// - F12/39a: it is as tall as the text area, so it sits centred.
// - Its label is 14px on desktop and phones.
// - One focus ring: the box's ring only while the cursor is in the text area.
const { chromium } = require('playwright');
const { page, check, failures } = require('./motion-chat.cjs');
const B = '#hero-ask .hero-ask-send';

const geo = (t) => t.p.evaluate((B) => {
  const b = document.querySelector(B), i = document.getElementById('hero-input'), box = document.getElementById('hero-ask');
  const r = b.getBoundingClientRect(), ir = i.getBoundingClientRect(), br = box.getBoundingClientRect(), cs = getComputedStyle(b);
  return { h: r.height, inputH: ir.height, top: r.top - br.top, bottom: br.bottom - r.bottom, radius: parseFloat(cs.borderTopLeftRadius), font: cs.fontSize };
}, B);
const look = (t, sel) => t.p.$eval(sel, (e) => { const cs = getComputedStyle(e); return { opacity: Number(cs.opacity), cursor: cs.cursor, bg: cs.backgroundColor, border: cs.borderColor, color: cs.color, shimmer: e.getAnimations({ subtree: true }).some((a) => a.animationName === 'shimmer') }; });

(async () => {
  const browser = await chromium.launch();

  for (const width of [1366, 390]) {
    const t = await page(browser, { width });
    await t.p.setViewportSize({ width, height: width > 900 ? 800 : 844 });
    await t.p.waitForSelector('#hero-ask:not(.hidden)'); await t.p.waitForTimeout(300);
    const g = await geo(t);
    check(g.radius >= g.h / 2, `${width}px: Tanya is a pill (radius ${g.radius}, height ${g.h})`);
    check(Math.abs(g.h - g.inputH) <= 1, `${width}px: Tanya is as tall as the text area (${g.h} vs ${g.inputH})`);
    check(Math.abs(g.top - g.bottom) <= 1, `${width}px: Tanya sits centred in the box (${g.top} above, ${g.bottom} below)`);
    check(g.font === '14px', `${width}px: the label is 14px (${g.font})`);
    check(g.h >= 44, `${width}px: still a 44px target (${g.h})`);

    // One ring at a time
    await t.p.focus('#hero-input');
    check(await t.p.$eval('#hero-ask', (e) => getComputedStyle(e).boxShadow.includes('0px 0px 0px 3px')), `${width}px: cursor in the text area: the box shows its ring`);
    await t.p.keyboard.press('Tab');
    const two = await t.p.evaluate((B) => ({ btn: document.activeElement === document.querySelector(B), btnRing: getComputedStyle(document.querySelector(B)).outlineStyle !== 'none', boxRing: getComputedStyle(document.getElementById('hero-ask')).boxShadow.includes('0px 0px 0px 3px') }), B);
    check(two.btn && two.btnRing && !two.boxRing, `${width}px: Tab to Tanya shows only the button's ring (${JSON.stringify(two)})`);
    await t.p.mouse.click(5, 5);

    // Disabled
    const rest = await look(t, B);
    await t.p.evaluate(() => advisor.setStatus('limited')); await t.p.waitForTimeout(150);
    const off = await look(t, B);
    check(off.opacity <= 0.6 && off.cursor === 'not-allowed', `${width}px: disabled Tanya is dimmed with a not-allowed cursor (${off.opacity}, ${off.cursor})`);
    if (width > 900) {
      const bb = await t.p.$eval(B, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await t.p.mouse.move(bb.x, bb.y); await t.p.waitForTimeout(250);
      const hov = await look(t, B);
      check(hov.bg === rest.bg && !hov.shimmer, `${width}px: hovering disabled Tanya changes nothing, no shimmer (${hov.bg} vs ${rest.bg})`);
    }
    await t.ctx.close();
  }

  // Site-wide: other main and secondary buttons
  {
    const t = await page(browser, { width: 1366 });
    await t.p.evaluate(() => { app.switchTab('quickmatch'); document.getElementById('qm-step-1').classList.add('hidden'); const s = document.getElementById('qm-step-2'); s.classList.remove('hidden'); s.querySelectorAll('button').forEach((b) => { b.disabled = true; }); });
    await t.p.waitForTimeout(300);
    for (const sel of ['#qm-step-2 .btn-primary', '#qm-step-2 .btn-secondary']) {
      const before = await look(t, sel);
      const bb = await t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await t.p.mouse.move(bb.x, bb.y); await t.p.waitForTimeout(250);
      const hov = await look(t, sel);
      check(before.opacity <= 0.6 && before.cursor === 'not-allowed', `${sel}: disabled is dimmed with a not-allowed cursor (${before.opacity}, ${before.cursor})`);
      check(hov.bg === before.bg && hov.border === before.border && hov.color === before.color && !hov.shimmer, `${sel}: hovering it when disabled changes nothing`);
      await t.p.mouse.move(5, 5);
    }
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('all passed');
})().catch((e) => { console.error(e); process.exit(1); });
