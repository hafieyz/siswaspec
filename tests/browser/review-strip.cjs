// Review strip (docs/specs/hero-redesign.md, "Review strip", owner approved
// 2026-12-06, grill-with-docs Q10–Q19):
// - Shows under the Example chips once there are at least 6 real Reviews with
//   text (all courses); otherwise nothing, and the invite keeps its first text.
// - The 12 newest Reviews with text, any rating. A card: a circle
//   with the first letter, first name, "UiTM, course", the laptop, stars, the Review cut to
//   about 90 characters with "…".
// - A card opens that laptop's Reviews in Teroka and counts
//   hero_review_card_click.
// - It moves slowly (about 40s a loop), pauses on hover or focus and with its
//   pause button, and stops while the tab is hidden. Reduced motion: still,
//   and scrollable by hand.
// - Full Hero only. Phones: it takes the bottom 5 Floaters' place, moves at
//   half the speed and follows a finger.
// - Once it shows, the invite reads "N senior dah kongsi. Anda?".
const { chromium } = require('playwright');
const { FIXTURE } = require('../fixtures/fixture-api.cjs');
const { page, run, say, askAndWait, check, failures } = require('./motion-chat.cjs');

const visible = (t, sel) => t.p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && !e.closest('[hidden]'); }).catch(() => false);
const mounted = (t) => t.p.waitForFunction(() => document.querySelector('[data-island="hero-floaters"]')?.dataset.islandState === 'mounted', null, { timeout: 10000 }).catch(() => {});
const ready = (t) => t.p.waitForFunction(() => app.state.reviewsStatus === 'ok', null, { timeout: 10000 }).catch(() => {});
const playing = (t) => t.p.$eval('.review-strip-track', (e) => e.getAnimations().some((a) => a.playState === 'running')).catch(() => false);
const inviteText = (t) => t.p.$eval('#hero-invite', (e) => e.textContent.replace(/\s+/g, ' ').trim());

const SUBS = FIXTURE.submissions;
const NEWEST = [...SUBS].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 12);
const withText = (n, extra = []) => SUBS.slice(0, n).concat(extra);

(async () => {
  const browser = await chromium.launch();

  // ---- Too few Reviews with text: no strip, the invite as before
  {
    const noText = SUBS.slice(5, 9).map((s) => ({ ...s, id: s.id + 'x', reviewText: '   ' }));
    const t = await page(browser, { submissions: withText(5, noText) });
    await ready(t); await t.p.waitForTimeout(300);
    check(!(await visible(t, '#review-strip')), '5 Reviews with text (and 4 without): no Review strip');
    check(await inviteText(t) === 'Senior? Kongsi spec laptop anda', `and the invite keeps its first text ("${await inviteText(t)}")`);
    await t.ctx.close();
  }

  // ---- Enough Reviews: the strip, its cards, the invite's count
  {
    const t = await page(browser, { bodies: [run(say('Baik.'))] });
    await ready(t); await mounted(t); await t.p.waitForTimeout(400);
    check(await visible(t, '#review-strip'), '15 Reviews: the Review strip shows');
    const pos = await t.p.evaluate(() => {
      const s = document.getElementById('review-strip').getBoundingClientRect();
      const c = document.querySelector('.hero-chips').getBoundingClientRect();
      const h = document.getElementById('hero').getBoundingClientRect();
      return { below: s.top >= c.bottom, inside: s.bottom <= h.bottom && s.left >= h.left && s.right <= h.right };
    });
    check(pos.below && pos.inside, 'it sits under the Example chips, inside the hero');
    check(await inviteText(t) === '15 senior dah kongsi. Anda?', `the invite reads "${await inviteText(t)}"`);
    check(await t.p.$eval('#hero-invite', (e) => e.getAttribute('href')) === '#/share', 'and still opens Kongsi');

    const cards = await t.p.$$eval('#review-strip .review-card:not([aria-hidden="true"])', (els) => els.map((e) => ({
      tag: e.tagName,
      name: e.querySelector('.review-card-name')?.textContent,
      from: e.querySelector('.review-card-from')?.textContent,
      letter: e.querySelector('.avatar')?.textContent,
      letterHidden: e.querySelector('.avatar')?.getAttribute('aria-hidden'),
      laptop: e.querySelector('.review-card-laptop')?.textContent.trim(),
      stars: e.querySelector('.review-card-stars')?.getAttribute('aria-label'),
      text: e.querySelector('.review-card-text')?.textContent.trim(),
      label: e.hasAttribute('aria-label'),
    })));
    check(cards.length === 12, `12 cards (${cards.length})`);
    const shorts = await t.p.evaluate((names) => names.map((n) => app.uniShort(n)), NEWEST.map((s) => s.university));
    check(shorts.some((n, i) => n !== NEWEST[i].university), `some fixture universities have a short name (${shorts[0]})`);
    check(cards.every((c, i) => c.name === NEWEST[i].name.split(' ')[0]), `newest first, first name only (${cards[0] && cards[0].name})`);
    check(cards.every((c, i) => c.from === `${shorts[i]}, ${NEWEST[i].course}`), `short university name, then the course (${cards[0] && cards[0].from})`);
    check(cards.every((c) => c.letter === c.name[0].toUpperCase() && c.letterHidden === 'true'), `a circle with the name's first letter, silent to screen readers (${cards[0] && cards[0].letter})`);
    const look = await t.p.$eval('#review-strip .review-card', (e) => {
      const a = e.querySelector('.avatar')?.getBoundingClientRect(), n = e.querySelector('.review-card-name')?.getBoundingClientRect(), f = e.querySelector('.review-card-from')?.getBoundingClientRect();
      return a && n && f && { w: Math.round(a.width), h: Math.round(a.height), left: a.right <= n.left && a.right <= f.left, stacked: n.bottom <= f.top + 1 };
    });
    check(look && look.w === 36 && look.h === 36 && look.left && look.stacked, `the 36px circle sits left of the name and the line under it (${JSON.stringify(look)})`);
    check(cards.every((c, i) => c.laptop === `${NEWEST[i].laptopBrand} ${NEWEST[i].laptopModel}`), `each card names the laptop (${cards[0] && cards[0].laptop})`);
    check(cards.every((c, i) => c.stars === `${NEWEST[i].rating} daripada 5 bintang`), `stars with a spoken rating (${cards[0] && cards[0].stars})`);
    check(cards.every((c, i) => c.text.endsWith('…') && c.text.length <= 91 && NEWEST[i].reviewText.startsWith(c.text.slice(0, -1).trimEnd())), `the Review is cut to about 90 characters with "…" (${cards[0] && cards[0].text.length})`);
    check(cards.every((c) => c.tag === 'BUTTON' && !c.label) && await t.p.getAttribute('#review-strip', 'aria-label') === 'Ulasan senior', 'each card is a button read by its own words, in a part named "Ulasan senior"');
    check(await t.p.$$eval('#review-strip .review-card[aria-hidden="true"]', (els) => els.every((e) => e.inert || e.getAttribute('tabindex') === '-1')), 'the loop copies are hidden from screen readers and the keyboard');

    // Motion
    check(await playing(t), 'it moves');
    const dur = await t.p.$eval('.review-strip-track', (e) => e.getAnimations()[0]?.effect.getTiming().duration);
    check(dur >= 30000 && dur <= 50000, `about 40s a loop (${dur}ms)`);
    const centre = async () => { const b = await t.p.$eval('.review-strip-viewport', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }); await t.p.mouse.move(b.x, b.y); };
    await centre(); await t.p.waitForTimeout(150);
    check(!(await playing(t)), 'it pauses on hover');
    await t.p.mouse.move(5, 5); await t.p.waitForTimeout(150);
    check(await playing(t), 'and moves again after');
    await t.p.focus('#review-strip .review-card >> nth=0'); await t.p.waitForTimeout(150);
    check(!(await playing(t)), 'it pauses while a card has focus');
    await t.p.evaluate(() => document.activeElement.blur()); await t.p.waitForTimeout(150);
    const btn = await t.p.$eval('.review-strip-pause', (e) => ({ label: e.getAttribute('aria-label'), pressed: e.getAttribute('aria-pressed') })).catch(() => null);
    check(btn && btn.pressed === 'false' && /henti/i.test(btn.label), `a pause button (${JSON.stringify(btn)})`);
    await t.p.click('.review-strip-pause'); await t.p.mouse.move(5, 5); await t.p.evaluate(() => document.activeElement.blur()); await t.p.waitForTimeout(150);
    check(!(await playing(t)) && await t.p.$eval('.review-strip-pause', (e) => e.getAttribute('aria-pressed')) === 'true', 'the pause button stops it');
    await t.p.click('.review-strip-pause'); await t.p.mouse.move(5, 5); await t.p.evaluate(() => document.activeElement.blur()); await t.p.waitForTimeout(150);
    check(await playing(t), 'and starts it again');
    await t.p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await t.p.waitForTimeout(150);
    check(!(await playing(t)), 'it stops while the tab is hidden');
    await t.p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await t.p.waitForTimeout(150);
    check(await playing(t), 'and moves again when the tab is back');

    // Desktop: no Floater over it
    const over = await t.p.evaluate(() => {
      const s = document.getElementById('review-strip').getBoundingClientRect();
      const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      return [...document.querySelectorAll('[data-floater]')].filter((f) => { const r = f.getBoundingClientRect(); return r.width && hit(r, s); }).map((f) => f.dataset.floater);
    });
    check(over.length === 0, `desktop: no Floater covers the strip${over.length ? ' (' + over.join(', ') + ')' : ''}`);

    // Compact hero: hidden; back after "Chat baharu"
    await askAndWait(t, 'Kejuruteraan RM3000');
    check(!(await visible(t, '#review-strip')), 'hidden in the Compact hero');
    await t.p.click('#ai-answer [data-act="ai-new"]'); await t.p.waitForTimeout(900);
    check(await visible(t, '#review-strip'), 'back with the full Hero after "Chat baharu"');

    // A card opens that laptop's Reviews in Teroka

    await t.p.evaluate(() => ReviewFilter.pick('brand', 'Dell', document.body)); // a stale filter must not hide it
    await centre(); await t.p.waitForTimeout(150); // the strip stops under the pointer
    const model = await t.p.evaluate(() => { const r = document.querySelector('.review-strip-viewport').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.review-card').dataset.model; });
    const first = SUBS.find((s) => s.laptopModel === model);
    await t.p.mouse.down(); await t.p.mouse.up();
    await t.p.waitForTimeout(600);
    const teroka = await t.p.evaluate(() => ({
      tab: !document.getElementById('view-explore').classList.contains('hidden'),
      reviews: !document.getElementById('pane-reviews').classList.contains('hidden'),
      search: document.getElementById('search-input').value,
      brand: ReviewFilter.state().brand,
      models: [...document.querySelectorAll('#explore-grid .laptop-model')].map((e) => e.textContent.trim()),
    }));
    check(teroka.tab && teroka.reviews, 'a card opens the Reviews in Teroka');
    check(teroka.search === first.laptopModel && teroka.brand === 'all', `filtered to that laptop (search "${teroka.search}", brand ${teroka.brand})`);
    check(teroka.models.length > 0 && teroka.models.every((m) => m.includes(first.laptopModel)), `only that laptop's Reviews show (${teroka.models.join(', ')})`);
    check(t.sent.events.some((e) => e.name === 'hero_review_card_click'), 'and counts hero_review_card_click');
    check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
    await t.ctx.close();
  }

  // ---- Late in the loop most cards on screen are the second copy: they open too
  for (const width of [1280, 390]) {
    const t = await page(browser, { width });
    await ready(t);
    await t.p.waitForSelector('#review-strip .review-card[aria-hidden="true"]', { state: 'attached' });
    const copy = await t.p.evaluate(() => {
      const anim = document.querySelector('.review-strip-track').getAnimations()[0];
      anim.pause(); anim.currentTime = anim.effect.getTiming().duration * 0.96;
      const v = document.querySelector('.review-strip-viewport').getBoundingClientRect();
      const visible = (r) => Math.min(r.right, v.right) - Math.max(r.left, v.left);
      const e = [...document.querySelectorAll('#review-strip .review-card[aria-hidden="true"]')].sort((a, b) => visible(b.getBoundingClientRect()) - visible(a.getBoundingClientRect()))[0];
      const r = e.getBoundingClientRect();
      return { model: e.dataset.model, x: (Math.max(r.left, v.left) + Math.min(r.right, v.right)) / 2, y: r.top + r.height / 2 };
    });
    await t.p.mouse.move(copy.x, copy.y);
    await t.p.mouse.down();
    check(await t.p.evaluate(() => !document.activeElement.closest('[aria-hidden="true"]')), `${width}px: pressing a copy leaves no focus on something hidden`);
    await t.p.mouse.up(); await t.p.waitForTimeout(600);
    const got = await t.p.evaluate(() => ({ hash: location.hash, search: document.getElementById('search-input').value }));
    check(got.hash === '#/explore/reviews' && got.search === copy.model, `${width}px: a copy opens that laptop's Reviews (${JSON.stringify(got)}, expected ${copy.model})`);
    await t.ctx.close();
  }

  // ---- Short laptop screens: Utama still fits without scrolling
  for (const [width, height] of [[1280, 720], [1366, 768]]) {
    const t = await page(browser, { width });
    await t.p.setViewportSize({ width, height });
    await ready(t); await mounted(t); await t.p.waitForTimeout(400);
    const r = await t.p.evaluate(() => ({ scroll: document.documentElement.scrollHeight - innerHeight, strip: !document.getElementById('review-strip').hidden }));
    check(r.strip && r.scroll <= 2, `${width}x${height}: the strip shows and Utama does not scroll (${r.scroll}px)`);
    await t.ctx.close();
  }

  // ---- Text is shown as text
  {
    const evil = { ...SUBS[0], id: 'evil', createdAt: '2026-12-01T00:00:00Z', name: '<b>Ali</b> Abu', reviewText: '<img src=x onerror="window.__pwned=1">' };
    const t = await page(browser, { submissions: withText(6, [evil]) });
    await ready(t); await t.p.waitForTimeout(300);
    const r = await t.p.evaluate(() => ({ pwned: !!window.__pwned, img: !!document.querySelector('#review-strip img'), who: document.querySelector('#review-strip .review-card-name')?.textContent }));
    check(!r.pwned && !r.img && r.who === '<b>Ali</b>', `Review text and names are shown as text (${r.who})`);
    await t.ctx.close();
  }

  // ---- The university list lands after the Reviews: the short names appear
  // in the same cards, so a focused card keeps its focus.
  {
    const t = await page(browser);
    await ready(t); await t.p.waitForTimeout(400);
    const r = await t.p.evaluate(() => {
      const index = app.uniIndex;
      app.uniIndex = null; reviewStrip._sig = null; reviewStrip.render(app.state);
      const now = document.querySelector('#review-strip .review-card'), text = () => now.querySelector('.review-card-from')?.textContent;
      const before = text(); now.focus();
      app.uniIndex = index; reviewStrip.render(app.state);
      return { before, after: text(), kept: now.isConnected && document.activeElement === now };
    });
    check(r.before && r.after && r.before !== r.after && r.kept, `a late university list only changes the text (${JSON.stringify(r)})`);
    await t.ctx.close();
  }

  // ---- A name that starts with an emoji, no name, no university
  {
    const odd = [['😀 Mia', 'UiTM'], ['', 'UiTM'], ['Siti', '']].map(([name, university], i) => ({ ...SUBS[i], id: 'odd' + i, createdAt: `2026-12-0${5 - i}T00:00:00Z`, name, university, course: 'Diploma X' }));
    const t = await page(browser, { submissions: withText(6, odd) });
    await ready(t); await t.p.waitForTimeout(300);
    const r = await t.p.$$eval('#review-strip .review-card', (els) => els.slice(0, 3).map((e) => [e.querySelector('.avatar')?.textContent, e.querySelector('.review-card-name')?.textContent, e.querySelector('.review-card-from')?.textContent]));
    check(r[0][0] === '😀', `an emoji is not cut in half (${r[0]})`);
    check(r[1][0] && r[1][0] === r[1][1][0].toUpperCase(), `no name: the letter follows the stand-in name (${r[1]})`);
    check(r[2][2] === 'Tidak dinyatakan, Diploma X', `no university: says so, as elsewhere on the site (${r[2]})`);
    await t.ctx.close();
  }

  // ---- Reduced motion: still, scrollable, no copies, no pause button
  {
    const t = await page(browser, { reduced: true });
    await ready(t); await t.p.waitForTimeout(300);
    const r = await t.p.evaluate(() => {
      const s = document.querySelector('.review-strip-viewport');
      return { copies: document.querySelectorAll('#review-strip .review-card[aria-hidden="true"]').length, scroll: s.scrollWidth > s.clientWidth && /auto|scroll/.test(getComputedStyle(s).overflowX), pause: !!document.querySelector('.review-strip-pause:not([hidden])') };
    });
    check(!(await playing(t)), 'reduced motion: the strip stands still');
    check(r.scroll && r.copies === 0 && !r.pause, `and scrolls by hand, with no loop copies and no pause button (${JSON.stringify(r)})`);
    await t.ctx.close();
  }

  // ---- Phones: in the bottom band's place
  for (const [width, height] of [[360, 740], [390, 780], [390, 844]]) {
    const t = await page(browser, { width });
    await t.p.setViewportSize({ width, height });
    await ready(t); await mounted(t); await t.p.waitForTimeout(500);
    const r = await t.p.evaluate(() => {
      const s = document.getElementById('review-strip').getBoundingClientRect();
      const h = document.getElementById('hero').getBoundingClientRect();
      const fl = [...document.querySelectorAll('[data-floater]')].map((f) => ({ id: f.dataset.floater, r: f.getBoundingClientRect() }));
      const shown = fl.filter((f) => f.r.width > 0);
      const hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      return { inside: s.top >= h.top && s.bottom <= h.bottom && s.height > 0, shown: shown.length, over: shown.filter((f) => hit(f.r, s)).map((f) => f.id), aboveHeadline: shown.every((f) => f.r.bottom <= document.querySelector('#hero h1').getBoundingClientRect().top), sideways: document.documentElement.scrollWidth - window.innerWidth, onScreen: s.bottom <= Math.min(window.innerHeight, document.querySelector('.bottom-nav')?.getBoundingClientRect().top ?? Infinity), invite: (() => { const a = document.getElementById('hero-invite').getBoundingClientRect(); return shown.filter((f) => hit(f.r, a)).map((f) => f.id); })(),
        // For a failure message: where the pill and the Floaters over it are.
        why: (() => { const a = document.getElementById('hero-invite').getBoundingClientRect(); const R = (x) => [x.left, x.top, x.right, x.bottom].map(Math.round).join(','); return `pill ${R(a)} h1 ${R(document.querySelector('#hero h1').getBoundingClientRect())} y ${Math.round(scrollY)} ` + shown.filter((f) => hit(f.r, a)).map((f) => `${f.id} ${R(f.r)}`).join(' '); })() };
    });
    check(r.inside && r.onScreen, `${width}px: the strip shows inside the hero, on the first screen above the bottom bar`);
    check(r.shown === 2 && r.aboveHeadline, `${width}px: the shorter scene keeps its top 2 Floaters, above the Headline (${r.shown})`);
    check(r.over.length === 0, `${width}px: no Floater covers the strip`);
    check(r.invite.length === 0, `${width}px: no Floater covers the Review invite (${r.invite.join(', ')}; ${r.why})`);
    check(r.sideways <= 0, `${width}px: no sideways scroll (${r.sideways}px over)`);
    await t.ctx.close();
  }

  // ---- Phones (audit 2027-01-02): slow enough to read, swiped by finger, the
  // button beside the row, the course on two lines, and short screens
  await Promise.all([[390, 844], [390, 664], [360, 640], [375, 559], [320, 568]].map(async ([width, height]) => {
    const long = SUBS.map((s, i) => (i % 2 ? s : { ...s, university: 'UiTM', course: 'Bachelor of Early Childhood Education' }));
    const t = await page(browser, { width, submissions: long, context: { hasTouch: true, isMobile: true } }), { p } = t, tag = `${width}x${height}`;
    await p.setViewportSize({ width, height });
    await ready(t); await mounted(t); await p.waitForTimeout(500);
    const m = await p.evaluate(() => {
      const R = (q) => document.querySelector(q).getBoundingClientRect(), v = R('.review-strip-viewport'), b = R('.review-strip-pause'), i = R('#hero-invite'), nav = R('#bottom-nav'), tr = document.querySelector('.review-strip-track');
      return { speed: tr.scrollWidth / 2 / (tr.getAnimations()[0].effect.getTiming().duration / 1000), clear: b.bottom <= v.top && b.left >= i.right, tall: b.height, in: b.right <= innerWidth, seen: Math.round(nav.top - v.top), whole: v.bottom <= nav.top, party: [...document.querySelectorAll('[data-floater]')].filter((f) => f.checkVisibility() && f.getBoundingClientRect().bottom > R('#hero h1').top + 12).length,
        cut: [...document.querySelectorAll('.review-card-from')].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).length, over: document.documentElement.scrollWidth - innerWidth };
    });
    check(m.speed <= 45, `${tag}: slow enough to read (${Math.round(m.speed)}px a second)`);
    check(m.clear && m.in && m.tall >= 44, `${tag}: the pause button covers no card and no link (${JSON.stringify(m)})`);
    check(height > 599 || m.party === 0, `${tag}: no picture covers the Headline (${m.party})`);
    check(m.cut === 0 && m.over <= 0, `${tag}: a long course shows in full, on two lines (${m.cut} cut)`);
    check(height >= 640 ? m.whole : m.seen >= 90, `${tag}: ${height >= 640 ? 'the whole row is' : 'the name, course and laptop are'} above the bottom bar (${m.seen}px)`);

    const c = await t.ctx.newCDPSession(p), y = await p.$eval('.review-strip-viewport', (e) => e.getBoundingClientRect().top + 40);
    const touch = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const at = () => p.$eval('.review-strip-track', (e) => new DOMMatrix(getComputedStyle(e).transform).e);
    const held = async (x) => { await touch('touchStart', x); await p.waitForTimeout(100); const a = await at(); await p.waitForTimeout(300); return Math.abs(await at() - a) < 0.5; };
    check(await held(200), `${tag}: a finger on the row stops it`);
    const a = await at();
    for (let i = 1; i <= 10; i++) { await touch('touchMove', 200 - i * 12); await p.waitForTimeout(16); }
    await p.waitForTimeout(150); const b = await at();
    check(Math.abs(a - b - 120) < 14, `${tag}: it follows a swipe to the left (${Math.round(a - b)}px of 120)`);
    await touch('touchEnd'); await p.waitForTimeout(300);
    check(await p.evaluate(() => location.hash) !== '#/explore/reviews' && !(await playing(t)), `${tag}: a swipe opens nothing, and the row waits a moment`);
    await p.waitForTimeout(2600);
    check(await playing(t), `${tag}: then it moves on`);
    // Back past the start: the loop has no edge.
    await p.$eval('.review-strip-track', (e) => { e.getAnimations()[0].currentTime = 100; });
    await touch('touchStart', 100); for (let i = 1; i <= 10; i++) { await touch('touchMove', 100 + i * 12); await p.waitForTimeout(16); }
    const wrap = await at(), half = await p.$eval('.review-strip-track', (e) => e.scrollWidth / 2);
    check(wrap < -half + 130 && wrap >= -half - 1, `${tag}: a swipe to the right from the first card shows the last (${Math.round(wrap)} of ${-half})`);
    await touch('touchEnd');
    await p.tap('.review-strip-pause'); await p.waitForTimeout(2600);
    check(!(await playing(t)), `${tag}: paused, it stays paused`);
    await touch('touchStart', 150); await touch('touchEnd'); await p.waitForTimeout(700);
    check(await p.evaluate(() => location.hash) === '#/explore/reviews', `${tag}: a tap still opens the Reviews`);
    check(t.errors.length === 0, `${tag}: no page errors (${t.errors})`);
    await t.ctx.close();
  }));

  // ---- The brand once; no model typed: the brand alone, and its Reviews
  {
    const odd = [['ASUS', 'ASUS Vivobook 15'], ['Acer', '-']].map(([laptopBrand, laptopModel], i) => ({ ...SUBS[i], id: 'n' + i, createdAt: `2026-12-2${5 - i}T00:00:00Z`, laptopBrand, laptopModel }));
    const t = await page(browser, { submissions: withText(8, odd) });
    await ready(t); await t.p.waitForTimeout(300);
    const r = await t.p.$$eval('#review-strip .review-card', (e) => e.slice(0, 2).map((x) => x.querySelector('.review-card-laptop').textContent));
    check(r[0] === 'ASUS Vivobook 15' && r[1] === 'Acer', `laptop names read well (${r})`);
    await t.p.$eval('#review-strip .review-card[data-model="Acer"]', (e) => e.click()).catch(() => {}); await t.p.waitForTimeout(600);
    check(await t.p.inputValue('#search-input') === 'Acer', 'no model: the card opens the brand\'s Reviews');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
