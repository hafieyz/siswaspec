// Kongsi step 3: the optional laptop photo (docs/superpowers/specs/
// 2026-12-24-review-photos-design.md). Choosing, shrinking and removing it,
// then sending it after the review. The API is faked; nothing is uploaded.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const { drawJpeg, withExif } = require('../fixtures/photos.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,x-photo-code' };
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const TEXT = 'Laptop ini bagus untuk kelas saya.';

async function open(browser, { url = '/', width = 1280, height = 900, scheme = 'light', api = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const sent = [];
  await ctx.route(/railway\.app/, async (r) => {
    const q = r.request(); const p = new URL(q.url()).pathname;
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS });
    if (q.method() !== 'POST' || !/^\/api\/submissions/.test(p)) return r.abort();
    const isPhoto = /\/photo$/.test(p);
    sent.push({ path: p, code: q.headers()['x-photo-code'], type: q.headers()['content-type'], body: q.postDataBuffer() });
    const answer = isPhoto ? (api.photo || 201) : ((api.review && api.review.shift()) || 201);
    if (isPhoto && api.hold) await api.hold;
    if (answer === 'abort') return r.abort();
    const body = isPhoto ? '{"accepted":true}' : JSON.stringify({ id: 'server-1', accepted: true, ...(api.noCode ? {} : { photoCode: 'one-time-code' }) });
    return r.fulfill({ status: answer, contentType: 'application/json', headers: CORS, body: answer === 201 ? body : '{"detail":"no"}' });
  });
  await serveFixtureApi(ctx);
  await ctx.route((u) => u.origin === SITE && /^\/(en\/)?$/.test(u.pathname), async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  // Listening from the start: Playwright misses a file window that opens
  // while it is still switching its listener on.
  p.on('filechooser', () => {});
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + url);
  await p.waitForFunction(() => window.app || typeof app !== 'undefined');
  await p.waitForTimeout(500);
  await fill(p);
  return { ctx, p, sent, errors };
}
async function fill(p) {
  await p.evaluate((text) => {
    app.switchTab('share');
    const set = (id, v) => { document.getElementById(id).value = v; };
    set('share-name', 'Aina'); set('share-course', 'Sains Komputer'); set('share-category', 'CS');
    app.uniShowCustom(true); set('share-university-custom', 'Universiti Ujian');
    set('share-brand', 'Acer'); set('share-model', 'Nitro 5'); set('share-cpu', 'Ryzen 5 5600H'); set('share-price', '3000');
    set('share-ram', '16'); set('share-storage', '512');
    app.showShareStep(3, false); app.setShareRating(4); set('share-review', text);
    app.saveShareDraft();
  }, TEXT);
}
const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 6000 }).catch(() => {});
const choose = async (p, buffer, name = 'laptop.jpg', mimeType = 'image/jpeg') => { await p.setInputFiles('#share-photo', { name, mimeType, buffer }); await p.evaluate(() => ReviewPhoto.ready()); };
const state = (p) => p.evaluate(async () => {
  const blob = ReviewPhoto.current();
  const err = document.getElementById('err-share-photo');
  const shown = (id) => document.getElementById(id).getBoundingClientRect().height > 0;
  const out = { blob: !!blob, error: err.hidden ? '' : err.textContent.trim(), status: document.getElementById('share-photo-status').textContent, add: shown('share-photo-add'), preview: shown('share-photo-preview'), focus: document.activeElement.id };
  if (!blob) return out;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const c = document.getElementById('share-photo-preview');
  const px = c.getContext('2d').getImageData(Math.round(c.width * 0.1), Math.round(c.height * 0.1), 1, 1).data;
  const px2 = c.getContext('2d').getImageData(Math.round(c.width * 0.9), Math.round(c.height * 0.1), 1, 1).data;
  return { ...out, type: blob.type, size: blob.size, w: c.width, h: c.height, secret: new TextDecoder('latin1').decode(bytes).includes('SECRETGPS'), topLeftRed: px[0] > 180 && px[1] < 40, topRightRed: px2[0] > 180 && px2[1] < 40 };
});
const toast = (p) => p.evaluate(() => [...document.querySelectorAll('#toast, [data-sonner-toast], #share-done .celebrate')].map((e) => e.textContent).join(' '));

(async () => {
  const browser = await chromium.launch();
  const art = await browser.newContext();
  const big = await drawJpeg(art, 3000, 2000);
  const side = withExif(await drawJpeg(art, 1200, 800), 6);
  const noisy = await drawJpeg(art, 1800, 1800, { noise: true });
  const png = await drawJpeg(art, 300, 200, { type: 'image/png' });
  await art.close();

  // Choosing.
  {
    const { ctx, p, errors } = await open(browser);
    if (!(await p.$('#share-photo'))) { check(false, 'step 3 has a photo field'); await browser.close(); process.exit(1); }
    check(await p.evaluate(() => !!(document.getElementById('share-review').compareDocumentPosition(document.getElementById('share-photo-add')) & 4) && document.getElementById('share-step-3').contains(document.getElementById('share-photo'))), 'the photo field sits after the review in step 3');
    const text = await p.$eval('#share-photo-field', (e) => e.innerText);
    for (const t of ['Gambar laptop anda (pilihan)', 'Tambah gambar', 'JPG, PNG atau WebP, sehingga 10 MB', 'Elakkan muka, kad pelajar atau skrin peribadi. Gambar disemak dahulu sebelum dipaparkan.']) check(text.includes(t), `says "${t}"`);

    await p.focus('#share-photo-add');
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 4000 }), p.keyboard.press('Enter')]);
    await chooser.setFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: big });
    await p.waitForTimeout(100); await p.evaluate(() => ReviewPhoto.ready());
    let s = await state(p);
    check(s.blob && s.type === 'image/jpeg' && s.w === 1600 && s.h === 1067, `a 3000x2000 photo is shrunk to 1600px (${s.w}x${s.h} ${s.type} ${s.size})`);
    check(s.preview && !s.add && s.status === 'Gambar sedia dihantar', `with a preview and "Gambar sedia dihantar" (${s.status})`);
    check(s.focus === 'share-photo-change', `focus moves to Tukar (${s.focus})`);

    // A bad second choice keeps the first photo.
    for (const [buf, name, mime, want] of [
      [Buffer.from('<svg/>'), 'a.svg', 'image/svg+xml', 'Pilih gambar JPG, PNG atau WebP.'],
      [Buffer.alloc(10 * 1024 * 1024 + 1), 'b.jpg', 'image/jpeg', 'Gambar melebihi 10 MB. Pilih gambar lain.'],
      [Buffer.from('not a picture'), 'c.jpg', 'image/jpeg', 'Gambar ini tidak dapat dibaca. Cuba gambar lain, atau hantar ulasan tanpa gambar.'],
    ]) {
      await choose(p, buf, name, mime);
      s = await state(p);
      check(s.error === want && s.blob && s.w === 1600 && s.preview, `${name}: "${s.error}", first photo kept`);
    }
    check(await p.$eval('#err-share-photo', (e) => e.getAttribute('role')) === 'alert', 'errors are announced');

    await choose(p, side);
    s = await state(p);
    check(s.w === 800 && s.h === 1200 && s.topRightRed && !s.topLeftRed, `a sideways photo comes out upright (${s.w}x${s.h})`);
    check(!s.secret && s.error === '', 'camera details are gone from the photo, and the old error too');
    await choose(p, noisy);
    s = await state(p);
    check(s.size <= 3000000, `a very detailed photo is squeezed under 3 MB (${s.size})`);
    await choose(p, png, 'd.png', 'image/png');
    s = await state(p);
    check(s.w === 300 && s.type === 'image/jpeg', `a small PNG is not enlarged (${s.w})`);

    await p.click('#share-photo-remove');
    s = await state(p);
    check(!s.blob && s.add && !s.preview && s.status === '' && s.focus === 'share-photo-add', `Buang clears it and goes back to Tambah gambar (${JSON.stringify(s)})`);

    // The draft keeps the text, never the photo.
    await choose(p, png, 'd.png', 'image/png');
    await p.evaluate(() => app.saveShareDraft());
    const stored = await p.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }]));
    check(!/data:image|photo/i.test(stored), 'nothing about the photo is stored in the browser');
    await p.reload(); await p.waitForTimeout(600);
    check(await p.$eval('#share-review', (e) => e.value) === TEXT && !(await state(p)).blob, 'after a reload the text is back, without the photo');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    check((await p.evaluate(() => window.__csp)).length === 0, `no CSP violations (${await p.evaluate(() => window.__csp.join(' | '))})`);
    await ctx.close();
  }

  // Sending.
  const DONE = 'Ulasan anda sudah dipaparkan. Pelajar baru';
  const WITH = 'Ulasan anda sudah dipaparkan. Gambar akan muncul selepas disemak.';
  const FAILED = 'Ulasan anda sudah dipaparkan, tetapi gambar tidak dapat dihantar.';
  const send = async (p, want) => { await p.click('#share-submit'); await until(p, (t) => [...document.querySelectorAll('#toast, [data-sonner-toast], #share-done .celebrate')].some((e) => e.textContent.includes(t)), want); };
  {
    const { ctx, p, sent } = await open(browser);
    await send(p, DONE);
    check((await toast(p)).includes(DONE) && sent.length === 1, `no photo: one request and today's message (${sent.length})`);
    await ctx.close();
  }
  {
    let release; const hold = new Promise((r) => { release = r; });
    const { ctx, p, sent, errors } = await open(browser, { api: { hold } });
    await p.setInputFiles('#share-photo', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: big });
    await p.click('#share-submit'); // at once: the photo may still be shrinking
    for (let i = 0; i < 60 && sent.length < 2; i++) await p.waitForTimeout(100);
    check(await p.$eval('#share-submit', (e) => e.disabled), 'the button stays off until the photo is sent too');
    release();
    await until(p, (t) => [...document.querySelectorAll('#toast, [data-sonner-toast], #share-done .celebrate')].some((e) => e.textContent.includes(t)), WITH);
    check((await toast(p)).includes(WITH), `with a photo: "${await toast(p)}"`);
    const up = sent[1] || { body: Buffer.alloc(0) };
    check(sent.length === 2 && sent[0].path === '/api/submissions' && up.path === '/api/submissions/server-1/photo', `review first, then the photo (${sent.map((x) => x.path).join(', ')})`);
    check(up.code === 'one-time-code' && up.type === 'image/jpeg' && up.body && up.body[0] === 0xff && up.body[1] === 0xd8, `the photo goes as a JPEG with the code (${up.type})`);
    check(!/one-time-code/.test(await p.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }]))), 'the code is never stored');
    check(!(await state(p)).blob && await p.$eval('#share-review', (e) => e.value) === '' && !(await p.$eval('#share-submit', (e) => e.disabled)), 'the form and photo are cleared');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }
  await Promise.all([['no code', { noCode: true }], ...[403, 413, 422, 429, 503, 'abort'].map((x) => [x, { photo: x }])].map(async ([name, api]) => {
    const { ctx, p, sent } = await open(browser, { api });
    await choose(p, png, 'd.png', 'image/png');
    await send(p, FAILED);
    const n = sent.filter((x) => x.path === '/api/submissions').length;
    check((await toast(p)).includes(FAILED) && n === 1 && await p.$eval('#share-review', (e) => e.value) === '', `photo ${name}: review saved once, says the photo was not sent (${n})`);
    await ctx.close();
  }));
  await Promise.all([422, 'abort'].map(async (first) => {
    const { ctx, p, sent } = await open(browser, { api: { review: [first] } });
    await choose(p, png, 'd.png', 'image/png');
    await p.click('#share-submit');
    await until(p, () => !document.getElementById('share-submit').disabled);
    check(sent.length === 1 && (await state(p)).blob && await p.$eval('#share-review', (e) => e.value) === TEXT, `review ${first}: text and photo both stay`);
    await send(p, WITH);
    check(sent.length === 3 && (await toast(p)).includes(WITH), `and a second try sends both (${sent.length})`);
    await ctx.close();
  }));

  // Changing the photo and sending at once (review of PR C).
  const slowShrink = (p) => p.evaluate(() => { const real = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (cb, ...a) { real.call(this, (b) => setTimeout(cb, 1500, b), ...a); }; });
  {
    const { ctx, p, sent } = await open(browser);
    await choose(p, png, 'a.png', 'image/png');
    await slowShrink(p);
    // An unreadable second photo that takes a while to find out about.
    await p.evaluate(() => { const real = FileReader.prototype.readAsDataURL; FileReader.prototype.readAsDataURL = function (x) { setTimeout(() => real.call(this, x), 1000); }; });
    await p.setInputFiles('#share-photo', { name: 'b.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture') });
    await send(p, FAILED);
    check(sent.length === 1 && (await toast(p)).includes(FAILED), `a replaced photo is never sent when the new one fails (${sent.map((x) => x.path).join(', ')})`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser);
    await slowShrink(p);
    await p.setInputFiles('#share-photo', { name: 'a.png', mimeType: 'image/png', buffer: png });
    await p.waitForTimeout(150);
    await p.setInputFiles('#share-photo', { name: 'b.heic', mimeType: 'image/heic', buffer: Buffer.from('x') });
    await p.waitForTimeout(2200);
    const s = await state(p);
    check(s.blob && s.status === 'Gambar sedia dihantar' && s.error === 'Pilih gambar JPG, PNG atau WebP.', `a refused file leaves the photo being prepared alone (${s.blob}, ${s.status}, ${s.error})`);
    await ctx.close();
  }
  {
    const { ctx, p, sent } = await open(browser);
    await p.setInputFiles('#share-photo', { name: 'b.heic', mimeType: 'image/heic', buffer: Buffer.from('x') });
    await send(p, DONE);
    check(sent.length === 1 && (await toast(p)).includes(DONE), 'only a refused file: sent as a review without a photo');
    await ctx.close();
  }
  // While the photo uploads: it says the review is saved, and nothing can be typed into a form about to be cleared.
  {
    let release; const hold = new Promise((r) => { release = r; });
    const { ctx, p, sent } = await open(browser, { api: { hold } });
    await choose(p, png, 'a.png', 'image/png');
    await p.click('#share-submit');
    for (let i = 0; i < 60 && sent.length < 2; i++) await p.waitForTimeout(50);
    const mid = await p.evaluate(() => ({ status: document.getElementById('share-photo-status').textContent, off: document.getElementById('share-review').matches(':disabled') }));
    check(mid.status === 'Ulasan disimpan. Menghantar gambar…' && mid.off, `during the upload: "${mid.status}", fields off (${mid.off})`);
    release();
    await until(p, () => !document.getElementById('share-submit').disabled);
    check(await p.$eval('#share-review', (e) => !e.matches(':disabled')) && (await state(p)).status === '', 'and the form works again after it');
    await ctx.close();
  }
  // A fault after the review is saved must not say it was lost.
  {
    const { ctx, p } = await open(browser);
    await p.evaluate(() => { app.renderAll = () => { throw new Error('forced'); }; });
    await p.click('#share-submit'); await p.waitForTimeout(700);
    const t = await toast(p);
    check(t.includes(DONE) && !/Tiada sambungan/.test(t), `a fault after saving never says the review was not sent (${t})`);
    await ctx.close();
  }

  // Look: both languages, light and dark, narrow phones.
  for (const [url, width, scheme] of [['/', 320, 'light'], ['/', 390, 'dark'], ['/en/', 390, 'light'], ['/en/', 1280, 'dark']]) {
    const { ctx, p } = await open(browser, { url, width, height: 844, scheme });
    if (process.env.SHOTS) { await p.locator('#share-photo-field').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(process.env.SHOTS, `share-empty-${width}-${scheme}.png`) }); }
    await choose(p, big);
    const f = await p.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      small: ['share-photo-change', 'share-photo-remove'].filter((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.height < 44 || r.width < 44 || r.right > innerWidth; }),
      text: document.getElementById('share-photo-field').innerText,
    }));
    check(f.over <= 0 && !f.small.length, `${url} ${width}px ${scheme}: fits, 44px buttons (${f.over}; ${f.small})`);
    if (url === '/en/') check(/A photo of your laptop \(optional\)/.test(f.text) && /Photo ready to send/.test(f.text) && /Change/.test(f.text) && /Remove/.test(f.text) && !/Gambar|Buang/.test(f.text), `${width}px English text (${f.text.replace(/\n/g, ' / ')})`);
    if (process.env.SHOTS) { await p.locator('#share-photo-field').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(process.env.SHOTS, `share-photo-${width}-${scheme}.png`) }); }
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
