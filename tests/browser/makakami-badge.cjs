// MakaKami listing badge in the footer (docs/adr/0019-makakami-badge.md): one
// image per theme, links to the listing, alt text follows the page language,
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
  for (const [url, theme, lang] of [['/', 'light', 'ms'], ['/', 'dark', 'ms'], ['/en/', 'light', 'en']]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: theme });
    const asked = [];
    await ctx.route(/makakami\.com\.my/, (r) => { asked.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }); });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + url + '#/explore');
    await p.waitForTimeout(600);
    await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    await p.evaluate(() => document.querySelector('.footer-badge').scrollIntoView());
    await p.waitForTimeout(800);
    const shown = await p.$$eval('.footer-badge img', (els) => els.filter((e) => e.getBoundingClientRect().width > 0).map((e) => ({ src: e.getAttribute('src'), alt: e.alt, w: e.width, h: e.height })));
    const want = theme === 'dark' ? 'https://makakami.com.my/badge/siswaspecs.svg?theme=dark' : 'https://makakami.com.my/badge/siswaspecs.svg';
    check(shown.length === 1 && shown[0].src === want, `${lang} ${theme}: one badge, the ${theme} one (${shown.map((s) => s.src).join(', ')})`);
    check(shown[0] && shown[0].w === 150 && shown[0].h === 40, `${lang} ${theme}: badge is 150x40`);
    const alt = lang === 'en' ? EN['html.footer.makakami'] : 'Tersenarai di MakaKami';
    check(shown[0] && shown[0].alt === alt, `${lang} ${theme}: alt text "${shown[0] && shown[0].alt}"`);
    check(await p.getAttribute('.footer-badge', 'href') === 'https://makakami.com.my/app/siswaspecs', `${lang} ${theme}: links to the MakaKami listing`);
    check(!asked.includes(theme === 'dark' ? 'https://makakami.com.my/badge/siswaspecs.svg' : 'https://makakami.com.my/badge/siswaspecs.svg?theme=dark'), `${lang} ${theme}: the hidden badge is not fetched (${asked.join(', ')})`);
    check(errors.length === 0, `${lang} ${theme}: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
