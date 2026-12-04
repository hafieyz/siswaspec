// Motion round PR 2 (docs/specs/motion-round.md, part A): motion foundation,
// follow-up chips, the thinking orb and the chat input's busy glow.
// The advisor is mocked: each /agent call gets the next scripted SSE body.
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const sse = (...evts) => evts.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('');
const L = (id, extra = {}) => ({ id, name: 'Laptop ' + id, priceRm: 2999, url: 'https://shopee.com.my/x-i.1.' + id,
  specs: { ramGb: 16, storageGb: 512, cpu: 'Core i5', gpu: null, os: 'windows' }, overBudget: false, ...extra });
const tool = (id, name, args) => [
  { type: 'TOOL_CALL_START', toolCallId: id, toolCallName: name },
  { type: 'TOOL_CALL_ARGS', toolCallId: id, delta: JSON.stringify(args) },
  { type: 'TOOL_CALL_END', toolCallId: id }];
const say = (t) => [
  { type: 'TEXT_MESSAGE_START', messageId: 'm' + t.length, role: 'assistant' },
  { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm' + t.length, delta: t },
  { type: 'TEXT_MESSAGE_END', messageId: 'm' + t.length }];
const run = (...parts) => sse({ type: 'RUN_STARTED' }, ...parts.flat(), { type: 'RUN_FINISHED' });

async function page(browser, { width = 1366, bodies = [], reduced = false, storage = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const sent = { events: [], agent: [] };
  const queue = [...bodies];
  await ctx.route(/railway\.app/, async (r) => {
    const url = r.request().url();
    const cors = { 'access-control-allow-origin': '*' };
    if (url.endsWith('/health')) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' });
    if (url.endsWith('/event')) { sent.events.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 204 }); }
    if (url.endsWith('/agent')) {
      sent.agent.push(JSON.parse(r.request().postData()));
      return r.fulfill({ status: 200, contentType: 'text/event-stream', headers: cors, body: queue.shift() || run(say('Okay.')) });
    }
    return r.abort();
  });
  await ctx.route(/shopee|susercontent/, (r) => r.abort());
  if (storage) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(SITE + '/index.html');
  await p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 5000 }).catch(() => {});
  return { ctx, p, sent, errors };
}

async function askAndWait(t, text) {
  await t.p.evaluate((q) => advisor.ask(q), text);
  await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 5000 }).catch(() => {});
  await t.p.waitForTimeout(150);
}
const chipLabels = (t) => t.p.$$eval('.ai-followups .ai-chip', (els) => els.map((e) => e.textContent.trim()));

module.exports = { sse, L, tool, say, run, page, askAndWait, chipLabels, check };

(async () => {
  if (require.main !== module) return;
  const browser = await chromium.launch();

  // ---- Task 3: motion foundation
  {
    const t = await page(browser);
    check(await t.p.evaluate(() => typeof Motion !== 'undefined' && typeof Motion.reduced === 'function'), 'Motion.reduced exists');
    check(await t.p.evaluate(() => typeof Motion !== 'undefined' && Motion.reduced() === false) === true, 'Motion.reduced() is false normally');
    check(await t.p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--motion-base').trim()) === '300ms',
      '--motion-base token is 300ms');
    await t.ctx.close();
    const r = await page(browser, { reduced: true });
    check(await r.p.evaluate(() => typeof Motion !== 'undefined' && Motion.reduced()) === true, 'Motion.reduced() is true under reduce');
    await r.ctx.close();
  }


  // ---- Task 4: follow-up chips
  {
    const cards = (ls) => tool('c1', 'show_laptops', { listings: ls, pricesAsOf: '2026-07-30', category: 'Engineering', budgetRm: 3000 });
    const t = await page(browser, { bodies: [
      run(tool('a1', 'ask_for', { need: 'budget' }), say('Berapa bajet anda?')),
      run(tool('a2', 'ask_for', { need: 'both' }), say('Apa kursus dan bajet anda?')),
      run(cards([L('1'), L('2'), L('3')]), say('Ini tiga pilihan.')),
      run(cards([L('4'), L('5', { overBudget: true })]), say('Bajet ketat.')),
      run(cards([L('6')]), say('Satu sahaja.')),
      run(say('Hai.')),
    ] });
    await askAndWait(t, 'Saya pelajar Senibina.');
    check(JSON.stringify(await chipLabels(t)) === JSON.stringify(['Bawah RM2500', 'RM3500', 'RM5000']), 'ask_for budget shows the budget chips');
    await askAndWait(t, 'hai');
    check(JSON.stringify(await chipLabels(t)) === JSON.stringify(['Kejuruteraan', 'Sains Komputer', 'Senibina']), 'ask_for both shows the course chips');
    await askAndWait(t, 'Kejuruteraan RM3000');
    check(JSON.stringify(await chipLabels(t)) === JSON.stringify(['Bandingkan 3 ini', 'Ada lebih murah?', 'Yang lebih ringan?']), 'laptop cards show the three card chips');
    await askAndWait(t, 'lagi');
    const two = await chipLabels(t);
    check(two.includes('Bandingkan 2 ini') && !two.includes('Ada lebih murah?'), 'an over-budget card hides "Ada lebih murah?" ' + JSON.stringify(two));
    await askAndWait(t, 'satu');
    check(!(await chipLabels(t)).some((l) => l.startsWith('Bandingkan')), 'one laptop: no Bandingkan chip');
    await askAndWait(t, 'hai lagi');
    check((await chipLabels(t)).length === 0, 'a plain reply has no chips');
    await t.ctx.close();
  }
  {
    // Tapping a message chip sends its prompt, counts, and clears the chips.
    const t = await page(browser, { bodies: [run(tool('a1', 'ask_for', { need: 'budget' }), say('Berapa bajet?')), run(say('Baik.'))] });
    await askAndWait(t, 'Senibina');
    await t.p.click('.ai-followups .ai-chip:has-text("RM3500")');
    const cleared = await t.p.evaluate(() => !document.querySelector('.ai-followups'));
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 5000 }).catch(() => {});
    await t.p.waitForTimeout(200);
    const last = t.sent.agent[1] && t.sent.agent[1].messages.filter((m) => m.role === 'user').pop();
    check(last && last.content === 'Bajet saya RM3500.', 'chip sends its prompt: ' + JSON.stringify(last));
    check(t.sent.events.some((e) => e.name === 'followup_chip_click'), 'chip tap sends followup_chip_click');
    check(cleared, 'chips clear as soon as one is tapped');
    await t.ctx.close();
  }
  {
    // "Bandingkan 3 ini" replaces Bandingkan, sends nothing, and Batal restores it exactly.
    const seed = await (async () => { const t = await page(browser); const id = await t.p.evaluate(() => SEED_DATA.laptopSubmissions[0].id); await t.ctx.close(); return id; })();
    const t = await page(browser, { storage: { siswaSpecs_compare: JSON.stringify([seed]) },
      bodies: [run(tool('c1', 'show_laptops', { listings: [L('1'), L('2'), L('3')] }), say('Ini dia.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.click('.ai-followups .ai-chip:has-text("Bandingkan 3 ini")');
    await t.p.waitForTimeout(600);
    const st = await t.p.evaluate(() => ({ tab: app.state.activeTab, list: app.state.compareList.slice(), toast: document.getElementById('toast').textContent }));
    check(st.tab === 'compare', 'Bandingkan chip switches to the compare tab (' + st.tab + ')');
    check(st.list.length === 3 && st.list.every((id) => id.startsWith('shopee:')), 'compare now holds the 3 shown laptops ' + JSON.stringify(st.list));
    check(t.sent.agent.length === 1, 'Bandingkan chip sends no message to the AI');
    check(st.toast.startsWith('Bandingkan kini menunjukkan 3 laptop ini'), 'replace toast text: ' + JSON.stringify(st.toast));
    check(t.sent.events.some((e) => e.name === 'followup_chip_click'), 'Bandingkan chip is counted too');
    await t.p.click('#toast .toast-action');
    await t.p.waitForTimeout(200);
    check(JSON.stringify(await t.p.evaluate(() => app.state.compareList)) === JSON.stringify([seed]), 'Batal restores the previous compare list exactly');
    await t.ctx.close();
  }
  {
    // Empty Bandingkan: filled without an undo toast.
    const t = await page(browser, { bodies: [run(tool('c1', 'show_laptops', { listings: [L('1'), L('2'), L('3')] }), say('Ini dia.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.click('.ai-followups .ai-chip:has-text("Bandingkan 3 ini")');
    await t.p.waitForTimeout(300);
    check(await t.p.evaluate(() => app.state.compareList.length) === 3 && !(await t.p.$('#toast .toast-action')), 'empty Bandingkan: filled, no Batal');
    await t.ctx.close();
  }
  {
    // Chips never go stale: error, new chat, retry, reload.
    const ask = run(tool('a1', 'ask_for', { need: 'budget' }), say('Berapa bajet?'));
    const t = await page(browser, { bodies: [ask, sse({ type: 'RUN_STARTED' }, { type: 'RUN_ERROR', code: 'error', message: 'x' }), ask, ask] });
    await askAndWait(t, 'Senibina');
    await t.p.fill('#ai-input', 'satu lagi');
    await t.p.evaluate(() => advisor.send());
    await t.p.waitForTimeout(400);
    check(!(await t.p.$('.ai-followups')), 'no chips after a RUN_ERROR');
    await t.p.click('[data-act="ai-retry"]');
    await t.p.waitForTimeout(400);
    check(!!(await t.p.$('.ai-followups')), 'retry that succeeds shows fresh chips');
    await t.p.evaluate(() => advisor.retry());
    check(!(await t.p.$('.ai-followups')), 'retry clears the old chips straight away');
    await t.p.waitForTimeout(400);
    await t.p.reload();
    await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 5000 }).catch(() => {});
    await t.p.evaluate(() => advisor.openPanel());
    await t.p.waitForTimeout(200);
    check(await t.p.evaluate(() => advisor.state.items.some((it) => it.kind === 'user')) && !(await t.p.$('.ai-followups')), 'a restored chat shows no chips');
    await t.p.click('[data-act="ai-new"]');
    check(!(await t.p.$('.ai-followups')), 'new chat has no chips');
    check(t.errors.length === 0, 'no page errors ' + JSON.stringify(t.errors));
    await t.ctx.close();
  }

  {
    // Phone: Batal must be pressable above the bottom bar and the compare bar.
    const seed = 'seed-x';
    const t = await page(browser, { width: 360, storage: { siswaSpecs_compare: JSON.stringify([]) },
      bodies: [run(tool('c1', 'show_laptops', { listings: [L('1'), L('2')] }), say('Ini dia.')), run(tool('c2', 'show_laptops', { listings: [L('7'), L('8'), L('9')] }), say('Lagi.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.click('.ai-followups .ai-chip:has-text("Bandingkan 2 ini")');
    await t.p.waitForTimeout(300);
    await askAndWait(t, 'lagi');
    await t.p.click('.ai-followups .ai-chip:has-text("Bandingkan 3 ini")');
    await t.p.waitForTimeout(400);
    let ok = true;
    try { await t.p.click('#toast .toast-action', { timeout: 2000 }); } catch (e) { ok = false; }
    await t.p.waitForTimeout(200);
    check(ok && JSON.stringify(await t.p.evaluate(() => app.state.compareList)) === JSON.stringify(['shopee:1', 'shopee:2']),
      'phone: Batal is pressable over the bars and restores the list');
    await t.ctx.close();
  }

  // @@TASK4@@
  // @@TASK5@@

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
