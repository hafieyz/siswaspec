// Admin page: the menu and Today, one list of everything that waits for the
// owner. Every /admin-api call and the photo bucket are faked.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const BUCKET = 'https://contained-briefcase-c7syhq.t3.storageapi.dev';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const FIXTURES = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8'));
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (x) => JSON.parse(JSON.stringify(x));

const XSS = '<img src=x onerror=window.__pwned=1>';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const NOW = '2026-12-24T04:30:00Z';
const TAPS = { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0 };
const FULL = { name: 'Laptop Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00; Su off', phone: '60391234567', whatsapp: '60123456789', services: [{ key: 'windows', priceRm: 50 }], pricesOn: '2026-12-01', offer: null, photos: [] };
const app = (id, extra) => ({ id, shopName: 'Kedai Komputer Bintang', address: '12, Jalan Contoh, Cheras', area: 'Cheras', contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', services: ['windows', 'ssd'], status: 'new', reason: null, repeat: false, lat: 3.1276, lon: 101.7374, createdAt: '2026-12-22T03:14:00Z', ...extra });
const live = (id, extra) => ({ id, shopId: null, state: 'live', rev: 4, contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', address: '12, Jalan Contoh', lat: 3.13, lon: 101.74, notes: '', agreedOn: '2026-12-01', ssmCheckedOn: '2026-12-01', addressCheckedOn: '2026-12-01', plan: 'trial', amountRm: null, paidOn: null, startsOn: '2026-12-01', endsOn: '2027-03-01', endedOn: null, draft: clone(FULL), live: clone(FULL), hasPassword: true, rejectReason: null, sentAt: null, closedUntil: null, taps: { thisMonth: TAPS, lastMonth: TAPS }, ...extra });
const request = (id, kind, extra) => ({ id, kind, value: null, status: 'open', lat: null, lon: null, nowLat: 3.13, nowLon: 101.74, place: 'Cheras, Kuala Lumpur', partnerId: 'rk-1', shopName: 'Laptop Contoh', contactPhone: '60123456789', address: '12, Jalan Contoh', endsOn: '2027-03-01', createdAt: '2026-12-24T01:12:00Z', ...extra });
const post = (id, extra) => ({ kind: 'submission', id, author: 'Aina', title: 'Acer Aspire 5', text: XSS, questionTitle: null, status: 'approved', reports: 2, createdAt: '2026-12-23T03:00:00Z', ...extra });
const photo = (id, extra) => ({ submissionId: id, author: 'Siti', title: 'HP 15', text: 'Ok.', status: 'pending', reviewStatus: 'approved', createdAt: '2026-12-24T02:00:00Z', cardUrl: `${BUCKET}/reviews/${id}-card.webp`, fullUrl: `${BUCKET}/reviews/${id}-full.webp`, ...extra });
const busy = () => ({
  waiting: [app('a1'), app('a2', { shopName: 'Kedai Lama', status: 'waitlist' })],
  partners: [live('rk-1', { sentAt: '2026-12-23T05:00:00Z', draft: { ...clone(FULL), services: [{ key: 'windows', priceRm: 55 }] } })],
  requests: [request('q1', 'password')], reported: [post('s1')], photos: [photo('p1')],
});

// What Posts and Log show in the pictures.
const LONG = 'ASUS Vivobook 15 X1504VA Intel Core i5-1335U 16GB 512GB';
const latest = () => [post('l1', { title: 'HP Victus 15', text: 'Kipas bunyi kuat bila main game, tapi laju untuk AutoCAD.', reports: 0, createdAt: '2026-12-24T03:40:00Z' }),
  post('l2', { kind: 'question', author: 'Hakim', title: 'Laptop untuk seni bina?', text: 'Bajet RM4,000. '.repeat(40), reports: 0, createdAt: '2026-12-24T01:00:00Z' }),
  post('l3', { kind: 'answer', title: null, text: 'Cari yang ada RAM 16GB.', questionTitle: 'Laptop untuk seni bina?', reports: 0 }),
  post('l4', { title: LONG + 'https://example.com/a-very-long-address-that-cannot-break-by-itself', text: 'Ok.', status: 'rejected', reports: 0, createdAt: '2026-11-02T03:00:00Z' })];
const did = (action, at, extra) => ({ action, at, ok: true, kind: null, postId: null, detail: '', ...extra });
const log = () => [did('partner-publish', '2026-12-24T03:05:00Z', { kind: 'partner', postId: 'rk-1' }), did('hide', '2026-12-24T02:40:00Z', { kind: 'submission', postId: 'l4' }),
  did('hide', '2026-12-24T02:39:00Z', { kind: 'submission', postId: 'l1', ok: false, detail: 'not found' }), did('application-status', '2026-12-23T08:20:00Z', { kind: 'application', postId: 'a2', detail: 'waitlist' }),
  did('partner-delete', '2026-12-23T07:02:00Z', { kind: 'partner', postId: 'rk-gone' }), did('login', '2026-12-20T07:00:00Z', { ok: false, detail: 'wrong password' })];

function fakeApi(over = {}) {
  const api = { signedIn: false, writes: [], fail: null, down: null, waiting: [], partners: [], requests: [], reported: [], hidden: [], photos: [], overview: FIXTURES.healthy.body, calls: {}, ...over };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace('/admin-api/', '');
    api.calls[p] = (api.calls[p] || 0) + 1;
    if (p === 'login') { api.signedIn = true; return route.fulfill({ status: 204 }); }
    if (p === 'logout') { api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, {});
    if (p === 'session') return json(route, 200, { expiresAt: '2026-12-24T10:00:00Z' });
    if (req.method() === 'GET') {
      const what = p === 'posts' ? url.searchParams.get('list') : p;
      if (api.down === what) return json(route, 500, {});
      if (['applications', 'partners'].includes(what)) await api.wait;
      if (what === 'applications') return json(route, 200, { waiting: api.waiting, rejected: [] });
      if (what === 'partners') return json(route, 200, api.partners.map((x) => ({ ...x, changed: !same(x.draft, x.live), missing: [], photoUrls: {} })));
      if (what === 'aid') return json(route, 200, { aids: [], waiting: [], lastSeen: null });
      if (what === 'photos') return json(route, 200, { waiting: api.photos, approved: [] });
      if (what === 'overview') return json(route, 200, api.overview);
      return json(route, 200, api[what] || []);
    }
    api.writes.push({ path: p, body: req.postDataJSON() });
    if (api.fail) { const [s, b] = api.fail; api.fail = null; return json(route, s, b); }
    const [kind, a, b, c] = p.split('/');
    if (kind === 'posts') {
      const item = [...api.reported, ...api.hidden].find((x) => x.id === b);
      api.reported = api.reported.filter((x) => x !== item); api.hidden = c === 'hide' ? [{ ...item, status: 'rejected' }] : [];
      return json(route, 200, { status: c === 'hide' ? 'rejected' : 'approved' });
    }
    if (kind === 'photos') { api.photos = api.photos.filter((x) => x.submissionId !== a); return json(route, 200, { status: 'approved' }); }
    if (kind === 'applications') { const x = api.waiting.find((y) => y.id === a); if (!x) return json(route, 404, {}); if (b === 'status') x.status = req.postDataJSON().status; else api.waiting = api.waiting.filter((y) => y !== x); return json(route, 201, { id: 'rk-new' }); }
    if (kind === 'requests') { api.requests.find((x) => x.id === a).status = req.postDataJSON().status; return json(route, 200, {}); }
    if (b === 'link') { api.requests = api.requests.filter((r) => r.partnerId !== a || r.kind !== 'password'); return json(route, 201, { code: 'k3nYz-0123456789_abcdefghijk' }); }
    if (b === 'publish') Object.assign(api.partners.find((x) => x.id === a), { sentAt: null });
    return json(route, 200, {});
  };
  return api;
}

async function open(browser, api, { width = 1280, height = 860, scheme = 'light', reduce = true, hash = '', models } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference', hasTouch: width < 700 });
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route('**/data/models.json*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(models || { lazada_generated_at: '2026-12-14T04:05:00Z', models: [{ id: 'm', shop: 'shopee', name: 'Acer', priceCheckedAt: '2026-12-14T04:05:00Z' }] }) }));
  await ctx.route('**/data/shops.json', (r) => r.fulfill({ contentType: 'application/json', body: '{"shops":[]}' }));
  await ctx.route(BUCKET + '/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|404|409|500|503)/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.clock.install({ time: new Date(NOW) });
  await p.goto(SITE + '/admin.html' + hash);
  await p.fill('#password', 'not-the-real-password');
  await p.fill('#code', '123456');
  await p.click('button.primary');
  await p.waitForSelector('#dashboard:not([hidden])');
  // Today counts up as each list arrives, so wait for all of them.
  if (!hash) await p.waitForFunction(() => !/Checking/.test(document.querySelector('#lead').textContent) && document.querySelector('#pulse').childElementCount
    && !document.querySelector('.rk-loading') && ![...document.querySelectorAll('#dashboard .notice')].some((e) => e.textContent === 'Loading…'));
  return { ctx, p, errors };
}
const lead = (p) => p.textContent('#lead');
const due = (p) => p.$eval('#due', (e) => e.hidden ? '' : e.textContent);
const rows = (p) => p.$$eval('#queue li:not(.gone)', (els) => els.map((e) => [e.querySelector('strong').textContent, e.querySelector('small').textContent, (e.querySelector('time') || {}).textContent || '']));
const names = async (p) => (await rows(p)).map((r) => r[0]);
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const reads = (p, sel, text) => p.waitForFunction(([s, t]) => document.querySelector(s).textContent === t, [sel, text], { timeout: 4000 }).then(() => true, async () => { console.log(`  ${sel}: ` + await p.textContent(sel)); return false; });
const focus = (p) => p.evaluate(() => { const e = document.activeElement; return e.id || e.className || e.tagName; });
const clean = async (p, errors, what) => { const bad = await p.evaluate(() => [window.__csp, window.__pwned]); check(!errors.length && !bad[0].length && !bad[1], `${what}: no errors, no CSP violations (${JSON.stringify([errors, bad])})`); };

const parts = {
  // The log only has ids: names come from the lists, whichever loads first.
  async log(browser) {
    let arrive;
    const api = fakeApi({ ...busy(), latest: latest(), log: log(), wait: new Promise((done) => { arrive = done; }) });
    const { ctx, p, errors } = await open(browser, api, { hash: '#log' });
    const read = () => p.$$eval('#log > *', (els) => els.map((e) => e.tagName === 'H2' ? '# ' + e.textContent : [...e.children].map((li) => li.querySelector('span').textContent + ' @ ' + li.querySelector('time').textContent)).flat());
    await p.waitForFunction(() => /HP Victus 15/.test(document.querySelector('#log').textContent));
    check((await read())[1] === 'You published a shop @ 11:05', `a name not loaded yet is left out (${(await read())[1]})`);
    arrive();
    await p.waitForFunction(() => /Laptop Contoh/.test(document.querySelector('#log').textContent));
    const want = ['# Today', 'You published Laptop Contoh @ 11:05', `You hid a review of ${latest()[3].title} @ 10:40`, 'Hiding a review of HP Victus 15 failed: it was already gone @ 10:39',
      '# Yesterday', 'You put Kedai Lama on the waiting list @ 16:20', 'You deleted a shop @ 15:02', '# Sunday 20 Dec', 'Someone could not sign in: wrong password @ 15:00'];
    check(same(await read(), want), `sentences by day, with names (${JSON.stringify(await read())})`);
    check(await p.locator('#log .icon.danger').count() === 2, 'what failed has a cross');
    await clean(p, errors, 'log');
    await ctx.close();
  },
  async queue(browser) {
    const api = fakeApi(busy());
    const { ctx, p, errors } = await open(browser, api);
    check(await lead(p) === '5 things need you' && await due(p) === '5', `one count for everything (${await lead(p)}; ${await due(p)})`);
    check(same(await rows(p), [['Kedai Komputer Bintang', 'Wants to be a partner, Cheras', '2 days'], ['Review of Acer Aspire 5', '2 reports, posted 23 Dec', ''], ['Laptop Contoh', 'Changed its page', '23 h'], ['Laptop Contoh', 'Forgot password', '3 h'], ['Photo of HP 15', 'From a review by Siti', '2 h']]), `oldest first; a shop on the waiting list does not count (${JSON.stringify(await rows(p))})`);
    const d = p.locator('#detail');
    check(/Kedai Komputer Bintang/.test(await d.textContent()) && await p.locator('#queue [aria-current]').count() === 1, 'the first one is open beside the list');

    const approve = d.getByRole('button', { name: 'Approve', exact: true });
    check(await approve.isDisabled(), 'Approve waits for both checks');
    const seen = await approve.evaluate((b) => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; });
    check(seen, 'and is on screen without scrolling');
    const ink = () => d.locator('.rk-step strong').first().evaluate((e) => getComputedStyle(e).color);
    const before = await ink();
    await d.getByLabel('The SSM number is real').check();
    await d.getByLabel('The address and pin match').check();
    check(await d.locator('.rk-step.checked').count() === 2 && await ink() === before, 'a checked step is marked, its text stays readable');
    await approve.click();
    await d.locator('.celebrate').waitFor();
    check(/Kedai Komputer Bintang is now a partner/.test(await d.textContent()) && await d.locator('.celebrate-confetti').count() === 1, 'approving a shop is celebrated');
    await d.locator('.rk-bubble').waitFor();
    check(await lead(p) === '4 things need you' && (await names(p))[0] !== 'Kedai Komputer Bintang' && /k3nYz/.test(await d.locator('.rk-bubble').textContent()), 'it leaves the list; the message to send stays');
    check(await p.textContent('#ring b') === '1/5done', `the ring counts it (${await p.textContent('#ring b')})`);
    await press(d, 'Next thing');

    check(/Aina/.test(await d.textContent()) && (await d.locator('.content').textContent()) === XSS, 'then the reported post, as text');
    await press(d, 'Hide post');
    check(await reads(p, '#status', 'Hidden.') && api.writes.at(-1).path === 'posts/submission/s1/hide' && await due(p) === '3', 'a post can be hidden from here');
    await press(p, 'Show it again');
    check(await reads(p, '#status', 'Unhidden.') && api.writes.at(-1).path === 'posts/submission/s1/unhide', 'and shown again');

    check(/RM50/.test(await d.textContent()) && /RM55/.test(await d.textContent()), 'the next one opened by itself: old and new prices');
    await press(d, 'Reject');
    check(!await d.getByRole('button', { name: 'Approve', exact: true }).isVisible(), 'while it asks for a reason the other buttons step aside');
    await press(d, 'Keep it');
    await press(d, 'Approve');
    await d.locator('.rk-done').waitFor();
    await press(d, 'Next thing');
    await press(d, 'Dismiss');
    await d.locator('.rk-done').waitFor();
    check(await due(p) === '1', 'a dismissed request leaves the count');
    await press(d, 'Undo');
    await d.getByRole('button', { name: 'Send new link' }).waitFor();
    check(await due(p) === '2' && !await d.getByRole('button', { name: 'Next thing' }).isVisible(), 'Undo brings it back');
    await press(d, 'Send new link');
    await d.locator('.rk-bubble').waitFor();
    await press(d, 'Next thing');
    await d.locator('.approve:enabled').click();
    check(await reads(p, '#lead', 'All done. Nothing is waiting') && await due(p) === '' && !await d.isVisible(), 'nothing left: it says so');
    check(await p.locator('#ideas').isVisible(), 'and shows what to do when there is time');
    await clean(p, errors, 'queue');
    await press(p, 'Sign out');
    await p.waitForSelector('#login:not([hidden])');
    check(await p.$$eval('#queue li, #detail article, #pulse *, #ideas li', (e) => e.length) === 0, 'signing out clears Today');
    await ctx.close();
  },

  async keep(browser) {
    const api = fakeApi({ reported: [post('s1'), post('s2', { kind: 'answer', title: null, questionTitle: 'RAM?', reports: 1 })] });
    const { ctx, p, errors } = await open(browser, api);
    check(same(await names(p), ['Review of Acer Aspire 5', 'Answer to: RAM?']), `an answer is named by its question (${await names(p)})`);
    api.fail = [500, {}];
    await press(p.locator('#detail'), 'Keep it');
    check(await reads(p, '#status', "Couldn't save. Try again.") && await p.locator('#detail').getByRole('button', { name: 'Keep it' }).isEnabled() && await due(p) === '2', 'a failed save changes nothing');
    await press(p.locator('#detail'), 'Keep it');
    check(await reads(p, '#status', 'Kept. Its reports are cleared.') && api.writes.at(-1).path === 'posts/submission/s1/unhide' && await due(p) === '1', 'a post that is fine can be kept');
    check(/Answer to: RAM/.test(await p.textContent('#detail')) && await p.locator('#queue [aria-current]').evaluate((e) => e === document.activeElement), 'the next one opens, with focus on it in the list');
    await press(p, 'Photos');
    check(/Nothing here right now/.test(await p.textContent('#queue-side')) && await due(p) === '1', 'a filter with nothing in it says so');
    await press(p, 'Posts');
    check((await names(p)).length === 1, 'and the posts filter shows the post');
    await clean(p, errors, 'keep');
    await ctx.close();
  },

  async menu(browser) {
    const api = fakeApi(busy());
    const { ctx, p, errors } = await open(browser, api, { hash: '#numbers' });
    const at = () => p.evaluate(() => [[...document.querySelectorAll('[data-page]')].filter((e) => !e.hidden).map((e) => e.dataset.page).join(), document.querySelector('#menu [aria-current]').hash]);
    check(same(await at(), ['numbers', '#numbers']), `a page has its own address (${await at()})`);
    for (const name of ['Shops', 'Posts', 'Log', 'Today']) {
      await p.locator('#menu').getByRole('link', { name: new RegExp('^' + name) }).click();
      check(same(await at(), [name.toLowerCase(), '#' + name.toLowerCase()]), `${name} opens alone`);
    }
    await p.goBack();
    check(await p.waitForFunction(() => !document.querySelector('[data-page="log"]').hidden).then(() => true, () => false), 'the browser\'s Back works');
    await p.locator('#menu').getByRole('link', { name: /^Shops/ }).click();
    await p.locator('.rk-open').click();
    await p.getByRole('tab', { name: 'Shop card' }).click();
    await p.getByLabel('Offer in Malay').fill('RM5');
    await p.locator('#menu').getByRole('link', { name: /^Today/ }).click();
    await press(p, 'Check again');
    check(await reads(p, '#status', 'Shops were not checked: you have changes that are not saved.'), 'checking again leaves a shop card being edited alone');
    await p.locator('#menu').getByRole('link', { name: /^Shops/ }).click();
    check(await p.getByLabel('Offer in Malay').inputValue() === 'RM5', 'and what was typed is still there');
    await p.locator('#menu').getByRole('link', { name: /^Today/ }).click();
    const d = p.locator('#detail');
    await d.getByLabel('The SSM number is real').check(); await d.getByLabel('The address and pin match').check();
    await press(d, 'Approve');
    await d.locator('.rk-bubble').waitFor();
    await press(d, 'Fill in the shop page');
    check(await reads(p, '#status', 'Save or discard your changes first.') && await p.getByLabel('Offer in Malay').inputValue() === 'RM5', 'opening another shop from Today does not throw it away');
    await press(p, 'Light or dark');
    check(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'the theme button works');
    await p.reload();
    check(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'and is remembered');
    await clean(p, errors, 'menu');
    await ctx.close();
  },

  async back(browser) {
    const api = fakeApi({ waiting: [app('a1'), app('a3', { shopName: 'Kedai Tiga', status: 'waitlist' })], hidden: [], reported: [post('s1')] });
    const { ctx, p, errors } = await open(browser, api, { hash: '#shops' });
    const shops = p.locator('#rakan');
    await shops.locator('.rk-hold summary').click();
    await press(shops.locator('.rk-app').first(), 'Ask for more');
    await shops.locator('.rk-bubble').waitFor();
    await p.locator('#menu a[href="#log"]').click();
    await p.locator('#menu a[href="#shops"]').click();
    check(await shops.locator('.rk-bubble').count() === 1, 'a message not sent yet is still on Shops after looking at another page');
    await p.locator('#menu a[href="#today"]').click();
    await press(p, 'Shops');
    await press(p.locator('#detail'), 'Waiting list');
    await p.locator('#detail .rk-done').waitFor();
    await p.locator('#menu a[href="#shops"]').click();
    check(/on hold \(2\)/.test(await shops.textContent()) && /Waiting list/.test(await shops.locator('.rk-app', { hasText: 'Kedai Komputer Bintang' }).textContent()), 'what was done on Today shows on Shops');
    await p.locator('#menu a[href="#today"]').click();
    await press(p, 'Posts');
    api.down = 'hidden';
    await press(p, 'Check again');
    await p.waitForTimeout(300);
    await press(p.locator('#detail'), 'Hide post');
    await reads(p, '#status', 'Hidden.');
    await press(p, 'Show it again');
    check(await reads(p, '#status', 'Unhidden.'), 'showing a post again works when the Hidden list did not load');
    await clean(p, errors, 'back');
    await ctx.close();
  },

  async health(browser) {
    const pulse = (p) => p.$$eval('#pulse button', (els) => els.map((e) => [e.textContent, e.className]));
    const partners = [live('rk-1', { endsOn: '2027-01-02' }), live('rk-2', { live: { ...clone(FULL), pricesOn: '2026-09-01' }, draft: { ...clone(FULL), name: 'Kedai Dua' } })];
    let s = await open(browser, fakeApi({ partners }));
    const healthy = await pulse(s.p);
    check(healthy.some(([t, c]) => /^Tanya works, \d+ days left$/.test(t) && c === '') && healthy.some(([t]) => t === 'Prices 2 h old') && healthy.some(([t]) => t === '2 partner shops live') && healthy.some(([t, c]) => t === '1 shop ends soon' && c === 'soon'), `how the site is doing, in one row (${JSON.stringify(healthy)})`);
    check(await s.p.locator('#alarms > *').count() === 0, 'nothing red on a good day');
    const ideas = await s.p.$$eval('#ideas li span', (e) => e.map((x) => x.textContent));
    check(ideas.some((t) => /Laptop Contoh ends on 2 Jan 2027/.test(t)) && ideas.some((t) => /Kedai Dua confirmed its prices 3 months ago/.test(t)) && ideas.some((t) => /3 university names are not in the list/.test(t)), `when there is time (${ideas.join(' / ')})`);
    await s.p.locator('#ideas').getByRole('button', { name: 'Open shop' }).first().click();
    await s.p.locator('.rk-title').waitFor();
    check(await s.p.evaluate(() => location.hash) === '#shops', 'opens that shop');
    await clean(s.p, s.errors, 'health');
    await s.ctx.close();
    for (const [state, text, tone, alarm] of [['down', 'Tanya is down', 'stop', /Tanya is down for students/], ['very_low', /Tanya works, balance very low/, 'stop', /Top up DeepSeek/], ['low', /Tanya works, balance low/, 'soon', null], ['failing', "Couldn't check Tanya", 'soon', null]]) {
      s = await open(browser, fakeApi({ overview: FIXTURES[state].body }));
      const [t, c] = (await pulse(s.p))[0];
      const loud = await s.p.textContent('#alarms');
      check((text.test ? text.test(t) : t === text) && c === tone && (alarm ? alarm.test(loud) : loud === ''), `${state}: ${t} (${c}); alert: ${loud || 'none'}`);
      await s.ctx.close();
    }
    const late = { lazada_generated_at: '2026-12-12T00:00:00Z', models: [{ id: 'm', shop: 'shopee', name: 'A', priceCheckedAt: '2026-12-12T20:05:00Z' }] };
    const capped = clone(FIXTURES.healthy.body); capped.advisor.spend.today = 3; capped.advisor.spend.cap = 3;
    s = await open(browser, fakeApi({ overview: capped }), { models: late });
    check(/Shopee prices are 34 h old/.test(await s.p.textContent('#alarms')) && /Lazada listings are 54 h old/.test(await s.p.textContent('#alarms')) && /Tanya is paused until 00:00/.test(await s.p.textContent('#alarms')), `late prices and the daily cap are alerts (${await s.p.textContent('#alarms')})`);
    await s.ctx.close();
    s = await open(browser, fakeApi({ down: 'overview', ...busy() }));
    check(/Couldn't check the site/.test(await s.p.textContent('#pulse')) && await lead(s.p) === '5 things need you', 'the overview failing does not hide the work');
    await s.ctx.close();
  },

  async trouble(browser) {
    for (const [what, name] of [['reported', 'reported posts'], ['photos', 'photos'], ['applications', 'shops']]) {
      const api = fakeApi({ down: what });
      const { ctx, p } = await open(browser, api);
      check(await lead(p) === "Some lists couldn't load" && (await p.textContent('#missing')).includes(`Couldn't load ${name}.`) && !await p.locator('#ideas').isVisible(), `${name} failing is never "all done" (${await lead(p)}; ${await p.textContent('#missing')})`);
      api.down = null;
      await press(p.locator('#missing'), 'Try again');
      check(await reads(p, '#lead', 'All done. Nothing is waiting') && !await p.locator('#missing').isVisible(), 'Try again brings it back');
      await ctx.close();
    }
    const api = fakeApi({ waiting: [app('a1'), app('a3', { shopName: 'Kedai Tiga', createdAt: '2026-12-23T03:14:00Z' })] });
    const { ctx, p, errors } = await open(browser, api);
    api.waiting.shift();
    await press(p.locator('#detail'), 'Waiting list');
    check(await reads(p, '#lead', '1 thing needs you') && /Kedai Tiga/.test(await p.textContent('#detail')), 'one handled in another tab goes, and the next opens');
    api.requests = [request('q9', 'password')];
    await press(p, 'Check again');
    check(await reads(p, '#lead', '2 things need you'), 'Check again finds new work');
    await clean(p, errors, 'trouble');
    await ctx.close();
  },

  async phone(browser) {
    const { ctx, p, errors } = await open(browser, fakeApi(busy()), { width: 390, height: 780, reduce: false });
    check(!await p.locator('#detail').isVisible(), 'phone: the list alone at first');
    const bar = await p.locator('#menu').boundingBox();
    check(Math.round(bar.y + bar.height) === 780 && (await p.locator('#queue li').first().boundingBox()).y < 420, `phone: the menu at the bottom, the first task on the first screen (${(await p.locator('#queue li').first().boundingBox()).y})`);
    const first = p.locator('#queue button').first();
    await first.tap();
    await p.waitForFunction(() => { const r = document.querySelector('#detail').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top > 0; });
    check(await p.locator('#detail').getAttribute('role') === 'dialog' && await p.$eval('#menu', (e) => !!e.closest('[inert]')) && await focus(p) === 'detail', 'phone: a task slides up over the page, and the rest waits');
    await p.keyboard.press('Escape');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#detail')).visibility === 'hidden');
    check(await first.evaluate((e) => e === document.activeElement) && await p.locator('[inert]').count() === 0, 'phone: Escape closes it, back to the same row');
    await first.tap();
    await p.waitForTimeout(500);
    await press(p, 'Close');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#detail')).visibility === 'hidden');
    await p.locator('#queue button', { hasText: 'Acer' }).tap();
    await p.waitForTimeout(500);
    await press(p.locator('#detail'), 'Hide post');
    await reads(p, '#status', 'Hidden.');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#detail')).visibility === 'hidden');
    check(await due(p) === '4' && await p.locator('[inert]').count() === 0, 'phone: a finished task goes back to the list');
    await first.tap();
    await p.waitForTimeout(500);
    await p.goBack();
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#detail')).visibility === 'hidden');
    check(await p.evaluate(() => location.pathname) === '/admin.html' && await p.locator('[inert]').count() === 0, 'phone: Back closes the task, not the admin page');
    const loops = await p.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations === Infinity).length);
    check(loops === 0, 'nothing loops for ever');
    await clean(p, errors, 'phone');
    await ctx.close();
  },
};
for (const [width, scheme] of [[320, 'dark'], [390, 'light'], [900, 'light'], [1280, 'light'], [1280, 'dark']]) {
  parts[`look ${width} ${scheme}`] = async (browser) => {
    const bad = clone(FIXTURES.down.body);
    bad.shopTaps = { last7: 12, last30: 48, topShops: [{ id: 'Laptop Contoh', directions: 20, phone: 4 }, { id: LONG, directions: 9, phone: 1 }] };
    const { ctx, p } = await open(browser, fakeApi({ ...busy(), latest: latest(), log: log(), overview: bad, down: 'hidden' }), { width, scheme });
    const sheet = async (n) => { if (width < 700) { await p.locator('#queue button').nth(n).click(); } else await p.locator('#queue button').nth(n).click(); };
    const shut = async () => { if (width < 700) await press(p, 'Close'); };
    const steps = {
      today: async () => {},
      application: async () => { await sheet(0); },
      reject: async () => { await press(p.locator('#detail'), 'Reject'); },
      post: async () => { await press(p.locator('#detail'), 'Keep it'); await shut(); await sheet(1); },
      change: async () => { await shut(); await sheet(2); },
      photo: async () => { await shut(); await sheet(4); await p.locator('#detail .approve:enabled').waitFor(); },
      posts: async () => { await shut(); await p.locator('#menu a[href="#posts"]').click(); },
      photos: async () => { await p.click('#tab-photos'); await p.locator('#photos .approve:enabled').waitFor(); },
      numbers: async () => { await p.locator('#menu a[href="#numbers"]').click(); },
      log: async () => { await p.locator('#menu a[href="#log"]').click(); },
    };
    for (const [name, go] of Object.entries(steps)) {
      await go();
      const s = await p.evaluate(() => {
        const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]');
        const box = [...document.querySelectorAll('#dashboard button, #dashboard a, #dashboard .rk-tick')].filter(shown);
        return {
          over: document.documentElement.scrollWidth - innerWidth,
          small: box.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent),
          cut: box.filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent),
          gold: [...document.querySelectorAll('#dashboard .primary')].filter(shown).length,
        };
      });
      check(s.over <= 0 && !s.small.length && !s.cut.length && s.gold <= 1, `${width} ${scheme} ${name}: fits, 44px targets, nothing cut, one gold at most (${JSON.stringify(s)})`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/today-${name}-${width}-${scheme}.png`, fullPage: ['posts', 'photos', 'numbers', 'log'].includes(name) });
      await p.evaluate(axe);
      const found = await p.evaluate(() => axe.run('#dashboard', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].failureSummary)));
      check(!found.length, `${width} ${scheme} ${name}: axe finds nothing (${found.join(' | ')})`);
    }
    await ctx.close();
  };
}

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  await Promise.all(Object.entries(parts).filter(([n]) => !only || n.includes(only)).map(([name, run]) => run(browser).catch((e) => check(false, `${name} stopped: ${e.message.split('\n').slice(0, 4).join(' ')}`))));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
