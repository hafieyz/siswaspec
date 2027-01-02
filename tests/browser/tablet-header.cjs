// The header between phones and desktop (641 to 1280px): one row, nothing cut
// off or overlapping, in both languages and with laptops picked to compare.
// From 768px every page is in the row; below that the menu button has them.
// Also: every line the mascot says stays inside the hero at small desktop sizes.
const { chromium } = require('playwright');
const { page } = require('./motion-chat.cjs');
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function header(browser, lang) {
  const t = await page(browser, { width: 1280, before: (p) => p.addInitScript((l) => localStorage.setItem('siswaSpecs_lang', l), lang) });
  await t.p.waitForSelector('.lang-switch-nav:not(.hidden)');
  for (const picked of [0, 3]) {
    await t.p.evaluate((n) => { const c = document.getElementById('find-count'); c.textContent = n || ''; c.classList.toggle('hidden', !n); }, picked);
    for (const width of [641, 700, 720, 721, 767, 768, 800, 820, 859, 860, 900, 940, 959, 960, 1023, 1024, 1059, 1060, 1280]) {
      await t.p.setViewportSize({ width, height: 800 });
      await t.p.waitForTimeout(80);
      const m = await t.p.evaluate(() => {
        const bar = document.querySelector('.navbar').getBoundingClientRect();
        const seen = [...document.querySelectorAll('.navbar a, .navbar button')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().height);
        const box = seen.map((e) => e.getBoundingClientRect());
        return {
          tabs: seen.filter((e) => e.matches('.nav-tab')).length,
          menu: seen.some((e) => e.matches('.menu-toggle')),
          inBar: box.every((r) => r.top >= bar.top && r.bottom <= bar.bottom && r.left >= 0 && r.right <= innerWidth),
          apart: box.every((r, i) => !i || r.left >= box[i - 1].right - 0.5),
          logo: document.querySelector('.navbar .logo-name').checkVisibility(), // the name is there for screen readers even when only the mark shows
          wide: document.documentElement.scrollWidth > innerWidth,
        };
      });
      const wanted = width >= 768 ? m.tabs === 7 && !m.menu : m.tabs === 0 && m.menu;
      check(wanted && m.inBar && m.apart && m.logo && !m.wide, `${lang} ${width}px, ${picked} picked: one tidy row, ${width >= 768 ? 'every page in it' : 'the menu button'} (${JSON.stringify(m)})`);
    }
  }
  await t.p.setViewportSize({ width: 740, height: 800 });
  await t.p.click('.menu-toggle');
  const open = await t.p.evaluate(() => [...document.querySelectorAll('#nav-tabs .nav-tab')].filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect()).map((r) => r.height));
  check(open.length === 10 && open.every((h) => h >= 44), `${lang} 740px: the menu opens with all ten pages (${open})`);
  check(await t.p.getAttribute('.menu-toggle', 'aria-expanded') === 'true', `${lang} 740px: the menu button says it is open`);
  await t.p.click('#tab-reviews');
  await t.p.waitForTimeout(600);
  check(await t.p.evaluate(() => document.getElementById('view-explore').checkVisibility() && !document.getElementById('nav-tabs').checkVisibility()), `${lang} 740px: a page opens from the menu, which closes`);
  await t.ctx.close();
}

async function lines(browser, lang) {
  const t = await page(browser, { width: 900, before: (p) => p.addInitScript((l) => localStorage.setItem('siswaSpecs_lang', l), lang) });
  await t.p.waitForSelector('.hero-mascot canvas[data-avatar-ready]:not([hidden])');
  const said = Object.entries(require(`../../i18n/${lang}.json`)).filter(([k]) => /^mascot\.(hello|budget|listening|checking|course)$/.test(k)).map(([, v]) => v);
  for (const width of [900, 930, 1024, 1199, 1200]) {
    await t.p.setViewportSize({ width, height: 800 });
    await t.p.waitForTimeout(150);
    const gaps = await t.p.evaluate((said) => {
      const b = document.querySelector('.hero-bubble').cloneNode(true), h = document.getElementById('hero').getBoundingClientRect();
      b.style.animation = 'none';
      document.querySelector('.hero-bubble').after(b);
      const out = said.map((s) => { b.textContent = s; return Math.round(h.right - b.getBoundingClientRect().right); });
      b.remove();
      return out;
    }, said);
    check(gaps.length === 5 && gaps.every((g) => g >= 12), `${lang} ${width}px: every line of the mascot keeps 12px from the hero's edge (${gaps})`);
  }
  await t.ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(['ms', 'en'].flatMap((l) => [header(browser, l), lines(browser, l)]));
  await browser.close();
  console.log(failures.length ? `${failures.length} failed` : 'All passed');
  process.exit(failures.length ? 1 : 0);
})();
