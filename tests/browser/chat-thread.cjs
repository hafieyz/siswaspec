// Chat thread (docs/specs/hero-redesign.md, "Chat thread", owner approved
// 2026-12-06): the whole conversation stays on the page, like an AI chat.
// - Every turn shows in full, oldest first; earlier cards keep working. No
//   "Sebelum ini".
// - The student's question is a bubble on the right, no visible label;
//   screen readers hear "Anda:".
// - Each turn keeps its own over-budget line and affiliate note; the
//   follow-up chips and the disclaimer show once, after the latest answer.
// - Sending scrolls the new question near the top and does not follow the
//   stream. Coming back (reload, or back to Utama) opens on the latest
//   question.
// - "Mula semula" clears in one tap; a toast "Sedia untuk soalan baharu"
//   offers "Kembali ke perbualan", which brings the whole thread back (was
//   "Perbualan dipadam" / "Buat asal" until the owner's change, 2026-12-08).
// Answer card buttons (same spec, "Answer card"):
// - "Kenapa ini?" is an outlined button with a chevron that turns when open.
// - Kenapa ini?, Bandingkan and WhatsApp are three equal buttons in a row.
//   Phones: 44px, "Kenapa?" and "Bandingkan" (an icon, no "+").
// - The shop line has the Shopee logo (shop-icons spec), not a "↗" glyph.
const { chromium } = require('playwright');
const { L, tool, say, run, page, askAndWait, check, failures } = require('./motion-chat.cjs');

const LONG = 'Ini cadangan saya untuk kursus anda. '.repeat(30);
const cards = (ls, budgetRm = 3000) => tool('c1', 'show_laptops', { listings: ls, pricesAsOf: '2026-12-01', category: 'Engineering', budgetRm });
// Shaped like the advisor's cards: checks against the course minimum and a reason
// (what "Kenapa ini?" shows in the chat, tanya-decision-flow spec).
const CHECKS = { category: 'Engineering', minRamGb: 8, ramOk: true, minStorageGb: 256, storageOk: true, needsDiscreteGpu: false, gpuOk: true, cpuOk: true, osOk: true, withinBudget: true };
const SHOP = (id, extra) => L(id, { url: 'https://shopee.com.my/x-i.1.' + id, score: 72, scoreParts: { headroom: 30, value: 20, shopee: 12, reviews: 10 },
  checks: CHECKS, reason: '16GB RAM cukup untuk kursus anda.', ...extra });
const qTop = (t) => t.p.evaluate(() => {
  const qs = document.querySelectorAll('#ai-log .ai-turn .ai-question');
  const q = qs[qs.length - 1];
  return q ? Math.round(q.getBoundingClientRect().top - document.querySelector('.navbar').getBoundingClientRect().bottom) : null;
});
const three = () => [
  run(say('Jawapan satu.'), cards([SHOP('1', { overBudget: true }), SHOP('2', { overBudget: true })])),
  run(say(LONG)),
  run(say(LONG), cards([SHOP('1'), SHOP('3')])),
];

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
  const browser = await chromium.launch();

  // ---- Desktop: the thread
  {
    const t = await page(browser, { bodies: three() });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await askAndWait(t, 'Ada yang lebih ringan?');
    await askAndWait(t, 'Lagi pilihan');

    const turns = await t.p.$$eval('#ai-log .ai-turn', (ts) => ts.map((x) => ({
      q: (x.querySelector('.ai-question') || {}).textContent, first: x.firstElementChild.classList.contains('ai-question'),
      cards: x.querySelectorAll('.ai-card').length, reply: !!x.querySelector('.ai-reply'),
    })));
    check(turns.length === 3, `three turns on the page (${turns.length})`);
    check(turns.map((x) => x.q).join('|') === 'Anda: Kejuruteraan RM3000|Anda: Ada yang lebih ringan?|Anda: Lagi pilihan', `oldest first, each starts with its question (${turns.map((x) => x.q).join('|')})`);
    check(turns.every((x) => x.first && x.reply), 'each turn: question first, then the reply');
    check(turns[0].cards === 2 && turns[2].cards === 2, `earlier cards stay in full (${turns.map((x) => x.cards)})`);
    check(!(await t.p.$('#ai-history-toggle')) && !(await t.p.$('#ai-history')), 'no "Sebelum ini"');
    check(!(await t.p.$('#ai-question')), 'no single "Anda:" line at the top');

    // The bubble
    const b = await t.p.evaluate(() => {
      const q = document.querySelector('#ai-log .ai-turn .ai-question'), log = document.getElementById('ai-log');
      const r = q.getBoundingClientRect(), lr = log.getBoundingClientRect();
      const sr = q.querySelector('.sr-only');
      const vis = [...q.childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains('sr-only'))).map((n) => n.textContent).join('');
      const bg = getComputedStyle(q).backgroundColor, box = getComputedStyle(document.getElementById('hero')).backgroundColor;
      return { right: Math.round(lr.right - r.right), left: Math.round(r.left - lr.left), sr: sr && sr.textContent, vis, bg, box, radius: parseFloat(getComputedStyle(q).borderTopLeftRadius), before: getComputedStyle(q, '::before').content };
    });
    check(b.right <= 1 && b.left > 100, `the question sits on the right (${b.right}px from the right, ${b.left}px from the left)`);
    check(b.sr === 'Anda: ' && b.vis === 'Kejuruteraan RM3000' && (b.before === 'none' || b.before === 'normal'), `no visible label; screen readers hear "Anda:" (${JSON.stringify(b)})`);
    check(b.bg !== b.box && !/rgba\(0, 0, 0, 0\)/.test(b.bg) && b.radius >= 8, `it is a bubble: own shade, rounded (${b.bg} on ${b.box}, ${b.radius}px)`);

    // Per turn vs once
    const per = await t.p.evaluate(() => {
      const ts = [...document.querySelectorAll('#ai-log .ai-turn')];
      const chips = document.querySelectorAll('#ai-answer .ai-followups');
      const last = ts[ts.length - 1];
      return { over: ts.map((x) => x.querySelectorAll('.ai-card-kicker').length), notes: ts.map((x) => x.querySelectorAll('.ai-cards-note').length),
        chips: chips.length, chipsAfterLast: chips.length === 1 && !!(last.compareDocumentPosition(chips[0]) & Node.DOCUMENT_POSITION_FOLLOWING) && !last.contains(chips[0]),
        disc: document.querySelectorAll('#ai-answer .ai-disclaimer').length };
    });
    check(per.over.map((n) => (n ? 1 : 0)).join() === '1,0,0' && per.notes.join() === '1,0,1', `each turn keeps its own over-budget labels and note (${per.over} / ${per.notes})`);
    check(per.chipsAfterLast && per.disc === 1, `chips once, after the latest answer; one disclaimer (${JSON.stringify(per)})`);

    // Earlier cards work, with their own ids (the same laptop is in turns 1 and 3)
    const ids = await t.p.$$eval('#ai-answer [id]', (els) => els.map((e) => e.id));
    check(new Set(ids).size === ids.length, `no repeated element ids (${ids.filter((x, i) => ids.indexOf(x) !== i)})`);
    const whyFirst = '#ai-log .ai-turn:nth-child(1) .ai-card:nth-of-type(1) [data-act="ai-why"]';
    await t.p.click(whyFirst);
    const open = await t.p.evaluate((s) => { const btn = document.querySelector(s); const box = document.getElementById(btn.getAttribute('aria-controls')); return { exp: btn.getAttribute('aria-expanded'), shown: !box.classList.contains('hidden'), inCard: btn.closest('.ai-card').contains(box), others: document.querySelectorAll('#ai-answer .ai-why:not(.hidden)').length }; }, whyFirst);
    check(open.exp === 'true' && open.shown && open.inCard && open.others === 1, `an earlier card's "Kenapa ini?" opens its own breakdown (${JSON.stringify(open)})`);
    await t.p.click('#ai-log .ai-turn:nth-child(1) .ai-card [data-act="ai-compare"]');
    await t.p.waitForTimeout(200);
    check(await t.p.evaluate(() => app.state.compareList.length === 1 && app.state.compareList[0].endsWith('1')), 'an earlier card\'s Bandingkan adds it');
    check(await t.p.$$eval('#ai-log .ai-turn:nth-child(1) a.ai-card-whatsapp', (e) => e.length) === 2, 'earlier cards keep WhatsApp');

    // A new turn leaves earlier turns as they were (the open breakdown stays open)
    const before = await t.p.evaluate(() => { window.__firstTurn = document.querySelector('#ai-log .ai-turn'); return true; });
    await askAndWait(t, 'ok');
    const kept = await t.p.evaluate((s) => ({ same: document.querySelector('#ai-log .ai-turn') === window.__firstTurn, exp: document.querySelector(s).getAttribute('aria-expanded') }), whyFirst);
    check(before && kept.same && kept.exp === 'true', `a new turn does not rebuild earlier ones (${JSON.stringify(kept)})`);
    check(t.errors.length === 0, 'no page errors ' + t.errors.join(' | '));
    await t.ctx.close();
  }

  // ---- Desktop: scrolling on send, on reload, back to Utama
  {
    const t = await page(browser, { bodies: three() });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await askAndWait(t, 'Ada yang lebih ringan?');
    await t.p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await t.p.waitForTimeout(150);
    await t.p.fill('#hero-input', 'Lagi pilihan');
    await t.p.press('#hero-input', 'Enter');
    await t.p.waitForTimeout(400);
    const top1 = await qTop(t), y1 = await t.p.evaluate(() => scrollY);
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming'); await t.p.waitForTimeout(300);
    const y2 = await t.p.evaluate(() => scrollY);
    check(top1 !== null && top1 >= 0 && top1 < 80, `sending scrolls the new question near the top (${top1}px under the header)`);
    check(Math.abs(y2 - y1) <= 2, `and does not follow the stream (${y1} → ${y2})`);

    await t.p.reload();
    await t.p.waitForFunction(() => document.querySelectorAll('#ai-log .ai-turn').length === 3, null, { timeout: 8000 }).catch(() => {});
    await t.p.waitForTimeout(700);
    const top2 = await qTop(t);
    check(top2 !== null && top2 >= 0 && top2 < 80, `reload: opens on the latest question (${top2}px under the header)`);

    await t.p.evaluate(() => app.switchTab('explore')); await t.p.waitForTimeout(500);
    await t.p.evaluate(() => app.switchTab('dashboard')); await t.p.waitForTimeout(800);
    const top3 = await qTop(t);
    check(top3 !== null && top3 >= 0 && top3 < 80, `back to Utama: opens on the latest question (${top3}px under the header)`);
    await t.ctx.close();
  }

  // ---- "Mula semula" and "Buat asal"
  {
    const t = await page(browser, { bodies: three() });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await askAndWait(t, 'Ada yang lebih ringan?');
    const saved = await t.p.evaluate(() => sessionStorage.getItem('siswaSpecs_aiChat'));
    await t.p.click('#ai-answer [data-act="ai-new"]');
    await t.p.waitForTimeout(300);
    const toast = await t.p.evaluate(TOAST_NOW);
    check(toast.show && toast.text === 'Sedia untuk soalan baharu' && toast.btn === 'Kembali ke perbualan', `one tap clears, with "Sedia untuk soalan baharu" and "Kembali ke perbualan" (${JSON.stringify(toast)})`);
    check(await t.p.evaluate(() => advisor.state.items.length === 0 && !document.getElementById('hero').classList.contains('is-compact')), 'the chat is cleared and the full hero is back');
    await t.p.click(TOAST_ACTION);
    await t.p.waitForTimeout(300);
    const back = await t.p.evaluate(() => ({ turns: document.querySelectorAll('#ai-log .ai-turn').length, compact: document.getElementById('hero').classList.contains('is-compact'),
      moving: /is-leaving|is-moving|is-entering/.test(document.getElementById('hero').className), stored: sessionStorage.getItem('siswaSpecs_aiChat') }));
    check(back.turns === 2 && back.compact && !back.moving, `"Buat asal" brings the whole thread back at once (${JSON.stringify({ ...back, stored: undefined })})`);
    check(back.stored === saved, 'and the stored conversation with it');
    await askAndWait(t, 'Lagi pilihan');
    const msgs = t.sent.agent[t.sent.agent.length - 1].messages.filter((m) => m.role === 'user').map((m) => m.content);
    check(msgs.join('|') === 'Kejuruteraan RM3000|Ada yang lebih ringan?|Lagi pilihan', `a follow-up after "Buat asal" carries the whole conversation (${msgs.join('|')})`);

    // A new question after "Mula semula" retires the undo
    await t.p.click('#ai-answer [data-act="ai-new"]'); await t.p.waitForTimeout(300);
    await askAndWait(t, 'Soalan baru');
    check(!(await t.p.evaluate(TOAST_NOW)).btn, 'asking again hides "Buat asal"');
    check(await t.p.evaluate(() => document.querySelectorAll('#ai-log .ai-turn').length) === 1, 'the new chat has only its own turn');
    await t.ctx.close();
  }

  // ---- Answer card buttons, desktop
  {
    const t = await page(browser, { bodies: [run(say('Dua.'), cards([SHOP('1'), SHOP('2')]))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    const r = await t.p.evaluate(() => {
      const c = document.querySelector('#ai-log .ai-card');
      const btns = [...c.querySelectorAll('.ai-card-actions > *')];
      const why = c.querySelector('[data-act="ai-why"]'), cmp = c.querySelector('[data-act="ai-compare"]');
      const box = (e) => { const x = e.getBoundingClientRect(); return { l: Math.round(x.left), t: Math.round(x.top), w: Math.round(x.width), h: Math.round(x.height) }; };
      return { n: btns.length, boxes: btns.map(box), cls: btns.map((b) => b.classList.contains('btn-secondary')),
        why: { tag: why.tagName, text: why.innerText.trim(), icon: !!why.querySelector('svg[aria-hidden="true"]'), exp: why.getAttribute('aria-expanded') },
        cmp: { text: cmp.innerText.trim(), icon: !!cmp.querySelector('svg[aria-hidden="true"]') },
        fit: btns.every((b) => (() => { const x = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b); const c = g.getBoundingClientRect(); return c.left >= x.left + 1 && c.right <= x.right - 1; })()),
        shop: { text: c.querySelector('.ai-card-shop').textContent.trim(), icon: !!c.querySelector('.ai-card-shop img.shop-icon[src$="/assets/icons/shopee.png"]') && !c.querySelector('.ai-card-shop svg') },
        glyph: /[↗→+]/.test(document.getElementById('ai-answer').innerText.replace(/RM[\d,]+/g, '')) };
    });
    check(r.n === 3 && r.cls.every(Boolean), `three outlined buttons (${r.n})`);
    const [a, b2, c2] = r.boxes;
    check(a.t === b2.t && b2.t === c2.t && Math.max(a.w, b2.w, c2.w) - Math.min(a.w, b2.w, c2.w) <= 2 && a.h === b2.h && b2.h === c2.h, `in one row, equal size (${JSON.stringify(r.boxes)})`);
    check(r.why.tag === 'BUTTON' && r.why.text === 'Kenapa ini?' && r.why.icon && r.why.exp === 'false', `"Kenapa ini?" is a button with a chevron (${JSON.stringify(r.why)})`);
    check(r.cmp.text === 'Bandingkan' && r.cmp.icon, `"Bandingkan" has an icon, no "+" (${JSON.stringify(r.cmp)})`);
    check(r.fit, 'no label overflows its button');
    check(r.shop.text === 'Lihat di Shopee' && r.shop.icon, `the shop line has the Shopee logo (${JSON.stringify(r.shop)})`);
    check(!r.glyph, 'no "↗", "→" or "+" glyphs in the answer');
    const turn = (sel) => t.p.$eval(sel, (e) => getComputedStyle(e.querySelector('svg')).transform);
    const sel = '#ai-log .ai-card [data-act="ai-why"]';
    const closed = await turn(sel);
    await t.p.click(sel);
    const opened = await turn(sel);
    check(closed === 'none' && opened !== 'none', `the chevron turns when open (${closed} → ${opened})`);
    check(await t.p.$eval(sel, (e) => e.getAttribute('aria-expanded') === 'true' && e.classList.contains('is-open')), 'open: aria-expanded and the pressed look');
    await t.ctx.close();
  }

  // ---- Phones
  for (const width of [360, 390]) {
    const t = await page(browser, { width, bodies: [run(say('Dua.'), cards([SHOP('1'), SHOP('2')]))] });
    await t.p.setViewportSize({ width, height: 800 });
    await askAndWait(t, 'Kejuruteraan RM3000');
    const r = await t.p.evaluate(() => {
      const c = document.querySelector('#ai-log .ai-card');
      const btns = [...c.querySelectorAll('.ai-card-actions > *')];
      const cr = c.getBoundingClientRect();
      return { texts: btns.map((b) => b.innerText.trim()), tops: btns.map((b) => Math.round(b.getBoundingClientRect().top)), hs: btns.map((b) => b.getBoundingClientRect().height),
        fit: btns.every((b) => (() => { const x = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b); const c = g.getBoundingClientRect(); return c.left >= x.left + 1 && c.right <= x.right - 1; })()), inside: btns.every((b) => { const x = b.getBoundingClientRect(); return x.left >= cr.left - 0.5 && x.right <= cr.right + 0.5; }),
        page: document.documentElement.scrollWidth <= innerWidth,
        bubble: (() => { const q = document.querySelector('#ai-log .ai-question').getBoundingClientRect(); return q.right <= innerWidth && q.left >= 0; })() };
    });
    check(r.texts.join('|') === 'Kenapa?|Bandingkan|Kongsi', `${width}px: short labels (${r.texts.join('|')})`);
    check(new Set(r.tops).size === 1 && r.hs.every((h) => h >= 44), `${width}px: one row of 44px buttons (${r.tops} / ${r.hs})`);
    check(r.fit && r.inside && r.page, `${width}px: nothing overflows (${JSON.stringify(r)})`);
    check(r.bubble, `${width}px: the bubble stays on screen`);
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
