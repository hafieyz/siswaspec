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
  // The share card (owner's artwork, 2026-12-26): a JPEG; read its size from the SOF marker.
  const jpgSize = (f) => { const b = fs.readFileSync(path.join(ROOT, f)); for (let i = 2; i < b.length;) { const m = b[i + 1]; if (m >= 0xC0 && m <= 0xC3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return [0, 0]; };
  const [ow, oh] = jpgSize('assets/og-card-mascot.jpg');
  check(ow === 1200 && oh === 630, `the share card is 1200x630 (${ow}x${oh})`);
  const card = fs.statSync(path.join(ROOT, 'assets/og-card-mascot.jpg')).size;
  check(card < 300 * 1024, `the share card is under 300 KB, so WhatsApp shows it (${Math.round(card / 1024)} KB)`);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check(html.includes('<meta property="og:image" content="https://siswaspecs.com/assets/og-card-mascot.jpg">') && html.includes('<meta name="twitter:image" content="https://siswaspecs.com/assets/og-card-mascot.jpg">') && html.includes('<meta property="og:image:type" content="image/jpeg">'), 'og:image and twitter:image point to the share card, as a JPEG');
  check(!fs.existsSync(path.join(ROOT, 'assets/og-image.png')), 'the old generated card is gone');
  check(!fs.existsSync(path.join(ROOT, 'assets/og-card.jpg')), 'and so is the card with the two students');
  // Apps that kept an old address must land on today's card, not a 404 (a blank preview).
  const redirects = fs.readFileSync(path.join(ROOT, '_redirects'), 'utf8');
  for (const old of ['og-image.png', 'og-card.jpg']) {
    check(new RegExp(`^/assets/${old.replace('.', '\\.')}\\s+/assets/og-card-mascot\\.jpg\\s+301\\s*$`, 'm').test(redirects), `the old address ${old} redirects to the new card`);
  }
  check(!/pelajar universiti menyerahkan/.test(html) && /og:image:alt" content="Maskot SiswaSpecs/.test(html), 'the spoken description matches the picture');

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
