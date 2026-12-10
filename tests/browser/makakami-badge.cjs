// MakaKami listing badge in the footer (docs/adr/0019-makakami-badge.md): under
// the contact line on desktop, after the trust rows on phones, one image per
// theme, links to the listing, alt text follows the page language,
// and the CSP allows exactly that image host. MakaKami is stubbed, so the test
// runs offline.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'i18n', 'en.json'), 'utf8'));
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="40"><rect width="150" height="40" fill="#888"/></svg>';

(async () => {
  const headers = fs.readFileSync(path.join(__dirname, '..', '..', '_headers'), 'utf8');
  const img = (headers.match(/img-src([^;]*)/) || [])[1] || '';
  check(img.split(/\s+/).includes('https://makakami.com.my'), 'CSP img-src allows https://makakami.com.my');
  check(!/(script|connect|style)-src[^;]*makakami/.test(headers), 'MakaKami is allowed for images only');

  const browser = await chromium.launch();
  for (const [url, theme, lang, width] of [['/', 'light', 'ms', 1280], ['/', 'dark', 'ms', 1280], ['/en/', 'light', 'en', 1280], ['/', 'light', 'ms', 390], ['/', 'dark', 'ms', 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: theme });
    const asked = [];
    await ctx.route(/makakami\.com\.my/, (r) => { asked.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }); });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + url + '#/explore');
    await p.waitForTimeout(600);
    await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await p.evaluate(() => document.querySelector('.footer-bottom').scrollIntoView());
    await p.waitForTimeout(800);
    const shown = await p.$$eval('.footer-badge img', (els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => ({ src: e.getAttribute('src'), alt: e.alt, w: e.width, h: e.height })));
    const want = theme === 'dark' ? 'https://makakami.com.my/badge/siswaspecs.svg?theme=dark' : 'https://makakami.com.my/badge/siswaspecs.svg';
    check(shown.length === 1 && shown[0].src === want, `${lang} ${theme}: one badge, the ${theme} one (${shown.map((s) => s.src).join(', ')})`);
    check(shown[0] && shown[0].w === 150 && shown[0].h === 40, `${lang} ${theme}: badge is 150x40`);
    const alt = lang === 'en' ? EN['html.footer.makakami'] : 'Tersenarai di MakaKami';
    check(shown[0] && shown[0].alt === alt, `${lang} ${theme}: alt text "${shown[0] && shown[0].alt}"`);
    const where = await p.evaluate(() => {
      const a = [...document.querySelectorAll('.footer-badge')].filter((e) => e.getBoundingClientRect().width > 0);
      if (a.length !== 1) return `${a.length} visible`;
      const trust = document.querySelector('.footer-trust');
      if (a[0].closest('.footer-brand')) return 'brand';
      return trust.compareDocumentPosition(a[0]) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after-trust' : 'elsewhere';
    });
    check(where === (width > 640 ? 'brand' : 'after-trust'), `${lang} ${theme} ${width}px: badge sits ${width > 640 ? 'under the contact line' : 'after the trust rows'} (${where})`);
    const href = await p.$$eval('.footer-badge', (els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getAttribute('href')));
    check(href[0] === 'https://makakami.com.my/app/siswaspecs', `${lang} ${theme}: links to the MakaKami listing`);
    check(asked.length === 1, `${lang} ${theme} ${width}px: one badge request in all (${asked.length})`);
    const tap = await p.$$eval('.footer-badge', (els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getBoundingClientRect().height));
    check(tap[0] >= 44, `${lang} ${theme} ${width}px: the badge link is a 44px tap target (${tap[0]})`);
    check(!asked.includes(theme === 'dark' ? 'https://makakami.com.my/badge/siswaspecs.svg' : 'https://makakami.com.my/badge/siswaspecs.svg?theme=dark'), `${lang} ${theme}: the hidden badge is not fetched (${asked.join(', ')})`);
    check(errors.length === 0, `${lang} ${theme}: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
