// Phone Dashboard: tips open on tap, page length, axe. (The four charts this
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
  // The tips are on the Leaderboard page since 2026-12-05.
  await p.evaluate(() => app.switchTab('leaderboard')); await p.waitForTimeout(600);
  // Tips: titles only, open on tap.
  const tips = await p.$$eval('.tips-container .tip-card', (els) => els.map((e) => ({ tag: e.tagName, open: e.open })));
  check(tips.length > 0 && tips.every((t) => t.tag === 'DETAILS' && !t.open), `${tips.length} tips start closed`);
  await p.click('.tips-container .tip-card:first-child summary'); await p.waitForTimeout(100);
  check(await p.$eval('.tips-container .tip-card:first-child p', (e) => e.getBoundingClientRect().height > 0), 'tapping a tip opens its text');

  // Page length: from 4.9 screens to 2.5 or less.
  await p.evaluate(() => { document.querySelectorAll('.tips-container details').forEach((d) => { d.open = false; }); });
  const screens = await p.evaluate(() => document.querySelector('#view-leaderboard').getBoundingClientRect().height / 780);
  check(screens <= 2.5, `Leaderboard page is ${screens.toFixed(2)} screens long (target 2.5 or less)`);

  // axe with a tip open.
  await p.click('.tips-container .tip-card:first-child summary');
  const axePath = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
  await p.addScriptTag({ content: fs.readFileSync(axePath, 'utf8') });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => x.id));
  check(v.length === 0, 'axe: no violations ' + JSON.stringify(v));

  // An API refresh re-renders the Dashboard: a tip the reader opened stays open.
  await p.evaluate(() => app.renderDashboard()); await p.waitForTimeout(100);
  check(await p.$eval('.tips-container .tip-card:first-child', (e) => e.open), 're-render keeps an opened tip open');

  // Crossing 640px (turning a phone sideways): the tips follow the width
  // (desktop hides the marker, so closed = invisible).
  await p.setViewportSize({ width: 1000, height: 780 }); await p.waitForTimeout(200);
  const wide = await p.evaluate(() => ({ tips: [...document.querySelectorAll('.tips-container .tip-card')].map((d) => d.open) }));
  check(wide.tips.every(Boolean), 'widening past 640px opens every tip');
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(200);
  check(await p.$$eval('.tips-container .tip-card', (els) => els.every((e) => !e.open)), 'narrowing below 640px closes the tips again');
  await ctx.close();

  // Desktop: every tip open.
  const d = await load(browser, 1366);
  check(await d.p.$$eval('.tips-container .tip-card', (els) => els.every((e) => e.open)), 'desktop: every tip is open');
  await d.ctx.close();

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
