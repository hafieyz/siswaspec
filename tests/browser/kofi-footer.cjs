// Ko-fi button in the footer (docs/adr/0020-kofi-button.md): Ko-fi's own
// picture, served from this site, beside the MakaKami badge. Nothing is asked
// of Ko-fi until someone taps it.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const BADGE = '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="40"><rect width="150" height="40"/></svg>';

(async () => {
  const browser = await chromium.launch();
  for (const url of ['/', '/en/']) for (const [width, theme] of [[1280, 'light'], [390, 'dark'], [360, 'light'], [320, 'light']]) {
    const at = `${url} ${width}px ${theme}:`;
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    await ctx.route(/railway\.app/, (r) => r.abort());
    await ctx.route(/makakami/, (r) => r.fulfill({ contentType: 'image/svg+xml', body: BADGE }));
    await serveFixtureApi(ctx);
    const p = await ctx.newPage();
    const kofi = [];
    p.on('request', (r) => { if (/ko-fi/.test(new URL(r.url()).hostname)) kofi.push(r.url()); });
    await p.goto(SITE + url + '#/compare'); await p.waitForTimeout(600);
    await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(500);
    const s = await p.evaluate(() => {
      const seen = (e) => e.getBoundingClientRect().width > 0;
      const links = [...document.querySelectorAll('.site-footer a[href*="ko-fi.com"]')].filter(seen);
      const a = links[0]; if (!a) return null;
      const r = a.getBoundingClientRect(), i = a.querySelector('img'), ir = i.getBoundingClientRect();
      const b = [...document.querySelectorAll('.footer-badge')].find(seen).getBoundingClientRect();
      return { n: links.length, href: a.href, target: a.target, rel: a.rel, h: r.height, right: r.right, src: i.getAttribute('src'), alt: i.alt,
        loaded: i.naturalWidth, iw: ir.width, ih: ir.height, sameRow: Math.abs((b.top + b.bottom) / 2 - (r.top + r.bottom) / 2) < 2 && r.left > b.right,
        wide: document.documentElement.scrollWidth - innerWidth };
    });
    check(s && s.n === 1 && s.href === 'https://ko-fi.com/W5E72CZF6A', `${at} one button, to the owner's Ko-fi page`);
    if (s) {
      check(s.target === '_blank' && /noopener/.test(s.rel) && /noreferrer/.test(s.rel), `${at} opens a new tab safely`);
      check(/assets\/icons\/kofi\.png$/.test(s.src) && s.loaded === 580 && s.ih === 36 && Math.round(s.iw) === 143, `${at} our own copy of the picture, 143x36 (${s.src}, ${s.loaded}, ${s.iw}x${s.ih})`);
      check(s.alt === (url === '/' ? 'Buy me a coffee di Ko-fi' : 'Buy me a coffee at Ko-fi'), `${at} label "${s.alt}"`);
      check(s.h >= 44, `${at} 44px tap target (${s.h})`);
      check(width === 320 ? !s.sameRow : s.sameRow, `${at} ${width === 320 ? 'drops under' : 'sits beside'} the MakaKami badge`);
      check(s.wide <= 0 && s.right <= width, `${at} no sideways scroll`);
    }
    check(kofi.length === 0, `${at} nothing is loaded from Ko-fi`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
