// Motion round PR 2 (docs/specs/motion-round.md, part A): motion foundation,
// follow-up chips, the thinking orb and the busy glow, driven through the
// Dashboard's hero box (Dashboard AI spec: there is no chat panel).
// The advisor is mocked: each /agent call gets the next scripted SSE body.
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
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

async function page(browser, { width = 1366, bodies = [], reduced = false, storage = null, before = null, submissions, path = '/index.html', scale = 1, context = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: scale, reducedMotion: reduced ? 'reduce' : 'no-preference', ...context });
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
  await ctx.route(/shopee\.com|susercontent/, (r) => r.abort());
  if (storage) await ctx.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  await serveFixtureApi(ctx, submissions === undefined ? {} : { submissions }); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  // 15s, not 5s: on a slow CI runner the page can take several seconds to
  // load (the load event at +3.4s), and a 5s budget failed this whole group
  // of files at random. Other files use Playwright's 30s default.
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  if (before) await before(p); // e.g. p.clock.install() before any script runs
  await p.goto(SITE + path);
  await p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 15000 }).catch(() => {});
  return { ctx, p, sent, errors };
}

async function askAndWait(t, text) {
  await t.p.evaluate(() => { if (app.state.activeTab !== 'dashboard') app.switchTab('dashboard'); });
  await t.p.fill('#hero-input', text);
  await t.p.press('#hero-input', 'Enter');
  await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 15000 }).catch(() => {});
  // The switch to the Compact hero (~650ms) moves everything in the box; a
  // click before it settles lands on the wrong spot.
  await t.p.waitForFunction(() => { const h = document.getElementById('hero'); return !h || (!/is-leaving|is-moving|is-entering/.test(h.className)
    && h.getAnimations({ subtree: true }).every((x) => x.playState !== 'running' || x.effect.getTiming().iterations === Infinity)); }, null, { timeout: 3000 }).catch(() => {});
  await t.p.waitForTimeout(150);
}
const chipLabels = (t) => t.p.$$eval('.ai-followups .ai-chip', (els) => els.map((e) => e.textContent.trim()));

// Notes what is on a mascot's canvas at the very moment it is shown, before the
// screen gets it: painted pixels, and whether it is drawn at its shown size.
// Call it before the page loads, then read window.__shown.
const noteShown = (p) => p.addInitScript(() => {
  window.__shown = [];
  new MutationObserver((all) => {
    for (const { target: c } of all) {
      if (c.tagName !== 'CANVAS' || c.hidden) continue;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let ink = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) ink++;
      window.__shown.push({ ink, px: c.width, css: c.clientWidth });
    }
  }).observe(document, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
});
// It was shown this many times, each time already drawn and sharp.
const neverBlank = async (p, times) => {
  const shown = await p.evaluate(() => ({ dpr: devicePixelRatio, all: window.__shown }));
  return [shown.all.length === times && shown.all.every((x) => x.ink > x.px * x.px * 0.2 && x.px === Math.round(x.css * shown.dpr)), JSON.stringify(shown.all)];
};

module.exports = { sse, L, tool, say, run, page, askAndWait, chipLabels, noteShown, neverBlank, check, failures };

// The toast showing now, whichever shows it: Sonner (the toaster island) or
// the fallback #toast, used until the island has mounted (toaster.cjs).
const TOAST_NOW = () => {
  const s = document.querySelector('[data-sonner-toast][data-front="true"]:not([data-removed="true"])');
  if (s) { const b = s.querySelector('[data-button]'); return { show: true, text: s.querySelector('[data-title]').textContent.trim(), btn: b && b.textContent }; }
  const e = document.getElementById('toast'); const b = e.querySelector('.toast-action');
  return { show: e.classList.contains('show'), text: e.firstChild ? e.firstChild.textContent.trim() : '', btn: b && b.textContent };
};
const TOAST_ACTION = ':is([data-sonner-toast][data-front="true"]:not([data-removed="true"]) [data-button], #toast.show .toast-action)';

(async () => {
  if (require.main !== module) return;
  const browser = await chromium.launch();

  // ---- Task 3: motion foundation
  {
    const t = await page(browser);
    check(await t.p.evaluate(() => typeof Motion !== 'undefined' && typeof Motion.reduced === 'function'), 'Motion.reduced exists');
    check(await t.p.evaluate(() => typeof Motion !== 'undefined' && Motion.reduced() === false) === true, 'Motion.reduced() is false normally');
    // Compared as a duration: the minified stylesheet writes 300ms as .3s.
    const base = await t.p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--motion-base').trim());
    const ms = (d) => (d.endsWith('ms') ? parseFloat(d) : parseFloat(d) * 1000);
    check(ms(base) === 300, `--motion-base token is 300ms (${base})`);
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
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 15000 }).catch(() => {});
    await t.p.waitForTimeout(200);
    const last = t.sent.agent[1] && t.sent.agent[1].messages.filter((m) => m.role === 'user').pop();
    check(last && last.content === 'Bajet saya RM3500.', 'chip sends its prompt: ' + JSON.stringify(last));
    check(t.sent.events.some((e) => e.name === 'followup_chip_click'), 'chip tap sends followup_chip_click');
    check(cleared, 'chips clear as soon as one is tapped');
    await t.ctx.close();
  }
  {
    // "Bandingkan 3 ini" asks Tanya and leaves Bandingkan alone; what follows
    // is chat-compare.cjs's (docs/specs/compare-in-chat.md).
    const seed = FIXTURE.submissions[0].id;
    const t = await page(browser, { storage: { siswaSpecs_compare: JSON.stringify([seed]) },
      bodies: [run(tool('c1', 'show_laptops', { listings: [L('1'), L('2'), L('3')] }), say('Ini dia.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.click('.ai-followups .ai-chip:has-text("Bandingkan 3 ini")');
    await t.p.waitForTimeout(600);
    const st = await t.p.evaluate(() => ({ tab: app.state.activeTab, list: app.state.compareList.slice() }));
    check(st.tab === 'dashboard' && JSON.stringify(st.list) === JSON.stringify([seed]), 'Bandingkan chip stays in the chat and leaves the list alone ' + JSON.stringify(st));
    check(t.sent.agent.length === 2 && t.sent.agent[1].messages.at(-1).content === 'Bandingkan 3 laptop ini.', 'Bandingkan chip asks Tanya');
    check(t.sent.events.some((e) => e.name === 'followup_chip_click'), 'Bandingkan chip is counted too');
    await t.ctx.close();
  }
  {
    // Empty Bandingkan: filled without an undo toast.
    const t = await page(browser, { bodies: [run(tool('c1', 'show_laptops', { listings: [L('1'), L('2'), L('3')] }), say('Ini dia.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.evaluate(() => { app.replaceCompareWithListings(advisor.state.items.filter((i) => i.kind === 'cards').pop().payload.listings); });
    await t.p.waitForTimeout(300);
    check(await t.p.evaluate(() => app.state.compareList.length) === 3 && !(await t.p.evaluate(TOAST_NOW)).btn, 'empty Bandingkan: filled, no Batal');
    await t.ctx.close();
  }
  {
    // Chips never go stale: error, new chat, retry, reload.
    const ask = run(tool('a1', 'ask_for', { need: 'budget' }), say('Berapa bajet?'));
    const t = await page(browser, { bodies: [ask, sse({ type: 'RUN_STARTED' }, { type: 'RUN_ERROR', code: 'error', message: 'x' }), ask, ask] });
    await askAndWait(t, 'Senibina');
    await t.p.evaluate(() => advisor.ask('satu lagi'));
    await t.p.waitForTimeout(400);
    check(!(await t.p.$('.ai-followups')), 'no chips after a RUN_ERROR');
    await t.p.click('[data-act="ai-retry"]');
    // Wait for the answer, not a fixed 400ms: on CI a mocked reply can take
    // seconds to come back through Playwright.
    await t.p.waitForSelector('.ai-followups', { timeout: 15000 }).catch(() => {});
    check(!!(await t.p.$('.ai-followups')), 'retry that succeeds shows fresh chips');
    // Look in the same task as retry(): a second round trip gives the mocked
    // reply time to arrive, and its own (fresh) chips read as stale ones.
    const kept = await t.p.evaluate(() => { advisor.retry(); return !!document.querySelector('.ai-followups'); });
    check(!kept, 'retry clears the old chips straight away');
    await t.p.waitForTimeout(400);
    await t.p.reload();
    await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 15000 }).catch(() => {});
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
    await t.p.evaluate(() => { app.replaceCompareWithListings(advisor.state.items.filter((i) => i.kind === 'cards').pop().payload.listings); });
    await t.p.waitForTimeout(300);
    await askAndWait(t, 'lagi');
    await t.p.evaluate(() => { app.replaceCompareWithListings(advisor.state.items.filter((i) => i.kind === 'cards').pop().payload.listings); });
    await t.p.waitForTimeout(400);
    let ok = true;
    try { await t.p.click(TOAST_ACTION, { timeout: 2000 }); } catch (e) { ok = false; }
    await t.p.waitForTimeout(200);
    check(ok && JSON.stringify(await t.p.evaluate(() => app.state.compareList)) === JSON.stringify(['shopee:1', 'shopee:2']),
      'phone: Batal is pressable over the bars and restores the list');
    await t.ctx.close();
  }

  // @@TASK4@@

  // ---- Task 5: thinking orb and the chat input's busy glow
  const orbState = (t) => t.p.evaluate(() => {
    const box = document.querySelector('#ai-status .ai-thinking');
    const orb = document.querySelector('#ai-status .ai-orb');
    return {
      label: box ? box.querySelector('.ai-thinking-label').textContent : null,
      shown: !!box && !box.classList.contains('hidden') && !document.getElementById('ai-status').classList.contains('hidden'),
      statusHidden: document.getElementById('ai-status').classList.contains('hidden'),
      working: document.getElementById('hero-ask').classList.contains('is-working'),
      orbHidden: orb ? orb.getAttribute('aria-hidden') === 'true' : null,
      anims: orb ? orb.getAnimations({ subtree: true }).length : -1,
    };
  });
  const drive = (t, evts) => t.p.evaluate((list) => {
    window.__ctx = window.__ctx || { text: null, args: {}, names: {}, finished: false };
    list.forEach((e) => advisor.handleEvent(e, window.__ctx));
  }, evts);
  for (const reduced of [false, true]) {
    const tag = reduced ? 'reduced: ' : '';
    const t = await page(browser, { reduced });
    await t.p.evaluate(() => { advisor.state.items.push({ kind: 'user', text: 'Kejuruteraan' }); advisor.renderLog(); advisor.setStatus('streaming'); });
    let st = await orbState(t);
    check(st.label === 'Sedang berfikir…' && st.shown, tag + 'orb starts with "Sedang berfikir…" ' + JSON.stringify(st));
    check(st.orbHidden === true, tag + 'the orb drawing is aria-hidden');
    check(st.working, tag + 'hero box is busy (is-working) while the AI works');
    // Wide screens show the mascot thinking there instead (chat-page.cjs).
    check(st.anims === 0 && await t.p.$eval('#ai-status .ai-orb', (e) => !e.getClientRects().length), tag + 'wide: the mascot is there, not the orb');
    await t.p.setViewportSize({ width: 390, height: 800 }); await t.p.waitForTimeout(100);
    st = await orbState(t);
    check(reduced ? st.anims === 0 : st.anims > 0, tag + (reduced ? 'orb is still' : 'orb animates') + ' (' + st.anims + ')');
    await t.p.setViewportSize({ width: 1366, height: 800 }); await t.p.waitForTimeout(100);
    await drive(t, [{ type: 'STEP_STARTED', stepName: 'search_laptops' }]);
    st = await orbState(t);
    check(st.label === 'Mencari laptop dalam bajet…', tag + 'STEP_STARTED search_laptops changes the label: ' + st.label);
    await drive(t, [{ type: 'STEP_STARTED', stepName: 'mystery' }]);
    check((await orbState(t)).label === 'Mencari laptop dalam bajet…', tag + 'an unknown step keeps the current label');
    await drive(t, [{ type: 'STEP_STARTED', stepName: 'compose' }]);
    check((await orbState(t)).label === 'Menyusun cadangan…', tag + 'compose label');
    await drive(t, [{ type: 'TEXT_MESSAGE_START', messageId: 'x', role: 'assistant' }, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'x', delta: 'Hai' }]);
    check(!(await orbState(t)).shown, tag + 'orb hides while reply text streams');
    await drive(t, [{ type: 'TEXT_MESSAGE_END', messageId: 'x' }]);
    check((await orbState(t)).shown, tag + 'orb comes back after the text if the run continues');
    await drive(t, [{ type: 'RUN_FINISHED' }]);
    st = await orbState(t);
    check(st.statusHidden && !st.working, tag + 'after RUN_FINISHED: no orb, no glow ' + JSON.stringify(st));
    await t.ctx.close();
  }
  {
    // A brand-new run starts from the generic label again (no stale step).
    const t = await page(browser);
    await t.p.evaluate(() => { advisor.state.items.push({ kind: 'user', text: 'Kejuruteraan' }); advisor.renderLog(); advisor.setStatus('streaming'); });
    await drive(t, [{ type: 'STEP_STARTED', stepName: 'search_laptops' }, { type: 'RUN_FINISHED' }]);
    await t.p.evaluate(() => advisor.setStatus('streaming'));
    check((await orbState(t)).label === 'Sedang berfikir…', 'a new run starts at "Sedang berfikir…"');
    await t.ctx.close();
  }
  {
    // Review Focus 1: the run fails after a step.
    const t = await page(browser, { bodies: [sse({ type: 'RUN_STARTED' }, { type: 'STEP_STARTED', stepName: 'search_laptops' }, { type: 'RUN_ERROR', code: 'error', message: 'x' }), run(say('Okay.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    const st = await orbState(t);
    check(!st.shown && !st.working, 'after RUN_ERROR mid-step: orb gone, glow off ' + JSON.stringify(st));
    check(!(await t.p.$('.ai-followups')), 'after RUN_ERROR mid-step: no chips');
    const retry = await t.p.$('[data-act="ai-retry"]');
    check(!!retry, 'after RUN_ERROR mid-step: Retry is offered');
    if (retry) { await retry.click(); await t.p.waitForTimeout(400); }
    check(t.sent.agent.length === 2, 'Retry sends a new request');
    await t.ctx.close();
  }

  // @@TASK5@@

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
