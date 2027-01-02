// The menu (docs/specs/menu.md, owner 2027-01-01). Ulasan Graduan, Leaderboard,
// Bantuan Laptop and Kedai Berdekatan have their own place; Quick Match, Cari
// Model and Bandingkan are under "Cari Laptop"; Kongsi and Q&A under Komuniti.
// "Teroka" and its three tabs are gone. The addresses are the old ones.
const { chromium } = require('playwright');
const fs = require('fs');
const { page } = require('./motion-chat.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || 'node_modules/axe-core/axe.min.js';
const { ONLY, SHOTS } = process.env;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Only at first, so that a switch made in the test stays.
const lang = (l) => (p) => p.addInitScript((x) => { if (!localStorage.getItem('siswaSpecs_lang')) localStorage.setItem('siswaSpecs_lang', x); }, l);
const shot = async (p, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png` }); };

// What each address shows: the view, its one visible title and the line under it.
const PAGES = {
  ms: {
    reviews: ['#/explore', 'Ulasan Graduan', 'Laptop yang senior guna, ikut kursus dan universiti.'],
    shops: ['#/explore/shops', 'Kedai Berdekatan', 'Kedai komputer dekat kampus atau kawasan anda.'],
    models: ['#/explore/models', 'Cari Model', 'Cari laptop ikut nama, jenama dan harga.'],
  },
  en: {
    reviews: ['#/explore', 'Graduate Reviews', 'The laptops seniors used, by course and university.'],
    shops: ['#/explore/shops', 'Nearby Shops', 'Computer shops near your campus or area.'],
    models: ['#/explore/models', 'Find a Model', 'Find laptops by name, brand and price.'],
  },
};
// The row: "Ulasan" and "Kedai" always; "Bantuan Laptop" in full from 1060px.
const TOP = {
  ms: { wide: ['Utama', 'Ulasan', 'Leaderboard', 'Bantuan Laptop', 'Cari Laptop', 'Kedai', 'Komuniti'], narrow: ['Utama', 'Ulasan', 'Leaderboard', 'Bantuan', 'Cari Laptop', 'Kedai', 'Komuniti'],
    list: ['Utama', 'Ulasan Graduan', 'Leaderboard', 'Bantuan Laptop', 'Quick Match', 'Cari Model', 'Bandingkan', 'Kedai Berdekatan', 'Kongsi', 'Q&A'], find: ['Quick Match', 'Cari Model', 'Bandingkan'], kom: ['Kongsi', 'Q&A'] },
  en: { wide: ['Home', 'Reviews', 'Leaderboard', 'Laptop aid', 'Find a laptop', 'Shops', 'Community'], narrow: ['Home', 'Reviews', 'Leaderboard', 'Aid', 'Find a laptop', 'Shops', 'Community'],
    list: ['Home', 'Graduate Reviews', 'Leaderboard', 'Laptop aid', 'Quick Match', 'Find a Model', 'Compare', 'Nearby Shops', 'Share', 'Q&A'], find: ['Quick Match', 'Find a Model', 'Compare'], kom: ['Share', 'Q&A'] },
};
const top = (p) => p.$$eval('#nav-tabs > .nav-tab, #nav-tabs > .nav-group > .nav-tab', (b) => b.map((x) => x.innerText.replace(/\d+/g, '').trim()));
const titles = (p) => p.$$eval('#main-content h1', (h) => h.filter((x) => x.checkVisibility()).map((x) => x.textContent.trim()));
const marked = (p) => p.$$eval('#nav-tabs [aria-current="page"]', (b) => b.map((x) => x.id));
// The items with the line that marks the current page, and no filled box.
const lined = (p) => p.$$eval('#nav-tabs > .nav-tab, .nav-group-toggle', (b) => b.filter((x) => { const a = getComputedStyle(x, '::after'), c = getComputedStyle(x); return a.content !== 'none' && parseFloat(a.borderBottomWidth) >= 2 && parseFloat(a.width) > 20 && c.fontWeight === '600' && c.backgroundColor === 'rgba(0, 0, 0, 0)'; }).map((x) => x.id));
const openMenus = (p) => p.$$eval('.nav-group', (g) => g.filter((x) => x.querySelector('.nav-group-menu').checkVisibility()).map((x) => x.id));
const axe = async (p) => { await p.addScriptTag({ path: AXE }); return p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ': ' + v.nodes[0].html.slice(0, 120)))); };

const PARTS = {
  async desktop(browser) {
    for (const l of ['ms', 'en']) {
      const t = await page(browser, { width: 1280, before: lang(l) }), { p } = t, w = TOP[l];
      await p.waitForSelector('.lang-switch-nav:not(.hidden)');
      check(same(await top(p), w.wide), `${l}: the menu reads ${(await top(p)).join(', ')}`);
      await p.setViewportSize({ width: 1059, height: 800 });
      check(same(await top(p), w.narrow), `${l}: under 1060px "${w.wide[3]}" is short (${(await top(p)).join(', ')})`);
      await p.setViewportSize({ width: 740, height: 800 }); await p.click('.menu-toggle');
      const list = await p.$$eval('#nav-tabs .nav-tab', (b) => b.filter((x) => x.checkVisibility()).map((x) => x.innerText.trim()));
      check(same(list, w.list), `${l}: the list behind the menu button has the full names (${list.join(', ')})`);
      await p.click('.menu-toggle'); await p.setViewportSize({ width: 1280, height: 800 });

      await p.click('#nav-cari-toggle');
      check(same(await p.$$eval('#nav-cari-menu .nav-tab', (b) => b.map((x) => x.innerText.trim())), w.find), `${l}: what "${w.wide[4]}" holds`);
      await shot(p, `cari-${l}`);
      await p.click('#nav-komuniti-toggle');
      check(same(await openMenus(p), ['nav-komuniti']) && await p.getAttribute('#nav-cari-toggle', 'aria-expanded') === 'false', `${l}: opening one menu closes the other (${await openMenus(p)})`);
      check(same(await p.$$eval('#nav-komuniti-menu .nav-tab', (b) => b.map((x) => x.innerText.trim())), w.kom), `${l}: what "${w.wide[6]}" holds`);
      await p.keyboard.press('Escape');
      check(same(await openMenus(p), []) && await p.evaluate(() => document.activeElement.id) === 'nav-komuniti-toggle', `${l}: Escape closes it and the focus stays on its button`);
      await p.click('#nav-cari-toggle'); await p.mouse.click(5, 790);
      check(same(await openMenus(p), []), `${l}: a click outside closes it`);

      for (const [name, [hash, title, line]] of Object.entries(PAGES[l])) {
        if (name === 'models') await p.click('#nav-cari-toggle');
        await p.click('#tab-' + name); await p.waitForTimeout(500);
        const at = await p.evaluate(() => location.hash);
        check(at === hash && same(await titles(p), [title]), `${l}: ${name} opens ${hash} with one title (${at}, ${await titles(p)})`);
        check(await p.innerText(`#pane-${name} .page-intro p`) === line, `${l}: ${name}: the line under the title`);
        check(same(await marked(p), ['tab-' + name]), `${l}: ${name}: only its own menu item is marked (${await marked(p)})`);
        check(same(await openMenus(p), []), `${l}: ${name}: the menu closes after choosing`);
      }
      check(same(await lined(p), ['nav-cari-toggle']), `${l}: on a page inside it, "${w.wide[4]}" has the line (${await lined(p)})`);
      await p.click('#tab-leaderboard'); await p.mouse.move(5, 790); await p.waitForTimeout(500); // a name under the mouse has a box
      check(same(await lined(p), ['tab-leaderboard']), `${l}: the line moves to the page opened (${await lined(p)})`);
      await p.click('#nav-komuniti-toggle'); await p.click('#tab-qa'); await p.mouse.move(5, 790); await p.waitForTimeout(500);
      check(same(await lined(p), ['nav-komuniti-toggle']), `${l}: and to "${w.wide[6]}" (${await lined(p)})`);
      check(!/Teroka|\bExplore\b/.test(await p.evaluate(() => document.body.textContent)) && !(await p.$('.subtab-strip')), `${l}: no "Teroka" and no tab strip left`);
      check(t.errors.length === 0, `${l}: no page errors (${t.errors})`);
      await t.ctx.close();
    }
  },

  // Room between the names (owner, 2027-01-02: "menu look to cramp"), also with
  // laptops picked; and one language button on tablets.
  async room(browser) {
    await Promise.all(['ms', 'en'].map(async (l) => {
      const t = await page(browser, { width: 1280, before: lang(l), path: '/index.html#/explore' }), { p } = t;
      await p.waitForSelector('.lang-switch-nav:not(.hidden)');
      for (const picked of [0, 3]) {
        await p.evaluate((n) => { const c = document.getElementById('find-count'); c.textContent = n || ''; c.classList.toggle('hidden', !n); }, picked);
        for (const [width, least, size] of [[1440, 28, 14], [1280, 28, 14], [1060, 28, 14], [1059, 28, 14], [1024, 28, 14], [1023, 28, 14], [900, 20, 14], [899, 28, 14], [820, 21, 14], [800, 18, 14], [799, 18, 13], [768, 18, 13]]) {
          await p.setViewportSize({ width, height: 800 }); await p.mouse.move(5, 790); await p.waitForTimeout(60);
          const m = await p.evaluate(() => {
            const items = [...document.querySelectorAll('#nav-tabs > .nav-tab, .nav-group-toggle')];
            const words = items.map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); });
            return { gap: Math.floor(Math.min(...words.slice(1).map((r, i) => r.left - words[i].right)) + 0.5), size: parseFloat(getComputedStyle(items[0]).fontSize), tall: Math.min(...items.map((e) => e.offsetHeight)),
              logo: Math.round(items[0].getBoundingClientRect().left - document.querySelector('.navbar .logo').getBoundingClientRect().right), lang: Math.round(document.querySelector('.lang-switch-nav').getBoundingClientRect().left - items.at(-1).getBoundingClientRect().right) };
          });
          check(m.gap >= least && m.size === size && m.tall >= 40 && m.logo >= 6 && m.lang >= 4, `room: ${l} ${width}px, ${picked} picked: at least ${least}px between names of ${size}px (${JSON.stringify(m)})`);
          if (SHOTS && !picked) await shot(p, `row-${width}-${l}`);
        }
      }
      const other = l === 'ms' ? 'EN' : 'BM';
      const langs = () => p.$$eval('.lang-switch-nav .lang-opt', (b) => b.filter((x) => x.checkVisibility()).map((x) => x.textContent));
      await p.setViewportSize({ width: 820, height: 1000 });
      check(same(await langs(), [other]), `room: ${l} 820px: one language button, ${other} (${await langs()})`);
      const b = await p.$eval('.lang-switch-nav', (e) => [e.offsetWidth, e.offsetHeight]);
      check(b[0] >= 44 && b[1] >= 40, `room: ${l} 820px: it is big enough to tap (${b})`);
      for (const width of [740, 1024]) { await p.setViewportSize({ width, height: 800 }); check(same(await langs(), ['BM', 'EN']), `room: ${l} ${width}px: both languages (${await langs()})`); }
      await p.setViewportSize({ width: 820, height: 1000 });
      await Promise.all([p.waitForURL((u) => new URL(u).pathname.startsWith('/en') === (l === 'ms')), p.click('.lang-switch-nav .lang-opt:visible')]);
      check(await p.evaluate(() => document.documentElement.lang) === (l === 'ms' ? 'en' : 'ms') && await p.evaluate(() => location.hash) === '#/explore', `room: ${l} 820px: it switches the language and stays on the page`);
      await t.ctx.close();
    }));
  },

  // Back, old links, and the bare address after another of the three pages.
  async links(browser) {
    const t = await page(browser, { width: 1280 }), { p } = t;
    const go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(450); return titles(p); };
    check(same(await go('#/explore/shops'), ['Kedai Berdekatan']), 'links: #/explore/shops');
    check(same(await go('#/explore'), ['Ulasan Graduan']), 'links: the bare address always means Ulasan Graduan');
    check(same(await go('#/explore/reviews'), ['Ulasan Graduan']) && same(await marked(p), ['tab-reviews']), 'links: #/explore/reviews still works');
    check(same(await go('#/explore/lain'), ['Ulasan Graduan']), 'links: an unknown page under #/explore is Ulasan Graduan');
    await go('#/explore/models'); await go('#/qa'); await p.goBack(); await p.waitForTimeout(450);
    check(same(await titles(p), ['Cari Model']) && same(await marked(p), ['tab-models']), 'links: Back returns to Cari Model');
    // There and straight back, before the first page's fade has started.
    for (const [home, away] of [['#/explore/models', '#/explore'], ['#/qa', '#/explore/shops']]) {
      const at = await go(home);
      await p.evaluate(async ([h, a]) => { const next = () => new Promise((r) => addEventListener('hashchange', r, { once: true })); let n = next(); location.hash = a; await n; n = next(); location.hash = h; await n; }, [home, away]);
      await p.waitForTimeout(600);
      check(await p.evaluate(() => location.hash) === home && same(await titles(p), at), `links: ${away} and straight back shows ${home} (${await titles(p)})`);
    }
    await go('#/compare');
    const pick = p.locator('#view-compare .empty-state .btn-primary');
    check(await pick.innerText() === 'Pilih laptop di Cari Model', 'links: empty Bandingkan names Cari Model');
    await pick.click(); await p.waitForTimeout(450);
    check(same(await titles(p), ['Cari Model']), 'links: and its button opens it');
    await t.ctx.close();
    // No reviews: the page stays, with its own empty message.
    const e = await page(browser, { width: 1280, submissions: [], path: '/index.html#/explore' });
    await e.p.waitForTimeout(1200);
    check(same(await titles(e.p), ['Ulasan Graduan']) && /Belum ada ulasan/.test(await e.p.innerText('#explore-grid')), 'links: with no reviews Ulasan Graduan stays and says so');
    await e.ctx.close();
  },

  // Before app.js arrives, a link shows its own page and not Ulasan Graduan.
  async first(browser) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route(/\/app\.js/, (r) => r.abort()); await ctx.route(/railway\.app/, (r) => r.abort());
    const p = await ctx.newPage();
    for (const [name, [hash, title]] of Object.entries(PAGES.ms)) {
      await p.goto('about:blank'); await p.goto(SITE + '/index.html' + hash);
      check(same(await titles(p), [title]), `first: ${name} shows its own title at once (${await titles(p)})`);
    }
    await ctx.close();
  },

  async picked(browser) {
    const t = await page(browser, { width: 1280, path: '/index.html#/explore' }), { p } = t;
    await p.waitForTimeout(600); await p.click('#reviews-all');
    const badge = (id) => p.$eval(id, (e) => e.checkVisibility() ? e.textContent : '');
    check(await badge('#find-count') === '', 'picked: no number at first');
    for (const i of [0, 1]) await p.locator('.compare-check').nth(i).click();
    await p.waitForTimeout(200);
    check(await badge('#find-count') === '2', 'picked: the number shows on Cari Laptop while it is closed');
    check(await p.getAttribute('#nav-cari-toggle', 'aria-label') === 'Cari Laptop, 2 laptop dipilih', 'picked: and is read aloud');
    await p.click('#nav-cari-toggle');
    check(await badge('#compare-count') === '2', 'picked: and beside Bandingkan when it is open');
    await shot(p, 'picked');
    await p.click('#nav-cari-toggle'); await p.click('.sb-clear'); await p.waitForTimeout(200);
    check(await badge('#find-count') === '' && await p.getAttribute('#nav-cari-toggle', 'aria-label') === 'Cari Laptop', 'picked: cleared again');
    await t.ctx.close();
  },

  async phone(browser) {
    for (const [l, width] of [['ms', 390], ['en', 390], ['ms', 320], ['en', 320]]) {
      const t = await page(browser, { width, before: lang(l) }), { p } = t, tag = `${l} ${width}px`;
      await p.waitForSelector('#bottom-nav.is-dock [data-tile]');
      const tiles = await p.$$eval('#bottom-nav [data-tile-label]', (b) => b.map((x) => ({ t: x.textContent, cut: x.scrollWidth > x.clientWidth + 1 })));
      check(same(tiles.map((x) => x.t), l === 'ms' ? ['Utama', 'Ulasan', 'Quick Match', 'Bantuan', 'Lagi'] : ['Home', 'Reviews', 'Quick Match', 'Aid', 'More']), `${tag}: the bar reads ${tiles.map((x) => x.t).join(', ')}`);
      if (width >= 360) check(tiles.every((x) => !x.cut), `${tag}: no name in the bar is cut off`);
      await shot(p, `bar-${l}-${width}`);
      await p.click('#bottom-nav-more'); await p.waitForTimeout(400);
      const rows = await p.$$eval('#more-sheet h3, #more-sheet .more-item', (b) => b.map((x) => (x.matches('h3') ? '# ' : '') + (x.querySelector('span') || x).textContent.trim()));
      check(same(rows, l === 'ms' ? ['# Cari Laptop', 'Cari Model', 'Bandingkan', '# Kedai', 'Kedai Berdekatan', '# Komuniti', 'Kongsi', 'Q&A', 'Leaderboard']
        : ['# Find a laptop', 'Find a Model', 'Compare', '# Shops', 'Nearby Shops', '# Community', 'Share', 'Q&A', 'Leaderboard']), `${tag}: Lagi holds ${rows.join(', ')}`);
      await shot(p, `lagi-${l}-${width}`);
      const fit = await p.$eval('#more-sheet .more-sheet-body', (e) => ({ room: e.clientHeight - e.scrollHeight, short: [...e.querySelectorAll('.more-item')].filter((x) => x.offsetWidth < e.clientWidth - 40).length }));
      check(fit.short === 0 && fit.room >= 0, `${tag}: every row takes the tap along its whole width, and all six show without scrolling (${JSON.stringify(fit)})`);
      const bad = width === 390 ? await axe(p) : [];
      check(bad.length === 0, `${tag}: Lagi passes axe (${bad})`);
      for (const [name, sel, hash] of [['shops', '[data-sub="shops"]', '#/explore/shops'], ['models', '[data-sub="models"]', '#/explore/models']]) {
        if (!(await p.isVisible('#more-sheet'))) { await p.click('#bottom-nav-more'); await p.waitForTimeout(300); }
        await p.click('#more-sheet ' + sel); await p.waitForTimeout(500);
        const s = await p.evaluate(() => ({ h: location.hash, more: document.getElementById('bottom-nav-more').dataset.current, cur: document.querySelectorAll('#bottom-nav [aria-current="page"]').length,
          row: [...document.querySelectorAll('#more-sheet [aria-current="page"]')].map((e) => e.dataset.sub), wide: document.documentElement.scrollWidth > innerWidth }));
        check(s.h === hash && s.more === 'true' && s.cur === 0 && same(s.row, [name]) && !s.wide && same(await titles(p), [PAGES[l][name][1]]), `${tag}: ${name} from Lagi marks Lagi and its own row (${JSON.stringify(s)})`);
      }
      await p.click('#bottom-nav [data-id="explore"]'); await p.waitForTimeout(500);
      check(same(await titles(p), [PAGES[l].reviews[1]]) && await p.getAttribute('#bottom-nav [data-id="explore"]', 'aria-current') === 'page' && await p.$eval('#bottom-nav-more', (e) => e.dataset.current !== 'true'), `${tag}: Ulasan opens from another of the three pages and is marked`);
      await t.ctx.close();
    }
  },

  async axe(browser) {
    for (const [l, theme] of [['ms', 'light'], ['en', 'dark']]) {
      const t = await page(browser, { width: 1280, reduced: true, storage: { 'siswaSpecs_lang': l, 'siswaSpecs_theme': theme } }), { p } = t;
      for (const name of ['reviews', 'shops', 'models']) {
        await p.evaluate((n) => app.switchTab('explore', n), name); await p.waitForTimeout(700);
        const moves = await p.$$eval('#nav-tabs > .nav-tab, .nav-group-toggle', (b) => b.map((x) => getComputedStyle(x, '::after')).filter((c) => c.content !== 'none').map((c) => c.animationName + ' ' + c.animationDuration));
        check(moves.length === 1 && (/^none/.test(moves[0]) || parseFloat(moves[0].split(' ')[1]) < 0.01), `${l} ${theme}: ${name}: with less motion the line does not slide in (${moves})`);
        await p.click('#nav-cari-toggle');
        const bad = await axe(p);
        check(bad.length === 0, `${l} ${theme}: ${name}, menu open, passes axe (${bad})`);
        await shot(p, `${name}-${l}-${theme}`);
        await p.keyboard.press('Escape');
      }
      await t.ctx.close();
    }
  },
};

(async () => {
  const browser = await chromium.launch();
  await Promise.all(Object.entries(PARTS).filter(([n]) => !ONLY || n === ONLY).map(([n, f]) => f(browser).catch((e) => check(false, `${n}: ${e.message.split('\n')[0]}`))));
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
