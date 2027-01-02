// A pull request's preview (docs/specs/preview-links.md): every student page
// works on sample data, and nothing asks a live server for anything. Made here
// from dist/, so the live build is what the other tests see.
// ONLY=<part> runs one part, SHOTS=<folder> keeps pictures.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const { ONLY, SHOTS } = process.env;
const ROOT = path.join(__dirname, '../..');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const LIVE = /railway\.app|storageapi|cloudflareinsights/;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
let SITE, CSP;

async function open(browser, url, { width = 390, height = 844, scheme = 'light', wait } = {}) {
  const phone = width < 700;
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce', ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  const t = { ctx, asked: [], errors: [], popups: 0 };
  ctx.on('request', (r) => t.asked.push(r.url()));
  await ctx.route(/susercontent|slatic|lazada|openstreetmap|makakami/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route((u) => u.origin === SITE && /(^|\/)$|\.html$/.test(u.pathname), async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  await ctx.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  const p = t.p = await ctx.newPage();
  p.on('pageerror', (e) => t.errors.push(String(e)));
  p.on('popup', () => { t.popups++; });
  await p.goto(SITE + url);
  if (wait) await p.waitForSelector(wait, { timeout: 15000 });
  t.shot = async (name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  t.end = async (tag) => {
    const csp = await p.evaluate(() => window.__csp);
    check(!t.errors.length && !csp.length, `${tag}: no errors, nothing the security rules had to stop ${[...t.errors, ...csp].join(' ').slice(0, 250)}`);
    check(!t.asked.some((u) => LIVE.test(u)), `${tag}: no live server asked ${t.asked.filter((u) => LIVE.test(u)).slice(0, 3)}`);
    await ctx.close();
  };
  return t;
}
const noteText = (p) => p.waitForFunction(() => (document.querySelector('.preview-note') || {}).textContent, null, { timeout: 3000 }).then((h) => h.jsonValue()).catch(() => '');
const loaded = (p, sel) => p.waitForFunction((s) => { const all = [...document.querySelectorAll(s)]; return all.length && all.some((i) => i.complete && i.naturalWidth > 100); }, sel, { timeout: 8000 }).then(() => true, () => false);

const parts = {
  async strip(browser) {
    for (const [url, width, says] of [['/', 390, 'Pratonton, data contoh'], ['/en/', 390, 'Preview, sample data'], ['/', 1280, 'Pratonton, data contoh'], ['/privasi.html', 390, 'Pratonton, data contoh'],
      ['/jadi-rakan.html', 390, 'Pratonton, data contoh'], ['/404.html', 390, 'Pratonton, data contoh'], ['/admin.html', 1280, 'Preview. Admin is off here.'], ['/rakan.html', 390, 'Pratonton. Halaman kedai ditutup di sini.']]) {
      const tag = `${url} ${width}`;
      const t = await open(browser, url, { width }); const { p } = t;
      await p.waitForTimeout(600);
      const box = () => p.evaluate(() => { const s = document.querySelector('.preview-strip'), b = s.getBoundingClientRect(), x = s.querySelector('button').getBoundingClientRect(); return { text: s.innerText.trim(), top: b.top, h: b.height, x: [x.width, x.height], over: document.documentElement.scrollWidth - innerWidth }; });
      const b = await box();
      check(b.text === says && b.top === 0 && b.h === 44 && b.x.every((n) => n >= 44) && b.over <= 0, `${tag}: one thin line at the very top ${JSON.stringify(b)}`);
      await t.shot(`strip${url.replace(/\W/g, '_')}${width}`);
      if (process.env.AXE) {
        await p.evaluate(fs.readFileSync(process.env.AXE, 'utf8'));
        const bad = await p.evaluate(() => axe.run('.preview-strip').then((r) => r.violations.map((v) => v.id)));
        check(!bad.length, `${tag}: the strip has no accessibility problem ${bad}`);
      }
      await p.click('.preview-strip button');
      check((await box()).h === 0, `${tag}: it closes`);
      await p.reload(); await p.waitForTimeout(300);
      check((await box()).h === 0, `${tag}: and stays closed in this tab`);
      await t.end(tag);
    }
    for (const [url, go, says] of [['/jadi-rakan.html', 'label[for="lang-en"]', 'Preview, sample data'], ['/rakan.html', 'text=English', 'Preview. The shop page is off here.']]) {
      const e = await open(browser, url);
      await e.p.locator(go).first().click(); await e.p.waitForTimeout(600);
      check((await e.p.innerText('.preview-strip')).trim() === says, `${url}: the line follows the page to English`);
      await e.ctx.close();
    }
    const t = await open(browser, '/');
    await t.p.keyboard.press('Tab');
    check(await t.p.evaluate(() => document.activeElement.classList.contains('skip-link')), 'the skip link is still the first stop for the keyboard');
    await t.ctx.close();
  },

  async reviews(browser) {
    for (const lang of ['', 'en/']) {
      const t = await open(browser, '/' + lang, { wait: '#review-strip .review-card' });
      check(await t.p.locator('#review-strip .review-card').count() >= 8, `/${lang}: the row on Utama is full`);
      await t.shot('utama' + lang.replace('/', ''));
      await t.end('/' + lang);
    }
    const t = await open(browser, '/#/explore/reviews', { width: 1280, height: 900 }); const { p } = t;
    await p.waitForFunction(() => app.state.reviewsStatus === 'ok');
    check(await p.evaluate(() => app.state.allSubmissions.length) === 12, 'twelve sample reviews');
    check(await loaded(p, 'img[src*="/preview-api/api/submissions/"]'), 'their photos show');
    await t.shot('ulasan');
    await p.evaluate(() => app.toggleHelpful ? app.toggleHelpful('contoh-1') : app.voteHelpful('contoh-1')).catch(() => {});
    await t.end('reviews');
  },

  async send(browser) {
    const t = await open(browser, '/'); const { p } = t;
    await p.waitForFunction(() => app.state.reviewsStatus === 'ok');
    await p.evaluate(() => {
      app.switchTab('share');
      const set = (id, val) => { document.getElementById(id).value = val; };
      set('share-name', 'Ujian'); set('share-course', 'Sains Komputer'); set('share-category', 'CS'); app.uniShowCustom(true); set('share-university-custom', 'Universiti Contoh');
      set('share-brand', 'Acer'); set('share-model', 'Nitro 5'); set('share-cpu', 'Ryzen 5 5600H'); set('share-price', '3000'); set('share-ram', '16'); set('share-storage', '512');
      app.showShareStep(3, false); app.setShareRating(4); set('share-review', 'Bateri tahan satu hari kelas. Kipas agak bising.');
    });
    await p.setInputFiles('#share-photo', path.join(ROOT, 'preview/photos/laptop-1.jpg')); await p.evaluate(() => ReviewPhoto.ready());
    await p.click('#share-submit');
    check(await p.waitForSelector('#share-done .celebrate', { timeout: 8000 }).then(() => true, () => false), 'a review with a photo looks sent');
    check(await p.evaluate(() => app.state.allSubmissions.length) === 13, 'and it is in the list');
    await t.shot('sent');
    await p.evaluate(() => app.switchTab('qa'));
    await p.fill('#qa-name', 'Ujian'); await p.selectOption('#qa-tag', 'CS'); await p.fill('#qa-title', 'Soalan ujian pratonton?'); await p.fill('#qa-body', 'Ini soalan ujian untuk pratonton.');
    await p.click('#ask-form button[type="submit"]');
    check(await p.waitForFunction(() => /Soalan ujian pratonton/.test(document.getElementById('qa-list').textContent), null, { timeout: 5000 }).then(() => true, () => false), 'a question looks sent');
    await p.reload(); await p.waitForFunction(() => app.state.reviewsStatus === 'ok' && app.state.qaStatus === 'ok');
    check(await p.evaluate(() => app.state.allSubmissions.length === 12 && app.state.qaData.length === 3), 'both are gone after a refresh');
    await t.end('sending');
  },

  async shops(browser) {
    const t = await open(browser, '/#/explore/shops', { wait: '.rakan-card' }); const { p } = t;
    check(await p.evaluate(() => app.state.partners.length) === 3, 'three sample partner shops');
    check(await p.evaluate(() => app.state.partners.flatMap((s) => s.branches).length) === 1, 'one with a branch');
    await p.locator('.rakan-card button').first().click().catch(() => {});
    check(await loaded(p, 'img[src*="/preview-api/api/partners/"]'), 'their photos show');
    await p.keyboard.press('Escape'); // the button opened the photos
    await t.shot('kedai');
    const wa = p.locator('.rakan-card a[href*="wa.me/"]:visible, .rakan-card a[href^="tel:"]:visible').first();
    await wa.scrollIntoViewIfNeeded(); await wa.click();
    check(await noteText(p) === 'Ditutup dalam pratonton' && t.popups === 0, 'a sample number opens nothing and says so');
    await t.shot('kedai-off');
    await t.end('shops');
  },

  async aid(browser) {
    const t = await open(browser, '/en/#/bantuan', { wait: '#aid-list .aid' }); const { p } = t;
    const heads = await p.$$eval('#aid-list section h2', (h) => h.map((x) => x.textContent));
    check(['Open now', 'Opening soon', 'Closed'].every((w) => heads.some((h) => h.startsWith(w))), 'aid that is open, opens soon and has closed ' + heads);
    await p.locator('#aid-list a[href*="contoh.gov.my"]').first().click();
    check(await noteText(p) === 'Off in preview' && t.popups === 0, 'its official page does not open');
    await t.shot('bantuan');
    await t.end('aid');
  },

  async buy(browser) {
    const t = await open(browser, '/#/explore/models', { wait: '#pane-models a[href*="lazada"], #pane-models a[href*="invl.me"]' }); const { p } = t;
    check(await p.$$eval('#pane-models a[href*="invl.me"]', (a) => a.length) > 0 || await p.evaluate(() => app.state.models && app.state.models.some((m) => m.shop === 'shopee')), 'real laptops of both shops');
    await p.locator('#pane-models a[href*="lazada"]:visible, #pane-models a[href*="invl.me"]:visible').first().click();
    check(await noteText(p) === 'Ditutup dalam pratonton' && t.popups === 0, 'a buy button opens nothing and says so');
    await t.shot('model');
    check(!t.asked.some((u) => /invl\.me|s\.lazada|shopee\.com/.test(u)), 'no shop was visited');
    await t.end('buying');
    const q = await open(browser, '/#/quickmatch');
    const body = await q.p.evaluate(() => app.fetchQmMatch('Engineering', 4000, ''));
    check(body && body.listings.length === 3 && body.listings.every((l) => l.priceRm <= 4000 && l.specs.gpu), 'Quick Match finds laptops in the budget, with what the course needs');
    const low = await q.p.evaluate(() => app.fetchQmMatch('Engineering', 600, ''));
    check(low && !low.listings.length && low.cheapestMeetingMinimum, 'and the cheapest one when the budget is too low');
    await q.end('Quick Match');
  },

  async chat(browser) {
    const t = await open(browser, '/', { width: 1280, height: 900 }); const { p } = t;
    await p.waitForFunction(() => typeof advisor !== 'undefined' && app.state.reviewsStatus === 'ok');
    const ask = async (q) => { await p.evaluate((x) => advisor.ask(x, 'hero'), q); await p.waitForFunction(() => advisor.state.status === 'ready' && advisor.state.items.at(-1).kind !== 'user', null, { timeout: 15000 }); return p.evaluate(() => { const i = advisor.state.items, from = i.findLastIndex((x) => x.kind === 'user'); return { kinds: i.slice(from + 1).map((x) => x.kind), text: i.slice(from + 1).filter((x) => x.kind === 'assistant').map((x) => x.text).join(' ') }; }); };
    let r = await ask('Saya nak laptop');
    check(/^Contoh jawapan/.test(r.text) && /kursus/.test(r.text) && !r.kinds.includes('cards'), 'Tanya asks for the course and budget, and says it is a sample ' + JSON.stringify(r));
    r = await ask('CS, bajet RM4000');
    check(r.kinds.includes('cards') && await p.locator('#ai-log .ai-cards, #ai-log [class*="ai-card"]').count() > 0, 'then shows laptops ' + r.kinds);
    await t.shot('chat');
    r = await ask('Banding laptop ini'); check(r.kinds.includes('compare'), 'compares them ' + r.kinds);
    r = await ask('Kedai baiki laptop dekat UM'); check(r.kinds.includes('shops'), 'and finds shops ' + r.kinds);
    await p.evaluate(() => { advisor.ask('CS RM5000', 'hero'); });
    await p.waitForTimeout(900); await p.evaluate(() => advisor.stop && advisor.stop());
    await p.waitForTimeout(500);
    check(await p.evaluate(() => advisor.state.status) !== 'streaming', 'an answer can be stopped');
    await t.end('chat');
  },

  async other(browser) { // Jadi Rakan's form, admin and the shop's page.
    let t = await open(browser, '/jadi-rakan.html');
    const reply = await t.p.evaluate(() => fetch('/preview-api/api/partner-applications', { method: 'POST', body: '{}' }).then((r) => r.status));
    check(reply === 201, 'an application looks sent');
    await t.end('Jadi Rakan');
    for (const [url, api] of [['/admin.html', '/admin-api/session'], ['/rakan.html', '/rakan-api/me']]) {
      t = await open(browser, url);
      await t.p.waitForTimeout(600);
      check(await t.p.evaluate((a) => fetch(a).then((r) => r.status), api) === 503, `${url}: its API is off`);
      check(!t.asked.some((u) => /(admin|rakan)-api\//.test(u)), `${url}: and never asked for`);
      await t.end(url);
    }
    t = await open(browser, '/');
    const out = await t.p.evaluate(() => Promise.all(['https://api.example.org/x', '/preview-api/api/unknown'].map((u) => fetch(u).then((r) => r.status, () => 'refused'))));
    check(out.join() === 'refused,404', 'any other server is refused ' + out);
    await t.ctx.close();
  },
};

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-site-'));
  fs.cpSync(path.join(ROOT, 'dist'), dir, { recursive: true });
  const { buildPreview } = await import('../../scripts/build-preview.mjs');
  const { serve } = await import('../../scripts/serve.mjs');
  buildPreview(dir);
  const server = await serve(dir, 0);
  SITE = `http://127.0.0.1:${server.address().port}`;
  CSP = fs.readFileSync(path.join(dir, '_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].replace('; upgrade-insecure-requests', '').trim();
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const names = Object.keys(parts).filter((n) => !ONLY || n === ONLY);
  for (let i = 0; i < names.length; i += 2) {
    await Promise.all(names.slice(i, i + 2).map((n) => parts[n](browser).catch((e) => check(false, `${n}: ${e.message.slice(0, 400)}`))));
  }
  await browser.close();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
  if (failures.length) { console.log(`\n${failures.length} FAILED`); process.exit(1); }
  console.log('\nall passed');
})();
