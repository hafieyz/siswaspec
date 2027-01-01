// Admin page, our messages to partner shops (docs/specs/shop-bell.md): one shop
// or every live one, the preview, sending, failing, sending again, deleting.
// Every /admin-api call is faked, in the API's shapes.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const OVERVIEW = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8')).healthy.body;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const XSS = '<img src=x onerror=window.__pwned=1>';
const TAPS = { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0 };
const CARD = { name: 'Laptop Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00; Su off', phone: '60391234567', whatsapp: '60123456789', services: [{ key: 'windows', priceRm: 50 }], pricesOn: '2026-12-20', offer: null, photos: [] };
const shop = (id, name, state, extra) => ({ id, shopId: null, state, rev: 1, contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', address: '12, Jalan Contoh', lat: 3.13, lon: 101.74, notes: '', agreedOn: '2026-12-20', ssmCheckedOn: '2026-12-21', addressCheckedOn: '2026-12-21', plan: 'trial', amountRm: null, paidOn: null, startsOn: state === 'draft' ? null : '2026-12-01', endsOn: state === 'draft' ? null : '2027-03-01', endedOn: state === 'ended' ? '2026-12-20' : null, draft: { ...CARD, name }, live: state === 'live' ? { ...CARD, name } : null, hasPassword: true, rejectReason: null, sentAt: null, closedUntil: null, taps: { thisMonth: { ...TAPS }, lastMonth: { ...TAPS } }, changed: false, missing: [], photoUrls: {}, ...extra });
const SHOPS = () => [shop('rk-1', 'Laptop Contoh', 'live'), shop('rk-2', 'Komputer Contoh', 'live'), shop('rk-3', 'Kedai Baharu Contoh', 'draft'), shop('rk-4', 'Kedai Lama Contoh', 'ended')];
const message = (id, extra) => ({ id: id.repeat(32), to: null, at: '2026-12-17T03:00:00Z', ms: { title: 'Tawaran semester baharu', text: 'Tambah tawaran pelajar sebelum semester bermula.' }, en: null, go: 'offer', sentTo: 12, readBy: 8, readAt: '2026-12-18T03:00:00Z', ...extra });

function fakeApi(over = {}) {
  const api = { signedIn: false, writes: [], fail: null, partners: SHOPS(), messages: [], looks: 0, log: 0, ...over };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname.replace('/admin-api/', '');
    if (p === 'login') { api.signedIn = true; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, {});
    if (p === 'session') return json(route, 200, { expiresAt: '2026-12-24T10:00:00Z' });
    if (p === 'log') { api.log++; return json(route, 200, []); }
    if (p === 'photos') return json(route, 200, { waiting: [], approved: [] });
    if (p === 'overview') return json(route, 200, { ...OVERVIEW, rakan: { waiting: 0, changes: 0, requests: 0, endingSoon: 0, priceChecks: 0 } });
    if (p === 'partners') return json(route, 200, api.partners);
    if (p === 'applications') return json(route, 200, { waiting: [], rejected: [] });
    if (p === 'aid') return json(route, 200, { aids: [], waiting: [], lastSeen: null });
    if (p === 'posts' || p === 'requests') return json(route, 200, []);
    const post = req.method() === 'POST';
    if (p === 'messages' && !post) { api.looks++; if (api.hidden) { api.hidden = false; return json(route, 500, {}); } return json(route, 200, api.messages); }
    if (!post || !p.startsWith('messages')) return json(route, 404, {});
    const body = req.postDataJSON();
    api.writes.push({ path: p, body, admin: req.headers()['x-admin'] });
    if (api.hold) await api.hold;
    const fail = api.fail; api.fail = null;
    if (fail && fail !== 'lost') return fail === 'offline' ? route.abort() : json(route, ...fail);
    const [, id, action] = p.split('/');
    if (action === 'delete') {
      if (!api.messages.some((m) => m.id === id)) return json(route, 404, { detail: 'not found' });
      api.messages = api.messages.filter((m) => m.id !== id);
      return json(route, 200, { deleted: true });
    }
    let made = api.messages.find((m) => m.id === body.id);
    if (!made) api.messages.unshift(made = { ...body, at: '2026-12-24T04:30:00Z', sentTo: body.to ? 1 : api.partners.filter((x) => x.state === 'live').length, readBy: 0, readAt: null });
    return fail === 'lost' ? route.abort() : json(route, 201, made);
  };
  return api;
}

async function open(browser, api, { width = 1280, scheme = 'light', reduce = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route('**/data/shops.json', (r) => r.fulfill({ contentType: 'application/json', body: '{"shops":[]}' }));
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|404|409|422|500|503)|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.clock.install({ time: new Date('2026-12-24T04:30:00Z') });
  await p.goto(SITE + '/admin.html#shops', { timeout: 30000 });
  await p.fill('#password', 'not-the-real-password');
  await p.fill('#code', '123456');
  await p.click('button.primary');
  await p.waitForFunction(() => document.querySelector('#rakan .rk-body'));
  return { ctx, p, errors };
}
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const by = (where, label) => where.getByLabel(label, { exact: true });
const shown = (p, text) => p.getByText(text, { exact: true }).locator('visible=true').first().waitFor().then(() => true, () => false);
const says = (p, text) => p.waitForFunction((t) => document.querySelector('#status').textContent === t, text, { timeout: 4000 }).then(() => true, async () => { console.log('  status: ' + await p.textContent('#status')); return false; });
const title = (p) => p.textContent('.rk-title');
const focus = (p) => p.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.id);
const toShop = (p, name) => p.locator('.rk-open', { hasText: name }).click();
const write = async (p, t = 'Cuti sekolah', m = 'Letak tarikh tutup anda.') => { await by(p, 'Title').fill(t); await by(p, 'Message').fill(m); };
const writeOne = async (p) => { await toShop(p, 'Laptop Contoh'); await press(p, 'Message'); await write(p); };
const clean = async (p, errors, what) => { const bad = await p.evaluate(() => [window.__csp, window.__pwned]); check(!errors.length && !bad[0].length && !bad[1], `${what}: no errors, no CSP violations (${JSON.stringify([errors, bad])})`); };

const parts = {
  async 'to one shop'(browser) {
    const api = fakeApi({ messages: [message('a'), message('b', { to: 'rk-1', sentTo: 1, readBy: 1, ms: { title: 'Selamat datang', text: 'Terima kasih.' } }), message('c', { to: 'rk-2', sentTo: 1, readBy: 0, readAt: null, ms: { title: 'Kedai lain', text: 'x' } })] });
    const { ctx, p, errors } = await open(browser, api);
    await toShop(p, 'Laptop Contoh');
    await press(p, 'Message');
    check(await title(p) === 'Message Laptop Contoh' && await focus(p) === 'Message Laptop Contoh', 'the shop page has "Message", which opens the form');
    check(await shown(p, 'Selamat datang') && await p.locator('.am-sent').count() === 1 && await shown(p, 'Read 18 Dec, 11:00 am'), 'what this shop got before is below, with when it was read; not the others');
    await press(p, 'Send');
    check(await shown(p, 'Write a title.') && await shown(p, 'Write the message.') && await focus(p) === await by(p, 'Title').getAttribute('id') && !api.writes.length, 'nothing written: it says what is needed and sends nothing');
    await by(p, 'Title').pressSequentially('x'.repeat(70));
    check((await by(p, 'Title').inputValue()).length === 60 && await shown(p, '60 / 60') && !await p.getByText('Write a title.').isVisible(), 'a title stops at 60 letters, and shows how many');
    await by(p, 'Message').fill('y'.repeat(299));
    check(await shown(p, '299 / 300') && await by(p, 'Message').getAttribute('maxlength') === '300', 'a message has room for 300');
    await write(p, XSS, 'Baris satu\n\nBaris dua');
    await by(p, 'Button (optional)').selectOption('closing');
    const seen = await p.locator('.am-screen').innerText();
    check(seen.includes('Daripada SiswaSpecs') && seen.includes(XSS) && seen.includes('Baris satu\n\nBaris dua') && seen.includes('Pilih tarikh tutup'), `the preview is what the shop sees, as text (${JSON.stringify(seen)})`);
    check(await p.locator('.am-screen button').count() === 0, 'the preview is only a picture');
    const before = api.log;
    await press(p, 'Send');
    check(await shown(p, 'Sent to Laptop Contoh.') && await focus(p) === 'Sent to Laptop Contoh.', 'one tap sends it, and it says so');
    const [w] = api.writes;
    check(api.writes.length === 1 && w.path === 'messages' && w.admin === '1' && /^[0-9a-f]{32}$/.test(w.body.id) && same({ ...w.body, id: '' }, { id: '', to: 'rk-1', ms: { title: XSS, text: 'Baris satu\n\nBaris dua' }, en: null, go: 'closing' }), `the API gets it once (${JSON.stringify(api.writes)})`);
    const wa = new URL(await p.getByRole('link', { name: 'Also open in WhatsApp' }).getAttribute('href'));
    check(wa.host === 'wa.me' && wa.pathname === '/60123456789' && wa.searchParams.get('text').includes(XSS + '\n\nBaris satu\n\nBaris dua') && wa.searchParams.get('text').includes('siswaspecs.com/rakan'), `WhatsApp opens with the same words (${wa.searchParams.get('text')})`);
    check(await by(p, 'Title').inputValue() === '' && await by(p, 'Message').inputValue() === '' && await by(p, 'Button (optional)').inputValue() === '' && await shown(p, '0 / 60'), 'the form is empty again');
    check(await p.locator('.am-sent').count() === 2 && (await p.locator('.am-sent').first().innerText()).includes('Not read yet'), 'it is first in the list, not read yet');
    check(await p.waitForFunction((n) => n, true).then(() => api.log > before), 'the log is loaded again');
    await press(p, 'Back to the shop');
    check(await title(p) === 'Laptop Contoh', 'back is to the shop, without a question');
    await clean(p, errors, 'to one shop');
    await ctx.close();
  },
  async 'to all shops'(browser) {
    const api = fakeApi({ messages: [message('a'), message('b', { to: 'rk-1', sentTo: 1 })] });
    const { ctx, p, errors } = await open(browser, api);
    await press(p, 'Message all shops');
    check(await title(p) === 'Message all shops' && await shown(p, 'Read by 8 of 12 shops') && await p.locator('.am-sent').count() === 1, 'the list is only what went to all shops, with how many read it');
    check(await p.locator('.am-sent .rk-life i').evaluate((e) => Math.round(100 * e.getBoundingClientRect().width / e.parentElement.getBoundingClientRect().width)) === 67, 'the bar shows 8 of 12');
    await write(p);
    check(await p.locator('.am-look .rk-filter').isHidden(), 'without English there is one preview');
    await press(p, 'Add English');
    await press(p, 'Send to 2 shops');
    check(await shown(p, 'Write the English title, or remove English.') && await shown(p, 'Write the English message, or remove English.') && !await p.getByText('Send this to').isVisible(), 'English needs both, or none');
    await by(p, 'Title in English').fill('School holidays');
    await by(p, 'Message in English').fill('Set your closing dates.');
    await press(p, 'English');
    const en = await p.locator('.am-screen').innerText();
    check(en.includes('From SiswaSpecs') && en.includes('School holidays') && await p.locator('.am-screen strong').getAttribute('lang') === 'en', `the preview has English too (${JSON.stringify(en)})`);
    await press(p, 'Send to 2 shops');
    check(await shown(p, 'Send this to 2 live shops? You can delete it later, but not change it.') && !api.writes.length, 'it asks once more, with the number');
    await press(p, 'Keep writing');
    check(!api.writes.length && await focus(p) === 'Send to 2 shops' && await by(p, 'Title').inputValue() === 'Cuti sekolah', 'Keep writing keeps everything');
    await press(p, 'Send to 2 shops');
    api.partners.push(shop('rk-5', 'Kedai Kelima Contoh', 'live')); // went live meanwhile
    await p.locator('.rk-ask').getByRole('button', { name: 'Send to 2 shops', exact: true }).click();
    check(await shown(p, 'Sent to 3 shops.') && await shown(p, 'Read by 0 of 3 shops'), 'it says how many shops really got it');
    check(api.writes.length === 1 && same({ ...api.writes[0].body, id: '' }, { id: '', to: null, ms: { title: 'Cuti sekolah', text: 'Letak tarikh tutup anda.' }, en: { title: 'School holidays', text: 'Set your closing dates.' }, go: null }), `one message for all (${JSON.stringify(api.writes)})`);
    check(await p.getByRole('link', { name: 'Also open in WhatsApp' }).count() === 0, 'no WhatsApp for all shops at once');
    await write(p);
    await press(p, 'Add English');
    await by(p, 'Title in English').fill('x');
    await press(p, 'Remove English');
    await press(p, 'Send to 2 shops');
    await p.locator('.rk-ask').getByRole('button', { name: 'Send to 2 shops', exact: true }).click();
    await p.waitForFunction(() => document.querySelectorAll('.am-sent').length === 3);
    check(api.writes[1].body.en === null && api.writes[1].body.id !== api.writes[0].body.id, 'English that was removed is not sent, and a new message has a new number');
    await clean(p, errors, 'to all shops');
    await ctx.close();
  },
  async failing(browser) {
    const api = fakeApi();
    const { ctx, p, errors } = await open(browser, api);
    await writeOne(p);
    const kept = async () => await by(p, 'Title').inputValue() === 'Cuti sekolah' && await by(p, 'Message').inputValue() === 'Letak tarikh tutup anda.';
    api.fail = 'offline';
    await press(p, 'Send');
    check(await says(p, 'Not sent. Check your internet, then try again.') && await kept() && await p.getByRole('button', { name: 'Send', exact: true }).isEnabled(), 'no internet: it says so and the text stays');
    api.fail = [500, {}];
    await press(p, 'Send');
    check(await says(p, 'Not sent. Wait a minute, then try again.') && await kept(), 'the API fails: it says so and the text stays');
    api.fail = 'lost'; // it arrives, but the answer does not
    await press(p, 'Send');
    await says(p, 'Not sent. Check your internet, then try again.');
    await press(p, 'Send');
    check(await shown(p, 'Sent to Laptop Contoh.') && api.messages.length === 1 && new Set(api.writes.map((w) => w.body.id)).size === 1, 'trying again can\'t send it twice');
    await write(p, 'Kali kedua', 'Teks lama.');
    api.fail = 'lost';
    await press(p, 'Send');
    await says(p, 'Not sent. Check your internet, then try again.');
    await by(p, 'Message').fill('Teks baharu.');
    await press(p, 'Send');
    check(await says(p, 'The shop already has the version from before your change. To send this one too, press Send again.') && await by(p, 'Message').inputValue() === 'Teks baharu.' && await p.locator('.am-sent', { hasText: 'Teks lama.' }).count() === 1, 'changed after a version that did arrive: it says so and keeps the new text');
    await press(p, 'Send');
    check(await shown(p, 'Sent to Laptop Contoh.') && same(api.messages.map((m) => m.ms.text), ['Teks baharu.', 'Teks lama.', 'Letak tarikh tutup anda.']), 'pressing Send again sends the new one');
    await write(p);
    api.fail = [409, { detail: 'ended' }];
    await press(p, 'Send');
    check(await says(p, 'Not sent. The partnership with this shop has ended.') && await kept(), 'the partnership ended meanwhile: it says so');
    api.fail = [404, { detail: 'not found' }];
    await press(p, 'Send');
    check(await says(p, 'Not sent. This shop has been deleted.'), 'the shop was deleted meanwhile: it says so');
    await clean(p, errors, 'failing');
    await ctx.close();
  },
  async 'once, and none live'(browser) {
    const api = fakeApi();
    const { ctx, p, errors } = await open(browser, api);
    await writeOne(p);
    let go; api.hold = new Promise((r) => { go = r; });
    await p.getByRole('button', { name: 'Send', exact: true }).dblclick();
    check(await shown(p, 'Sending…') && await p.getByRole('button', { name: 'Back to the shop' }).isDisabled() && await p.locator('.am-fields').evaluate((e) => e.inert), 'while it is on its way, nothing else can be pressed or changed');
    go(); api.hold = null;
    await shown(p, 'Sent to Laptop Contoh.');
    check(api.writes.length === 1, 'two quick taps send it once');
    await press(p, 'Back to the shop');
    await press(p, 'Back to shops');
    await press(p, 'Message all shops');
    await write(p);
    await press(p, 'Send to 2 shops');
    api.fail = [409, { detail: 'no live shops' }];
    await p.locator('.rk-ask').getByRole('button', { name: 'Send to 2 shops', exact: true }).click();
    check(await says(p, 'Not sent. No shop is live now.') && await by(p, 'Title').inputValue() === 'Cuti sekolah', 'the last live shop went away meanwhile: it says so');
    await ctx.close();

    const noneApi = fakeApi({ partners: [...SHOPS().filter((x) => x.state !== 'live'), shop('rk-6', 'Kedai Tamat Contoh', 'stopped', { endsOn: '2026-12-20' })], messages: [message('a')] });
    const none = await open(browser, noneApi);
    await press(none.p, 'Message all shops');
    check(await shown(none.p, 'No shop is live now, so there is nobody to send this to.') && await none.p.getByRole('button', { name: 'Send', exact: true }).isDisabled() && await shown(none.p, 'Read by 8 of 12 shops'), 'no live shop: it can\'t be sent, and the older ones are still there');
    await press(none.p, 'Back to shops');
    await toShop(none.p, 'Kedai Lama Contoh');
    check(await none.p.getByRole('button', { name: 'Message', exact: true }).count() === 0, 'a shop whose partnership has ended can\'t be written to');
    await press(none.p, 'Back to shops');
    await toShop(none.p, 'Kedai Baharu Contoh');
    await press(none.p, 'Message');
    check(await title(none.p) === 'Message Kedai Baharu Contoh', 'a shop that is being set up can');
    const offered = () => none.p.locator('#rakan select option').allTextContents();
    check(same(await offered(), ['No button', 'Opening hours', 'Photos', 'Services and prices', 'Student offer', 'SSM certificate']), 'without closing dates, which it does not have yet');
    await press(none.p, 'Back to the shop');
    await press(none.p, 'Back to shops');
    await toShop(none.p, 'Kedai Tamat Contoh');
    await press(none.p, 'Message');
    check(await title(none.p) === 'Message Kedai Tamat Contoh' && !(await offered()).length, 'a shop whose period is over can be written to, without a button: it can\'t change its page');
    await write(none.p);
    await press(none.p, 'Send');
    check(await shown(none.p, 'Sent to Kedai Tamat Contoh.') && noneApi.writes[0].body.go === null, 'and that is sent without one');
    await clean(none.p, none.errors, 'none live');
    await none.ctx.close();

    const empty = await open(browser, fakeApi({ partners: [] }));
    check(await empty.p.getByRole('button', { name: 'Add a shop' }).isVisible() && await empty.p.getByRole('button', { name: 'Message all shops' }).isHidden(), 'without partner shops there is no "Message all shops"');
    await clean(empty.p, [...errors, ...empty.errors], 'once');
    await empty.ctx.close();
  },
  async deleting(browser) {
    const api = fakeApi({ messages: [message('a'), message('b', { ms: { title: 'Yang kedua', text: 'x' } })] });
    const { ctx, p, errors } = await open(browser, api);
    await press(p, 'Message all shops');
    await press(p, 'Delete “Tawaran semester baharu”');
    check(await shown(p, 'Delete this message from every shop\'s list, also where it was read?') && !api.writes.length, 'deleting asks first');
    await press(p, 'Keep it');
    check(!api.writes.length && await focus(p) === 'Delete', 'Keep it keeps it');
    await press(p, 'Delete “Tawaran semester baharu”');
    api.fail = [500, {}];
    await p.locator('.rk-ask:visible').getByRole('button', { name: 'Delete' }).click();
    check(await says(p, 'Not deleted. Try again.') && await p.locator('.am-sent').count() === 2, 'when it fails, it stays and says so');
    const before = api.log;
    await p.locator('.rk-ask:visible').getByRole('button', { name: 'Delete' }).click();
    check(await says(p, 'Message deleted.') && await p.locator('.am-sent').count() === 1 && api.writes.at(-1).path === `messages/${'a'.repeat(32)}/delete` && api.writes.at(-1).admin === '1' && await focus(p) === 'Sent to all shops' && api.log > before, 'deleted: it is out of the list');
    api.messages = []; // deleted in another tab
    await press(p, 'Delete “Yang kedua”');
    await p.locator('.rk-ask:visible').getByRole('button', { name: 'Delete' }).click();
    check(await says(p, 'Message deleted.') && await p.locator('.am-past').isHidden() && await focus(p) === 'Message all shops', 'one that was already gone goes away too, and the empty list with it');
    await clean(p, errors, 'deleting');
    await ctx.close();
  },
  async leaving(browser) {
    const api = fakeApi();
    api.hidden = true;
    const { ctx, p, errors } = await open(browser, api);
    await toShop(p, 'Laptop Contoh');
    await press(p, 'Message');
    check(await p.waitForFunction(() => document.querySelector('.am-past').textContent.startsWith("Couldn't load the messages you sent before.")).then(() => true, () => false), 'the older messages can\'t load: the form is there and it says so');
    await write(p);
    api.messages = [message('b', { to: 'rk-1', sentTo: 1, readBy: 0, readAt: null })];
    await press(p, 'Try again');
    check(await shown(p, 'Tawaran semester baharu') && await by(p, 'Title').inputValue() === 'Cuti sekolah', 'Try again loads them, and the text stays');
    await press(p, 'Back to the shop');
    check(await shown(p, 'Leave without sending this message?'), 'leaving a message that is not sent asks first');
    await press(p, 'Stay');
    check(await title(p) === 'Message Laptop Contoh' && await by(p, 'Title').inputValue() === 'Cuti sekolah', 'Stay keeps it');
    await by(p, 'Title').fill(''); await by(p, 'Message').fill('');
    await press(p, 'Back to the shop');
    check(await title(p) === 'Laptop Contoh', 'an empty form leaves without a question');
    await press(p, 'Message'); await write(p);
    await press(p, 'Back to the shop'); await press(p, 'Leave');
    check(await title(p) === 'Laptop Contoh' && !api.writes.length, 'Leave goes back to the shop and sends nothing');
    await p.getByRole('tab', { name: 'Shop card' }).click();
    await by(p, 'Shop name').fill('Nama Lain');
    await press(p, 'Message');
    check(await title(p) === 'Laptop Contoh' && await says(p, 'Save or discard your changes first.'), 'over a shop that is being edited, Message waits');
    await press(p, 'Discard');
    await press(p, 'Message'); await write(p);
    await p.locator('#menu').getByRole('link', { name: /^Today/ }).click();
    await p.locator('#menu').getByRole('link', { name: /^Shops/ }).click();
    check(await by(p, 'Title').inputValue() === 'Cuti sekolah', 'looking at Today and back keeps what was written');
    await clean(p, errors, 'leaving');
    await ctx.close();
  },
  async motion(browser) {
    const { ctx, p, errors } = await open(browser, fakeApi({ messages: [message('a')] }), { reduce: false });
    await press(p, 'Message all shops');
    await p.locator('.am-sent').waitFor();
    await p.clock.runFor(3000);
    check(await p.evaluate(() => document.querySelector('#rakan').getAnimations({ subtree: true }).every((a) => a.effect.getTiming().iterations === 1)), 'things move once');
    await clean(p, errors, 'motion');
    await ctx.close();
  }
};

for (const [width, scheme] of [[320, 'light'], [390, 'dark'], [900, 'light'], [1280, 'light'], [1280, 'dark']]) {
  parts[`look ${width} ${scheme}`] = async (browser) => {
    const long = { title: 'Tajuk yang panjang sekali supaya kita nampak dua baris di sini', text: 'Kedai anda boleh letak tarikh tutup untuk cuti sekolah. '.repeat(5).trim() };
    const api = fakeApi({ messages: [message('a'), message('b', { ms: long, readBy: 0, readAt: null }), message('c', { to: 'rk-1', sentTo: 1, readBy: 1 })] });
    const { ctx, p } = await open(browser, api, { width, scheme });
    const steps = {
      shops: async () => {},
      all: async () => { await press(p, 'Message all shops'); await p.locator('.am-sent').first().waitFor(); },
      wrong: async () => { await press(p, 'Send to 2 shops'); },
      english: async () => { await write(p, long.title.slice(0, 60), long.text.slice(0, 300)); await press(p, 'Add English'); await by(p, 'Title in English').fill('School holidays'); await by(p, 'Message in English').fill('Set your closing dates.'); await by(p, 'Button (optional)').selectOption('closing'); },
      sure: async () => { await press(p, 'Send to 2 shops'); },
      sent: async () => { await p.locator('.rk-ask:visible').getByRole('button', { name: 'Send to 2 shops' }).click(); await shown(p, 'Sent to 2 shops.'); },
      delete: async () => { await p.locator('.am-sent').first().getByRole('button', { name: /^Delete/ }).click(); },
      shop: async () => { await press(p, 'Back to shops'); await toShop(p, 'Laptop Contoh'); },
      'one sent': async () => { await press(p, 'Message'); await write(p); await press(p, 'Send'); await p.getByRole('link', { name: 'Also open in WhatsApp' }).waitFor(); },
      leave: async () => { await write(p); await press(p, 'Back to the shop'); }
    };
    for (const [name, go] of Object.entries(steps)) {
      await go();
      const s = await p.evaluate(() => {
        const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible';
        const box = [...document.querySelectorAll('#shops-page :is(button, a, select, textarea, input)')].filter(shown);
        return {
          over: document.documentElement.scrollWidth - innerWidth,
          small: box.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent || e.type),
          tiny: [...document.querySelectorAll('#shops-page *')].filter((e) => shown(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && !e.closest('.sr-only, .badge') && parseFloat(getComputedStyle(e).fontSize) < 12.9).map((e) => e.textContent),
          gold: [...document.querySelectorAll('main .primary')].filter(shown).length
        };
      });
      check(s.over <= 0 && !s.small.length && !s.tiny.length && s.gold <= 1, `${width} ${scheme} ${name}: fits, 44px targets, no tiny words, one gold at most (${JSON.stringify(s)})`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/messages-${width}-${scheme}-${name}.png`, fullPage: true });
      await p.evaluate(axe);
      const bad = await p.evaluate(() => axe.run(document.querySelector('[data-page]:not([hidden])'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].failureSummary)));
      check(!bad.length, `${width} ${scheme} ${name}: axe finds nothing (${bad.join(' | ')})`);
    }
    await ctx.close();
  };
}

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  const queue = Object.entries(parts).filter(([n]) => !only || n.includes(only));
  const worker = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, run] = next;
      await run(browser).catch((e) => check(false, `${name} stopped: ${e.message.split('\n').slice(0, 4).join(' ')}`));
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
