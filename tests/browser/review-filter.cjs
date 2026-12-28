// Teroka reviews: one row of search and filters (docs/specs/review-filter.md).
// Words match in any order, every choice says how many reviews it leaves,
// what was picked shows as tags, and "nothing found" has the searching mascot.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const SHOTS = process.env.SHOTS;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const row = (id, day, brand, model, cat, price, extra) => ({ ...FIXTURE.submissions[0], id, createdAt: `2026-12-${day}T00:00:00Z`, laptopBrand: brand, laptopModel: model,
  courseCategory: cat, priceRm: price, course: 'Bachelor of Things', university: 'Universiti Poly-Tech Malaysia', cpu: 'Intel Core i5', gpu: null, helpfulCount: 0, rating: 4, ...extra });
const SUBS = [
  row('a', 20, 'Lenovo', 'IdeaPad Slim 5', 'CS', 3100, { cpu: 'Ryzen 7 8845HS' }),
  row('b', 19, 'ASUS', 'Vivobook 15', 'CS', 2600, { course: 'Diploma Sains Komputer', helpfulCount: 1 }),
  row('c', 18, 'Acer', 'Nitro 5', 'CS', 4000, { gpu: 'NVIDIA GeForce RTX 3050', helpfulCount: 5 }),
  row('d', 17, 'Apple', 'MacBook Pro 16', 'CS', 18000, { university: 'Universiti Teknologi MARA' }),
  row('e', 16, 'Acer', 'Aspire', 'Business-Humanities', 3000),
  row('f', 15, 'Lain-lain', 'Level 51 Forge', 'Multimedia-Film', 4001),
  row('g', 14, 'Huawei', 'MateBook D', 'Business-Humanities', 1000)
];

async function open(browser, { url = '/', width = 1280, height = 860, scheme = 'light', calm = false, api } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, hasTouch: width < 640, reducedMotion: calm ? 'reduce' : 'no-preference' });
  await ctx.route(/railway\.app|openstreetmap/, (r) => r.abort());
  await serveFixtureApi(ctx, { submissions: SUBS });
  if (api) await ctx.route(/railway\.app\/api\/submissions$/, api);
  await ctx.route((u) => /^\/(en\/)?$/.test(u.pathname) && u.origin === SITE, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.errors = []; p.sheets = [];
  p.on('pageerror', (e) => p.errors.push(String(e)));
  p.on('request', (r) => { if (/mascot-move-/.test(r.url())) p.sheets.push(r.url()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + url + '#/explore/reviews');
  await p.waitForFunction((want) => app.state.reviewsStatus !== 'loading' || want, !!api);
  return p;
}
const ids = (p) => p.$$eval('#explore-grid .btn-helpful', (e) => e.map((x) => x.dataset.id).join(''));
const shown = (p, sel) => p.$eval(sel, (e) => e.getClientRects().length > 0).catch(() => false);
const focused = (p) => p.evaluate(() => document.activeElement.id || document.activeElement.className);
const menu = (p) => p.$$eval('.pick-menu button', (e) => e.map((b) => b.innerText.replace(/\s+/g, ' ').trim() + (b.disabled ? ' off' : '')).join('|'));
const choose = async (p, key, value) => { await p.click(key === 'sort' ? '#sort-open' : `#filter-${key}`); await p.click(`.pick-menu [data-value="${value}"]`); };
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
async function axe(p, part = '#view-explore') {
  await p.waitForTimeout(400); // the menu has opened
  await p.evaluate(fs.readFileSync(AXE, 'utf8'));
  return p.evaluate(async (part) => (await axe.run(part, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'], rules: { region: { enabled: false } } })).violations.map((v) => v.id + ': ' + v.nodes[0].target), part);
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };

const PARTS = {
  search: async (browser) => {
    const p = await open(browser);
    // The list of short names may come later than the first letters.
    await p.fill('#search-input', 'uitm');
    check(await p.waitForFunction(() => document.querySelectorAll('#explore-grid .btn-helpful').length === 1, null, { timeout: 5000 }).then(() => true, () => false), '"uitm" typed first finds its review');
    const find = async (text) => { await p.fill('#search-input', text); return ids(p); };
    for (const [text, want] of [['lenovo ideapad', 'a'], ['ideapad lenovo', 'a'], ['IDEAPAD', 'a'], ['uitm', 'd'], ['ryzen', 'a'], ['rtx 3050', 'c'], ['sains komputer', 'abcd'], ['computer science', 'abcd'], ['acer sains', 'c'], ['bachelor things', 'acdefg'], ['  ', '']]) {
      const got = await find(text);
      check(got === want || (!want && await shown(p, '.review-wall-host')), `"${text}" finds ${want || 'the wall again'} (${got})`);
    }
    await find('lenovo');
    check(await p.textContent('#reviews-title') === 'Hasil carian' && await p.textContent('#reviews-count') === '1 ulasan' && !await shown(p, '#sort-pick'), 'one result: its count, and no order to choose');
    await p.click('#search-clear');
    check(await p.inputValue('#search-input') === '' && await focused(p) === 'search-input' && !await shown(p, '#search-clear'), 'the x empties the search and stays in it');
    check(!await shown(p, '#sort-pick') && await shown(p, '#reviews-all'), 'the moving wall has no order menu');
    check(p.errors.length === 0 && (await p.evaluate(() => window.__csp)).length === 0, `no page or CSP errors (${p.errors})`);
    await p.context().close();
  },
  menus: async (browser) => {
    const p = await open(browser);
    const bar = await p.$$eval('#search-input, .review-bar .pick-open', (e) => e.filter((x) => x.getClientRects().length).map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)].join(); }));
    check(bar.length === 4 && new Set(bar).size === 1 && bar[0].endsWith(',48'), `search and three buttons on one line, all 48px (${bar.join(' ')})`);
    await p.click('#filter-category');
    check(await menu(p) === 'Semua kursus 7|Sains Komputer 4|Sains Data & AI 0 off|Kejuruteraan 0 off|Senibina 0 off|Seni & Reka Bentuk 0 off|Multimedia & Filem 1|Kesihatan & Perubatan 0 off|Perniagaan & Kemanusiaan 2|Lain-lain 0 off', `courses with their counts, empty ones off (${await menu(p)})`);
    const bad = await axe(p, '.pick-menu'); check(bad.length === 0, `axe with the menu open (${bad})`); await shot(p, 'filter-menu');
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
    check(await p.evaluate(() => document.activeElement.dataset.value) === 'Multimedia-Film', 'arrows skip the empty choices');
    await p.keyboard.press('End'); await p.keyboard.press('ArrowDown');
    check(await p.evaluate(() => document.activeElement.dataset.value) === 'all', 'and go round');
    await p.keyboard.press('Escape');
    check(!await p.$('.pick-menu') && await focused(p) === 'filter-category', 'Escape closes it, back on the button');
    await p.click('#filter-category'); await p.keyboard.press('Tab');
    check(!await p.$('.pick-menu') && await focused(p) === 'filter-brand', `Tab goes on to the next button (${await focused(p)})`);
    await p.click('#filter-category'); await p.click('#reviews-title');
    check(!await p.$('.pick-menu'), 'a click elsewhere closes it');
    await p.click('#filter-category'); await p.click('#filter-brand');
    check(await menu(p) === 'Semua jenama 7|Acer 2|Apple 1|ASUS 1|Dell 0 off|HP 0 off|Huawei 1|Lenovo 1|MSI 0 off|Lain-lain 1', `one menu at a time; brands from the reviews too (${await menu(p)})`);
    await p.keyboard.press('Escape');

    await choose(p, 'category', 'CS');
    check(await ids(p) === 'abcd' && await focused(p) === 'filter-category', 'a choice filters, newest first, focus on its button');
    check(await p.$eval('#filter-category', (b) => b.classList.contains('is-on') && b.getAttribute('aria-label')) === 'Kursus: Sains Komputer', 'the button is marked and says what is picked');
    await p.click('#filter-price');
    check(await menu(p) === 'Semua harga 4|Hingga RM 3,000 1|RM 3,001 hingga 4,000 2|Lebih RM 4,000 1', `counts follow the other choices (${await menu(p)})`);
    await p.click('.pick-menu [data-value="mid"]');
    check(await ids(p) === 'ac', 'both filters together (RM 4,000 is still "hingga")');
    check((await p.$$eval('#filter-chips button', (e) => e.map((x) => x.textContent))).join('|') === 'Sains Komputer|RM 3,001 hingga 4,000|Kosongkan semua', 'both as tags, with one button to clear');
    await shot(p, 'filter-two');
    await p.click('#filter-chips .filter-chip');
    check(await ids(p) === 'ac' && await focused(p) === 'filter-chip', 'a tag removes its filter; focus on the next tag');
    await p.keyboard.press('Enter');
    check(!await p.$('#filter-chips .filter-chip') && await focused(p) === 'filter-price', 'after the last one, on its button');
    await p.fill('#search-input', 'acer'); await choose(p, 'brand', 'Acer'); await p.click('#filter-chips .filter-clear');
    check(await p.inputValue('#search-input') === '' && await shown(p, '.review-wall-host') && await focused(p) === 'search-input', '"Kosongkan semua" clears the search too');

    await p.click('#reviews-all');
    check(await shown(p, '#sort-pick') && await shown(p, '#reviews-all') && await ids(p) === 'abcdefg', '"Lihat semua ulasan": the list, with its order');
    for (const [value, want] of [['helpful', 'cbadefg'], ['price-asc', 'gbeacfd'], ['price-desc', 'dfcaebg'], ['newest', 'abcdefg']]) { await choose(p, 'sort', value); check(await ids(p) === want, `order ${value} (${await ids(p)})`); }
    check(await p.textContent('#sort-open') === 'Susun: Terbaru', 'the button says the order');
    check(p.errors.length === 0 && (await p.evaluate(() => window.__csp)).length === 0, `no page or CSP errors (${p.errors})`);
    await p.context().close();
  },
  none: async (browser) => {
    const p = await open(browser);
    check(p.sheets.length === 0, 'no mascot frames before they are needed');
    await p.fill('#search-input', '<b>surface</b>');
    check(await p.textContent('.filter-none h3') === 'Tiada ulasan untuk “<b>surface</b>”' && await p.textContent('#reviews-count') === '0 ulasan', 'says what was searched, as plain text');
    const live = await p.waitForSelector('.filter-none .empty-pal.is-live', { timeout: 8000 }).then(() => true, () => false);
    const picture = () => p.$eval('.filter-none canvas', (c) => c.toDataURL());
    await p.waitForTimeout(12800); const a = await picture(); await p.waitForTimeout(400);
    check(live && a !== await picture() && p.sheets.length === 1, 'the mascot searches, and goes on after 12 seconds');
    check(await p.$eval('.filter-none .empty-pal-tap span', (s) => /deg/.test(s.style.rotate)), 'and leans with its glass');
    const pal = await p.$('.filter-none .empty-pal');
    await p.focus('#search-input'); await p.keyboard.press('End'); await p.keyboard.type('s');
    check(await pal.evaluate((e) => e.isConnected && !!e.querySelector('.is-hop')), 'typing on: the same mascot hops');
    const gold = await p.$$eval('#view-explore .btn-primary', (e) => e.filter((x) => x.getClientRects().length).map((x) => x.textContent).join());
    check(gold === '' || gold === 'Tanya AI', `one gold button at most (${gold})`);
    const bad = await axe(p); check(bad.length === 0, `axe (${bad})`); await shot(p, 'filter-none');
    await p.click('.filter-none [data-act="filters-clear"]');
    check(!await p.$('.filter-none') && await shown(p, '.review-wall-host'), 'the way back');
    // One choice cannot lead to nothing, a search on top of it can.
    await choose(p, 'brand', 'Lenovo'); await p.fill('#search-input', 'acer'); await p.click('#filter-brand');
    check(await p.$eval('.pick-menu [data-value="Lenovo"]', (b) => !b.disabled && b.getAttribute('aria-checked') === 'true') && await p.$eval('.pick-menu [data-value="all"]', (b) => !b.disabled), 'the brand in use and "Semua jenama" stay open');
    await p.context().close();
    const calm = await open(browser, { calm: true });
    await calm.fill('#search-input', 'zzz'); await calm.waitForTimeout(900);
    check(await shown(calm, '.filter-none img') && !await calm.$('.is-live') && calm.sheets.length === 0, 'reduced motion: the still picture, nothing downloaded');
    await calm.context().close();
  },
  phone: async (browser) => {
    for (const [width, scheme] of [[390, 'dark'], [320, 'light']]) {
      const p = await open(browser, { width, height: 760, scheme });
      check(await p.getAttribute('#search-input', 'placeholder') === 'Cari ulasan' && !await shown(p, '#filter-category') && await fits(p), `${width}px: search and "Tapis" in one row`);
      await p.click('#filter-open'); await p.waitForTimeout(350);
      check(await p.evaluate(() => document.activeElement.dataset.value) === 'all' && await p.$eval('#filter-show', (b) => b.textContent) === 'Tunjuk 7 ulasan', `${width}px: the sheet opens on the choice in use`);
      const small = await p.$$eval('#filter-sheet button', (e) => e.filter((b) => b.getBoundingClientRect().height < 43.9).map((b) => b.textContent + ' ' + b.getBoundingClientRect().height));
      check(small.length === 0, `${width}px: every choice is 44px or more (${small})`);
      const bad = await axe(p, '#filter-sheet'); check(bad.length === 0, `${width}px: axe with the sheet open (${bad})`); await shot(p, `filter-sheet-${width}`);
      await p.click('.filter-opt[data-value="CS"]'); await p.click('.filter-opt[data-value="mid"]');
      check(await p.textContent('#filter-show') === 'Tunjuk 2 ulasan' && await p.evaluate(() => document.activeElement.dataset.value) === 'mid', `${width}px: the button counts; the finger's place is kept`);
      await p.click('#filter-show'); await p.waitForTimeout(200);
      check(await ids(p) === 'ac' && await p.innerText('#filter-open') .then((t) => t.replace(/\s+/g, ' ')) === 'Tapis 2' && await fits(p), `${width}px: results, and "Tapis 2"`);
      const y = await p.$$eval('#filter-chips button', (e) => e.map((b) => Math.round(b.getBoundingClientRect().top)));
      check(width < 390 || (new Set(y).size === 2 && y[1] === y[2]), `${width}px: "Kosongkan semua" beside the last tag (${y})`);
      check(await p.$eval('#explore-grid', (g) => g.firstElementChild.getBoundingClientRect().right <= g.getBoundingClientRect().right + 0.5), `${width}px: the cards stay in the column`);
      const tags = await p.$$eval('#filter-chips button, #sort-open', (e) => e.map((b) => Math.round(b.getBoundingClientRect().height)));
      check(tags.every((h) => h >= 44), `${width}px: tags and order are easy to tap (${tags})`); await shot(p, `filter-phone-${width}`);
      await p.click('#sort-open');
      check(await p.$eval('.pick-menu', (m) => { const r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), `${width}px: the order menu fits`); await p.keyboard.press('Escape');
      await p.click('#filter-open'); await p.click('[data-act="filter-reset"]');
      check(await p.textContent('#filter-show') === 'Tunjuk 7 ulasan' && await shown(p, '#filter-sheet'), `${width}px: "Tetapkan semula" keeps the sheet open`);
      await p.click('#filter-show'); await p.fill('#search-input', 'zzz'); await p.waitForTimeout(1500); await shot(p, `filter-none-${width}`);
      check(await fits(p) && p.errors.length === 0, `${width}px: nothing found fits (${p.errors})`);
      await p.context().close();
    }
  },
  rest: async (browser) => {
    const en = await open(browser, { url: '/en/' });
    await en.click('#filter-category');
    check((await menu(en)).startsWith('All courses 7|Computer Science 4|') && await en.getAttribute('#search-input', 'placeholder') === 'Search model, course or university', `English (${(await menu(en)).slice(0, 40)})`);
    await en.keyboard.press('Escape'); await choose(en, 'brand', 'Lain-lain');
    check((await en.textContent('#filter-chips .filter-chip')) === 'Other' && await ids(en) === 'f', 'the brand "Lain-lain" reads "Other"');
    await en.context().close();
    // Until the reviews are in, there is nothing to count.
    let release; const held = new Promise((r) => { release = r; });
    const p = await open(browser, { api: async (r) => { await held; r.fallback(); } });
    await p.click('#filter-brand');
    check((await menu(p)).startsWith('Semua jenama|Acer|Apple'), `while loading: no numbers, nothing off (${(await menu(p)).slice(0, 40)})`);
    release(); await p.context().close();
    const mid = await open(browser, { width: 700 });
    await mid.click('#filter-category');
    check(await fits(mid) && await mid.$eval('.pick-menu', (m) => m.getBoundingClientRect().left >= 0), '700px: the row and its menu fit');
    await mid.context().close();
  }
};

(async () => {
  const browser = await chromium.launch();
  await Promise.all(Object.entries(PARTS).filter(([k]) => !process.env.ONLY || k.includes(process.env.ONLY)).map(([k, run]) => run(browser).catch((e) => check(false, `${k}: ${String(e).slice(0, 300)}`))));
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} FAILED`); process.exit(1); }
  console.log('\nall passed');
})();
