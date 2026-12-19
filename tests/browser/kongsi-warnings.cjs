// Kongsi step 2 "Laptop", Phase 3 (docs/specs/kongsi-laptop-step.md, Q13):
// on Seterusnya, specs rare enough to be a typo get a warning that never
// blocks: a MacBook under 8 GB RAM, an RTX x070 or higher under RM4,000, or
// a price over RM15,000. A second press with the same values goes on; a
// changed value is checked again. Field errors still come first.
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function open(browser, url = '/') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/cloudflareinsights|railway\.app/, (r) => r.abort());
  await serveFixtureApi(ctx, { submissions: FIXTURE.submissions });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + url);
  await p.waitForTimeout(700);
  return { ctx, p, errors };
}
// Step 1 done; step 2 filled with the given values.
const laptop = (p, f) => p.evaluate((f) => {
  app.switchTab('share');
  const set = (id, v) => { document.getElementById(id).value = v; };
  set('share-name', 'Aina'); set('share-course', 'Sains Komputer'); set('share-category', 'CS');
  app.uniShowCustom(true); set('share-university-custom', 'Universiti Ujian');
  app.showShareStep(2, false);
  set('share-brand', f.brand); set('share-model', f.model); set('share-cpu', f.cpu || 'Ryzen 7 7840HS');
  set('share-gpu', f.gpu || ''); set('share-ram', f.ram == null ? '16' : f.ram); set('share-storage', f.storage == null ? '512' : f.storage);
  set('share-price', String(f.price));
}, f);
const next = (p) => p.click('#share-next');
const step = (p) => p.evaluate(() => app._shareStep || 1);
const warn = (p) => p.evaluate(() => {
  const w = document.getElementById('share-warn');
  return { shown: !!w && !w.hidden, text: w ? w.textContent.replace(/\s+/g, ' ').trim() : '', focused: document.activeElement === w };
});

(async () => {
  const browser = await chromium.launch();

  // 1. A MacBook with 4 GB: warned once, then the second press goes on.
  {
    const { ctx, p, errors } = await open(browser);
    await laptop(p, { brand: 'Apple', model: 'MacBook Air 13 M1', cpu: 'Apple M1', ram: '4', price: 3000 });
    await next(p);
    const w = await warn(p);
    check(await step(p) === 2 && w.shown && /MacBook/.test(w.text) && /8 GB/.test(w.text), `MacBook at 4 GB: warning shown, still on step 2 ("${w.text}")`);
    check(w.focused, 'the warning takes focus, so a screen reader reads it');
    check(/Seterusnya sekali lagi/.test(w.text), 'the warning says to press Seterusnya again');
    check(!(await p.$eval('#share-error-summary', (e) => !e.hidden)), 'it is not shown as an error');
    await next(p);
    check(await step(p) === 3 && !(await warn(p)).shown, 'second press: on to step 3, warning gone');
    await p.click('#share-back');
    await next(p);
    check(await step(p) === 3, 'back and Seterusnya again with the same values: no second warning');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // 2. RTX 5090 at RM3,500; changing the price checks again.
  {
    const { ctx, p } = await open(browser);
    await laptop(p, { brand: 'Lenovo', model: 'Legion 9i Pro', gpu: 'RTX 5090 24GB', ram: '32', price: 3500 });
    await next(p);
    let w = await warn(p);
    check(w.shown && /RTX 5090/.test(w.text) && /RM4,000/.test(w.text), `RTX 5090 at RM3,500 warned ("${w.text}")`);
    await p.fill('#share-price', '3600');
    await next(p);
    check(await step(p) === 2 && (await warn(p)).shown, 'a changed price is checked again');
    await next(p);
    check(await step(p) === 3, 'then the second press goes on');
    await ctx.close();
  }

  // 3. Two warnings at once; a normal laptop gets none.
  {
    const { ctx, p } = await open(browser);
    await laptop(p, { brand: 'Apple', model: 'MacBook Pro 16 M4 Max', cpu: 'Apple M4 Max', ram: '4', price: 16000 });
    await next(p);
    const n = await p.$$eval('#share-warn li', (ls) => ls.length);
    check(n === 2 && /RM15,000/.test((await warn(p)).text), `MacBook at 4 GB and RM16,000: both warnings (${n})`);
    await laptop(p, { brand: 'Acer', model: 'Nitro V 15', gpu: 'RTX 4060', price: 3800 });
    await next(p);
    check(await step(p) === 3 && !(await warn(p)).shown, 'RTX 4060 at RM3,800: no warning, straight to step 3');
    await ctx.close();
  }

  // 4. Field errors come first: no warning until the step is complete.
  {
    const { ctx, p } = await open(browser);
    await laptop(p, { brand: 'Apple', model: 'MacBook Air 13 M1', cpu: 'Apple M1', ram: '4', storage: '', price: 3000 });
    await next(p);
    check(await step(p) === 2 && !(await warn(p)).shown && await p.$eval('#err-share-storage', (e) => !e.hidden), 'missing storage: the error shows, not the warning');
    await ctx.close();
  }

  // 5. English.
  {
    const { ctx, p } = await open(browser, '/en/');
    await laptop(p, { brand: 'MSI', model: 'Titan 18 HX', gpu: 'RTX 5090', ram: '64', price: 18000 });
    await next(p);
    const w = await warn(p);
    check(/RM15,000/.test(w.text) && /Next again/.test(w.text) && !/Seterusnya/.test(w.text), `English warning ("${w.text}")`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})().catch((e) => { console.error(e); process.exit(1); });
