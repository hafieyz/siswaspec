// The bell on a partner shop's own page, /rakan (docs/specs/shop-bell.md). The
// words of every notice are checked in scripts/rakan-notices.test.mjs. Here:
// when it rings, what opening it does, and where each notice leads.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS; // a folder: save a picture of every list
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (x) => structuredClone(x);

const XSS = '<img src=x onerror=window.__pwned=1>';
const NOW = Date.parse('2026-12-24T04:30:00Z');
const CARD = { name: 'Kedai Komputer Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00; Su off', phone: '60391000000', whatsapp: '60123456789', services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: 40 }], pricesOn: '2026-12-01',
  offer: { ms: '10% diskaun', en: null, code: 'SISWA10' }, photos: ['a', 'b', 'c'].map((c, i) => ({ id: c.repeat(32), label: ['front', 'counter', 'service'][i] })) };
const shop = (over) => ({ state: 'live', canEdit: true, rev: 7, draft: copy(CARD), live: copy(CARD), sentAt: null, rejectReason: null, askPrices: false, closedToday: false, closedFrom: null, closedTo: null, closedUntil: null, plan: 'trial', endsOn: '2027-06-24',
  certificate: { state: 'valid', due: 'valid', reason: null, checkedOn: '2026-01-02', expiresOn: '2027-12-31' }, address: '12, Jalan Contoh, 56100 Cheras', lat: 3.1, lon: 101.7, reach: null, loginPhone: '60123456789', requests: [], card: { id: 'rk-1' }, missing: [], photoUrls: {},
  taps: { thisMonth: { open: 1, code: 0, whatsapp: 0, directions: 0, phone: 0 }, lastMonth: { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0 } }, ...over });
const setup = (over) => shop({ state: 'draft', live: null, endsOn: null, card: null, ...over });
const over = () => shop({ state: 'ended', canEdit: false, live: null, card: null, endedOn: '2026-12-01', endsOn: null });
let last = 0;
const notice = (kind, facts = {}, seen = false, hours = 2) => ({ id: ++last, kind, at: new Date(NOW - hours * 3600000).toISOString().replace('.000', ''), seen, ...facts });
const message = (title, text, more = {}, seen = false) => notice('message', { ms: { title, text }, en: null, go: null, ...more }, seen);

function fakeApi(more = {}) {
  const api = { me: shop(), notices: [], signedIn: true, looks: 0, seen: [], down: null, hold: null, calls: [], ...more };
  api.handle = async (route) => {
    const p = new URL(route.request().url()).pathname.replace('/rakan-api/', '');
    const body = route.request().method() === 'POST' ? route.request().postDataJSON() : null;
    const json = (status, data) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) });
    api.calls.push(p);
    if (p === 'login') { api.signedIn = true; if (api.next) Object.assign(api, api.next); return json(200, { status: 'ok' }); }
    if (p === 'notices') {
      api.looks++;
      const answer = copy(api.notices), { down, signedIn } = api;
      if (api.hold) await api.hold;
      return down ? json(down, {}) : signedIn ? json(200, { notices: answer }) : json(401, { detail: 'not signed in' });
    }
    if (p === 'notices/seen') {
      if (api.lost) return route.abort();
      api.seen.push(body.ids);
      for (const n of api.notices) if (body.ids.includes(n.id)) n.seen = true;
      return route.fulfill({ status: 204 });
    }
    if (!api.signedIn) return json(401, { detail: 'not signed in' });
    if (p === 'me') return json(200, api.me);
    if (p === 'logout') { api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (p === 'hours') { api.me.draft.hours = api.me.live.hours = body.hours; api.me.rev++; return json(200, { status: 'saved' }); }
    return json(404, {});
  };
  return api;
}
async function open(browser, api, { width = 390, scheme = 'light', reduce = true, lang, ready = '.rb:not([hidden])' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.route('**/rakan-api/**', api.handle);
  await ctx.route(/\/rakan\.html$/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|404|503)|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => {
    window.__csp = []; window.__moved = [];
    // What a notice led to. Its outline goes after 1.8 s, so it is noted here.
    new MutationObserver((all) => { for (const m of all) if (m.target.matches('.rb-point')) window.__led = m.target; }).observe(document, { subtree: true, attributeFilter: ['class'] });
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
    document.addEventListener('animationstart', (e) => window.__moved.push(e.animationName), true);
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.away = (v) => { hidden = v; document.dispatchEvent(new Event('visibilitychange')); };
    // Questions to the API that the page has not finished with. One is done
    // after everything that waited for its answer has run (settled).
    window.__asked = 0;
    const ask = window.fetch;
    window.fetch = async (url, how) => {
      if (!String(url).startsWith('/rakan-api/')) return ask(url, how);
      const done = () => { const c = new MessageChannel(); c.port1.onmessage = () => { window.__asked--; c.port1.close(); }; c.port2.postMessage(0); };
      window.__asked++;
      try {
        const r = await ask(url, how);
        if (r.status === 204) { done(); return r; }
        const read = r.json.bind(r);
        r.json = () => read().finally(done);
        return r;
      } catch (e) { done(); throw e; }
    };
  });
  if (lang) await p.addInitScript((l) => localStorage.setItem('siswaSpecs_rakanLang', l), lang);
  await p.clock.install({ time: new Date(NOW) });
  await p.goto(SITE + '/rakan.html', { timeout: 30000 });
  await p.waitForSelector('.rs:not(.is-waiting) h1');
  if (ready) await p.waitForSelector(ready);
  await settled(p);
  return { ctx, p, errors };
}
const bell = (p) => p.locator('.rb-bell');
const list = (p) => p.locator('#rb-panel');
const count = (p) => p.evaluate(() => { const c = document.querySelector('.rb-count'); return c.hidden ? null : c.textContent; });
const label = (p) => bell(p).getAttribute('aria-label');
const names = (p) => p.$$eval('#rb-panel strong', (els) => els.map((e) => e.textContent));
const heads = (p) => p.$$eval('#rb-panel h3', (els) => els.map((e) => e.textContent));
const ledTo = (p, to) => until(p, (s) => window.__led && window.__led === document.querySelector(s), to);
const until = (p, fn, arg) => p.waitForFunction(fn, arg).then(() => true, () => false);
const h1 = (p, text) => until(p, (t) => document.querySelector('.rs h1')?.textContent === t, text);
const shows = (p, text) => until(p, (t) => { const c = document.querySelector('.rb-count'); return (c.hidden ? null : c.textContent) === t; }, text);
// Nothing is on its way. It does not depend on how busy the machine is.
const settled = (p) => p.waitForFunction(() => window.__asked === 0, null, { timeout: 30000 });
// Two minutes go by, and what they ask of the API is answered.
async function later(p, api) {
  await settled(p);
  const were = api.looks;
  await p.clock.runFor(121000);
  await settled(p);
  return api.looks - were;
}
const clean = async (p, errors, what) => { const bad = await p.evaluate(() => [window.__csp, window.__pwned]); check(!errors.length && !bad[0].length && !bad[1], `${what}: no errors, no CSP violations (${JSON.stringify([errors, bad])})`); };

const parts = {
  async 'open and read'(browser) {
    const api = fakeApi({ notices: [message('Cuti akhir tahun', 'Pilih tarikh.', { go: 'closing' }), notice('approved', { parts: ['photos'] }), notice('changed', {}, true, 30)] });
    const { ctx, p, errors } = await open(browser, api);
    check(await count(p) === '2' && await label(p) === 'Notis, 2 baharu' && await bell(p).getAttribute('aria-expanded') === 'false', 'two of three are new, and the bell says so');
    check(await p.evaluate(() => document.querySelector('.rb').nextElementSibling.id === 'rs-menu'), 'the bell is beside Menu');
    await bell(p).click();
    check(same(await heads(p), ['Baharu', 'Sebelum ini']) && same(await names(p), ['Cuti akhir tahun', 'Perubahan anda diluluskan', 'Kami kemas kini kad anda']), `the new ones come first (${JSON.stringify([await heads(p), await names(p)])})`);
    check(await list(p).locator('.nt-dot').count() === 2 && await list(p).locator('.nt-from').textContent() === 'Daripada SiswaSpecs', 'the new ones have a red dot, and our message says who it is from');
    check(await count(p) === null && await label(p) === 'Notis' && await bell(p).getAttribute('aria-expanded') === 'true', 'opening clears the number');
    await p.waitForTimeout(50);
    check(same(api.seen, [[1, 2].map((i) => api.notices[i - 1].id)]), `only what was new is marked (${JSON.stringify(api.seen)})`);
    await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.id) === 'rb-panel', 'the Tab key goes into the list');
    await p.keyboard.press('Escape');
    check(await list(p).isHidden() && await p.evaluate(() => document.activeElement.className) === 'rb-bell', 'Escape closes it and goes back to the bell');
    await bell(p).click();
    check(same(await heads(p), ['Sebelum ini']) && await list(p).locator('.nt-dot').count() === 0 && api.seen.length === 1, 'the second time nothing is new');
    await p.locator('.rs-menu summary').click();
    check(await list(p).isHidden() && await p.locator('#rs-menu').getAttribute('open') !== null, 'Menu closes the list');
    await bell(p).click();
    check(await list(p).isVisible() && await p.locator('#rs-menu').getAttribute('open') === null, 'and the bell closes Menu');
    await p.mouse.click(195, 830);
    check(await list(p).isHidden(), 'a tap beside the list closes it');
    await bell(p).focus();
    await p.keyboard.press('Enter');
    for (let i = 0; i < 6; i++) await p.keyboard.press('Tab');
    check(await list(p).isHidden(), 'leaving with the Tab key closes it, so it never covers what has the focus');
    await clean(p, errors, 'open and read');
    await ctx.close();
  },

  async rings(browser) {
    const moved = (p) => p.evaluate(() => window.__moved.filter((n) => n === 'rb-swing').length);
    const api = fakeApi({ notices: [notice('changed')] });
    const { ctx, p } = await open(browser, api, { reduce: false });
    check(await until(p, () => window.__moved.includes('rb-swing') && window.__moved.includes('rb-pop')), 'something new: the bell swings and the number pops in');
    await later(p, api);
    check(await moved(p) === 1, 'two minutes later, nothing new: it stays still');
    api.notices.unshift(notice('hidden'));
    await later(p, api);
    await until(p, () => window.__moved.filter((n) => n === 'rb-swing').length > 1); // it starts with the next frame
    check(await moved(p) === 2 && await count(p) === '2', `another notice: it rings again (${await moved(p)}, ${await count(p)})`);
    check(await p.textContent('.rb [role=status]') === 'Notis, 2 baharu', 'and a screen reader is told');
    await p.locator('.rs-tile').first().click();
    await p.waitForSelector('.is-edit');
    check(await bell(p).isVisible() && await moved(p) === 2, 'it is there while a part is being changed, and does not ring for that');
    await ctx.close();
    const calm = await open(browser, fakeApi({ notices: [notice('changed')] }));
    await calm.p.waitForTimeout(300);
    check(!(await calm.p.evaluate(() => window.__moved)).some((n) => n.startsWith('rb-')) && await count(calm.p) === '1', 'reduced motion: only the number');
    await calm.ctx.close();
    const read = await open(browser, fakeApi({ notices: [notice('changed', {}, true)] }), { reduce: false });
    await read.p.waitForTimeout(300);
    check(await moved(read.p) === 0 && await count(read.p) === null, 'everything read: no ringing, no number');
    await read.ctx.close();
  },

  async 'while it is open'(browser) {
    const api = fakeApi({ notices: [notice('approved', { parts: ['photos'] }), notice('changed', {}, true)] });
    const { ctx, p, errors } = await open(browser, api);
    await bell(p).click();
    await list(p).locator('li button').nth(1).focus();
    const mine = await p.evaluate(() => document.activeElement.textContent);
    api.notices.unshift(message('Hai', XSS));
    await later(p, api);
    check(same((await names(p)).slice(0, 2), ['Hai', 'Perubahan anda diluluskan']) && await list(p).locator('.nt-dot').count() === 2 && await count(p) === null, 'one that arrives while the list is open comes on top with a dot, without a number');
    check(api.notices[0].seen && await p.textContent('.rb [role=status]') === 'Ada notis baharu.', 'it counts as read, and a screen reader is told');
    check(await p.evaluate(() => document.activeElement.textContent) === mine, 'the focus stays where it was');
    check(await list(p).locator('.nt-body').first().textContent() === XSS && await list(p).locator('img[src=x]').count() === 0, 'a message is text, never HTML');
    api.notices.shift();
    await later(p, api);
    check(same(await names(p), ['Perubahan anda diluluskan', 'Kami kemas kini kad anda']), 'a message we deleted is gone at the next look');
    await clean(p, errors, 'while it is open');
    await ctx.close();
  },

  async looks(browser) {
    const api = fakeApi({ notices: [notice('changed')] });
    const { ctx, p } = await open(browser, api);
    check(api.looks === 1 && await later(p, api) === 1, 'it looks when the page opens, and every two minutes');
    await p.evaluate(() => window.away(true));
    check(await later(p, api) === 0 && await later(p, api) === 0, 'not while the page is out of view');
    api.notices.unshift(notice('hidden'));
    await p.evaluate(() => window.away(false));
    check(await shows(p, '2'), 'and at once when the shop comes back');
    check(await later(p, api) === 1, 'then every two minutes again');
    for (const n of api.notices) n.seen = true; // opened on another phone
    await later(p, api);
    check(await count(p) === null, 'read on another phone: the number goes here too');
    // The answer to "read" is lost on the way.
    api.notices.unshift(notice('live'));
    await later(p, api);
    api.lost = true;
    await bell(p).click();
    await p.keyboard.press('Escape');
    await settled(p);
    api.lost = false;
    await later(p, api);
    check(await count(p) === null && api.notices[0].seen, 'if marking it as read failed, it is tried again and nothing rings');
    await ctx.close();
  },

  async 'no answer'(browser) {
    for (const down of [503, 404]) {
      const api = fakeApi({ notices: [notice('changed')], down });
      const { ctx, p, errors } = await open(browser, api, { ready: '.is-shop' });
      await p.waitForTimeout(100);
      const box = await p.evaluate(() => { const a = document.querySelector('#rs-menu summary').getBoundingClientRect(); return innerWidth - a.right; });
      check(await p.locator('.rb').isHidden() && await p.locator('.rs-menu').isVisible() && box >= 12, `${down}: no bell, and the page works as before (${box})`);
      api.down = null;
      await later(p, api);
      check(await bell(p).isVisible() && await count(p) === '1', `${down}: it is there at the next look`);
      api.down = 503;
      await later(p, api);
      check(await bell(p).isVisible() && await count(p) === '1', `${down}: once it is there, one failed look does not take it away`);
      await clean(p, errors, `no answer ${down}`);
      await ctx.close();
    }
    const api = fakeApi({ notices: [notice('changed')] });
    const { ctx, p } = await open(browser, api);
    api.signedIn = false;
    await later(p, api);
    check(await later(p, api) === 0 && await h1(p, CARD.name), 'the login has ended: it stops looking, and does not send the shop away');
    await ctx.close();
  },

  // Another shop's notices must never show.
  async 'two shops'(browser) {
    let free;
    const api = fakeApi({ notices: [message('Untuk kedai A', 'x')] });
    const { ctx, p } = await open(browser, api);
    await bell(p).click();
    await p.keyboard.press('Escape');
    api.hold = new Promise((r) => { free = r; }); // a look that is answered too late
    await p.clock.runFor(121000);
    await p.waitForTimeout(100);
    api.next = { me: shop({ draft: { ...copy(CARD), name: 'Kedai B' }, live: { ...copy(CARD), name: 'Kedai B' } }), notices: [message('Untuk kedai B', 'y')], hold: null };
    await p.locator('.rs-menu summary').click();
    await p.locator('.rs-menu').getByRole('button', { name: 'Log keluar' }).click();
    check(await h1(p, 'Log masuk rakan') && await p.locator('.rb').isHidden(), 'logging out takes the bell away');
    const were = api.looks;
    await p.clock.runFor(121000);
    check(api.looks === were, 'and nobody looks from the login page');
    await p.getByLabel('Nombor telefon').fill('012-222 2222');
    await p.getByLabel('Kata laluan', { exact: true }).fill('laptop-merah-9');
    await p.getByRole('button', { name: 'Log masuk', exact: true }).click();
    await h1(p, 'Kedai B');
    await shows(p, '1');
    free();
    await p.waitForTimeout(150);
    await bell(p).click();
    check(same(await names(p), ['Untuk kedai B']), `the next shop sees its own list only (${JSON.stringify(await names(p))})`);
    await ctx.close();
  },

  async 'where it leads'(browser) {
    const go = async (p, name) => { await bell(p).click(); await list(p).getByRole('button', { name }).click(); };
    const lead = [['closing', 'Pilih tarikh tutup', 'Tarikh tutup'], ['hours', 'Ubah waktu buka', 'Waktu buka'], ['photos', 'Tukar foto', 'Foto kedai'], ['services', 'Kemas kini harga', 'Servis dan harga'], ['offer', 'Ubah tawaran', 'Tawaran pelajar'], ['certificate', 'Muat naik sijil', 'Sijil SSM']];
    const api = fakeApi({ notices: [notice('changed', {}, true), notice('rejected', { parts: ['name'], reason: 'X', first: false }, true), ...lead.map(([to]) => message(`Mesej ${to}`, 'x', { go: to }, true))] });
    const { ctx, p, errors } = await open(browser, api);
    for (const [to, name, title] of [...lead, ['name', 'Tukar nama', 'Nama kedai']]) {
      await go(p, new RegExp(name));
      check(await h1(p, title) && await list(p).isHidden(), `${to}: opens "${title}"`);
    }
    await p.locator('.rs input').first().fill('Nama lain');
    await go(p, /Pilih tarikh tutup/);
    check(await p.locator('.rs-ask').isVisible() && await p.locator('.rs input').first().inputValue() === 'Nama lain', 'something typed: it asks first');
    await p.getByRole('button', { name: 'Terus mengisi' }).click();
    await p.locator('.rs input').first().fill(CARD.name);
    await p.goBack();
    await p.locator('.rs-ask').getByRole('button', { name: 'Keluar' }).click();
    check(await h1(p, CARD.name), 'leaving goes back to the shop page in one step');
    await go(p, /Lihat kad/);
    check(await ledTo(p, '.is-face') && await p.locator('.is-face').evaluate((e) => e.matches(':focus')), 'the card is brought into view, outlined and has the focus');
    check(await p.locator('.is-face').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'and it is on the screen');
    await p.clock.runFor(2500);
    check(await p.locator('.rb-point').count() === 0, 'the outline goes again');
    await p.locator('.rs-tile').first().click();
    await p.waitForSelector('.is-edit');
    await go(p, /Lihat kad/);
    check(await ledTo(p, '.is-face'), 'also from another part of the page');
    await clean(p, errors, 'where it leads');
    await ctx.close();
    for (const [name, me, n, button, spot] of [
      ['30 days left', shop({ endsOn: '2027-01-20' }), notice('ending', { on: '2027-01-20' }, true), /Sambung tempoh/, '.rs-next'],
      ['two parts refused', shop({ rejectReason: 'Kabur', draft: { ...copy(CARD), name: 'Baharu', offer: null } }), notice('rejected', { parts: ['name', 'offer'], reason: 'Kabur', first: false }, true), /Betulkan/, '.rs-next.is-no'],
      ['a new page refused', setup({ rejectReason: 'Kabur' }), notice('rejected', { parts: [], reason: 'Kabur', first: true }, true), /Betulkan/, '.rs-card.is-no']
    ]) {
      const { ctx, p } = await open(browser, fakeApi({ me, notices: [n] }));
      await go(p, button);
      check(await ledTo(p, spot), `${name}: leads to what to do`);
      await ctx.close();
    }
  },

  // A button that would lead nowhere is left out.
  async 'no way there'(browser) {
    const all = () => [notice('live', {}, true), notice('ending', { on: '2027-01-20' }, true), notice('certAsk', {}, true), notice('rejected', { parts: ['photos', 'offer'], reason: 'X', first: false }, true), notice('rejected', { parts: ['photos'], reason: 'X', first: false }, true), message('a', 'b', { go: 'closing' }, true), message('c', 'd', { go: 'hours' }, true)];
    for (const [name, me, want] of [
      ['live', shop(), ['Lihat kad', 'Muat naik sijil', 'Tukar foto', 'Pilih tarikh tutup', 'Ubah waktu buka']],
      ['asked to continue', shop({ endsOn: '2027-01-20', requests: ['continue'] }), ['Lihat kad', 'Muat naik sijil', 'Tukar foto', 'Pilih tarikh tutup', 'Ubah waktu buka']],
      ['no certificate asked', shop({ certificate: null }), ['Lihat kad', 'Tukar foto', 'Pilih tarikh tutup', 'Ubah waktu buka']],
      ['being set up', setup(), ['Muat naik sijil', 'Tukar foto', 'Ubah waktu buka']],
      ['ended', over(), []]
    ]) {
      const { ctx, p } = await open(browser, fakeApi({ me, notices: all() }));
      await bell(p).click();
      const got = await list(p).locator('.nt-go').allTextContents();
      check(same(got, want) && await list(p).locator('li button').count() === want.length, `${name}: ${want.length} buttons (${got})`);
      await ctx.close();
    }
  },

  // The page was opened before the notice: what it leads to must be new too.
  async 'an old page'(browser) {
    const api = fakeApi({ me: setup({ sentAt: '2026-12-24T01:00:00Z' }) });
    const { ctx, p } = await open(browser, api);
    api.me = shop({ rev: 9 });
    api.notices = [notice('live')];
    await later(p, api);
    await p.waitForTimeout(100);
    check(await p.locator('.is-face').count() === 0 && await count(p) === '1', 'the page itself does not change under the shop');
    await bell(p).click();
    await list(p).getByRole('button', { name: /Lihat kad/ }).click();
    check(await ledTo(p, '.is-face'), 'the card that just went live can be opened from its notice');
    await ctx.close();
  },

  async empty(browser) {
    for (const [lang, title, text, name] of [['ms', 'Belum ada notis', 'Kami beritahu anda di sini apabila perubahan disemak atau ada tarikh penting.', 'Notis'], ['en', 'No notices yet', 'We tell you here when your changes are checked or a date is near.', 'Notices']]) {
      const { ctx, p } = await open(browser, fakeApi(), { lang });
      await bell(p).click();
      check(await label(p) === name && await list(p).locator('h3').textContent() === title && await list(p).locator('.rb-none p').textContent() === text && await list(p).locator('.rs-mascot').isVisible(), `${lang}: nothing yet, with the mascot`);
      await ctx.close();
    }
  },

  async 'both languages'(browser) {
    const api = fakeApi({ notices: [message('Cuti', 'Pilih tarikh.', { en: { title: 'Holiday', text: 'Choose dates.' }, go: 'closing' }), message('Hai', 'Apa khabar.'), notice('certNo', { reason: 'blurry' })] });
    const { ctx, p } = await open(browser, api);
    await p.locator('.rs-menu summary').click();
    await p.locator('.rs-menu').getByRole('button', { name: 'English' }).click();
    check(await label(p) === 'Notices, 3 new', 'the bell follows the language');
    await bell(p).click();
    check(same(await names(p), ['Holiday', 'Hai', 'SSM certificate not accepted yet']) && same(await p.$$eval('#rb-panel strong', (els) => els.map((e) => e.lang)), ['en', 'ms', '']), 'our message comes in English when it has it, and is marked as Malay when not');
    check(await list(p).locator('.nt-body').nth(2).textContent() === 'The picture is blurry. Take it again in good light, with the whole certificate in the picture.', 'a refused certificate has the reason of the upload page');
    await ctx.close();
  }
};

// Every kind at once, in the sizes and colours people have.
const long = 'Kedai anda boleh letak tarikh tutup untuk cuti sekolah.\n\nPelajar nampak tarikh itu pada kad, jadi mereka tidak datang ke kedai yang tutup. '.repeat(2).slice(0, 300);
const every = () => [message('Tajuk yang panjang sekali supaya kita nampak dua baris di sini', long, { go: 'closing' }), notice('rejected', { parts: ['services'], reason: 'Harga tukar skrin nampak terlalu rendah.', first: false }), notice('certSoon', { on: '2027-01-24' }, true), notice('approved', { parts: ['name', 'photos', 'services', 'offer'] }, true), notice('changed', {}, true), notice('hidden', {}, true), notice('address', { reach: false, value: '12-1, Jalan Contoh Panjang 5/6, Taman Contoh, 56100 Cheras, Kuala Lumpur' }, true), notice('ending', { on: '2027-01-24' }, true)];
for (const [width, scheme, lang] of [[320, 'light', 'ms'], [360, 'dark', 'en'], [390, 'dark', 'ms'], [1280, 'light', 'en'], [1280, 'dark', 'ms']]) {
  parts[`look ${width} ${scheme} ${lang}`] = async (browser) => {
    for (const [name, notices] of [['full', every()], ['many', Array.from({ length: 12 }, () => notice('changed'))], ['empty', []]]) {
      const { ctx, p } = await open(browser, fakeApi({ notices }), { width, scheme, lang });
      const closed = await p.evaluate(() => {
        const [b, m, l] = ['.rb-bell', '#rs-menu summary', '.rs-bar .logo'].map((s) => document.querySelector(s).getBoundingClientRect());
        return { size: [b.width, b.height], apart: Math.round(m.left - b.right), logo: b.left > l.right, inside: m.right <= innerWidth, wide: document.documentElement.scrollWidth - innerWidth };
      });
      check(same(closed.size, [44, 44]) && closed.apart >= 6 && closed.apart <= 16 && closed.logo && closed.inside && closed.wide <= 0, `${width} ${scheme} ${lang} ${name}: the bell fits beside Menu (${JSON.stringify(closed)})`);
      if (name === 'many') check(await count(p) === '9+' && /12/.test(await label(p)), `${width}: twelve new ones are "9+", and a screen reader hears 12`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/bell-${width}-${scheme}-${lang}-${name}-closed.png`, clip: { x: 0, y: 0, width, height: 120 } });
      await bell(p).click();
      const s = await p.evaluate(() => {
        const box = document.getElementById('rb-panel'), r = box.getBoundingClientRect();
        const past = [...box.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return !e.closest('.sr-only') && q.width && (q.right > r.right + 1 || q.left < r.left - 1); }).map((e) => e.className);
        const small = [...box.querySelectorAll('*')].filter((e) => !e.closest('.sr-only') && [...e.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className);
        return { x: [Math.round(r.left), Math.round(innerWidth - r.right)], high: r.bottom <= innerHeight, taps: [...box.querySelectorAll('button')].every((b) => b.getBoundingClientRect().height >= 44), past, small, wide: document.documentElement.scrollWidth - innerWidth, marks: /[—·]/.test(box.textContent) };
      });
      check(s.x.every((n) => n >= 8) && (width > 640 || same(s.x, [12, 12])) && s.high && s.taps && !s.past.length && !s.small.length && s.wide <= 0 && !s.marks, `${width} ${scheme} ${lang} ${name}: the list fits, taps are 44px (${JSON.stringify(s)})`);
      await p.evaluate(axe);
      const bad = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }).then((r) => r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + (n.any[0]?.message || '')).slice(0, 2)}`)));
      check(!bad.length, `${width} ${scheme} ${lang} ${name}: axe (${bad.join(' | ')})`);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/bell-${width}-${scheme}-${lang}-${name}.png` });
      await ctx.close();
    }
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
