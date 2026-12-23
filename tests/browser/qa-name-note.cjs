// Tanya Komuniti says names are public where the name is typed (owner,
// 2026-12-23), like the note under the name box in Kongsi: under the name box
// of the question form, and under the one-line answer form.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const WANT = { '/': ['Nama ini dipaparkan secara awam.', 'Nama anda dipaparkan secara awam.'], '/en/': ['This name is shown publicly.', 'Your name is shown publicly.'] };

(async () => {
  const browser = await chromium.launch();
  for (const url of ['/', '/en/']) for (const [width, theme] of [[1280, 'light'], [390, 'dark'], [320, 'light']]) {
    const at = `${url} ${width}px:`;
    const ctx = await browser.newContext({ viewport: { width, height: 844 } });
    await ctx.route(/railway\.app|makakami/, (r) => r.abort());
    await serveFixtureApi(ctx);
    const p = await ctx.newPage();
    const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + url + '#/qa');
    await p.waitForFunction(() => document.querySelector('#qa-list .qa-item'), null, { timeout: 8000 });
    await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    // The note a field points to, and whether it can be seen just below it.
    const note = (sel) => p.evaluate((q) => {
      const i = document.querySelector(q); const h = document.getElementById(i.getAttribute('aria-describedby'));
      if (!h) return null;
      const a = i.getBoundingClientRect(), b = h.getBoundingClientRect();
      return { text: h.textContent.trim(), seen: b.height > 0, below: b.top >= a.bottom - 1, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    }, sel);
    const ask = await note('#qa-name');
    check(ask && ask.text === WANT[url][0] && ask.seen && ask.below, `${at} question form: "${ask && ask.text}" under the name box`);
    const id = await p.evaluate(() => app.state.qaData[0].id);
    await p.evaluate((x) => app.openAnswerForm(x), id);
    const ans = await note('.answer-form .answer-name');
    check(ans && ans.text === WANT[url][1] && ans.seen && ans.below, `${at} answer form: "${ans && ans.text}" under the fields`);
    const row = await p.evaluate(() => [...document.querySelectorAll('.answer-form .answer-name, .answer-form .answer-body, .answer-form .btn-answer')].map((e) => e.getBoundingClientRect().top));
    if (width === 1280) check(Math.max(...row) - Math.min(...row) < 12, `${at} name, answer and button stay on one line`);
    check((!ans || ans.wide <= 0) && errors.length === 0, `${at} no sideways scroll, no page errors (${errors.join('; ')})`);
    if (SHOTS) { await p.evaluate(() => document.querySelector('.answer-form').scrollIntoView({ block: 'center' })); await p.waitForTimeout(500); await p.screenshot({ path: `${SHOTS}/${url === '/' ? 'ms' : 'en'}-${width}.png`, fullPage: true }); }
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
