// Mobile round PR 4: on phones the four Dashboard charts are one tabbed card
// (RAM · Harga · Jenama · GPU) and the tips open on tap. Desktop unchanged.
const { chromium } = require('playwright');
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
  const p = await ctx.newPage();
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(1000);
  return { ctx, p };
}
const visiblePanels = (p) => p.$$eval('#analytics-container .chart-container', (els) => els.filter((e) => e.getBoundingClientRect().height > 0).map((e) => e.querySelector('h3').textContent));

(async () => {
  const browser = await chromium.launch();
  const { ctx, p } = await load(browser, 360);
  const tabs = await p.$$eval('#analytics-tabs [role=tab]', (els) => els.map((e) => ({ t: e.textContent.trim(), sel: e.getAttribute('aria-selected'), ti: e.tabIndex })));
  check(tabs.map((t) => t.t).join('|') === 'RAM|Harga|Jenama|GPU', 'four tabs: ' + tabs.map((t) => t.t).join(' · '));
  check(tabs[0].sel === 'true' && tabs.slice(1).every((t) => t.sel === 'false'), 'RAM is selected first');
  check(tabs[0].ti === 0 && tabs.slice(1).every((t) => t.ti === -1), 'only the selected tab is in the Tab order');
  check((await visiblePanels(p)).length === 1, 'one chart panel shows');
  check(await p.$eval('#analytics-tabs', (e) => e.getAttribute('role')) === 'tablist', 'tab strip is a tablist');

  await p.focus('#analytics-tabs [role=tab]:first-child');
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
  const after = await p.evaluate(() => ({ focus: document.activeElement.textContent.trim(), sel: document.querySelector('#analytics-tabs [aria-selected=true]').textContent.trim() }));
  check(after.focus === 'Harga' && after.sel === 'Harga', 'ArrowRight moves focus and selection to Harga');
  const shown = await visiblePanels(p);
  check(shown.length === 1 && /Harga/.test(shown[0]), 'the Harga panel shows: ' + shown.join(','));
  await p.keyboard.press('End'); await p.waitForTimeout(100);
  check(await p.evaluate(() => document.activeElement.textContent.trim()) === 'GPU', 'End goes to GPU');
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100);
  check(await p.evaluate(() => document.activeElement.textContent.trim()) === 'RAM', 'ArrowRight from the last wraps to RAM');
  await p.click('#analytics-tabs [role=tab]:nth-child(3)'); await p.waitForTimeout(100);
  check(/Jenama/.test((await visiblePanels(p))[0] || ''), 'tapping Jenama shows its chart');

  // Tips: titles only, open on tap.
  const tips = await p.$$eval('#tips-container .tip-card', (els) => els.map((e) => ({ tag: e.tagName, open: e.open })));
  check(tips.length > 0 && tips.every((t) => t.tag === 'DETAILS' && !t.open), `${tips.length} tips start closed`);
  await p.click('#tips-container .tip-card:first-child summary'); await p.waitForTimeout(100);
  check(await p.$eval('#tips-container .tip-card:first-child p', (e) => e.getBoundingClientRect().height > 0), 'tapping a tip opens its text');

  // Page length: from 4.9 screens to 2.5 or less.
  await p.evaluate(() => { document.querySelectorAll('#tips-container details').forEach((d) => { d.open = false; }); });
  const screens = await p.evaluate(() => document.querySelector('#view-dashboard').getBoundingClientRect().height / 780);
  check(screens <= 2.5, `Dashboard is ${screens.toFixed(2)} screens long (target 2.5 or less)`);

  // axe with a tab switched and a tip open.
  await p.click('#analytics-tabs [role=tab]:nth-child(2)');
  await p.click('#tips-container .tip-card:first-child summary');
  const axePath = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
  await p.addScriptTag({ content: fs.readFileSync(axePath, 'utf8') });
  const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((x) => x.id));
  check(v.length === 0, 'axe: no violations ' + JSON.stringify(v));

  // An API refresh re-renders the Dashboard: a tip the reader opened stays open.
  await p.evaluate(() => app.renderDashboard()); await p.waitForTimeout(100);
  check(await p.$eval('#tips-container .tip-card:first-child', (e) => e.open), 're-render keeps an opened tip open');

  // Crossing 640px (turning a phone sideways): focus on a tab isn't lost, and
  // the tips follow the width (desktop hides the marker, so closed = invisible).
  await p.focus('#analytics-tabs [role=tab]:nth-child(4)');
  await p.setViewportSize({ width: 1000, height: 780 }); await p.waitForTimeout(200);
  const wide = await p.evaluate(() => ({ focus: document.activeElement.id, tips: [...document.querySelectorAll('#tips-container .tip-card')].map((d) => d.open) }));
  check(wide.focus === 'analytics-panel-3', 'widening with a tab focused moves focus to its chart: ' + (wide.focus || 'body'));
  check(wide.tips.every(Boolean), 'widening past 640px opens every tip');
  await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(200);
  check(await p.$$eval('#tips-container .tip-card', (els) => els.every((e) => !e.open)), 'narrowing below 640px closes the tips again');
  await ctx.close();

  // Desktop: all four charts, every tip open, no tab strip, no tab roles.
  const d = await load(browser, 1366);
  check((await visiblePanels(d.p)).length === 4, 'desktop: all four charts show');
  check(await d.p.$eval('#analytics-tabs', (e) => getComputedStyle(e).display === 'none'), 'desktop: no tab strip');
  check(await d.p.$$eval('#analytics-container [role=tabpanel]', (els) => els.length) === 0, 'desktop: charts are not tab panels');
  check(await d.p.$$eval('#tips-container .tip-card', (els) => els.every((e) => e.open)), 'desktop: every tip is open');
  await d.ctx.close();

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
