// Dashboard AI spec, PR A: the graduate charts are gone, the Leaderboard sits
// on the Dashboard (top 10, the rest folded) and the old page is retired.
const { chromium } = require('playwright');
const { page, check } = require('./motion-chat.cjs');
const failures = [];
const ok = (cond, what) => { if (!cond) failures.push(what); check(cond, what); };

(async () => {
  const browser = await chromium.launch();

  // ---- Task 1: charts removed
  for (const width of [360, 1366]) {
    const t = await page(browser, { width });
    ok(!(await t.p.$('#analytics-container')), `${width}: no charts`);
    ok(!(await t.p.$('#analytics-tabs')), `${width}: no chart tabs`);
    ok(!/Analisis Data Graduan/.test(await t.p.textContent('#view-dashboard')), `${width}: "Analisis Data Graduan" heading gone`);
    await t.ctx.close();
  }

  // @@TASK2@@

  await browser.close();
  if (failures.length) { console.log(failures.length + ' failure(s)'); process.exit(1); }
  console.log('all ok');
})();
