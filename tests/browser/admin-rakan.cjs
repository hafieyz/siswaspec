// Admin page, partner shops: what they ask for on Today (applications, changes,
// requests), and the Shops page (the list, one shop in four tabs, one save bar).
// Every /admin-api call and the photo bucket are faked, in the API's shapes.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const BUCKET = 'https://contained-briefcase-c7syhq.t3.storageapi.dev';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const OVERVIEW = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8')).healthy.body;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const XSS = '<img src=x onerror=window.__pwned=1>';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const SHOPS = [{ id: 'o-n1', name: 'Bintang Komputer', lat: 3.1277, lon: 101.7375, city: 'Kuala Lumpur', state: 'Kuala Lumpur' }, { id: 'o-n2', name: 'Laptop Jaya', lat: 3.2, lon: 101.7, city: 'Gombak', state: 'Selangor' }];
const app = (id, extra) => ({ id, shopName: 'Kedai Komputer Bintang', address: '12, Jalan Contoh, Cheras', area: 'Cheras', contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', services: ['windows', 'ssd'], status: 'new', reason: null, repeat: false, createdAt: '2026-12-24T03:14:00Z', ...extra });
const TAPS = { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0 };
const EMPTY = { name: null, place: null, hours: null, phone: null, whatsapp: '60123456789', services: [], pricesOn: null, offer: null, photos: [] };
const FULL = { name: 'Laptop Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00; Su off', phone: '60391234567', whatsapp: '60123456789', services: [{ key: 'windows', priceRm: 50 }, { key: 'screen', priceRm: null }], pricesOn: '2026-09-01', offer: { ms: '10% diskaun', en: null, code: 'UPTM10' }, photos: [{ id: 'a'.repeat(32), label: 'front' }, { id: 'b'.repeat(32), label: 'counter' }] };
const partner = (id, extra) => ({ id, shopId: null, state: 'draft', rev: 1, contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', address: '12, Jalan Contoh', lat: 3.13, lon: 101.74, notes: '', agreedOn: '2026-12-20', ssmCheckedOn: '2026-12-21', addressCheckedOn: '2026-12-21', plan: 'trial', amountRm: null, paidOn: null, startsOn: null, endsOn: null, endedOn: null, draft: structuredClone(EMPTY), live: null, hasPassword: false, rejectReason: null, sentAt: null, closedUntil: null, taps: { thisMonth: { ...TAPS }, lastMonth: { ...TAPS } }, ...extra });
const live = (id, extra) => partner(id, { state: 'live', rev: 4, startsOn: '2026-12-01', endsOn: '2027-03-01', draft: structuredClone(FULL), live: structuredClone(FULL), taps: { thisMonth: { ...TAPS, open: 86 }, lastMonth: { open: 61, code: 5, whatsapp: 9, directions: 17, phone: 4 } }, ...extra });

// Without premises (docs/specs/shops-without-premises.md): no address, no pin.
const GOES = { address: null, lat: null, lon: null, reach: { ways: ['visit', 'campus'], campuses: ['uptm', 'ukm'] } };

const CODE = 'k3nYz-0123456789_abcdefghijk';
const request = (id, kind, value, extra) => ({ id, kind, value, status: 'open', lat: null, lon: null, nowLat: 3.13, nowLon: 101.74, place: 'Cheras, Kuala Lumpur', partnerId: 'rk-1', shopName: 'Laptop Contoh', contactPhone: '60123456789', address: '12, Jalan Contoh', reach: null, nowReach: null, endsOn: '2027-03-01', createdAt: '2026-12-24T01:12:00Z', ...extra });

// The API keeps numbers as digits from 60.
const digits = (v) => v && v.replace(/\D/g, '').replace(/^0/, '60');
const missing = (c) => [...['name', 'place', 'hours', 'whatsapp'].filter((k) => !c[k]), ...(c.services.length ? [] : ['services']), ...(!c.pricesOn && c.services.some((s) => s.priceRm) ? ['pricesOn'] : [])];

function fakeApi(over = {}) {
  const api = { signedIn: false, writes: [], fail: null, off: false, down: false, waiting: [], rejected: [], partners: [], requests: [], ...over };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace('/admin-api/', '');
    if (p === 'login') { api.signedIn = true; return route.fulfill({ status: 204 }); }
    if (p === 'logout') { api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, {});
    if (p === 'session') return json(route, 200, { expiresAt: '2026-12-24T10:00:00Z' });
    if (p === 'posts' || p === 'log') return json(route, 200, p === 'log' ? [{ at: '2026-12-24T03:05:00Z', action: 'partner-publish', ok: true, kind: 'partner', postId: 'rk-1', detail: '' }] : []);
    if (p === 'photos') return json(route, 200, { waiting: [], approved: [] });
    if (p === 'overview') return json(route, 200, { ...OVERVIEW, rakan: { waiting: 2, changes: 1, requests: 0, endingSoon: 1, priceChecks: 1 } });
    if (p === 'requests' && req.method() === 'GET') return json(route, api.off ? 503 : 200, api.requests.filter((r) => r.status === 'open'));
    if (/^(applications|partners)$/.test(p) && req.method() === 'GET') {
      if (api.off) return json(route, 503, { detail: 'Rakan not available' });
      if (api.down) return json(route, 500, {});
      return json(route, 200, p === 'applications' ? { waiting: api.waiting, rejected: api.rejected }
        : api.partners.map((x) => ({ ...x, changed: !same(x.draft, x.live), missing: missing(x.draft), photoUrls: Object.fromEntries([...x.draft.photos, ...(x.live?.photos || [])].map((f) => [f.id, { full: `${BUCKET}/partners/${f.id}-full.webp`, card: `${BUCKET}/partners/${f.id}-card.webp` }])) })));
    }
    if (req.method() !== 'POST') return json(route, 404, {});
    const photo = p.endsWith('/photos');
    const body = photo ? null : req.postDataJSON();
    api.writes.push({ path: p + url.search, body, admin: req.headers()['x-admin'], type: req.headers()['content-type'], bytes: photo ? req.postDataBuffer() : null });
    if (api.fail) { const [s, b] = api.fail; api.fail = null; return json(route, s, b); }
    const [kind, id, action] = p.split('/');
    if (kind === 'applications') {
      const all = [...api.waiting, ...api.rejected];
      const a = all.find((x) => x.id === id);
      if (!a) return json(route, 404, { detail: 'not found' });
      if (action === 'approve' && !a.reach !== !body.campuses) return json(route, 422, { detail: 'wrong kind of place' });
      api.waiting = api.waiting.filter((x) => x !== a); api.rejected = api.rejected.filter((x) => x !== a);
      if (action === 'approve') { api.partners.unshift(partner('rk-new', { shopId: body.shopId, lat: body.lat, lon: body.lon, reach: a.reach ? { ways: a.reach.ways, campuses: body.campuses } : null, draft: { ...EMPTY, name: a.shopName, place: a.area, services: a.services.map((key) => ({ key, priceRm: null })) } })); return json(route, 201, { id: 'rk-new' }); }
      if (action === 'status') (body.status === 'rejected' ? api.rejected : api.waiting).push({ ...a, status: body.status, reason: body.reason || null });
      return json(route, 200, {});
    }
    if (kind === 'requests') { const r = api.requests.find((y) => y.id === id); if (!r) return json(route, 404, {}); r.status = body.status; if (body.status === 'done' && r.kind === 'number') api.partners.find((y) => y.id === r.partnerId).contactPhone = r.value; return json(route, 200, {}); }
    const oneKind = (b) => (b.reach ? b.address == null && b.lat == null && !b.shopId && !('other' in b.reach) : !!b.address && b.lat != null);
    if ((!id || action === 'details') && !photo && !oneKind(body)) return json(route, 422, { detail: 'an address and a position, or a reach' });
    if (!id) { api.partners.unshift(partner('rk-own', { ...body, contactPhone: digits(body.contactPhone) })); return json(route, 201, { id: 'rk-own' }); }
    const x = api.partners.find((y) => y.id === id);
    if (photo && api.hold) await api.hold;
    if (photo) { const f = { id: 'c'.repeat(32), label: url.searchParams.get('label') }; x.draft.photos.push(f); x.rev++; return json(route, 201, { id: f.id, rev: x.rev }); }
    if (body.rev != null && body.rev !== x.rev) return json(route, 409, { detail: 'stale' });
    if (action === 'draft') { x.draft = { ...body.content, phone: digits(body.content.phone), whatsapp: digits(body.content.whatsapp) }; x.rev++; return json(route, 200, { rev: x.rev }); }
    if (action === 'link') { api.requests.forEach((r) => { if (r.partnerId === id && r.kind === 'password') r.status = 'done'; }); return json(route, 201, { code: CODE, expiresAt: '2026-12-27T04:30:00Z' }); }
    if (action === 'reject') Object.assign(x, { sentAt: body.reason ? null : '2026-12-24T03:02:00Z', rejectReason: body.reason });
    if (action === 'publish') Object.assign(x, { sentAt: null, rejectReason: null, state: 'live', live: structuredClone(x.draft), startsOn: '2026-12-24', endsOn: '2027-03-24' });
    if (action === 'hide') Object.assign(x, { state: 'draft', live: null });
    if (action === 'end') Object.assign(x, { state: 'ended', live: null, endedOn: '2026-12-24' });
    if (action === 'term' || action === 'details') Object.assign(x, body, body.contactPhone && { contactPhone: digits(body.contactPhone) });
    if (action === 'delete') api.partners = api.partners.filter((y) => y !== x);
    return json(route, 200, {});
  };
  return api;
}

async function open(browser, api, { width = 1280, scheme = 'light', reduce = true, hash = '#shops' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route('**/data/shops.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ shops: SHOPS }) }));
  await ctx.route(BUCKET + '/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|404|409|422|500|503)/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.clock.install({ time: new Date('2026-12-24T04:30:00Z') });
  await p.goto(SITE + '/admin.html' + hash, { timeout: 30000 }); // every part opens its page at once
  await p.fill('#password', 'not-the-real-password');
  await p.fill('#code', '123456');
  await p.click('button.primary');
  await p.waitForSelector('#dashboard:not([hidden])');
  await p.waitForFunction(() => !document.querySelector('.rk-loading'));
  return { ctx, p, errors };
}
// How much waits, from the menu.
const tab = (p) => p.$eval('#due', (e) => Number(e.textContent));
const says = (p, text) => p.waitForFunction((t) => document.querySelector('#status').textContent === t, text, { timeout: 4000 }).then(() => true, async () => { console.log('  status: ' + await p.textContent('#status')); return false; });
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const at = (p, name) => p.locator('#menu').getByRole('link', { name: new RegExp('^' + name) }).click();
const toTab = (p, name) => p.getByRole('tab', { name, exact: true }).click();
const TODAY = { hash: '#today' };
const by = (where, label) => where.getByLabel(label, { exact: true });
const clean = async (p, errors, what) => { const bad = await p.evaluate(() => [window.__csp, window.__pwned]); check(!errors.length && !bad[0].length && !bad[1], `${what}: no errors, no CSP violations (${JSON.stringify([errors, bad])})`); };

const parts = {
  async applications(browser) {
    const api = fakeApi({ waiting: [app('a1', { address: 'javascript:alert(1)' }), app('a2', { shopName: XSS, contactName: XSS, repeat: true, address: 'https://maps.app.goo.gl/abc' }), app('a3', { shopName: 'Kedai Lama', status: 'waitlist' })] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    check(await tab(p) === 2, `the tab counts new applications only (${await tab(p)})`);
    const one = p.locator('#detail .rk-app');
    check(await one.count() === 1, 'one application open at a time');
    check((await one.getByRole('link', { name: 'Open map' }).getAttribute('href')).startsWith('https://www.google.com/maps/search/'), 'an address that is not a Google Maps link is only searched for');
    const approve = one.getByRole('button', { name: 'Approve', exact: true });
    check(await approve.isDisabled() && /check the SSM number, check the address, add the position/.test(await one.textContent()), 'Approve waits, and says for what');
    await by(one, 'The SSM number is real').check(); await by(one, 'The address and pin match').check();
    check(await approve.isDisabled(), 'both checks without a position are not enough');
    await by(one, 'Position on the map').fill('3.1276, 101.7374');
    check(await approve.isEnabled() && /from UPTM\. 0 of 5 partner places used/.test(await one.textContent()), 'with both checks and a position Approve opens');
    check(await one.getByLabel(/^Yes, Bintang Komputer, \d+ m away$/).isChecked(), 'the same shop in our list is suggested');
    api.fail = [409, { detail: 'full' }];
    await approve.click();
    check(await says(p, 'A campus near this shop already has 5 partners. Use the waiting list.') && await approve.isEnabled(), 'a full campus is explained');
    await approve.click();
    await one.locator('.celebrate').waitFor();
    const w = api.writes.filter((x) => x.path.startsWith('applications')).at(-1);
    await one.locator('.rk-bubble').waitFor();
    check(w.path === 'applications/a1/approve' && w.admin === '1' && same(w.body, { ssmChecked: true, addressChecked: true, shopId: 'o-n1', lat: 3.1276, lon: 101.7374 }), `Approve sends the checks, listing and position (${JSON.stringify(w.body)})`);
    check(/is now a partner.*Students cannot see it yet\./.test(await one.textContent()) && /Not published/.test(await one.textContent()) && await tab(p) === 1, 'approved is not published, and the count drops');
    const wa = await one.getByRole('link', { name: 'Open in WhatsApp' }).evaluate((a) => [a.href.slice(0, 40), a.target, a.rel]);
    check(wa[0].startsWith('https://wa.me/60123456789?text=Hai') && wa[1] === '_blank' && /noopener/.test(wa[2]), `the message opens in WhatsApp (${wa[0]})`);
    const letter = await one.locator('.rk-bubble').textContent();
    check(api.writes.at(-1).path === 'partners/rk-new/link' && letter.endsWith(`https://siswaspecs.com/rakan#${CODE}.k`) && /tetapkan kata laluan/.test(letter) && decodeURIComponent(await one.getByRole('link', { name: 'Open in WhatsApp' }).getAttribute('href')).endsWith(letter), 'and carries a login link');
    await press(one, 'Fill in the shop page');
    await p.locator('.rk-title').waitFor();
    check(await p.textContent('.rk-title') === 'Kedai Komputer Bintang', 'the shop page opens from there');
    check(await p.getByRole('tab', { name: 'Shop card' }).getAttribute('aria-selected') === 'true', 'on the tab that has to be filled in');
    await at(p, 'Today');

    const two = p.locator('#detail .rk-app');
    check(await two.locator('h3').textContent() === XSS && /also in another application/.test(await two.textContent()), 'names are shown as text; a repeat is pointed out');
    check(await two.getByRole('link', { name: 'Open map' }).getAttribute('href') === 'https://maps.app.goo.gl/abc', 'a Google Maps link opens as it is');
    await press(two, 'Reject');
    check(api.writes.length === 3, 'Reject asks for a reason first');
    await two.locator('select').selectOption('ssm');
    await press(two, 'Reject application');
    await two.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'rejected', reason: 'ssm' }) && /nombor SSM/.test(await two.locator('.rk-bubble').textContent()) && await tab(p) === 0, 'a rejection sends its reason and writes the Malay message');
    await press(two, 'Undo');
    await two.getByRole('button', { name: 'Reject', exact: true }).waitFor();
    check(same(api.writes.at(-1).body, { status: 'new' }) && await tab(p) === 1, 'a rejection can be undone');
    await press(two, 'Ask for more');
    await two.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'info' }) && /Asked for more/.test(await two.textContent()), 'Ask for more keeps it, marked');
    api.fail = [500, {}];
    await press(two, 'Undo');
    check(await says(p, "Couldn't save. Try again.") && await two.getByRole('button', { name: 'Undo' }).isEnabled(), 'a failed save says so and can be tried again');
    await at(p, 'Shops');
    await press(p, 'Back to shops');
    const hold = p.locator('.rk-hold');
    check(/Applications on hold \(2\)/.test(await hold.locator('summary').textContent()) && !await hold.locator('.rk-app').first().isVisible(), 'the waiting list and those asked for more stay on Shops, put away');
    await hold.locator('summary').click();
    const old = hold.locator('.rk-app', { hasText: 'Kedai Lama' });
    await press(old.locator('h3'), 'Kedai Lama');
    check(await hold.locator('.rk-inside:visible').count() === 1 && /Waiting list/.test(await old.textContent()), 'one of them open at a time');
    await press(old, 'Reject'); await press(old, 'Reject application');
    await old.locator('.rk-done').waitFor();
    await p.locator('.rk-open').first().click(); await press(p, 'Back to shops');
    const box = p.locator('.rk-rejected');
    await box.locator('summary').click();
    check(/Rejected applications \(1\)/.test(await box.textContent()) && /Outside our area, Cheras/.test(await box.textContent()), 'rejected applications have their own list');
    await press(box, 'Put back');
    check(await says(p, 'Application put back. It is on Today.') && await tab(p) === 1 && await box.count() === 0, 'one can be put back, on Today');
    await at(p, 'Today');
    await press(p.locator('#detail'), 'Reject'); await press(p.locator('#detail'), 'Reject application');
    await p.locator('#detail .rk-done').waitFor();
    await at(p, 'Shops');
    await box.locator('summary').click();
    await press(box, 'Delete');
    const before = api.writes.length;
    check(!/delete/.test(api.writes.at(-1).path) && /for good\?/.test(await box.textContent()), 'Delete asks first');
    await box.locator('.rk-ask').getByRole('button', { name: 'Delete', exact: true }).click();
    check(await says(p, 'Application deleted.') && api.writes.length === before + 1 && api.writes.at(-1).path === 'applications/a3/delete' && await box.count() === 0, 'and then deletes');
    check(await p.waitForFunction(() => document.querySelector('#log').textContent.includes('You published ')).then(() => true, () => false), 'the log has words for Rakan actions');
    await clean(p, errors, 'applications');
    await press(p, 'Sign out');
    await p.waitForSelector('#login:not([hidden])');
    check(await p.$eval('#rakan', (e) => e.childElementCount) === 0, 'signing out clears the shops from the page');
    await ctx.close();
  },

  async pin(browser) {
    const api = fakeApi({ waiting: [app('a1', { lat: 3.1276, lon: 101.7374 })] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    const one = p.locator('.rk-app');
    await one.locator('.sp-still .leaflet-tile-loaded').first().waitFor();
    check(/Pin from the shop/.test(await one.textContent()) && /from UPTM\. 0 of 5/.test(await one.textContent()) && !await by(one, 'Position on the map').isVisible(), "the shop's pin on a small map; the box for numbers is put away");
    check((await one.getByRole('link', { name: 'Open pin' }).getAttribute('href')).endsWith('query=3.1276%2C%20101.7374'), 'the pin opens in Google Maps');
    const approve = one.getByRole('button', { name: 'Approve', exact: true });
    check(await approve.isDisabled() && /To approve: check the SSM number, check the address\./.test(await one.textContent()) && !await by(one, 'The address and pin match').isChecked(), 'a pin does not confirm the address');
    await by(one, 'The SSM number is real').check(); await by(one, 'The address and pin match').check();
    check(await approve.isEnabled(), 'nothing has to be typed');
    const edit = one.getByRole('button', { name: 'Edit position' });
    check(await edit.getAttribute('aria-expanded') === 'false', 'Edit position says it is closed');
    await edit.click();
    await press(one, 'Move the pin');
    const box = p.locator('.sp-pick');
    await box.locator('.leaflet-tile-loaded').first().waitFor();
    check(await box.locator('.sp-me').count() === 0 && !/phone/.test(await box.textContent()) && await box.locator('.sp-use').isEnabled(), "the owner's map opens on the pin, without \"my location\"");
    await box.locator('.sp-use').click();
    check(await by(one, 'Position on the map').inputValue() === '3.1276, 101.7374' && /Pin from the shop/.test(await one.textContent()), 'looked at and not moved, it stays exactly what the shop sent');
    await press(one, 'Move the pin');
    await box.locator('.leaflet-tile-loaded').first().waitFor();
    await box.locator('.sp-map').focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(150);
    await box.locator('.sp-use').click();
    check(await box.count() === 0 && /Position you set/.test(await one.textContent()), 'moved: no longer called the pin from the shop');
    await approve.click(); await one.locator('.celebrate').waitFor();
    const sent = api.writes.find((x) => x.path === 'applications/a1/approve').body;
    check(Math.abs(sent.lat - 3.1276) < 1e-5 && sent.lon > 101.7374 && sent.lon < 101.74, `the position the owner left is approved (${sent.lat}, ${sent.lon})`);
    await clean(p, errors, 'pin');
    await ctx.close();
  },

  async address(browser) {
    const api = fakeApi({ partners: [live('rk-1')], requests: [request('q1', 'address', XSS, { lat: 3.15, lon: 101.75 }), request('q2', 'address', 'Jalan Lama')] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    const one = p.locator('#detail .rk-request');
    const text = await one.textContent();
    check(text.includes(XSS) && text.includes('12, Jalan Contoh') && await one.locator('.sp-still').count() === 2 && /New position: 2\.9 km from UPTM, Cheras\./.test(text) && /stays the same until you press Change address/.test(text), `old and new, each on a map (${/New position[^.]*\.\d[^.]*\./.exec(text)})`);
    check(await by(one, 'Area students see').inputValue() === 'Cheras' && await by(one, 'State').inputValue() === 'Kuala Lumpur' && await p.locator('#detail .primary').count() === 1, 'the area is filled in, and one gold button');
    await by(one, 'Area students see').fill('');
    await press(one, 'Change address');
    check(/Enter the area\./.test(await one.textContent()) && !api.writes.some((w) => w.path === 'requests/q1'), 'an area is needed');
    await by(one, 'Area students see').fill('Pandan Indah');
    await by(one, 'State').selectOption('');
    await press(one, 'Change address');
    check(await one.locator('.rk-error:visible').allTextContents().then((t) => same(t, ['Choose the state.'])) && !api.writes.some((w) => w.path === 'requests/q1'), 'and a state');
    await by(one, 'State').selectOption('Selangor');
    api.fail = [409, { detail: 'full' }];
    await press(one, 'Change address');
    check(await says(p, 'A campus near the new position already has 5 partners, so this shop cannot move there.'), 'a full campus is explained');
    await press(one, 'Change address');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'done', position: { lat: 3.15, lon: 101.75, place: 'Pandan Indah, Selangor' } }) && /Students see the new place now/.test(await one.textContent()), 'one press changes address, position and area');
    await press(p, 'Next thing');
    const old = p.locator('#detail .rk-request');
    await press(old, 'Change address');
    check(/Choose the new position/.test(await old.textContent()) && await by(old, 'Position on the map').isVisible(), 'a request without a pin asks the owner for the position');
    await by(old, 'Position on the map').fill('3.14, 101.76');
    await press(old, 'Change address'); await old.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body.position, { lat: 3.14, lon: 101.76, place: 'Cheras, Kuala Lumpur' }), 'and takes pasted numbers');
    await clean(p, errors, 'address');
    await ctx.close();
  },

  // A shop without premises: the SSM address by photo, campuses for a position.
  async goes(browser) {
    const api = fakeApi({
      waiting: [app('a1', { ...GOES, reach: { ...GOES.reach, other: null } }), app('a2', { ...GOES, shopName: 'Servis Contoh', reach: { ways: ['campus', 'post'], campuses: [], other: XSS } })],
      partners: [...[1, 2, 3, 4].map((n) => live('rk-' + n)), live('rk-5', { ...GOES, reach: { ways: ['visit'], campuses: ['uptm'] } }), live('rk-6', { ...GOES, reach: { ways: ['visit'], campuses: ['ukm'] } })],
    });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    check(/Wants to be a partner, no physical shop, Cheras/.test(await p.textContent('#queue')), 'the list on Today says there is no physical shop');
    const one = p.locator('#detail .rk-app');
    const text = () => one.textContent();
    check(/No physical shop\./.test(await one.locator('.rk-meta').textContent()) && /Goes to the student's place, meets on campus/.test(await text()) && !/null|undefined/.test(await text()), `and so does the application, with how it works (${await text()})`);
    check(await one.locator('.rk-map, .rk-spot').count() === 0 && !/already in our list|Open map/.test(await text()), 'nothing about a map or our list of shops');
    check(/delete the photo/.test(await text()) && decodeURIComponent(await one.getByRole('link', { name: 'Open WhatsApp' }).getAttribute('href')).startsWith('https://wa.me/60123456789?text=Hai') && /Tutup nombor kad pengenalan/.test(decodeURIComponent(await one.getByRole('link', { name: 'Open WhatsApp' }).getAttribute('href'))), 'the message that asks for the SSM certificate is ready');
    await p.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
    await press(one, 'Copy message');
    check(await says(p, 'Message copied.') && /sijil SSM/.test(await p.evaluate(() => window.__copied)), 'or can be copied');
    const approve = one.getByRole('button', { name: 'Approve', exact: true });
    check(await approve.isDisabled() && /UPTM already has 5 partners\. Remove it, or use the waiting list\./.test(await text()) && /UPTM: 5 of 5 partner places used\.UKM: 1 of 5 partner places used\./.test(await text()), 'shops of both kinds share the five places of a campus');
    await one.getByRole('button', { name: 'Remove UPTM, Cheras' }).click();
    check(await approve.isDisabled() && /To approve: check the SSM number, confirm the SSM address\./.test(await text()) && !/UPTM: /.test(await text()), 'without the full campus, both checks are left');
    await by(one, 'The SSM number is real').check(); await by(one, 'The SSM address is confirmed').check();
    check(await approve.isEnabled(), 'then it can be approved');
    api.fail = [409, { detail: 'full' }];
    await approve.click();
    check(await says(p, 'One of these campuses already has 5 partners. Remove it, or use the waiting list.'), 'a campus that filled up meanwhile is explained');
    await approve.click();
    await one.locator('.celebrate').waitFor();
    check(same(api.writes.filter((w) => w.path.startsWith('applications')).at(-1).body, { ssmChecked: true, addressChecked: true, shopId: null, campuses: ['ukm'] }), `approved with the campuses that are left, and no position (${JSON.stringify(api.writes.at(-2).body)})`);
    await press(p, 'Next thing');
    const two = p.locator('#detail .rk-app');
    check((await two.textContent()).includes(XSS) && /not on our list/.test(await two.textContent()), 'a typed campus is shown as text');
    await by(two, 'The SSM number is real').check(); await by(two, 'The SSM address is confirmed').check();
    check(await two.getByRole('button', { name: 'Approve', exact: true }).isDisabled() && /To approve: choose a campus\./.test(await two.textContent()), 'with no campus of ours it can only wait');
    await press(two, 'Waiting list'); await two.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'waitlist' }) && /Kampus anda belum ada dalam senarai kami/.test(await two.locator('.rk-bubble').textContent()), 'on the waiting list, with the reason in the message');
    await clean(p, errors, 'no premises');
    await ctx.close();
  },

  // It moves to other campuses, closes its premises or opens a shop.
  async moves(browser) {
    const asked = { ways: ['campus'], campuses: ['uptm', 'um'], other: 'Kampus Contoh' };
    const api = fakeApi({ partners: [live('rk-1', GOES), live('rk-2'), live('rk-3', GOES)], requests: [
      request('q1', 'address', 'Cheras, Kuala Lumpur', { ...GOES, reach: asked, nowReach: GOES.reach, nowLat: null, nowLon: null }),
      request('q2', 'address', 'Bangi, Selangor', { partnerId: 'rk-2', reach: { ways: ['visit'], campuses: ['ukm'], other: null } }),
      request('q3', 'address', '88, Jalan Baharu', { ...GOES, partnerId: 'rk-3', reach: null, nowReach: GOES.reach, nowLat: null, nowLon: null, lat: 3.15, lon: 101.75 })] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    const queue = await p.textContent('#queue');
    check(/Wants to change its campuses/.test(queue) && /Closed its premises/.test(queue) && /Opened a physical shop/.test(queue), 'the list says which of the three it is');
    const one = p.locator('#detail .rk-request');
    check(/UPTM, Cheras.*UKM, Bangi/.test(await one.locator('.rk-sides > div').first().textContent()) && /Meets on campus.*UPTM, Cheras.*UM, Kuala Lumpur.*Kampus Contoh, not on our list/.test(await one.locator('.rk-sides > div').last().textContent()) && await one.locator('.sp-still').count() === 0, `campuses now and asked for, without a map (${await one.locator('.rk-sides').textContent()})`);
    check(/UPTM: 2 of 5 partner places used\./.test(await one.textContent()), 'its own place is not counted against it');
    await one.getByRole('button', { name: 'Remove UM, Kuala Lumpur' }).click();
    await press(one, 'Change campuses and area');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'done', position: { campuses: ['uptm'], place: 'Cheras, Kuala Lumpur' } }) && /Students see it now/.test(await one.textContent()), `changed at once (${JSON.stringify(api.writes.at(-1).body)})`);
    await press(p, 'Next thing');
    check(/12, Jalan Contoh/.test(await one.textContent()) && await one.locator('.sp-still').count() === 1 && await one.getByRole('link', { name: 'Open WhatsApp' }).count() === 1 && await by(one, 'Area students see').inputValue() === 'Bangi', 'closing the premises: the old address, the SSM message and the area it wrote');
    await one.getByRole('button', { name: 'Remove UKM, Bangi' }).click();
    await press(one, 'Change to no physical shop');
    check(/Choose at least one campus\./.test(await one.textContent()) && !api.writes.some((w) => w.path === 'requests/q2'), 'a campus is needed');
    await by(one, 'Campuses it can reach').selectOption('ukm');
    api.fail = [409, { detail: 'full' }];
    await press(one, 'Change to no physical shop');
    check(await says(p, 'One of these campuses already has 5 partners. Remove it, or use the waiting list.'), 'a full campus is explained');
    await press(one, 'Change to no physical shop');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'done', position: { campuses: ['ukm'], place: 'Bangi, Selangor' } }), 'the premises are gone from the card');
    await press(p, 'Next thing');
    check(/88, Jalan Baharu/.test(await one.textContent()) && await one.locator('.sp-still').count() === 1 && await one.locator('.rr-campuses').count() === 0, 'a shop that opened: its address and pin');
    await press(one, 'Change address');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'done', position: { lat: 3.15, lon: 101.75, place: 'Cheras, Kuala Lumpur' } }), 'and it is a shop with premises from then on');
    await clean(p, errors, 'moves');
    await ctx.close();
  },

  // Added by the owner, and its four tabs.
  async 'goes, adding'(browser) {
    const api = fakeApi({ partners: [] });
    const { ctx, p, errors } = await open(browser, api);
    await press(p, 'Add a shop');
    const left = () => p.locator('.rk-left button').allTextContents();
    await p.getByRole('radio', { name: /^No physical shop/ }).check();
    check(await by(p, 'Address').isHidden() && await by(p, 'Position on the map').isHidden() && !await p.getByText('Is this shop already in our list?').isVisible() && same((await left()).slice(-3), ['How it gives its service', 'Campuses it can reach', 'Tick: SSM address confirmed']), `without premises other things are needed (${await left()})`);
    await press(p, 'Add this shop');
    check((await p.locator('.rk-error:visible').allTextContents()).slice(-2).join() === 'Choose at least one way.,Choose at least one campus.' && !api.writes.length, 'and each is named');
    for (const [k, v] of [['Shop name', 'Servis Contoh'], ['Contact name', 'A'], ['Contact WhatsApp number', '012-345 6789'], ['SSM number', '202601012345']]) await by(p, k).fill(v);
    await by(p, 'I checked this SSM number').check();
    await by(p, 'Receive laptops by post').check();
    check(/Post alone is not enough/.test(await p.textContent('#rakan')), 'post alone is not enough');
    await by(p, 'Meet on campus').check();
    await by(p, 'Campuses it can reach').selectOption('uptm');
    check(/UPTM: 0 of 5 partner places used\./.test(await p.textContent('#rakan')) && same(await left(), ['Tick: SSM address confirmed']), 'the places left at that campus show');
    await p.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
    await press(p, 'Copy message');
    check(await says(p, 'Message copied.') && /Servis Contoh.*sijil SSM/.test(await p.evaluate(() => window.__copied)), 'the message for the SSM certificate can be copied');
    await by(p, 'I confirmed the SSM address').check();
    await press(p, 'Add this shop');
    await p.locator('.rk-steps').waitFor();
    const { path: where, body } = api.writes.find((w) => w.path === 'partners');
    check(where === 'partners' && same(body.reach, { ways: ['campus', 'post'], campuses: ['uptm'] }) && !body.address && body.lat == null && body.shopId === null && body.ssmChecked && body.addressChecked, `it is added without an address (${JSON.stringify(body)})`);
    const words = await p.textContent('#rakan');
    check(/Service hours/.test(words) && !/Opening hours/.test(words), 'its card has service hours');
    check(same(await by(p, 'What the new photo shows').locator('option').evaluateAll((o) => o.map((x) => x.value)), ['service', 'laptops', 'parts', 'other']), 'and no shop front or counter to photograph');
    await by(p, 'Area').fill('Cheras'); await by(p, 'State').selectOption('Kuala Lumpur');
    const see = await p.textContent('.rk-preview');
    check(/No physical shop/.test(see) && /Around Cheras, Kuala Lumpur/.test(see) && !/Directions/.test(see), `the preview has the label, the area and no directions (${see})`);
    await press(p, 'Discard');
    await toTab(p, 'Private');
    check(await by(p, 'Address').isHidden() && await by(p, 'Same shop in our list').isHidden() && /SSM address checked/.test(await p.textContent('#rakan')), 'private details hold no address');
    await p.getByRole('button', { name: 'Remove UPTM, Cheras' }).click();
    await press(p, 'Save');
    check(/Choose at least one campus\./.test(await p.textContent('#rakan')) && api.writes.at(-1).path !== 'partners/rk-own/details', 'a campus stays needed');
    await by(p, 'Campuses it can reach').selectOption('ukm');
    await press(p, 'Save');
    check(await says(p, 'Details saved.') && same(api.writes.at(-1).body.reach, { ways: ['campus', 'post'], campuses: ['ukm'] }) && !api.writes.at(-1).body.address, 'and other campuses can be saved');
    await clean(p, errors, 'adding without premises');
    await ctx.close();

    const on = await open(browser, fakeApi({ partners: [live('rk-1', { ...GOES, hasPassword: true })] }));
    check(/Cheras, Kuala Lumpur, no physical shop/.test(await on.p.locator('.rk-open').textContent()), 'the list of shops tells them apart');
    await on.p.locator('.rk-open').click();
    const summary = await on.p.textContent('#rakan');
    check(!/Directions/.test(summary) && !/nearest campus/i.test(summary) && /Shown to students at UPTM, Cheras or UKM, Bangi/.test(summary) && !/Arah/.test(decodeURIComponent(await on.p.getByRole('link', { name: "Send last month's report" }).getAttribute('href'))), 'its summary has no directions, and says where the card shows');
    await clean(on.p, on.errors, 'summary without premises');
    await on.ctx.close();

    // A shop that closed its premises, changed by the owner.
    const closed = fakeApi({ partners: [live('rk-1', { shopId: 'o-n1' })] });
    const c = await open(browser, closed);
    await c.p.locator('.rk-open').click();
    await toTab(c.p, 'Private');
    check(await c.p.getByRole('link', { name: 'Open WhatsApp' }).isHidden(), 'a shop with premises is not asked for its certificate');
    await c.p.getByRole('radio', { name: /^No physical shop/ }).check();
    check(/ditukar kepada tanpa kedai fizikal/.test(decodeURIComponent(await c.p.getByRole('link', { name: 'Open WhatsApp' }).getAttribute('href'))), 'until the owner says it has none any more');
    await by(c.p, 'Meet on campus').check(); await by(c.p, 'Campuses it can reach').selectOption('ukm');
    await press(c.p, 'Save');
    check(await says(c.p, 'Details saved.') && same(closed.writes.at(-1).body.reach, { ways: ['campus'], campuses: ['ukm'] }) && closed.writes.at(-1).body.shopId === null && !('address' in closed.writes.at(-1).body), 'its address, pin and listing are let go');
    await clean(c.p, c.errors, 'closing in admin');
    await c.ctx.close();
  },

  async full(browser) {
    const api = fakeApi({ waiting: [app('a1', { address: 'https://www.google.com/maps/place/X/@3.1,101.7,17z/data=!3d3.1276!4d101.7374' })], partners: [1, 2, 3, 4, 5].map((n) => live('rk-' + n)) });
    const { ctx, p } = await open(browser, api, TODAY);
    const one = p.locator('.rk-app');
    await by(one, 'The SSM number is real').check(); await by(one, 'The address and pin match').check();
    check(await by(one, 'Position on the map').inputValue() === '3.1276, 101.7374', 'the position is read from a full Google Maps link');
    check(await one.getByRole('button', { name: 'Approve', exact: true }).isDisabled() && /already has 5 partners within 10 km\. Use the waiting list\./.test(await one.textContent()), 'five partners near a campus: Approve stays shut and says why');
    await press(one, 'Waiting list'); await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'waitlist' }), 'and the waiting list works');
    await ctx.close();
  },

  async shop(browser) {
    const api = fakeApi({ partners: [partner('rk-1', { draft: { ...structuredClone(EMPTY), name: 'Laptop Contoh' } })] });
    const { ctx, p, errors } = await open(browser, api);
    const row = p.locator('.rk-open');
    check(/Still needed: area, opening hours, services/.test(await row.textContent()), `the list says what is missing (${await row.textContent()})`);
    await row.click();
    const publish = p.getByRole('button', { name: 'Publish', exact: true });
    check(await publish.isDisabled(), 'an unfinished page cannot be published');
    check(await p.evaluate(() => document.activeElement.className) === 'rk-title', 'focus moves to the shop name');
    await toTab(p, 'Shop card');
    await by(p, 'Area').fill('Cheras');
    for (const d of ['Monday', 'Tuesday']) await by(p, d).check();
    await by(p, 'Tuesday closes').fill('09:00');
    await by(p, 'Format and install Windows').check(); await by(p, 'Install SSD').check();
    await by(p, 'Format and install Windows, price from, RM').fill('RM50');
    await by(p, 'Offer in Malay').fill('10% diskaun'); await by(p, 'Code').fill('ut');
    await by(p, 'Phone number to call').fill('123');
    check(await by(p, 'State').inputValue() === '', 'an area saved without a state leaves the State box to choose');
    await press(p, 'Save');
    const said = await p.locator('.rk-error:visible').allTextContents();
    check(same(said, ['Choose the state.', 'Enter a Malaysian phone number.', 'Closing time must be after opening time, on the same day.', 'Enter a code of 3 to 12 letters and numbers.']) && !api.writes.length, `mistakes are named beside the field, nothing is sent (${said.join(' / ')})`);
    await by(p, 'State').selectOption('Kuala Lumpur'); await by(p, 'Tuesday closes').fill('18:00'); await by(p, 'Code').fill('uptm10'); await by(p, 'Phone number to call').fill('03-9123 4567');

    await by(p, 'What the new photo shows').selectOption('counter');
    const big = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1200; c.getContext('2d').fillRect(0, 0, 2400, 1200); return c.toDataURL('image/png').split(',')[1]; });
    await by(p, 'Add a photo').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from(big, 'base64') });
    await p.waitForFunction(() => document.querySelector('.rk-photos img'));
    const up = api.writes.at(-1);
    check(up.path === 'partners/rk-1/photos?label=counter' && up.type === 'image/jpeg' && up.bytes[0] === 0xff && up.bytes[1] === 0xd8 && up.admin === '1', 'a photo is shrunk to a JPEG and sent with its label');
    check(await by(p, 'Area').inputValue() === 'Cheras', 'adding a photo keeps what was being typed');
    await press(p, 'Back to shops');
    check(await says(p, 'Save or discard your changes first.') && await by(p, 'Area').inputValue() === 'Cheras', 'going back with unsaved changes stays here');
    await press(p, 'Save');
    check(await says(p, 'Shop card saved.'), 'the shop card is saved');
    const d = api.writes.at(-1).body;
    check(d.rev === 2 && same(d.content, { name: 'Laptop Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo 10:00-19:00; Tu 10:00-18:00; We-Su off', phone: '03-9123 4567', whatsapp: '012-345 6789', services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: null }], pricesOn: null, offer: { ms: '10% diskaun', en: null, code: 'UPTM10' }, photos: [{ id: 'c'.repeat(32), label: 'counter' }] }), `exactly what was typed is sent (${JSON.stringify(d)})`);
    check(await p.locator('.rk-parts').getByRole('button', { name: 'Date the prices were confirmed', exact: true }).isVisible() && await publish.isDisabled(), 'prices need the date they were confirmed');
    await by(p, 'Date the shop confirmed these prices').fill('2026-12-23');
    check(!await publish.isVisible() && /Save or discard your changes before you publish/.test(await p.textContent('#rakan')), 'unsaved changes cannot be published');
    await press(p, 'Save'); await says(p, 'Shop card saved.');
    await p.waitForFunction(() => [...document.querySelectorAll('main .primary')].some((b) => !b.disabled));
    api.partners[0].rev++;
    await publish.click();
    check(await says(p, 'This shop was changed in another tab. This is the newest version.') && api.partners[0].state === 'draft', 'a change made in another tab is not published unseen; the newest version opens');
    await publish.click();
    check(await says(p, 'Published. Students can see this shop now.') && same(api.writes.at(-1).body, { rev: 5 }), `Publish sends the version on screen (${JSON.stringify(api.writes.at(-1).body)})`);
    check(/Free until 24 Mar 2027/.test(await p.textContent('#rakan')) && await publish.count() === 0, 'then it is live, with nothing left to publish');
    await clean(p, errors, 'shop page');
    await ctx.close();
  },

  // On a phone the menu lies over the bottom of the page. A question that opens
  // there must come up above it, or the shop looks ended while it is not.
  async covered(browser) {
    for (const height of [664, 844]) {
      const { ctx, p } = await open(browser, fakeApi({ partners: [live('rk-1')] }), { width: 390 });
      await p.setViewportSize({ width: 390, height });
      await p.locator('.rk-open').click();
      await toTab(p, 'Private');
      for (const name of ['End partnership', 'Take off the site']) {
        await p.locator('.rk-acts').getByRole('button', { name, exact: true }).first().click();
        const seen = await p.waitForFunction((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 2)); }, await p.evaluateHandle(() => document.activeElement), { timeout: 2000 }).then(() => true, () => false);
        check(seen, `390x${height}: after ${name}, the button that confirms it is above the menu`);
        await p.locator('.rk-ask:visible').getByRole('button', { name: 'Keep it' }).click();
      }
      await ctx.close();
    }
  },

  async far(browser) {
    const api = fakeApi({ partners: [partner('rk-1', { lat: 5.5185, lon: 100.5349, draft: { ...structuredClone(EMPTY), name: 'Kedai Jauh' } }), live('rk-2')] });
    const { ctx, p, errors } = await open(browser, api);
    const rows = p.locator('.rk-open');
    await rows.filter({ hasText: 'Kedai Jauh' }).click();
    const note = await p.locator('.rk-far').textContent();
    check(note === 'The nearest campus is USM, 31.6 km away. Students see this card when they search for its area or use their own location within 10 km of the shop.', `before publishing, a far shop says who will see it (${note})`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/far-admin.png`, fullPage: true });
    await press(p, 'Back to shops');
    await rows.filter({ hasNotText: 'Kedai Jauh' }).first().click();
    await p.locator('.rk-title').waitFor();
    check(await p.locator('.rk-far').count() === 0, 'a shop near a campus does not');
    await clean(p, errors, 'far shop');
    await ctx.close();
  },

  async period(browser) {
    const api = fakeApi({ partners: [live('rk-1'), partner('rk-2', { state: 'ended', endedOn: '2026-12-01' })] });
    const { ctx, p, errors } = await open(browser, api);
    check(/Free until 1 Mar 2027\. Ask if the prices are still right/.test(await p.locator('.rk-open').first().textContent()), 'prices confirmed 3 months ago are pointed out');
    await p.locator('.rk-open').first().click();
    const report = decodeURIComponent(await p.getByRole('link', { name: "Send last month's report" }).getAttribute('href'));
    await toTab(p, 'Shop card');
    check(await by(p, 'Sunday').isChecked() === false && await by(p, 'Saturday closes').inputValue() === '19:00' && await by(p, 'Phone number to call').inputValue() === '03-9123 4567', 'a saved card fills the form');
    check(/laporan November 2026 untuk Laptop Contoh/.test(report) && /Kad dibuka: 61\. WhatsApp: 9\. Arah: 17\. Telefon: 4\. Kod dilihat: 5\./.test(report), `last month's report is ready to send (${report.slice(30, 110)})`);
    await p.locator('.rk-photos li').nth(1).getByRole('button', { name: 'Make main' }).click();
    await press(p, 'Save'); await says(p, 'Shop card saved.');
    check(same(api.writes.at(-1).body.content.photos.map((x) => x.id[0]), ['b', 'a']) && same({ ...api.writes.at(-1).body.content, photos: 0, phone: 0, whatsapp: 0 }, { ...FULL, photos: 0, phone: 0, whatsapp: 0 }), 'another photo can be the main one, the rest stays as it was');
    await p.getByRole('button', { name: 'Publish changes' }).waitFor();
    check(/Students see the old version until you publish/.test(await p.textContent('#rakan')), 'a live card keeps its old version until published');
    await toTab(p, 'Period');
    await by(p, 'Plan').selectOption('paid');
    await by(p, 'Last day').fill('');
    await press(p, 'Save');
    check(same(await p.locator('.rk-error:visible').allTextContents(), ['Enter the amount.', 'Choose the date.', 'Choose the last day.']), 'a paid period needs an amount and a date');
    await by(p, 'Amount paid, RM').fill('30'); await by(p, 'Paid on').fill('2026-12-24'); await by(p, 'Last day').fill('2027-04-01');
    await press(p, 'Save'); await says(p, 'Period saved.');
    check(same(api.writes.at(-1).body, { plan: 'paid', endsOn: '2027-04-01', amountRm: 30, paidOn: '2026-12-24' }) && /Paid until 1 Apr 2027/.test(await p.textContent('#rakan')), 'and is saved');
    await toTab(p, 'Private');
    await by(p, 'Your notes').fill('Hubungi pagi'); await press(p, 'Save'); await says(p, 'Details saved.');
    check(api.writes.at(-1).body.notes === 'Hubungi pagi' && api.writes.at(-1).body.lat === 3.13 && api.writes.at(-1).body.shopId === null, 'private details are saved');
    await press(p, 'End partnership');
    const n = api.writes.length;
    await p.locator('.rk-ask:visible').getByRole('button', { name: 'End partnership' }).click();
    check(await says(p, 'Partnership ended.') && api.writes.length === n + 1, 'ending asks first');
    await press(p, 'Delete everything');
    await p.locator('.rk-ask:visible').getByRole('button', { name: 'Delete everything' }).click();
    check(await says(p, 'Shop deleted.') && await p.locator('.rk-open').count() === 1, 'an ended shop can be deleted');

    await clean(p, errors, 'period');
    await ctx.close();
  },

  // Adding a shop by hand: what is missing, the position, shops already listed.
  async adding(browser) {
    const api = fakeApi({ partners: [] });
    const { ctx, p, errors } = await open(browser, api);
    await press(p, 'Add a shop');
    const go = p.getByRole('button', { name: 'Add this shop' });
    const left = () => p.locator('.rk-left button').allTextContents();
    const error = () => p.locator('.rk-error:visible').allTextContents();
    const spot = by(p, 'Position on the map');
    check((await left()).length === 8 && !(await error()).length, `what is needed is listed from the start, without errors (${await left()})`);
    await go.click();
    check(same(await error(), ['Enter the shop name.', 'Enter a name.', 'Enter a Malaysian phone number.', 'Enter the SSM number.', 'Enter the address.', 'Choose the position on the map, or paste the two numbers.']) && await p.evaluate(() => document.activeElement.labels[0].textContent) === 'Shop name' && !api.writes.length, `pressing Add names each mistake and goes to the first (${(await error()).join(' / ')})`);
    await p.locator('.rk-left').getByRole('button', { name: 'SSM number', exact: true }).click();
    check(await p.evaluate(() => document.activeElement.labels[0].textContent) === 'SSM number', 'an item in the list goes to its box');
    for (const [k, v] of [['Shop name', 'Kedai Bintang'], ['Contact name', 'A'], ['Contact WhatsApp number', '012-345 6789'], ['SSM number', '202601012345'], ['Address', 'Jalan 1']]) await by(p, k).fill(v);
    await by(p, 'I checked this SSM number').check(); await by(p, 'I confirmed the address and the pin').check();
    check(same(await left(), ['Position on the map']), 'the list gets shorter');
    await spot.fill('8.426036, 14.312378');
    check(/outside Malaysia/.test((await error()).join()) && await p.locator('.rk-map:visible').count() === 0 && !await p.getByRole('button', { name: 'Swap the numbers' }).isVisible(), 'a place outside Malaysia is called that');
    await spot.fill('Jalan 1'); await spot.blur();
    check(/No position found/.test((await error()).join()), 'text without a position too');
    await spot.fill('101.7374, 3.1276');
    check(/wrong order/.test((await error()).join()), 'and swapped numbers');
    await press(p, 'Swap the numbers');
    check(await spot.inputValue() === '3.1276, 101.7374' && !(await error()).length && await p.locator('.rk-map').isVisible() && !(await left()).length, 'one tap puts them right; the pin shows on a map');
    check(/from UPTM\. 0 of 5 partner places used/.test(await p.textContent('#rakan')), 'with the nearest campus and its places');
    const listed = p.getByRole('group', { name: 'Is this shop already in our list?' });
    check(same(await listed.locator('label').allTextContents(), ['Yes, Bintang Komputer, 16 m away', 'No, it is a new shop']) && await by(listed, 'No, it is a new shop').isChecked(), `only listed shops near the pin are offered, none chosen (${await listed.locator('label').allTextContents()})`);
    await by(listed, 'Yes, Bintang Komputer, 16 m away').check();
    check(/takes the place of Bintang Komputer/.test(await p.textContent('#rakan')), 'choosing one says what happens to it');
    await by(p, 'Shop name').fill('Kedai Bintang 2');
    check(await by(listed, 'Yes, Bintang Komputer, 16 m away').isChecked(), 'the choice stays while other boxes change');
    await spot.fill('3.2, 101.7');
    await spot.fill('3.1276, 101.7374');
    check(await by(listed, 'No, it is a new shop').isChecked(), 'but not when the pin moves away from that shop');
    await go.click();
    check(await says(p, 'Shop added. It is not published yet.'), 'the shop is added');
    const [made, card] = api.writes.slice(-2);
    check(made.path === 'partners' && same(made.body, { contactName: 'A', contactPhone: '012-345 6789', ssm: '202601012345', address: 'Jalan 1', lat: 3.1276, lon: 101.7374, shopId: null, notes: '', ssmChecked: true, addressChecked: true, agreedOn: '2026-12-24' }) && card.path === 'partners/rk-own/draft' && card.body.rev === 1 && card.body.content.name === 'Kedai Bintang 2' && card.body.content.whatsapp === '60123456789', `with its name on the card (${JSON.stringify(card)})`);
    check(await p.textContent('.rk-title') === 'Kedai Bintang 2', 'and its page opens');

    // From added to live.
    const steps = p.locator('.rk-steps');
    const publish = steps.getByRole('button', { name: 'Publish', exact: true });
    check(/2 steps to go live/.test(await steps.textContent()) && await publish.isDisabled(), 'the page says what is left before it is live');
    check(same(await steps.locator('.rk-parts button').allTextContents(), ['Shop name, done', 'Area', 'Opening hours', 'WhatsApp number, done', 'Services', 'Photos (optional)', 'Student offer (optional)']), `part by part (${await steps.locator('.rk-parts button').allTextContents()})`);
    await toTab(p, 'Summary');
    await steps.getByRole('button', { name: 'Opening hours' }).click();
    check(await p.evaluate(() => document.activeElement.labels[0].textContent) === 'Monday', 'a part goes straight to its box on the card');
    await steps.getByRole('button', { name: 'Student offer (optional)' }).click();
    check(await p.evaluate(() => document.activeElement.labels[0].textContent) === 'Offer in Malay', 'the offer too');
    await by(p, 'Area').fill('Cheras'); await by(p, 'State').selectOption('Kuala Lumpur'); await by(p, 'Monday').check(); await by(p, 'Install SSD').check();
    check(!await publish.isVisible() && /Save or discard your changes before you publish/.test(await steps.textContent()), 'nothing is published while changes are unsaved');
    await press(p, 'Save'); await says(p, 'Shop card saved.');
    check(/1 step to go live/.test(await steps.textContent()) && await publish.isEnabled(), 'then only Publish is left');
    await press(steps, 'Send login link');
    await steps.locator('.rk-bubble').waitFor();
    check(api.writes.at(-1).path === 'partners/rk-own/link' && /siswaspecs\.com\/rakan#/.test(await steps.textContent()), 'or the shop fills it in with its login link');
    await publish.click();
    check(await says(p, 'Published. Students can see this shop now.') && await steps.count() === 0 && await p.locator('.rk-head .badge').textContent() === 'Live', 'published: Live, and the steps are gone');
    await clean(p, errors, 'adding');
    await ctx.close();

    // The shop is there but its name could not be saved: say so, never add it twice.
    const half = fakeApi({ partners: [] });
    const two = await open(browser, half);
    await press(two.p, 'Add a shop');
    for (const [k, v] of [['Shop name', 'B'], ['Contact name', 'A'], ['Contact WhatsApp number', '012-345 6789'], ['SSM number', '202601012345'], ['Address', 'Jalan 1'], ['Position on the map', '3.13, 101.74']]) await by(two.p, k).fill(v);
    await by(two.p, 'I checked this SSM number').check(); await by(two.p, 'I confirmed the address and the pin').check();
    await two.ctx.route('**/admin-api/partners/rk-own/draft', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }));
    await two.p.getByRole('button', { name: 'Add this shop' }).click();
    check(await says(two.p, 'Shop added, but its name was not saved. Add it on the card.') && await two.p.locator('.rk-steps').isVisible() && half.partners.length === 1, 'when only the name fails, the shop still opens and the owner is told');
    await two.ctx.close();

    // Added, then the connection drops: the owner must hear that it is there.
    const cut = fakeApi({ partners: [] });
    const three = await open(browser, cut);
    await press(three.p, 'Add a shop');
    for (const [k, v] of [['Shop name', 'B'], ['Contact name', 'A'], ['Contact WhatsApp number', '012-345 6789'], ['SSM number', '202601012345'], ['Address', 'Jalan 1'], ['Position on the map', '3.13, 101.74']]) await by(three.p, k).fill(v);
    await by(three.p, 'I checked this SSM number').check(); await by(three.p, 'I confirmed the address and the pin').check();
    let drop = true;
    await three.ctx.route('**/admin-api/partners', (r) => { if (r.request().method() === 'GET' && drop) { drop = false; return r.abort(); } return r.fallback(); });
    await three.p.getByRole('button', { name: 'Add this shop' }).click();
    check(await says(three.p, 'Shop added. Open it from the list of shops to go on.') && cut.partners.length === 1, 'and when the connection drops after adding, it is still said to be added');
    await three.ctx.close();
  },

  async changes(browser) {
    const draft = { ...structuredClone(FULL), name: XSS, services: [{ key: 'windows', priceRm: 55 }, { key: 'screen', priceRm: null }, { key: 'ssd', priceRm: 45 }], photos: [FULL.photos[1], { id: 'c'.repeat(32), label: 'service' }] };
    const api = fakeApi({ partners: [
      live('rk-1', { sentAt: '2026-12-24T03:02:00Z', draft, hasPassword: true }),
      partner('rk-2', { sentAt: '2026-12-24T03:30:00Z', draft: { ...structuredClone(FULL), name: 'Kedai Baharu' }, contactPhone: '60199999999' }),
      live('rk-3')] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    check(await tab(p) === 2, 'the tab counts changes too');
    const one = p.locator('#detail .rk-change');
    const rows = () => one.locator('.rk-diff tbody tr:visible').evaluateAll((trs) => trs.map((r) => [...r.cells].map((c) => c.textContent)));
    check(await one.count() === 1 && same(await rows(), [['Shop nameChanged', 'Laptop Contoh', XSS], ['Format and install WindowsChanged', 'RM50', 'RM55'], ['Install SSDNew', 'Not listed', 'RM45']]), `old and new side by side, only what changed, as text (${JSON.stringify(await rows())})`);
    await press(one, 'See all 3 prices');
    check((await rows()).length === 4 && await one.getByRole('button', { name: 'Show only what changed' }).getAttribute('aria-expanded') === 'true', 'the other prices are one tap away');
    check(await one.locator('.rk-photos').count() === 2 && /Service area, New/.test(await one.textContent()), 'both sets of photos, the new one marked');
    await press(one, 'Reject');
    check(!api.writes.length && await p.evaluate(() => document.activeElement.tagName) === 'INPUT', 'Reject asks for a reason first');
    await press(one, 'Reject changes');
    check(/Write what the shop should fix\./.test(await one.textContent()) && !api.writes.length, 'and needs one');
    await by(one, 'Reason').fill('Harga SSD tersilap');
    await press(one, 'Reject changes');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { rev: 4, reason: 'Harga SSD tersilap' }) && /Harga SSD tersilap\. Apa yang anda isi/.test(await one.locator('.rk-bubble').textContent()) && await tab(p) === 1, 'the shop gets the reason; the count drops');
    await press(one, 'Undo');
    await one.getByRole('button', { name: 'Approve', exact: true }).waitFor();
    check(same(api.writes.at(-1).body, { rev: 4, reason: null }) && await tab(p) === 2, 'a rejection can be undone');
    await press(one, 'Approve');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { rev: 4 }) && api.partners[0].live.services[0].priceRm === 55 && /Students see the new version now/.test(await one.textContent()), 'Approve publishes the version on screen');
    await press(p, 'Next thing');
    const two = one;
    check(await two.locator('h3').textContent() === 'Kedai Baharu', 'then the next change');
    check(/New page, sent/.test(await two.textContent()) && await two.locator('.rk-diff thead th').count() === 1 && /Opening hours/.test(await two.textContent()) && /starts the 3 free months/.test(await two.textContent()), 'a new shop shows everything it filled in');
    api.partners[1].rev++;
    await press(two, 'Approve');
    check(await says(p, 'The shop changed this again. The list has been loaded again.') && await tab(p) === 1, 'a page changed in the meantime is not published unseen');
    await press(two, 'Approve');
    await two.locator('.rk-done').waitFor();
    check(/kini dipaparkan/.test(await two.locator('.rk-bubble').textContent()) && await tab(p) === 0, 'a new shop is told that its card is live');
    await clean(p, errors, 'changes');
    await ctx.close();
  },

  async requests(browser) {
    const api = fakeApi({ partners: [live('rk-1', { hasPassword: true })], requests: [request('q1', 'password', null, { shopName: XSS }), request('q2', 'number', '601123456789'), request('q3', 'address', 'javascript:alert(1)'), request('q4', 'continue', null)] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    const one = p.locator('#detail .rk-request');
    check(await tab(p) === 4 && await one.count() === 1 && await p.locator('#detail .primary').count() === 1, 'every request counts; one open, with one gold button');
    check((await one.textContent()).includes(XSS) && /goes to 012-345 6789, the number you confirmed/.test(await one.textContent()), 'a forgotten password: which number the link goes to');
    await press(one, 'Dismiss');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1), { ...api.writes.at(-1), path: 'requests/q1', body: { status: 'dismissed' } }) && await tab(p) === 3, 'Dismiss changes nothing for the shop');
    await press(one, 'Undo');
    await one.getByRole('button', { name: 'Send new link' }).waitFor();
    check(same(api.writes.at(-1).body, { status: 'open' }) && await tab(p) === 4, 'and can be undone');
    api.fail = [500, {}];
    await press(one, 'Send new link');
    await press(one, 'Try again');
    const wa = one.getByRole('link', { name: 'Open in WhatsApp' });
    const href = decodeURIComponent(await wa.getAttribute('href'));
    check(href.startsWith('https://wa.me/60123456789?text=') && href.endsWith(`#${CODE}.k`) && /abaikan mesej ini/.test(href) && await tab(p) === 3, 'the new link goes to the confirmed number; a failure can be tried again');
    await press(p, 'Next thing');
    const two = one;
    check(/012-345 6789/.test(await two.textContent()) && /011-2345 6789/.test(await two.textContent()) && /Call the old number/.test(await two.textContent()), 'a new number: old and new, and a reminder to call');
    api.fail = [409, { detail: 'number in use' }];
    await press(two, 'Change number');
    check(await says(p, 'Another partner already logs in with that number.'), 'a number in use is refused, and why');
    await press(two, 'Change number');
    await two.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'done' }) && /now logs in with 011-2345 6789/.test(await two.textContent()), 'then it is changed');
    await press(p, 'Next thing');
    check((await one.getByRole('link', { name: 'Search the address' }).getAttribute('href')).startsWith('https://www.google.com/maps/search/'), 'an address is only searched for');
    await p.locator('#queue').getByRole('button', { name: /Wants to continue/ }).click();
    await press(one, 'Open shop page');
    await p.locator('.rk-title').waitFor();
    check(await p.textContent('.rk-title') === 'Laptop Contoh', 'the shop page opens from a request');
    await toTab(p, 'Private');

    const login = p.locator('#rakan .card', { has: p.getByRole('heading', { name: 'Login', exact: true }) });
    check(/logs in with 011-2345 6789 and its own password/.test(await login.textContent()), 'the shop page says how the shop logs in');
    await press(login, 'Make a new password link');
    await login.locator('.rk-bubble').waitFor();
    check(api.writes.at(-1).path === 'partners/rk-1/link' && await p.locator('#rakan .primary:visible').count() === 0, 'a link can be made there too');
    await press(login, 'Log out everywhere');
    await login.locator('.rk-ask').getByRole('button', { name: 'Log out everywhere' }).click();
    check(await says(p, 'Logged out everywhere.') && api.writes.at(-1).path === 'partners/rk-1/logout', 'and the shop logged out everywhere, after asking');
    await clean(p, errors, 'requests');
    await ctx.close();
  },

  async trouble(browser) {
    const off = await open(browser, fakeApi({ off: true }));
    check(await off.p.textContent('#rakan') === 'Rakan is not set up yet.' && await tab(off.p) === 0, 'before the database step: "Rakan is not set up yet."');
    await off.ctx.close();
    const api = fakeApi({ down: true, waiting: [app('a1', { status: 'info' })] });
    const { ctx, p } = await open(browser, api);
    check(/Couldn't load\./.test(await p.textContent('#rakan')), 'a failed load says so');
    api.down = false;
    await press(p.locator('#rakan'), 'Try again');
    await p.locator('.rk-hold summary').click();
    check(await p.locator('.rk-app').isVisible(), 'and can be tried again');
    api.waiting = [];
    await press(p, 'Waiting list');
    check(await says(p, 'That was already handled. The list has been loaded again.') && await p.waitForFunction(() => !document.querySelector('.rk-loading, .rk-hold')).then(() => true, () => false), 'an application handled elsewhere reloads the list');
    await ctx.close();
  },

  async list(browser) {
    const api = fakeApi({ waiting: [app('a1')], partners: [live('rk-1'),
      live('rk-2', { endsOn: '2027-01-05', draft: { ...structuredClone(FULL), name: 'Teknik Bangi', place: 'Bangi, Selangor' }, live: { ...structuredClone(FULL), name: 'Teknik Bangi', place: 'Bangi, Selangor', pricesOn: '2026-12-01' } }),
      partner('rk-3', { draft: { ...structuredClone(EMPTY), name: XSS } }),
      live('rk-4', { state: 'stopped', endsOn: '2026-12-01', draft: { ...structuredClone(FULL), name: 'Lama Satu' }, live: { ...structuredClone(FULL), name: 'Lama Satu' } }),
      partner('rk-5', { state: 'ended', endedOn: '2026-12-02', draft: { ...structuredClone(FULL), name: 'Lama Dua' } })] });
    const { ctx, p, errors } = await open(browser, api);
    const names = () => p.locator('.rk-names strong').evaluateAll((e) => e.map((x) => x.textContent));
    const row = (n) => p.locator('.rk-open').nth(n);
    check((await names()).length === 5 && /Laptop Contoh.*Cheras, Kuala Lumpur.*Live.*Free until 1 Mar 2027\. Ask if the prices are still right.*86 opened.*this month/.test(await row(0).textContent()), `a shop in one row (${await row(0).textContent()})`);
    check((await names())[2] === XSS && /Still needed: area/.test(await row(2).textContent()), 'a name is shown as text');
    const left = await p.locator('.rk-life').evaluateAll((e) => e.map((x) => [Math.round(100 * x.firstChild.getBoundingClientRect().width / x.getBoundingClientRect().width), x.classList.contains('soon')]));
    check(same(left, [[74, false], [34, true]]), `how much time is left, red near the end (${JSON.stringify(left)})`);
    check(/1 thing from shops waits on Today/.test(await p.textContent('#rakan')), 'what waits on Today is pointed out');
    const find = by(p, 'Find a shop');
    await find.fill('  BANGI ');
    check(same(await names(), ['Teknik Bangi']) && await p.textContent('#rakan [role=status]') === '1 shop', 'searching by area, whatever the case');
    await find.fill('contoh');
    check(same(await names(), ['Laptop Contoh']) && await find.evaluate((e) => e === document.activeElement), 'and by name, without losing the box');
    await find.fill('zzz');
    check(/No shop matches\./.test(await p.textContent('.rk-partners')), 'nothing found says so');
    await press(p, 'Show all shops');
    check((await names()).length === 5 && await find.inputValue() === '' && await find.evaluate((e) => e === document.activeElement), 'and shows everything again');
    const group = p.getByRole('group', { name: 'Shops shown' });
    for (const [name, want] of [['Live', ['Laptop Contoh', 'Teknik Bangi']], ['Ending soon', ['Teknik Bangi']], ['Not published', [XSS]], ['Ended', ['Lama Satu', 'Lama Dua']]]) {
      await press(group, name);
      check(same(await names(), want) && await group.getByRole('button', { name, exact: true }).getAttribute('aria-pressed') === 'true', `${name}: ${await names()}`);
    }
    await press(group, 'Ending soon');
    await row(0).click();
    check(await p.textContent('.rk-title') === 'Teknik Bangi' && !await p.getByRole('button', { name: 'Add a shop' }).isVisible(), 'the shop opens');
    await press(p, 'Back to shops');
    check(same(await names(), ['Teknik Bangi']) && await row(0).evaluate((e) => e === document.activeElement), 'going back keeps the filter and the place');
    await p.getByRole('link', { name: 'Open Today' }).click();
    check(await p.locator('#detail .rk-app').waitFor().then(() => true, () => false), 'the line leads to Today');
    await clean(p, errors, 'list');
    await ctx.close();
    const none = await open(browser, fakeApi());
    check(await none.p.locator('.rk-empty img').evaluate((i) => i.decode().then(() => i.naturalWidth > 0, () => false)) && /No partner shops yet/.test(await none.p.textContent('.rk-empty')) && await none.p.getByLabel('Find a shop').count() === 0 && await none.p.getByRole('button', { name: 'Add a shop' }).isVisible(), 'no shops yet: the mascot, what to expect, and how to add one');
    await none.ctx.close();
  },

  async tabs(browser) {
    const api = fakeApi({ partners: [live('rk-1', { hasPassword: true, sentAt: '2026-12-24T03:02:00Z' }), partner('rk-2')] });
    const { ctx, p, errors } = await open(browser, api);
    await p.locator('.rk-open').first().click();
    const on = () => p.getByRole('tab', { selected: true }).textContent();
    check(same(await p.getByRole('tab').allTextContents(), ['Summary', 'Shop card', 'Period', 'Private']) && await on() === 'Summary', 'four tabs, Summary first');
    const sum = await p.locator('.rk-versus').innerText();
    check(/Opened\s+86\s+\/ 61/.test(sum) && /Code views\s+0\s+\/ 5/.test(sum) && /Up from last month/.test(await p.textContent('#rakan')), `this month beside last month (${sum.replace(/\s+/g, ' ')})`);
    check(/sent changes/.test(await p.textContent('#rakan')) && await p.getByRole('link', { name: 'Check them on Today' }).getAttribute('href') === '#today', 'changes the shop sent are pointed out');
    check(await p.getByRole('link', { name: "Send last month's report" }).count() === 1 && await p.getByLabel('Shop name').count() === 0, 'the rest waits in its own tab');
    await p.getByRole('link', { name: 'Check them on Today' }).click();
    await press(p.locator('#detail'), 'Approve'); await p.locator('#detail .rk-done').waitFor();
    await p.waitForFunction(() => document.querySelector('#due').hidden);
    await p.waitForTimeout(300);
    check(await p.locator('#detail .rk-done').isVisible(), 'approving keeps you on Today');
    await at(p, 'Shops');
    check(await p.waitForFunction(() => /Laptop Contoh/.test(document.querySelector('.rk-title').textContent) && !/sent changes/.test(document.querySelector('#rakan').textContent)).then(() => true, () => false), 'approved there, the shop page here is up to date');
    await p.getByRole('tab', { name: 'Summary' }).focus();
    await p.keyboard.press('ArrowRight');
    check(await on() === 'Shop card' && await p.evaluate(() => document.activeElement.textContent) === 'Shop card' && await by(p, 'Shop name').isVisible(), 'the arrow keys move between tabs');
    await p.keyboard.press('End'); check(await on() === 'Private', 'End goes to the last');
    check(await p.getByRole('tab').evaluateAll((e) => e.filter((x) => x.tabIndex === 0).length) === 1 && await p.getByRole('tabpanel').getAttribute('aria-labelledby') === await p.getByRole('tab', { selected: true }).getAttribute('id'), 'one stop for the Tab key; the panel is named');
    await toTab(p, 'Summary');
    await press(p, 'Edit the card');
    check(await on() === 'Shop card', 'Edit the card opens its tab');
    await press(p, 'Back to shops');
    await p.locator('.rk-open').nth(1).click();
    check(/Numbers start when the shop goes live/.test(await p.textContent('#rakan')) && await p.locator('.rk-versus').count() === 0, 'a new shop has no numbers yet');
    await clean(p, errors, 'tabs');
    await ctx.close();
  },

  async preview(browser) {
    const api = fakeApi({ partners: [live('rk-1'), partner('rk-2', { draft: { ...structuredClone(FULL), pricesOn: '2026-08-23' } })] });
    const { ctx, p, errors } = await open(browser, api);
    await p.locator('.rk-open').first().click(); await toTab(p, 'Shop card');
    const see = p.locator('.rk-preview');
    const text = () => see.innerText().then((t) => t.replace(/\s+/g, ' '));
    check(/Laptop Contoh Cheras, Kuala Lumpur/.test(await text()) && /10% diskaun/.test(await text()) && /Format and install Windows RM50 Replace screen By quote/.test(await text()) && /WhatsApp Directions Call/.test(await text()) && /Monday to Saturday/.test(await text()), `the card as students see it (${await text()})`);
    check((await see.locator('img').getAttribute('src')).endsWith('a'.repeat(32) + '-card.webp'), 'with its main photo');
    await by(p, 'Shop name').fill(XSS);
    check(await see.locator('h3').textContent() === XSS && await see.locator('img').count() === 1, 'typing changes it at once, always as text');
    await by(p, 'Format and install Windows, price from, RM').fill('65');
    await by(p, 'Offer in English').fill('10% off labour');
    await by(p, 'Phone number to call').fill('');
    await by(p, 'Replace screen').uncheck(); await by(p, 'State').selectOption('Selangor');
    const now = await text();
    check(/RM65/.test(now) && /10% off labour/.test(now) && !/diskaun/.test(now) && !/Call/.test(now) && !/Replace screen/.test(now) && /Cheras, Selangor/.test(now), `so do prices, the offer, buttons and place (${now})`);
    await by(p, 'Offer in English').fill(''); await by(p, 'Offer in Malay').fill('');
    check(await see.locator('.rk-offer').count() === 0, 'no offer, no box');
    await p.locator('.rk-photos li').nth(1).getByRole('button', { name: 'Make main' }).click();
    check((await see.locator('img').getAttribute('src')).endsWith('b'.repeat(32) + '-card.webp'), 'another main photo shows too');
    check(await see.locator('a, button').count() === 0 && !api.writes.length, 'nothing in the preview can be pressed, nothing was sent');
    await press(p, 'Discard'); await press(p, 'Back to shops');
    await p.locator('.rk-open').nth(1).click();
    check(/Format and install Windows Ask the shop/.test(await text()), `prices older than 4 months are not shown, as on the site (${await text()})`);
    await clean(p, errors, 'preview');
    await ctx.close();
  },

  async save(browser) {
    const api = fakeApi({ partners: [live('rk-1', { hasPassword: true, endsOn: '2027-01-31' }), live('rk-2', { draft: { ...structuredClone(FULL), name: 'Kedai Dua' } })] });
    const { ctx, p, errors } = await open(browser, api);
    const bar = p.locator('.rk-save');
    const box = by(p, 'Shop name');
    await p.locator('.rk-open').first().click(); await toTab(p, 'Shop card');
    check(!await bar.isVisible(), 'no save bar while nothing changed');
    await box.fill('Nama Baharu');
    check(await bar.isVisible() && /Not saved yet/.test(await bar.textContent()) && await p.locator('main .primary:visible').count() === 1, 'one change and it is there, with the only gold button');
    await toTab(p, 'Period');
    check(await says(p, 'Save or discard your changes first.') && await box.inputValue() === 'Nama Baharu' && await p.getByRole('tab', { selected: true }).textContent() === 'Shop card', 'another tab waits');
    const apart = await p.evaluate(() => document.querySelector('#toast').getBoundingClientRect().bottom <= document.querySelector('.rk-save').getBoundingClientRect().top);
    check(apart, 'the message does not cover the bar');
    await at(p, 'Today'); check(!await bar.isVisible(), 'the bar stays on Shops');
    await at(p, 'Shops'); check(await bar.isVisible() && await box.inputValue() === 'Nama Baharu', 'and so does what was typed');
    await press(p, 'Discard');
    check(!await bar.isVisible() && await box.inputValue() === 'Laptop Contoh' && await p.locator('.rk-preview h3').textContent() === 'Laptop Contoh' && !api.writes.length && await p.evaluate(() => document.activeElement.getAttribute('role')) === 'tab', 'Discard puts everything back');
    await box.fill('Nama Baharu');
    api.fail = [500, {}]; await press(p, 'Save');
    check(await says(p, "Couldn't save. Try again.") && await bar.isVisible() && await box.inputValue() === 'Nama Baharu', 'a failed save keeps it');
    api.partners[0].rev++;
    await press(p, 'Save');
    check(await says(p, 'This shop was changed in another tab. Discard your changes to see the newest version.') && await box.inputValue() === 'Nama Baharu', 'changed in another tab: nothing is overwritten');
    await press(p, 'Discard'); await box.fill('Nama Baharu'); await press(p, 'Save');
    check(await says(p, 'Shop card saved.') && api.writes.at(-1).body.rev === 5 && await p.textContent('.rk-title') === 'Nama Baharu' && await p.getByRole('tab', { selected: true }).textContent() === 'Shop card' && !await bar.isVisible(), 'saved, still on the same tab');

    let arrive;
    api.hold = new Promise((done) => { arrive = done; });
    await by(p, 'Add a photo').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: PNG });
    await toTab(p, 'Period');
    check(await says(p, 'Wait until the photo is added.') && await box.isVisible(), 'a photo on its way keeps the page here');
    arrive();
    await p.waitForFunction(() => document.querySelectorAll('.rk-photos li').length === 3);
    check(await p.getByRole('button', { name: 'Publish changes' }).isVisible() && !await bar.isVisible(), 'then it is there, saved by itself');

    const gap = await p.evaluate(() => document.querySelector('.rk-panel > *').getBoundingClientRect().top - document.querySelector('.rk-tabs').getBoundingClientRect().bottom);
    check(gap >= 12 && gap <= 20, `one even gap under the tabs (${gap}px)`);
    await toTab(p, 'Period');
    await press(p, 'Add 1 month');
    check(await by(p, 'Last day').inputValue() === '2027-02-28' && await by(p, 'Plan').inputValue() === 'paid' && await by(p, 'Amount paid, RM').inputValue() === '30' && await by(p, 'Paid on').inputValue() === '2026-12-24' && await bar.isVisible() && api.writes.at(-1).path.includes('photos'), '1 month more is filled in, not sent');
    await press(p, 'Discard'); await press(p, 'Add 1 year'); await press(p, 'Save');
    check(await says(p, 'Period saved.') && same(api.writes.at(-1).body, { plan: 'paid', endsOn: '2028-01-31', amountRm: 300, paidOn: '2026-12-24' }), 'or a year');
    await toTab(p, 'Private');
    await by(p, 'Your notes').fill('x');
    await press(p, 'Back to shops');
    check(await says(p, 'Save or discard your changes first.') && await p.locator('.rk-title').isVisible(), 'Back waits too');
    check(await p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return e.defaultPrevented; }), 'closing the page asks first');
    await press(p, 'Discard');
    await press(p, 'Back to shops');
    await press(p, 'Add a shop');
    await by(p, 'Contact name').fill('A');
    await press(p, 'Back to shops');
    check(/Leave without saving/.test(await p.locator('.rk-ask:visible').textContent()) && !await bar.isVisible(), 'the form for a new shop asks before it goes');
    await press(p, 'Stay'); check(await by(p, 'Contact name').inputValue() === 'A', 'Stay keeps it');
    await press(p, 'Back to shops'); await press(p, 'Leave');
    check(await p.locator('.rk-open').count() === 2, 'Leave goes back');
    await clean(p, errors, 'save');
    await ctx.close();
  },

  async motion(browser) {
    const { ctx, p } = await open(browser, fakeApi({ partners: [live('rk-1')] }), { reduce: false });
    const moving = () => p.evaluate(() => document.getAnimations().filter((m) => m.effect.target.closest('.rk-open')).length);
    await p.locator('.rk-open').waitFor();
    check(await moving() > 0, 'the rows move in when the list opens');
    await by(p, 'Find a shop').fill('lap');
    check(await moving() === 0, 'and stand still while you type');
    await by(p, 'Find a shop').fill('');
    await p.locator('.rk-open').click();
    const loops = await p.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations === Infinity).length);
    check(loops === 0 && await p.evaluate(() => document.getAnimations().some((a) => /^rk-/.test(a.animationName || ''))), 'things move once and nothing loops');
    await ctx.close();
    const still = await open(browser, fakeApi({ partners: [live('rk-1')] }));
    await still.p.locator('.rk-open').click();
    check(await still.p.evaluate(() => document.getAnimations().filter((a) => /^rk-/.test(a.animationName || '')).length) === 0, 'reduced motion: nothing moves');
    await still.ctx.close();
  },
};
for (const [width, scheme] of [[320, 'light'], [390, 'dark'], [900, 'light'], [1280, 'light'], [1280, 'dark']]) {
  parts[`look ${width} ${scheme}`] = async (browser) => {
    const api = fakeApi({ waiting: [app('a1', { lat: 3.1276, lon: 101.7374 }), app('a9', { ...GOES, shopName: 'Servis Contoh', reach: { ...GOES.reach, other: 'Kampus Contoh' } }), app('a2', { shopName: 'Kedai Komputer Dengan Nama Yang Sangat Panjang Sekali Sdn Bhd', status: 'info', lat: 3.1276, lon: 101.7374 })], rejected: [app('a3', { status: 'rejected', reason: 'details' })], partners: [live('rk-1'), partner('rk-2'), live('rk-4', { draft: { ...structuredClone(FULL), name: 'Kedai Tukar', services: [{ key: 'windows', priceRm: 55 }], photos: [FULL.photos[1]] }, sentAt: '2026-12-24T03:02:00Z' }), partner('rk-5', { draft: { ...structuredClone(FULL), name: 'Kedai Baharu' }, sentAt: '2026-12-24T03:12:00Z' })], requests: [request('q1', 'password'), request('q2', 'number', '601123456789'), request('q3', 'address', '88, Jalan Baharu yang Panjang Sekali Namanya, Taman Contoh, 56100 Cheras', { lat: 3.14, lon: 101.75 }), request('q4', 'continue')] });
    const { ctx, p } = await open(browser, api, { width, scheme });
    const steps = {
      list: async () => { await p.locator('.rk-hold summary').click(); await p.locator('.rk-rejected summary').click(); await press(p.locator('.rk-app').first(), 'Edit position'); await press(p.locator('.rk-app').first(), 'Reject'); },
      'no match': async () => { await by(p, 'Find a shop').fill('zzz'); },
      summary: async () => { await press(p, 'Show all shops'); await p.locator('.rk-open', { hasText: 'Laptop Contoh' }).click(); await p.locator('.rk-preview img').waitFor(); },
      card: async () => { await toTab(p, 'Shop card'); await p.locator('.rk-photos img').first().waitFor(); },
      unsaved: async () => { await by(p, 'Shop name').fill('Laptop Contoh Dengan Nama Panjang'); },
      period: async () => { await press(p, 'Discard'); await toTab(p, 'Period'); await press(p, 'Add 1 year'); },
      private: async () => { await press(p, 'Discard'); await toTab(p, 'Private'); await press(p, 'End partnership'); },
      draft: async () => { await press(p, 'Back to shops'); await p.locator('.rk-open', { hasText: 'No name yet' }).click(); },
      add: async () => { await press(p, 'Back to shops'); await press(p, 'Add a shop'); await press(p, 'Add this shop'); },
      'add, pin': async () => { await by(p, 'Position on the map').fill('3.1276, 101.7374'); await p.locator('.rk-map').waitFor(); },
      'add, no shop': async () => { await p.getByRole('radio', { name: /^No physical shop/ }).check(); await by(p, 'Campuses it can reach').selectOption('uptm'); },
      today: async () => { await at(p, 'Today'); await p.locator('#queue button').first().click(); },
      'today, no shop': async () => { if (await p.locator('#detail-close').isVisible()) await p.locator('#detail-close').click(); await p.locator('#queue button', { hasText: 'no physical shop' }).click(); await by(p, 'The SSM number is real').check(); },
    };
    for (const [name, go] of Object.entries(steps)) {
      await go();
      const s = await p.evaluate(() => {
        const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility === 'visible';
        const pen = document.createElement('canvas').getContext('2d');
        const words = (e) => { pen.font = getComputedStyle(e).font; return pen.measureText(e.placeholder).width; };
        const box = [...document.querySelectorAll(':is(#shops-page, #detail) :is(button, a, select, summary, input:not([type=checkbox], [type=radio]), .rk-tick)')].filter(shown);
        return {
          over: document.documentElement.scrollWidth - innerWidth,
          small: box.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent || e.type),
          wrapped: box.filter((e) => e.matches('.rk-acts > *') && [...e.childNodes].some((n) => { const r = document.createRange(); r.selectNodeContents(n); return new Set([...r.getClientRects()].map((x) => Math.round(x.top / 8))).size > 1; }) && e.getBoundingClientRect().height > 60).map((e) => e.textContent),
          cut: [...document.querySelectorAll(':is(#rakan, #detail) .badge')].filter((e) => shown(e) && e.getBoundingClientRect().height > 34).map((e) => e.textContent).concat([...document.querySelectorAll('.rk-rm input')].filter((e) => shown(e) && e.clientWidth < words(e)).map(() => 'price box')),
          hidden: [...document.querySelectorAll('.rk-filter, .rk-tabs')].filter((e) => shown(e) && e.scrollWidth > e.clientWidth + 1).length,
          gold: [...document.querySelectorAll('main .primary')].filter(shown).length,
        };
      });
      check(s.over <= 0 && !s.small.length && !s.wrapped.length && !s.cut.length && !s.hidden && s.gold <= 1, `${width} ${scheme} ${name}: fits, 44px targets, one-line buttons, one gold at most (${JSON.stringify(s)})`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/admin-${name}-${width}-${scheme}.png`, fullPage: true });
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
  await Promise.all(Object.entries(parts).filter(([n]) => !only || n.includes(only)).map(([name, run]) => run(browser).catch((e) => check(false, `${name} stopped: ${e.message.split('\n').slice(0, 4).join(' ')}`))));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
