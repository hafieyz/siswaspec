// "Ikuti kami" in the footer's bottom line (owner, 2026-12-24): Instagram and
// Threads as icon links. On the right on desktop, on its own row above the ©
// line on phones. The icons are drawn in the page, so nothing is asked of
// either site until someone taps. Search engines get both profiles (sameAs).
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const PROFILES = ['https://www.instagram.com/siswaspecs/', 'https://www.threads.com/@siswaspecs'];
const TEXT = {
  '/': ['Ikuti kami', 'Ikuti SiswaSpecs di Instagram', 'Ikuti SiswaSpecs di Threads'],
  '/en/': ['Follow us', 'Follow SiswaSpecs on Instagram', 'Follow SiswaSpecs on Threads'],
};

(async () => {
  const browser = await chromium.launch();
  for (const url of ['/', '/en/']) for (const [width, theme] of [[1280, 'dark'], [768, 'light'], [390, 'dark'], [320, 'light']]) {
    const at = `${url} ${width}px ${theme}:`;
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    await ctx.route(/railway\.app|makakami/, (r) => r.abort());
    await serveFixtureApi(ctx);
    const p = await ctx.newPage();
    const asked = [], errors = [];
    p.on('request', (r) => { if (/instagram|threads\.|cdninstagram|facebook/.test(new URL(r.url()).hostname)) asked.push(r.url()); });
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + url + '#/compare'); await p.waitForTimeout(600);
    await p.evaluate((t) => { document.documentElement.setAttribute('data-theme', t); scrollTo(0, 1e6); }, theme); await p.waitForTimeout(300);
    const s = await p.evaluate(() => {
      const box = document.querySelector('.footer-bottom .footer-social'); if (!box) return null;
      const label = box.querySelector('.footer-social-label'), inner = document.querySelector('.footer-bottom').getBoundingClientRect();
      const copy = document.querySelector('.footer-copy').getBoundingClientRect(), r = box.getBoundingClientRect();
      const links = [...box.querySelectorAll('a')].map((a) => { const b = a.getBoundingClientRect(), i = a.querySelector('svg'), ir = i.getBoundingClientRect(); return { href: a.href, target: a.target, rel: a.rel, name: a.getAttribute('aria-label'), w: b.width, h: b.height, hidden: i.getAttribute('aria-hidden'), iw: ir.width, right: ir.right, fill: getComputedStyle(i).fill, ink: getComputedStyle(label).color }; });
      return { label: label.textContent.trim(), labelLeft: label.getBoundingClientRect().left, links, left: inner.left, right: inner.right, above: r.bottom <= copy.top + 1, sameRow: r.top < copy.bottom && r.bottom > copy.top, wide: document.documentElement.scrollWidth - innerWidth };
    });
    check(s && s.label === TEXT[url][0] && s.links.length === 2, `${at} "${s && s.label}" with two links`);
    if (s) {
      s.links.forEach((l, i) => {
        check(l.href === PROFILES[i] && l.name === TEXT[url][i + 1], `${at} ${l.name} -> ${l.href}`);
        check(l.target === '_blank' && /noopener/.test(l.rel) && /noreferrer/.test(l.rel), `${at} link ${i + 1} opens a new tab safely`);
        check(l.w >= 44 && l.h >= 44 && l.iw === 20 && l.hidden === 'true' && l.fill === l.ink, `${at} link ${i + 1}: 20px icon in the text colour, 44px target (${l.w}x${l.h})`);
      });
      if (width > 640) check(s.sameRow && Math.abs(s.links[1].right - s.right) <= 2, `${at} on the © line, icon at the right edge (${Math.round(s.links[1].right)} vs ${Math.round(s.right)})`);
      else check(s.above && Math.abs(s.labelLeft - s.left) <= 1, `${at} own row above the © line, from the left`);
      check(s.wide <= 0, `${at} no sideways scroll`);
    }
    check(asked.length === 0 && errors.length === 0, `${at} nothing loaded from Instagram or Threads, no page errors (${asked.concat(errors).join('; ')})`);
    const org = JSON.parse(await p.textContent('script[type="application/ld+json"]'))['@graph'].find((g) => g['@type'] === 'Organization');
    check(JSON.stringify(org.sameAs) === JSON.stringify(PROFILES), `${at} search data lists both profiles`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
