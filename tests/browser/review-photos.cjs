// Teroka: an approved photo runs across the top of its review card and opens
// large (docs/superpowers/specs/2026-12-24-review-photos-design.md, option A).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const { drawJpeg } = require('../fixtures/photos.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const BUCKET = 'https://contained-briefcase-c7syhq.t3.storageapi.dev';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const XSS = '<img src=x onerror=window.__pwned=1>';
const base = FIXTURE.submissions[0];
const row = (id, extra) => ({ ...base, id, createdAt: '2026-12-20T00:00:00Z', ...extra });
const SUBS = [
  row('with', { laptopModel: 'Swift 3', name: 'Aina', university: 'Universiti Malaya', hasPhoto: true, createdAt: '2026-12-24T00:00:00Z' }),
  row('evil', { laptopModel: XSS, name: XSS, hasPhoto: true, createdAt: '2026-12-23T00:00:00Z' }),
  row('odd', { laptopModel: 'Odd 1', hasPhoto: 'yes', createdAt: '2026-12-22T00:00:00Z' }),
  row('plain', { laptopModel: 'Plain 1', hasPhoto: false }),
];

async function open(browser, jpeg, { url = '/', width = 1280, height = 900, scheme = 'light', subs = SUBS, bad = null, gate = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const asked = [];
  await ctx.route(/railway\.app/, (r) => r.abort());
  await ctx.route(/railway\.app\/api\/submissions\/[^/]+\/photo/, async (r) => {
    const u = r.request().url(); asked.push(u);
    if (gate) await gate;
    if (bad && u.includes(bad)) return r.fulfill({ status: 404, body: '' });
    return r.fulfill({ contentType: 'image/jpeg', body: jpeg });
  });
  await serveFixtureApi(ctx, { submissions: subs });
  await ctx.route((u) => u.origin === SITE && /^\/(en\/)?$/.test(u.pathname), async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + url);
  await p.waitForFunction(() => app.state.reviewsStatus === 'ok');
  await p.evaluate(() => { document.getElementById('sort-select').value = 'newest'; app.switchTab('explore'); app.renderExploreView(); });
  await p.waitForSelector('#explore-grid .laptop-card');
  await p.waitForTimeout(700); // the cards' entrance
  return { ctx, p, asked, errors };
}
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 5000 }).catch(() => {});
const card = (p, i) => p.$eval(`#explore-grid .laptop-card:nth-child(${i})`, (c) => {
  const b = c.querySelector('.card-photo'); const r = c.getBoundingClientRect(); const q = b && b.getBoundingClientRect(); const img = b && b.querySelector('img');
  return { first: !!b && c.firstElementChild === b, gap: q && [q.left - r.left, r.right - q.right, q.top - r.top].map((n) => Math.round(n)), ratio: q && q.width / q.height, h: Math.round(r.height), lazy: img && img.loading, alt: img && img.alt, imgs: c.querySelectorAll('img').length, html: c.outerHTML };
});

(async () => {
  const browser = await chromium.launch();
  const art = await browser.newContext(); const jpeg = await drawJpeg(art, 1200, 900); await art.close();
  check(CSP.match(/img-src [^;]*/)[0].split(' ').includes('https://api-production-60dc.up.railway.app') && CSP.match(/img-src [^;]*/)[0].split(' ').includes(BUCKET), 'the CSP allows pictures from the API and its bucket');
  {
    let go; const gate = new Promise((r) => { go = r; });
    const { ctx, p, asked, errors } = await open(browser, jpeg, { gate });
    const before = await card(p, 1);
    if (!before.first) { check(false, 'an approved photo is the first thing on its card'); await browser.close(); process.exit(1); }
    check(before.gap.every((n) => n >= 0 && n <= 1), `the photo reaches the card's top and both sides (${before.gap})`);
    check(Math.abs(before.ratio - 16 / 9) < 0.02 && before.lazy === 'lazy', `16:9 and lazy (${before.ratio.toFixed(2)}, ${before.lazy})`);
    check(before.alt === `Gambar ${base.laptopBrand} Swift 3 oleh Aina`, `alt text (${before.alt})`);
    go();
    await until(p, () => document.querySelector('.card-photo img').naturalWidth);
    check((await card(p, 1)).h === before.h, `the card does not jump when the photo arrives (${before.h})`);
    check((await card(p, 2)).imgs === 1 && await p.evaluate(() => window.__pwned) === undefined, 'markup in a name stays text');
    const plain = await card(p, 4);
    check(!(await card(p, 3)).first && !plain.first && plain.imgs === 0, 'no photo, no picture and no placeholder (only hasPhoto: true counts)');
    check(asked.length && asked.every((u) => /size=card$/.test(u)), `only the small copy is loaded (${asked.length})`);

    await p.click('#explore-grid .laptop-card:first-child .card-photo');
    await until(p, () => { const i = document.querySelector('#photo-view img'); return i && i.naturalWidth; });
    const big = await p.$eval('#photo-view', (d) => { const i = d.querySelector('img').getBoundingClientRect(); return { open: d.open, text: d.innerText, ratio: i.width / i.height, src: d.querySelector('img').src, focus: d.contains(document.activeElement), label: !!d.getAttribute('aria-labelledby') }; });
    check(big.open && big.focus && big.label && /with\/photo\?size=full$/.test(big.src), `a tap opens the full photo (${big.src})`);
    check(Math.abs(big.ratio - 4 / 3) < 0.02, `uncropped (${big.ratio.toFixed(2)})`);
    check(big.text.includes('Swift 3') && big.text.includes('Gambar oleh Aina, Universiti Malaya'), `with the laptop and who took it (${big.text.replace(/\n/g, ' / ')})`);
    const back = () => p.evaluate(() => !document.getElementById('photo-view').open && document.activeElement === document.querySelector('.card-photo'));
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(await back(), 'Escape closes it and focus returns to the photo');
    await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    check(await p.$eval('#photo-view', (d) => d.open), 'Enter opens it');
    await p.click('#photo-view-close'); await p.waitForTimeout(100);
    check(await back(), 'the close button closes it');
    await p.click('#explore-grid .laptop-card:first-child .card-photo'); await p.waitForTimeout(200);
    await p.click('#photo-view img'); await p.waitForTimeout(50);
    check(await p.$eval('#photo-view', (d) => d.open), 'a tap on the photo keeps it open');
    await p.mouse.click(5, 5); await p.waitForTimeout(100);
    check(await back(), 'a tap outside closes it');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    check((await p.evaluate(() => window.__csp)).length === 0, `no CSP violations (${await p.evaluate(() => window.__csp.join(' | '))})`);
    await ctx.close();
  }
  // A card without a photo has the same parts as before photos existed.
  {
    const strip = (s) => s.replace(/ hasPhoto/g, '');
    const a = await open(browser, jpeg, { subs: [row('plain', { laptopModel: 'Plain 1', hasPhoto: false })] });
    const b = await open(browser, jpeg, { subs: [row('plain', { laptopModel: 'Plain 1' })] });
    const [x, y] = [await card(a.p, 1), await card(b.p, 1)];
    const parts = await a.p.$$eval('#explore-grid .laptop-card:first-child > *', (n) => n.map((e) => e.className.split(' ')[0]).join(','));
    check(strip(x.html) === strip(y.html) && x.h === y.h && parts === 'card-header,card-title-row,specs-line,specs-list,card-review,btn-link,card-user,card-actions', `a card without a photo has only its old parts (${parts})`);
    await a.ctx.close(); await b.ctx.close();
  }
  // Back, and cards drawn again, while the large photo is open.
  {
    const { ctx, p } = await open(browser, jpeg);
    await p.click('#explore-grid .laptop-card:first-child .card-photo'); await p.waitForTimeout(200);
    await p.evaluate(() => app.renderExploreView());
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(await p.evaluate(() => document.activeElement === document.querySelector('.card-photo')), 'cards drawn again meanwhile: focus still returns to that photo');
    await p.keyboard.press('Enter'); await p.waitForTimeout(200);
    const was = await p.$eval('#photo-view', (d) => d.open);
    await p.goBack(); await p.waitForTimeout(500);
    check(was && !(await p.$eval('#photo-view', (d) => d.open)), 'leaving Teroka with Back closes the large photo');
    await ctx.close();
  }
  // As live: the API redirects to the bucket. The bucket can't be faked behind a
  // redirect, so this only proves the CSP lets the browser follow it.
  {
    const { ctx, p } = await open(browser, jpeg);
    await ctx.route(/railway\.app\/api\/submissions\/[^/]+\/photo/, (r) => r.fulfill({ status: 302, headers: { location: (r.request().url().includes('/evil-new/') ? 'https://elsewhere.example' : BUCKET) + '/x.jpg' } }));
    await p.evaluate(() => { window.__csp = []; app.state.allSubmissions.forEach((x) => { x.id += '-new'; }); app.renderExploreView(); });
    await p.waitForTimeout(1500);
    const csp = await p.evaluate(() => window.__csp);
    check(csp.length > 0 && csp.every((x) => !x.includes('storageapi.dev')), `the CSP follows a redirect to the bucket, and to nowhere else (${csp.join(' | ')})`);
    await ctx.close();
  }
  // Failures.
  {
    const { ctx, p } = await open(browser, jpeg, { bad: '/with/photo' });
    await until(p, () => !document.querySelector('#explore-grid .laptop-card:first-child .card-photo'));
    check(!(await card(p, 1)).first, 'a photo that fails leaves a normal card');
    await ctx.close();
    const o = await open(browser, jpeg, { bad: 'size=full' });
    await o.p.click('#explore-grid .laptop-card:first-child .card-photo');
    await until(o.p, () => /tidak dapat/.test(document.getElementById('photo-view').innerText));
    check(/Gambar tidak dapat dibuka\./.test(await o.p.$eval('#photo-view', (d) => d.innerText)), 'a full photo that fails says so');
    await o.ctx.close();
  }
  for (const [url, width, scheme] of [['/', 320, 'light'], ['/', 390, 'dark'], ['/en/', 390, 'light'], ['/en/', 1280, 'dark']]) {
    const { ctx, p } = await open(browser, jpeg, { url, width, height: 844, scheme });
    const tag = `${url} ${width}px ${scheme}`;
    await until(p, () => document.querySelector('.card-photo img').naturalWidth);
    const c = await card(p, 1);
    check(c.gap.every((n) => n >= 0 && n <= 1) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: edge to edge, no sideways scroll (${c.gap})`);
    if (process.env.SHOTS) { await p.locator('.card-photo').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(process.env.SHOTS, `teroka-${width}-${scheme}.png`) }); }
    await p.locator('.card-photo').first().click();
    await until(p, () => document.querySelector('#photo-view img').naturalWidth);
    const d = await p.$eval('#photo-view', (e) => { const r = e.getBoundingClientRect(); const x = document.getElementById('photo-view-close').getBoundingClientRect(); return { fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, close: Math.min(x.width, x.height), text: e.innerText }; });
    check(d.fits && d.close >= 44, `${tag}: the large view fits, 44px close (${d.close})`);
    if (url === '/en/') check(/Photo by Aina, Universiti Malaya/.test(d.text) && /^Photo of /.test(c.alt), `${tag}: English text (${c.alt})`);
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `view-${width}-${scheme}.png`) });
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
