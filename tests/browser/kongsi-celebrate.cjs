// After a review is sent: the celebration on Kongsi Laptop (celebrate.js),
// with the review as a card and what to do next. The API is faked.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const { drawJpeg } = require('../fixtures/photos.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,x-photo-code' };
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const TEXT = 'Bateri tahan satu hari kelas. Kipas agak bising masa buat projek.';

async function open(browser, { url = '/', width = 390, scheme = 'light', motion = 'no-preference', photoStatus = 201, hold, noFiles, name = 'Aina', model = 'Nitro 5', text = TEXT } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: scheme, reducedMotion: motion });
  const asked = [];
  await ctx.route(/railway\.app/, async (r) => {
    const q = r.request(); const p = new URL(q.url()).pathname;
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS });
    if (q.method() !== 'POST' || !/^\/api\/submissions/.test(p)) return r.abort();
    const photo = /\/photo$/.test(p);
    if (photo && hold) await hold;
    const status = photo ? photoStatus : 201;
    return r.fulfill({ status, contentType: 'application/json', headers: CORS, body: JSON.stringify(photo ? { accepted: true } : { id: 'server-1', accepted: true, photoCode: 'code' }) });
  });
  await serveFixtureApi(ctx);
  await ctx.route((u) => u.origin === SITE && /^\/(en\/)?$/.test(u.pathname), async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  if (noFiles) await ctx.route(/\/celebrate\.js/, (r) => r.abort());
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('request', (q) => { if (/celebrate\./.test(q.url())) asked.push(q.url()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + url);
  await p.waitForFunction(() => typeof app !== 'undefined');
  await p.waitForTimeout(500);
  const early = asked.length;
  await fill(p, { name, model, text });
  return { ctx, p, errors, early, asked };
}
const fill = (p, v) => p.evaluate((x) => {
  app.switchTab('share');
  const set = (id, val) => { document.getElementById(id).value = val; };
  set('share-name', x.name); set('share-course', 'Sains Komputer'); set('share-category', 'CS');
  app.uniShowCustom(true); set('share-university-custom', 'Universiti Ujian');
  set('share-brand', 'Acer'); set('share-model', x.model); set('share-cpu', 'Ryzen 5 5600H'); set('share-price', '3000');
  set('share-ram', '16'); set('share-storage', '512');
  app.showShareStep(3, false); app.setShareRating(4); set('share-review', x.text);
}, v);
const send = async (p) => { await p.click('#share-submit'); await p.locator('#share-done .celebrate').waitFor({ timeout: 6000 }).catch(() => {}); };
const toast = (p) => p.evaluate(() => [...document.querySelectorAll('#toast, [data-sonner-toast]')].map((e) => e.textContent).join(' '));
const view = (p) => p.evaluate(() => {
  const c = document.querySelector('#share-done .celebrate');
  const seen = (e) => !!e && e.getClientRects().length > 0;
  if (!c) return { none: true, form: seen(document.getElementById('share-form')), tab: location.hash };
  return {
    title: c.querySelector('h1') && c.querySelector('h1').textContent, text: c.querySelector('p').textContent,
    h1s: [...document.querySelectorAll('h1')].filter(seen).length, form: seen(document.getElementById('share-form')),
    card: c.querySelector('.celebrate-card').innerText, stars: c.querySelectorAll('.celebrate-stars i:not(.is-off)').length, starsLabel: c.querySelector('.celebrate-stars').getAttribute('aria-label'),
    steps: [...c.querySelectorAll('li')].map((x) => x.textContent.trim()), buttons: [...c.querySelectorAll('.celebrate-acts > *')].map((x) => x.textContent.trim()),
    gold: c.querySelectorAll('.btn-primary').length, focus: document.activeElement === c, top: c.querySelector('.celebrate-art').getBoundingClientRect().top - document.querySelector('.navbar').getBoundingClientRect().bottom, html: c.querySelectorAll('.celebrate-card b, .celebrate-card img').length,
    over: document.documentElement.scrollWidth - innerWidth, small: [...c.querySelectorAll('button, a')].filter((x) => x.getBoundingClientRect().height < 44).length,
  };
});

(async () => {
  const browser = await chromium.launch();
  const art = await browser.newContext();
  const png = await drawJpeg(art, 300, 200, { type: 'image/png' });
  await art.close();
  const addPhoto = async (p) => { await p.setInputFiles('#share-photo', { name: 'a.png', mimeType: 'image/png', buffer: png }); await p.evaluate(() => ReviewPhoto.ready()); };
  if (process.env.SHOTS) fs.mkdirSync(process.env.SHOTS, { recursive: true });
  const shot = async (p, n) => { if (process.env.SHOTS) await p.locator('.share-container').screenshot({ path: path.join(process.env.SHOTS, n + '.png') }); };

  const plain = async () => {
    const { ctx, p, errors, early } = await open(browser, { text: '<b>tebal</b> ' + TEXT });
    check(early === 0, `the celebration files wait until they are needed (${early})`);
    await send(p);
    const v = await view(p);
    check(v.title === 'Terima kasih, Aina!' && v.h1s === 1 && !v.form, `the form gives way to one title (${v.title}, ${v.h1s}, form ${v.form})`);
    check(/^Ulasan anda sudah dipaparkan\. Pelajar baru/.test(v.text) && v.steps.length === 0, `no photo: no photo steps (${v.text})`);
    check(/Acer Nitro 5/.test(v.card) && /Aina/.test(v.card) && /Universiti Ujian/.test(v.card) && v.card.includes('<b>tebal</b>') && v.html === 0, `the card is their review, as text (${v.card})`);
    check(v.stars === 4 && v.starsLabel === '4 daripada 5 bintang', `four stars (${v.stars}, ${v.starsLabel})`);
    check(v.buttons.join('|') === 'Lihat ulasan saya|Ajak kawan kongsi|Kongsi laptop lain' && v.gold === 1, `three ways on, one gold (${v.buttons.join('|')})`);
    check(v.focus && v.top >= 0 && v.top < 200, `focus goes to it, and it starts just under the header (${v.focus}, ${Math.round(v.top)})`);
    if (process.env.SHOTS) { await p.waitForTimeout(3000); await p.screenshot({ path: path.join(process.env.SHOTS, 'first-screen.png') }); }
    check(!/berjaya dikongsi/.test(await toast(p)), 'no toast saying the same thing');
    await p.waitForTimeout(4000);
    check(await p.evaluate(() => location.hash) === '#/share', 'it stays: nothing takes them away after a second');
    check(await p.evaluate(() => document.querySelector('#share-done').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length) === 0, 'it plays once and is over in 4 seconds');
    const wa = await p.$eval('#share-done a', (a) => ({ href: a.href, rel: a.rel, target: a.target }));
    const msg = decodeURIComponent(wa.href.split('text=')[1] || '');
    check(/^https:\/\/wa\.me\/\?text=/.test(wa.href) && msg.includes('Acer Nitro 5') && msg.includes('https://siswaspecs.com/#/share') && !/Aina/.test(msg) && /noopener/.test(wa.rel) && wa.target === '_blank', `the invite has the laptop and the link, not their name (${msg})`);

    await p.click('#share-done .btn-primary');
    check(await p.evaluate(() => { const d = document.getElementById('review-view'); return !!d && d.open && d.innerText.includes('Kipas agak bising'); }), 'Lihat ulasan saya opens the review just sent');
    await p.click('#review-view-close');
    check((await view(p)).title === 'Terima kasih, Aina!' && await p.evaluate(() => document.activeElement.textContent.trim()) === 'Lihat ulasan saya', 'and closing it comes back to the button');

    await p.click('#share-done .btn-link');
    const back = await p.evaluate(() => ({ form: document.getElementById('share-form').getClientRects().length > 0, done: !!document.querySelector('#share-done .celebrate'), step: app._shareStep, review: document.getElementById('share-review').value, focus: document.activeElement.className }));
    check(back.form && !back.done && back.step === 1 && back.review === '' && /share-step-title/.test(back.focus), `Kongsi laptop lain: an empty form at step 1 (${JSON.stringify(back)})`);
    await fill(p, { name: 'Aina', model: 'Swift 3', text: TEXT });
    await send(p);
    check(/Acer Swift 3/.test((await view(p)).card || ''), 'a second review celebrates again');
    await p.evaluate(() => app.switchTab('qa')); await p.waitForTimeout(400);
    await p.evaluate(() => app.switchTab('share')); await p.waitForTimeout(400);
    check((await view(p)).none && (await view(p)).form, 'going away and back shows the form');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    check((await p.evaluate(() => window.__csp)).length === 0, `no CSP violations (${await p.evaluate(() => window.__csp.join(' | '))})`);
    await ctx.close();
  };
  const photo = async () => {
    const { ctx, p } = await open(browser);
    await addPhoto(p); await send(p);
    const v = await view(p);
    check(v.text === 'Ulasan anda sudah dipaparkan. Gambar akan muncul selepas disemak.' && v.steps.join('|') === 'Ulasan dipaparkan|Gambar disemak|Gambar dipaparkan', `with a photo: what happens to it (${v.steps.join('|')})`);
    await ctx.close();
  };
  const lost = async () => {
    const { ctx, p } = await open(browser, { photoStatus: 503 });
    await addPhoto(p); await send(p);
    const v = await view(p);
    check(v.text === 'Ulasan anda sudah dipaparkan, tetapi gambar tidak dapat dihantar.' && v.steps.length === 0, `photo lost: says so (${v.text})`);
    await ctx.close();
  };
  const away = async () => {
    let release; const hold = new Promise((r) => { release = r; });
    const { ctx, p } = await open(browser, { hold });
    await addPhoto(p); await p.click('#share-submit'); await p.waitForTimeout(500);
    await p.evaluate(() => app.switchTab('qa')); await p.waitForTimeout(300);
    release(); await p.waitForTimeout(900);
    check(await p.evaluate(() => location.hash) === '#/qa' && /Gambar akan muncul/.test(await toast(p)), 'gone elsewhere during the upload: a toast, and they stay there');
    await p.evaluate(() => app.switchTab('share')); await p.waitForTimeout(300);
    check((await view(p)).none === true, 'and no late celebration waits for them');
    await ctx.close();
  };
  const noFiles = async () => {
    const { ctx, p, errors } = await open(browser, { noFiles: true });
    await p.click('#share-submit');
    await p.waitForFunction(() => location.hash.startsWith('#/explore'), null, { timeout: 6000 }).catch(() => {});
    check(await p.evaluate(() => location.hash.startsWith('#/explore')) && /berjaya dikongsi/.test(await toast(p)), 'files that cannot load: the message and Teroka, as before');
    check(errors.length === 0, `and no page error (${errors.join(' | ')})`);
    await ctx.close();
  };
  const still = async () => {
    const { ctx, p } = await open(browser, { motion: 'reduce' });
    await send(p);
    const m = await p.evaluate(() => ({ n: document.querySelector('#share-done').getAnimations({ subtree: true }).length, confetti: getComputedStyle(document.querySelector('.celebrate-confetti')).display, card: getComputedStyle(document.querySelector('.celebrate-card')).opacity }));
    check(m.n === 0 && m.confetti === 'none' && m.card === '1', `reduced motion: everything still (${JSON.stringify(m)})`);
    await ctx.close();
  };
  const look = async ([url, width, scheme]) => {
    const long = width === 320;
    const { ctx, p } = await open(browser, { url, width, scheme, ...(long ? { name: 'W'.repeat(50), model: 'X'.repeat(100), text: (TEXT + ' ').repeat(7).trim() } : {}) });
    await addPhoto(p); await send(p);
    const v = await view(p);
    check(v.over <= 0 && v.small === 0, `${url} ${width}px ${scheme}: fits, 44px buttons (${v.over}, ${v.small})`);
    if (long) check(await p.$eval('.celebrate-card', (c) => c.getBoundingClientRect().height) < 420, 'a long review is cut on the card');
    if (url === '/en/') check(v.title === 'Thank you, Aina!' && v.starsLabel === '4 out of 5 stars' && !/Ulasan|Gambar|Lihat|Ajak|Kongsi/.test([v.title, v.text, ...v.steps, ...v.buttons].join(' ')), `English (${[v.title, ...v.steps, ...v.buttons].join(' / ')})`);
    if (url === '/en/') check(decodeURIComponent(await p.$eval('#share-done a', (a) => a.href)).includes('https://siswaspecs.com/en/#/share'), 'the English invite opens the English page');
    await p.waitForTimeout(process.env.SHOTS ? 3500 : 0);
    await shot(p, `done-${width}-${scheme}-${url === '/' ? 'ms' : 'en'}`);
    await ctx.close();
  };
  await Promise.all([plain(), photo(), lost(), away()]);
  await Promise.all([noFiles(), still(), look(['/', 320, 'light']), look(['/', 390, 'dark'])]);
  await Promise.all([look(['/en/', 390, 'light']), look(['/en/', 1280, 'dark'])]);
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
