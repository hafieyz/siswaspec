// Phone Leaderboard: page length, axe. (The four charts this
// file once covered were removed by the Dashboard AI spec, PR A.)
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const fs = require('fs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 780 } });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap/, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(1000);
  return { ctx, p };
}

(async () => {
  const browser = await chromium.launch();
  const { ctx, p } = await load(browser, 360);
  await p.evaluate(() => app.switchTab('leaderboard')); await p.waitForTimeout(600);
  // Page length: from 4.9 screens to 2.5 or less.
  const screens = await p.evaluate(() => document.querySelector('#view-leaderboard').getBoundingClientRect().height / 780);
  check(screens <= 2.5, `Leaderboard page is ${screens.toFixed(2)} screens long (target 2.5 or less)`);

  const axePath = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
  await p.addScriptTag({ content: fs.readFileSync(axePath, 'utf8') });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => x.id));
  check(v.length === 0, 'axe: no violations ' + JSON.stringify(v));

  await ctx.close();
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
