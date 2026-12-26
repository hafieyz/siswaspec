// Quick Match premium redesign (docs/specs/quickmatch-premium.md):
// icon course cards with a pressed state and a SiswaSpecs AI card, a filling
// step indicator with ticks, a big rolling budget amount with -/+ and preset
// chips, one-tap priority cards, results with a summary and score meters,
// the reduced-motion path, layout at phone and desktop widths, and axe.
const fs = require('fs');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const RULES = { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] };
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, { width = 390, scheme = 'light', reduced = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 860 }, colorScheme: scheme, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap|slatic|lazada|cloudflareinsights/, (r) => r.abort());
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + '/index.html#/quickmatch'); await p.waitForTimeout(1500);
  await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), scheme);
  await p.addScriptTag({ content: fs.readFileSync(AXE, 'utf8') });
  return { ctx, p, errors };
}
const axeOn = (p) => p.evaluate(async (rules) =>
  (await axe.run({ include: ['#view-quickmatch'] }, rules)).violations.map((v) => `${v.id}(${v.nodes.map((n) => n.target.join(' ')).join('|')})`), RULES);
const shown = (p) => p.evaluate(() => ['qm-step-1', 'qm-step-2', 'qm-step-3', 'qm-results'].filter((id) => !document.getElementById(id).classList.contains('hidden')).join());
const pressed = (p, sel) => p.$$eval(sel, (els) => els.map((e) => e.getAttribute('aria-pressed')));
const cols = (p, sel) => p.$$eval(sel, (els) => els.length
  ? els.filter((e) => Math.round(e.getBoundingClientRect().top) === Math.round(els[0].getBoundingClientRect().top)).length : 0);

(async () => {
  const browser = await chromium.launch();

  for (const [width, scheme] of [[390, 'light'], [390, 'dark'], [1280, 'light']]) {
    const tag = `${width} ${scheme}`;
    const { ctx, p, errors } = await load(browser, { width, scheme });

    // ---- Step 1 ----
    const cards = await p.$$eval('#qm-cat-cards .qm-cat-card', (els) => els.map((e) => ({
      icon: !!e.querySelector('svg.qm-ico'), name: !!e.querySelector('.qm-cat-name'), hint: !!e.querySelector('.qm-cat-hint'),
      tick: !!e.querySelector('.qm-tick'), pressed: e.getAttribute('aria-pressed'), h: e.getBoundingClientRect().height })));
    check(cards.length === 8, `${tag}: 8 course cards (${cards.length})`);
    check(cards.every((c) => c.icon && c.name && c.hint && c.tick), `${tag}: every course card has an icon, name, programs and tick`);
    check(cards.every((c) => c.pressed === 'false'), `${tag}: no course card starts pressed`);
    check(cards.every((c) => c.h >= 44), `${tag}: course cards are at least 44px tall`);
    const ai = await p.$('#qm-cat-cards .qm-ai-card[data-act="ai-open"][data-source="quickmatch"]');
    check(!!ai && (await ai.textContent()).includes('SiswaSpecs AI'), `${tag}: last card in the grid is SiswaSpecs AI and opens the chat`);
    const perRow = await cols(p, '#qm-cat-cards > button');
    check(perRow === (width < 640 ? 2 : 3), `${tag}: ${width < 640 ? 2 : 3} course cards per row (${perRow})`);
    const ind1 = await p.evaluate(() => { const e = document.getElementById('step-1-ind'); return { cur: e.getAttribute('aria-current'), track: !!e.querySelector('.qm-track-fill'), dot: e.querySelector('.qm-dot').textContent.trim() }; });
    check(ind1.cur === 'step' && ind1.track && ind1.dot === '1', `${tag}: step indicator has a track, a numbered dot and marks step 1 (${JSON.stringify(ind1)})`);
    let a = await axeOn(p); check(a.length === 0, `${tag}: axe step 1 (${a.join(', ')})`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: no sideways scroll on step 1`);

    await p.click('#qm-cat-cards .qm-cat-card[data-arg="CS"]');
    check((await pressed(p, '#qm-cat-cards .qm-cat-card[data-arg="CS"]'))[0] === 'true', `${tag}: picking a course presses it`);
    await p.waitForTimeout(800);
    check(await shown(p) === 'qm-step-2', `${tag}: then step 2 shows`);
    check(await p.evaluate(() => document.activeElement === document.querySelector('#qm-step-2 h2')), `${tag}: focus moves to the step 2 heading`);
    const ind = await p.evaluate(() => ({ done: document.getElementById('step-1-ind').classList.contains('done'), tick: !!document.querySelector('#step-1-ind .qm-dot svg'), cur: document.getElementById('step-2-ind').getAttribute('aria-current') }));
    check(ind.done && ind.tick && ind.cur === 'step', `${tag}: step 1 is done with a tick, step 2 is current (${JSON.stringify(ind)})`);

    // ---- Step 2 ----
    const odo = await p.evaluate(() => { const o = document.getElementById('qm-odo'); return o && { hidden: o.getAttribute('aria-hidden'), digits: o.querySelectorAll('.qm-odo-col').length }; });
    check(!!odo && odo.hidden === 'true' && odo.digits === 4, `${tag}: big rolling amount with 4 digit columns, hidden from screen readers (${JSON.stringify(odo)})`);
    check((await p.getAttribute('#qm-budget-slider', 'aria-valuetext') || '').includes('4,000'), `${tag}: slider says the amount in RM`);
    await p.click('#qm-step-2 [data-act="qm-budget-step"][data-arg="100"]');
    check(await p.inputValue('#qm-budget-slider') === '4100', `${tag}: + adds RM100`);
    check((await p.textContent('#qm-budget-val')).includes('4,100'), `${tag}: the amount text follows (+)`);
    await p.click('#qm-step-2 [data-act="qm-budget-step"][data-arg="-100"]');
    check(await p.inputValue('#qm-budget-slider') === '4000', `${tag}: - takes off RM100`);
    const chips = await p.$$eval('#qm-step-2 .qm-chip', (els) => els.map((e) => e.textContent.trim()));
    check(chips.join() === 'RM2k,RM3k,RM4k,RM5k,RM7k+', `${tag}: preset chips (${chips.join()})`);
    check((await pressed(p, '#qm-step-2 .qm-chip')).join() === 'false,false,true,false,false', `${tag}: RM4k chip is pressed at the default`);
    await p.click('#qm-step-2 .qm-chip[data-arg="7000"]');
    check(await p.inputValue('#qm-budget-slider') === '7000', `${tag}: RM7k+ sets RM7,000`);
    check((await pressed(p, '#qm-step-2 .qm-chip')).join() === 'false,false,false,false,true', `${tag}: only the RM7k+ chip is pressed`);
    const sizes = await p.$$eval('#qm-step-2 .qm-pm, #qm-step-2 .qm-chip', (els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    check(sizes.every((h) => h >= 44), `${tag}: -/+ and chips are at least 44px (${sizes.join()})`);
    await p.mouse.move(0, 0); await p.waitForTimeout(400); // let the chip's colour transition finish before axe reads it
    a = await axeOn(p); check(a.length === 0, `${tag}: axe step 2 (${a.join(', ')})`);

    await p.click('#qm-step-2 [data-act="qm-prev"]'); await p.waitForTimeout(500);
    check(await shown(p) === 'qm-step-1', `${tag}: Kembali goes back to step 1`);
    check((await pressed(p, '#qm-cat-cards .qm-cat-card[data-arg="CS"]'))[0] === 'true', `${tag}: the picked course stays pressed`);
    await p.click('#qm-cat-cards .qm-cat-card[data-arg="CS"]'); await p.waitForTimeout(800);
    check(await p.inputValue('#qm-budget-slider') === '7000', `${tag}: the budget is kept`);
    await p.click('#qm-step-2 [data-act="qm-next"]'); await p.waitForTimeout(500);

    // ---- Step 3 ----
    const prios = await p.$$eval('#qm-step-3 .qm-prio-card', (els) => els.map((e) => ({ arg: e.getAttribute('data-arg'), icon: !!e.querySelector('svg.qm-ico'), name: e.querySelector('.qm-cat-name').textContent.trim(), hint: !!e.querySelector('.qm-cat-hint'), p: e.getAttribute('aria-pressed') })));
    check(prios.map((x) => x.arg + ':' + x.name).join() === 'performance:Prestasi Maksimum,balanced:Seimbang', `${tag}: two priority cards (${JSON.stringify(prios)})`);
    check(prios.every((x) => x.icon && x.hint && x.p === 'false'), `${tag}: priority cards have an icon and a line, unpressed`);
    a = await axeOn(p); check(a.length === 0, `${tag}: axe step 3 (${a.join(', ')})`);

    await p.click('#qm-step-3 .qm-prio-card[data-arg="balanced"]'); await p.waitForTimeout(1500);
    check(await shown(p) === 'qm-results', `${tag}: one tap runs the match`);
    const res = await p.evaluate(() => ({
      cards: document.querySelectorAll('#qm-results-grid .laptop-card').length,
      meters: [...document.querySelectorAll('#qm-results-grid .laptop-card .qm-meter')].map((m) => ({ label: m.querySelector('[role="img"]').getAttribute('aria-label'), tier: m.className })),
      pills: document.querySelectorAll('#qm-results-grid .score-pill').length,
      summary: [...document.querySelectorAll('#qm-summary .qm-summary-chip')].map((e) => e.textContent.trim()),
      allDone: [1, 2, 3].every((i) => document.getElementById('step-' + i + '-ind').classList.contains('done')),
    }));
    check(res.cards === 3 && res.meters.length === 3, `${tag}: three review cards, each with a meter (${res.cards}/${res.meters.length})`);
    check(res.meters.every((m) => /Skor \d+ daripada 100/.test(m.label) && /qm-meter-(strong|partial|weak)/.test(m.tier)), `${tag}: meters say the score and carry a tier (${JSON.stringify(res.meters)})`);
    check(res.pills === 0, `${tag}: meters replace the score pill`);
    check(res.summary.length === 3 && res.summary[0] === 'Sains Komputer' && res.summary[1].includes('7,000') && res.summary[2] === 'Seimbang', `${tag}: summary of the three answers (${res.summary.join(' | ')})`);
    check(res.allDone, `${tag}: all three steps are done on the results`);
    a = await axeOn(p); check(a.length === 0, `${tag}: axe results (${a.join(', ')})`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: no sideways scroll on results`);

    await p.click('#qm-results [data-act="qm-reset"]'); await p.waitForTimeout(500);
    check(await shown(p) === 'qm-step-1', `${tag}: Mula Semula goes back to step 1`);
    check((await pressed(p, '#view-quickmatch .qm-cat-card, #view-quickmatch .qm-prio-card')).every((x) => x === 'false'), `${tag}: Mula Semula clears every pick`);
    check(await p.inputValue('#qm-budget-slider') === '4000' && (await p.textContent('#qm-budget-val')).includes('4,000'), `${tag}: Mula Semula resets the budget`);
    check(errors.length === 0, `${tag}: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // ---- Too little RAM or storage is never "Sesuai" (share-quickmatch, Q3) ----
  {
    const { ctx, p, errors } = await load(browser, { reduced: true });
    const run = (rows) => p.evaluate((list) => {
      const base = { courseCategory: 'CS', laptopBrand: 'Uji', cpu: 'Intel i5', gpu: 'RTX 3050', priceRm: 3000 };
      app.state.allSubmissions = list.map((x, i) => ({ ...base, id: 'low-' + i, ...x }));
      app.state.qmData = { category: 'CS', budget: 4000, priority: 'performance' };
      app.calculateQuickMatch();
      return { heading: document.getElementById('qm-results-heading').textContent, formula: document.getElementById('qm-formula-body').textContent,
        cards: [...document.querySelectorAll('#qm-results-grid .laptop-card')].map((c) => [c.querySelector('.laptop-model').textContent, c.querySelector('.qm-meter-label').textContent, c.querySelector('.qm-meter').className.split('qm-meter-')[1], c.querySelector('[role="img"]').getAttribute('aria-label')].join('|')) };
    }, rows);
    const min = await p.evaluate(() => SEED_DATA.courseRequirements.CS);
    const ok = { ramGb: min.minRamGb, storageGb: min.minStorageGb || 256 };
    const r = await run([{ laptopModel: 'Cukup', ...ok }, { laptopModel: 'RAM kurang', ...ok, ramGb: 4 }, { laptopModel: 'Storan kurang', ...ok, storageGb: 128 }]);
    check(r.cards[0] === 'Cukup|Sesuai100/100|strong|Skor 100 daripada 100, Sesuai', `enough RAM and storage stays "Sesuai" (${r.cards[0]})`);
    check(r.cards.includes('RAM kurang|Sebahagian sesuai70/100|partial|Skor 70 daripada 100, Sebahagian sesuai'), `too little RAM is "Sebahagian sesuai", same score (${r.cards.join(' ; ')})`);
    check(r.cards.includes('Storan kurang|Sebahagian sesuai80/100|partial|Skor 80 daripada 100, Sebahagian sesuai'), 'too little storage is "Sebahagian sesuai", same score');
    check(/Sebahagian sesuai/.test(r.formula), 'the score rules say so');
    const low = await run([{ laptopModel: 'A', ...ok, ramGb: 4 }, { laptopModel: 'B', ...ok, ramGb: 4 }, { laptopModel: 'C', ...ok, ramGb: 4 }]);
    check(low.heading.startsWith('Padanan Paling Hampir'), `no laptop is enough: the heading does not say "Terbaik" (${low.heading})`);
    check(errors.length === 0, `low specs: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // ---- Reduced motion: no waiting, no slide ----
  {
    const { ctx, p, errors } = await load(browser, { reduced: true });
    await p.click('#qm-cat-cards .qm-cat-card[data-arg="CS"]');
    check(await shown(p) === 'qm-step-2', 'reduced motion: picking a course moves on at once');
    const anims = await p.evaluate(() => document.getAnimations().filter((x) => x.effect && x.effect.target && x.effect.target.closest && x.effect.target.closest('#view-quickmatch'))
      .map((x) => x.effect.getKeyframes().map((k) => Object.keys(k).filter((n) => !['offset', 'easing', 'composite', 'computedOffset'].includes(n)).join('+')).join('/')));
    // Colour transitions are not motion; nothing may move, scale or resize.
    check(anims.every((s) => !s.split(/[+/]/).some((n) => ['transform', 'translate', 'scale', 'rotate', 'height', 'width', 'top', 'left'].includes(n))), `reduced motion: nothing moves or resizes (${anims.join(', ')})`);
    check(anims.some((s) => /opacity/.test(s)), 'reduced motion: the new step still fades in');
    check(errors.length === 0, `reduced motion: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
