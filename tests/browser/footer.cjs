// Footer redesign (owner, 2026-12-07; "Tentang" column 2026-12-23): brand,
// tagline and contact; two link columns and a third, Tentang, whose three
// buttons each open their full text in a box below; a closing line with
// the year and the disclaimer. No GitHub issues link. On short pages the
// footer sits at the bottom of the screen; its edges line up with the page.
const { chromium } = require('playwright');
const { page } = require('./motion-chat.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const LINKS = [
  ['Ulasan Graduan', '#/explore'], ['Quick Match', '#/quickmatch'], ['Cari model', '#/explore/models'], ['Bandingkan', '#/compare'],
  ['Kongsi ulasan', '#/share'], ['Soal jawab', '#/qa'], ['Bantuan Laptop', '#/bantuan'], ['Leaderboard', '#/leaderboard'], ['Kedai berdekatan', '#/explore/shops'],
  ['Jadi Rakan SiswaSpecs', '/jadi-rakan.html'],
];
const ABOUT = {
  ms: { path: '/index.html', head: 'Tentang', close: 'Tutup', items: [
    ['Cara skor dikira', /tidak mengukur berat, jangka hayat bateri/], ['Sumber data', /OpenStreetMap dan senarai kurasi/], ['Nama & privasi', /dipaparkan secara awam. Jangan hantar nombor telefon/]] },
  en: { path: '/en/', head: 'About', close: 'Close', items: [
    ['How scores work', /does not measure weight, battery life/], ['Data sources', /OpenStreetMap and a curated list/], ['Names & privacy', /shown publicly. Don't put phone numbers/]] },
};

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
      copy: el.querySelector('.footer-copy')?.textContent.trim(),
      note: el.querySelector('.footer-note')?.textContent.trim(),
    }));
    check(!f.github, `${tag}: no GitHub link in the footer`);
    check(f.brand === 'SiswaSpecs' && /laptop ikut course/.test(f.tagline || ''), `${tag}: brand and tagline ("${f.tagline}")`);
    check(JSON.stringify(f.links) === JSON.stringify(LINKS), `${tag}: link columns (${f.links.map((l) => l[0]).join(', ')})`);
    check(!!f.nav, `${tag}: the links are a named nav`);
    check(f.copy === `© ${new Date().getFullYear()} SiswaSpecs`, `${tag}: closing line "${f.copy}"`);
    check(/bukan penjual/.test(f.note || '') && /Sahkan harga, waranti/.test(f.note || ''), `${tag}: the disclaimer stays`);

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
  // The Tentang column: every button opens its own box, one at a time.
  for (const [lang, L] of Object.entries(ABOUT)) for (const [width, theme] of [[1280, 'light'], [768, 'light'], [390, 'dark'], [320, 'light']]) {
    const at = `${lang} ${width}px ${theme}:`;
    const t = await page(browser, { width });
    await t.p.goto(SITE + L.path + '#/leaderboard'); await t.p.waitForTimeout(700);
    await t.p.evaluate((x) => document.documentElement.setAttribute('data-theme', x), theme);
    const look = () => t.p.evaluate(() => {
      const nav = document.getElementById('bottom-nav');
      const floor = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().top : innerHeight;
      return {
        head: document.querySelector('.footer-about h2')?.textContent.trim(),
        btns: [...document.querySelectorAll('.footer-about button')].map((b) => ({ text: b.textContent.trim(), open: b.getAttribute('aria-expanded'), ctl: !!document.getElementById(b.getAttribute('aria-controls')), h: b.getBoundingClientRect().height })),
        shown: [...document.querySelectorAll('.footer-info')].filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return { title: x.querySelector('h3').textContent.trim(), text: x.textContent.replace(/\s+/g, ' '), top: r.top, bottom: r.bottom, floor }; }),
        line: getComputedStyle(document.querySelector('.footer-trust')).borderTopWidth,
        focus: document.activeElement.textContent.trim(),
        wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    let s = await look();
    check(s.head === L.head && s.btns.length === 3 && s.btns.every((b, i) => b.text === L.items[i][0] && b.open === 'false' && b.ctl), `${at} "${s.head}" with ${s.btns.map((b) => b.text).join(', ')}, all closed`);
    check(s.shown.length === 0, `${at} no box open at first`);
    if (width <= 640) check(s.btns.every((b) => b.h >= 44), `${at} 44px buttons (${s.btns.map((b) => Math.round(b.h)).join(', ')})`);
    for (let i = 0; i < s.btns.length; i++) {
      await t.p.click(`.footer-about li:nth-child(${i + 1}) button`); await t.p.waitForTimeout(450);
      const o = await look(); const x = o.shown[0];
      check(o.shown.length === 1 && x.title === L.items[i][0] && L.items[i][1].test(x.text) && o.btns.every((b, j) => b.open === String(i === j)), `${at} "${L.items[i][0]}" opens its text, only that one`);
      check(x && x.bottom <= x.floor + 1 && x.top >= 0, `${at} the box is on screen (${x && [x.top, x.bottom, x.floor].map(Math.round)})`);
      check(o.wide <= 0, `${at} no sideways scroll while open`);
    }
    if (s.btns.length === 3) {
      await t.p.click('.footer-info:not([hidden]) .footer-info-close'); s = await look();
      check(await t.p.locator('.footer-info-close').first().getAttribute('aria-label') === L.close, `${at} the × is named "${L.close}"`);
      check(s.shown.length === 0 && s.btns.every((b) => b.open === 'false') && s.focus === L.items[2][0], `${at} × closes the box, focus back on its button ("${s.focus}")`);
      await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(100); const k = (await look()).shown.length;
      await t.p.keyboard.press('Enter'); await t.p.waitForTimeout(100);
      check(k === 1 && (await look()).shown.length === 0, `${at} the keyboard opens and closes it`);
    }
    // The notice the footer no longer shows at a glance: under the name box.
    const n = await t.p.evaluate(() => { app.switchTab('share'); const i = document.getElementById('share-name'); const h = document.getElementById('share-name-hint'); return { by: i.getAttribute('aria-describedby') || '', text: h && h.textContent.trim() }; });
    check(n.by.split(' ').includes('share-name-hint') && n.text === (lang === 'ms' ? 'Nama ini dipaparkan secara awam.' : 'This name is shown publicly.'), `${at} note under the name box ("${n.text}")`);
    check(t.errors.length === 0, `${at} no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
