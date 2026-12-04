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

  // @@TASK4@@
  // @@TASK5@@

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
