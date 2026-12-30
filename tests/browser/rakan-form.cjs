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

  // A shop without premises (docs/specs/shops-without-premises.md).
  for (const [lang, w] of Object.entries({
    ms: { name: ['Nama kedai', 'Nama perniagaan'], area: ['Kawasan', 'Kawasan servis'], post: /Pos sahaja belum cukup/, full: 'Sudah 5 kampus', drop: 'Buang UKM, Bangi', dropped: 'UKM, Bangi dibuang.', need: /Isi nama kampus/, wait: /senarai menunggu/, never: [/dokumen/, /^Kami tidak meminta nombor kad pengenalan atau butiran bank\.$/] },
    en: { name: ['Shop name', 'Business name'], area: ['Area', 'Service area'], post: /Post alone is not enough/, full: '5 campuses chosen', drop: 'Remove UKM, Bangi', dropped: 'UKM, Bangi removed.', need: /Enter the name of the campus/, wait: /waiting list/, never: [/documents/, /^We never ask for an IC number or bank details\.$/] },
  })) {
    const { ctx, p, api, errors } = await open(browser, { lang, reduce: true });
    const f = p.locator(`section[lang="${lang}"] form`);
    const send = f.locator('button[type="submit"]');
    const label = (k) => f.locator(`label[for="rf-${lang}-${k}"]`).textContent();
    const never = () => f.locator('.rf-note').last().textContent();
    const kind = (v) => f.locator(`[value="${v}"]`).check();
    const campus = f.locator(`#rf-${lang}-campuses`);
    const seen = () => f.evaluate((e) => ['.rr-ways', '.rr-where', '.rr-mind', '[name="address"]', '.sp-field'].map((q) => !!e.querySelector(q)?.offsetParent));
    check(await f.locator('[value="shop"]').isChecked() && same(await seen(), [false, false, false, true, true]) && await label('shopName') === w.name[0] && await label('area') === w.area[0] && w.never[0].test(await never()), `${lang}: the form asks for a shop's address until told otherwise`);
    const many = () => f.evaluate((e) => { const box = e.querySelector('[name="address"]'), hint = document.getElementById(box.getAttribute('aria-describedby').split(' ')[0]); return { visible: !!hint.offsetParent, text: hint.textContent }; });
    check(same(await many(), { visible: true, text: lang === 'ms' ? 'Ada banyak cawangan? Daftar cawangan utama dahulu, kemudian tambah yang lain.' : 'More than one branch? Register the main one first, then add the others.' }), `${lang}: a shop with branches starts with its main one (${JSON.stringify(await many())})`);
    await fill(p, lang);
    await kind('none');
    check(same(await seen(), [true, true, true, false, false]) && await label('shopName') === w.name[1] && await label('area') === w.area[1] && w.never[1].test(await never()), `${lang}: no shop: how and where instead of an address (${await seen()}, ${await never()})`);
    check(!(await many()).visible, `${lang}: and nothing about branches`);
    check((lang === 'ms' ? /Selepas permohonan diluluskan, kami semak alamat SSM pada sijil anda dan tidak menyimpannya\./ : /After your application is approved, we check the SSM address on your certificate and do not store it\./).test(await f.locator('.rr-mind').textContent()), `${lang}: no shop: the address is checked on the certificate, later`);
    await send.click();
    check((await messages(f)).length === 2 && await f.locator('.rf-summary a').count() === 2 && api.sent.length === 0, `${lang}: no shop: a way and a campus are needed (${await messages(f)})`);
    await f.locator('.rf-summary a').first().click();
    check(await p.evaluate(() => document.activeElement.value) === 'visit', `${lang}: the first problem goes to the first way`);
    await f.locator('.rf-summary a').last().click();
    check(await campus.evaluate((e) => e === document.activeElement), `${lang}: the other goes to the campuses`);
    await f.locator('.rr-ways [value="post"]').check();
    check(w.post.test((await messages(f)).join()), `${lang}: post alone is not enough`);
    await f.locator('.rr-ways [value="visit"]').check();
    check((await messages(f)).length === 1, `${lang}: with a visit it is`);
    check(await campus.locator('option').count() === 22, `${lang}: every campus can be chosen (${await campus.locator('option').count()})`);
    for (const c of ['uptm', 'ukm', 'uitm', 'um', 'utm']) await campus.selectOption(c);
    const tags = f.locator('.rr-camp button');
    check((await messages(f)).length === 0 && await tags.count() === 5 && await campus.isDisabled() && (await campus.textContent()).startsWith(w.full), `${lang}: five campuses at most`);
    await f.getByRole('button', { name: w.drop }).click();
    check(await tags.count() === 4 && await campus.isEnabled() && await f.locator('.rr-where [role="status"]').textContent() === w.dropped && await p.evaluate(() => document.activeElement.closest('.rr-camp') !== null), `${lang}: one can be taken away again, said aloud, and focus stays in the list`);
    for (let i = 0; i < 3; i += 1) await tags.last().click();
    if (process.env.SHOTS && lang === 'ms') await p.screenshot({ path: `${process.env.SHOTS}/form-none.png`, fullPage: true });

    // The other language has the same answers, and back.
    const other = lang === 'en' ? 'ms' : 'en';
    await p.locator(`label[for="lang-${other}"]`).click();
    const g = p.locator(`section[lang="${other}"] form`);
    await g.waitFor();
    check(await g.locator('[value="none"]').isChecked() && await g.locator('[value="visit"]').isChecked() && same(await g.locator('.rr-camp button').allTextContents(), ['UPTM, Cheras']) && await g.locator('.rr-ways').isVisible() && !await g.locator('[name="address"]').isVisible(), `${lang}: the other language keeps the answers`);
    await p.locator(`label[for="lang-${lang}"]`).click();
    await f.waitFor();

    // A campus we do not have.
    await f.locator('.rr-where [type="checkbox"]').check();
    const other1 = f.locator(`#rf-${lang}-campuses-name`);
    check(await other1.evaluate((e) => e === document.activeElement) && w.wait.test(await f.locator('#rf-' + lang + '-campuses-name-hint').textContent()), `${lang}: a campus that is not listed can be typed, and we say it waits`);
    await send.click();
    check(w.need.test((await messages(f)).join()) && await other1.getAttribute('aria-invalid') === 'true', `${lang}: its name is needed`);
    await other1.fill(' Kampus Contoh ');
    check((await messages(f)).length === 0, `${lang}: and then all is well`);
    await send.click();
    await p.locator(`section[lang="${lang}"] .celebrate`).waitFor();
    const { address, lat, lon, ...rest } = WANT;
    const body = api.sent[0].body;
    check(api.sent.length === 1 && same(body.reach, { ways: ['visit', 'post'], campuses: ['uptm'], other: 'Kampus Contoh' }) && Object.keys(body).length === 10 && Object.keys(rest).every((k) => same(body[k], rest[k])) && !('address' in body) && !('lat' in body), `${lang}: sent once with how and where, and no address (${JSON.stringify(body)})`);
    check(errors.length === 0, `${lang}: no errors under the real CSP (${errors.join(' | ')})`);
    await ctx.close();
  }
  { // Changing one's mind keeps what was typed; only the chosen kind is sent.
    const { ctx, p, api } = await open(browser, { reduce: true });
    const f = await fill(p, 'ms');
    await f.locator('[value="none"]').check();
    await f.locator('.rr-ways [value="campus"]').check();
    await f.locator('#rf-ms-campuses').selectOption('uptm');
    await f.locator('[value="shop"]').check();
    await f.locator('button[type="submit"]').click();
    await p.locator('section[lang="ms"] .celebrate').waitFor();
    check(!('reach' in api.sent[0].body) && api.sent[0].body.address === WANT.address && api.sent[0].body.lat === WANT.lat, `back to a shop: its address and pin are still there and sent (${JSON.stringify(api.sent[0].body)})`);
    await ctx.close();
  }
  { // With the keyboard: arrows look through the closed list, Enter adds.
    const { ctx, p } = await open(browser, { reduce: true });
    const f = p.locator('section[lang="ms"] form');
    await f.locator('[value="none"]').check();
    const campus = f.locator('#rf-ms-campuses');
    await campus.locator('option').nth(21).waitFor({ state: 'attached' });
    await campus.focus();
    for (let i = 0; i < 3; i += 1) await p.keyboard.press('ArrowDown');
    const before = await f.locator('.rr-camp button').count();
    await p.keyboard.press('Enter');
    check(before === 0 && await f.locator('.rr-camp button').count() === 1, `keyboard: arrows only look, Enter adds one campus (${before}, ${await f.locator('.rr-camp button').count()})`);
    await ctx.close();
  }
  { // The list of campuses does not load: the application can still be sent.
    const { ctx, p, api } = await open(browser, { reduce: true });
    await ctx.route(/campuses\.json/, (r) => r.abort());
    const f = await fill(p, 'ms');
    await f.locator('[value="none"]').check();
    await f.locator('.rr-ways [value="campus"]').check();
    await f.locator('#rf-ms-campuses-name').fill('UPTM');
    await f.locator('button[type="submit"]').click();
    await p.locator('section[lang="ms"] .celebrate').waitFor();
    check(same(api.sent[0].body.reach, { ways: ['campus'], campuses: [], other: 'UPTM' }), 'without the list of campuses: the name can be typed and sent');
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
    for (const state of ['form', 'none', 'errors', 'done']) {
      if (state === 'none') { // both parts open, with a campus chosen
        await p.locator('section[lang="ms"] [value="none"]').check();
        await p.locator('#rf-ms-campuses').selectOption('uitm');
        await p.locator('section[lang="ms"] .rr-where [type="checkbox"]').check();
        await p.evaluate(axe);
        const bad = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
        check(!bad.length, `${at} no shop: axe finds nothing (${bad.join(', ')})`);
        if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/form-none-${width}-${scheme}.png`, fullPage: true });
      }
      if (state === 'done') await p.locator('section[lang="ms"] [value="shop"]').check();
      if (state === 'errors') await p.locator('section[lang="ms"] button[type="submit"]').click();
      if (state === 'done') { await (await fill(p, 'ms')).locator('button[type="submit"]').click(); await p.locator('section[lang="ms"] .celebrate').waitFor(); }
      const s = await p.evaluate(() => ({
        over: document.documentElement.scrollWidth > innerWidth,
        small: [...document.querySelectorAll('section[lang="ms"] .rakan-form :is(input:not([name="website"]), select, button)')].filter((e) => e.offsetParent && (e.closest('label') || e).getBoundingClientRect().height < 44).map((e) => e.name),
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
