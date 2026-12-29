// A partner shop's own page, /rakan: logging in, the page a new shop fills in,
// later changes. Every /rakan-api call and the photo bucket are faked, in the
// API's shapes and with its rules.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const BUCKET = 'https://contained-briefcase-c7syhq.t3.storageapi.dev';
const SHOTS = process.env.SHOTS; // a folder: save a picture of every page
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (x) => structuredClone(x);

const XSS = '<img src=x onerror=window.__pwned=1>';
const CODE = 'k3nYz-0123456789_abcdefghijk';
const PASSWORD = 'laptop-merah-9';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const TAPS = { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0, website: 0, social: 0 };
const EMPTY = { name: 'Kedai Komputer Contoh', place: 'Cheras, Kuala Lumpur', hours: null, phone: null, whatsapp: '60123456789', services: [{ key: 'windows', priceRm: null }, { key: 'ssd', priceRm: null }], pricesOn: null, offer: null, photos: [] };
const FULL = { ...EMPTY, hours: 'Mo-Sa 10:00-19:00; Su off', phone: '60391000000', services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: 40 }, { key: 'screen', priceRm: null }], pricesOn: '2026-09-20', offer: { ms: '10% diskaun upah servis', en: null, code: 'UPTM10' }, photos: ['front', 'counter', 'service'].map((label, i) => ({ id: 'abc'[i].repeat(32), label })) };
const shop = (extra) => ({ state: 'draft', canEdit: true, rev: 1, draft: copy(EMPTY), live: null, sentAt: null, rejectReason: null, askPrices: false, closedToday: false, closedFrom: null, closedTo: null, certificate: null, address: '12, Jalan Contoh, Cheras', lat: 3.13, lon: 101.74, loginPhone: '60123456789', plan: 'trial', endsOn: null, endedOn: null, requests: [], taps: { thisMonth: { ...TAPS }, lastMonth: { ...TAPS } }, ...extra });
const live = (extra) => shop({ state: 'live', rev: 7, draft: copy(FULL), live: copy(FULL), endsOn: '2027-03-24', taps: { thisMonth: { open: 86, whatsapp: 14, directions: 23, phone: 6, code: 9, website: 7, social: 12 }, lastMonth: { open: 61, whatsapp: 9, directions: 17, phone: 4, code: 5, website: 3, social: 8 } }, ...extra });
// Without premises (docs/specs/shops-without-premises.md): no address, no pin.
const GOES = { address: null, lat: null, lon: null, reach: { ways: ['visit', 'campus'], campuses: ['uptm', 'ukm'] } };
const TODAY = '2026-12-24';
// Website and social media (docs/specs/shop-links.md). The database gives the
// keys back in its own order, and a card without links has no "links".
const LINKS = { tiktok: 'kedaicontoh', website: 'https://www.kedaicontoh.com.my', facebook: 'kedaicontoh', instagram: 'kedai.contoh' };
const linked = (extra) => live({ draft: { ...copy(FULL), links: copy(LINKS) }, live: { ...copy(FULL), links: copy(LINKS) }, ...extra });
const withLinks = ({ links: old, ...card }, links) => {
  const on = Object.entries(links || {}).filter(([, v]) => v).sort(([a], [b]) => a.length - b.length || (a < b ? -1 : 1));
  return on.length ? { ...card, links: Object.fromEntries(on) } : card;
};
// The SSM certificate (docs/specs/ssm-certificate.md). The API says null until
// its database has the new columns: then the page asks for nothing.
const cert = (due, over = {}) => ({ state: due, due, reason: null, checkedOn: due === 'none' ? null : '2026-01-02', expiresOn: { soon: '2027-01-23', expired: '2026-12-24', valid: '2027-12-31' }[due] || null, ...over });
const refused = (reason, due = 'none', over = {}) => cert(due, { state: 'rejected', reason, ...over });
const NEEDS = ['none', 'expired', 'asked'];
const digits = (v) => v && v.replace(/\D/g, '').replace(/^0/, '60');

function fakeApi(over = {}) {
  const api = { me: null, signedIn: true, writes: [], fail: null, link: CODE, first: true, ...over };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const missing = (c) => {
    const { state, certificate: k } = api.me;
    return [...['name', 'place', 'hours', 'whatsapp', 'services', 'photos'].filter((x) => !c[x] || c[x].length === 0), ...(k && state !== 'live' && k.state !== 'waiting' && NEEDS.includes(k.due) ? ['certificate'] : [])];
  };
  api.handle = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace('/rakan-api/', '');
    const post = req.method() === 'POST';
    const photo = p === 'photos' || p === 'certificate';
    const body = post && !photo ? req.postDataJSON() : null;
    if (p === 'notices') return api.signedIn ? json(route, 200, { notices: [] }) : json(route, 401, {}); // the bell: rakan-bell.cjs
    if (post) api.writes.push({ path: p + url.search, body, header: req.headers()['x-rakan'], type: req.headers()['content-type'], bytes: photo ? req.postDataBuffer() : null });
    if (api.fail) { const f = api.fail; api.fail = null; return f === 'drop' ? route.abort() : json(route, ...f); }
    if (p === 'login') { if (body.password !== PASSWORD) return json(route, 401, { detail: 'wrong number or password' }); api.signedIn = true; return json(route, 200, { status: 'ok' }); }
    if (p === 'link') return body.code === api.link ? json(route, 200, { shopName: api.me.draft.name, phone: api.me.loginPhone, first: api.first }) : json(route, 410, { detail: 'link not valid' });
    if (p === 'password') { if (body.code !== api.link) return json(route, 410, { detail: 'link not valid' }); api.link = null; api.signedIn = true; return json(route, 200, { status: 'ok' }); }
    if (p === 'forgot') return json(route, 202, { status: 'ok' });
    if (!api.signedIn) return json(route, 401, { detail: 'not signed in' });
    const me = api.me;
    if (p === 'logout') { api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (p === 'me') {
      const until = me.closedFrom && me.closedFrom <= TODAY ? me.closedTo : me.closedToday ? TODAY : null;
      return json(route, 200, { ...me, card: me.state === 'live' ? { id: 'rk-1' } : null, missing: missing(me.draft), closedUntil: until, photoUrls: Object.fromEntries([...me.draft.photos, ...(me.live?.photos || [])].map((f) => [f.id, { full: `${BUCKET}/${f.id}-full.webp`, card: `${BUCKET}/${f.id}-card.webp` }])) });
    }
    const both = (k, v) => { me.draft[k] = v; if (me.live) me.live[k] = v; me.rev++; return json(route, 200, { status: 'saved' }); };
    if (p === 'hours') return both('hours', body.hours);
    if (p === 'phone') return both('phone', digits(body.phone));
    if (p === 'closed-today') { me.closedToday = body.closed; if (!body.closed) me.closedFrom = me.closedTo = null; return json(route, 200, { status: 'saved' }); }
    if (p === 'closing') { me.closedFrom = body.first; me.closedTo = body.last; return json(route, 200, { status: 'saved' }); }
    if (p === 'prices-right') { me.askPrices = false; me.draft.pricesOn = me.live.pricesOn = TODAY; return json(route, 200, { status: 'saved' }); }
    if (p === 'requests') { if (!me.requests.includes(body.kind)) me.requests.push(body.kind); return json(route, 202, { status: 'ok' }); }
    if (p === 'certificate') { me.certificate = { ...me.certificate, state: 'waiting', reason: null }; return json(route, 201, { status: 'waiting' }); }
    if (photo) { const f = { id: 'def'[me.rev % 3].repeat(32), label: url.searchParams.get('label') }; me.draft.photos.push(f); me.rev++; return json(route, 201, { id: f.id, rev: me.rev }); }
    if (body.rev !== me.rev) return json(route, 409, { detail: 'stale' });
    if (p === 'discard') { me.draft = copy(me.live); me.rev++; me.sentAt = me.rejectReason = null; return json(route, 200, { rev: me.rev }); }
    if (p === 'draft') {
      let next = { ...me.draft, ...body.changes }, now = me.live;
      if (body.changes.links) { // one taken out leaves the live card at once
        next = withLinks(next, body.changes.links);
        if (now) now = withLinks(now, Object.fromEntries(Object.entries(now.links || {}).filter(([k]) => body.changes.links[k])));
      }
      if (body.send && missing(next).length) return json(route, 422, { detail: { missing: missing(next) } });
      if (body.send && same(next, me.live)) return json(route, 409, { detail: 'nothing new' });
      me.draft = next; me.rev++;
      if (body.send) { me.sentAt = '2026-12-24T04:00:00Z'; me.rejectReason = null; }
      me.live = now;
      if (same(next, now)) me.sentAt = me.rejectReason = null;
      return json(route, 200, { rev: me.rev });
    }
    return json(route, 404, {});
  };
  return api;
}

async function open(browser, api, { width = 390, scheme = 'light', reduce = true, hash = '', wait = true, lang } = {}) {
  const ctx = await browser.newContext({ geolocation: { latitude: 3.15, longitude: 101.75 }, permissions: ['geolocation'], viewport: { width, height: 844 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.route('**/rakan-api/**', api.handle);
  await ctx.route('**/lencana?**', (r) => r.fulfill({ contentType: 'text/html', body: BADGE }));
  await ctx.route(BUCKET + '/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/\/rakan\.html$/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  p.setDefaultNavigationTimeout(30000); // every part opens its page at once
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|409|410|422|429|500|503)|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  if (!reduce) await p.addInitScript(() => { window.__moved = []; document.addEventListener('animationstart', (e) => window.__moved.push(e.animationName), true); });
  if (lang) await p.addInitScript((l) => localStorage.setItem('siswaSpecs_rakanLang', l), lang);
  await p.clock.install({ time: new Date('2026-12-24T04:30:00Z') });
  await p.goto(SITE + '/rakan.html' + hash);
  if (wait) await p.waitForSelector('.rs:not(.is-waiting) h1');
  return { ctx, p, errors };
}
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const by = (where, label) => where.getByLabel(label, { exact: true });
const h1 = (p, text) => p.waitForFunction((t) => document.querySelector('.rs h1')?.textContent === t, text).then(() => true, async () => { console.log('  h1: ' + await p.textContent('.rs h1')); return false; });
const says = (p, text) => p.waitForFunction((t) => [...document.querySelectorAll('.rs-says, .rs-done, .rs-error')].some((e) => e.textContent === t), text).then(() => true, async () => { console.log('  says: ' + JSON.stringify(await p.$$eval('.rs-says, .rs-done, .rs-error', (els) => els.map((e) => e.textContent)))); return false; });
const row = (p, name) => p.locator('.rs-row, .rs-tile, .rs-steps button', { has: p.locator('b', { hasText: new RegExp(`^${name}$`) }) });
const gold = (p) => p.$$eval('.rs .btn-primary', (els) => els.filter((e) => e.getClientRects().length).map((e) => e.textContent));
const fromMenu = async (p, name) => { await p.locator('.rs-menu summary').click(); await press(p.locator('.rs-menu'), name); };
const step = (p) => p.textContent('.rs-next h2');
const focus = (p) => p.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.getAttribute('aria-label') || document.activeElement.tagName);
const clean = async (p, errors, what) => { const bad = await p.evaluate(() => [window.__csp, window.__pwned]); check(!errors.length && !bad[0].length && !bad[1], `${what}: no errors, no CSP violations (${JSON.stringify([errors, bad])})`); };
const image = async (p, w = 2400, h = 1800) => Buffer.from(await p.evaluate(([a, b]) => { const c = document.createElement('canvas'); c.width = a; c.height = b; c.getContext('2d').fillRect(0, 0, a, b); return c.toDataURL('image/png').split(',')[1]; }, [w, h]), 'base64');

// A picture as the API gets it: its size, and how much of each half is dark.
const picture = (p, bytes) => p.evaluate(async (b) => {
  const img = new Image(); img.src = 'data:image/jpeg;base64,' + b; await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const dark = (y) => { const d = g.getImageData(0, y, c.width, c.height / 2).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 90) n++; return n / (d.length / 4); };
  return { w: c.width, h: c.height, top: dark(0), bottom: dark(c.height / 2) };
}, bytes.toString('base64'));

const BADGE = '<!DOCTYPE html><html lang="ms"><title>SiswaSpecs</title><body><a href="https://siswaspecs.com/">Kedai rakan</a></body></html>'; // the real one is the API's
const parts = {
  // The badge for the shop's own website. The code must match what is chosen.
  async badge(browser) {
    const code = (p) => p.textContent('.rs-code');
    const frame = (p) => p.$eval('.rs-peek iframe', (f) => [f.getAttribute('src'), f.width, f.height, f.title, getComputedStyle(f).colorScheme]);
    const written = (size, lang, colour, w, h, title) => `<iframe src="https://siswaspecs.com/lencana?kedai=rk-1&amp;saiz=${size}&amp;bahasa=${lang}&amp;warna=${colour}" title="${title}" width="${w}" height="${h}" style="border:0;color-scheme:light;max-width:100%" loading="lazy"></iframe>`;
    for (const [lang, w] of [['ms', { row: 'Lencana laman web', h: 'Lencana untuk laman web anda', small: 'Kecil', dark: 'Gelap', other: 'Inggeris', copy: 'Salin kod', done: 'Kod disalin.', by: 'Kod sudah dipilih.', title: 'Kedai rakan SiswaSpecs' }], ['en', { row: 'Website badge', h: 'Badge for your website', small: 'Small', dark: 'Dark', other: 'Malay', copy: 'Copy code', done: 'Code copied.', by: 'The code is selected.', title: 'SiswaSpecs partner shop' }]]) {
      const other = lang === 'ms' ? 'en' : 'ms';
      const titles = { ms: 'Kedai rakan SiswaSpecs', en: 'SiswaSpecs partner shop' };
      const { ctx, p, errors } = await open(browser, fakeApi({ me: live() }), { lang });
      await row(p, w.row).click();
      await p.locator('.rs-web').waitFor();
      const card = p.locator('.rs-web');
      check(await p.textContent('.rs h1') === w.h && same(await gold(p), [w.copy]), `${lang}: a live shop is offered the badge`);
      check(await code(p) === written('kad', lang, 'cerah', 300, 185, titles[lang]), `${lang}: the code starts as a light card in the page's language (${await code(p)})`);
      check(same(await frame(p), [`/lencana?kedai=rk-1&saiz=kad&bahasa=${lang}&warna=cerah`, '300', '185', titles[lang], 'light']), `${lang}: the preview is the badge itself (${JSON.stringify(await frame(p))})`);
      const steps = await p.evaluate(() => history.length);
      await press(card, w.dark);
      check(await code(p) === written('kad', lang, 'gelap', 300, 185, titles[lang]) && await focus(p) === w.dark, `${lang}: dark is written into the code, focus stays`);
      await press(card, w.other);
      check(await code(p) === written('kad', other, 'gelap', 300, 185, titles[other]), `${lang}: so is the other language`);
      await press(card, w.small);
      check(await code(p) === written('kecil', other, 'cerah', 180, 52, titles[other]) && await card.getByRole('button', { name: w.dark, exact: true }).count() === 0, `${lang}: the small badge has one colour, so there is no colour to choose`);
      check((await frame(p))[0] === `/lencana?kedai=rk-1&saiz=kecil&bahasa=${other}&warna=cerah` && await p.evaluate(() => history.length) === steps, `${lang}: the preview follows, and the Back button is not filled up`);
      await p.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
      await press(card, w.copy);
      check(await p.evaluate(() => window.__copied) === await code(p) && (await card.locator('[role=status]').textContent()).startsWith(w.done), `${lang}: the code is copied and the shop is told`);
      await press(card, w.other);
      check(await card.locator('[role=status]').textContent() === '', `${lang}: a new choice takes "copied" away`);
      await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
      await press(card, w.copy);
      check(await p.evaluate(() => getSelection().toString()) === await code(p) && (await card.locator('[role=status]').textContent()).startsWith(w.by), `${lang}: when copying fails the code is selected to copy by hand`);
      await clean(p, errors, `badge ${lang}`);
      await ctx.close();
    }
    for (const [name, me] of [['new', shop()], ['ended', live({ state: 'ended', canEdit: false, endedOn: '2026-12-20' })]]) {
      const { ctx, p } = await open(browser, fakeApi({ me }));
      check(await row(p, 'Lencana laman web').count() === 0 && !/lencana/i.test(await p.textContent('.rs')), `a shop that is ${name} is not offered the badge`);
      await ctx.close();
    }
  },

  // Students get the card within 10 km only, so the link starts from the shop.
  async near(browser) {
    const link = async (p) => { await p.locator('.rs-foot button').click(); const to = await p.locator('.rs-full[open] a').getAttribute('href'); await p.keyboard.press('Escape'); return to; };
    const close = await open(browser, fakeApi({ me: live() }));
    check(await link(close.p) === '/#/explore/shops/rk-1', `the link to the card names this shop (${await link(close.p)})`);
    await close.p.waitForLoadState('networkidle');
    check(await close.p.locator('.is-face .rs-far').count() === 0, 'a shop near a campus gets no note about distance');
    await close.ctx.close();
    for (const lang of ['ms', 'en']) {
      const far = await open(browser, fakeApi({ me: live({ lat: 5.5185, lon: 100.5349 }) }), { lang, width: 320 });
      await far.p.locator('.is-face .rs-far').waitFor();
      const text = await far.p.textContent('.is-face .rs-far');
      check(lang === 'ms' ? /Tiada kampus .* 10 km/.test(text) : /No campus .* 10 km/.test(text), `${lang}: a shop far from every campus is told who sees the card (${text})`);
      check(await link(far.p) === (lang === 'ms' ? '/#/explore/shops/rk-1' : '/en/#/explore/shops/rk-1'), `${lang}: the link keeps the language`);
      check(await far.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}: nothing sticks out at 320`);
      if (process.env.SHOTS) await far.p.screenshot({ path: `${process.env.SHOTS}/far-shop-${lang}.png` });
      await clean(far.p, far.errors, `far shop ${lang}`);
      await far.ctx.close();
    }
  },

  async login(browser) {
    const api = fakeApi({ me: live(), signedIn: false });
    const { ctx, p, errors } = await open(browser, api);
    check(await p.textContent('.rs h1') === 'Log masuk rakan' && await p.locator('.rs-logo').count() === 1, 'a visitor who is not logged in gets the login, with the logo');
    check(await p.$eval('meta[name=robots]', (m) => m.content) === 'noindex, nofollow', 'the page asks search engines to stay out');
    await press(p, 'Log masuk');
    check(!api.writes.length && await focus(p) !== 'Log masuk' && await says(p, 'Nombor ini tidak lengkap. Contoh: 012-345 6789'), 'nothing is sent without a number');
    await by(p, 'Nombor telefon').fill('012-345 6789');
    await by(p, 'Kata laluan').fill('salah-sahaja');
    const eye = p.locator('.rs-eye');
    const pass = p.locator('.rs-pw input');
    check(await eye.getAttribute('aria-label') === 'Lihat kata laluan' && await pass.getAttribute('type') === 'password', 'the password starts hidden');
    await eye.click();
    check(await eye.getAttribute('aria-label') === 'Sorok kata laluan' && await pass.getAttribute('type') === 'text', 'the eye shows it, and says so');
    await eye.click();
    await p.keyboard.press('Tab');
    await pass.press('Enter');
    check(await says(p, 'Nombor atau kata laluan tidak betul. Cuba lagi.') && await pass.inputValue() === 'salah-sahaja', 'a wrong password says so, and keeps what was typed');
    check(await p.locator('.rs-logo.is-wrong').count() === 1, 'and the logo shakes its head');
    api.fail = [429, { detail: 'paused' }];
    await press(p, 'Log masuk');
    check(await says(p, 'Terlalu banyak cubaan. Cuba lagi dalam 15 minit.'), 'after 5 wrong tries: wait 15 minutes');
    api.fail = 'drop';
    await press(p, 'Log masuk');
    check(await says(p, 'Tidak dapat dihantar. Semak sambungan internet anda, kemudian cuba lagi.'), 'no connection: said in plain words');
    await pass.fill(PASSWORD);
    await pass.press('Enter');
    check(await h1(p, 'Kedai Komputer Contoh'), 'the right one opens the shop page');
    const w = api.writes.at(-1);
    check(w.header === '1' && same(w.body, { phone: '012-345 6789', password: PASSWORD }), 'the login goes in the body, with the header the API asks for');
    await fromMenu(p, 'Log keluar');
    check(await h1(p, 'Log masuk rakan') && api.signedIn === false && !/Contoh/.test(await p.textContent('.rs')), 'logging out clears the shop from the page');
    await clean(p, errors, 'login');
    await ctx.close();
  },

  async links(browser) {
    const api = fakeApi({ me: shop({ draft: { ...copy(EMPTY), name: XSS } }), signedIn: false });
    const { ctx, p, errors } = await open(browser, api, { hash: `#${CODE}.k` });
    check(await p.textContent('.rs h1') === 'Tetapkan kata laluan' && (await p.textContent('.rs-gate p')) === `Untuk ${XSS}. Selepas ini anda log masuk dengan 012-345 6789.`, 'a first link names the shop, as text, and its login number');
    check(same(api.writes[0].body, { code: CODE }), 'the ending that protects the link in WhatsApp is not sent');
    await by(p, 'Kata laluan baharu').fill('pendek');
    await press(p, 'Simpan dan teruskan');
    check(await says(p, 'Sekurang-kurangnya 10 aksara.') && api.writes.length === 1, 'a short password is stopped here');
    await by(p, 'Kata laluan baharu').fill(PASSWORD);
    await press(p, 'Simpan dan teruskan');
    check(await h1(p, XSS) && !p.url().includes('#'), 'then the shop page opens, and the used code leaves the address');
    check(/0 daripada 4 siap|1 daripada 4 siap/.test(await p.textContent('.rs')), 'a new shop sees its checklist');
    await clean(p, errors, 'first link');
    await ctx.close();

    // Every price by quote: still done after the page is loaded again.
    const quote = await open(browser, fakeApi({ me: shop() }));
    await row(quote.p, 'Servis dan harga').click();
    for (const s of ['Format dan pasang Windows', 'Pasang SSD']) await by(quote.p, `Ikut sebut harga, ${s}`).check();
    await press(quote.p, 'Simpan');
    await h1(quote.p, 'Kedai Komputer Contoh');
    await quote.p.reload(); await quote.p.waitForSelector('.rs-steps');
    check(/2 daripada 4/.test(await quote.p.textContent('.rs')), 'services by quote stay done after a reload');
    await quote.ctx.close();

    // A part only the owner can fill is missing: the typing is kept, and said.
    const gap = fakeApi({ me: live() }); gap.me.draft.place = '';
    const g = await open(browser, gap);
    await row(g.p, 'Nama kedai').click();
    await by(g.p, 'Nama kedai').fill('Kedai Baru');
    await press(g.p, 'Hantar untuk semakan');
    await h1(g.p, 'Kedai Komputer Contoh');
    check(gap.me.draft.name === 'Kedai Baru' && !gap.me.sentAt && (await g.p.textContent('.rs-says')).length > 10, 'something missing: the change is kept, and the page says what is needed');
    await g.ctx.close();

    const old = await open(browser, fakeApi({ me: shop(), signedIn: false }), { hash: '#' + 'x'.repeat(28) });
    check(await old.p.textContent('.rs h1') === 'Pautan ini tidak sah lagi', 'a used or old link says so');
    await press(old.p, 'Minta pautan baharu');
    await by(old.p, 'Nombor telefon').fill('012-345 6789');
    await press(old.p, 'Minta pautan baharu');
    check(await h1(old.p, 'Permintaan dihantar') && /Jika nombor ini berdaftar, admin akan hantar pautan baharu melalui WhatsApp\. Ini tidak automatik, jadi biasanya ambil masa sehingga 1 hari\./.test(await old.p.textContent('.rs')), 'asking for a new one never says whether the number is known');
    await press(old.p, 'Kembali ke log masuk');
    check(await h1(old.p, 'Log masuk rakan'), 'and there is a way back');
    await old.ctx.close();
  },

  async setup(browser) {
    const api = fakeApi({ me: shop() });
    const { ctx, p, errors } = await open(browser, api);
    const gold = p.locator('.rs .btn-primary:visible');
    check(/1 daripada 4 siap\. Kad anda belum dilihat pelajar\./.test(await p.textContent('.rs')), 'the name is ready; services from the application form are not, without prices');
    check(await gold.count() === 1 && await gold.textContent() === 'Sambung: Waktu buka', 'one gold button leads to the next part');
    await gold.click();
    await h1(p, 'Waktu buka');
    await press(p, 'Simpan');
    check(await says(p, 'Pilih sekurang-kurangnya satu hari.'), 'hours need a day');
    for (const d of ['Isnin', 'Selasa', 'Rabu', 'Rabu']) await press(p, d);
    check(await p.textContent('.rs-sum') === 'Isnin hingga Selasa, 10:00 pagi hingga 7:00 malam. Tutup Rabu hingga Ahad.', 'one time for every day, read back in words');
    await by(p, 'Hari yang berbeza').selectOption('Selasa');
    check(await focus(p) === 'Selasa, buka', 'a day that differs gets its own time');
    await by(p, 'Selasa, tutup').fill('09:00');
    check(await p.textContent('.rs-sum') === '', 'no summary while a time is wrong');
    await press(p, 'Simpan');
    check(await says(p, 'Waktu tutup mesti selepas waktu buka, pada hari yang sama.') && !api.writes.length, 'and closing after opening');
    await by(p, 'Selasa, tutup').fill('18:00');
    await press(p, 'Simpan');
    check(await h1(p, 'Kedai Komputer Contoh') && same(api.writes.at(-1).body, { hours: 'Mo 10:00-19:00; Tu 10:00-18:00; We-Su off' }) && /2 daripada 4/.test(await p.textContent('.rs')), 'saved, and counted');
    check(await p.locator('.rs-steps .is-new').count() === 1 && await focus(p) === 'Disimpan.', 'the finished part is marked, and read out');

    await gold.click();
    await h1(p, 'Servis dan harga');
    await press(p, 'Simpan');
    check(await p.locator('.rs-price .rs-error:visible').count() === 2 && await focus(p) === 'Harga Format dan pasang Windows', 'each service needs a price or "Ikut sebut harga"');
    await by(p, 'Harga Format dan pasang Windows').fill('50.50');
    await press(p, 'Simpan');
    check(await says(p, 'Tulis ringgit penuh sahaja, contohnya 50.'), 'RM50.50 is never read as RM5050');
    await by(p, 'Harga Format dan pasang Windows').fill('RM50');
    await by(p, 'Ikut sebut harga, Pasang SSD').check();
    check(await by(p, 'Harga Pasang SSD').isDisabled(), 'by quote has no price');
    await press(p, 'Tambah servis');
    await press(p, 'Tukar skrin');
    await by(p, 'Harga Tukar skrin').fill('1,200');
    await press(p, 'Tambah servis');
    await press(p, 'Cuci dan tukar pes haba');
    await press(p, 'Buang Cuci dan tukar pes haba');
    await press(p, 'Simpan');
    await h1(p, 'Kedai Komputer Contoh');
    check(same(api.writes.at(-1).body, { rev: 2, changes: { services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: null }, { key: 'screen', priceRm: 1200 }] }, send: false }), `exactly what was typed is saved, not sent (${JSON.stringify(api.writes.at(-1).body)})`);

    await gold.click();
    await h1(p, 'Foto kedai');
    await press(p, 'Simpan');
    check(await says(p, 'Tambah sekurang-kurangnya satu foto.'), 'at least one photo');
    const file = p.locator('input[type=file]');
    await file.setInputFiles({ name: 'x.txt', mimeType: 'image/png', buffer: Buffer.from('not a photo') });
    check(await says(p, 'Foto ini tidak dapat dibaca. Pilih foto JPG, PNG atau WebP.') && await p.locator('.rs-add').isEnabled(), 'a file that is not a photo is named');
    await file.setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await image(p) });
    await p.waitForSelector('.rs-photo img');
    const up = api.writes.at(-1);
    check(up.path === 'photos?label=front' && up.type === 'image/jpeg' && up.header === '1' && up.bytes[0] === 0xff, 'a photo is shrunk to a JPEG and sent; the first is the shop front');
    await press(p, 'Simpan');
    await h1(p, 'Kedai Komputer Contoh');

    const offerRow = p.locator('.rs-steps li').last();
    check(/4 daripada 4 siap/.test(await p.textContent('.rs')) && await gold.textContent() === 'Hantar untuk semakan', 'without an offer the page can be sent');
    check(await offerRow.locator('.rs-nb').textContent() === '+', 'and has no number: it is not one of the four');
    check(/Tawaran pelajar.*Tidak wajib\./.test(await offerRow.textContent()) && !(await offerRow.getAttribute('class')), 'the offer is on the list, as a choice');
    await offerRow.locator('button').click();
    await h1(p, 'Tawaran pelajar');
    await press(p, 'Simpan');
    await h1(p, 'Kedai Komputer Contoh');
    check(same(api.writes.at(-1).body.changes, { offer: null }) && !(await offerRow.getAttribute('class')), 'every box empty: no offer');
    await offerRow.locator('button').click();
    await h1(p, 'Tawaran pelajar');
    await by(p, 'Tawaran').fill('10% diskaun');
    await by(p, 'Kod').fill('ut');
    check(await p.textContent('.rs-ticket') === '10% diskaunUT', 'the ticket fills in as the shop types');
    await press(p, 'Simpan');
    check(await says(p, 'Isi kod, 3 hingga 12 huruf dan nombor.'), 'a code has 3 to 12 letters and numbers');
    await by(p, 'Kod').fill('uptm-10');
    await press(p, 'Simpan');
    await h1(p, 'Kedai Komputer Contoh');
    check(same(api.writes.at(-1).body.changes, { offer: { ms: '10% diskaun', en: null, code: 'UPTM10' } }), 'the code is made capital letters');
    check(/4 daripada 4 siap/.test(await p.textContent('.rs')) && await offerRow.getAttribute('class').then((c) => /is-done/.test(c)), 'an offer is marked done, and the count stays');
    await gold.click();
    await p.waitForSelector('.celebrate');
    check(same(api.writes.at(-1).body, { rev: api.me.rev - 1, changes: {}, send: true }) && /Halaman anda sedang disemak/.test(await p.textContent('.celebrate')) && same(await p.$$eval('.celebrate li', (els) => els.map((e) => e.textContent.trim())), ['Dihantar', 'Kami semak', 'Dipaparkan']), 'sent: the mascot, and what happens next');
    await p.reload(); await p.waitForSelector('.celebrate');
    check(await p.locator('.celebrate.is-still').count() === 1, 'coming back later shows the same page, without the show');
    await press(p, 'Lihat atau ubah apa yang dihantar');
    check(await p.locator('.rs-steps').count() === 1, 'what was sent can still be changed');
    await clean(p, errors, 'setup');
    await ctx.close();
  },

  async home(browser) {
    const api = fakeApi({ me: live({ askPrices: true, draft: { ...copy(FULL), name: 'Kedai Komputer Contoh' } }) });
    const { ctx, p, errors } = await open(browser, api);
    const text = () => p.textContent('.rs');
    check(await p.textContent('.rs-head') === 'Kedai Komputer ContohDipaparkanPercuma hingga 24 Mac 2027, 90 hari lagi', `the shop sees that its card is live, until when, and the days left (${await p.textContent('.rs-head')})`);
    check(same(await p.$$eval('.rs-totals dd > b', (e) => e.map((x) => x.textContent)), ['14', '23', '6']) && same(await p.$$eval('.rs-totals .is-up', (e) => e.map((x) => x.textContent)), ['5 lebih daripada bulan lalu', '6 lebih daripada bulan lalu', '2 lebih daripada bulan lalu']) && await p.textContent('.rs-small') === '86 kad dibuka9 kod dilihat', 'its totals, beside last month');
    check(await step(p) === 'Harga masih betul?' && same(await gold(p), ['Ya, masih betul']) && /Kali terakhir disahkan 20 September 2026/.test(await text()), 'old prices: one question, one gold button');
    await press(p, 'Ya, masih betul');
    check(await says(p, 'Terima kasih. Harga disahkan hari ini.') && !/Harga masih betul/.test(await text()), 'answered: thanked, and no longer asked');
    const today = p.getByRole('switch', { name: 'Buka hari ini' });
    check(/10:00 pagi hingga 7:00 malam/.test(await p.textContent('.rs-today')) && await p.textContent('.rs-sign b') === 'Buka' && await today.getAttribute('aria-checked') === 'true', "today's hours, an open sign and a switch that is on");
    await today.click();
    await p.waitForFunction(() => document.querySelector('.rs-sign b').textContent === 'Tutup');
    check(same(api.writes.at(-1).body, { closed: true }) && /Pelajar nampak “Tutup hari ini”/.test(await text()) && await p.textContent('.rs-front .rs-shut') === 'Tutup hari ini' && await today.getAttribute('aria-checked') === 'false' && await today.evaluate((e) => e === document.activeElement), 'closing today turns the sign and the card, and the switch keeps the focus');
    await today.click();
    await p.waitForFunction(() => document.querySelector('.rs-sign b').textContent === 'Buka');
    await press(p, 'Cuti lebih lama? Pilih tarikh');
    await h1(p, 'Tarikh tutup');
    await by(p, 'Hari pertama').fill('2026-12-24');
    await by(p, 'Hari terakhir').fill('2026-12-20');
    await press(p, 'Simpan');
    check(await says(p, 'Hari terakhir mesti hari ini atau kemudian, dan tidak sebelum hari pertama.'), 'dates the wrong way round are caught');
    await by(p, 'Hari terakhir').fill('2027-06-24');
    await press(p, 'Simpan');
    check(await says(p, 'Pilih hari terakhir dalam masa 120 hari dari sekarang.'), 'and too far away');
    await by(p, 'Hari terakhir').fill('2027-01-02');
    await press(p, 'Simpan');
    await h1(p, 'Kedai Komputer Contoh');
    check(same(api.writes.at(-1).body, { first: '2026-12-24', last: '2027-01-02' }) && /Ditutup hingga 2 Januari/.test(await text()) && await p.textContent('.rs-front .rs-shut') === 'Tutup hingga 2 Januari', 'a closing shows until when');

    await row(p, 'Nombor telefon').click();
    await h1(p, 'Nombor telefon');
    await by(p, 'Nombor telefon').fill('');
    await press(p, 'Simpan');
    check(await says(p, 'Disimpan. Pelajar nampak sekarang.') && same(api.writes.at(-1).body, { phone: null }), 'the call button can be taken away, at once');
    await row(p, 'Sambung tempoh').click();
    check(await says(p, 'Permintaan dihantar. Kami akan hubungi anda melalui WhatsApp.') && same(api.writes.at(-1).body, { kind: 'continue' }) && /Anda sudah minta sambung/.test(await text()), 'the shop can ask to continue');
    await row(p, 'Nombor WhatsApp').click();
    check(/Kami telefon nombor lama untuk pengesahan sebelum mengubahnya\. Kata laluan anda tetap sama\./.test(await text()) && await p.locator('.rs-goes').textContent() === 'Log masuk dan kad anda akan guna nombor baharu.', `what a new number changes is said before asking (${await p.locator('.rs-goes').textContent()})`);
    await by(p, 'Nombor baharu').fill('011-2345 6789');
    await press(p, 'Hantar permintaan');
    await h1(p, 'Kedai Komputer Contoh');
    check(same(api.writes.at(-1).body, { kind: 'number', phone: '011-2345 6789' }) && /Diminta/.test(await text()) && await p.locator('button.rs-row', { hasText: 'Nombor WhatsApp' }).count() === 0, 'a new WhatsApp number is asked for, once');
    await row(p, 'Alamat').click();
    await press(p, 'Hantar permintaan');
    check(await says(p, 'Isi alamat baharu, tidak lebih 300 aksara.'), 'an address request needs an address');
    await by(p, 'Alamat baharu').fill('https://maps.app.goo.gl/abc');
    await press(p, 'Hantar permintaan');
    check(await says(p, 'Tulis alamat penuh, bukan pautan. Tandakan lokasi pada peta di bawah.') && await says(p, 'Tandakan lokasi baharu di peta.'), 'not a link, and the new place on the map');
    await by(p, 'Alamat baharu').fill('88, Jalan Baharu');
    await press(p, 'Tandakan di peta');
    await p.locator('.sp-pick .leaflet-tile-loaded').first().waitFor();
    check(await p.locator('.sp-use').isDisabled(), 'the map opens at the old place, which is not a choice yet');
    await p.locator('.sp-me').click();
    await p.locator('.sp-use:enabled').click();
    await press(p, 'Hantar permintaan');
    await h1(p, 'Kedai Komputer Contoh');
    check(same(api.writes.at(-1).body, { kind: 'address', address: '88, Jalan Baharu', lat: 3.15, lon: 101.75 }), `address and pin are sent together (${JSON.stringify(api.writes.at(-1).body)})`);
    await clean(p, errors, 'home');
    await ctx.close();
  },

  // Asking for another number: what happens to the numbers on the card.
  async number(browser) {
    const card = (over) => ({ draft: { ...copy(FULL), ...over }, live: { ...copy(FULL), ...over } });
    for (const [what, over, ms, en] of [
      ['a landline for calls', {}, 'Log masuk dan kad anda akan guna nombor baharu. Nombor telefon pada kad kekal 03-9100 0000.', 'Your login and your card will use the new number. The phone number on your card stays 03-9100 0000.'],
      ['the same number for calls', { phone: '60123456789' }, 'Log masuk dan kad anda akan guna nombor baharu.', 'Your login and your card will use the new number.'],
      ['the same number only for calls', { whatsapp: '60160000000', phone: '60123456789' }, 'Log masuk dan butang telefon pada kad akan guna nombor baharu. WhatsApp pada kad kekal 016-000 0000.', 'Your login and the call button on your card will use the new number. WhatsApp on your card stays 016-000 0000.'],
      ['no number on the card yet', { whatsapp: null, phone: null }, 'Hanya log masuk akan guna nombor baharu.', 'Only your login will use the new number.'],
      ['its own number on the card', { whatsapp: '60160000000' }, 'Hanya log masuk akan guna nombor baharu. Kad anda kekal 016-000 0000.', 'Only your login will use the new number. Your card keeps 016-000 0000.']]) {
      for (const [lang, words, go] of [['ms', ms, 'Nombor WhatsApp'], ['en', en, 'WhatsApp number']]) {
        const { ctx, p, errors } = await open(browser, fakeApi({ me: live(card(over)) }), { lang, width: 320, scheme: lang === 'ms' ? 'light' : 'dark' });
        await p.locator('button.rs-row', { hasText: go }).first().click();
        const box = p.locator('.rs-goes');
        await box.waitFor();
        check(await box.textContent() === words, `${lang}: ${what} (${await box.textContent()})`);
        const low = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, small: Math.min(...[...document.querySelectorAll('.rs-goes, .rs-goes *')].map((e) => parseFloat(getComputedStyle(e).fontSize))), broken: [...document.querySelectorAll('.rs-goes .rs-whole')].filter((e) => e.getClientRects().length > 1).length }));
        check(low.wide <= 0 && low.small >= 13 && !low.broken, `  fits at 320px (${JSON.stringify(low)})`);
        await p.evaluate(axe);
        const bad = await p.evaluate(async () => (await window.axe.run({ runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => v.id + ' ' + v.nodes[0].target));
        check(!bad.length, `  readable for everyone (${bad})`);
        await clean(p, errors, '  number');
        await ctx.close();
      }
    }
  },

  // One thing to do at a time, the most pressing first.
  async next(browser) {
    const at = async (me, how) => open(browser, fakeApi({ me: live(me) }), how);
    const price = { draft: { ...copy(FULL), services: [{ key: 'windows', priceRm: 55 }] } };
    const all = { ...price, rejectReason: 'Harga?', askPrices: true, endsOn: '2027-01-05' };
    for (const [me, title, button] of [
      [all, 'Servis dan harga', 'Betulkan servis dan harga'],
      [{ ...all, rejectReason: null }, 'Perubahan belum dihantar', 'Hantar untuk semakan'],
      [{ askPrices: true, endsOn: '2027-01-05' }, 'Tinggal 12 hari lagi', 'Minta sambung'],
      [{ endsOn: '2026-12-24' }, 'Hari terakhir kad anda', 'Minta sambung'],
      [{ endsOn: '2026-12-22' }, 'Tempoh kad anda telah tamat', 'Minta sambung'],
      [{ endsOn: '2027-01-05', requests: ['continue'], askPrices: true }, 'Harga masih betul?', 'Ya, masih betul'],
      [{ draft: { ...copy(FULL), offer: null }, live: { ...copy(FULL), offer: null } }, 'Tambah tawaran pelajar', 'Tambah tawaran'],
    ]) {
      const { ctx, p } = await at(me);
      check(await step(p) === title && same(await gold(p), [button]), `next step: ${title} (${await step(p)}, ${JSON.stringify(await gold(p))})`);
      await ctx.close();
    }
    const soon = await at({ endsOn: '2027-01-05' });
    check(await row(soon.p, 'Sambung tempoh').count() === 0, 'asking to continue is in one place only');
    await press(soon.p, 'Minta sambung');
    check(await says(soon.p, 'Permintaan dihantar. Kami akan hubungi anda melalui WhatsApp.') && /Diminta/.test(await row(soon.p, 'Sambung tempoh').textContent()), 'asked: it waits in the list');
    await soon.ctx.close();

    const bare = { ...copy(FULL), offer: null, photos: FULL.photos.slice(0, 1) };
    const { ctx, p, errors } = await at({ draft: copy(bare), live: copy(bare) });
    for (const title of ['Tambah foto kedai', 'Ada laman web atau media sosial?', 'Ada laman web?', 'Semuanya kemas']) {
      await press(p, 'Nanti');
      check(await step(p) === title && await focus(p) === title, `"Nanti" goes on to: ${title}`);
    }
    check(same(await gold(p), []), 'nothing to do: no gold button');
    await p.reload(); await p.waitForSelector('.rs-next');
    check(await step(p) === 'Semuanya kemas', 'a tip put off stays away');
    await p.clock.setFixedTime(new Date('2027-01-24T04:30:00Z'));
    await p.reload(); await p.waitForSelector('.rs-next');
    check(await step(p) === 'Tambah tawaran pelajar', 'and comes back after a month');
    await clean(p, errors, 'next step');
    await ctx.close();

    const web = await open(browser, fakeApi({ me: linked() }));
    check(await step(web.p) === 'Ada laman web?', 'a finished card: the badge is offered');
    await press(web.p, 'Ambil lencana');
    await web.p.evaluate(() => { navigator.clipboard.writeText = () => Promise.resolve(); });
    await press(web.p, 'Salin kod');
    await press(web.p, 'Kembali ke halaman kedai');
    check(await web.p.waitForSelector('.rs-next') && await step(web.p) === 'Semuanya kemas', 'and not again once its code was copied');
    await web.ctx.close();
  },

  // docs/specs/shop-links.md: the shop's own website and accounts.
  async 'laman web'(browser) {
    const TXT = {
      ms: { tip: 'Ada laman web atau media sosial?', add: 'Tambah pautan', row: 'Laman web dan media sosial', site: 'Laman web', none: 'Belum ada pautan.', empty: 'Belum diisi', http: 'Alamat mesti bermula dengan https://', box: 'Ini pautan Facebook. Letak di kotak Facebook.', shopee: 'Pautan Shopee dan Lazada tidak diterima di sini.', send: 'Hantar untuk semakan', save: 'Simpan', sent: 'Dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.', wait: 'Menunggu', names: 'Laman web, Facebook, Instagram, Threads, TikTok', gone: 'Pautan sudah dibuang dari kad anda.', off: 'Pautan yang dibuang hilang dari kad serta-merta.', both: 'Pautan yang dibuang hilang serta-merta. Yang baharu kami semak dahulu.', same: 'Tiada apa yang berubah.', undone: 'Perubahan dibatalkan.', totals: /7 laman web dibuka.*12 media sosial dibuka/ },
      en: { tip: 'Have a website or social media?', add: 'Add links', row: 'Website and social media', site: 'Website', none: 'No links yet.', empty: 'Not filled in yet', http: 'The address must start with https://', box: 'This is a Facebook link. Put it in the Facebook box.', shopee: 'Shopee and Lazada links are not accepted here.', send: 'Send for checking', save: 'Save', sent: 'Sent. We will check it and contact you on WhatsApp.', wait: 'Waiting', names: 'Website, Facebook, Instagram, Threads, TikTok', gone: 'The link is off your card.', off: 'A link you remove leaves the card at once.', both: 'A link you remove leaves the card at once. We check the new ones first.', same: 'Nothing changed.', undone: 'Changes cancelled.', totals: /7 website opened.*12 social media opened/ } };
    const look = (p) => p.locator('.rs-look');
    const main = (p) => p.locator('.rs.is-edit > .btn-primary, .is-edit .rs-big').first();
    const wrong = (p) => p.locator('.rs-error:visible').allTextContents();
    for (const [lang, width] of [['ms', 390], ['en', 320]]) {
      const w = TXT[lang];
      const api = fakeApi({ me: live() });
      const { ctx, p, errors } = await open(browser, api, { lang, width });
      check(await step(p) === w.tip && same(await gold(p), [w.add]), `${lang}: a live card without links gets the tip (${await step(p)})`);
      const line = row(p, w.row);
      check(await p.locator('.rs-row').last().locator('b').textContent() === w.row && (await line.textContent()).includes(w.empty), `${lang}: the last row says nothing is filled in (${await line.textContent()})`);
      check(!w.totals.test(await p.textContent('.rs-month')), `${lang}: and no totals for links that are not there`);
      await press(p, w.add);
      check(await h1(p, w.row) && await look(p).textContent().then((x) => x.endsWith(w.none)), `${lang}: its page, with nothing on the card yet`);
      check(same(await p.locator('.is-edit label').allTextContents(), w.names.split(', ')), `${lang}: one box for each`);
      const site = by(p, w.site), ig = by(p, 'Instagram');
      await site.fill('http://kedaicontoh.com.my'); await ig.fill('https://www.facebook.com/kedaicontoh'); await by(p, 'TikTok').fill('shopee.com.my/kedaicontoh');
      await press(p, w.send);
      check(same(await wrong(p), [w.http, w.box, w.shopee]) && !api.writes.length && await site.evaluate((e) => e === document.activeElement), `${lang}: each wrong link is explained in its box, and nothing is sent (${JSON.stringify(await wrong(p))})`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/links-wrong-${lang}.png`, fullPage: true });
      await site.fill('https://www.kedaicontoh.com.my/?utm_source=ig'); await by(p, 'Facebook').fill('https://m.facebook.com/kedaicontoh/'); await ig.fill('@kedai.contoh'); await by(p, 'Threads').fill('https://www.threads.net/@kedai.contoh'); await by(p, 'TikTok').fill('https://www.tiktok.com/@kedaicontoh?lang=en');
      check(same(await wrong(p), []) && same(await look(p).locator('a').evaluateAll((e) => e.map((a) => a.href)), ['https://www.kedaicontoh.com.my/', 'https://www.facebook.com/kedaicontoh', 'https://www.instagram.com/kedai.contoh', 'https://www.threads.com/@kedai.contoh', 'https://www.tiktok.com/@kedaicontoh']) && await look(p).locator('.sl-web').textContent() === 'kedaicontoh.com.my', `${lang}: the line follows what is typed, tidied`);
      check(await look(p).locator('.sl-web').evaluate((a) => getComputedStyle(a).color === getComputedStyle(document.querySelector('.rs h1')).color), `${lang}: in the colour it has on the card`);
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && await p.locator('.rs-look a').evaluateAll((e) => e.every((a) => a.getBoundingClientRect().height >= 44)), `${lang}: it fits at ${width}, 44px links`);
      await p.evaluate(axe);
      const bad = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
      check(!bad.length, `${lang}: axe finds nothing (${bad})`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/links-filled-${lang}.png`, fullPage: true });
      await press(p, w.send);
      check(await says(p, w.sent) && same(api.writes.map((x) => [x.path, x.body]), [['draft', { rev: 7, changes: { links: { website: 'https://www.kedaicontoh.com.my', facebook: 'kedaicontoh', instagram: 'kedai.contoh', threads: 'kedai.contoh', tiktok: 'kedaicontoh' } }, send: true }]]), `${lang}: sent for checking, in the form we keep (${JSON.stringify(api.writes.map((x) => x.body))})`);
      const told = await line.textContent();
      check(!api.me.live.links && told.includes(w.names) && told.includes(w.wait) && await step(p) !== w.tip, `${lang}: the live card has none yet; the row waits (${told})`);
      const box = await line.evaluate((e) => { const r = (x) => x.getBoundingClientRect(); return [r(e.querySelector('.rs-badge')).top >= r(e.querySelector('b')).bottom, r(e.querySelector('b')).width]; });
      check(box[0] && box[1] > 90, `${lang}: "${w.wait}" is under the words on phones (${box})`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/links-home-${lang}.png`, fullPage: true });
      await clean(p, errors, `laman web ${lang}`);
      await ctx.close();
    }

    for (const lang of ['ms', 'en']) {
      const w = TXT[lang];
      const api = fakeApi({ me: linked() });
      const { ctx, p, errors } = await open(browser, api, { lang });
      check(w.totals.test((await p.textContent('.rs-month')).replace(/\s+/g, ' ')), `${lang}: this month has two totals more (${await p.textContent('.rs-small')})`);
      await p.locator('button.rs-face').click();
      check(await p.locator('.rs-full[open] .sl a').count() === 4, `${lang}: the full card has the links`);
      await p.keyboard.press('Escape');
      const go = () => row(p, w.row).click().then(() => h1(p, w.row));
      await go();
      check(await by(p, w.site).inputValue() === 'www.kedaicontoh.com.my' && await by(p, 'Instagram').inputValue() === '@kedai.contoh' && await by(p, 'Facebook').inputValue() === 'facebook.com/kedaicontoh', `${lang}: the boxes open with what is there`);
      await press(p, w.send);
      check(await says(p, w.same) && same(api.me.live.links, LINKS) && !api.me.sentAt, `${lang}: sent unchanged, nothing changes`);
      await go();
      await by(p, 'Instagram').fill('');
      check(await main(p).textContent() === w.save && (await p.textContent('.rs')).includes(w.off), `${lang}: taking a link out is saved, not sent`);
      await press(p, w.save);
      check(await says(p, w.gone) && api.writes.at(-1).body.send === false && !api.me.live.links.instagram && !(await row(p, w.row).textContent()).includes(w.wait), `${lang}: it leaves the card at once, with nothing to wait for`);
      await go();
      await by(p, 'TikTok').fill(''); await by(p, w.site).fill('kedaibaharu.com.my');
      check(await main(p).textContent() === w.send && (await p.textContent('.rs')).includes(w.both), `${lang}: one out and one new: both are explained`);
      await press(p, w.send);
      check(await says(p, w.sent) && same(api.me.live.links, { website: LINKS.website, facebook: 'kedaicontoh' }) && api.me.draft.links.website === 'https://kedaibaharu.com.my' && (await row(p, w.row).textContent()).includes(w.wait), `${lang}: one is off, the new address waits and the old one stays`);
      await go();
      await by(p, w.site).fill('https://www.kedaicontoh.com.my');
      check(await main(p).textContent() === w.save, `${lang}: put back as it was: nothing to check`);
      await press(p, w.save);
      check(await says(p, w.undone) && !api.me.sentAt && !(await row(p, w.row).textContent()).includes(w.wait), `${lang}: and nothing waits any more`);
      api.me.rejectReason = 'Pautan ini bukan kedai anda.'; api.me.draft.links = { ...api.me.draft.links, threads: 'orang.lain' };
      await p.reload(); await p.waitForSelector('.rs-next.is-no');
      check(await step(p) === w.row, `${lang}: a refused link says which part`);
      await p.locator('.rs-next .btn-primary').click(); await h1(p, w.row);
      await press(p, w.send);
      check(await says(p, w.sent) && api.me.sentAt && api.writes.at(-1).body.send === true, `${lang}: the same link can be sent again`);
      await clean(p, errors, `laman web, changes ${lang}`);
      await ctx.close();
    }

    const { ctx, p } = await open(browser, fakeApi({ me: live() }));
    await press(p, 'Nanti');
    check(await step(p) === 'Ada laman web?', '"Nanti" puts the tip off, and the badge is next');
    await p.reload(); await p.waitForSelector('.rs-next');
    check(await step(p) === 'Ada laman web?', 'it stays away');
    await ctx.close();
    const fresh = await open(browser, fakeApi({ me: shop({ draft: copy(FULL) }) }));
    check(!/media sosial/i.test(await fresh.p.textContent('.rs')), 'a new shop is not asked for it');
    await fresh.ctx.close();
  },

  // Everything on these two sits in the middle, whatever the width.
  async middle(browser) {
    for (const width of [390, 1280]) {
      const sent = await open(browser, fakeApi({ me: shop({ draft: copy(FULL), sentAt: '2026-12-24T04:00:00Z' }) }), { width });
      const c = await sent.p.locator('.celebrate').evaluate((n) => { const box = n.getBoundingClientRect(), t = n.querySelector('p').getBoundingClientRect(); return { off: Math.abs((t.left + t.right - box.left - box.right) / 2), gap: n.querySelector('ol').getBoundingClientRect().top - t.bottom }; });
      check(c.off <= 1 && c.gap >= 20, `${width}: the text of the page that waits is in the middle, with room above the steps (${JSON.stringify(c)})`);
      await sent.ctx.close();
      const { ctx, p } = await open(browser, fakeApi({ me: live() }), { width });
      await p.locator('button.rs-face').click();
      const d = await p.locator('.rs-full[open]').evaluate((n) => { const r = n.getBoundingClientRect(); return { x: Math.abs((r.left + r.right - innerWidth) / 2), y: Math.abs((r.top + r.bottom - innerHeight) / 2), edge: Math.min(r.left, r.top) }; });
      check(d.x <= 8 && d.y <= 1 && d.edge >= 10, `${width}: the full card opens in the middle (${JSON.stringify(d)})`);
      await ctx.close();
    }
  },

  // A shop can offer every service on the list.
  async ten(browser) {
    const api = fakeApi({ me: live() });
    const { ctx, p, errors } = await open(browser, api);
    await p.locator('.rs-tile', { hasText: 'Harga' }).click();
    await h1(p, 'Servis dan harga');
    while (await p.getByRole('button', { name: 'Tambah servis', exact: true }).isVisible()) {
      await press(p, 'Tambah servis');
      await p.locator('.rs-chip:visible').first().click();
      await p.locator('.rs-price').last().getByRole('checkbox').check();
    }
    check(await p.locator('.rs-price').count() === 10 && !/6 servis/.test(await p.textContent('.rs')), 'all ten can be added, and nothing speaks of six');
    await p.locator('.rs .btn-primary').click();
    await h1(p, 'Kedai Komputer Contoh');
    check(api.writes.at(-1).body.changes.services.length === 10, 'and are saved');
    await clean(p, errors, 'ten services');
    await ctx.close();
  },

  // The card's face, the full card, the month and the menu.
  async face(browser) {
    const odd = { ...copy(FULL), name: XSS, offer: { ms: 'Diskaun 10%', en: '10% off', code: 'UPTM10' } };
    const { ctx, p, errors } = await open(browser, fakeApi({ me: live({ draft: { ...copy(odd), name: 'Nama Baru' }, live: odd, sentAt: '2026-12-24T04:00:00Z' }) }));
    check(await p.textContent('.rs-front strong') === XSS && await p.textContent('.rs-front .rs-offer') === 'Diskaun 10%', 'the card is the live one, its words shown as text');
    check(/Menunggu/.test(await row(p, 'Nama kedai').textContent()) && !/Menunggu/.test(await p.locator('.rs-tile').allTextContents().then((x) => x.join())), 'a new name waits in the list');
    await p.locator('button.rs-face').click();
    const full = p.locator('.rs-full[open]');
    check(/Tukar skrinIkut sebut harga/.test(await full.textContent()) && /RM50/.test(await full.textContent()) && /Diskaun 10%\. Kod UPTM10/.test(await full.textContent()), 'the full card has every price and the code');
    await p.keyboard.press('Escape');
    check(await p.locator('.rs-full').count() === 0 && await p.evaluate(() => document.activeElement.className) === 'rs-face', 'Escape closes it, back to where it was opened');
    await fromMenu(p, 'English');
    check(await p.textContent('.rs-front .rs-offer') === '10% off' && await p.evaluate(() => !document.querySelector('.rs-menu').open && document.activeElement.tagName) === 'SUMMARY', 'the menu changes the language, and closes');
    await row(p, 'Prices').click();
    await h1(p, 'Services and prices');
    await fromMenu(p, 'Bahasa Melayu');
    check(await p.textContent('.rs h1') === 'Servis dan harga', 'the language can change on an edit page too');
    await by(p, 'Harga Pasang SSD').fill('45');
    await p.locator('.rs-menu summary').click();
    check(await p.locator('.rs-menu button:visible').allTextContents().then((x) => same(x, ['Log keluar'])), 'but not once something is typed');
    await press(p, 'Log keluar');
    check(await p.locator('.rs-ask:visible').count() === 1 && await p.textContent('.rs h1') === 'Servis dan harga', 'and logging out asks first');
    await press(p, 'Keluar');
    await p.waitForSelector('.is-home');
    await clean(p, errors, 'face');
    await ctx.close();

    const none = await open(browser, fakeApi({ me: live({ taps: { thisMonth: { ...TAPS }, lastMonth: { ...TAPS } } }) }));
    check(/Belum ada yang menekan kad anda\./.test(await none.p.textContent('.rs-month')) && await none.p.locator('.rs-totals').count() === 0, 'nobody tapped yet: words, not a row of zeros');
    await none.ctx.close();
    const less = await open(browser, fakeApi({ me: live({ taps: { thisMonth: { ...TAPS, whatsapp: 3 }, lastMonth: { ...TAPS, whatsapp: 9 } } }) }));
    check(await less.p.locator('.is-up').count() === 0 && /3Bulan lalu 9/.test(await less.p.textContent('.rs-totals')), 'fewer than last month: last month is stated, plainly');
    await less.ctx.close();
    const off = await open(browser, fakeApi({ me: live({ draft: { ...copy(FULL), hours: 'Mo-We 10:00-19:00; Th-Su off' }, live: { ...copy(FULL), hours: 'Mo-We 10:00-19:00; Th-Su off' } }) }));
    check(await off.p.getByRole('switch').count() === 0 && /Kedai anda tidak buka pada hari ini\./.test(await off.p.textContent('.rs-today')), 'a day off has no switch');
    await off.ctx.close();
  },

  // A partner without premises: its own words, no directions, no map.
  async noshop(browser) {
    for (const [lang, w] of Object.entries({
      ms: { tag: 'Tiada kedai fizikal', place: 'Sekitar Cheras, Kuala Lumpur', row: 'Kampus dan kawasan', now: 'Cheras, Kuala Lumpur, 2 kampus', name: 'Nama perniagaan', hoursRow: 'Waktu', hours: 'Waktu servis', starts: 'Mula', ways: 'Datang ke tempat pelajar atau jumpa di kampus.', code: 'Pelajar tunjuk kod semasa berjumpa', photos: 'Foto', photo: 'Foto kerja anda', title: 'Anda beri servis hari ini', sw: 'Ada servis hari ini', shut: 'Tiada servis hari ini', sign: 'Cuti' },
      en: { tag: 'No physical shop', place: 'Around Cheras, Kuala Lumpur', row: 'Campuses and area', now: 'Cheras, Kuala Lumpur, 2 campuses', name: 'Business name', hoursRow: 'Hours', hours: 'Service hours', starts: 'Starts', ways: 'Comes to you or meets on campus.', code: 'Students show the code when you meet', photos: 'Photos', photo: 'Photos of your work', title: 'You give service today', sw: 'Service today', shut: 'No service today', sign: 'Day off' },
    })) {
      const api = fakeApi({ me: live({ ...GOES, draft: { ...copy(FULL), photos: copy(FULL.photos.slice(2)) }, live: { ...copy(FULL), photos: copy(FULL.photos.slice(2)) } }) });
      const { ctx, p, errors } = await open(browser, api, { lang });
      const text = () => p.textContent('.rs');
      check((await p.textContent('.rs-front')).includes(w.tag) && (await p.textContent('.rs-front')).includes(w.place) && await p.locator('.rs-far').count() === 0, `${lang}: the card has the label and the area (${await p.textContent('.rs-front')})`);
      check(same(await p.$$eval('.rs-totals dd > b', (e) => e.map((x) => x.textContent)), ['14', '6']), `${lang}: no count of directions nobody can ask for`);
      check(await p.textContent('.rs-today h2') === w.title && (await row(p, w.row).textContent()).includes(w.now) && await row(p, w.name).count() === 1 && (await text()).includes(w.code), `${lang}: its own words (${await p.textContent('.rs-today h2')}, ${await row(p, w.row).textContent()})`);
      check(!/kedai (dibuka|ditutup)|your shop is|shop front|kaunter|null|undefined/i.test(await text()), `${lang}: no shop to open or close`);
      await p.getByRole('switch', { name: w.sw }).click();
      await p.waitForFunction(() => document.querySelector('.rs-switch').getAttribute('aria-checked') === 'false');
      check(await p.textContent('.rs-sign b') === w.sign && await p.textContent('.rs-front .rs-shut') === w.shut && (await p.textContent('.rs-today')).includes(`“${w.shut}”`), `${lang}: a day off reads "${w.shut}"`);
      await p.locator('button.rs-face').click();
      check((await p.textContent('.rs-full')).includes(w.ways), `${lang}: the full card says how`);
      await p.keyboard.press('Escape');
      await row(p, w.hoursRow).click();
      check(await h1(p, w.hours) && await by(p, w.starts).inputValue() === '10:00', `${lang}: service hours`);
      await p.goBack(); await p.waitForSelector('.is-home');
      await row(p, w.photos).click();
      check(await h1(p, w.photo) && same(await p.locator('.rs select').first().locator('option').evaluateAll((e) => e.map((o) => o.value)), ['service', 'laptops', 'parts', 'other']), `${lang}: no shop front or counter to photograph`);
      await p.goBack(); await p.waitForSelector('.is-home');
      await clean(p, errors, `${lang} no shop`);
      await ctx.close();
    }
    // One that closed its shop keeps an old photo's label until it changes it.
    const old = await open(browser, fakeApi({ me: live(GOES) }));
    await row(old.p, 'Foto').click();
    check(same(await old.p.locator('.rs select').first().locator('option').evaluateAll((e) => e.map((o) => o.value)), ['front', 'service', 'laptops', 'parts', 'other']) && await old.p.locator('.rs select').first().inputValue() === 'front', 'an old photo keeps its label');
    await old.ctx.close();
  },

  // Asking to change where it is: another address, no shop any more, or a new one.
  async where(browser) {
    const api = fakeApi({ me: live() });
    const { ctx, p, errors } = await open(browser, api);
    await row(p, 'Alamat').click();
    await h1(p, 'Minta ubah alamat');
    check(await p.locator('.rs [value="shop"]').isChecked() && await by(p, 'Alamat baharu').isVisible() && !await p.locator('.rr-where').isVisible(), 'a shop with an address is asked for the new one');
    await p.locator('.rs [value="none"]').check();
    check(!await by(p, 'Alamat baharu').isVisible() && /Kami semak alamat SSM pada sijil anda/.test(await p.locator('.rr-mind').innerText()) && await by(p, 'Kawasan servis').inputValue() === 'Cheras' && await by(p, 'Negeri').inputValue() === 'Kuala Lumpur', 'no shop any more: how, where, and its area is filled in already');
    await press(p, 'Hantar permintaan');
    check(await says(p, 'Pilih sekurang-kurangnya satu cara.') && await says(p, 'Pilih sekurang-kurangnya satu kampus.') && await p.evaluate(() => document.activeElement.value) === 'visit', 'both are needed, and the first gets the focus');
    await by(p, 'Jumpa di kampus').check();
    await by(p, 'Kampus yang anda boleh sampai').selectOption('uptm');
    await by(p, 'Kawasan servis').fill('Bangi'); await by(p, 'Negeri').selectOption('Selangor');
    await press(p, 'Hantar permintaan');
    await h1(p, 'Kedai Komputer Contoh');
    check(same(api.writes.at(-1).body, { kind: 'address', reach: { ways: ['campus'], campuses: ['uptm'], other: null }, area: 'Bangi, Selangor' }), `asked for once, with no address (${JSON.stringify(api.writes.at(-1).body)})`);
    check(/Diminta/.test(await p.locator('.rs-row', { hasText: 'Alamat' }).textContent()), 'and it waits');
    await clean(p, errors, 'closing the shop');
    await ctx.close();

    const goes = fakeApi({ me: live(GOES) });
    const t = await open(browser, goes);
    await row(t.p, 'Kampus dan kawasan').click();
    await h1(t.p, 'Minta ubah kampus atau kawasan');
    await t.p.locator('.rr-camp button').first().waitFor();
    check(await t.p.locator('.rs [value="none"]').isChecked() && same(await t.p.locator('.rr-camp button').allTextContents(), ['UPTM, Cheras', 'UKM, Bangi']) && await by(t.p, 'Datang ke tempat pelajar').isChecked() && !await t.p.locator('.rr-mind').isVisible(), 'without premises: starts from what is true now');
    await press(t.p, 'Hantar permintaan');
    check(await says(t.p, 'Tiada apa yang berubah.') && goes.writes.length === 0, 'the same again is not sent');
    await t.p.getByRole('button', { name: 'Buang UKM, Bangi' }).click();
    await by(t.p, 'Kampus saya tiada dalam senarai').check();
    check(!/senarai menunggu/.test(await t.p.textContent('.rs')), 'a partner is not told about the waiting list');
    await by(t.p, 'Nama kampus').fill('Kampus Contoh');
    await press(t.p, 'Hantar permintaan');
    await t.p.waitForSelector('.is-home');
    check(same(goes.writes.at(-1).body, { kind: 'address', reach: { ways: ['visit', 'campus'], campuses: ['uptm'], other: 'Kampus Contoh' }, area: 'Cheras, Kuala Lumpur' }), `other campuses are asked for (${JSON.stringify(goes.writes.at(-1).body)})`);
    await clean(t.p, t.errors, 'changing campuses');
    await t.ctx.close();

    const opened = fakeApi({ me: live(GOES) });
    const o = await open(browser, opened, { lang: 'en' });
    await row(o.p, 'Campuses and area').click();
    await o.p.locator('.rs [value="shop"]').check();
    await by(o.p, 'New address').fill('88, Jalan Baharu');
    await press(o.p, 'Mark on the map');
    await o.p.locator('.sp-pick .leaflet-tile-loaded').first().waitFor();
    await o.p.locator('.sp-me').click();
    await o.p.locator('.sp-use:enabled').click();
    await press(o.p, 'Send the request');
    await o.p.waitForSelector('.is-home');
    check(same(opened.writes.at(-1).body, { kind: 'address', address: '88, Jalan Baharu', lat: 3.15, lon: 101.75 }), `it opened a shop: address and pin (${JSON.stringify(opened.writes.at(-1).body)})`);
    await clean(o.p, o.errors, 'opening a shop');
    await o.ctx.close();
  },

  // One time for all days, and the days that differ.
  async hours(browser) {
    const raw = 'Mo-Th 10:00-19:00; Fr 15:00-19:00; Sa 10:00-19:00; Su off';
    const api = fakeApi({ me: live({ draft: { ...copy(FULL), hours: raw }, live: { ...copy(FULL), hours: raw } }) });
    const { ctx, p, errors } = await open(browser, api);
    await row(p, 'Waktu').click();
    await h1(p, 'Waktu buka');
    check(await by(p, 'Buka').inputValue() === '10:00' && await by(p, 'Jumaat, buka').inputValue() === '15:00' && await p.locator('.rs-day').count() === 1, 'the usual time, and Friday on its own');
    await press(p, 'Simpan');
    check(await says(p, 'Disimpan. Pelajar nampak sekarang.') && same(api.writes.at(-1).body, { hours: raw }), `saving it untouched changes nothing (${api.writes.at(-1).body.hours})`);
    await row(p, 'Waktu').click();
    await press(p, 'Buang waktu Jumaat');
    await by(p, 'Tutup').fill('20:00');
    await press(p, 'Ahad');
    await press(p, 'Simpan');
    await says(p, 'Disimpan. Pelajar nampak sekarang.');
    check(same(api.writes.at(-1).body, { hours: 'Mo-Su 10:00-20:00' }), `one change for the whole week (${api.writes.at(-1).body.hours})`);
    await clean(p, errors, 'hours');
    await ctx.close();
  },

  async changes(browser) {
    const api = fakeApi({ me: live() });
    const { ctx, p, errors } = await open(browser, api);
    await row(p, 'Harga').click();
    await h1(p, 'Servis dan harga');
    check(await by(p, 'Ikut sebut harga, Tukar skrin').isChecked() && await by(p, 'Harga Pasang SSD').inputValue() === '40', 'the page opens with what is there now');
    await by(p, 'Harga Pasang SSD').fill('45');
    await p.goBack();
    check(await p.locator('.rs-ask:visible').count() === 1 && await p.textContent('.rs h1') === 'Servis dan harga', "the phone's Back button asks before losing what was typed");
    await press(p, 'Terus mengisi');
    api.fail = 'drop';
    await press(p, 'Hantar untuk semakan');
    check(await says(p, 'Tidak dapat disimpan. Apa yang anda isi masih di sini. Cuba lagi.') && await by(p, 'Harga Pasang SSD').inputValue() === '45', 'no connection: said, and nothing typed is lost');
    await press(p, 'Hantar untuk semakan');
    check(await says(p, 'Dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.') && api.writes.at(-1).body.send === true && api.me.live.services[1].priceRm === 40, 'a price is sent for checking; the live card keeps the old one');
    check(/3 servis, 1 harga berubah/.test(await row(p, 'Harga').textContent()) && /Menunggu/.test(await row(p, 'Harga').textContent()) && !/Menunggu/.test(await row(p, 'Foto').textContent()), 'only the changed part waits');
    await press(p, 'Batalkan perubahan');
    await press(p, 'Ya, batalkan');
    check(await says(p, 'Perubahan dibatalkan.') && same(api.me.draft, api.me.live) && !/Menunggu/.test(await p.textContent('.rs')), 'waiting changes can be cancelled');

    await row(p, 'Tawaran').click();
    await press(p, 'Hantar untuk semakan');
    check(await says(p, 'Tiada apa yang berubah.'), 'sending the same thing says nothing changed');

    await row(p, 'Tawaran').click();
    for (const l of ['Tawaran', 'Tawaran dalam bahasa Inggeris (tidak wajib)', 'Kod']) await by(p, l).fill('');
    await press(p, 'Hantar untuk semakan');
    await h1(p, 'Kedai Komputer Contoh');
    check(api.writes.at(-1).body.changes.offer === null && api.writes.at(-1).body.send && /Tiada tawaran/.test(await p.textContent('.rs')), 'a live shop can take its offer off, after the check');
    api.me.draft = copy(api.me.live); api.me.sentAt = null;

    api.me.rejectReason = `Harga nampak tersilap. ${XSS}`; api.me.draft.services[1].priceRm = 450;
    await p.reload(); await p.waitForSelector('.rs-next.is-no');
    check(/Ditolak/.test(await p.textContent('.rs-next.is-no')) && (await p.textContent('.rs-next.is-no')).includes(XSS) && await p.locator('.rs .btn-primary:visible').textContent() === 'Betulkan servis dan harga', 'a rejection gives the reason, as text, and one way to fix it');
    await press(p, 'Betulkan servis dan harga');
    check(await by(p, 'Harga Pasang SSD').inputValue() === '450', 'what the shop typed is still there');
    api.me.rev++;
    await press(p, 'Hantar untuk semakan');
    check(await says(p, 'Halaman ini telah berubah di tempat lain, jadi kami muatkan semula. Semak dan cuba lagi.'), 'a change made elsewhere is not overwritten');
    api.signedIn = false;
    await row(p, 'Nama kedai').click();
    await by(p, 'Nama kedai').fill('Kedai Baru');
    await press(p, 'Hantar untuk semakan');
    check(await h1(p, 'Log masuk rakan') && await says(p, 'Sila log masuk semula.'), 'a login that ran out asks to log in again');
    await clean(p, errors, 'changes');
    await ctx.close();
  },

  async photos(browser) {
    const api = fakeApi({ me: live() });
    const { ctx, p, errors } = await open(browser, api);
    await row(p, 'Foto').click();
    await h1(p, 'Foto kedai');
    check(await p.locator('.rs-photo img').count() === 3 && await p.locator('.rs-cover').count() === 1, 'the photos, with the main one marked');
    await press(p, 'Tukar foto utama');
    check(await p.locator('.rs-drop').count() === 0 && await p.locator('.rs-pick').count() === 2, 'choosing the main photo is its own step');
    await press(p, 'Jadikan Ruang servis foto utama');
    check(await p.locator('.rs-photo img').first().getAttribute('alt') === 'Ruang servis', 'the chosen photo comes first');
    await press(p, 'Buang foto Kaunter');
    check(await p.waitForSelector('.rs-undo:not([hidden])').then(() => p.textContent('.rs-undo')) === 'Foto Kaunter dibuang.Kembalikan' && await focus(p) === 'Kembalikan', 'a removed photo can be put back');
    await press(p, 'Kembalikan');
    check(await p.locator('.rs-photo img').count() === 3, 'and is');
    await p.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await image(p, 800, 600) });
    await p.waitForFunction(() => document.querySelectorAll('.rs-photo img').length === 4);
    const w = api.writes.slice(-2);
    check(w[0].path === 'draft' && w[0].body.send === false && w[0].body.changes.photos[0].label === 'service' && w[1].path === 'photos?label=laptops', 'adding one keeps the new order');
    await p.locator('.rs-photos select').nth(3).selectOption('parts');
    await press(p, 'Hantar untuk semakan');
    check(await says(p, 'Dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.') && same(api.me.draft.photos.map((x) => x.label), ['service', 'front', 'counter', 'parts']) && api.me.live.photos.length === 3, `sent in the order on screen (${JSON.stringify(api.me.draft.photos.map((x) => x.label))})`);
    await clean(p, errors, 'photos');
    await ctx.close();
  },

  // The SSM certificate of a new shop: the fifth step, sent as one picture.
  async 'sijil baru'(browser) {
    const api = fakeApi({ me: shop({ draft: copy(FULL), certificate: cert('none') }) });
    const { ctx, p, errors } = await open(browser, api);
    const library = []; p.on('request', (r) => { if (/pdfjs/.test(r.url())) library.push(r.url()); });
    const li = p.locator('.rs-steps li').nth(4);
    check(/4 daripada 5 siap\. Kad anda belum dilihat pelajar\./.test(await p.textContent('.rs')) && same(await gold(p), ['Sambung: Sijil SSM']) && await li.textContent() === '5Sijil SSMGambar atau PDF. Pelajar tidak nampak sijil ini.Isi', `a fifth step (${await li.textContent()})`);
    check(await p.locator('.rs-steps li').last().locator('.rs-nb').textContent() === '+', 'the offer stays last, as a choice');
    await p.locator('.rs .btn-primary').click();
    await h1(p, 'Sijil SSM');
    check(same(await gold(p), []) && same(await p.$$eval('.sm-eg li b', (e) => e.map((x) => x.textContent)), ['Nama perniagaan', 'Nombor pendaftaran', 'Tarikh luput', 'Alamat perniagaan']) && await p.locator('.sm-pic[role=img]').getAttribute('aria-label') === 'Contoh sijil dengan empat bahagian bertanda' && /CONTOH/.test(await p.textContent('.sm-pic')), 'an example first, with what we need to see; nothing to send yet');
    check(/Jangan hantar “Maklumat Perniagaan”/.test(await p.textContent('.sm-only')) && /Sdn\. Bhd\. atau PLT\?/.test(await p.textContent('.sm-co')) && /Fail dipadam sebaik sahaja kami selesai semak/.test(await p.textContent('.sm-keep')) && /sebelum kadnya dipaparkan/.test(await p.textContent('.rs')), 'which document not to send, and what happens to the file');
    const file = p.locator('.rs input[type=file]');
    const no = async (f, text, what) => { await file.setInputFiles(f); check(await says(p, text) && same(await gold(p), []) && await p.locator('.sm-drop').isEnabled(), what); };
    await no({ name: 'sijil.docx', mimeType: 'application/msword', buffer: Buffer.from('x') }, 'Pilih fail JPG, PNG, WebP atau PDF.', 'another kind of file is named');
    const big = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sijil-')), 'besar.jpg'); fs.writeFileSync(big, Buffer.alloc(10 * 1024 * 1024 + 1)); // from disk: slow to send to the browser as text
    await no(big, 'Fail ini lebih besar daripada 10 MB. Ambil gambar biasa atau pilih PDF yang lebih kecil.', 'over 10 MB is stopped here');
    fs.rmSync(path.dirname(big), { recursive: true });
    await no({ name: 'rosak.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture') }, 'Gambar ini tidak dapat dibaca. Ambil semula gambar sijil itu.', 'a picture that can\'t be read says so');
    await file.setInputFiles({ name: `${XSS.replace('/', '')}.png`, mimeType: 'image/png', buffer: await image(p, 1800, 2400) });
    await p.locator('.sm-file:visible').waitFor();
    check(same(await gold(p), ['Hantar sijil']) && await p.textContent('.sm-fn b') === `${XSS}.png` && await p.textContent('.sm-fn small') === 'Gambar' && await p.locator('.sm-thumb img').getAttribute('src').then((x) => x.startsWith('data:image/jpeg')) && !await p.locator('.sm-drop').isVisible(), 'a picture is ready to send: its name as text, and what it looks like');
    check(await focus(p) === 'Tukar' && await p.textContent('.sm-yours .rs-error') === '', 'the focus is on changing it, and the old error is gone');
    await file.setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
    check(await says(p, 'Pilih fail JPG, PNG, WebP atau PDF.') && await p.textContent('.sm-fn b') === `${XSS}.png` && same(await gold(p), ['Hantar sijil']), 'a wrong second choice leaves the first');
    check(!library.length, `no PDF was chosen: its reader is not downloaded (${library})`);
    await press(p, 'Kembali ke halaman kedai');
    check(await p.locator('.rs-ask:visible').count() === 1, 'leaving without sending asks first');
    await press(p, 'Terus mengisi');
    api.fail = 'drop';
    await press(p, 'Hantar sijil');
    check(await says(p, 'Sijil belum dihantar. Semak internet anda, kemudian cuba lagi.') && same(await gold(p), ['Hantar sijil']) && await p.locator('.rs .btn-primary').isEnabled(), 'no connection: said, and the file is still there');
    api.fail = [503, { detail: 'photos not available' }];
    await press(p, 'Hantar sijil');
    check(await says(p, 'Sijil tidak dapat dihantar sekarang. Cuba lagi nanti.'), 'our side down: not called a photo');
    api.fail = [422, { detail: 'not a photo' }];
    await press(p, 'Hantar sijil');
    check(await says(p, 'Gambar ini tidak dapat dibaca. Ambil semula gambar sijil itu.'), 'refused as a picture: said');
    await press(p, 'Hantar sijil');
    check(await says(p, 'Sijil dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.') && /5 daripada 5 siap/.test(await p.textContent('.rs')), 'sent, and counted before we have checked it');
    const up = api.writes.at(-1);
    const seen = await picture(p, up.bytes);
    check(up.path === 'certificate' && up.type === 'image/jpeg' && up.header === '1' && seen.w === 1500 && seen.h === 2000, `one JPEG, 2,000 pixels on the long side (${up.path}, ${up.type}, ${seen.w} x ${seen.h})`);
    check(/is-done/.test(await li.getAttribute('class')) && /is-new/.test(await li.getAttribute('class')) && /Dihantar, sedang disemak/.test(await li.textContent()) && same(await gold(p), ['Hantar untuk semakan']), 'the step is done, and the page can be sent');
    await p.locator('.rs .btn-primary').click();
    await p.waitForSelector('.celebrate');
    check(await p.textContent('.celebrate h2') === 'Halaman dan sijil anda sedang disemak' && same(await gold(p), []), 'the last page names both');
    await press(p, 'Lihat atau ubah apa yang dihantar');
    await li.locator('button').click();
    await h1(p, 'Sijil SSM');
    check(/Sijil anda sudah kami terima/.test(await p.textContent('.rs')) && /Sedang disemak/.test(await p.textContent('.rs')) && await p.textContent('.sm-fn b') === `${XSS}.png` && same(await gold(p), []) && await p.locator('.sm-eg').count() === 0, 'a certificate that waits says so');
    await press(p, 'Tukar fail');
    check(await p.locator('.sm-drop').isVisible() && await p.locator('.sm-eg').count() === 1, 'and can be changed until then');
    await p.goBack(); await p.waitForSelector('.is-home');
    await p.reload(); await p.waitForSelector('.celebrate');
    await press(p, 'Lihat atau ubah apa yang dihantar');
    await li.locator('button').click();
    check(await h1(p, 'Sijil SSM') && await p.locator('.sm-file').count() === 0, 'loaded again: no name, because we never send the file back');
    await clean(p, errors, 'new shop certificate');
    await ctx.close();
  },

  // A PDF becomes one picture in the browser, under the site's own CSP.
  async 'sijil pdf'(browser) {
    const maker = await browser.newPage();
    const pdf = async (n) => { await maker.setContent(Array.from({ length: n }, (_, i) => `<h1 style="break-before:${i ? 'page' : 'auto'};font:700 60px serif">CERTIFICATE ${i + 1}</h1><p style="font:30px serif">${'REGISTRATION NO. 202601012345 '.repeat(12)}</p>`).join('')); return maker.pdf({ format: 'A4' }); };
    const [one, two, three] = [await pdf(1), await pdf(2), await pdf(3)];
    await maker.close();
    const api = fakeApi({ me: live({ certificate: cert('none') }) });
    const { ctx, p, errors } = await open(browser, api);
    const choose = (buffer, name = 'sijil.pdf', mimeType = 'application/pdf') => p.locator('.rs input[type=file]').setInputFiles({ name, mimeType, buffer });
    const send = async (buffer, ...how) => {
      await row(p, 'Sijil SSM').click();
      if (await p.getByRole('button', { name: 'Tukar fail', exact: true }).count()) await press(p, 'Tukar fail');
      await choose(buffer, ...how);
      await p.locator('.sm-file:visible').waitFor({ timeout: 20000 });
      const kind = await p.textContent('.sm-fn small');
      await press(p, 'Hantar sijil');
      await p.waitForSelector('.is-home');
      return { kind, ...await picture(p, api.writes.at(-1).bytes), type: api.writes.at(-1).type };
    };
    const a = await send(one);
    check(a.kind === 'Fail PDF' && a.type === 'image/jpeg' && a.w === 1414 && a.h === 2000 && a.top > 0.01, `a PDF is sent as a picture, 2,000 pixels high, with its words (${JSON.stringify(a)})`);
    const b = await send(two, 'sijil', ''); // some phones give no type and no ending
    check(b.kind === 'Fail PDF' && b.w === 1414 && b.h === 4000 && b.top > 0.01 && b.bottom > 0.01, `two pages go under each other (${JSON.stringify(b)})`);
    await row(p, 'Sijil SSM').click();
    await press(p, 'Tukar fail');
    const sent = api.writes.length;
    for (const [f, text, what] of [
      [three, 'PDF ini ada lebih 2 halaman. Hantar sijil sahaja, bukan Maklumat Perniagaan.', 'three pages is not a certificate'],
      [Buffer.from('%PDF-1.7 broken'), 'PDF ini tidak dapat dibuka. Ambil gambar sijil itu dan hantar gambarnya.', 'a broken PDF: send a picture instead']]) {
      await choose(f);
      await p.waitForFunction((t) => document.querySelector('.sm-yours .rs-error').textContent === t, text, { timeout: 20000 }).catch(() => {});
      check(await says(p, text) && same(await gold(p), []) && await p.locator('.sm-drop').isEnabled(), what);
    }
    const blank = await (async () => { const m = await browser.newPage(); await m.setContent('<p>&nbsp;</p>'); const x = await m.pdf({ format: 'A4' }); await m.close(); return x; })();
    await choose(blank);
    check(await says(p, 'PDF ini tidak dapat dibuka. Ambil gambar sijil itu dan hantar gambarnya.') && api.writes.length === sent, 'a page that comes out empty is not sent');
    await clean(p, errors.filter((e) => !/^Warning/.test(e)), 'certificate as PDF');
    await ctx.close();

    const off = await open(browser, fakeApi({ me: live({ certificate: cert('none') }) }), { lang: 'en' });
    await off.ctx.route(/pdfjs/, (r) => r.abort());
    await row(off.p, 'SSM certificate').click();
    await off.p.locator('.rs input[type=file]').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: one });
    check(await says(off.p, "This PDF can't be opened. Take a picture of the certificate and send that."), 'an old phone or a lost connection: send a picture');
    await off.ctx.close();
  },

  // A live shop: one reminder at the top, gone while a file waits.
  async 'sijil hidup'(browser) {
    const all = {
      ms: { row: 'Sijil SSM', up: 'Muat naik', cards: [
        [cert('none'), 'Perlu dibuat', 'Muat naik sijil SSM anda', 'Kami kini semak sijil setiap kedai rakan. Kad anda kekal dipaparkan.', 'Muat naik sijil', 'Belum disemak'],
        [cert('asked'), 'Perlu dibuat', 'Hantar sijil SSM terkini', 'Kami perlu semak semula sijil anda. Kad anda kekal dipaparkan.', 'Muat naik sijil', 'Perlu disemak semula'],
        [cert('soon'), 'Tinggal 30 hari', 'Sijil SSM luput pada 23 Januari 2027', 'Perbaharui di SSM, kemudian muat naik sijil baharu di sini.', 'Muat naik sijil baharu', 'Sah hingga 23 Januari 2027'],
        [cert('expired'), 'Sudah luput', 'Sijil SSM luput pada 24 Disember 2026', 'Kad anda masih dipaparkan. Kami mungkin turunkannya jika sijil baharu belum diterima.', 'Muat naik sijil baharu', 'Luput pada 24 Disember 2026'],
        [refused('ic'), 'Belum lulus', 'Sijil SSM perlu dihantar semula', 'Fail itu menunjukkan nombor IC. Hantar helaian sijil sahaja.Fail tadi sudah kami padam.', 'Muat naik semula', 'Fail itu menunjukkan nombor IC. Hantar helaian sijil sahaja.'],
        [refused('unchecked', 'soon'), 'Belum lulus', 'Sijil SSM perlu dihantar semula', 'Fail tadi sudah dipadam kerana belum disemak dalam 30 hari. Sila hantar semula.', 'Muat naik semula', 'Fail tadi sudah dipadam kerana belum disemak dalam 30 hari. Sila hantar semula.']],
      calm: [[cert('valid'), 'Sah hingga 31 Disember 2027', 'Kemas kini'], [cert('valid', { expiresOn: null }), 'Disahkan pada 2 Januari 2026', 'Kemas kini'], [cert('expired', { state: 'waiting' }), 'Sedang disemak', 'Lihat'], [refused('blurry', 'valid'), 'Gambar kabur. Ambil semula di tempat terang, dengan seluruh sijil dalam gambar.', 'Muat naik']] },
      en: { row: 'SSM certificate', up: 'Upload', cards: [
        [cert('none'), 'To do', 'Upload your SSM certificate', 'We now check the certificate of every partner shop. Your card stays up.', 'Upload certificate', 'Not checked yet'],
        [cert('asked'), 'To do', 'Send your latest SSM certificate', 'We need to check it again. Your card stays up.', 'Upload certificate', 'Needs another check'],
        [cert('soon', { expiresOn: '2026-12-25' }), '1 day left', 'Your SSM certificate expires on 25 December 2026', 'Renew it with SSM, then upload the new certificate here.', 'Upload new certificate', 'Valid until 25 December 2026'],
        [cert('expired'), 'Expired', 'Your SSM certificate expired on 24 December 2026', 'Your card is still up. We may take it down if we do not get a new certificate.', 'Upload new certificate', 'Expired on 24 December 2026'],
        [refused('mismatch', 'expired'), 'Not approved', 'Please send your SSM certificate again', "The name or number does not match your shop's details.We have deleted the last file.", 'Upload again', "The name or number does not match your shop's details."]],
      calm: [[cert('valid'), 'Valid until 31 December 2027', 'Update'], [cert('none', { state: 'waiting' }), 'Being checked', 'See'], [refused('other', 'valid'), 'That file is not an SSM registration certificate. See the example on the upload page.', 'Upload']] }
    };
    for (const [lang, w] of Object.entries(all)) {
      for (const [k, tag, title, text, button, small] of w.cards) {
        const { ctx, p, errors } = await open(browser, fakeApi({ me: live({ certificate: k }) }), { lang });
        const card = p.locator('.rs-grid > .rs-ssm');
        const said = [await card.locator('.rs-badge').textContent(), await card.locator('h2').textContent(), (await card.locator('p').allTextContents()).join(''), await gold(p)];
        check(same(said, [tag, title, text, [button]]) && await p.locator('.rs-next').count() === 0 && await card.locator('.rs-mascot img').count() === 1 && await card.evaluate((e) => e === e.parentNode.firstElementChild), `${lang} ${k.state} ${k.due}: one card on top, one gold button (${JSON.stringify(said)})`);
        check(await row(p, w.row).textContent() === `${w.row}${small}${w.up}` && !/Nanti|Later/.test(await card.textContent()), `${lang} ${k.state} ${k.due}: the row says the same, and it can't be put off (${await row(p, w.row).textContent()})`);
        await clean(p, errors, `${lang} ${k.state} ${k.due}`);
        await ctx.close();
      }
      for (const [k, small, go] of w.calm) {
        const { ctx, p } = await open(browser, fakeApi({ me: live({ certificate: k }) }), { lang });
        check(await p.locator('.rs-ssm').count() === 0 && await p.locator('.rs-next').count() === 1 && await row(p, w.row).textContent() === `${w.row}${small}${go}`, `${lang} ${k.state} ${k.due}: only the row (${await row(p, w.row).textContent()})`);
        await ctx.close();
      }
    }

    // Something else has to be done as well: it stays, without a second gold button.
    const price = { draft: { ...copy(FULL), services: [{ key: 'windows', priceRm: 55 }] } };
    for (const [me, title, button] of [[{ ...price, rejectReason: 'Harga?' }, 'Servis dan harga', 'Betulkan servis dan harga'], [price, 'Perubahan belum dihantar', 'Hantar untuk semakan'], [{ endsOn: '2027-01-05' }, 'Tinggal 12 hari lagi', 'Minta sambung'], [{ askPrices: true }, 'Harga masih betul?', 'Ya, masih betul']]) {
      const { ctx, p } = await open(browser, fakeApi({ me: live({ ...me, certificate: cert('expired') }) }));
      check(await step(p) === title && await p.getByRole('button', { name: button, exact: true }).isVisible() && same(await gold(p), ['Muat naik sijil baharu']), `with a reminder: "${title}" can still be done (${JSON.stringify(await gold(p))})`);
      await ctx.close();
    }

    const api = fakeApi({ me: live({ certificate: refused('blurry', 'expired') }) });
    const { ctx, p, errors } = await open(browser, api);
    await press(p, 'Muat naik semula');
    await h1(p, 'Sijil SSM');
    check(/Belum lulus.*Gambar kabur\./.test(await p.textContent('.rs-card.is-no')) && await p.locator('.sm-eg').count() === 1, 'the reason is on the upload page too');
    await p.locator('.rs input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: await image(p, 800, 1000) });
    await press(p, 'Hantar sijil');
    check(await says(p, 'Sijil dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.') && await p.locator('.rs-ssm').count() === 0 && /Sedang disemak/.test(await row(p, 'Sijil SSM').textContent()), 'sent: the reminder goes away');
    const small = await picture(p, api.writes.at(-1).bytes);
    check(small.w === 800 && small.h === 1000, 'a small picture is not made larger');
    api.me.certificate = cert('valid');
    await p.reload(); await p.waitForSelector('.is-home');
    await row(p, 'Sijil SSM').click();
    check(await h1(p, 'Sijil SSM') && /Kad anda kekal dipaparkan sementara kami semak/.test(await p.textContent('.rs')) && await p.locator('.sm-drop').isVisible(), 'a new certificate can be sent at any time');
    await clean(p, errors, 'live shop certificate');
    await ctx.close();

    const over = await open(browser, fakeApi({ me: live({ state: 'ended', canEdit: false, live: null, endedOn: '2026-12-01', certificate: cert('expired') }) }));
    check(!/SSM/.test(await over.p.textContent('.rs')), 'an ended shop is not asked');
    await over.ctx.close();
  },

  // A new shop whose certificate was refused, before and after sending its page.
  async 'sijil ditolak'(browser) {
    const api = fakeApi({ me: shop({ draft: copy(FULL), certificate: refused('expired') }) });
    const { ctx, p, errors } = await open(browser, api);
    const li = p.locator('.rs-steps li').nth(4);
    check(/Sijil SSM perlu dihantar semula.*Belum lulus.*Sijil itu sudah luput\. Perbaharui di SSM, kemudian hantar sijil baharu\./.test(await p.textContent('.rs-card.is-no')) && same(await gold(p), ['Muat naik semula']) && /is-back/.test(await li.getAttribute('class')) && /4 daripada 5 siap/.test(await p.textContent('.rs')), 'refused: the step opens again, with the reason');
    await p.locator('.rs .btn-primary').click();
    check(await h1(p, 'Sijil SSM') && await p.locator('.rs-card.is-no').count() === 1, 'and leads to the upload');
    await clean(p, errors, 'refused certificate');
    await ctx.close();
    for (const [k, title, button] of [[refused('blurry'), 'Sijil SSM perlu dihantar semula', 'Muat naik semula'], [cert('none'), 'Muat naik sijil SSM anda', 'Muat naik sijil'], [cert('expired'), 'Sijil SSM luput pada 24 Disember 2026', 'Muat naik sijil baharu']]) {
      const s = await open(browser, fakeApi({ me: shop({ draft: copy(FULL), sentAt: '2026-12-24T04:00:00Z', certificate: k }) }));
      check(await s.p.locator('.rs-card h2').first().textContent() === title && same(await gold(s.p), [button]) && await s.p.locator('.celebrate').count() === 1 && !/masih dipaparkan|kekal dipaparkan/.test(await s.p.textContent('.rs')), `page sent, certificate ${k.state}: what is missing comes first (${JSON.stringify(await gold(s.p))})`);
      await press(s.p, button);
      check(await h1(s.p, 'Sijil SSM'), 'and opens the upload');
      await s.ctx.close();
    }
    const fine = await open(browser, fakeApi({ me: shop({ draft: copy(FULL), sentAt: '2026-12-24T04:00:00Z', certificate: cert('valid') }) }));
    check(await fine.p.textContent('.celebrate h2') === 'Halaman anda sedang disemak' && same(await gold(fine.p), []), 'a checked certificate: only the page is being checked');
    await press(fine.p, 'Lihat atau ubah apa yang dihantar');
    check(/Disahkan, sah hingga 31 Disember 2027/.test(await fine.p.locator('.rs-steps li').nth(4).textContent()), 'and the step has its date');
    await fine.ctx.close();
    // Another tab: the API still says no, in the words of this page.
    const late = fakeApi({ me: shop({ draft: copy(FULL), certificate: cert('valid') }) });
    const t = await open(browser, late);
    late.me.certificate = refused('mismatch');
    await press(t.p, 'Hantar untuk semakan');
    check(await says(t.p, 'Sambung: Sijil SSM') && same(await gold(t.p), ['Muat naik semula']), 'refused meanwhile: the page is not sent, and says what is left');
    await t.ctx.close();
  },

  async rest(browser) {
    const over = fakeApi({ me: live({ state: 'ended', canEdit: false, live: null, endedOn: '2026-12-01' }) });
    const a = await open(browser, over);
    check(/Kerjasama telah tamat/.test(await a.p.textContent('.rs')) && await a.p.locator('.rs-row').count() === 0 && await a.p.locator('.rs-totals').count() === 1, 'an ended shop can look, not change');
    await press(a.p, 'Minta sambung');
    check(await says(a.p, 'Permintaan dihantar. Kami akan hubungi anda melalui WhatsApp.'), 'and can ask to continue');
    await a.ctx.close();

    const down = fakeApi({ me: live(), fail: [500, {}] });
    const b = await open(browser, down);
    check(await b.p.textContent('.rs h1') === 'Halaman tidak dapat dimuatkan', 'a failed load says so');
    await press(b.p, 'Cuba lagi');
    check(await h1(b.p, 'Kedai Komputer Contoh'), 'and can be tried again');
    await fromMenu(b.p, 'English');
    check(await b.p.evaluate(() => document.documentElement.lang) === 'en' && /Change your card/.test(await b.p.textContent('.rs')) && /Free until 24 March 2027/.test(await b.p.textContent('.rs')), 'the page also speaks English');
    await b.p.reload(); await b.p.waitForSelector('.is-home');
    check(/Change your card/.test(await b.p.textContent('.rs')), 'and remembers it');
    await b.ctx.close();

    const c = await open(browser, fakeApi({ me: live() }), { reduce: false });
    const live1 = c.p.waitForSelector('.rs-mascot.is-live').then(() => true, () => false); // once its picture is here
    const loops = await c.p.evaluate(() => document.getAnimations().filter((x) => x.effect.getComputedTiming().iterations === Infinity).length);
    check(loops === 0 && await c.p.waitForFunction(() => window.__moved.some((name) => /^rs-/.test(name))).then(() => true, () => false), 'things move, once');
    await c.p.clock.runFor(2000);
    check(await c.p.textContent('.rs-totals dd > b') === '14', 'the totals count up to the right number');
    // Its pictures come without eyes: the player draws them (they were missing here until 2026-12-28).
    const pal = () => c.p.$eval('.rs-mascot canvas', (e) => {
      const px = e.getContext('2d').getImageData(0, 0, e.width, e.height).data;
      let eyes = 0;
      for (let y = Math.round(e.height * 0.4); y < e.height * 0.54; y++) for (let x = Math.round(e.width * 0.3); x < e.width * 0.75; x++) if (px[(y * e.width + x) * 4] < 40 && px[(y * e.width + x) * 4 + 3] > 200) eyes++;
      return { eyes: eyes / e.width / e.height, look: e.toDataURL() };
    });
    check(await live1, 'the mascot moves');
    // It blinks every 2.9 s, at a moment that depends on when its picture came: wait for open eyes.
    const awake = async () => { let now = await pal(); for (let i = 0; i < 10 && now.eyes <= 0.002; i++) { await c.p.clock.runFor(100); now = await pal(); } return now; };
    const one = await awake(); await c.p.clock.runFor(500);
    const two = await awake();
    check(one.look !== two.look && one.eyes > 0.002 && two.eyes > 0.002, `with its eyes (${one.eyes.toFixed(4)}, ${two.eyes.toFixed(4)})`);
    await c.p.clock.runFor(13000);
    const rest = await pal(); await c.p.clock.runFor(600);
    check(rest.look === (await pal()).look, 'once, then stands still');
    await c.p.getByRole('switch').click();
    await c.p.waitForFunction(() => document.querySelector('.rs-sign b').textContent === 'Tutup');
    await c.p.clock.runFor(200);
    check(await c.p.textContent('.rs-totals dd > b') === '14' && await c.p.locator('.rs-mascot.is-live').count() === 0, 'closing today does not start it all again');
    await c.ctx.close();
    const d = await open(browser, fakeApi({ me: live() }));
    check(await d.p.evaluate(() => document.getAnimations().filter((x) => /^rs-/.test(x.animationName || '')).length) === 0, 'reduced motion: nothing moves');
    await d.ctx.close();
  },
};

const pages = {
  masuk: [{ me: live(), signedIn: false }],
  pautan: [{ me: shop(), signedIn: false }, { hash: '#' + CODE }],
  baru: [{ me: shop({ draft: { ...copy(EMPTY), hours: FULL.hours } }) }],
  disemak: [{ me: shop({ draft: copy(FULL), sentAt: '2026-12-24T04:00:00Z' }) }],
  pautansosial: [{ me: linked({ sentAt: '2026-12-24T04:00:00Z', draft: { ...copy(FULL), links: { ...LINKS, threads: 'kedai.contoh' } } }) }],
  biasa: [{ me: live({ sentAt: '2026-12-24T04:00:00Z', draft: { ...copy(FULL), services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: 45 }] } }) }],
  tanya: [{ me: live({ askPrices: true, closedToday: true }) }],
  ditolak: [{ me: live({ rejectReason: 'Harga pasang SSD RM450 nampak tersilap. Boleh semak semula?', draft: { ...copy(FULL), services: [{ key: 'ssd', priceRm: 450 }] } }) }],
  kosong: [{ me: live({ draft: { ...copy(FULL), offer: null, photos: FULL.photos.slice(0, 1) }, live: { ...copy(FULL), offer: null, photos: FULL.photos.slice(0, 1) }, taps: { thisMonth: { ...TAPS }, lastMonth: { ...TAPS } }, endsOn: '2027-01-05' }) }],
  tiadakedai: [{ me: live({ ...GOES, closedToday: true }) }],
  sijilstep: [{ me: shop({ draft: copy(FULL), certificate: cert('none') }) }],
  sijilsemula: [{ me: shop({ draft: copy(FULL), certificate: refused('blurry') }) }],
  sijildisemak: [{ me: shop({ draft: copy(FULL), sentAt: '2026-12-24T04:00:00Z', certificate: refused('mismatch') }) }],
  sijilbelum: [{ me: live({ certificate: cert('none') }) }],
  sijilluput: [{ me: live({ askPrices: true, certificate: cert('expired') }) }],
  sijiltolak: [{ me: live({ certificate: refused('blurry', 'soon') }) }],
  sijilsah: [{ me: live({ certificate: refused('unchecked', 'valid') }) }],
  tamat: [{ me: live({ state: 'ended', canEdit: false, live: null, endedOn: '2026-12-01' }) }],
};
const EDIT = { harga: 'Harga', foto: 'Foto', tawaran: 'Tawaran', waktu: 'Waktu', alamat: 'Alamat', nombor: 'Nombor WhatsApp', lencana: 'Lencana laman web', pautan: 'Laman web dan media sosial' };
for (const [width, scheme, lang] of [[320, 'light', 'ms'], [390, 'dark', 'ms'], [320, 'dark', 'en'], [1280, 'light', 'ms']]) {
  parts[`look ${width} ${scheme} ${lang}`] = async (browser) => {
    const look = async (p, name) => {
      const s = await p.evaluate(() => {
        const shown = (e) => e.getClientRects().length > 0 && !e.closest('.sr-only');
        const small = [...document.querySelectorAll('.rs button, .rs select, .rs input:not([type=checkbox]):not([type=file]):not([type=radio]), .rs .rr-pick, .rs-bar button, .rs-bar summary')].filter(shown).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => (e.textContent || e.className).trim().slice(0, 30));
        const wrapped = [...document.querySelectorAll('.rs .btn-primary, .rs .btn-secondary, .rs-link')].filter(shown).filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].filter((x) => x.width > 1).map((x) => Math.round(x.bottom / 12))).size > 2 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent);
        const past = (e, inner) => { const a = e.getBoundingClientRect(); const b = inner.getBoundingClientRect(); return b.width > 0 && (b.right > a.right + 1 || b.bottom > a.bottom + 1 || b.top < a.top - 1); };
        const cut = [...document.querySelectorAll('.rs-box:not(.is-face), .rs-ticket')].filter(shown).filter((e) => [...e.querySelectorAll('*')].some((i) => !i.closest('.sr-only') && past(e, i))).map((e) => e.textContent.slice(0, 30));
        return { cut, small, wrapped, wide: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth, gold: [...document.querySelectorAll('.rs .btn-primary')].filter(shown).length, marks: /[—·]/.test(document.querySelector('.rs').innerText) };
      });
      check(s.wide <= 0 && !s.cut.length && !s.small.length && !s.wrapped.length && s.gold <= 1 && !s.marks, `${width} ${scheme} ${lang} ${name}: fits, taps are 44px, one gold button (${JSON.stringify(s)})`);
      await p.evaluate(axe);
      const bad = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + (n.any[0]?.message || '')).slice(0, 2)}`)));
      check(!bad.length, `${width} ${scheme} ${lang} ${name}: axe (${bad.join(' | ')})`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/${width}-${scheme}-${lang}-${name}.png`, fullPage: true });
    };
    for (const [name, [state, how]] of Object.entries(pages)) {
      const { ctx, p } = await open(browser, fakeApi(copy(state)), { width, scheme, lang, ...how });
      await look(p, name);
      await ctx.close();
    }
    // The upload page: empty, refused, with a file, and one that waits.
    for (const [name, k] of [['sijil', cert('none')], ['sijil-semula', refused('blurry')], ['sijil-tunggu', cert('none', { state: 'waiting' })]]) {
      const { ctx, p } = await open(browser, fakeApi({ me: live({ certificate: k }) }), { width, scheme, lang });
      await row(p, lang === 'en' ? 'SSM certificate' : 'Sijil SSM').click();
      await p.waitForSelector('.is-edit');
      await look(p, name);
      if (name === 'sijil') {
        await p.locator('.rs input[type=file]').setInputFiles({ name: 'sijil-kedai-yang-namanya-sangat-panjang-sekali-2026-12-24.png', mimeType: 'image/png', buffer: await image(p, 900, 1200) });
        await p.locator('.sm-file:visible').waitFor();
        await look(p, 'sijil-fail');
      }
      await ctx.close();
    }
    if (lang === 'en') return;
    const { ctx, p } = await open(browser, fakeApi({ me: live() }), { width, scheme, lang });
    for (const [name, part] of Object.entries(EDIT)) {
      await row(p, part).click();
      await p.waitForSelector('.is-edit');
      await look(p, name);
      if (name === 'alamat') { await p.locator('.rs [value="none"]').check(); await by(p, 'Kampus yang anda boleh sampai').selectOption('uptm'); await by(p, 'Kampus saya tiada dalam senarai').check(); await look(p, 'kampus'); await p.locator('.rs [value="shop"]').check(); await press(p, 'Kembali ke halaman kedai'); await press(p, 'Keluar'); } else await p.goBack();
      await p.waitForSelector('.is-home');
    }
    await ctx.close();
  };
}

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  await Promise.all(Object.entries(parts).filter(([name]) => !only || name.includes(only)).map(([name, run]) =>
    run(browser).catch((e) => check(false, `${name} stopped: ${e.message.split('\n').slice(0, 4).join(' ')}`))));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
