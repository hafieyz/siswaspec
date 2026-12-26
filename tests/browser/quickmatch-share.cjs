// Sharing a Quick Match result with a friend or a seller
// (docs/specs/quickmatch-share.md): the sheet, the picture, the message, what
// stays hidden, and what the person who opens the link sees.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const RULES = { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] };
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const CORS = { 'access-control-allow-origin': '*' };
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const review = (id, laptopBrand, laptopModel, priceRm, ramGb, storageGb) => ({
  id, laptopBrand, laptopModel, priceRm, ramGb, storageGb, cpu: 'Intel Core i7', gpu: 'NVIDIA RTX 3050', name: 'Ujian', university: 'UPSI',
  course: 'Sains Komputer', courseCategory: 'CS', yearOfStudy: 3, rating: 5, review: 'Laptop ini memang elok untuk kursus saya.', helpfulCount: 0, createdAt: '2026-12-01T00:00:00Z' });
const REVIEWS = [review('r1', 'Lain-lain', 'LEVEL 51 FORGE 15S', 3900, 16, 512), review('r2', 'Lenovo', 'IdeaPad Slim 5', 3100, 16, 512), review('r3', 'ASUS', 'TUF F15', 3500, 4, 512)];
const listing = (id, name, priceRm, checks) => ({ id, shop: 'shopee', name, displayName: name, priceRm, priceFrom: true, url: 'https://shopee.com.my/product/1/' + id,
  score: 37, specs: { ramGb: 16, storageGb: 512, cpu: 'Core i7' }, checks: { ramOk: true, minRamGb: 16, storageOk: true, minStorageGb: 512, needsDiscreteGpu: false, ...checks } });
const MATCH = { listings: [listing('11', 'Lenovo ThinkPad T590 dengan nama yang sangat panjang sekali', 555), listing('12', 'Dell Latitude 7290', 999, { storageOk: false })],
  cheapestMeetingMinimum: null, pricesAsOf: '2026-12-24T00:00:00Z', pricesAsOfByShop: { shopee: '2026-12-24T00:00:00Z' } };

// share: 'on' gives the page a phone's share menu, 'off' takes it away.
async function load(browser, { width = 390, scheme = 'light', touch = true, share = 'on', reduced = true, reviews = REVIEWS, match = MATCH, stored = null, hash = '#/quickmatch', lang = '', delayMs = 0 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: scheme, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true });
  const events = [], blocked = [], errors = [];
  await ctx.route(/railway\.app/, (r) => {
    const u = r.request().url();
    if (u.endsWith('/health')) return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: '{"ok":true}' });
    if (u.endsWith('/event')) { try { events.push(JSON.parse(r.request().postData() || '{}').name); } catch (e) { /* not ours */ } return r.fulfill({ status: 204, headers: CORS }); }
    if (/\/match\?/.test(u)) return match ? r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(match) }) : r.abort();
    return r.abort();
  });
  await ctx.route(/shopee|susercontent|openstreetmap|slatic|lazada|cloudflareinsights|wa\.me/, (r) => r.abort());
  await serveFixtureApi(ctx, { submissions: reviews, delayMs });
  await ctx.route((u) => u.origin === new URL(SITE).origin && /(\/|\.html)$/.test(u.pathname), async (r) => {
    const res = await r.fetch();
    return r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  await ctx.addInitScript(([mode, lang0]) => {
    if (lang0 && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('siswaSpecs_lang', lang0); }
    window.shared = []; window.copied = [];
    const set = (o, k, value) => Object.defineProperty(o, k, { configurable: true, value });
    set(navigator, 'canShare', mode === 'on' ? (d) => !!(d.files && d.files.length) : undefined);
    set(navigator, 'share', mode === 'on' ? async (d) => { window.shared.push({ text: d.text, type: d.files[0].type, name: d.files[0].name, size: d.files[0].size }); } : undefined);
    set(navigator, 'clipboard', { writeText: async (t) => { window.copied.push(t); } });
  }, [share, stored]);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) blocked.push(m.text()); });
  await p.goto(SITE + lang + '/' + hash); await p.waitForTimeout(1200);
  return { ctx, p, events, blocked, errors };
}
const axeOn = async (p, sel) => {
  await p.evaluate(fs.readFileSync(AXE, 'utf8'));
  return p.evaluate(async ([s, rules]) => (await axe.run({ include: [s] }, rules)).violations.map((v) => `${v.id}(${v.nodes.map((n) => n.target.join(' ')).join('|')})`), [sel, RULES]);
};
async function match(p, { budget = 4000, prio = 'performance', cat = 'CS' } = {}) {
  await p.click(`#qm-cat-cards [data-arg="${cat}"]`);
  await p.evaluate((b) => app.qmUpdateBudget(b), budget);
  await p.click('#qm-step-2 [data-act="qm-next"]');
  await p.click(`#qm-step-3 [data-arg="${prio}"]`);
  await p.waitForSelector('#qm-share-box');
}
const sheet = (p) => p.evaluate(() => { const d = document.getElementById('share-sheet'); return { card: d.querySelector('canvas').getAttribute('aria-label'), msg: d.querySelector('pre').textContent, all: d.innerText, wa: d.querySelector('a[href^="https://wa.me/"]').href }; });
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

const parts = {
  // ---- Reviews, phone: friend, then seller ----
  async phone(browser) {
    const { ctx, p, events, blocked, errors } = await load(browser);
    await match(p);
    const labels = await p.$$eval('#qm-share-box button', (els) => els.map((e) => e.textContent.trim()));
    check(labels.join() === 'Kawan,Penjual', `the box offers a friend and a seller (${labels})`);
    let a = await axeOn(p, '#qm-share-box'); check(!a.length, `axe: box (${a})`);
    await p.click('#qm-share-box [data-arg="friend"]'); await p.waitForSelector('#share-sheet[open]');
    let s = await sheet(p);
    check(/LEVEL 51 FORGE 15S/.test(s.card) && !/Lain-lain/.test(s.card), 'friend card: laptop names, without the brand "Lain-lain"');
    check(/100\/100/.test(s.card) && /Sesuai/.test(s.card) && /Sebahagian sesuai/.test(s.card), 'friend card: label and score');
    check(/RM 3,100/.test(s.card) && /RM 4,000/.test(s.card), 'friend card: prices and budget');
    check(/^Quick Match bagi laptop ni untuk Sains Komputer, bawah RM 4,000:/.test(s.msg) && s.msg.endsWith('https://siswaspecs.com/#/quickmatch/cs-4000-performance'), `friend message (${JSON.stringify(s.msg)})`);
    check(decodeURIComponent(s.wa.split('text=')[1]) === s.msg, 'the WhatsApp link holds exactly the message shown');
    await p.waitForSelector('#share-sheet .btn-primary:not([aria-disabled="true"])');
    check((await p.textContent('#share-sheet .btn-primary')).trim() === 'Kongsi gambar', 'phone: gold button shares the picture');
    check(await p.locator('#share-sheet .btn-primary').count() === 1, 'one gold button');
    await p.click('#share-sheet .btn-primary'); await p.waitForTimeout(150);
    const sent = await p.evaluate(() => [window.shared, window.copied]);
    check(sent[0].length === 1 && sent[0][0].type === 'image/png' && sent[0][0].size > 20000 && sent[0][0].text === s.msg, `picture and text go together (${JSON.stringify(sent[0].map((x) => x.size))})`);
    check(sent[1][0] === s.msg && /Mesej disalin/.test(await p.textContent('#share-sheet [role=status]')), 'the message is copied too, and says so');
    const drawn = await p.evaluate(() => { const c = document.querySelector('#share-sheet canvas'); const d = c.getContext('2d').getImageData(720, 90, 300, 280).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4) seen.add(d[i] >> 4 << 8 | d[i + 1] >> 4 << 4 | d[i + 2] >> 4); return [c.width, c.height, seen.size]; });
    check(drawn[0] === 1080 && drawn[1] === 1350 && drawn[2] > 40, `the picture is 1080 x 1350 with the mascot in it (${drawn})`);
    a = await axeOn(p, '#share-sheet'); check(!a.length, `axe: friend sheet (${a})`);
    const small = await p.$$eval('#share-sheet button, #share-sheet a, #share-sheet summary, #share-sheet label', (els) => els.filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()));
    check(!small.length, `every control is at least 44px (${small})`);
    for (const w of [360, 390]) {
      await p.setViewportSize({ width: w, height: 844 });
      await p.waitForFunction((n) => innerWidth === n, w);
      await p.waitForTimeout(500); // the buttons ease to their new padding
      const over = await p.$$eval('#share-sheet .share-more > *', (els) => els.filter((e) => e.offsetParent && (e.lastChild.getBoundingClientRect().width > e.clientWidth - 4 || (innerWidth > 380 && e.lastChild.getBoundingClientRect().height > 24))).map((e) => e.textContent));
      check(!over.length, `${w}px: button labels fit${w > 380 ? ' on one line' : ''} (${over})`);
    }

    await p.click('#share-sheet [data-side="seller"]');
    s = await sheet(p);
    check(!/4,000|4000/.test(s.all + s.card + s.msg + decodeURIComponent(s.wa)), 'seller: the budget is nowhere at first (card, message, link)');
    check(!/RM/.test(s.card + s.msg), 'seller: no laptop prices');
    check(/16GB ke atas/.test(s.card) && /512GB ke atas/.test(s.card) && /IdeaPad Slim 5/.test(s.card) && !/TUF F15/.test(s.card), 'seller: needs, and only laptops that meet them');
    check(s.msg.endsWith('/#/quickmatch/seller-cs-performance'), 'seller: link without the budget');
    a = await axeOn(p, '#share-sheet'); check(!a.length, `axe: seller sheet (${a})`);
    await p.click('#share-sheet [role="switch"]');
    s = await sheet(p);
    check(/RM 4,000/.test(s.card) && s.msg.endsWith('/#/quickmatch/seller-cs-4000-performance'), 'seller: the switch shows the budget in the card and the link');
    check(await p.evaluate(() => document.activeElement === document.querySelector('#share-sheet [role="switch"]')), 'the switch keeps focus');
    await p.click('#share-sheet [data-do="copy"]');
    check(/Disalin/.test(await p.textContent('#share-sheet [data-do="copy"]')) && (await p.evaluate(() => window.copied.at(-1))) === 'https://siswaspecs.com/#/quickmatch/seller-cs-4000-performance', 'copy link says it is copied');
    await p.click('#share-sheet [data-do="show"]');
    check(await p.isVisible('#share-sheet.is-full canvas') && !(await p.isVisible('#share-sheet .btn-primary')), 'show screen: only the picture');
    await p.keyboard.press('Escape');
    check(await p.isVisible('#share-sheet .btn-primary'), 'Escape leaves the full picture first');
    check(await wide(p), 'no sideways scroll');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(!(await p.$('#share-sheet[open]')) && await p.evaluate(() => document.activeElement.dataset.arg === 'friend'), 'Escape closes the sheet, focus goes back');
    await p.click('#qm-share-box [data-arg="seller"]'); await p.waitForSelector('#share-sheet[open]');
    check(!/4,000/.test((await sheet(p)).card), 'the budget is hidden again next time');
    await p.evaluate(() => { location.hash = '#/explore'; }); await p.waitForTimeout(300);
    check(!(await p.$('#share-sheet[open]')), 'leaving the page closes the sheet');
    check(events.filter((e) => e === 'quickmatch_share_friend').length === 1 && events.filter((e) => e === 'quickmatch_share_seller').length === 1, `each side is counted once per opening (${events.filter((e) => /share/.test(e))})`);
    check(!blocked.length && !errors.length, `no page errors or blocked files (${[...blocked, ...errors]})`);
    await ctx.close();
  },

  // ---- Computer, a phone that can't share pictures, dark, 360px ----
  async screens(browser) {
    for (const o of [{ width: 1280, touch: false, share: 'on' }, { width: 360, share: 'off', scheme: 'dark' }]) {
      const tag = `${o.width}px${o.touch === false ? ' computer' : ' without a share menu'}`;
      const { ctx, p, errors } = await load(browser, o);
      await match(p);
      await p.click('#qm-share-box [data-arg="friend"]'); await p.waitForSelector('#share-sheet .btn-primary:not([aria-disabled="true"])');
      check((await p.textContent('#share-sheet .btn-primary')).trim() === 'Simpan gambar', `${tag}: gold button saves the picture`);
      const names = await p.$$eval('#share-sheet .share-more > *', (els) => els.filter((e) => e.offsetParent).map((e) => e.textContent.trim()));
      check(names.join() === 'Teks WhatsApp,Salin pautan', `${tag}: no second save button (${names})`);
      const [file] = await Promise.all([p.waitForEvent('download'), p.click('#share-sheet .btn-primary')]);
      check(file.suggestedFilename() === 'siswaspecs-laptop.png' && fs.statSync(await file.path()).size > 20000, `${tag}: the picture downloads`);
      const box = await p.locator('#share-sheet').boundingBox();
      check(o.touch === false ? box.width >= 700 && box.y > 20 : Math.round(box.y + box.height) === 844 && box.width === 360, `${tag}: ${o.touch === false ? 'a window' : 'a sheet from the bottom'} (${JSON.stringify(box)})`);
      const a = await axeOn(p, '#share-sheet'); check(!a.length, `${tag}: axe (${a})`);
      check(await wide(p) && !errors.length, `${tag}: no sideways scroll or errors (${errors})`);
      await ctx.close();
    }
  },

  // ---- Shopee and Lazada results, and results with nothing to show ----
  async listings(browser) {
    let { ctx, p } = await load(browser, { reviews: [] });
    await match(p, { budget: 2000 });
    await p.click('#qm-share-box [data-arg="friend"]'); await p.waitForSelector('#share-sheet[open]');
    let s = await sheet(p);
    check(/Cukup RAM & storan/.test(s.card) && !/37/.test(s.card), 'shop laptops: enough RAM and storage, not the low score');
    check((s.card.match(/Cukup RAM/g) || []).length === 1 && /Sebahagian sesuai/.test(s.card), 'shop laptops: the label only when both are enough');
    check(/Dari RM 555/.test(s.card) && /24 Dis 2026/.test(s.card), 'shop laptops: "Dari" price with the day it was read');
    check(/sangat panjang sekali/.test(s.msg) && !/shopee\.com|invl/.test(s.msg), 'message: the whole name, no shop link');
    await p.click('#share-sheet [data-side="seller"]'); s = await sheet(p);
    check(/ThinkPad T590/.test(s.card) && !/Latitude/.test(s.card), 'seller card: only laptops with enough RAM and storage');
    await ctx.close();
    for (const [name, m] of [['over budget', { ...MATCH, listings: [], cheapestMeetingMinimum: listing('13', 'HP 15', 2500) }], ['no answer', null]]) {
      ({ ctx, p } = await load(browser, { reviews: [], match: m }));
      await match(p, { budget: 2000 });
      const l = await p.$$eval('#qm-share-box button', (els) => els.map((e) => e.textContent.trim()));
      check(l.join() === 'Penjual', `${name}: only the seller is offered (${l})`);
      await p.click('#qm-share-box button'); await p.waitForSelector('#share-sheet[open]');
      s = await sheet(p);
      check(/16GB/.test(s.card) && !/HP 15/.test(s.card) && !(await p.locator('#share-sheet [data-side]:visible').count()) && /Tanya penjual/.test(await p.textContent('#share-sheet h2')), `${name}: needs only, nothing to switch to`);
      await ctx.close();
    }
  },

  // ---- What the receiver opens ----
  async open(browser) {
    let { ctx, p, events, errors } = await load(browser, { hash: '#/quickmatch/cs-4000-performance', delayMs: 900 });
    check(await p.isVisible('#qm-shared h1') && !(await p.isVisible('#qm-step-1')), 'friend link: the banner shows while reviews load, no steps');
    await p.waitForSelector('#qm-results-grid .laptop-card');
    check((await p.textContent('#qm-results-heading')).trim() === 'Padanan terkini', 'friend link: "Padanan terkini"');
    check(await p.locator('#qm-results-grid .laptop-card').count() === 3 && !(await p.isVisible('#qm-share-box')), 'friend link: matches, no share box');
    check(await p.locator('#view-quickmatch h1:visible').count() === 1 && await p.locator('#view-quickmatch .btn-primary:visible').count() === 1, 'friend link: one h1, one gold button');
    check(!/Rakan/.test(await p.innerText('#view-quickmatch')), 'friend link: no partner box');
    let a = await axeOn(p, '#view-quickmatch'); check(!a.length, `axe: friend page (${a})`);
    check(events.includes('quickmatch_open_friend') && !events.includes('quickmatch_completed'), `friend link: counted as opened, not as a match done (${events})`);
    await p.click('#qm-shared .btn-primary'); await p.waitForTimeout(300);
    check(await p.isVisible('#qm-step-1') && !(await p.$('#qm-shared')) && p.url().endsWith('#/quickmatch'), '"Cuba untuk kursus saya" starts from the first question');
    check(!errors.length, `friend link: no page errors (${errors})`);
    await p.goBack(); await p.waitForSelector('#qm-shared');
    check(await p.isVisible('#qm-results-grid .laptop-card'), 'Back shows the shared matches again');
    await ctx.close();

    ({ ctx, p, events } = await load(browser, { hash: '#/quickmatch/seller-cs-performance' }));
    let text = await p.innerText('#view-quickmatch');
    check(/Pelajar ini cari laptop/.test(text) && /16GB ke atas/.test(text) && !/RM|Bajet|LEVEL 51/i.test(text), 'seller link: needs only, no budget');
    check(await p.getAttribute('#qm-shared a.btn-primary', 'href') === '/jadi-rakan.html' && await p.locator('#view-quickmatch .btn-primary:visible').count() === 1, 'seller link: one gold button, to Jadi Rakan');
    check(events.includes('quickmatch_open_seller'), 'seller link: counted');
    a = await axeOn(p, '#view-quickmatch'); check(!a.length, `axe: seller page (${a})`);
    await p.goto(SITE + '/#/quickmatch/seller-multimedia-film-7000-balanced'); await p.waitForTimeout(400);
    text = await p.innerText('#view-quickmatch');
    check(/RM 7,000/.test(text) && /1TB ke atas/.test(text) && /Seimbang/.test(text), 'seller link with a budget, and a course name with a dash');
    await ctx.close();

    for (const bad of ['cs-performance', 'cs-99-performance', 'zz-4000-performance', 'seller-cs', '<img src=x onerror=alert(1)>']) {
      ({ ctx, p, events, errors } = await load(browser, { hash: '#/quickmatch/' + encodeURIComponent(bad) }));
      check(await p.isVisible('#qm-step-1') && /Pautan ini tidak lengkap/.test(await p.innerText('#view-quickmatch')) && !events.some((e) => /open/.test(e)) && !errors.length, `broken link "${bad.slice(0, 20)}": first question and one line`);
      if (bad === 'seller-cs') { await p.click('#qm-cat-cards [data-arg="CS"]'); await p.waitForTimeout(200); check(!(await p.$('#qm-link-note')), 'the line goes once they start'); }
      await ctx.close();
    }

    // The link is fine but the internet dropped: don't blame the link.
    ({ ctx, p } = await load(browser, { hash: '#/explore' }));
    await p.route(/quickmatch-share\.js/, (r) => r.abort());
    await p.evaluate(() => { location.hash = '#/quickmatch/cs-4000-performance'; });
    await p.waitForTimeout(600);
    text = await p.innerText('#view-quickmatch');
    check(await p.isVisible('#qm-step-1') && /Semak internet/.test(text) && !/tidak lengkap/.test(text), 'no internet: says so, not that the link is broken');
    await ctx.close();
  },

  // ---- Language: the sharer's, unless the receiver chose one before ----
  async language(browser) {
    let { ctx, p } = await load(browser, { lang: '/en' });
    await match(p); await p.click('#qm-share-box [data-arg="friend"]'); await p.waitForSelector('#share-sheet[open]');
    const s = await sheet(p);
    check(/^Quick Match gave me/.test(s.msg) && s.msg.endsWith('https://siswaspecs.com/en/#/quickmatch/cs-4000-performance') && /Good fit|My laptop/.test(s.card), 'English: card, message and link');
    await ctx.close();
    for (const [stored, lang, want] of [['ms', '/en', '/'], [null, '/en', '/en/'], ['en', '', '/en/']]) {
      ({ ctx, p } = await load(browser, { stored, lang, hash: '#/quickmatch/cs-4000-performance' }));
      check(new URL(p.url()).pathname === want && p.url().endsWith('#/quickmatch/cs-4000-performance'), `chose ${stored}, link ${lang || '/'}: opens ${want}`);
      await ctx.close();
    }
    ({ ctx, p } = await load(browser, { stored: 'ms', lang: '/en', hash: '#/explore' }));
    check(new URL(p.url()).pathname === '/en/', 'other English links stay English');
    await ctx.close();
  },
};

(async () => {
  const browser = await chromium.launch();
  const only = process.argv.slice(2);
  await Promise.all(Object.entries(parts).filter(([k]) => !only.length || only.includes(k)).map(([k, fn]) => fn(browser).catch((e) => check(false, `${k}: ${String(e).split('\n').slice(0, 4).join(' ')}`))));
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
