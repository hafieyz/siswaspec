// Changing tab cross-fades with a view transition (motion round). Two quick
// changes skip the first transition, whose `ready` promise then rejects; that
// rejection must be handled, not thrown as a page error (audit 2026-12-18:
// "Transition was skipped" made dash-ai.cjs flaky).
const { chromium } = require('playwright');
const { page, check, failures } = require('./motion-chat.cjs');

(async () => {
  const browser = await chromium.launch();
  const t = await page(browser);
  await t.p.waitForTimeout(300);
  for (let i = 0; i < 3; i++) {
    await t.p.evaluate(() => {
      location.hash = '#/teroka';
      location.hash = '#/leaderboard';
      setTimeout(() => { location.hash = '#/dashboard'; }, 0);
    });
    await t.p.waitForTimeout(400);
  }
  const skipped = t.errors.filter((m) => /Transition was skipped|ViewTransition/i.test(m));
  check(skipped.length === 0, `quick tab changes raise no page errors (${JSON.stringify(skipped)})`);
  check(await t.p.evaluate(() => app.state.activeTab) === 'dashboard', 'and the last tab wins');
  await t.ctx.close();
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
