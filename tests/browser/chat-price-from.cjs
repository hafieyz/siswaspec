// "Dari RM X" on Tanya's cards (docs/specs/shopee-picks.md, Whole feed).
// A card whose price is the cheapest variant's (priceFrom: true from the
// advisor) says "Dari RM 2,299" ("From RM 2,299" in English); any other card
// shows the plain price.
const { chromium } = require('playwright');
const { L, tool, say, run, page, askAndWait, check, failures } = require('./motion-chat.cjs');

const prices = (t) => t.p.$$eval('#ai-log .ai-card-price', (els) => els.map((e) => e.firstChild ? e.firstChild.textContent.trim() : ''));

(async () => {
  const browser = await chromium.launch();
  for (const [path, from] of [['/index.html', 'Dari RM 2,299'], ['/en/index.html', 'From RM 2,299']]) {
    const t = await page(browser, { path, bodies: [run(tool('c1', 'show_laptops', { listings: [L('1', { priceRm: 2299, priceFrom: true }), L('2', { priceRm: 2999 })] }), say('Ini dia.'))] });
    await askAndWait(t, 'CS RM3000');
    const got = await prices(t);
    check(got[0] === from && got[1] === 'RM 2,999', `${path}: a from-price card says "${from}", the other a plain price (${got.join(' | ')})`);
    await t.ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
