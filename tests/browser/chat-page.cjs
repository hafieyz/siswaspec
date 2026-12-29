// Chat page (docs/specs/hero-redesign.md, "Chat page", owner approved
// 2026-12-28):
// - from the first question the box fills the screen and the Ask box stays put;
// - "Sedang berfikir…" shows right under the question, the chips and then the
//   disclaimer right under the answer, and the empty room is below them;
// - wide screens: the mascot sits left of the newest answer (one mascot, moved
//   from the header) and a student icon right of each question; narrower, the
//   mascot is in the header and there is no icon;
// - "Tanya" is "Berhenti" while an answer is coming: it stops the answer, keeps
//   what was written and offers "Cuba lagi";
// - "Chat baharu" with a plus, outlined, lined up with the column;
// - the answer in full ink at 16px, prices never split, disclaimer 13px.
const { chromium } = require('playwright');
const { L, tool, say, page, askAndWait, chipLabels, check, failures } = require('./motion-chat.cjs');

const REPLY = 'Maaf, tiada laptop dalam bajet RM 3,000 yang cukup minimum untuk Kejuruteraan.';
// The advisor's stream, driven from the test: push events, end, see an abort.
const liveAgent = (p) => p.addInitScript(() => {
  const real = window.fetch; window.__agent = [];
  window.fetch = (url, opt) => {
    if (!/\/agent$/.test(String(url))) return real(url, opt);
    const a = { body: JSON.parse(opt.body), aborted: false };
    window.__agent.push(a);
    const stream = new ReadableStream({ start(c) { a.push = (evts) => { evts.forEach((e) => c.enqueue(new TextEncoder().encode('data: ' + JSON.stringify(e) + '\n\n'))); }; a.end = () => c.close();
      opt.signal.addEventListener('abort', () => { a.aborted = true; try { c.error(new DOMException('Aborted', 'AbortError')); } catch (_) { /* closed */ } }); } });
    return Promise.resolve(new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
  };
});
// Every question or answer that slides in: it is over before a test can look.
const slides = (p) => p.addInitScript(() => {
  const real = Element.prototype.animate; window.__slid = [];
  Element.prototype.animate = function (...a) { if (this.closest('#ai-log')) window.__slid.push(this.className); return real.apply(this, a); };
});
const push = (t, ...evts) => t.p.evaluate((e) => window.__agent[window.__agent.length - 1].push(e), evts.flat());
const finish = async (t, ...evts) => { await push(t, ...evts, { type: 'RUN_FINISHED' }); await t.p.waitForFunction(() => advisor.state.status !== 'streaming'); await t.p.waitForTimeout(150); };
// Still for 100 ms: on a busy machine a movement may not have started yet.
const calm = (t) => t.p.waitForFunction(() => {
  const h = document.getElementById('hero'), now = performance.now();
  const still = !/is-leaving|is-moving|is-entering/.test(h.className) && h.getAnimations({ subtree: true }).every((x) => x.playState !== 'running' || x.effect.getTiming().iterations === Infinity);
  window.__still = still ? window.__still || now : 0;
  return still && now - window.__still >= 100;
}, null, { timeout: 8000 }).catch(() => {});
const ask = async (t, q) => {
  await t.p.fill('#hero-input', q); await t.p.press('#hero-input', 'Enter');
  await t.p.waitForFunction((s) => [...document.querySelectorAll('.ai-question')].pop()?.innerText.includes(s), q);
  await t.p.waitForTimeout(300); await t.p.evaluate(() => { window.__still = 0; }); await calm(t);
};
// The bottom bar hides while the box has the cursor, and comes back a moment later.
const stopTyping = async (t) => { await t.p.evaluate(() => document.activeElement.blur()); await t.p.waitForFunction(() => !document.body.classList.contains('is-typing')); await t.p.waitForTimeout(150); await calm(t); };
const open = (b, opt = {}) => page(b, { width: 1280, ...opt, before: async (p) => { await p.setViewportSize({ width: opt.width || 1280, height: opt.height || 860 }); await liveAgent(p); await slides(p); } });
const START = [{ type: 'RUN_STARTED' }], TEXT = (s) => [{ type: 'TEXT_MESSAGE_START', messageId: 'a', role: 'assistant' }, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'a', delta: s }];

const look = (t) => t.p.evaluate(() => {
  const box = (s) => { const e = [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length).pop(); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, h: r.height }; };
  const send = document.querySelector('.hero-ask-send'), fresh = document.querySelector('[data-act="ai-new"]');
  return { hero: box('#hero'), head: box('.ai-answer-head'), log: box('#ai-log'), q: box('.ai-question'), wait: box('.ai-thinking'), reply: box('.ai-reply'), chips: box('.ai-followups'), note: box('.ai-disclaimer'), ask: box('#hero-ask'),
    pal: box('.ai-avatar'), pals: document.querySelectorAll('.ai-avatar').length, inTurn: !!([...document.querySelectorAll('.ai-turn')].pop() || document.createElement('i')).querySelector('.ai-avatar'), inHead: !!document.querySelector('.ai-answer-head .ai-avatar'),
    you: box('.ai-you'), title: box(".ai-answer-title"), fresh: box('.ai-new'), freshText: fresh.textContent.trim(), freshBorder: getComputedStyle(fresh).borderTopColor,
    send: send.textContent.trim(), type: send.type, vh: innerHeight, over: document.documentElement.scrollWidth > innerWidth };
});
const near = (a, b, d = 1.5) => Math.abs(a - b) <= d;

const parts = {
  // ---- Desktop: the first question, thinking, then the answer
  desktop: async (b) => {
    const t = await open(b);
    await ask(t, 'Saya pelajar Kejuruteraan, bajet RM3000.');
    let m = await look(t); const askTop = m.ask.t;
    check(m.wait && m.wait.t - m.q.b >= 0 && m.wait.t - m.q.b <= 32, `"Sedang berfikir…" is right under the question (${m.wait && Math.round(m.wait.t - m.q.b)}px)`);
    check(m.hero.b > m.vh - 48 && m.hero.b <= m.vh, `the box fills the screen from the first question (${Math.round(m.hero.b)} of ${m.vh})`);
    check(!m.note, 'no "AI boleh silap" before there is an answer');
    check(await t.p.$eval('#ai-status', (e) => getComputedStyle(e).borderTopWidth) === '0px', 'no line between the question and "Sedang berfikir…"');
    check(m.pals === 1 && m.inTurn && !m.inHead && m.pal.r <= m.log.l && m.pal.l >= m.hero.l, `one mascot, left of the answer (${JSON.stringify(m.pal)})`);
    check(Math.abs((m.pal.t + m.pal.b) / 2 - (m.wait.t + m.wait.b) / 2) < 20, 'the mascot is level with "Sedang berfikir…"');
    check(m.you && m.you.l >= m.q.r && m.you.r <= m.hero.r, 'the student icon is right of the question');
    check(await t.p.$eval('.ai-you', (e) => e.getAttribute('aria-hidden')) === 'true', 'the student icon is hidden from screen readers');
    check(near(m.title.l, m.log.l) && near(m.fresh.r, m.log.r), `the header lines up with the column (${Math.round(m.title.l)}/${Math.round(m.log.l)}, ${Math.round(m.fresh.r)}/${Math.round(m.log.r)})`);
    check(m.freshText === 'Chat baharu' && m.fresh.h >= 44 && !/rgba\(0, 0, 0, 0\)|transparent/.test(m.freshBorder), `"Chat baharu" is an outlined 44px button (${m.freshText}, ${m.freshBorder})`);
    check(m.send === 'Berhenti' && m.type === 'button', `"Tanya" is "Berhenti" while an answer is coming (${m.send}, ${m.type})`);
    await push(t, START, { type: 'STEP_STARTED', stepName: 'search_laptops' });
    await t.p.waitForTimeout(80);
    check(await t.p.textContent('.ai-thinking-label') === 'Mencari laptop dalam bajet…', 'the step still shows');

    const over = L('g1', { priceRm: 3999, overBudget: true });
    await finish(t, say(REPLY), tool('c', 'show_laptops', { listings: [over], budgetRm: 3000, category: 'Engineering', pricesAsOf: '2026-12-28' }), tool('p', 'show_peers', { scope: 'none', category: 'Engineering' }));
    await t.p.evaluate(() => scrollTo(0, 0)); await t.p.waitForTimeout(80);
    m = await look(t);
    check(near(m.ask.t, askTop, 32), `the Ask box does not jump when the answer comes (${Math.round(askTop)} → ${Math.round(m.ask.t)})`);
    check(m.send === 'Tanya' && m.type === 'submit', 'then it is "Tanya" again');
    const s = await t.p.evaluate(() => { const c = (q) => getComputedStyle(document.querySelector(q)); return { rc: c('.ai-reply').color, qc: c('.ai-question').color, rs: c('.ai-reply').fontSize, ns: c('.ai-disclaimer').fontSize,
      text: document.querySelector('.ai-reply').textContent, write: document.querySelector('.ai-peers-invite').getBoundingClientRect().left, log: document.getElementById('ai-log').getBoundingClientRect().left }; });
    check(s.rc === s.qc && s.rs === '16px', `the answer is in full ink at 16px (${s.rc}, ${s.rs})`);
    check(s.ns === '13px', `the disclaimer is 13px (${s.ns})`);
    check(/RM\u00a03,000/.test(s.text), 'a price stays on one line');
    check(near(s.write, s.log), `"Tulis pengalaman anda" lines up with the column (${s.write - s.log}px)`);

    // A follow-up with a short answer
    await ask(t, 'AutoCAD sahaja'); m = await look(t);
    check(m.q.t - m.head.b >= 0 && m.q.t - m.head.b < 24, `the new question is right under the header (${Math.round(m.q.t - m.head.b)}px)`);
    check(m.wait.t - m.q.b >= 0 && m.wait.t - m.q.b <= 32, `a follow-up thinks right under its question (${Math.round(m.wait.t - m.q.b)}px)`);
    check(m.pals === 1 && m.inTurn && m.pal.t > m.head.b - 20, 'the mascot moved to the newest answer');
    const y = await t.p.evaluate(() => scrollY);
    await finish(t, START, say('Baik, bajet itu cukup.'), tool('n', 'ask_for', { need: 'budget' })); m = await look(t);
    check(m.chips.t - m.reply.b >= 0 && m.chips.t - m.reply.b <= 32, `the chips are right under a short answer (${Math.round(m.chips.t - m.reply.b)}px)`);
    check(m.note.t - m.chips.b >= 0 && m.note.t - m.chips.b <= 32, `then the disclaimer (${Math.round(m.note.t - m.chips.b)}px)`);
    check(m.ask.t - m.note.b > 100 && near(await t.p.evaluate(() => scrollY), y, 2), 'the empty room is below them, and the page did not move');
    check((await t.p.$$('.ai-you')).length === 2, 'each question has its icon');

    // Chat baharu: the mascot goes home, and comes back with the next question
    await t.p.click('[data-act="ai-new"]'); await t.p.waitForTimeout(700);
    check(await t.p.evaluate(() => !!document.querySelector('.ai-answer-head .ai-avatar') && document.querySelectorAll('.ai-avatar').length === 1 && !document.querySelector('.ai-turn') && !document.getElementById('ai-answer').style.minHeight), '"Chat baharu" clears the chat and keeps the mascot');
    await t.p.click('text=Kembali ke perbualan'); await t.p.waitForTimeout(300); m = await look(t);
    check(m.inTurn && (await t.p.$$('.ai-turn')).length === 2, '"Kembali ke perbualan" brings the chat and the mascot back');
    await t.p.setViewportSize({ width: 800, height: 860 }); await t.p.waitForTimeout(200); m = await look(t);
    check(m.inHead && !m.inTurn && !m.you && !m.over, 'a narrower window: the mascot is in the header, no icon');
    await t.p.setViewportSize({ width: 1280, height: 860 }); await t.p.waitForTimeout(200); m = await look(t);
    check(m.inTurn && !m.inHead, 'wide again: back beside the answer');
    check(!t.errors.length, `no page errors ${t.errors}`);
    await t.ctx.close();
  },

  // ---- "Berhenti"
  stop: async (b) => {
    const t = await open(b, { width: 1280 });
    await t.p.fill('#hero-input', 'Bajet RM3000');
    // 300 ms between the two taps by the page's clock, which stands still
    // meanwhile: a busy machine once took 800 ms, and that is a real stop.
    await t.p.evaluate(() => { const real = Date.now, at = Date.now(); Date.now = () => at; window.__after = (ms) => { Date.now = () => at + ms; document.querySelector('.hero-ask-send').click(); Date.now = real; }; });
    await t.p.click('.hero-ask-send');
    await t.p.waitForFunction(() => document.querySelector('.hero-ask-send').type === 'button');
    await t.p.evaluate(() => window.__after(300));
    check(await t.p.evaluate(() => advisor.state.status) === 'streaming', 'a double tap on "Tanya" does not stop the answer');
    await push(t, START, TEXT('Maaf, tiada laptop dalam')); await t.p.waitForTimeout(700); await calm(t);
    await t.p.fill('#hero-input', 'soalan lain'); await t.p.press('#hero-input', 'Enter'); await t.p.waitForTimeout(80);
    check(await t.p.evaluate(() => advisor.state.status === 'streaming' && document.getElementById('hero-input').value === 'soalan lain'), 'Enter while an answer is coming keeps the text and the answer');
    await t.p.fill('#hero-input', '');
    await t.p.click('.hero-ask-send'); await t.p.waitForTimeout(150);
    let s = await t.p.evaluate(() => ({ st: advisor.state.status, ab: window.__agent[0].aborted, turn: document.querySelector('.ai-turn').innerText, note: !!document.querySelector('.ai-disclaimer').getClientRects().length, live: document.getElementById('ai-live').textContent,
      dock: JSON.parse(document.body.dataset.advisor).state, msgs: advisor.messages().map((m) => m.role) }));
    check(s.st === 'ready' && s.ab, `"Berhenti" stops the answer and the request (${s.st}, ${s.ab})`);
    check(/Maaf, tiada laptop dalam/.test(s.turn) && /Anda hentikan jawapan ini\./.test(s.turn), `what was written stays, with a line saying so (${JSON.stringify(s.turn)})`);
    check(!s.note && /Anda hentikan/.test(s.live) && s.dock === 'idle', `no disclaimer, announced, the phone dock does not say it is done (${s.live}, ${s.dock})`);
    check(s.msgs.join() === 'user', `half an answer is never sent back (${s.msgs})`);
    check(await t.p.$eval('#hero-ask-hint', (e) => e.hidden) && await t.p.evaluate(() => document.activeElement.id) === 'hero-input', 'stopping does not send the empty box, and the cursor goes to it');
    check((await chipLabels(t)).join() === 'Cuba lagi', `one chip, "Cuba lagi" (${await chipLabels(t)})`);
    check(await t.p.$eval('.hero-ask-send', (e) => e.textContent.trim() + e.type) === 'Tanyasubmit', '"Tanya" is back');
    await t.p.click('.ai-chip'); await t.p.waitForTimeout(200);
    s = await t.p.evaluate(() => ({ n: window.__agent.length, last: window.__agent[1].body.messages, turns: document.querySelectorAll('.ai-turn').length, text: document.querySelector('.ai-turn').innerText }));
    check(s.n === 2 && s.last.length === 1 && s.last[0].content === 'Bajet RM3000' && s.turns === 1 && !/Maaf|hentikan/.test(s.text), `"Cuba lagi" asks the same question again, in its place (${JSON.stringify(s)})`);
    check(!t.sent.events.some((e) => e.name === 'followup_chip_click'), '"Cuba lagi" does not count as a suggestion');

    // Cards that wait for the reply never show up after a stop.
    await push(t, START, tool('c', 'show_laptops', { listings: [L('1')], budgetRm: 3000, category: 'Engineering' }), tool('p', 'show_peers', { scope: 'none', category: 'Engineering' }), TEXT('Ini'));
    await t.p.waitForTimeout(700); await t.p.click('.hero-ask-send'); await t.p.waitForTimeout(150);
    check(!(await t.p.$('.ai-card, .ai-review-prompt')) && await t.p.evaluate(() => !advisor.state.items.some((i) => i.held || i.kind === 'cards')), 'nothing new appears after a stop');
    await t.p.reload(); await t.p.waitForFunction(() => typeof advisor !== 'undefined' && document.querySelector('.ai-turn'));
    check(/Ini\s+Anda hentikan jawapan ini\./.test(await t.p.$eval('.ai-turn', (e) => e.innerText)), 'a reload keeps it');
    await ask(t, 'Soalan baharu'); await t.p.waitForTimeout(500); await t.p.click('.hero-ask-send'); await t.p.waitForTimeout(150);
    check(await t.p.evaluate(() => { const l = [...document.querySelectorAll('.ai-turn')].pop(); return l.innerText.includes('Anda hentikan') && !l.querySelector('.ai-reply'); }), 'stopped before the first word: only the line');
    // An error shows under its question too
    await t.p.waitForTimeout(400); await ask(t, 'Satu lagi'); await push(t, START, { type: 'RUN_ERROR', code: 'error' }); await t.p.waitForTimeout(200);
    const e = await t.p.evaluate(() => { const r = (n) => n.getBoundingClientRect(), qs = document.querySelectorAll('.ai-question'), b = document.querySelector('#ai-status [data-act="ai-retry"]'); return { gap: r(document.querySelector('#ai-status p')).top - r(qs[qs.length - 1]).bottom, left: r(b).left - r(document.getElementById('ai-log')).left }; });
    check(e.gap >= 0 && e.gap <= 32 && near(e.left, 0), `an error and its "Cuba lagi" are right under the question, in line with the column (${JSON.stringify(e)})`);
    check(!t.errors.length, `no page errors ${t.errors}`);
    await t.ctx.close();
  },

  // ---- Phones
  phone: async (b) => {
    for (const width of [390, 360, 320]) {
      const t = await open(b, { width, height: 780 });
      await ask(t, 'Saya pelajar Kejuruteraan, bajet RM3000.'); await stopTyping(t);
      let m = await look(t); const tag = `${width}px: `, nav = await t.p.$eval('#bottom-nav', (e) => e.getBoundingClientRect().top);
      check(m.inHead && !m.inTurn && !m.you && !m.over, tag + 'the mascot is in the header, no icon, no sideways scroll');
      check(m.wait.t - m.q.b >= 0 && m.wait.t - m.q.b <= 32, tag + `"Sedang berfikir…" is right under the question (${Math.round(m.wait.t - m.q.b)}px)`);
      check(m.hero.b <= nav + 1 && m.hero.b > nav - 40, tag + `the box fills the screen down to the bottom bar (${Math.round(m.hero.b)} / ${Math.round(nav)})`);
      check(near(m.fresh.r, m.log.r) && m.title.r <= m.fresh.l && m.title.h < 50 && m.head.h < 56, tag + 'the header fits, "Chat baharu" at the column\'s edge');
      const send = await t.p.$eval('.hero-ask-send', (e) => { const r = e.getBoundingClientRect(); return { h: r.height, r: r.right, w: e.scrollWidth <= e.clientWidth }; });
      check(send.h >= 44 && send.r <= m.ask.r && send.w, tag + `"Berhenti" fits, 44px (${JSON.stringify(send)})`);
      await finish(t, START, say('Baik.'), tool('n', 'ask_for', { need: 'budget' })); m = await look(t);
      check(m.chips.t - m.reply.b <= 32 && m.note.t - m.chips.b <= 32 && m.note.t >= m.chips.b, tag + 'chips, then the disclaimer, right under the answer');
      await ask(t, 'Boleh guna AutoCAD 2D dan SolidWorks juga?'); await stopTyping(t); m = await look(t);
      check(m.q.t - m.head.b >= 0 && m.q.t - m.head.b < 24, tag + `a long follow-up lands right under the header (${Math.round(m.q.t - m.head.b)}px)`);
      const slid = await t.p.evaluate(() => window.__slid.join());
      check(slid === 'ai-question', tag + `the follow-up slides in, once (${slid})`);
      await t.ctx.close();
    }
  },

  // ---- English, light, reduced motion
  english: async (b) => {
    const t = await open(b, { path: '/en/', reduced: true });
    await ask(t, 'Engineering, RM3000'); let m = await look(t);
    check(m.freshText === 'New chat' && m.send === 'Stop', `English: "New chat" and "Stop" (${m.freshText}, ${m.send})`);
    check(m.inTurn, 'English: the mascot is beside the answer');
    await push(t, START, TEXT('Sorry')); await t.p.waitForTimeout(700); await t.p.click('.hero-ask-send'); await t.p.waitForTimeout(100);
    check(/You stopped this answer\./.test(await t.p.$eval('.ai-turn', (e) => e.innerText)) && (await chipLabels(t)).join() === 'Try again', 'English: stopped, "Try again"');
    await ask(t, 'Which one is light?');
    const s = await t.p.evaluate(() => ({ turns: document.querySelectorAll('.ai-turn').length, slid: window.__slid.join() }));
    check(s.turns === 2 && !s.slid, `reduced motion: a follow-up does not slide in (${JSON.stringify(s)})`);
    await t.ctx.close();
  },
};

(async () => {
  const b = await chromium.launch();
  const names = process.env.ONLY ? [process.env.ONLY] : Object.keys(parts);
  await Promise.all(names.map((n) => parts[n](b).catch((e) => check(false, `${n}: ${e.message.split('\n')[0]}`))));
  await b.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
