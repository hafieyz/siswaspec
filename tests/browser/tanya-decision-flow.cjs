// Tanya decision flow (docs/specs/tanya-decision-flow.md, owner approved
// 2026-12-12): when nothing fits the budget,
// - one card spans the column; no overflow at 360px;
// - "Termurah yang memenuhi minimum Kejuruteraan" above the name and
//   "Lebih RM 199 daripada bajet" beside the price, from the payload;
// - no score number; "Kenapa ini?" lists the course minimums and the reason;
// - the Review prompt sits right after the cards, visible, with
//   "Tulis pengalaman anda" and a plain count ("Lihat 12 ulasan pelajar
//   kategori Kejuruteraan"); English wording;
// - reply first: question, reply, cards, Review prompt, and the cards wait
//   until the reply has finished;
// - chips "Kekalkan RM 3,000" and "Naikkan bajet ke RM 3,199", amounts from
//   the payload, each sending its prompt.
const { chromium } = require('playwright');
const { L, tool, say, run, page, askAndWait, chipLabels, check, failures } = require('./motion-chat.cjs');

const CHECKS = { category: 'Engineering', minRamGb: 8, ramOk: true, minStorageGb: 256, storageOk: true, needsDiscreteGpu: true, gpuOk: true,
  minCpu: 'capable', cpuLevel: 'capable', cpuOk: true, osOk: true, withinBudget: false };
const VICTUS = L('v1', { name: 'HP Victus 15 fa1xxx', displayName: 'HP Victus 15', priceRm: 3199, overBudget: true, score: 34,
  scoreParts: { headroom: 10, value: 8, shopee: 10, reviews: 6 }, checks: CHECKS, reason: 'RTX 2050 dan RAM 16GB cukup untuk SOLIDWORKS.',
  specs: { ramGb: 16, storageGb: 512, cpu: 'Core i5-12450H', gpu: 'RTX 2050 4GB', os: 'windows' } });
const cards = (ls, budgetRm = 3000) => tool('c1', 'show_laptops', { listings: ls, pricesAsOf: '2026-12-11', category: 'Engineering', budgetRm });
const peers = (p) => tool('p1', 'show_peers', p);
const lastPrompt = (t) => { const m = t.sent.agent[t.sent.agent.length - 1].messages; return m[m.length - 1].content; };

(async () => {
  const browser = await chromium.launch();

  for (const width of [1280, 360]) {
    const t = await page(browser, { width, bodies: [
      run(peers({ scope: 'none', category: 'Engineering' }), cards([VICTUS]),
        say('Saya belum jumpa pilihan dalam bajet RM 3,000. HP Victus 15 ialah yang termurah yang memenuhi minimum, lebih RM 199.')),
      run(say('Perisian apa yang anda guna?')),
      run(say('Okay.')),
    ] });
    await askAndWait(t, 'Saya pelajar Kejuruteraan, bajet RM3000.');
    const tag = `${width}px`;
    const r = await t.p.evaluate(() => {
      const turn = document.querySelector('#ai-log .ai-turn');
      const card = turn.querySelector('.ai-card');
      const wrap = card.closest('.ai-cards');
      const col = document.getElementById('ai-log').getBoundingClientRect();
      const cr = card.getBoundingClientRect();
      const prompt = turn.querySelector('.ai-review-prompt');
      const over = [...card.querySelectorAll('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.right > cr.right + 1 || b.left < cr.left - 1); }).map((e) => e.className || e.tagName);
      return {
        single: wrap.classList.contains('is-single'), cardW: Math.round(cr.width), colW: Math.round(col.width),
        kicker: (card.querySelector('.ai-card-kicker') || {}).textContent, title: card.querySelector('h2').textContent,
        badge: (card.querySelector('.ai-badge-over') || {}).textContent, badgeInPrice: !!card.querySelector('.ai-card-price .ai-badge-over'),
        score: !!card.querySelector('.ai-score-row, .ai-score-bar, .ai-score-num') || /\/100/.test(card.textContent),
        reasonOutside: !!card.querySelector(':scope > .ai-card-reason'),
        promptAfterCards: !!prompt && wrap.nextElementSibling === prompt,
        promptShown: !!prompt && prompt.getBoundingClientRect().height > 0,
        promptTitle: prompt && (prompt.querySelector('h3') || {}).textContent,
        promptText: prompt && (prompt.querySelector('.ai-review-prompt-text') || {}).textContent,
        write: prompt && (prompt.querySelector('.ai-peers-invite') || {}).textContent,
        writeWa: !!(prompt && prompt.querySelector('.ai-peers-invite img.shop-icon')),
        page: document.documentElement.scrollWidth <= innerWidth, over,
      };
    });
    check(r.single, `${tag}: one card is marked single`);
    if (width === 1280) check(Math.abs(r.cardW - r.colW) <= 2, `${tag}: the card spans the column (${r.cardW} of ${r.colW})`);
    check(r.kicker === 'Termurah yang memenuhi minimum Kejuruteraan' && r.title === 'HP Victus 15', `${tag}: label and name (${r.kicker} / ${r.title})`);
    check(r.badge === 'Lebih RM 199 daripada bajet' && r.badgeInPrice, `${tag}: the gap beside the price (${r.badge})`);
    check(!r.score, `${tag}: no score number on the card`);
    check(!r.reasonOutside, `${tag}: the reason moved under "Kenapa ini?"`);
    check(r.promptAfterCards && r.promptShown, `${tag}: the Review prompt sits right after the cards, visible`);
    check(r.promptTitle === 'Pengalaman pelajar Kejuruteraan' && r.promptText === 'Belum ada pelajar Kejuruteraan yang berkongsi pengalaman laptop di sini. Anda boleh jadi yang pertama!',
      `${tag}: nobody yet, said for the course (${r.promptTitle} / ${r.promptText})`);
    check(r.write === 'Tulis pengalaman anda' && !r.writeWa, `${tag}: "Tulis pengalaman anda", no WhatsApp logo (${r.write})`);
    check(r.page && r.over.length === 0, `${tag}: nothing overflows (${r.over.slice(0, 5).join(', ')})`);

    // "Kenapa ini?": minimums and reason, no number.
    await t.p.click('#ai-log .ai-card [data-act="ai-why"]');
    const why = await t.p.$eval('#ai-log .ai-card .ai-why', (w) => ({ shown: !w.classList.contains('hidden'), text: w.textContent.replace(/\s+/g, ' ').trim(),
      rows: [...w.querySelectorAll('li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim()) }));
    check(why.shown && /^Minimum Kejuruteraan:/.test(why.text), `${tag}: "Kenapa ini?" opens on the Engineering minimum (${why.text.slice(0, 60)})`);
    check(why.rows.some((x) => x.startsWith('RAM 16GB (minimum 8GB) ✓')) && why.rows.some((x) => x.startsWith('GPU diskrit ✓')), `${tag}: lists the minimums met (${why.rows.join(' | ')})`);
    check(why.text.includes('RTX 2050 dan RAM 16GB cukup untuk SOLIDWORKS.'), `${tag}: and the advisor's reason`);
    check(!/\d+(\.\d)?\s*\/\s*(100|\d+)/.test(why.text), `${tag}: no score numbers inside (${why.text})`);

    // Chips: keep or raise, amounts from the payload.
    const chips = await chipLabels(t);
    check(chips.join('|') === 'Kekalkan RM 3,000|Naikkan bajet ke RM 3,199', `${tag}: keep or raise (${chips.join('|')})`);
    await t.p.click('.ai-followups .ai-chip:nth-child(1)');
    await t.p.waitForFunction(() => advisor.state.status === 'ready', null, { timeout: 15000 });
    check(lastPrompt(t) === 'Saya nak kekalkan bajet RM 3,000.', `${tag}: "Kekalkan" sends its prompt (${lastPrompt(t)})`);
    check((await chipLabels(t)).every((c) => !/Kekalkan|Naikkan/.test(c)), `${tag}: a reply with no cards drops the budget chips`);
    await t.ctx.close();
  }

  // The raise chip, and an in-budget answer keeps the usual chips.
  {
    const inBudget = L('ok', { priceRm: 2899, checks: { ...CHECKS, withinBudget: true }, reason: 'Cukup.' });
    const t = await page(browser, { bodies: [run(cards([VICTUS]), say('Lebih RM 199.')), run(cards([inBudget, L('ok2', { priceRm: 2799 })], 3199), say('Ini.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.click('.ai-followups .ai-chip:nth-child(2)');
    await t.p.waitForFunction(() => advisor.state.status === 'ready', null, { timeout: 15000 });
    check(lastPrompt(t) === 'Bajet saya RM 3,199.', `"Naikkan" sends its prompt (${lastPrompt(t)})`);
    const chips = await chipLabels(t);
    check(!chips.some((c) => /Kekalkan|Naikkan/.test(c)) && chips.includes('Yang lebih ringan?'), `in budget: the usual chips (${chips.join('|')})`);
    check(await t.p.$$eval('#ai-log .ai-turn:last-child .ai-card-kicker', (e) => e.length) === 0, 'in budget: no "Termurah…" label');
    await t.ctx.close();
  }

  // The Review prompt is a plain count; the advisor's studentCourse is not shown.
  {
    const t = await page(browser, { bodies: [run(peers({ scope: 'category', category: 'Engineering', label: 'Engineering', students: 12,
      studentCourse: 'Kejuruteraan Mekanikal', searchTerms: [] }), cards([VICTUS]), say('Ok.'))] });
    await askAndWait(t, 'Kejuruteraan Mekanikal RM3000');
    const r = await t.p.$eval('#ai-log .ai-review-prompt', (b) => ({ text: b.querySelector('.ai-peers').textContent.replace(/\s+/g, ' ').trim(),
      write: !!b.querySelector('.ai-peers-invite'), after: b.previousElementSibling && b.previousElementSibling.classList.contains('ai-cards') }));
    check(r.text === 'Lihat 12 ulasan pelajar kategori Kejuruteraan', `a plain count, no "Belum ada pelajar" (${r.text})`);
    check(r.write && r.after, 'with the write button, after the cards');
    const kept = await t.p.evaluate(() => advisor.peersPayload({ scope: 'category', category: 'Engineering', label: 'Engineering', students: 3, studentCourse: 'Mekanikal' }).studentCourse);
    check(kept === undefined, 'studentCourse is dropped from the payload');
    await t.ctx.close();
  }

  // Reply first (owner, 2026-12-12): the reply sits above the cards whatever
  // order they streamed in, and the cards (with the Review prompt) wait until
  // the reply that follows them has finished, or the run ends without one.
  {
    const t = await page(browser, { bodies: [
      run(peers({ scope: 'category', category: 'Engineering', label: 'Engineering', students: 2, searchTerms: [] }), cards([VICTUS]),
        say('Yang termurah yang memenuhi minimum ialah HP Victus 15.')),
      run(cards([VICTUS])),
    ] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    const order = () => t.p.evaluate(() => [...[...document.querySelectorAll('#ai-log .ai-turn')].pop().children].map((e) => e.className.split(' ')[0]).filter((c) => c !== 'ai-avatar-slot'));
    const o = await order();
    check(JSON.stringify(o) === JSON.stringify(['ai-question', 'ai-reply', 'ai-cards', 'ai-review-prompt']), `question, reply, cards, Review prompt (${o.join(', ')})`);

    // While the reply after the cards is still streaming, the cards are not shown.
    const steps = await t.p.evaluate((victus) => {
      const ctx = { runId: advisor._runId, names: {}, args: {} };
      const seen = () => { const turn = [...document.querySelectorAll('#ai-log .ai-turn')].pop();
        return { cards: turn.querySelectorAll('.ai-cards').length, reply: turn.querySelector('.ai-reply') ? turn.querySelector('.ai-reply').textContent : null }; };
      advisor.state.items.push({ kind: 'user', text: 'Lagi?' });
      advisor.handleTool('show_laptops', JSON.stringify({ listings: [victus], pricesAsOf: '2026-12-11', category: 'Engineering', budgetRm: 3000 }), ctx);
      const a = seen();
      advisor.handleEvent({ type: 'TEXT_MESSAGE_START' }, ctx);
      advisor.handleEvent({ type: 'TEXT_MESSAGE_CONTENT', delta: 'Ini dia' }, ctx);
      const b = seen();
      advisor.handleEvent({ type: 'TEXT_MESSAGE_END' }, ctx);
      const c = seen();
      return { a, b, c };
    }, VICTUS);
    check(steps.a.cards === 0, `cards wait for the reply (${JSON.stringify(steps.a)})`);
    check(steps.b.cards === 0 && steps.b.reply === 'Ini dia', `the reply streams first, cards still waiting (${JSON.stringify(steps.b)})`);
    check(steps.c.cards === 1, `the cards show once the reply ends (${JSON.stringify(steps.c)})`);

    // A run that never writes a reply still shows its cards.
    await askAndWait(t, 'Tunjuk lagi');
    const n = await t.p.evaluate(() => [...document.querySelectorAll('#ai-log .ai-turn')].pop().querySelectorAll('.ai-cards').length);
    check(n === 1, `no reply: the cards show when the run ends (${n})`);
    await t.ctx.close();
  }

  // English
  {
    const t = await page(browser, { path: '/en/index.html', bodies: [run(peers({ scope: 'none', category: 'Engineering' }), cards([VICTUS]), say('Ok.'))] });
    await askAndWait(t, 'Engineering, budget RM3000');
    const r = await t.p.evaluate(() => ({ kicker: document.querySelector('.ai-card-kicker').textContent, badge: document.querySelector('.ai-badge-over').textContent,
      title: document.querySelector('.ai-review-prompt h3').textContent, text: document.querySelector('.ai-review-prompt-text').textContent,
      write: document.querySelector('.ai-peers-invite').textContent.trim(), chips: [...document.querySelectorAll('.ai-followups .ai-chip')].map((c) => c.textContent.trim()) }));
    check(r.kicker === 'Cheapest that meets the Engineering minimum' && r.badge === 'RM 199 over budget', `English card (${r.kicker} / ${r.badge})`);
    check(r.title === "Engineering students' laptops" && r.text === 'No Engineering student has shared their laptop here yet. You could be the first!', `English Review prompt (${r.title} / ${r.text})`);
    check(r.write === 'Write about your laptop' && r.chips.join('|') === 'Keep RM 3,000|Raise budget to RM 3,199', `English buttons (${r.write} / ${r.chips.join('|')})`);
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
