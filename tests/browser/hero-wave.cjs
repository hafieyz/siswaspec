// "kursus anda." (was "Meh tanya.") ripples once, letter by letter (owner's request, 2026-12-06; the
// TextMotion look in CSS). The letters show at rest first; the wave starts
// about 3 s after opening, once the page and its fonts have loaded, so it never
// runs while the layout settles. Reduced motion: still. Screen readers get the
// Headline whole.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const HEADLINE = 'Laptop yang ngam dengan kursus anda.';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function open(browser, { width = 1280, reducedMotion = 'no-preference' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion });
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  await ctx.route(/\/index\.html$/, async (r) => {
    const res = await r.fetch();
    r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => {
    window.__csp = [];
    window.__waveAt = null;
    new MutationObserver(() => {
      const a = document.querySelector('#hero .hero-accent');
      if (a && a.classList.contains('is-waving') && window.__waveAt === null) window.__waveAt = performance.now();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  await p.goto(SITE + '/index.html#/dashboard');
  return { ctx, p, errors };
}
const letters = (p) => p.$$eval('#hero .hero-accent .wave-letter', (els) => els.map((e) => {
  const cs = getComputedStyle(e);
  return { ch: e.textContent, name: cs.animationName, delay: parseFloat(cs.animationDelay), iter: cs.animationIterationCount, opacity: Number(cs.opacity), transform: cs.transform, display: cs.display };
}));

(async () => {
  const browser = await chromium.launch();
  for (const width of [1280, 390]) {
    const tag = `${width}px`;
    const { ctx, p, errors } = await open(browser, { width });
    const early = await letters(p);
    check(early.map((l) => l.ch).join('') === 'kursusanda.', `${tag}: one span per letter of "kursus anda." (${early.map((l) => l.ch).join('')})`);
    check(early.every((l) => l.name === 'none' && l.display === 'inline-block' && l.opacity === 1), `${tag}: at first the letters stand still, fully shown`);
    await p.waitForFunction(() => performance.now() > 2000);
    check(await p.evaluate(() => window.__waveAt === null), `${tag}: no wave yet at 2 s`);
    const started = await p.waitForFunction(() => window.__waveAt !== null, null, { timeout: 6000 }).then(() => true, () => false);
    const at = await p.evaluate(() => window.__waveAt);
    check(started && at >= 2900 && at < 4500, `${tag}: the wave starts about 3 s after opening (${Math.round(at)} ms)`);
    check(await p.evaluate(() => document.fonts.status === 'loaded'), `${tag}: the fonts have loaded before the wave`);
    const running = await letters(p);
    check(running.every((l) => l.name === 'hero-wave' && l.iter === '1'), `${tag}: every letter ripples once`);
    check(running.every((l, i) => i === 0 || l.delay > running[i - 1].delay), `${tag}: the letters move one after another (${running.map((l) => l.delay).join(', ')})`);
    // Never invisible: an opacity fade delays LCP (the Headline) by over a second.
    const fades = await p.evaluate(() => [...document.styleSheets].flatMap((sh) => { try { return [...sh.cssRules]; } catch (e) { return []; } })
      .filter((r) => r.type === CSSRule.KEYFRAMES_RULE && r.name === 'hero-wave').some((r) => /opacity/.test(r.cssText)));
    check(!fades, `${tag}: the wave never hides the letters (no opacity in its keyframes)`);
    const h1 = await p.$eval('#hero h1', (e) => ({ text: e.textContent.replace(/\s+/g, ' ').trim(), label: e.getAttribute('aria-label'), accent: e.querySelector('.hero-accent').textContent.replace(/\s+/g, ' ').trim(), hidden: e.querySelector('.hero-accent [aria-hidden="true"] .wave-letter') !== null, lines: Math.round(e.querySelector('.hero-accent').getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)) }));
    check(h1.text === HEADLINE && h1.accent === 'kursus anda.', `${tag}: the Headline text is unchanged ("${h1.text}")`);
    check(h1.label === HEADLINE && h1.hidden, `${tag}: screen readers get the whole Headline, not single letters`);
    check(h1.lines <= 1, `${tag}: "kursus anda." stays on one line`);
    await p.waitForTimeout(1600);
    const done = await letters(p);
    check(done.every((l) => l.opacity === 1 && (l.transform === 'none' || l.transform === 'matrix(1, 0, 0, 1, 0, 0)')), `${tag}: after the wave every letter rests in place, fully shown`);
    check((await p.evaluate(() => window.__csp)).length === 0, `${tag}: no CSP violations`);
    check(errors.length === 0, `${tag}: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }
  const { ctx, p } = await open(browser, { reducedMotion: 'reduce' });
  await p.waitForFunction(() => performance.now() > 4500);
  const still = await letters(p);
  check(await p.evaluate(() => window.__waveAt === null), 'reduced motion: the wave never starts');
  check(still.length === 11 && still.every((l) => l.name === 'none' && l.opacity === 1), 'reduced motion: the letters stand still, fully shown');
  await ctx.close();
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
