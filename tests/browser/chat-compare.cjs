// Comparing laptops in the chat (docs/specs/compare-in-chat.md): the card, its
// marks, the pick, the chips, and "Buka di Bandingkan".
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { L, tool, say, run, page, askAndWait, chipLabels, check, failures } = require('./motion-chat.cjs');
const { FIXTURE } = require('../fixtures/fixture-api.cjs');
const SHOTS = process.env.SHOTS;
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const IMG = 'https://down-my.img.susercontent.com/file/';

const X = (id, name, price, ram, disk, cpu, gpu, levels, extra = {}) => L(id, { name: name + ' laptop title', displayName: name, priceRm: price, imageUrl: IMG + 'sg-11134201-' + id,
  specs: { ramGb: ram, storageGb: disk, cpu, gpu, os: 'windows' }, levels, substituteFor: null, ...extra });
const A = X('a1', 'Acer Swift Go 14', 4999, 16, 1024, 'Core Ultra 7 155H', null, { cpu: 3, gpu: 0 });
const B = X('b1', 'ASUS Vivobook S14 OLED S5406M', 4841, 16, 512, 'Ultra 7 155H', null, { cpu: 3, gpu: 0 });
const C = X('c1', 'HP Victus 16-s0040AX', 3799, 16, 512, 'R5 7640HS', 'RTX4050 6GB', { cpu: 3, gpu: 2 });
const compare = (listings, extra = {}) => tool('x1', 'show_comparison', { listings, pick: null, category: null, budgetRm: null, pricesAsOf: '2026-12-24', ...extra });
const CARD = '#ai-log .ai-cmp';
const marks = (t) => t.p.$$eval(`${CARD} tbody tr`, (rows) => rows.map((r) => [...r.querySelectorAll('td')].map((d) => (d.querySelector('.ai-cmp-best') || { textContent: '' }).textContent.trim())));
const csp = (t) => t.ctx.route((u) => /^\/(en\/)?$|\.html$/.test(u.pathname), async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });

module.exports = { A, B, C, X, compare };
(async () => {
  if (require.main !== module) return;
  const browser = await chromium.launch();

  { // Two named laptops, course known.
    const t = await page(browser, { bodies: [run(compare([A, B], { pick: 'a1', category: 'CS', budgetRm: 5000 }), say('Saya pilih Acer Swift Go 14.')), run(say('Okay.'))] });
    await askAndWait(t, 'Banding Acer Swift dengan Vivobook, CS RM5000');
    check(await t.p.$$eval(CARD, (e) => e.length) === 1, 'one comparison card');
    check(await t.p.$eval('#ai-log .ai-turn', (n) => { const k = [...n.children].map((c) => c.className); return k.findIndex((c) => /ai-reply/.test(c)) < k.findIndex((c) => /ai-cmp/.test(c)); }), 'the reply comes before the card');
    check(JSON.stringify(await t.p.$$eval(`${CARD} .ai-cmp-name`, (e) => e.map((x) => x.textContent))) === JSON.stringify(['Acer Swift Go 14', 'ASUS Vivobook S14 OLED S5406M']), 'full names on the card');
    check(JSON.stringify(await t.p.$$eval(`${CARD} tbody th`, (e) => e.map((x) => x.textContent))) === JSON.stringify(['Harga', 'RAM', 'Storan', 'CPU', 'GPU']), 'five rows');
    const m = await marks(t);
    check(JSON.stringify(m) === JSON.stringify([['', 'Termurah'], ['', ''], ['Terbesar', ''], ['', ''], ['', '']]), 'best values marked, equal rows not ' + JSON.stringify(m));
    check(await t.p.$eval(CARD, (c) => [...c.querySelectorAll('tbody tr:first-child td')].map((d) => d.classList.contains('is-pick')).join()) === 'true,false', 'the pick column is tinted');
    check(/Pilihan AI/.test(await t.p.$eval(`${CARD} thead th:nth-child(2)`, (e) => e.textContent)), '"Pilihan AI" is over the pick');
    check(JSON.stringify(await chipLabels(t)) === JSON.stringify(['Ada lebih murah?', 'Yang lebih ringan?']), 'the usual chips below');
    check(/2 laptop/.test(await t.p.textContent('#ai-live')), 'a screen reader hears about the comparison');
    check(await t.p.$eval(`${CARD} .ai-cmp-shop`, (a) => a.target === '_blank' && /sponsored/.test(a.rel) && !!a.getAttribute('aria-label')), 'the shop link is a safe outside link');
    await askAndWait(t, 'terima kasih');
    check(JSON.stringify(t.sent.agent[1].forwardedProps.shownIds) === '["a1","b1"]', 'the next question carries the laptops on screen');
    check(!('shownIds' in t.sent.agent[0].forwardedProps), 'nothing on screen: nothing sent');
    // Reload: still there, and it does not play again.
    await t.p.waitForTimeout(2300);
    check(!(await t.p.$(`${CARD}.is-new`)), 'the entrance is over');
    await t.p.reload();
    await t.p.waitForSelector(CARD);
    check(await t.p.$eval(CARD, (c) => !c.classList.contains('is-new') && c.querySelectorAll('.ai-cmp-best').length === 2), 'the card survives a reload, without its entrance');
    check(t.errors.length === 0, 'no page errors ' + t.errors.join());
    await t.ctx.close();
  }
  { // The chip asks Tanya; "Buka di Bandingkan" replaces the list and can be undone.
    const seed = FIXTURE.submissions[0].id;
    const t = await page(browser, { storage: { siswaSpecs_compare: JSON.stringify([seed]) }, bodies: [
      run(tool('c1', 'show_laptops', { listings: [A, B, C], category: 'CS', budgetRm: 5000 }), say('Ini dia.')), run(compare([A, B, C], { pick: 'c1', category: 'CS' }), say('Saya pilih Victus.'))] });
    await askAndWait(t, 'CS RM5000');
    await t.p.click('.ai-followups .ai-chip:has-text("Bandingkan 3 ini")');
    await t.p.waitForSelector(CARD);
    check(t.sent.agent.length === 2 && t.sent.agent[1].messages.at(-1).content === 'Bandingkan 3 laptop ini.', 'the chip asks Tanya');
    check(JSON.stringify(t.sent.agent[1].forwardedProps.shownIds) === '["a1","b1","c1"]', 'and says which laptops');
    check(await t.p.evaluate(() => app.state.activeTab) === 'dashboard', 'the student stays in the chat');
    check(JSON.stringify((await marks(t))[4]) === JSON.stringify(['', '', 'Lebih kuat']), 'the strongest GPU of three');
    await t.p.click(`${CARD} .ai-cmp-open`);
    await t.p.waitForTimeout(600);
    const st = await t.p.evaluate(() => ({ tab: app.state.activeTab, list: app.state.compareList.slice(), img: app.state.compareList.map((i) => app.compareItem(i).image) }));
    check(st.tab === 'compare' && JSON.stringify(st.list) === '["shopee:a1","shopee:b1","shopee:c1"]', 'Bandingkan now holds these three ' + JSON.stringify(st));
    check(st.img.every((u) => u && u.startsWith(IMG)), 'with their photos');
    await t.p.click(':is([data-sonner-toast][data-front="true"] [data-button], #toast.show .toast-action)');
    await t.p.waitForTimeout(200);
    check(JSON.stringify(await t.p.evaluate(() => app.state.compareList)) === JSON.stringify([seed]), '"Batal" puts the old list back');
    await t.ctx.close();
  }
  { // Lazada keeps its shop and photo in Bandingkan.
    const lz = { ...B, shop: 'lazada', url: 'https://www.lazada.com.my/products/x-i1.html', imageUrl: 'https://my-live-01.slatic.net/p/x.jpg' };
    const t = await page(browser, {});
    const got = await t.p.evaluate((ls) => { app.replaceCompareWithListings(ls); return app.state.compareList.map((i) => { const x = app.compareItem(i); return [x.shop, x.image]; }); }, [A, lz]);
    check(got[1][0] === 'lazada' && got[1][1] === lz.imageUrl, 'a Lazada laptop keeps its shop and photo ' + JSON.stringify(got[1]));
    await t.ctx.close();
  }
  { // Course unknown: no pick, the course chips.
    const t = await page(browser, { bodies: [run(compare([A, B], { pick: 'a1' }), say('Anda ambil kursus apa?'))] });
    await askAndWait(t, 'Swift atau Vivobook?');
    check(!(await t.p.$(`${CARD} .is-pick`)) && !(await t.p.$(`${CARD} .ai-cmp-tag`)), 'no pick before the course is known');
    check(JSON.stringify(await chipLabels(t)) === JSON.stringify(['Kejuruteraan', 'Sains Komputer', 'Senibina']), 'the course chips show');
    await t.ctx.close();
  }
  { // Substitute, over budget, unknown levels, ties, and other people's text as text.
    const s1 = X('s1', '<img src=x onerror=alert(1)>', 3000, 8, null, 'Snapdragon', null, { cpu: null, gpu: 0 }, { substituteFor: 'Framework 13' });
    const t = await page(browser, { bodies: [run(compare([{ ...A, overBudget: true }, { ...B, priceRm: 3000 }, s1], { pick: 'b1', category: 'CS', budgetRm: 4000 }), say('Framework tiada dalam senarai.'))] });
    await askAndWait(t, 'Swift, Vivobook atau Framework');
    const m = await marks(t);
    check(JSON.stringify(m[0]) === '["","Termurah","Termurah"]', 'a tie marks both');
    check(JSON.stringify(m[1]) === '["Terbesar","Terbesar",""]', 'the larger two are marked');
    check(m[2].join('') === '' && m[3].join('') === '', 'nothing marked when one is unknown ' + JSON.stringify(m));
    check(/Cadangan setara/.test(await t.p.$eval(`${CARD} thead th:nth-child(4)`, (e) => e.textContent)), 'the stand-in is marked');
    check(/Melebihi bajet/.test(await t.p.$eval(`${CARD} tbody tr:first-child td`, (e) => e.textContent)), 'over budget is said under the price');
    check(!(await t.p.$(`${CARD} img[src="x"]`)), 'a name is shown as text, never as HTML');
    check(!(await chipLabels(t)).includes('Ada lebih murah?'), 'over budget: no "Ada lebih murah?"');
    await t.ctx.close();
  }
  { // Broken payloads show nothing, and never break the chat.
    const bad = [[A], [A, A], 'x', null, [A, { id: 'z' }], [null, 3]];
    const t = await page(browser, { bodies: bad.map((l) => run(tool('x1', 'show_comparison', { listings: l }), say('Okay.'))) });
    for (let i = 0; i < bad.length; i++) await askAndWait(t, 'q' + i);
    check(!(await t.p.$(CARD)) && t.errors.length === 0, 'broken payloads show no card ' + t.errors.join());
    await t.ctx.close();
  }
  // Layout, both languages, light and dark, under the site's own CSP.
  for (const [width, lang, dark, reduced] of [[1280, 'ms', 0, 0], [390, 'ms', 0, 0], [320, 'en', 0, 1], [390, 'en', 1, 0], [700, 'ms', 1, 1]]) {
    for (const n of [2, 3]) {
      const t = await page(browser, { width, reduced: !!reduced, path: lang === 'en' ? '/en/' : '/index.html', scale: 1, storage: dark ? { siswaSpecs_theme: 'dark' } : null, before: null,
        bodies: [run(compare([A, B, C].slice(0, n), { pick: 'b1', category: 'CS', budgetRm: 5000 }), say('Saya pilih Vivobook kerana lebih murah dan prosesornya sama.'))] });
      await csp(t); await t.p.reload(); await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled());
      if (dark) await t.p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await askAndWait(t, 'banding');
      const anim = await t.p.$eval(CARD, (c) => c.getAnimations({ subtree: true }).length);
      check(!reduced || anim === 0, `${width} ${n}: reduced motion plays nothing`);
      await t.p.waitForTimeout(2200);
      const r = await t.p.evaluate((sel) => {
        const c = document.querySelector(sel), b = c.getBoundingClientRect();
        const over = [...c.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 1 && (q.right > b.right + 1 || q.left < b.left - 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline'); }).map((e) => e.className || e.tagName);
        const small = [...c.querySelectorAll('a, button')].filter((e) => e.getBoundingClientRect().height < 43.5).length;
        const oneLine = (e) => { const g = document.createRange(); g.selectNodeContents([...e.childNodes].find((k) => k.nodeType === 3) || [...e.querySelectorAll('span')].find((k) => k.offsetWidth)); return g.getClientRects().length === 1 && g.getBoundingClientRect().right <= e.closest('th, td').getBoundingClientRect().right + 0.5; };
        const split = [...c.querySelectorAll('.ai-cmp-shop, .ai-cmp-best')].filter((e) => !oneLine(e)).length;
        const tiny = [...c.querySelectorAll('*')].filter((e) => e.childNodes.length && [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim()) && !e.closest('.sr-only') && parseFloat(getComputedStyle(e).fontSize) < 13).length;
        return { page: document.documentElement.scrollWidth <= innerWidth, over, small, split, tiny, roles: c.querySelectorAll('[role="columnheader"]').length };
      }, CARD);
      check(r.page && !r.over.length && !r.small && !r.split && !r.tiny && r.roles === n + 1, `${width} ${lang} ${n} laptops: fits, 44px targets, readable text ` + JSON.stringify(r));
      check(t.errors.length === 0, `${width} ${lang} ${n}: no errors under the CSP ` + t.errors.join());
      if (SHOTS) await (await t.p.$('#ai-answer')).screenshot({ path: `${SHOTS}/cmp-${width}-${lang}-${n}${dark ? '-dark' : ''}.png` });
      await t.ctx.close();
    }
  }
  await browser.close();
  if (failures.length) { console.error('\n' + failures.length + ' failed'); process.exit(1); }
  console.log('\nall passed');
})();
