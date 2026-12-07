// Footer redesign (owner, 2026-12-07): brand, tagline and contact; two link
// columns; four one-line trust points that open to the full text
// (Metodologi, Pendedahan afiliat, Sumber data, Privasi); a closing line with
// the year and the disclaimer. No GitHub issues link. On short pages the
// footer sits at the bottom of the screen; its edges line up with the page.
const { chromium } = require('playwright');
const { page } = require('./motion-chat.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const LINKS = [
  ['Teroka', '#/explore'], ['Quick Match', '#/quickmatch'], ['Bandingkan', '#/compare'], ['Cari model', '#/explore/models'],
  ['Kongsi ulasan', '#/share'], ['Soal jawab', '#/qa'], ['Leaderboard', '#/leaderboard'], ['Kedai berdekatan', '#/explore/shops'],
];
const TRUST = [
  ['Skor dari spesifikasi graduan sebenar', 'Metodologi', /tidak mengukur berat, jangka hayat bateri/],
  ['Komisen tidak mengubah harga atau susunan', 'Pendedahan afiliat', /pautan afiliat.*tidak dipengaruhi oleh kadar komisen/s],
  ['Data dari graduan, Shopee, Lazada dan OpenStreetMap', 'Sumber data', /OpenStreetMap dan senarai kurasi/],
  ['Nama anda dipaparkan secara awam', 'Privasi', /Jangan hantar nombor telefon/],
];

(async () => {
  const browser = await chromium.launch();
  for (const width of [1280, 390]) {
    const tag = `${width}px`;
    const t = await page(browser, { width });
    await t.p.goto(SITE + '/index.html#/leaderboard'); await t.p.waitForTimeout(900);

    const f = await t.p.$eval('.site-footer', (el) => ({
      github: !!el.querySelector('a[href*="github.com"]'),
      brand: el.querySelector('.footer-brand .logo')?.textContent.trim(),
      tagline: el.querySelector('.footer-tagline')?.textContent.trim(),
      links: [...el.querySelectorAll('.footer-links a')].map((a) => [a.textContent.trim(), a.getAttribute('href')]),
      nav: el.querySelector('nav.footer-links')?.getAttribute('aria-label'),
      trust: [...el.querySelectorAll('.footer-trust details')].map((d) => ({
        open: d.open, title: d.querySelector('.trust-title')?.textContent.trim(), tag: d.querySelector('.trust-tag')?.textContent.trim(),
        body: d.querySelector('.trust-body')?.textContent.replace(/\s+/g, ' ').trim() })),
      copy: el.querySelector('.footer-copy')?.textContent.trim(),
      note: el.querySelector('.footer-note')?.textContent.trim(),
    }));
    check(!f.github, `${tag}: no GitHub link in the footer`);
    check(f.brand === 'SiswaSpecs' && /laptop ikut course/.test(f.tagline || ''), `${tag}: brand and tagline ("${f.tagline}")`);
    check(JSON.stringify(f.links) === JSON.stringify(LINKS), `${tag}: link columns (${f.links.map((l) => l[0]).join(', ')})`);
    check(!!f.nav, `${tag}: the links are a named nav`);
    check(f.trust.length === 4 && f.trust.every((x) => !x.open), `${tag}: four trust points, closed at first`);
    TRUST.forEach(([title, tg, body], i) => check(f.trust[i] && f.trust[i].title === title && f.trust[i].tag === tg && body.test(f.trust[i].body),
      `${tag}: trust point ${i + 1}: "${title}" · ${tg}`));
    check(f.copy === `© ${new Date().getFullYear()} SiswaSpecs`, `${tag}: closing line "${f.copy}"`);
    check(/bukan penjual/.test(f.note || '') && /Sahkan harga, waranti/.test(f.note || ''), `${tag}: the disclaimer stays`);

    // Opening a trust point shows its text.
    await t.p.click('.footer-trust details:nth-of-type(2) summary'); await t.p.waitForTimeout(150);
    const opened = await t.p.$eval('.footer-trust details:nth-of-type(2)', (d) => ({ open: d.open, h: d.querySelector('.trust-body').getBoundingClientRect().height }));
    check(opened.open && opened.h > 10, `${tag}: tapping a trust point opens its text`);
    if (width === 390) {
      const hs = await t.p.$$eval('.footer-trust summary', (ss) => ss.map((s) => s.getBoundingClientRect().height));
      check(hs.every((h) => h >= 44), `${tag}: each trust point is a 44px target (${hs.map(Math.round).join(', ')})`);
    }

    // Line up with the page content (desktop).
    if (width === 1280) {
      const edges = await t.p.evaluate(() => {
        const m = document.querySelector('.main-content'); const cs = getComputedStyle(m); const r = m.getBoundingClientRect();
        const fi = document.querySelector('.footer-inner'); const fcs = getComputedStyle(fi); const fr = fi.getBoundingClientRect();
        return { main: [r.left + parseFloat(cs.paddingLeft), r.right - parseFloat(cs.paddingRight)], foot: [fr.left + parseFloat(fcs.paddingLeft), fr.right - parseFloat(fcs.paddingRight)] };
      });
      check(Math.abs(edges.main[0] - edges.foot[0]) < 1.5 && Math.abs(edges.main[1] - edges.foot[1]) < 1.5, `${tag}: footer edges line up with the page (${edges.main.map(Math.round)} vs ${edges.foot.map(Math.round)})`);
    }

    // A footer link goes to its page.
    await t.p.click('.footer-links a[href="#/quickmatch"]'); await t.p.waitForTimeout(500);
    check(await t.p.evaluate(() => !document.getElementById('view-quickmatch').classList.contains('hidden')), `${tag}: "Quick Match" in the footer opens Quick Match`);

    // Short page: the footer reaches the bottom of the screen (on phones, the bottom bar).
    await t.p.goto(SITE + '/index.html#/compare'); await t.p.waitForTimeout(700);
    const g = await t.p.evaluate(async () => {
      window.scrollTo(0, document.documentElement.scrollHeight); await new Promise((r) => setTimeout(r, 100));
      const fr = document.querySelector('.site-footer').getBoundingClientRect();
      const nav = document.getElementById('bottom-nav'); const navShown = nav && getComputedStyle(nav).display !== 'none';
      return { bottom: fr.bottom, target: navShown ? nav.getBoundingClientRect().top : window.innerHeight };
    });
    check(Math.abs(g.bottom - g.target) <= 1, `${tag}: no blank space under the footer at the end of a short page (footer ${Math.round(g.bottom)}, bottom ${Math.round(g.target)})`);
    check(await t.p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${tag}: no sideways scroll`);
    check(t.errors.length === 0, `${tag}: no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
