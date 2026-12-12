// Peer summary (docs/specs/peer-summary.md, owner approved 2026-12-10).
// - A strip above the AI's reply: "3 pelajar Culinary Arts Management dah
//   kongsi laptop", built from the advisor's show_peers payload, never from
//   AI text. Once per chat. Tapping it opens Teroka on those reviews: every
//   spelling of the course, in that category. Back on Utama the chat is as
//   it was.
// - Category fallback: the category's own name, and the category filter.
// - Nobody yet (scope "none"): no strip, the category's "Belum ada pelajar …"
//   line and a "Tulis pengalaman anda" button that opens the review form.
//   Once per chat. (Placement: tanya-decision-flow.md, below the cards.)
// - Card badge from listing.peers: "2 pelajar Culinary Arts Management guna";
//   none on Quick Match's copy of the card.
// - English wording, singular and plural. Other students' text is text.
// - Phones: 44px targets, no sideways scroll at 320px.
const { chromium } = require('playwright');
const { FIXTURE } = require('../fixtures/fixture-api.cjs');
const { L, tool, say, run, page, askAndWait, check, failures } = require('./motion-chat.cjs');

const BASE = FIXTURE.submissions[0];
const SUB = (id, course, cat = 'Business-Humanities') => ({ ...BASE, id, course, courseCategory: cat, name: 'Pelajar ' + id });
const SUBMISSIONS = [
  SUB('c1', 'Science in Culinary Arts Management'),
  SUB('c2', 'Culinary Arts Management (Hons)'),
  SUB('c3', 'Bachelor of  Culinary Arts Management'),
  SUB('h1', 'Hospitality Management'),
  SUB('x1', 'Culinary Arts Management', 'Art-Design'), // same course name, other category
  ...FIXTURE.submissions.filter((s) => s.courseCategory === 'CS').slice(0, 2),
];
const COURSE = { scope: 'course', category: 'Business-Humanities', label: 'Culinary Arts Management', students: 3,
  searchTerms: ['Bachelor of  Culinary Arts Management', 'Culinary Arts Management (Hons)', 'Science in Culinary Arts Management'] };
const peers = (p, id = 'p1') => tool(id, 'show_peers', p);
const cards = (ls) => tool('c1', 'show_laptops', { listings: ls, pricesAsOf: '2026-12-01', category: 'Business-Humanities', budgetRm: 3000 });

const strip = (t) => t.p.evaluate(() => {
  const s = document.querySelectorAll('#ai-log .ai-peers');
  const el = s[0];
  if (!el) return { n: 0 };
  const turn = el.closest('.ai-turn');
  const kids = [...turn.children];
  const reply = turn.querySelector('.ai-reply');
  const box = el.closest('.ai-review-prompt') || el;
  const r = el.getBoundingClientRect();
  return { n: s.length, tag: el.tagName, text: el.textContent.replace(/\s+/g, ' ').trim(),
    beforeReply: !reply || kids.indexOf(box) < kids.indexOf(reply), afterQuestion: kids.indexOf(box) > kids.indexOf(turn.querySelector('.ai-question')),
    afterCards: (() => { const c = turn.querySelectorAll(':scope > .ai-cards'); return c.length ? c[c.length - 1].nextElementSibling === box : null; })(),
    write: !!(el.closest('.ai-review-prompt') && el.closest('.ai-review-prompt').querySelector('.ai-peers-invite')),
    h: Math.round(r.height), icon: !!el.querySelector('svg') };
});
(async () => {
  const browser = await chromium.launch();

  // ---- Same course: strip above the reply, once per chat, opens Teroka
  {
    const t = await page(browser, { submissions: SUBMISSIONS, bodies: [
      // The model may write before or after calling show_peers: the strip is above the reply either way.
      run(say('Tiga pelajar Culinary Arts dah kongsi. Berapa bajet anda?'), peers(COURSE)),
      run(peers({ ...COURSE, students: 9 }, 'p2'), say('Ini pilihan.')),
    ] });
    await askAndWait(t, 'Science in Culinary Arts Management');
    let s = await strip(t);
    check(s.n === 1 && s.tag === 'BUTTON', `one strip, a button (${JSON.stringify(s)})`);
    check(s.text === '3 pelajar Culinary Arts Management dah kongsi laptop', `strip text from the payload (${s.text})`);
    // Tanya decision flow: no cards in this turn, so it comes after the text.
    check(!s.beforeReply && s.afterQuestion, 'with no cards, the strip sits after the reply');
    check(s.write, 'a "Tulis pengalaman anda" button sits with the count');
    check(s.icon, 'the strip has a line icon, not an emoji');
    await askAndWait(t, 'RM3000');
    s = await strip(t);
    check(s.n === 1 && s.text.startsWith('3 '), `still one strip after a second show_peers (${s.n}, ${s.text})`);

    await t.p.click('#ai-log .ai-peers');
    await t.p.waitForFunction(() => app.state.activeTab === 'explore', null, { timeout: 5000 }).catch(() => {});
    const f = await t.p.evaluate(() => ({ tab: app.state.activeTab, search: document.getElementById('search-input').value,
      cat: document.getElementById('filter-category').value, brand: document.getElementById('filter-brand').value,
      sub: app.state.activeSubtab }));
    check(f.tab === 'explore' && f.sub === 'reviews', `tapping opens Teroka on reviews (${f.tab}/${f.sub})`);
    check(f.search === 'Culinary Arts Management' && f.cat === 'Business-Humanities' && f.brand === 'all',
      `search is the course, filter is its category (${JSON.stringify(f)})`);
    await t.p.waitForTimeout(300);
    const shown = await t.p.evaluate(() => [...document.querySelectorAll('#view-explore .user-name')]
      .filter((el) => el.offsetParent !== null).map((el) => el.textContent).join('|'));
    const has = (name) => shown.includes(name);
    check(has('Pelajar c1') && has('Pelajar c2') && has('Pelajar c3'), 'every spelling of the course is listed (c1, c2, c3)');
    check(!has('Pelajar h1') && !has('Pelajar x1'), 'not Hospitality, not the same name in another category');

    await t.p.evaluate(() => app.switchTab('dashboard'));
    await t.p.waitForTimeout(300);
    const back = await t.p.evaluate(() => ({ turns: document.querySelectorAll('#ai-log .ai-turn').length,
      strip: !!document.querySelector('#ai-log .ai-peers'), visible: !document.getElementById('ai-answer').classList.contains('hidden') }));
    check(back.turns === 2 && back.strip && back.visible, `back on Utama the chat is as it was (${JSON.stringify(back)})`);

    await t.p.reload();
    await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 15000 }).catch(() => {});
    await t.p.waitForTimeout(300);
    s = await strip(t);
    check(s.n === 1 && s.text.startsWith('3 pelajar'), `the strip survives a reload (${s.n})`);
    check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
    await t.ctx.close();
  }

  // ---- Category fallback, unsafe text, invite
  {
    const t = await page(browser, { submissions: SUBMISSIONS, bodies: [
      run(peers({ scope: 'category', category: 'Business-Humanities', label: 'Business-Humanities', students: 4, searchTerms: [] }), say('Belum ada pelajar Food Service.')),
    ] });
    await askAndWait(t, 'Food Service Management');
    const s = await strip(t);
    const label = await t.p.evaluate(() => app.categoryLabel('Business-Humanities'));
    check(s.text === `4 pelajar ${label} dah kongsi laptop`, `category strip uses the category's own name (${s.text})`);
    await t.p.click('#ai-log .ai-peers');
    await t.p.waitForTimeout(300);
    const f = await t.p.evaluate(() => ({ search: document.getElementById('search-input').value, cat: document.getElementById('filter-category').value }));
    check(f.search === '' && f.cat === 'Business-Humanities', `category strip: empty search, category filter (${JSON.stringify(f)})`);
    await t.ctx.close();
  }
  {
    const evil = '<img src=x onerror="window.__pwned=1">';
    const t = await page(browser, { bodies: [
      run(peers({ ...COURSE, label: evil, students: 2 }), say('Ok.')),
    ] });
    await askAndWait(t, 'Kursus pelik');
    const r = await t.p.evaluate(() => ({ img: !!document.querySelector('#ai-log .ai-peers img'), pwned: !!window.__pwned,
      text: (document.querySelector('#ai-log .ai-peers') || {}).textContent }));
    check(!r.img && !r.pwned && r.text.includes('<img'), `other students' course text is shown as text (${JSON.stringify(r)})`);
    await t.ctx.close();
  }
  {
    const t = await page(browser, { bodies: [
      run(peers({ scope: 'category', category: 'Business-Humanities', label: 'x', students: 0 }), say('Ok.')),
    ] });
    await askAndWait(t, 'Kursus');
    check((await strip(t)).n === 0, 'a payload with 0 students shows nothing');
    await t.ctx.close();
  }
  {
    const t = await page(browser, { bodies: [
      run(peers({ scope: 'none', category: 'Health-Medicine' }), say('Belum ada pelajar kursus ini berkongsi. Berapa bajet anda?')),
      run(peers({ scope: 'none', category: 'Health-Medicine' }, 'p2'), say('Ok.')),
    ] });
    await askAndWait(t, 'Kejururawatan');
    let inv = await t.p.$$eval('#ai-log .ai-peers-invite', (els) => els.map((e) => ({ tag: e.tagName, text: e.textContent.trim() })));
    check((await strip(t)).n === 0, 'nobody yet: no strip');
    check(inv.length === 1 && inv[0].tag === 'BUTTON' && inv[0].text === 'Tulis pengalaman anda', `nobody yet: "Tulis pengalaman anda" (${JSON.stringify(inv)})`);
    const none = await t.p.$eval('#ai-log .ai-review-prompt', (b) => ({ title: (b.querySelector('h3') || {}).textContent, text: (b.querySelector('.ai-review-prompt-text') || {}).textContent,
      shown: b.getBoundingClientRect().height > 0 && getComputedStyle(b).display !== 'none', details: !!b.closest('details') }));
    const hl = await t.p.evaluate(() => app.categoryLabel('Health-Medicine'));
    check(none.title === `Pengalaman pelajar ${hl}` && none.text === `Belum ada pelajar ${hl} yang berkongsi pengalaman laptop di sini. Anda boleh jadi yang pertama!`,
      `nobody yet: says so for the category, in body text (${JSON.stringify(none)})`);
    check(none.shown && !none.details, 'nobody yet: visible without a click');
    await askAndWait(t, 'RM2000');
    inv = await t.p.$$eval('#ai-log .ai-peers-invite', (els) => els.length);
    check(inv === 1, `the invite shows once per chat (${inv})`);
    await t.p.click('#ai-log .ai-peers-invite');
    await t.p.waitForTimeout(300);
    check(await t.p.evaluate(() => app.state.activeTab === 'share'), 'the invite opens the review form');
    await t.ctx.close();
  }

  // ---- Card badges
  {
    const t = await page(browser, { bodies: [
      run(say('Ini pilihan.'), cards([
        L('1', { peers: { scope: 'course', label: 'Culinary Arts Management', students: 2 } }),
        L('2', { peers: { scope: 'category', label: 'Business-Humanities', students: 1 } }),
        L('3', { peers: null }),
      ])),
    ] });
    await askAndWait(t, 'Culinary Arts RM3000');
    const label = await t.p.evaluate(() => app.categoryLabel('Business-Humanities'));
    const badges = await t.p.$$eval('#ai-log .ai-card', (cs) => cs.map((c) => { const b = c.querySelector('.ai-card-peers'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : null; }));
    check(badges[0] === '2 pelajar Culinary Arts Management guna', `course badge (${badges[0]})`);
    check(badges[1] === `1 pelajar ${label} guna`, `category badge uses the category's name (${badges[1]})`);
    check(badges[2] === null, 'no badge without peers');
    const qm = await t.p.evaluate(() => !!advisor.buildCard({ id: 'q', name: 'Q', priceRm: 1, url: 'https://shopee.com.my/x-i.1.2', specs: {},
      peers: { scope: 'course', label: 'X', students: 2 } }, { clickSource: 'quickmatch', idPrefix: 'qm-' }).querySelector('.ai-card-peers'));
    check(!qm, 'Quick Match cards show no peer badge');
    await t.ctx.close();
  }

  // ---- English
  {
    const t = await page(browser, { path: '/en/', bodies: [
      run(peers(COURSE), say('Three students have shared.'), cards([L('1', { peers: { scope: 'course', label: 'Culinary Arts Management', students: 1 } })])),
    ] });
    await askAndWait(t, 'Culinary Arts Management');
    const s = await strip(t);
    check(s.text === '3 Culinary Arts Management students have shared their laptops', `English strip (${s.text})`);
    const one = await t.p.evaluate(() => advisor.peersText({ scope: 'course', label: 'Nursing', students: 1 }));
    check(one === '1 Nursing student has shared their laptop', `English singular (${one})`);
    const badge = await t.p.$eval('#ai-log .ai-card-peers', (b) => b.textContent.replace(/\s+/g, ' ').trim()).catch(() => null);
    check(badge === '1 Culinary Arts Management student uses this', `English badge, singular (${badge})`);
    const inv = await t.p.evaluate(() => tr('ai.peers-invite'));
    check(inv === 'Write about your laptop', `English invite (${inv})`);
    await t.ctx.close();
  }

  // ---- Course names: the same cleaning as the advisor (advisor/peers.py clean_course)
  {
    const t = await page(browser, {});
    const got = await t.p.evaluate(() => [
      'Science in Culinary Arts Management', 'Culinary Arts Management', 'culinary  arts management.',
      'Bachelor of Culinary Arts Management (Hons)', 'Ijazah Sarjana Muda Culinary Arts Management dengan Kepujian',
      'Hospitality Management', 'Sarjana Muda Sains Komputer', 'Bachelor of Computer Science (Hons)', 'Diploma in Accounting',
    ].map((c) => app.cleanCourse(c)));
    const want = ['culinary arts management', 'culinary arts management', 'culinary arts management',
      'culinary arts management', 'culinary arts management', 'hospitality management', 'komputer', 'computer science', 'accounting'];
    check(JSON.stringify(got) === JSON.stringify(want), `cleanCourse matches the advisor (${JSON.stringify(got)})`);
    await t.ctx.close();
  }

  // ---- Phones
  for (const width of [390, 320]) {
    const t = await page(browser, { width, bodies: [
      run(peers(COURSE), say('Tiga pelajar dah kongsi.')),
    ] });
    await askAndWait(t, 'Culinary Arts');
    const s = await strip(t);
    const wide = await t.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(s.h >= 44, `${width}px: the strip is at least 44px tall (${s.h})`);
    check(wide <= 0, `${width}px: no sideways scroll (${wide}px)`);
    await t.ctx.close();
  }
  {
    const t = await page(browser, { width: 390, bodies: [run(peers({ scope: 'none', category: 'CS' }), say('Belum ada.'))] });
    await askAndWait(t, 'Kursus');
    const h = await t.p.$eval('#ai-log .ai-peers-invite', (e) => Math.round(e.getBoundingClientRect().height)).catch(() => 0);
    check(h >= 44, `390px: the invite is at least 44px tall (${h})`);
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
