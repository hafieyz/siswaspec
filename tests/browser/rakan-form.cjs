// The application form on Jadi Rakan (rakan accounts plan, 2026-12-24): checks
// before sending, what is sent, a failed send, and the "received" picture.
// Every request to the API is faked; nothing reaches the real one.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const WANT = {
  website: '', shopName: '<b>Kedai</b> Contoh', address: '12, Jalan Contoh', area: 'Cheras, Selangor', contactName: 'Contoh',
  whatsapp: '012-345 6789', ssm: '202601012345', services: ['windows', 'used-check'], agreeRules: true, agreeStore: true, lat: 3.13, lon: 101.74,
};

async function open(browser, { width = 390, scheme = 'light', reduce = false, js = true, lang = 'ms' } = {}) {
  const ctx = await browser.newContext({ geolocation: { latitude: WANT.lat, longitude: WANT.lon }, permissions: ['geolocation'], viewport: { width, height: 800 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference', javaScriptEnabled: js });
  const api = { sent: [], reply: 201, hold: null };
  await ctx.route(/railway\.app/, async (r) => {
    api.sent.push({ url: r.request().url(), method: r.request().method(), body: r.request().postDataJSON() });
    if (api.hold) await api.hold;
    if (api.reply === 'down') return r.abort();
    return r.fulfill({ status: api.reply, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"accepted":true}' });
  });
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/jadi-rakan\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP.replace('; upgrade-insecure-requests', '') } }); });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await p.goto(SITE + '/jadi-rakan.html' + (lang === 'en' ? '#english' : ''));
  return { ctx, p, api, errors };
}

const fill = async (p, lang, skip = []) => {
  const f = p.locator(`section[lang="${lang}"] form`);
  for (const k of ['shopName', 'address', 'area', 'ssm', 'contactName', 'whatsapp']) if (!skip.includes(k)) await f.locator(`[name="${k}"]`).fill(k === 'area' ? 'Cheras' : WANT[k]);
  if (!skip.includes('state')) await f.locator('[name="state"]').selectOption('Selangor');
  for (const v of WANT.services) if (!skip.includes('services')) await f.locator(`[name="services"][value="${v}"]`).check();
  for (const k of ['agreeRules', 'agreeStore']) if (!skip.includes(k)) await f.locator(`[name="${k}"]`).check();
  if (!skip.includes('pin')) await mark(p, f);
  return f;
};
// The map itself is tested in shop-pin.cjs.
async function mark(p, f) {
  await f.locator('.sp-open').click();
  await p.locator('.sp-pick .leaflet-tile-loaded').first().waitFor();
  await p.locator('.sp-me').click();
  await p.locator('.sp-use:enabled').click();
}
const messages = (f) => f.locator('.rf-error:not([hidden])').allTextContents();

(async () => {
  const browser = await chromium.launch();

  for (const [lang, w] of Object.entries({
    ms: { send: 'Hantar permohonan', got: 'Permohonan diterima', steps: ['Dihantar', 'Kami semak', 'WhatsApp'], two: /2 perkara perlu dibetulkan/, again: /tidak dapat dihantar/, wait: /Terlalu banyak/ },
    en: { send: 'Send application', got: 'Application received', steps: ['Sent', 'We check', 'WhatsApp'], two: /2 things to fix/, again: /couldn't be sent/, wait: /Too many/ },
  })) {
    const { ctx, p, api, errors } = await open(browser, { lang });
    const f = p.locator(`section[lang="${lang}"] form`);
    const send = f.locator('button[type="submit"]');
    check(await p.locator('form').count() === 2 && (await send.textContent()).trim() === w.send, `${lang}: a form in each language`);
    check(await f.locator('[name="services"]').count() === 10, `${lang}: ten services`);

    await send.click();
    check(await f.locator('.rf-error:not([hidden])').count() === 11 && await f.locator('[name="state"] option').count() === 17 && api.sent.length === 0, `${lang}: an empty form lists all eleven problems and sends nothing (${await f.locator('.rf-error:not([hidden])').count()})`);

    await fill(p, lang, ['whatsapp', 'agreeRules']);
    await f.locator('[name="whatsapp"]').fill('012-345');
    await send.click();
    const top = f.locator('.rf-summary');
    check(w.two.test(await top.textContent()) && await top.locator('a').count() === 2 && (await messages(f)).length === 2, `${lang}: two problems, at the top and beside each field (${await top.textContent()})`);
    check(await top.evaluate((e) => e === document.activeElement), `${lang}: focus goes to the list of problems`);
    await top.locator('a').first().click();
    check(await p.evaluate(() => document.activeElement.name) === 'whatsapp', `${lang}: a problem links to its field`);
    const wa = await f.locator('[name="whatsapp"]').evaluate((e) => [e.getAttribute('aria-invalid'), !!document.getElementById(e.getAttribute('aria-describedby').split(' ').pop())?.textContent]);
    check(same(wa, ['true', true]), `${lang}: the field names its error to screen readers`);
    check(await f.locator('[name="shopName"]').inputValue() === WANT.shopName, `${lang}: what was typed is still there`);

    await f.locator('[name="whatsapp"]').fill(WANT.whatsapp); await f.locator('[name="agreeRules"]').check();
    check((await messages(f)).length === 0, `${lang}: an error goes as soon as it is fixed`);
    await f.locator('[name="address"]').fill('https://maps.app.goo.gl/abc'); await send.click();
    check(/bukan pautan|not a link/.test((await messages(f)).join()) && api.sent.length === 0, `${lang}: a Maps link is not an address; the map is for that`);
    await f.locator('[name="address"]').fill(WANT.address);
    for (const [reply, says] of [['down', w.again], [503, w.again], [429, w.wait]]) {
      api.reply = reply;
      await send.click();
      await f.locator('.rf-summary:not([hidden])').waitFor();
      check(says.test(await top.textContent()) && await top.locator('a[href*="instagram.com/siswaspecs"]').count() === 1 && await send.isEnabled() && await f.locator('[name="area"]').inputValue() === 'Cheras', `${lang}: a failed send (${reply}) says so, keeps the form and offers Instagram`);
    }

    api.sent.length = 0; api.reply = 201;
    let release; api.hold = new Promise((r) => { release = r; });
    await send.click(); await send.click({ force: true }).catch(() => {});
    check(await send.isDisabled(), `${lang}: the button waits while sending`);
    release();
    const done = p.locator(`section[lang="${lang}"] .celebrate`);
    await done.waitFor();
    check(api.sent.length === 1 && api.sent[0].method === 'POST' && api.sent[0].url.endsWith('/api/partner-applications') && same(Object.fromEntries(Object.keys(WANT).map((k) => [k, api.sent[0].body[k]])), WANT) && Object.keys(api.sent[0].body).length === 12, `${lang}: one press sends the form once, exactly (${JSON.stringify(api.sent[0]?.body)})`);
    const d = await done.evaluate((e) => ({ focus: e === document.activeElement, title: e.querySelector('h3, h4').textContent, steps: [...e.querySelectorAll('li')].map((x) => x.textContent.trim()), img: e.querySelector('img').getAttribute('src'), hidden: e.querySelector('.celebrate-art').getAttribute('aria-hidden') }));
    check(d.focus && d.title === w.got && same(d.steps, w.steps) && d.hidden === 'true', `${lang}: the form becomes "${w.got}" with three steps (${JSON.stringify(d)})`);
    check(await p.locator('form').count() === 0, `${lang}: no form is left to send again, in either language`);
    await p.waitForTimeout(4000);
    check(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target.closest('.celebrate')).length) === 0, `${lang}: the celebration is over within 4 seconds`);
    check(errors.length === 0, `${lang}: no errors under the real CSP (${errors.join(' | ')})`);
    await ctx.close();
  }

  { // A bot fills the hidden field; people never meet it.
    const { ctx, p } = await open(browser);
    const h = await p.locator('section[lang="ms"] [name="website"]').evaluate((e) => ({ tab: e.tabIndex, hidden: !!e.closest('[aria-hidden="true"]'), x: e.getBoundingClientRect().right }));
    check(h.tab === -1 && h.hidden && h.x <= 0, `the bot field is out of sight, tab order and screen readers (${JSON.stringify(h)})`);
    await ctx.close();
  }
  { // Reduced motion: the finished picture at once.
    const { ctx, p } = await open(browser, { reduce: true });
    await (await fill(p, 'ms')).locator('button[type="submit"]').click();
    await p.locator('section[lang="ms"] .celebrate').waitFor();
    const m = await p.evaluate(() => ({ n: document.getAnimations().length, which: document.getAnimations().map((a) => [a.animationName || a.transitionProperty, a.effect.target.className]), confetti: getComputedStyle(document.querySelector('.celebrate-confetti')).display, art: getComputedStyle(document.querySelector('.celebrate img')).opacity }));
    check(m.n === 0 && m.confetti === 'none' && m.art === '1', `reduced motion: no movement, no confetti (${JSON.stringify(m)})`);
    await ctx.close();
  }
  { // Without JavaScript there is still a way to reach us.
    const { ctx, p } = await open(browser, { js: false });
    check(await p.locator('a.rakan-ask[href="https://www.instagram.com/siswaspecs/"]').count() === 2, 'without JavaScript: the Instagram button in each language');
    await ctx.close();
  }
  await Promise.all([[320, 'light'], [390, 'dark'], [1280, 'light'], [1280, 'dark']].map(async ([width, scheme]) => {
    const { ctx, p } = await open(browser, { width, scheme, reduce: true });
    const at = `${width}px ${scheme}`;
    for (const state of ['form', 'errors', 'done']) {
      if (state === 'errors') await p.locator('section[lang="ms"] button[type="submit"]').click();
      if (state === 'done') { await (await fill(p, 'ms')).locator('button[type="submit"]').click(); await p.locator('section[lang="ms"] .celebrate').waitFor(); }
      const s = await p.evaluate(() => ({
        over: document.documentElement.scrollWidth > innerWidth,
        small: [...document.querySelectorAll('section[lang="ms"] .rakan-form input:not([name="website"]), section[lang="ms"] .rakan-form button')].filter((e) => (e.closest('label.rf-tick') || e).getBoundingClientRect().height < 44).map((e) => e.name),
        gold: [...document.querySelectorAll('section[lang="ms"] .rakan-form .btn-primary')].length,
        weights: [...new Set([...document.querySelectorAll('main *')].map((e) => getComputedStyle(e).fontWeight))],
      }));
      check(!s.over && !s.small.length && s.gold <= 1 && s.weights.length <= 3, `${at} ${state}: fits, 44px targets, one gold button, three weights at most (${JSON.stringify(s)})`);
    }
    await p.evaluate(axe);
    const bad = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
    check(!bad.length, `${at}: axe finds nothing (${bad.join(', ')})`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/form-${width}-${scheme}.png`, fullPage: true });
    await ctx.close();
  }));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
