// Dashboard AI spec, PR B: the Dashboard is where the AI answers. The advisor
// is mocked as in motion-chat.cjs.
const { chromium } = require('playwright');
const { L, tool, say, run, page, check } = require('./motion-chat.cjs');
const failures = [];
const ok = (cond, what) => { if (!cond) failures.push(what); check(cond, what); };
const settle = async (t) => {
  await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 15000 }).catch(() => {});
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
    // The hero slides into the Compact hero (hero.js); measure where it lands.
    await t.p.waitForFunction(() => document.getElementById('hero').classList.contains('is-compact')
      && document.getElementById('hero').getAnimations({ subtree: true }).every((x) => x.playState !== 'running' || x.effect.getTiming().iterations === Infinity), null, { timeout: 3000 }).catch(() => {});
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
    ok(await t.p.getAttribute('#hero-input', 'placeholder') === 'Kursus apa, bajet berapa?', 'placeholder back to the start');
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
    // The reply is held until the checks below are done. A fixed delay (it
    // was 1.5s) raced Playwright itself: on CI one fill + Enter took 4.8s, the
    // first answer had already finished, and the second question was rightly
    // accepted.
    let release;
    const held = new Promise((res) => { release = res; });
    await t.ctx.route(/railway\.app\/agent/, async (r) => {
      calls++;
      await held;
      r.fulfill({ status: 200, contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*' }, body: run(say('Lambat.')) });
    });
    await t.p.fill('#hero-input', 'Soalan satu'); await t.p.press('#hero-input', 'Enter');
    await t.p.waitForFunction(() => advisor.state.status === 'streaming');
    await t.p.fill('#hero-input', 'lagi'); await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(200);
    ok(await t.p.inputValue('#hero-input') === 'lagi', 'the text typed meanwhile stays in the box');
    release();
    await settle(t);
    await t.p.waitForTimeout(500); // a wrongly started second run would be counted by now
    ok(calls === 1, 'a second submit while streaming starts no second run (' + calls + ')');
    await t.ctx.close();
  }

  // ---- Task 6: every "Tanya AI" lands in the box; count where asks come from
  const spyBeacons = async (t) => {
    await t.ctx.addInitScript(() => {
      window.__beacons = [];
      const orig = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (url, body) => { if (/\/event$/.test(url)) { try { window.__beacons.push(JSON.parse(body).name); } catch (e) { /* ignore */ } } return orig(url, body); };
    });
    await t.p.reload();
    await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 15000 }).catch(() => {});
  };
  const beacons = (t) => t.p.evaluate(() => window.__beacons.filter((n) => /^(hero_prompt|ask_from_|followup_chip_click)/.test(n)));
  const resetBeacons = (t) => t.p.evaluate(() => { window.__beacons = []; });
  const landed = async (t) => {
    await t.p.waitForFunction(() => document.activeElement && document.activeElement.id === 'hero-input', null, { timeout: 2000 }).catch(() => {});
    return t.p.evaluate(() => !document.getElementById('view-dashboard').classList.contains('hidden') && document.activeElement.id === 'hero-input');
  };
  // hero_view (hero redesign spec): once per page load, when the Dashboard shows.
  {
    const t = await page(browser);
    await spyBeacons(t);
    await t.p.waitForTimeout(300);
    const views = () => t.p.evaluate(() => window.__beacons.filter((n) => n === 'hero_view').length);
    ok(await views() === 1, 'landing on the Dashboard counts one hero_view (' + await views() + ')');
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForFunction(() => !document.getElementById('view-explore').classList.contains('hidden'));
    await t.p.evaluate(() => app.switchTab('dashboard'));
    await t.p.waitForFunction(() => !document.getElementById('view-dashboard').classList.contains('hidden'));
    await t.p.waitForTimeout(300);
    ok(await views() === 1, 'coming back to the Dashboard in the same page load counts no second view (' + await views() + ')');
    await t.p.evaluate(() => { location.hash = '#/explore'; });
    await t.p.reload();
    await t.p.waitForTimeout(800);
    ok(await views() === 0, 'a page load that opens on Teroka counts no hero_view (' + await views() + ')');
    await t.p.evaluate(() => app.switchTab('dashboard'));
    await t.p.waitForTimeout(500);
    ok(await views() === 1, '...until the Dashboard is shown (' + await views() + ')');
    await t.ctx.close();
  }
  {
    // Phone bottom bar, then counting.
    const t = await page(browser, { width: 360, bodies: [run(cards3(), say('Tiga pilihan.')), run(say('Kedua.')), run(say('Ketiga.'))] });
    await spyBeacons(t);
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForFunction(() => !document.getElementById('view-explore').classList.contains('hidden'));
    await t.p.click('#bottom-nav-ai');
    ok(await landed(t), 'phone: bottom-bar Tanya AI lands on the Dashboard, focused in the box');
    await resetBeacons(t);
    await askBox(t, 'Senibina RM3500');
    ok(JSON.stringify(await beacons(t)) === '["ask_from_nav"]', 'a question after Tanya AI counts ask_from_nav only ' + JSON.stringify(await beacons(t)));
    await resetBeacons(t);
    await t.p.click('.ai-followups .ai-chip:has-text("Yang lebih ringan?")');
    await settle(t);
    ok(JSON.stringify(await beacons(t)) === '["followup_chip_click"]', 'a follow-up chip counts followup_chip_click only ' + JSON.stringify(await beacons(t)));
    await resetBeacons(t);
    await askBox(t, 'Lagi satu');
    ok(JSON.stringify(await beacons(t)) === '["hero_prompt"]', 'the next typed question counts hero_prompt ' + JSON.stringify(await beacons(t)));
    await t.ctx.close();
  }
  {
    // Desktop header, Quick Match, plain hero ask.
    const t = await page(browser, { width: 1366, bodies: [run(say('A.')), run(say('B.')), run(say('C.'))] });
    await spyBeacons(t);
    await resetBeacons(t);
    await askBox(t, 'Biasa sahaja');
    ok(JSON.stringify(await beacons(t)) === '["hero_prompt"]', 'a plain hero question counts hero_prompt only ' + JSON.stringify(await beacons(t)));
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForFunction(() => !document.getElementById('view-explore').classList.contains('hidden'));
    await t.p.click('.nav-tabs .nav-ai');
    ok(await landed(t), 'desktop: header Tanya AI lands on the Dashboard, focused in the box');
    await t.p.evaluate(() => app.switchTab('quickmatch'));
    await t.p.waitForFunction(() => !document.getElementById('view-quickmatch').classList.contains('hidden'));
    await t.p.click('#view-quickmatch [data-act="ai-open"]');
    ok(await landed(t), 'Quick Match "Tak pasti? Tanya AI" lands in the box');
    await resetBeacons(t);
    await askBox(t, 'Tak pasti kursus');
    ok(JSON.stringify(await beacons(t)) === '["ask_from_quickmatch"]', 'a question after Quick Match counts ask_from_quickmatch ' + JSON.stringify(await beacons(t)));
    ok(await t.p.evaluate(() => [...document.querySelectorAll('#bottom-nav-ai, .nav-ai')].every((b) => !b.hasAttribute('aria-expanded') && !b.hasAttribute('aria-controls'))), 'Tanya AI buttons no longer claim to control a panel');
    ok(t.errors.length === 0, 'no page errors ' + t.errors.join(' | '));
    await t.ctx.close();
  }
  {
    // An answer still arriving survives a tab switch.
    const t = await page(browser, { width: 1366 });
    await t.ctx.route(/railway\.app\/agent/, async (r) => {
      await new Promise((res) => setTimeout(res, 900));
      r.fulfill({ status: 200, contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*' }, body: run(say('Jawapan penuh yang panjang.')) });
    });
    await t.p.fill('#hero-input', 'Lambat');
    await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(100);
    ok(await t.p.evaluate(() => advisor.state.status === 'streaming'), 'answer is in flight');
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForTimeout(300);
    await t.p.evaluate(() => app.switchTab('dashboard'));
    await settle(t);
    ok(/Jawapan penuh yang panjang\./.test(await t.p.textContent('#ai-log')), 'reply is complete after switching away and back');
    await t.ctx.close();
  }
  // ---- Task 7: status, errors, screen readers, motion
  const { sse } = require('./motion-chat.cjs');
  const slowAgent = (t, body, ms = 900) => t.ctx.route(/railway\.app\/agent/, async (r) => {
    await new Promise((res) => setTimeout(res, ms));
    r.fulfill({ status: 200, contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*' }, body }).catch(() => {});
  });
  const busy = (t) => t.p.evaluate(() => {
    const box = document.getElementById('hero-ask');
    const spin = box.getAnimations({ subtree: true }).some((a) => a.animationName === 'beam-spin' && a.playState === 'running' && !box.classList.contains('is-idle'));
    return { working: box.classList.contains('is-working'), spin };
  });
  {
    const t = await page(browser, { width: 1366 });
    await t.ctx.addInitScript(() => {
      window.__live = 0;
      document.addEventListener('DOMContentLoaded', () => {
        const el = document.getElementById('ai-live');
        if (el) new MutationObserver(() => { if (el.textContent) window.__live++; }).observe(el, { childList: true, characterData: true, subtree: true });
      });
    });
    await t.p.reload();
    await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 15000 }).catch(() => {});
    await slowAgent(t, run(cards3(), say('Ini tiga pilihan.')));
    await t.p.fill('#hero-input', 'Kejuruteraan RM3000');
    await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(150);
    let b = await busy(t);
    ok(b.working && b.spin, 'while answering the hero box has is-working and the busy glow spins ' + JSON.stringify(b));
    ok(await t.p.evaluate(() => { const o = document.querySelector('#ai-status .ai-orb'); return !!o && !!o.closest('#ai-answer') && !!document.querySelector('#ai-answer .ai-thinking-label'); }), 'orb and step label sit in the answer area');
    ok(await t.p.evaluate(() => document.activeElement.id) === 'hero-input', 'focus stays in the box after Enter');
    await settle(t);
    b = await busy(t);
    ok(!b.working && !b.spin, 'busy glow stops once answered ' + JSON.stringify(b));
    const live = await t.p.evaluate(() => ({ text: document.getElementById('ai-live').textContent, n: window.__live }));
    ok(/Ini tiga pilihan\. 3 laptop dicadangkan\.$/.test(live.text) && live.n === 1, 'one announcement per answer, ending "3 laptop dicadangkan." ' + JSON.stringify(live));
    await t.ctx.close();
  }
  {
    // An error keeps the question.
    const t = await page(browser, { width: 1366, bodies: [sse({ type: 'RUN_STARTED' }, { type: 'RUN_ERROR', code: 'error' }), run(say('Berjaya.'))] });
    await askBox(t, 'Soalan saya');
    ok(/Ada masalah teknikal\./.test(await t.p.textContent('#ai-answer')) && await shown(t, '#ai-answer [data-act="ai-retry"]'), 'an error shows its text and "Cuba lagi" in the answer area');
    ok(await t.p.inputValue('#hero-input') === 'Soalan saya', 'the box holds the question again after an error');
    await t.p.click('#ai-answer [data-act="ai-retry"]');
    await settle(t);
    ok(/Berjaya\./.test(await t.p.textContent('#ai-log')) && await t.p.inputValue('#hero-input') === '', '"Cuba lagi" answers and empties the box it refilled');
    await t.ctx.close();
  }
  {
    // Review Focus 3: "Mula semula" mid-stream.
    const t = await page(browser, { width: 1366 });
    await slowAgent(t, run(cards3(), say('Tidak patut muncul.')));
    await t.p.fill('#hero-input', 'Lambat');
    await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(150);
    await t.p.click('#ai-answer [data-act="ai-new"]');
    await t.p.waitForTimeout(1500);
    ok(!(await shown(t, '#ai-answer')), '"Mula semula" mid-stream: the late answer writes nothing');
    ok(await t.p.evaluate(() => (JSON.parse(sessionStorage.getItem('siswaSpecs_aiChat') || '{}').items || []).length === 0), '"Mula semula" mid-stream: storage stays empty');
    await t.ctx.close();
  }
  for (const [health, label] of [['{"ok":false}', 'unavailable'], ['{"ok":true,"capped":true}', 'capped']]) {
    const t = await page(browser, { width: 360 });
    await t.ctx.route(/railway\.app\/health/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: health }));
    await t.p.reload();
    await t.p.waitForTimeout(800);
    if (label === 'unavailable') {
      ok(!(await shown(t, '#hero-ask')) && !(await shown(t, '.hero-chip')) && !(await shown(t, '#bottom-nav-ai')), 'advisor down on a fresh visit: box, chips and Tanya AI all hidden');
    } else {
      ok(await shown(t, '#ai-answer') && /Had harian AI telah dicapai/.test(await t.p.textContent('#ai-answer')), 'capped: the capped text shows under the box');
    }
    await t.ctx.close();
  }
  {
    // Reduced motion: no busy spin, static orb.
    const t = await page(browser, { width: 1366, reduced: true });
    await slowAgent(t, run(say('Okay.')));
    await t.p.fill('#hero-input', 'Tenang');
    await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(150);
    const r = await t.p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.animationName).map((a) => a.animationName));
    ok(r.length === 0, 'reduced: nothing animates while answering ' + JSON.stringify(r));
    await settle(t);
    await t.ctx.close();
  }
  // ---- Task 8: "Tanya lagi" pill on phones
  const scrollAway = async (t) => {
    await t.p.evaluate(() => { document.body.style.paddingBottom = '3000px'; const b = document.getElementById('hero-ask'); window.scrollTo(0, b.getBoundingClientRect().bottom + scrollY + 400); });
    await t.p.waitForTimeout(400);
  };
  {
    const t = await page(browser, { width: 360, bodies: [run(say('Okay.'))] });
    await scrollAway(t);
    ok(!(await shown(t, '#ai-again')), 'phone, no conversation: no "Tanya lagi"');
    await t.p.evaluate(() => window.scrollTo(0, 0));
    await askBox(t, 'Senibina');
    await scrollAway(t);
    ok(await shown(t, '#ai-again'), 'phone, after an answer, box scrolled away: "Tanya lagi" shows');
    const r = await t.p.evaluate(() => { const a = document.getElementById('ai-again').getBoundingClientRect(); const n = document.getElementById('bottom-nav').getBoundingClientRect(); return { pillBottom: a.bottom, navTop: n.top, text: document.getElementById('ai-again').textContent.trim() }; });
    ok(r.pillBottom <= r.navTop && r.text === 'Tanya lagi', '"Tanya lagi" sits above the bottom bar ' + JSON.stringify(r));
    await t.p.click('#ai-again');
    await t.p.waitForFunction(() => document.activeElement && document.activeElement.id === 'hero-input', null, { timeout: 2000 }).catch(() => {});
    await t.p.waitForTimeout(600);
    const inView = await t.p.evaluate(() => { const b = document.getElementById('hero-ask').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
    ok(await t.p.evaluate(() => document.activeElement.id) === 'hero-input' && inView, 'tapping it focuses the box, in view');
    ok(!(await shown(t, '#ai-again')), 'and the pill goes once the box is back');
    await scrollAway(t);
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForFunction(() => !document.getElementById('view-explore').classList.contains('hidden'));
    await scrollAway(t);
    ok(!(await shown(t, '#ai-again')), 'not shown on the Teroka tab');
    await t.ctx.close();
  }
  {
    const t = await page(browser, { width: 1366, bodies: [run(say('Okay.'))] });
    await askBox(t, 'Senibina');
    await scrollAway(t);
    ok(!(await shown(t, '#ai-again')), 'desktop: no "Tanya lagi"');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(failures.length + ' failure(s)'); process.exit(1); }
  console.log('all ok');
})();
