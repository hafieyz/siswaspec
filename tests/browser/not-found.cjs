// Audit 2026-12-12: a missing address shows the site's own page, in Malay with
// an English line, and a way back home. Netlify serves /404.html for any
// address it can't find (and for the repo-only folders in _redirects).
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

(async () => {
  const res = await fetch(SITE + '/404.html');
  check(res.ok, `404.html is in the build (${res.status})`);

  const browser = await chromium.launch();
  for (const [scheme, width] of [['light', 1280], ['dark', 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(SITE + '/404.html'); await p.waitForTimeout(300);
    const s = await p.evaluate(() => {
      const home = document.querySelector('main a[href="/"]');
      const cs = (e) => getComputedStyle(e);
      return {
        lang: document.documentElement.lang,
        title: document.title,
        robots: (document.querySelector('meta[name="robots"]') || {}).content || '',
        h1: (document.querySelector('h1') || {}).textContent || '',
        text: document.body.innerText,
        home: home ? home.textContent.trim() : null,
        homeH: home ? home.getBoundingClientRect().height : 0,
        styled: cs(document.body).fontFamily.includes('Geist'),
        theme: document.documentElement.dataset.theme || '',
        bg: cs(document.body).backgroundColor,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    const tag = `${scheme} ${width}px`;
    check(s.lang === 'ms', `${tag}: the page is in Malay (lang="${s.lang}")`);
    check(/tidak dijumpai/i.test(s.title) && /SiswaSpecs/.test(s.title), `${tag}: the title says the page was not found ("${s.title}")`);
    check(/noindex/.test(s.robots), `${tag}: search engines do not index it ("${s.robots}")`);
    check(s.h1.trim() === 'Halaman tidak dijumpai', `${tag}: the heading reads "Halaman tidak dijumpai" ("${s.h1}")`);
    check(/Page not found/.test(s.text), `${tag}: an English line for English visitors`);
    check(s.home === 'Kembali ke laman utama' && s.homeH >= 44, `${tag}: a 44px link back to the home page ("${s.home}", ${Math.round(s.homeH)}px)`);
    check(s.styled, `${tag}: it uses the site's own stylesheet and fonts`);
    check(scheme !== 'dark' || s.theme === 'dark', `${tag}: dark mode follows the visitor's setting (${s.theme})`);
    check(!s.overflow, `${tag}: no sideways scroll`);
    check(errors.length === 0, `${tag}: no console or CSP errors (${errors.join(' | ')})`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
