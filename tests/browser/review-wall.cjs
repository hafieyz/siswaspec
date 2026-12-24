// Teroka: the moving review wall (docs/specs/review-wall.md). Columns of review
// cards drift up and down; a card opens the whole review; a search, a filter,
// "Lihat semua ulasan" and reduced motion show the plain cards instead.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const { drawJpeg } = require('../fixtures/photos.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const SHOTS = process.env.SHOTS;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const XSS = '<img src=x onerror=window.__pwned=1>';
const LONG = 'Laptop ini laju untuk kerja kursus. '.repeat(12).trim();
const base = FIXTURE.submissions[0];
const row = (id, day, extra) => ({ ...base, id, createdAt: `2026-12-${day}T00:00:00Z`, ...extra });
const SUBS = [
  row('photo', 24, { name: 'Aina Sofea', university: 'Universiti Malaya', course: 'Perakaunan', laptopBrand: 'Acer', laptopModel: 'Swift 3', hasPhoto: true, reviewText: LONG }),
  row('broken', 23, { name: 'Badrul', laptopModel: 'Broken 1', hasPhoto: true }),
  row('evil', 22, { name: XSS, laptopModel: XSS, reviewText: XSS }),
  row('dear', 21, { name: 'Danial', laptopModel: 'Dear 1', priceRm: 18000 }), // above the budget slider's top
  ...FIXTURE.submissions,
];

async function open(browser, jpeg, { url = '/index.html', width = 1280, height = 900, scheme = 'light', reduced = false, subs = SUBS, block, touch = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.route(/railway\.app|openstreetmap/, (r) => r.abort());
  const posts = [];
  await ctx.route(/railway\.app\/api\/submissions\/[^/]+\/(helpful|report)/, (r) => { posts.push(r.request().url()); r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }); });
  await ctx.route(/\/photo\?size=/, (r) => /\/broken\//.test(r.request().url()) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ contentType: 'image/jpeg', body: jpeg }));
  await serveFixtureApi(ctx, { submissions: subs });
  await ctx.route(/\/index\.html$/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  if (block) await ctx.route(block, (r) => r.abort());
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + url + '#/explore/reviews');
  await p.waitForFunction(() => app.state.reviewsStatus === 'ok');
  return { ctx, p, posts, errors };
}
const wallUp = (p) => p.waitForSelector('.review-wall .wall-card', { timeout: 8000 }).then(() => true, () => false);
const shown = (p, sel) => p.$eval(sel, (e) => e.getClientRects().length > 0).catch(() => false);
const tops = (p) => p.$$eval('.review-wall .marquee-track', (ts) => ts.map((t) => new DOMMatrix(getComputedStyle(t).transform).m42));
async function moved(p, ms = 500) { const a = await tops(p); await p.waitForTimeout(ms); const b = await tops(p); return a.map((n, i) => b[i] - n); }
const still = (d) => d.every((n) => Math.abs(n) < 0.5);
const FIRST = '.review-wall .wall-card:not([tabindex="-1"])';
const cardById = (id) => `${FIRST}[data-id="${id}"]`;
const dialogOpen = (p) => p.$eval('#review-view', (d) => d.open).catch(() => false);
const head = (p) => p.$eval('#reviews-head', (h) => h.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
async function axe(p) {
  await p.evaluate(fs.readFileSync(AXE, 'utf8'));
  return p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => v.id + ': ' + v.nodes[0].target));
}

(async () => {
  const browser = await chromium.launch();
  const art = await browser.newContext(); const jpeg = await drawJpeg(art, 1200, 900); await art.close();

  { // The wall itself, desktop.
    const { ctx, p, posts, errors } = await open(browser, jpeg);
    if (!await wallUp(p)) { check(false, 'the wall shows in Teroka > Ulasan'); await browser.close(); process.exit(1); }
    check(!await shown(p, '#explore-grid'), 'the wall takes the place of the plain cards');
    check(await p.$$eval('.review-wall .marquee', (c) => c.length) === 3, 'three columns on a desktop');
    check(/Apa kata senior/.test(await head(p)) && new RegExp(`${SUBS.length} ulasan`).test(await head(p)), `heading and count (${await head(p)})`);
    const d = await moved(p);
    check(d[0] < 0 && d[1] > 0 && d[2] < 0, `neighbouring columns move opposite ways (${d.map((n) => n.toFixed(1))})`);
    check(!await p.$('.review-wall button:not(.wall-card)'), 'no pause button');

    const c = await p.$eval(cardById('photo'), (e) => { const r = e.getBoundingClientRect(); const i = e.querySelector('img'); const q = i && i.getBoundingClientRect(); return { text: e.innerText, ratio: q && q.width / q.height, wide: q && r.width - q.width }; });
    check(c.ratio && Math.abs(c.ratio - 16 / 9) < 0.03 && c.wide <= 2.5, `an approved photo runs across the top, 16:9 (${c.ratio}, ${c.wide})`);
    check(/Aina/.test(c.text) && !/Sofea/.test(c.text) && /UM/.test(c.text) && /Perakaunan/.test(c.text) && /Swift 3/.test(c.text) && /RM/.test(c.text), 'first name, short university, course, laptop and price');
    const quote = await p.$eval(cardById('photo') + ' .wall-quote', (e) => e.textContent);
    check(quote.length <= 155 && /…/.test(quote), `a long review is cut (${quote.length})`);
    await p.waitForFunction((s) => !document.querySelector(s + ' img'), cardById('broken'), { timeout: 5000 }).catch(() => {});
    check(await p.$$eval('.wall-card[data-id="broken"] img', (i) => i.length) === 0, 'a photo that fails leaves a text card');
    check(await p.$$eval('.wall-card[data-id="evil"] img', (i) => i.length) === 0 && await p.evaluate(() => window.__pwned) === undefined, 'markup in a review stays text');
    const ids = await p.$$eval(FIRST, (e) => e.map((x) => x.dataset.id));
    check(ids.length === SUBS.length && new Set(ids).size === ids.length, `every review once for keyboard and screen readers (${ids.length})`);
    check(await p.$$eval('.review-wall .marquee-copy', (e) => e.length > 0 && e.every((x) => x.getAttribute('aria-hidden') === 'true' && [...x.querySelectorAll('button')].every((b) => b.tabIndex === -1))), 'the loop copies are hidden from both');
    const gap = await p.$$eval('.review-wall .marquee', (cs) => cs.every((x) => x.querySelector('.marquee-track').scrollHeight / 2 >= x.clientHeight));
    check(gap, 'no column runs out of cards');
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'wall-1280-light.png') });

    const box = await p.$eval('.review-wall', (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await p.waitForTimeout(700);
    await p.mouse.move(box.x, box.y); await p.waitForTimeout(100);
    check(still(await moved(p)), 'the mouse over it stops it');
    // A click anywhere, a loop copy included, opens that review.
    const under = await p.evaluate(({ x, y }) => document.elementFromPoint(x, y).closest('.wall-card')?.dataset.id, box);
    if (under) { await p.mouse.click(box.x, box.y); check(await dialogOpen(p), 'a click opens the review'); await p.click('#review-view-close'); }
    const copy = await p.evaluate(() => { const w = document.querySelector('.review-wall').getBoundingClientRect(); document.querySelectorAll('.marquee-track').forEach((t) => t.getAnimations().forEach((a) => { a.currentTime = a.effect.getTiming().duration * 0.6; }));
      for (let y = w.top + 80; y < w.bottom - 80; y += 20) for (let x = w.left + 40; x < w.right; x += 60) { const e = document.elementFromPoint(x, y); const b = e && e.closest('.marquee-copy .wall-card'); if (b) return { x, y, id: b.dataset.id }; } return null; });
    if (copy) { await p.mouse.click(copy.x, copy.y); check(await dialogOpen(p) && await p.$eval('#review-view', (e) => e.dataset.id) === copy.id, 'a loop copy opens its review too'); await p.click('#review-view-close'); } else check(false, 'found a loop copy to click');
    await p.mouse.move(5, 5); await p.waitForTimeout(150);
    check(!still(await moved(p)), 'it moves again when the mouse leaves');

    // Keyboard.
    await p.evaluate(() => document.getElementById('reviews-all').focus());
    await p.keyboard.press('Tab'); await p.waitForTimeout(100);
    check(await p.evaluate(() => document.activeElement.matches('.wall-card')) && still(await moved(p)), 'keyboard focus stops it');
    const seen = await p.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); const w = document.querySelector('.review-wall').getBoundingClientRect(); return r.bottom > w.top && r.top < w.bottom; });
    check(seen, 'the focused card is in view');
    const id = await p.evaluate(() => document.activeElement.dataset.id);
    await p.keyboard.press('Enter');
    check(await dialogOpen(p), 'Enter opens the review');
    await p.keyboard.press('Escape');
    check(!await dialogOpen(p) && await p.evaluate(() => document.activeElement.dataset.id) === id, 'Escape closes it and returns to the card');
    check(errors.length === 0 && (await p.evaluate(() => window.__csp)).length === 0, `no errors, no CSP blocks (${errors} ${await p.evaluate(() => window.__csp)})`);

    // The whole review.
    await p.$eval(cardById('photo'), (e) => e.click());
    const full = await p.$eval('#review-view', (e) => e.innerText);
    check(full.includes(LONG.slice(-60)) && /Universiti Malaya/.test(full) && /CPU:/.test(full), 'the whole review: full text, university, specs');
    check(await p.$('#review-view .card-photo img') !== null, 'with its photo');
    await p.waitForFunction(() => document.querySelector('#review-view .card-photo img').naturalWidth);
    const pic = await p.$eval('#review-view .card-photo img', (i) => { const r = i.getBoundingClientRect(); return [r.width / r.height, i.naturalWidth / i.naturalHeight, r.height / innerHeight]; });
    check(Math.abs(pic[0] - pic[1]) < 0.03 && pic[2] < 0.6, `the whole photo, not cropped (${pic.map((n) => n.toFixed(2))})`);
    if (SHOTS) { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, 'review-1280-light.png') }); }
    // The window is not a button: nothing in it lifts under the mouse, and a
    // click on its text and then a key (a screenshot, say) draws no ring round it.
    await p.hover('#review-view .card-review'); await p.waitForTimeout(400);
    const lift = await p.$eval('#review-view .laptop-card', (c) => { const s = getComputedStyle(c); return [s.transform, s.boxShadow].join(' '); });
    check(lift === 'none none', `the open review stays flat under the mouse (${lift})`);
    await p.click('#review-view .card-review'); await p.keyboard.press('Shift');
    const ring = await p.evaluate(() => [document.activeElement.id, getComputedStyle(document.activeElement).outlineStyle].join(' '));
    check(ring === 'review-view none', `no ring round the whole window (${ring})`);
    await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.id !== 'review-view' && getComputedStyle(document.activeElement).outlineStyle === 'solid'), 'its buttons still show theirs');
    // Hallmark audit, 2026-12-24.
    const look = await p.evaluate(() => {
      const q = (s) => document.querySelector('#review-view ' + s); const r = (e) => e.getBoundingClientRect();
      const x = document.createRange(); x.selectNodeContents(q('#review-view-close'));
      const v = r(document.getElementById('review-view'));
      return { name: q('.laptop-model').textContent, badge: !!q('.brand-badge'), row: r(q('.card-price')).top < r(q('.laptop-model')).bottom && r(q('.card-price')).bottom > r(q('.laptop-model')).top,
        specs: [...document.querySelectorAll('#review-view .specs-list li')].map((l) => l.textContent), quote: q('.card-review').textContent.replace(/^(.).*(.)$/s, '$1$2'),
        cross: Math.abs(x.getBoundingClientRect().right - r(q('.card-price')).right), actions: r(q('.card-actions')).bottom <= v.bottom,
        targets: ['.btn-helpful', '.compare-check', '.btn-report'].map((s) => Math.round(r(q(s)).height)) };
    });
    check(look.name === 'Acer Swift 3' && !look.badge && look.row, `one title, brand and model, with the price beside it (${look.name})`);
    check(look.specs.length === 4 && look.specs.every((s) => !s.includes('|')), `each spec on its own row (${look.specs.join(' / ')})`);
    check(look.quote === '“”', `the wall's quote marks (${look.quote})`);
    check(look.cross <= 2, `the x lines up with the price (${look.cross.toFixed(1)}px)`);
    check(look.targets.every((h) => h >= 44), `44px buttons on a computer too (${look.targets})`);
    const dup = await p.evaluate(() => { const all = [...document.querySelectorAll('[id]')].map((e) => e.id); return all.filter((x, i) => all.indexOf(x) !== i); });
    check(dup.length === 0, `no id is used twice (${dup})`);
    const bad = await axe(p); check(bad.length === 0, `axe, review open (${bad})`);
    const votes = () => p.$eval('#review-view .btn-helpful', (b) => [b.classList.contains('voted'), b.querySelector('.help-count').textContent]);
    const v0 = await votes(); await p.click('#review-view .btn-helpful'); const v1 = await votes();
    check(!v0[0] && v1[0] && +v1[1] === +v0[1] + 1 && posts.length === 1, `Helpful counts in it (${v0} > ${v1})`);
    await p.click('#review-view .compare-check input');
    check(await p.evaluate(() => app.state.compareList.includes('photo')), 'Bandingkan works in it');
    check(/\S/.test(await p.$eval('#review-view-status', (e) => e.innerText)), 'and says so where it can be seen');
    await p.click('#review-view-close');
    await p.evaluate(() => { app.state.compareList = app.state.allSubmissions.slice(3, 6).map((s) => s.id); });
    await p.$eval(cardById('evil'), (e) => e.click());
    await p.click('#review-view .compare-check input'); await p.waitForTimeout(300);
    check(!await p.$eval('#review-view .compare-check input', (e) => e.checked) && /3/.test(await p.$eval('#review-view-status', (e) => e.innerText)), 'a fourth compare unticks and says why');
    await p.click('#review-view .btn-report'); await p.click('#review-view .report-yes'); await p.waitForTimeout(200);
    check(!await dialogOpen(p) && await p.$$eval('.wall-card[data-id="evil"]', (e) => e.length) === 0, 'a reported review closes and leaves the wall');
    // The browser reports a close a moment later: that must not empty a review opened meanwhile.
    const again = await p.evaluate(async () => { ReviewWall.open('photo'); ReviewWall.close(); ReviewWall.open('broken'); await new Promise((r) => setTimeout(r, 200)); const d = document.getElementById('review-view'); return d.open && d.innerText; });
    check(/Broken 1/.test(again), 'a review opened right after closing another keeps its content');
    await p.click('#review-view-close');
    await p.$eval(cardById('photo'), (e) => e.click());
    await p.evaluate(() => { location.hash = '#/qa'; }); await p.waitForTimeout(300);
    check(!await dialogOpen(p), 'leaving the page closes the review');
    await ctx.close();
  }

  { // Searching, filters, "Lihat semua".
    const { ctx, p } = await open(browser, jpeg); await wallUp(p);
    await p.fill('#search-input', 'acer'); await p.waitForTimeout(150);
    check(!await shown(p, '.review-wall') && await shown(p, '#explore-grid .laptop-card'), 'a search shows still cards');
    const n = await p.$$eval('#explore-grid .laptop-card', (e) => e.length);
    check(new RegExp(`Hasil carian.*${n} ulasan`).test(await head(p)), `with its own heading and count (${await head(p)})`);
    await p.fill('#search-input', ''); await p.waitForTimeout(150);
    check(await shown(p, '.review-wall') && !still(await moved(p)), 'clearing it brings the moving wall back');
    await p.selectOption('#filter-brand', 'Acer'); await p.waitForTimeout(100);
    check(!await shown(p, '.review-wall'), 'a filter shows still cards'); await p.selectOption('#filter-brand', 'all');
    await p.selectOption('#sort-select', 'price-asc'); await p.waitForTimeout(100);
    check(!await shown(p, '.review-wall'), 'a chosen order shows still cards'); await p.selectOption('#sort-select', 'helpful');
    check(await p.$eval('#reviews-all', (b) => b.innerText.trim()) === 'Lihat semua ulasan', 'the link says "Lihat semua ulasan"');
    await p.click('#reviews-all'); await p.waitForTimeout(100);
    check(!await shown(p, '.review-wall') && await p.$$eval('#explore-grid .laptop-card', (e) => e.length) === SUBS.length, 'it lists every review, still');
    const budget = (v) => p.$eval('#filter-budget', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    const dear = () => p.$$eval('#explore-grid .laptop-model', (e) => e.some((x) => x.textContent === 'Dear 1'));
    const atTop = await dear(); await budget('9500'); const below = await dear(); await budget('10000');
    check(atTop && !below, `the budget at its top hides nothing, lower it does (${atTop}, ${below})`);
    await p.hover('#explore-grid .laptop-card'); await p.waitForTimeout(400);
    const flat = await p.$$eval('#explore-grid .laptop-card', ([c, other]) => { const s = getComputedStyle(c); return [s.transform, s.boxShadow, s.borderTopColor === getComputedStyle(other).borderTopColor].join(' '); });
    check(flat === 'none none true', `plain cards, which open nothing, do not react to the mouse (${flat})`);
    await p.evaluate(() => app.switchTab('qa')); await p.waitForTimeout(200); await p.evaluate(() => app.switchTab('explore', 'reviews')); await p.waitForTimeout(300);
    check(!await shown(p, '.review-wall'), 'and stays still on the next visit to the page');
    await p.click('#reviews-all'); await p.waitForTimeout(100);
    check(await shown(p, '.review-wall'), 'the same link brings the wall back');
    await ctx.close();
  }

  for (const [width, cols] of [[800, 2], [390, 1], [320, 1]]) {
    const { ctx, p } = await open(browser, jpeg, { width, height: 780, touch: width < 640, scheme: width === 390 ? 'dark' : 'light' }); await wallUp(p);
    check(await p.$$eval('.review-wall .marquee', (c) => c.length) === cols, `${width}px: ${cols} column(s)`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: nothing sticks out`);
    const bad = await axe(p); check(bad.length === 0, `${width}px: axe (${bad})`);
    check(await p.$eval('#reviews-all', (b) => b.getBoundingClientRect().height) >= (width < 640 ? 44 : 24), `${width}px: the link is easy to tap`);
    if (SHOTS) { await p.$eval('#reviews-head', (e) => e.scrollIntoView()); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `wall-${width}.png`) }); }
    if (width === 390) {
      const at = await p.$eval('.review-wall', (e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width - 6, y: r.y + r.height / 2 }; });
      await p.waitForTimeout(600);
      await p.$eval('.review-wall', (e) => e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }))); await p.waitForTimeout(80);
      check(still(await moved(p)), 'a touch stops it');
      await p.waitForTimeout(3700); check(!still(await moved(p)), 'and it moves again 4 seconds later');
      await p.$eval(cardById('photo'), (e) => e.click()); await p.waitForTimeout(300);
      const q = await p.$eval('#review-view .card-review', (e) => e.scrollHeight <= e.clientHeight + 1);
      check(q && await shown(p, '#review-view .specs-list') && !await shown(p, '#review-view .read-more'), 'phone: the open review is not shortened');
      check(await p.$eval('#review-view', (e) => e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().right <= innerWidth), 'phone: it fits');
      const at2 = await p.$eval('#review-view .card-review', (e) => { const r = e.getBoundingClientRect(); return [r.x + 20, r.y + 10]; });
      await p.mouse.move(...at2); await p.mouse.down(); await p.waitForTimeout(250);
      const press = await p.$eval('#review-view .laptop-card', (c) => getComputedStyle(c).transform); await p.mouse.up();
      check(press === 'none', `phone: it does not shrink under a finger (${press})`);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'review-390-dark.png') });
      void at;
    }
    await ctx.close();
  }

  { // A tall photo leaves room for the rest of the review.
    const a = await browser.newContext(); const tall = await drawJpeg(a, 900, 1200); await a.close();
    for (const [width, height] of [[1280, 850], [390, 780]]) {
      const { ctx, p } = await open(browser, tall, { width, height, subs: SUBS.map((s) => (s.id === 'photo' ? { ...s, reviewText: 'Laju, tahan bateri dan tak berat.' } : s)) }); await wallUp(p);
      await p.$eval(cardById('photo'), (e) => e.click());
      await p.waitForFunction(() => document.querySelector('#review-view .card-photo img').naturalWidth); await p.waitForTimeout(100);
      const fit = await p.evaluate(() => { const v = document.getElementById('review-view'), i = v.querySelector('.card-photo img').getBoundingClientRect(); return [v.scrollHeight - v.clientHeight, Math.round(i.height), +(i.width / i.height).toFixed(2)]; });
      check(fit[0] <= 1 && fit[1] >= 140 && fit[2] === 0.75, `${width}px: a tall photo, whole, with name and buttons in view (${fit})`);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `tall-${width}.png`) });
      await ctx.close();
    }
  }
  { const { ctx, p } = await open(browser, jpeg, { reduced: true }); await p.waitForTimeout(1500);
    check(!await shown(p, '.review-wall') && await shown(p, '#explore-grid .laptop-card') && !await shown(p, '#reviews-all'), 'reduced motion: still cards, no link'); await ctx.close(); }
  { const { ctx, p } = await open(browser, jpeg, { subs: SUBS.slice(0, 5) }); await p.waitForTimeout(1500);
    check(!await shown(p, '.review-wall') && await shown(p, '#explore-grid .laptop-card') && !await shown(p, '#reviews-all'), 'fewer than 6 reviews: still cards'); await ctx.close(); }
  { const { ctx, p } = await open(browser, jpeg, { block: /ReviewWall/ }); await p.waitForTimeout(2500);
    check(await shown(p, '#explore-grid .laptop-card') && !await shown(p, '#reviews-all'), 'if the wall cannot load, the plain cards show'); await ctx.close(); }
  { const { ctx, p } = await open(browser, jpeg, { block: /islands\/loader/ }); await p.waitForTimeout(1500);
    check(await shown(p, '#explore-grid .laptop-card') && !await shown(p, '#reviews-all'), 'the same without the loader'); await ctx.close(); }
  { const { ctx, p } = await open(browser, jpeg, { url: '/en/index.html' }); await wallUp(p);
    check(/What seniors say/.test(await head(p)) && /See all reviews/.test(await head(p)), `English (${await head(p)})`); await ctx.close(); }

  await browser.close();
  console.log(failures.length ? `\n${failures.length} FAILED` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
