// Answer screen in the Compact hero (docs/specs/hero-redesign.md, "Answer
// screen", owner approved 2026-12-05):
// - The Ask box sits at the bottom, like an AI chat: it sticks to the bottom
//   of the screen inside the box, and rests at the box's end when the answer
//   is short. It clears the bottom bar (phones) and the compare bar.
// - No "Tanya lagi" pill. "Chat baharu" is a button at the top right.
// - Order: "Chat baharu", the Chat thread (chat-thread.cjs), chips,
//   disclaimer, status line, then the Ask box.
// - All cards over budget: "Tiada dalam bajet RM 3,000. Ini yang paling hampir:".
// - The card's shop line reads "Lihat di Shopee" with the Shopee logo (shop-icons spec), underlined,
//   accent colour.
// - Reply text is at most 65ch wide.
// - The disclaimer is "AI boleh silap." when the turn has cards.
// - The Ask box slides down on the first question.
// - A follow-up scrolls once so the new question is at the top.
// - After an answer the cursor goes back to the box on desktop, never on phones.
// - Phones: the bottom bar hides while the Ask box has focus.
// - Centred column (owner, 2026-12-06): on desktop the answer sits in one
//   column up to 720px, centred in the box; the Ask box input lines up with
//   it (the strip stays full width); "Chat baharu" is at its right edge.
//   (Chat thread, 2026-12-06: the question is a bubble per turn.)
//   Cards go two per row (one card is not squeezed to a third).
const { chromium } = require('playwright');
const { L, tool, say, run, page, askAndWait, check, failures } = require('./motion-chat.cjs');

const LONG = 'Ini cadangan saya untuk kursus anda. '.repeat(40);
const cards = (ls, budgetRm = 3000) => tool('c1', 'show_laptops', { listings: ls, pricesAsOf: '2026-12-01', category: 'Engineering', budgetRm });
const rect = (t, sel) => t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; });
const COPY = '#hero .hero-copy';

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop: layout, order, copy
  {
    const t = await page(browser, { bodies: [
      run(say(LONG), cards([L('1', { overBudget: true, priceRm: 3199 }), L('2', { overBudget: true, priceRm: 3499 })])),
      run(say('Ringkas.')),
      run(say(LONG), cards([L('3'), L('4', { overBudget: true })])),
    ] });
    check(!(await t.p.$('#ai-again')), 'no "Tanya lagi" pill on the page');
    const label = await t.p.getAttribute('#ai-answer', 'aria-label');
    check(label === 'Jawapan SiswaSpecs AI', `the answer area is labelled "Jawapan SiswaSpecs AI" for screen readers (${label})`);
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.evaluate(() => window.scrollTo(0, 0)); await t.p.waitForTimeout(200);

    const vh = await t.p.evaluate(() => innerHeight);
    const c = await rect(t, COPY);
    check(Math.abs(c.bottom - vh) <= 2, `long answer: the Ask box sticks to the bottom of the screen (${Math.round(c.bottom)} vs ${vh})`);
    const look = await t.p.$eval(COPY, (e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, bt: s.borderTopWidth + ' ' + s.borderTopStyle, bb: s.borderBottomWidth }; });
    check(!/rgba\(0, 0, 0, 0\)|transparent/.test(look.bg), `the Ask box strip is solid (${look.bg})`);
    check(look.bt === '1px solid' && look.bb === '0px', `a thin line above the strip, none under it (${look.bt} / ${look.bb})`);

    await t.p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await t.p.waitForTimeout(200);
    const a = await rect(t, '#ai-answer'), c2 = await rect(t, COPY), h = await rect(t, '#hero');
    check(c2.top >= a.bottom - 1 && Math.abs(c2.bottom - h.bottom) <= 2, `scrolled to the end: the Ask box follows the answer at the box's end (${Math.round(c2.top - a.bottom)}px, ${Math.round(h.bottom - c2.bottom)}px)`);

    // "Chat baharu", top right, in the chat header
    const row = await t.p.evaluate(() => {
      const log = document.getElementById('ai-log'), b = document.querySelector('#ai-answer [data-act="ai-new"]');
      const lr = log.getBoundingClientRect(), br = b.getBoundingClientRect();
      return { btn: b.tagName === 'BUTTON' && b.classList.contains('btn-secondary'), icon: !!b.querySelector('svg'), text: b.textContent.trim(),
        // In the chat header, before the thread (the header sticks, so on
        // screen it can sit over a scrolled thread), at the column's right edge.
        above: !!b.closest('.ai-answer-head') && !!(b.closest('.ai-answer-head').compareDocumentPosition(log) & Node.DOCUMENT_POSITION_FOLLOWING),
        right: Math.abs(br.right - lr.right) <= 1.5, h: br.height };
    });
    check(row.btn && row.icon && row.text === 'Chat baharu', `"Chat baharu" is a button with an icon (${JSON.stringify(row)})`);
    check(row.above && row.right, '"Chat baharu" sits at the top right, in the chat header above the thread');
    check(row.h >= 44, `"Chat baharu" is a 44px target (${row.h})`);

    // Over budget (tanya-decision-flow spec): no line above the cards; each
    // card says what it is and by how much, from the payload.
    const over = await t.p.$$eval('#ai-log .ai-cards .ai-card', (els) => els.map((c) => ({ kicker: (c.querySelector('.ai-card-kicker') || {}).textContent,
      badge: (c.querySelector('.ai-badge-over') || {}).textContent, note: !!c.closest('.ai-cards').querySelector('.ai-over-note') })));
    check(over.length === 2 && over.every((c) => !c.note && c.kicker === 'Termurah yang memenuhi minimum Kejuruteraan'), `all over budget: each card is "Termurah yang memenuhi minimum Kejuruteraan", no line above (${JSON.stringify(over)})`);
    check(over[0] && over[0].badge === 'Lebih RM 199 daripada bajet' && over[1].badge === 'Lebih RM 499 daripada bajet', `the badge says the gap from the payload (${over.map((c) => c.badge)})`);
    const shop = await t.p.$eval('.ai-card-shop', (e) => { const s = getComputedStyle(e); return { text: e.textContent, icon: !!e.querySelector('img.shop-icon[src$="/assets/icons/shopee.png"]') && !e.querySelector('svg'), deco: s.textDecorationLine, color: s.color, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent-deep').trim(), inLink: !!e.closest('a.ai-card-head') }; });
    check(shop.text === 'Lihat di Shopee' && shop.icon && shop.deco.includes('underline') && shop.inLink, `the shop line is a visible link (${JSON.stringify(shop)})`);
    const accent = await t.p.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--accent-deep)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    check(shop.color === accent, `the shop line is in the accent colour (${shop.color} vs ${accent})`);

    // Reply width and disclaimer
    const rw = await t.p.$eval('#ai-log .ai-reply', (e) => ({ w: e.getBoundingClientRect().width, fs: parseFloat(getComputedStyle(e).fontSize) }));
    check(rw.w <= rw.fs * 65 * 0.7, `the reply is at most 65ch wide (${Math.round(rw.w)}px)`);
    check((await t.p.textContent('.ai-disclaimer')).trim() === 'AI boleh silap.', 'a turn with cards: the disclaimer is "AI boleh silap."');

    // Order inside the box
    const order = await t.p.evaluate(() => {
      const els = ['#ai-answer [data-act="ai-new"]', '#ai-log', '.ai-disclaimer', '#ai-status', '#hero-ask'].map((s) => document.querySelector(s));
      return els.every((e, i) => i === 0 || (els[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING));
    });
    check(order, 'order: Chat baharu, thread, disclaimer, status, Ask box');

    // A plain reply keeps the full disclaimer; a short answer leaves the box at its end
    await askAndWait(t, 'ok');
    check((await t.p.textContent('.ai-disclaimer')).trim() === 'AI boleh silap. Sahkan spesifikasi dan harga di kedai sebelum beli.', 'a turn without cards keeps the full disclaimer');
    const a3 = await rect(t, '#ai-answer'), c3 = await rect(t, COPY), h3 = await rect(t, '#hero');
    check(c3.top >= a3.bottom - 1 && Math.abs(c3.bottom - h3.bottom) <= 2, `short answer: the Ask box rests at the box's end (${Math.round(c3.top - a3.bottom)}px)`);
    check(await t.p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input'), 'desktop: the cursor is in the Ask box after an answer');

    // Some over budget: no line
    await askAndWait(t, 'lagi');
    check(await t.p.$$eval('#ai-log .ai-turn', (ts) => !ts[ts.length - 1].querySelector('.ai-card-kicker')), 'only some cards over budget: no "Termurah…" label in that turn');

    // Status line directly above the Ask box
    await t.p.evaluate(() => advisor.setStatus('limited')); await t.p.waitForTimeout(150);
    await t.p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await t.p.waitForTimeout(150);
    const s = await rect(t, '#ai-status'), c4 = await rect(t, COPY);
    check(s.height > 0 && c4.top - s.bottom >= 0 && c4.top - s.bottom < 40, `the status line sits right above the Ask box (${Math.round(c4.top - s.bottom)}px)`);
    await t.ctx.close();
  }

  // ---- Desktop: the compare bar, follow-up scroll, chip refocus, slide down
  {
    const t = await page(browser, { bodies: [run(say(LONG), cards([L('1'), L('2')])), run(say(LONG), cards([L('3'), L('4')]))] });
    let dy = null;
    await t.p.fill('#hero-input', 'Kejuruteraan RM3000');
    await t.p.press('#hero-input', 'Enter');
    for (let i = 0; i < 40 && dy === null; i++) {
      dy = await t.p.evaluate(() => { const a = document.getElementById('hero-ask').getAnimations().find((x) => x.effect && x.effect.getKeyframes()[0].transform); if (!a) return null; const m = /translate\([^,]+,\s*(-?[\d.]+)px/.exec(a.effect.getKeyframes()[0].transform); return m ? Number(m[1]) : 0; });
      if (dy === null) await t.p.waitForTimeout(25);
    }
    check(dy !== null && dy < 0, `the first question slides the Ask box down (starts ${dy}px from its new place)`);
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming'); await t.p.waitForTimeout(700);

    await t.p.evaluate(() => document.getElementById('shortlist-bar').classList.remove('hidden')); await t.p.waitForTimeout(200);
    await t.p.evaluate(() => window.scrollTo(0, 0)); await t.p.waitForTimeout(200);
    const bar = await rect(t, '#shortlist-bar'), c = await rect(t, COPY);
    check(c.bottom <= bar.top + 1 && bar.top - c.bottom < 4, `desktop: the Ask box sits just above the compare bar (${Math.round(bar.top - c.bottom)}px)`);
    await t.p.evaluate(() => document.getElementById('shortlist-bar').classList.add('hidden'));

    // A follow-up chip: one scroll to the new question, cursor back in the box.
    // The earlier turn sits above the new question.
    await t.p.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); }); await t.p.waitForTimeout(200);
    // What happened, for a failure message: scroll positions and the
    // scroll call itself.
    await t.p.evaluate(() => {
      window.__trace = [];
      const t0 = performance.now(), at = () => Math.round(performance.now() - t0);
      window.addEventListener('scroll', () => window.__trace.push(`${at()}ms y=${Math.round(scrollY)}`), { passive: true });
      const orig = advisor.scrollToQuestion.bind(advisor);
      advisor.scrollToQuestion = function () {
        const qs = document.querySelectorAll('#ai-log .ai-question'), head = qs[qs.length - 1];
        window.__trace.push(`${at()}ms call y=${Math.round(scrollY)} head=${head ? Math.round(head.getBoundingClientRect().top) : 'none'} op=${head && head.offsetParent ? 1 : 0} docH=${document.documentElement.scrollHeight}`);
        orig();
        window.__trace.push(`${at()}ms after y=${Math.round(scrollY)}`);
      };
    });
    await t.p.click('.ai-followups .ai-chip:has-text("Ada lebih murah?")');
    await t.p.waitForTimeout(700);
    const trace = await t.p.evaluate(() => window.__trace.slice(0, 12).join(' | '));
    const q1 = await t.p.evaluate(() => { const qs = document.querySelectorAll('#ai-log .ai-question'); const q = qs[qs.length - 1].getBoundingClientRect().top;
      return { top: q - document.querySelector('.navbar').getBoundingClientRect().bottom, belowHead: q - document.querySelector('.ai-answer-head').getBoundingClientRect().bottom }; }), y1 = await t.p.evaluate(() => scrollY);
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming'); await t.p.waitForTimeout(300);
    const y2 = await t.p.evaluate(() => scrollY);
    check(q1.belowHead >= 0, `the new question is not hidden under the sticky chat header (${Math.round(q1.belowHead)}px below it)`);
    check(q1.top >= 0 && q1.top < 110, `a follow-up scrolls the new question to the top of the screen, under the header (${Math.round(q1.top)}px; ${trace})`);
    check(Math.abs(y2 - y1) <= 2, `and does not follow the streaming text (${y1} → ${y2})`);
    check(await t.p.evaluate(() => document.activeElement && document.activeElement.id === 'hero-input'), 'desktop, after a chip: the cursor is back in the Ask box');
    // The page never scrolls along with the stream: no scroll anchoring on
    // Utama while the Answer shows (CI scrolled 18 → 747 without this);
    // other pages keep it.
    const anchor = () => t.p.evaluate(() => getComputedStyle(document.documentElement).overflowAnchor);
    check(await anchor() === 'none', 'Utama with an answer: no scroll anchoring');
    await t.p.evaluate(() => app.switchTab('explore')); await t.p.waitForTimeout(400);
    check(await anchor() === 'auto', 'other pages keep scroll anchoring');
    await t.ctx.close();
  }

  // ---- Desktop: the centred column and the card grid (1, 2, 3 cards)
  {
    const t = await page(browser, { bodies: [run(say(LONG), cards([L('1')])), run(say('Dua.'), cards([L('2'), L('3')])), run(say('Tiga.'), cards([L('4'), L('5'), L('6')]))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    const g = await t.p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const h = r('#hero'), log = r('#ai-log'), head = r('.ai-answer-head'), input = r('#hero-ask'), strip = r('#hero .hero-copy'), btn = r('#ai-answer [data-act="ai-new"]');
      const q = r('#ai-log .ai-question');
      return { hl: h.left, hr: h.right, hw: h.width, ll: log.left, lr: log.right, lw: log.width, headL: head.left, headR: head.right, qR: q.right,
        il: input.left, ir: input.right, sl: strip.left, sr: strip.right, btnR: btn.right };
    });
    check(g.lw <= 721 && g.lw >= 700, `the answer column is up to 720px (${Math.round(g.lw)})`);
    check(Math.abs((g.ll - g.hl) - (g.hr - g.lr)) <= 2, `the column is centred in the box (${Math.round(g.ll - g.hl)} / ${Math.round(g.hr - g.lr)})`);
    // Chat header (owner, 2026-12-28): a band across the whole box, with
    // "SiswaSpecs AI" and an outlined "Chat baharu" lined up with the column.
    check(g.headL <= g.hl + 2 && g.headR >= g.hr - 2, `the chat header spans the box (${Math.round(g.headL)}–${Math.round(g.headR)} vs ${Math.round(g.hl)}–${Math.round(g.hr)})`);
    check(Math.abs(g.qR - g.lr) <= 1, 'the question bubble lines up with the column');
    check(Math.abs(g.btnR - g.lr) <= 1.5, `"Chat baharu" ends where the column does (${Math.round(g.btnR)})`);
    const hd = await t.p.evaluate(() => { const b = document.querySelector('#ai-answer [data-act="ai-new"]'); const cs = getComputedStyle(b);
      return { title: document.querySelector('.ai-answer-title').textContent.trim(), border: cs.borderTopColor, bg: cs.backgroundColor }; });
    check(hd.title === 'SiswaSpecs AI', `the header names SiswaSpecs AI (${hd.title})`);
    check(/rgba\(0, 0, 0, 0\)|transparent/.test(hd.bg) && !/rgba\(0, 0, 0, 0\)|transparent/.test(hd.border), `"Chat baharu" is outlined, no fill (${hd.bg} / ${hd.border})`);
    check(Math.abs(g.il - g.ll) <= 1 && Math.abs(g.ir - g.lr) <= 1, `the Ask box lines up with the column (${Math.round(g.il)}–${Math.round(g.ir)} vs ${Math.round(g.ll)}–${Math.round(g.lr)})`);
    check(g.sl <= g.hl + 2 && g.sr >= g.hr - 2, 'the Ask box strip stays the full width of the box');

    const grid = () => t.p.$$eval('#ai-log .ai-turn', (ts) => [...ts[ts.length - 1].querySelectorAll('.ai-card')].map((c) => { const r = c.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width) }; }));
    const one = await grid();
    check(one.length === 1 && Math.abs(one[0].w - g.lw) <= 2 && Math.abs(one[0].l - g.ll) <= 1, `one card: the full column (tanya-decision-flow spec) (${JSON.stringify(one)})`);
    await askAndWait(t, 'dua');
    const two = await grid();
    check(two.length === 2 && two[0].t === two[1].t && two[1].l > two[0].l, `two cards side by side (${JSON.stringify(two)})`);
    await askAndWait(t, 'tiga');
    const three = await grid();
    check(three.length === 3 && three[0].t === three[1].t && three[2].t > three[0].t && Math.abs(three[2].l - three[0].l) <= 1, `three cards: two per row, the third on the left below (${JSON.stringify(three)})`);
    await t.ctx.close();
  }

  // ---- Phone
  {
    const t = await page(browser, { width: 390, bodies: [run(say(LONG), cards([L('1'), L('2')])), run(say(LONG), cards([L('3'), L('4')]))] });
    await t.p.setViewportSize({ width: 390, height: 844 });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); }); await t.p.waitForTimeout(450); // the bar returns 300ms after blur
    const nav = await rect(t, '#bottom-nav'), c = await rect(t, COPY);
    check(c.bottom <= nav.top + 1 && nav.top - c.bottom < 4, `phone: the Ask box sits just above the bottom bar (${Math.round(nav.top - c.bottom)}px)`);
    const row = await t.p.evaluate(() => { const l = document.getElementById('ai-log').getBoundingClientRect(), b = document.querySelector('#ai-answer [data-act="ai-new"]').getBoundingClientRect(); return b.bottom <= l.top + 1 && Math.abs(b.right - l.right) <= 1; });
    check(row, 'phone: "Chat baharu" stays at the top right');

    await t.p.evaluate(() => document.getElementById('shortlist-bar').classList.remove('hidden')); await t.p.waitForTimeout(250);
    const bar = await rect(t, '#shortlist-bar'), c2 = await rect(t, COPY);
    check(c2.bottom <= bar.top + 1 && bar.top - c2.bottom < 4, `phone: the Ask box sits just above the compare bar (${Math.round(bar.top - c2.bottom)}px)`);
    await t.p.evaluate(() => document.getElementById('shortlist-bar').classList.add('hidden'));

    await t.p.focus('#hero-input'); await t.p.waitForTimeout(150);
    const typing = await t.p.evaluate(() => ({ nav: getComputedStyle(document.getElementById('bottom-nav')).display, bottom: document.querySelector('#hero .hero-copy').getBoundingClientRect().bottom, vh: innerHeight }));
    check(typing.nav === 'none' && Math.abs(typing.bottom - typing.vh) <= 2, `phone: while typing the bottom bar hides and the box drops to the edge (${JSON.stringify(typing)})`);
    await t.p.evaluate(() => document.activeElement.blur()); await t.p.waitForTimeout(450);
    check(await t.p.$eval('#bottom-nav', (e) => getComputedStyle(e).display) !== 'none', 'phone: the bottom bar comes back after typing');


    await t.p.click('.ai-followups .ai-chip:has-text("Ada lebih murah?")');
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming'); await t.p.waitForTimeout(300);
    check(await t.p.evaluate(() => !document.activeElement || document.activeElement.id !== 'hero-input'), 'phone: the cursor does not jump into the box after an answer');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
