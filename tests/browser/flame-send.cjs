// The Ask box's send button with a flame effect (docs/specs/hero-redesign.md,
// "Send button", owner's decision 2026-12-05, after the 21st.dev "flame
// button"): the effect is rebuilt on the existing button (no React, no
// lucide-react), amber like the site's other buttons.
// - Desktop: "Tanya" + arrow, 40px tall. Phones: a 40px round arrow button,
//   still named "Tanya" for screen readers.
// - Hover: a hot spot follows the pointer and flames flare at the nearer
//   edge. Touch: a short flare on tap. Reduced motion: none of it.
// - It only sends; it never opens a link or a new tab.
const { chromium } = require('playwright');
const { page, check, failures } = require('./motion-chat.cjs');

const open = async (browser, { width = 1366, height = 800, reduced = false } = {}) => {
  const t = await page(browser, { width, reduced });
  await t.p.setViewportSize({ width, height });
  await t.p.waitForSelector('#hero-ask:not(.hidden)');
  await t.p.waitForTimeout(300);
  return t;
};
// x/y/w/h: the tap target (border box); vw/vh: what is painted (the amber
// is clipped to the padding box, inside a transparent border).
const btnBox = (t) => t.p.$eval('#hero-ask .hero-ask-send', (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e), bw = parseFloat(cs.borderTopWidth); return { x: r.left, y: r.top, w: r.width, h: r.height, vw: r.width - 2 * bw, vh: r.height - 2 * bw, clip: cs.backgroundClip, radius: parseFloat(cs.borderTopLeftRadius) }; });
const glow = (t) => t.p.$eval('.hero-send-glow', (e) => Number(getComputedStyle(e).opacity));
const spot = (t) => t.p.$eval('#hero-ask .hero-ask-send', (e) => Number(getComputedStyle(e, '::after').opacity));
const name = (t) => t.p.locator('#hero-ask').getByRole('button', { name: 'Tanya', exact: true }).count();

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop: size, label and arrow, hover flame, no link
  {
    const t = await open(browser);
    const b = await btnBox(t);
    check(Math.abs(b.vh - 40) <= 1 && b.clip === 'padding-box', `desktop: the button looks 40px tall (${b.vh}, ${b.clip})`);
    check(b.h >= 44, `desktop: it still takes taps across 44px, the site's minimum (${b.h})`);
    check(b.w <= 100, `desktop: the button is about 90px wide, not 104+ (${Math.round(b.w)})`);
    check((await t.p.textContent('#hero-ask .hero-ask-send')).trim() === 'Tanya', 'desktop: it says "Tanya"');
    check(await t.p.$eval('#hero-ask .hero-send-arrow', (e) => e.getAttribute('aria-hidden') === 'true' && e.getBoundingClientRect().width > 8), 'desktop: an arrow shows after the word, hidden from screen readers');
    check(await name(t) === 1, 'desktop: its name for screen readers is "Tanya"');

    check(await glow(t) < 0.05 && await spot(t) < 0.05, 'no glow before hover');
    await t.p.mouse.move(b.x + b.w - 3, b.y + b.h / 2); await t.p.waitForTimeout(450);
    const right = { glow: await glow(t), spot: await spot(t), edge: await t.p.$eval('.hero-send-wrap', (e) => e.style.getPropertyValue('--flame-x')) };
    check(right.glow > 0.5 && right.spot > 0.5 && right.edge === '88%', `hover near the right edge: flames at the right, hot spot on (${JSON.stringify(right)})`);
    const hs = await t.p.$eval('#hero-ask .hero-ask-send', (e) => { const cs = getComputedStyle(e, '::after'); return { bg: cs.backgroundImage.slice(0, 15), transform: cs.transform, w: cs.width }; });
    check(hs.bg.startsWith('radial-gradient') && hs.transform === 'none' && hs.w === '121px', `the hot spot is the flame's round glow, not the site's shimmer (${JSON.stringify(hs)})`);
    await t.p.mouse.move(b.x + 3, b.y + b.h / 2); await t.p.waitForTimeout(450);
    check(await t.p.$eval('.hero-send-wrap', (e) => e.style.getPropertyValue('--flame-x')) === '12%' && await glow(t) > 0.5, 'hover near the left edge: flames move to the left');
    const mx = await t.p.$eval('#hero-ask .hero-ask-send', (e) => parseFloat(e.style.getPropertyValue('--mx')));
    check(mx >= 0 && mx <= 8, `the hot spot follows the pointer (--mx ${mx})`);
    await t.p.mouse.move(b.x + b.w / 2, b.y + b.h / 2); await t.p.waitForTimeout(450);
    check(await glow(t) < 0.2, `in the middle the edge flames die down (${(await glow(t)).toFixed(2)})`);
    await t.p.mouse.move(10, 10); await t.p.waitForTimeout(450);
    check(await glow(t) < 0.05 && await spot(t) < 0.05, 'pointer gone: no glow');

    let popup = false; t.ctx.on('page', () => { popup = true; });
    const url = t.p.url();
    await t.p.click('#hero-ask .hero-ask-send'); await t.p.waitForTimeout(400);
    check(!popup && t.p.url() === url, 'clicking never opens a link or a new tab');
    check(await t.p.isVisible('#hero-ask-hint'), 'an empty click still shows the "write your course" message');
    check(!t.errors.length, `no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }

  // ---- Phones: a 40px round arrow, named "Tanya"; a flare on tap; more room for the hint
  for (const width of [360, 390]) {
    const t = await open(browser, { width, height: 780 });
    const b = await btnBox(t);
    check(Math.abs(b.vw - 40) <= 1 && Math.abs(b.vh - 40) <= 1 && b.radius >= b.w / 2, `${width}px: a 40px round button (${Math.round(b.vw)}x${Math.round(b.vh)}, radius ${b.radius})`);
    check(b.w >= 44 && b.h >= 44, `${width}px: with a 44px tap target (${Math.round(b.w)}x${Math.round(b.h)})`);
    check(await t.p.$eval('#hero-ask .hero-send-label', (e) => e.getBoundingClientRect().width <= 1), `${width}px: the word is hidden, only the arrow shows`);
    check(await name(t) === 1, `${width}px: still named "Tanya" for screen readers`);
    const room = await t.p.$eval('.hero-hint-roll', (e) => e.clientWidth);
    check(room >= 220, `${width}px: the hint has more room (${room}px, was 199 at 360)`);
    await t.p.dispatchEvent('#hero-ask .hero-ask-send', 'pointerdown', { pointerType: 'touch', isPrimary: true });
    check(await t.p.$eval('.hero-send-wrap', (e) => e.classList.contains('is-flaring')), `${width}px: a tap starts a short flare`);
    await t.p.waitForTimeout(900);
    check(!(await t.p.$eval('.hero-send-wrap', (e) => e.classList.contains('is-flaring'))), `${width}px: the flare ends by itself`);
    await t.ctx.close();
  }

  // ---- Reduced motion: no glow, no flare
  {
    const t = await open(browser, { reduced: true });
    const b = await btnBox(t);
    await t.p.mouse.move(b.x + b.w - 3, b.y + b.h / 2); await t.p.waitForTimeout(450);
    check(await glow(t) < 0.05 && await spot(t) < 0.05, 'reduced motion: no glow on hover');
    await t.p.dispatchEvent('#hero-ask .hero-ask-send', 'pointerdown', { pointerType: 'touch', isPrimary: true });
    check(!(await t.p.$eval('.hero-send-wrap', (e) => e.classList.contains('is-flaring'))), 'reduced motion: no flare on tap');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('all passed');
})().catch((e) => { console.error(e); process.exit(1); });
