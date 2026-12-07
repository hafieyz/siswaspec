// The official logo (owner, 2026-12-07; assets/brand/): the mark beside the
// name in the header and footer, in the site's colours; the header logo
// goes to Utama like the footer one; the tab icon, home-screen icon and
// share card come from the same mark.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const ROOT = path.join(__dirname, '../..');
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const pngSize = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); return [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]; };

(async () => {
  check(fs.existsSync(path.join(ROOT, 'assets/brand/siswaspecs-logo-original.jpg')), 'the owner\'s original logo is kept in assets/brand/');
  check(/viewBox="280 222 470 390"/.test(fs.readFileSync(path.join(ROOT, 'assets/brand/logo-mark.svg'), 'utf8')), 'the redrawn mark is in assets/brand/logo-mark.svg');
  check(/<circle[^>]+fill="#1B2028"/.test(fs.readFileSync(path.join(ROOT, 'assets/favicon.svg'), 'utf8')), 'the tab icon is the mark on the charcoal circle');
  const [iw, ih, itype] = pngSize('assets/apple-touch-icon.png');
  check(iw === 180 && ih === 180 && itype === 2, `the home-screen icon is 180x180 and opaque (${iw}x${ih}, colour type ${itype})`);
  const [ow, oh] = pngSize('assets/og-image.png');
  check(ow === 1200 && oh === 630, `the share card is 1200x630 (${ow}x${oh})`);

  const browser = await chromium.launch();
  for (const [width, theme] of [[1280, 'light'], [390, 'dark']]) {
    const tag = `${width}px ${theme}`;
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: theme });
    const p = await ctx.newPage();
    await p.goto(SITE + '/index.html#/leaderboard');
    await p.waitForTimeout(800);

    for (const where of ['.navbar', '.site-footer']) {
      const info = await p.$eval(where + ' .logo', (a) => {
        const mark = a.querySelector('svg.logo-mark');
        const cs = (s) => mark && getComputedStyle(mark.querySelector(s));
        return {
          tag: a.tagName, href: a.getAttribute('href'), name: a.textContent.replace(/\s+/g, ''),
          markHidden: mark && mark.getAttribute('aria-hidden') === 'true',
          cap: cs('.logo-mark-cap') && cs('.logo-mark-cap').fill, ink: getComputedStyle(a).color,
          laptop: cs('.logo-mark-laptop') && cs('.logo-mark-laptop').stroke, accent: getComputedStyle(a.querySelector('.logo-name > span')).color,
          gap: Math.round(a.querySelector('.logo-name > span').getBoundingClientRect().left - a.querySelector('.logo-name').getBoundingClientRect().left),
        };
      });
      check(info.tag === 'A' && info.href === '#/dashboard', `${tag} ${where}: the logo is a link to Utama (${info.tag} ${info.href})`);
      check(info.name === 'SiswaSpecs', `${tag} ${where}: it reads as "SiswaSpecs" (${info.name})`);
      check(info.markHidden, `${tag} ${where}: the mark is beside the name, hidden from screen readers`);
      check(info.cap === info.ink && info.laptop === info.accent, `${tag} ${where}: cap in the text colour, laptop in the accent like "Specs" (${info.cap} / ${info.ink}, ${info.laptop} / ${info.accent})`);
      check(info.gap > 0 && info.gap < 120, `${tag} ${where}: "Siswa" and "Specs" are one word`);
    }
    await p.click('.navbar .logo');
    await p.waitForTimeout(500);
    check(await p.locator('#view-dashboard').isVisible(), `${tag}: clicking the header logo opens Utama`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
