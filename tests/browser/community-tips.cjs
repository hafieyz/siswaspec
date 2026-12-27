// Tips for new students on Tanya Komuniti
// (docs/specs/community-tips.md): a moving row of
// six questions above the list; a tap stops it and the mascot answers.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS;
const ROOT = path.join(__dirname, '../..');
const DICT = { ms: JSON.parse(fs.readFileSync(ROOT + '/i18n/ms.json', 'utf8')), en: JSON.parse(fs.readFileSync(ROOT + '/i18n/en.json', 'utf8')) };
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] }), 'utf8');
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function open(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.width || 1280, height: 860 }, colorScheme: o.theme || 'light', reducedMotion: o.calm ? 'reduce' : 'no-preference' });
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  if (!o.down) await serveFixtureApi(ctx);
  if (o.empty) await ctx.route(/railway\.app\/api\/qa$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.goto(SITE + (o.lang === 'en' ? '/en/' : '/') + '#/qa');
  await p.waitForSelector('#qa-tips .qa-tip-chip', { timeout: 8000 });
  await p.waitForTimeout(600);
  return p;
}
const answer = (p) => p.$$eval('#qa-tips .qa-tip-answer', (els) => els.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.querySelector('h3').textContent + '|' + e.querySelector('p').textContent));
const at = (p) => p.$eval('#qa-tips .qa-tip-chip', (e) => e.getBoundingClientRect().left);
const moves = async (p) => { const a = await at(p); await p.waitForTimeout(400); return Math.abs(a - await at(p)) > 1; };
const chip = (n) => `#qa-tips .qa-tip-chip[data-tip="${n}"]:not([aria-hidden])`;

(async () => {
  const browser = await chromium.launch();

  await Promise.all([[1280, 'light', 'ms'], [390, 'dark', 'ms'], [320, 'light', 'en']].map(async ([width, theme, lang]) => {
    const tag = `${width}px ${theme} ${lang}`, D = DICT[lang];
    const p = await open(browser, { width, theme, lang });
    await p.mouse.move(0, 0);
    const s = await p.evaluate(() => {
      const top = (q) => document.querySelector(q).getBoundingClientRect().top + scrollY;
      const real = [...document.querySelectorAll('#qa-tips .qa-tip-chip:not([aria-hidden])')];
      return { form: top('.qa-form-panel'), tips: top('#qa-tips'), list: top('#qa-list .qa-item'), n: real.map((e) => e.textContent), icons: real.every((e) => e.querySelector('svg[aria-hidden="true"]')),
        small: [...document.querySelectorAll('#qa-tips button')].filter((e) => Math.min(e.offsetWidth, e.offsetHeight) < 44).length,
        over: document.documentElement.scrollWidth - document.documentElement.clientWidth, old: document.querySelectorAll('#view-leaderboard .tip-card, [data-island="tips"]').length, pals: [...document.querySelectorAll('#view-qa .empty-pal')].length };
    });
    check(s.n.length === 6 && s.n.every((q, i) => q === D[`tip.t${i + 1}.question`]) && s.icons, `${tag}: six questions, each with a line icon (${s.n.join(' ')})`);
    check(s.tips < s.list && (width > 900 ? Math.abs(s.tips - s.form) < 40 : s.tips > s.form), `${tag}: above the question list`);
    check(s.small === 0 && s.over <= 0, `${tag}: 44px targets, no sideways scroll (${s.small}, ${s.over})`);
    check(s.old === 0 && s.pals === 1, `${tag}: gone from Leaderboard, one mascot`);
    check(JSON.stringify(await answer(p)) === JSON.stringify([D['tip.t1.title'] + '|' + D['tip.t1.content']]), `${tag}: the first answer is open`);
    await p.$eval('#qa-tips', (e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300);
    check(await moves(p), `${tag}: the row moves`);

    // A tap: stops, answers, and nothing below jumps.
    const under = await p.$eval('#qa-list', (e) => e.offsetTop);
    await p.$eval(chip(1), (e) => e.click());
    check(JSON.stringify(await answer(p)) === JSON.stringify([D['tip.t2.title'] + '|' + D['tip.t2.content']]), `${tag}: a tap shows that answer`);
    check(await p.$$eval('#qa-tips .qa-tip-chip[aria-pressed="true"]', (e) => e.map((x) => x.dataset.tip).join()) === '1,1', `${tag}: and marks the question, in the hidden copy too`);
    check(!(await moves(p)) && await p.getAttribute('#qa-tips .qa-tips-pause', 'aria-pressed') === 'true', `${tag}: the row stops`);
    for (let i = 2; i < 7; i++) { await p.click('#qa-tips .empty-pal-tap'); check((await answer(p))[0].startsWith(D[`tip.t${i % 6 + 1}.title`] + '|'), `${tag}: the mascot gives tip ${i % 6 + 1}`); }
    check(await p.$eval('#qa-list', (e) => e.offsetTop) === under, `${tag}: nothing below moves`);

    // Stopped, it scrolls by hand; going again carries on from there.
    await p.$eval('#qa-tips .qa-tips-view', (e) => { e.scrollLeft = 300; }); await p.waitForTimeout(100);
    const was = await at(p);
    await p.click('#qa-tips .qa-tips-pause'); await p.mouse.move(0, 0);
    check(Math.abs(await at(p) - was) < 25, `${tag}: resuming does not jump (${Math.round(await at(p) - was)}px)`);
    check(await moves(p) && await p.getAttribute('#qa-tips .qa-tips-pause', 'aria-label') === D['tips.pause'], `${tag}: the button starts it again`);

    await p.waitForTimeout(700);
    await p.addScriptTag({ content: AXE });
    const v = await p.evaluate(async () => (await axe.run('#view-qa .qa-main', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => x.id));
    check(v.length === 0, `${tag}: axe finds nothing (${v})`);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/tips-${width}.png`, fullPage: true });
    check(p.errors.length === 0, `${tag}: no page errors ${p.errors.join(' | ')}`);
    await p.context().close();
  }));

  // Keyboard, late in the loop: the focused question comes into view, even
  // though the row has slid it off the left side.
  {
    const p = await open(browser);
    await p.$eval('.qa-tips-track', (e) => { e.getAnimations()[0].currentTime = 40000; });
    await p.focus('#qa-tips .qa-tips-pause');
    const seen = [];
    for (let i = 0; i < 6; i++) {
      await p.keyboard.press('Tab'); await p.waitForTimeout(80);
      seen.push(await p.evaluate(() => { const r = document.activeElement.getBoundingClientRect(), v = document.querySelector('.qa-tips-view').getBoundingClientRect(); return document.activeElement.dataset.tip + (r.left >= v.left - 1 && r.right <= v.right + 1 ? '' : ' hidden'); }));
    }
    check(seen.join() === '0,1,2,3,4,5', `keyboard: every question is seen when focused (${seen})`);
    await p.keyboard.press('Tab'); await p.mouse.move(0, 0);
    check(await moves(p), 'keyboard: leaving the row starts it again');
    // The visible copy works too: half the time it is what people tap.
    await p.$eval('.qa-tips-track', (e) => { e.getAnimations()[0].currentTime = 43000; });
    const box = await p.$$eval('#qa-tips .qa-tip-chip[aria-hidden]', (els) => { const v = document.querySelector('.qa-tips-view').getBoundingClientRect(); const e = els.find((x) => { const r = x.getBoundingClientRect(); return r.left > v.left + 50 && r.right < v.right - 50; }); const r = e.getBoundingClientRect(); return { n: +e.dataset.tip, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await p.mouse.click(box.x, box.y);
    check((await answer(p))[0].startsWith(DICT.ms[`tip.t${box.n + 1}.title`] + '|'), 'a tap on the second copy answers too');
    check(await p.evaluate(() => !document.activeElement.closest('[aria-hidden]')), 'and leaves no focus on something hidden');
    await p.context().close();
  }

  // Reduced motion; no questions; API down.
  {
    const p = await open(browser, { calm: true, width: 390, empty: true });
    check(!(await moves(p)) && await p.$$eval('#qa-tips .qa-tip-chip', (e) => e.length) === 6 && !(await p.isVisible('.qa-tips-pause')), 'reduced motion: still, one copy, no pause button');
    check(await p.$eval('.qa-tips-view', (e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).overflowX === 'auto'), 'reduced motion: scrolls by hand');
    check(/Belum ada soalan/.test(await p.textContent('#qa-list')) && await p.$$eval('#view-qa .empty-pal', (e) => e.length) === 1, 'no questions: the text, and one mascot only');
    await p.context().close();
    const d = await open(browser, { down: true });
    check((await answer(d)).length === 1, 'API down: the tips are still there');
    await d.context().close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
