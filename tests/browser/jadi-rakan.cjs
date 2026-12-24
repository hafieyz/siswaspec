// "Jadi Rakan SiswaSpecs" (rakan shops plan, 2026-12-24): one plain page for
// shop owners, Malay first with an English section. It carries the offer, the
// joining rules, the trust rules and the application form (rakan-form.cjs).
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const SAYS = [
  ['three months free, first three shops', /3 bulan percuma[^.]*3 kedai pertama/i, /3 months free[^.]*first 3 shops/i],
  ['the suggested price', /RM30 sebulan atau RM300 setahun/, /RM30 a month or RM300 a year/],
  ['no automatic charge, no commission', /tiada caj automatik dan tiada komisen/i, /no automatic charges and no sales commission/i],
  ['SSM', /berdaftar dengan SSM/i, /registered with SSM/i],
  ['an address that can be checked', /alamat kedai yang boleh disahkan/i, /address we can check/i],
  ['clear starting prices', /harga bermula yang jelas/i, /clear starting prices/i],
  ['a quote before repairs', /sebut harga sebelum/i, /quote before/i],
  ['paid shops are labelled', /dilabel dengan jelas/i, /clearly labelled/i],
  ['payment changes no review or order', /tidak mengubah ulasan, cadangan laptop atau susunan kedai terdekat/i, /never changes reviews, laptop suggestions or the nearest-first order/i],
  ['the label can be taken back', /ditarik balik/i, /taken away/i],
  ['unused months are refunded', /dipulangkan/i, /refunded/i],
  ['no promised number of customers', /tidak menjanjikan bilangan pelanggan/i, /can't promise how many customers/i],
  ['every shop is listed free', /senarai biasa kekal percuma/i, /ordinary list stays free/i],
];

(async () => {
  const browser = await chromium.launch();
  for (const [scheme, width] of [['light', 1280], ['dark', 390], ['light', 320]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(SITE + '/jadi-rakan.html'); await p.waitForTimeout(300);
    const s = await p.evaluate(() => {
      const en = document.getElementById('english'); const ms = document.querySelector('main section[lang="ms"]');
      return { lang: document.documentElement.lang, h1: document.querySelector('h1')?.textContent.trim(), ms: ms?.innerText || '', en: en?.innerText || '', enLang: en?.lang,
        canonical: document.querySelector('link[rel="canonical"]')?.href, theme: document.documentElement.dataset.theme || '',
        forms: [...document.querySelectorAll('.rakan-form')].map((b) => [b.previousElementSibling.id, b.closest('section').lang, !!b.querySelector('form')]),
        jumps: [...document.querySelectorAll('.rakan-offer a, .rf-tick a[href^="#"]')].map((a) => !!document.querySelector(a.getAttribute('href'))),
        overflow: document.documentElement.scrollWidth > innerWidth, home: !!document.querySelector('a[href="/"]') };
    });
    const at = `${scheme} ${width}px:`;
    check(s.lang === 'ms' && s.h1 === 'Jadi Rakan SiswaSpecs' && s.enLang === 'en' && s.canonical === 'https://siswaspecs.com/jadi-rakan.html', `${at} Malay page with an English section`);
    for (const [what, ms, en] of SAYS) check(ms.test(s.ms) && en.test(s.en), `${at} both languages: ${what}`);
    check(JSON.stringify(s.forms) === '[["mohon","ms",true],["apply","en",true]]' && s.jumps.length === 4 && s.jumps.every(Boolean), `${at} one form per language, and links to it and to the rules work`);
    check(!/[—·]|afiliat|affiliate/i.test(s.ms + s.en), `${at} plain wording`);
    check(!s.overflow && s.home && (scheme !== 'dark' || s.theme === 'dark'), `${at} fits the screen, follows dark mode, has a way home`);
    check(errors.length === 0, `${at} no console errors (${errors.join(' | ')})`);
    await ctx.close();
  }
  for (const [path, href, text] of [['/index.html', '/jadi-rakan.html', 'Jadi Rakan SiswaSpecs'], ['/en/', '/jadi-rakan.html#english', 'Become a SiswaSpecs partner']]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(SITE + path);
    const links = await p.$$eval('.footer-about a, #shop-join', (els) => els.map((a) => [a.getAttribute('href'), a.textContent.trim()]));
    check(links.length === 2 && links.every(([h, t]) => h === href && t === text), `${path}: linked from the shop list and the footer (${JSON.stringify(links)})`);
    await ctx.close();
  }
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
