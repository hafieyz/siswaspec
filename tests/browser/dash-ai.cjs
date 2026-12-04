// Dashboard AI spec, PR B: the Dashboard is where the AI answers. The advisor
// is mocked as in motion-chat.cjs.
const { chromium } = require('playwright');
const { L, tool, say, run, page, check } = require('./motion-chat.cjs');
const failures = [];
const ok = (cond, what) => { if (!cond) failures.push(what); check(cond, what); };
const settle = async (t) => {
  await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 5000 }).catch(() => {});
  await t.p.waitForTimeout(150);
};
const askBox = async (t, text) => {
  await t.p.fill('#hero-input', text);
  await t.p.press('#hero-input', 'Enter');
  await t.p.waitForTimeout(50);
  await settle(t);
};
const shown = (t, sel) => t.p.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && !e.closest('.hidden'); }, sel);
const cards3 = () => tool('c1', 'show_laptops', { listings: [L('1'), L('2'), L('3')], pricesAsOf: '2026-12-01', category: 'Engineering', budgetRm: 3000 });

(async () => {
  const browser = await chromium.launch();

  // ---- Task 5: answer area and the single input
  {
    const t = await page(browser, { bodies: [run(say('Jawapan pertama.')), run(cards3(), say('Ini tiga pilihan.'))] });
    ok(!(await t.p.$('#ai-panel')), 'no chat panel');
    ok(!(await t.p.$('#ai-fab')), 'no floating chat button');
    ok(!(await shown(t, '#ai-answer')), 'answer area hidden before asking');
    await askBox(t, 'Saya pelajar Kejuruteraan.');
    ok(await shown(t, '#ai-answer'), 'answer area shows after asking');
    const pos = await t.p.evaluate(() => {
      const y = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top + scrollY : -1; };
      return { hero: y('#hero-ask'), ans: y('#ai-answer'), stats: y('.stat-card') };
    });
    ok(pos.ans > pos.hero && pos.stats > pos.ans, 'answer sits between the hero box and the stats ' + JSON.stringify(pos));
    ok((await t.p.textContent('#ai-question').catch(() => '')).trim() === 'Saya pelajar Kejuruteraan.', 'question line shows what was asked');
    ok(/Jawapan pertama\./.test(await t.p.textContent('#ai-log').catch(() => '')), 'reply text in the answer area');
    ok(await t.p.getAttribute('#hero-input', 'placeholder') === 'Tanya susulan…', 'placeholder becomes "Tanya susulan…"');
    ok(!(await shown(t, '#ai-history-toggle')), 'no "Sebelum ini" with one turn');
    await askBox(t, 'Bajet RM3000.');
    ok((await t.p.textContent('#ai-question')).trim() === 'Bajet RM3000.', 'only the latest question shows');
    ok(!/Jawapan pertama/.test(await t.p.textContent('#ai-log')), 'the earlier reply is not in the latest turn');
    ok((await t.p.textContent('#ai-history-toggle').catch(() => '')).trim() === 'Sebelum ini (1)', '"Sebelum ini (1)"');
    await t.p.click('#ai-history-toggle').catch(() => {});
    ok(await shown(t, '#ai-history') && /Jawapan pertama/.test(await t.p.textContent('#ai-history')), 'history expands to the earlier turn');
    ok(await t.p.getAttribute('#ai-history-toggle', 'aria-expanded') === 'true', 'history toggle aria-expanded=true');
    const tops = await t.p.$$eval('#ai-log .ai-card', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    ok(tops.length === 3 && tops.every((y) => y === tops[0]), 'desktop: three cards in one row ' + JSON.stringify(tops));
    await t.p.setViewportSize({ width: 360, height: 800 }); await t.p.waitForTimeout(200);
    const ptops = await t.p.$$eval('#ai-log .ai-card', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    ok(ptops.length === 3 && ptops[1] > ptops[0] && ptops[2] > ptops[1], 'phone: cards stacked ' + JSON.stringify(ptops));
    await t.p.setViewportSize({ width: 1366, height: 800 }); await t.p.waitForTimeout(100);
    await t.p.click('#ai-answer [data-act="ai-new"]').catch(() => {});
    await t.p.waitForTimeout(100);
    ok(!(await shown(t, '#ai-answer')), '"Mula semula" hides the answer area');
    ok(await t.p.evaluate(() => { const s = JSON.parse(sessionStorage.getItem('siswaSpecs_aiChat') || '{}'); return Array.isArray(s.items) && s.items.length === 0; }), '"Mula semula" clears the stored conversation');
    ok(await t.p.getAttribute('#hero-input', 'placeholder') === 'Cth: Senibina, bajet RM3500', 'placeholder back to the example');
    ok(t.errors.length === 0, 'no page errors ' + t.errors.join(' | '));
    await t.ctx.close();
  }
  // Review Focus 1: a conversation saved by the old panel.
  {
    const t = await page(browser);
    await t.ctx.addInitScript(() => sessionStorage.setItem('siswaSpecs_aiChat', JSON.stringify({ threadId: 't1', items: [
      { kind: 'assistant', greeting: true, text: 'Hai! Beritahu saya kursus anda dan bajet (RM), saya cadangkan laptop yang sesuai.' },
      { kind: 'user', text: 'A' }, { kind: 'assistant', text: 'B' }] })));
    await t.p.reload(); await t.p.waitForTimeout(600);
    ok(await shown(t, '#ai-answer') && (await t.p.textContent('#ai-question')).trim() === 'A', 'old conversation: latest question shows');
    ok(/B/.test(await t.p.textContent('#ai-log')), 'old conversation: reply shows');
    ok(!/Hai!/.test(await t.p.textContent('#ai-answer')), 'old greeting never shows');
    ok(!(await shown(t, '#ai-history-toggle')), 'old greeting is not counted as a turn');
    await t.ctx.close();
  }
  // Review Focus 2: submitting while an answer streams.
  {
    const t = await page(browser);
    let calls = 0;
    await t.ctx.route(/railway\.app\/agent/, async (r) => {
      calls++;
      await new Promise((res) => setTimeout(res, 1500));
      r.fulfill({ status: 200, contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*' }, body: run(say('Lambat.')) });
    });
    await t.p.fill('#hero-input', 'Soalan satu'); await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(200);
    await t.p.fill('#hero-input', 'lagi'); await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(200);
    ok(calls === 1, 'a second submit while streaming starts no second run (' + calls + ')');
    ok(await t.p.inputValue('#hero-input') === 'lagi', 'the text typed meanwhile stays in the box');
    await settle(t);
    await t.ctx.close();
  }

  // @@TASK6@@

  await browser.close();
  if (failures.length) { console.log(failures.length + ' failure(s)'); process.exit(1); }
  console.log('all ok');
})();
