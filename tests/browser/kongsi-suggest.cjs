// Kongsi step 2 "Laptop", Phase 2 (docs/specs/kongsi-laptop-step.md, Q10-Q12):
// once a brand is picked and 2+ letters are typed in Model, up to 6
// suggestions show, from the MacBook table (Apple) or the shop list (others).
// Picking one sets the model name without its SKU code, fills only the CPU,
// GPU, RAM and storage fields that are still empty, marks each filled field
// "Diisi automatik, sila semak", and counts share_spec_suggest_mac / _shop.
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

// A small shop list, so the test does not depend on today's listings.
const SPECS = { specs: {
  'lz-1': { displayName: 'Acer Nitro V 15 ANV15-52-5914', cpu: 'Core 5 210H', gpu: 'RTX 4050', ramGb: 16, storageGb: 512, multiVariant: false, confidence: 'high' },
  'lz-2': { displayName: 'Acer Nitro V 15 ANV15-52-77AA', cpu: 'Core 5 210H', gpu: 'RTX 4050', ramGb: 16, storageGb: 512, multiVariant: false, confidence: 'high' },
  'lz-3': { displayName: 'Acer Swift Go 14 SFG14-73', cpu: 'Core Ultra 5 125H', gpu: null, ramGb: 8, storageGb: 512, multiVariant: true, confidence: 'high' },
} };

async function open(browser, { url = '/', specs = 200 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/cloudflareinsights/, (r) => r.abort());
  await ctx.route(/railway\.app/, (r) => r.abort());
  await serveFixtureApi(ctx, { submissions: FIXTURE.submissions });
  await ctx.route(/\/data\/model-specs\.json/, (r) => specs === 200
    ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(SPECS) })
    : r.fulfill({ status: specs, body: '' }));
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => {
    window.__beacons = [];
    const orig = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (u, body) => { if (/\/event$/.test(u)) { try { window.__beacons.push(JSON.parse(body).name); } catch (e) { /* ignore */ } } return orig(u, body); };
  });
  await p.goto(SITE + url);
  await p.waitForTimeout(700);
  await p.evaluate(() => {
    app.switchTab('share');
    const set = (id, v) => { document.getElementById(id).value = v; };
    set('share-name', 'Aina'); set('share-course', 'Sains Komputer'); set('share-category', 'CS');
    app.uniShowCustom(true); set('share-university-custom', 'Universiti Ujian');
    app.showShareStep(2, false);
  });
  return { ctx, p, errors };
}
const brand = (p, b) => p.selectOption('#share-brand', b);
const type = async (p, text) => { await p.fill('#share-model', ''); await p.click('#share-model'); await p.keyboard.type(text, { delay: 20 }); await p.waitForTimeout(250); };
const listState = (p) => p.evaluate(() => {
  const l = document.getElementById('share-model-list');
  return { open: !!l && !l.hidden, expanded: document.getElementById('share-model').getAttribute('aria-expanded'),
    rows: l ? [...l.querySelectorAll('[role="option"]')].map((o) => o.dataset.model) : [] };
});
const vals = (p) => p.evaluate(() => Object.fromEntries(['share-model', 'share-cpu', 'share-gpu', 'share-ram', 'share-storage']
  .map((id) => [id.slice(6), document.getElementById(id).value])));
const notes = (p) => p.evaluate(() => [...document.querySelectorAll('.autofill-note')].filter((n) => !n.hidden).map((n) => n.dataset.for + ':' + n.textContent.trim()));

(async () => {
  const browser = await chromium.launch();

  // 1. Nothing until a brand is picked and 2+ letters are typed.
  {
    const { ctx, p } = await open(browser);
    await type(p, 'nitro');
    check(!(await listState(p)).open, 'no brand: no suggestions');
    await brand(p, 'Acer');
    await type(p, 'n');
    check(!(await listState(p)).open, 'one letter: no suggestions');
    await brand(p, 'Lain-lain');
    await type(p, 'nitro');
    check(!(await listState(p)).open, 'Lain-lain: no suggestions');
    await ctx.close();
  }

  // 2. Apple: the MacBook table. Picking fills model and CPU only.
  {
    const { ctx, p, errors } = await open(browser);
    await brand(p, 'Apple');
    await type(p, 'air m2');
    const s = await listState(p);
    check(s.open && s.expanded === 'true' && s.rows.includes('MacBook Air 13 M2') && s.rows.includes('MacBook Air 15 M2')
      && s.rows.length <= 6 && !s.rows.some((m) => /Pro/.test(m)), `"air m2" lists the M2 Airs only (${s.rows.join(', ')})`);
    await type(p, 'macbook');
    check((await listState(p)).rows.length === 6, 'at most 6 suggestions');
    await type(p, 'air m2');
    await p.click('#share-model-list [data-model="MacBook Air 13 M2"]');
    const v = await vals(p);
    check(v.model === 'MacBook Air 13 M2' && v.cpu === 'Apple M2' && v.gpu === '' && v.ram === '' && v.storage === '',
      `a MacBook fills model and CPU, leaves GPU, RAM and storage (${JSON.stringify(v)})`);
    const n = await notes(p);
    check(n.length === 1 && n[0] === 'share-cpu:Diisi automatik, sila semak', `"Diisi automatik, sila semak" under CPU only (${n.join(' | ')})`);
    check(!(await listState(p)).open, 'the list closes after a pick');
    { const b = await p.evaluate(() => window.__beacons.filter((n) => n.startsWith('share_spec'))); check(JSON.stringify(b) === '["share_spec_suggest_mac"]', `counted as share_spec_suggest_mac (${b.join(', ')})`); }
    await p.fill('#share-cpu', 'Apple M2 8-core');
    check((await notes(p)).length === 0, 'editing the filled CPU removes its note');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // 3. Shop list, by keyboard: fills only empty fields, drops the SKU code.
  {
    const { ctx, p } = await open(browser);
    await brand(p, 'Acer');
    await p.fill('#share-cpu', 'Ryzen 7 7735HS');
    await type(p, 'nitro');
    const s = await listState(p);
    check(s.rows.length === 1 && s.rows[0] === 'Nitro V 15', `"nitro" lists "Nitro V 15" once, no SKU code (${s.rows.join(', ')})`);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    const v = await vals(p);
    check(v.model === 'Nitro V 15' && v.cpu === 'Ryzen 7 7735HS' && v.gpu === 'RTX 4050' && v.ram === '16' && v.storage === '512',
      `the typed CPU is kept; GPU, RAM and storage filled (${JSON.stringify(v)})`);
    const n = (await notes(p)).map((x) => x.split(':')[0]).sort();
    check(JSON.stringify(n) === '["share-gpu","share-ram","share-storage"]', `notes under GPU, RAM and storage (${n.join(', ')})`);
    check(await p.evaluate(() => app._shareStep) === 2, 'Enter picks the row and does not move to step 3');
    check(JSON.stringify(await p.evaluate(() => window.__beacons.filter((n) => n.startsWith('share_spec')))) === '["share_spec_suggest_shop"]', 'counted as share_spec_suggest_shop');
    await ctx.close();
  }

  // 4. A multi-variant listing never fills RAM or storage; "Saya tak pasti"
  //    keeps CPU empty; Escape closes the list.
  {
    const { ctx, p } = await open(browser);
    await brand(p, 'Acer');
    await p.check('#share-cpu-unsure');
    await type(p, 'swift');
    await p.keyboard.press('Escape');
    check(!(await listState(p)).open, 'Escape closes the list');
    await p.keyboard.press('ArrowDown');
    check((await listState(p)).open, 'ArrowDown opens it again');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    const v = await vals(p);
    check(v.model === 'Swift Go 14' && v.cpu === '' && v.ram === '' && v.storage === '',
      `CPU marked unsure stays empty; multi-variant RAM/storage not filled (${JSON.stringify(v)})`);
    await ctx.close();
  }

  // 5. The shop list failing to load: Apple still works, no errors.
  {
    const { ctx, p, errors } = await open(browser, { specs: 404 });
    await brand(p, 'Acer');
    await type(p, 'nitro');
    check(!(await listState(p)).open, 'no shop list: no Acer suggestions');
    await brand(p, 'Apple');
    await type(p, 'pro 14 m5');
    check((await listState(p)).rows.includes('MacBook Pro 14 M5'), 'no shop list: MacBook suggestions still show');
    check(errors.length === 0, `no page errors without the shop list (${errors.join(' | ')})`);
    await ctx.close();
  }

  // 6. English.
  {
    const { ctx, p } = await open(browser, { url: '/en/' });
    await brand(p, 'Apple');
    await type(p, 'air m1');
    await p.click('#share-model-list [data-model="MacBook Air 13 M1"]');
    const n = await notes(p);
    check(n[0] === 'share-cpu:Filled in automatically, please check', `English note (${n.join(' | ')})`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})().catch((e) => { console.error(e); process.exit(1); });
