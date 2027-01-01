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
const TAPS = { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0, website: 0, social: 0 };
const EMPTY = { name: null, place: null, hours: null, phone: null, whatsapp: '60123456789', services: [], pricesOn: null, offer: null, photos: [] };
const FULL = { name: 'Laptop Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00; Su off', phone: '60391234567', whatsapp: '60123456789', services: [{ key: 'windows', priceRm: 50 }, { key: 'screen', priceRm: null }], pricesOn: '2026-09-01', offer: { ms: '10% diskaun', en: null, code: 'UPTM10' }, photos: [{ id: 'a'.repeat(32), label: 'front' }, { id: 'b'.repeat(32), label: 'counter' }] };
const partner = (id, extra) => ({ id, shopId: null, state: 'draft', rev: 1, contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', address: '12, Jalan Contoh', lat: 3.13, lon: 101.74, notes: '', agreedOn: '2026-12-20', ssmCheckedOn: '2026-12-21', addressCheckedOn: '2026-12-21', plan: 'trial', amountRm: null, paidOn: null, startsOn: null, endsOn: null, endedOn: null, draft: structuredClone(EMPTY), live: null, hasPassword: false, rejectReason: null, sentAt: null, closedUntil: null, taps: { thisMonth: { ...TAPS }, lastMonth: { ...TAPS } }, ...extra });
const live = (id, extra) => partner(id, { state: 'live', rev: 4, startsOn: '2026-12-01', endsOn: '2027-03-01', draft: structuredClone(FULL), live: structuredClone(FULL), taps: { thisMonth: { ...TAPS, open: 86 }, lastMonth: { open: 61, code: 5, whatsapp: 9, directions: 17, phone: 4, website: 0, social: 0 } }, ...extra });

// Without premises (docs/specs/shops-without-premises.md): no address, no pin.
const GOES = { address: null, lat: null, lon: null, reach: { ways: ['visit', 'campus'], campuses: ['uptm', 'ukm'] } };

const CODE = 'k3nYz-0123456789_abcdefghijk';
// The SSM certificate (docs/specs/ssm-certificate.md). null: before its SQL.
const cert = (due, extra) => ({ state: due, due, reason: null, checkedOn: due === 'none' ? null : '2026-12-01', expiresOn: { valid: '2027-12-31', soon: '2027-01-10', expired: '2026-12-24' }[due] || null, askedOn: null, waitUntil: null, late: false, file: null, sentAt: null, ...extra });
const F1 = 'f'.repeat(32), F2 = 'e'.repeat(32);
const sentCert = (extra) => cert('none', { state: 'waiting', file: F1, sentAt: '2026-12-24T03:14:00Z', ...extra });
const request = (id, kind, value, extra) => ({ id, kind, value, status: 'open', lat: null, lon: null, nowLat: 3.13, nowLon: 101.74, place: 'Cheras, Kuala Lumpur', partnerId: 'rk-1', shopName: 'Laptop Contoh', contactPhone: '60123456789', address: '12, Jalan Contoh', reach: null, nowReach: null, endsOn: '2027-03-01', createdAt: '2026-12-24T01:12:00Z', ...extra });

// The API keeps numbers as digits from 60.
const digits = (v) => v && v.replace(/\D/g, '').replace(/^0/, '60');
const missing = (c) => [...['name', 'place', 'hours', 'whatsapp'].filter((k) => !c[k]), ...(c.services.length ? [] : ['services']), ...(!c.pricesOn && c.services.some((s) => s.priceRm) ? ['pricesOn'] : [])];
const needsCert = (x) => x.state !== 'live' && !!x.certificate && ['none', 'expired'].includes(x.certificate.due);

// The login number, and the numbers on the card that were the same one.
function renumber(api, x, next) {
  for (const c of [x.draft, x.live]) for (const k of ['whatsapp', 'phone']) if (c && next !== x.contactPhone && c[k] === x.contactPhone) { c[k] = next; x.rev++; }
  for (const r of api.requests) if (r.partnerId === x.id && r.kind === 'number' && r.value === next) r.status = 'done';
  x.contactPhone = next;
}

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
    if (p === 'aid') return json(route, 200, { aids: [], waiting: [], lastSeen: null });
    if (p === 'posts' || p === 'log') return json(route, 200, p === 'log' ? [{ at: '2026-12-24T03:05:00Z', action: 'partner-publish', ok: true, kind: 'partner', postId: 'rk-1', detail: '' }] : []);
    if (p === 'photos') return json(route, 200, { waiting: [], approved: [] });
    if (p === 'overview') return json(route, 200, { ...OVERVIEW, rakan: { waiting: 2, changes: 1, requests: 0, endingSoon: 1, priceChecks: 1 } });
    if (p === 'requests' && req.method() === 'GET') return json(route, api.off ? 503 : 200, api.requests.filter((r) => r.status === 'open'));
    if (/^(applications|partners)$/.test(p) && req.method() === 'GET') {
      if (api.off) return json(route, 503, { detail: 'Rakan not available' });
      if (api.down) return json(route, 500, {});
      return json(route, 200, p === 'applications' ? { waiting: api.waiting, rejected: api.rejected }
        : api.partners.map((x) => ({ ...x, changed: !same(x.draft, x.live), missing: [...missing(x.draft), ...(needsCert(x) ? ['certificate'] : [])], photoUrls: Object.fromEntries([...x.draft.photos, ...(x.live?.photos || [])].map((f) => [f.id, { full: `${BUCKET}/partners/${f.id}-full.webp`, card: `${BUCKET}/partners/${f.id}-card.webp` }])) })));
    }
    if (/certificate$/.test(p) && req.method() === 'GET') {
      api.looks = (api.looks || 0) + 1;
      const x = api.partners.find((y) => p === `partners/${y.id}/certificate`);
      if (api.noLink) { const [st, b] = api.noLink; api.noLink = null; return json(route, st, b); }
      return x?.certificate?.file ? json(route, 200, { id: x.certificate.file, url: `${BUCKET}/certificates/${x.certificate.file}.webp?look=${api.looks}` }) : json(route, 404, {});
    }
    if (req.method() !== 'POST') return json(route, 404, {});
    const photo = p.endsWith('/photos');
    const body = photo ? null : req.postDataJSON();
    api.writes.push({ path: p + url.search, body, admin: req.headers()['x-admin'], type: req.headers()['content-type'], bytes: photo ? req.postDataBuffer() : null });
    if (api.fail) { const [s, b] = api.fail; api.fail = null; return json(route, s, b); }
    const [kind, id, action, decision] = p.split('/');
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
    if (action === 'certificate') {
      const x = api.partners.find((y) => y.id === id), c = x.certificate, checked = { state: body?.expiresOn === undefined ? c.due : 'valid', due: 'valid', reason: null, checkedOn: '2026-12-24', expiresOn: body?.expiresOn ?? null, askedOn: null, waitUntil: null, late: false, file: null, sentAt: null };
      if (/verify|reject/.test(decision) && body.file !== c.file) return json(route, 409, { detail: 'replaced' });
      if (/verify|seen/.test(decision) && x.reach && !body.addressChecked) return json(route, 422, { detail: 'address not checked' });
      if (/verify|seen/.test(decision)) x.certificate = checked;
      if (decision === 'reject') Object.assign(c, { state: 'rejected', reason: body.reason, file: null, sentAt: null });
      if (decision === 'ask') Object.assign(c, { state: 'asked', due: 'asked', reason: null, askedOn: '2026-12-24' });
      if (decision === 'wait') { Object.assign(c, { waitUntil: '2027-01-07', late: false }); return json(route, 200, { until: '2027-01-07' }); }
      return json(route, 200, {});
    }
    if (kind === 'requests') { const r = api.requests.find((y) => y.id === id); if (!r) return json(route, 404, {}); r.status = body.status; if (body.status === 'done' && r.kind === 'number') renumber(api, api.partners.find((y) => y.id === r.partnerId), r.value); return json(route, 200, {}); }
    const oneKind = (b) => (b.reach ? b.address == null && b.lat == null && !b.shopId && !('other' in b.reach) : !!b.address && b.lat != null);
    if ((!id || action === 'details') && !photo && !oneKind(body)) return json(route, 422, { detail: 'an address and a position, or a reach' });
    if (!id && (body.certificate || body.address) && !body.addressChecked) return json(route, 422, { detail: 'the address is checked first' });
    if (!id) { api.partners.unshift(partner('rk-own', { ...body, contactPhone: digits(body.contactPhone), addressCheckedOn: body.addressChecked ? '2026-12-24' : null, certificate: body.certificate ? cert('valid', { expiresOn: body.certificate.expiresOn }) : cert('none') })); return json(route, 201, { id: 'rk-own' }); }
    const x = api.partners.find((y) => y.id === id);
    if (photo && api.hold) await api.hold;
    if (photo) { const f = { id: 'c'.repeat(32), label: url.searchParams.get('label') }; x.draft.photos.push(f); x.rev++; return json(route, 201, { id: f.id, rev: x.rev }); }
    if (body.rev != null && body.rev !== x.rev) return json(route, 409, { detail: 'stale' });
    if (action === 'draft') { x.draft = { ...body.content, phone: digits(body.content.phone), whatsapp: digits(body.content.whatsapp) }; x.rev++; return json(route, 200, { rev: x.rev }); }
    if (action === 'link') { api.requests.forEach((r) => { if (r.partnerId === id && r.kind === 'password') r.status = 'done'; }); return json(route, 201, { code: CODE, expiresAt: '2026-12-27T04:30:00Z' }); }
    if (action === 'reject') Object.assign(x, { sentAt: body.reason ? null : '2026-12-24T03:02:00Z', rejectReason: body.reason });
    if (action === 'publish') Object.assign(x, { sentAt: null, rejectReason: null, state: 'live', live: structuredClone(x.draft), startsOn: '2026-12-24', endsOn: '2027-03-24' });
    if (action === 'hide') { Object.assign(x, { state: 'draft', live: null }); if (x.certificate) x.certificate.late = false; }
    if (action === 'end') Object.assign(x, { state: 'ended', live: null, endedOn: '2026-12-24' });
    if (action === 'details') renumber(api, x, digits(body.contactPhone));
    if (action === 'term' || action === 'details') Object.assign(x, body, body.contactPhone && { contactPhone: x.contactPhone });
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
const left = (p, n) => p.waitForFunction((x) => Number(document.querySelector('#due').textContent) === x, n, { timeout: 4000 }).then(() => true, () => false); // after a load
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
    await box.locator('.sp-use').click(); await box.waitFor({ state: 'detached' });
    check(/Position you set/.test(await one.textContent()), 'moved: no longer called the pin from the shop');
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
    check(/checked later, on the certificate it uploads/.test(await text()) && await one.getByRole('link', { name: 'Open WhatsApp' }).count() === 0 && await by(one, 'The SSM address is confirmed').count() === 0, 'its address is checked later, with the certificate: nothing is asked for on WhatsApp');
    const approve = one.getByRole('button', { name: 'Approve', exact: true });
    check(await approve.isDisabled() && /UPTM already has 5 partners\. Remove it, or use the waiting list\./.test(await text()) && /UPTM: 5 of 5 partner places used\.UKM: 1 of 5 partner places used\./.test(await text()), 'shops of both kinds share the five places of a campus');
    await one.getByRole('button', { name: 'Remove UPTM, Cheras' }).click();
    check(await approve.isDisabled() && /To approve: check the SSM number\./.test(await text()) && !/UPTM: /.test(await text()), 'without the full campus, one check is left');
    await by(one, 'The SSM number is real').check();
    check(await approve.isEnabled(), 'then it can be approved');
    api.fail = [409, { detail: 'full' }];
    await approve.click();
    check(await says(p, 'One of these campuses already has 5 partners. Remove it, or use the waiting list.'), 'a campus that filled up meanwhile is explained');
    await approve.click();
    await one.locator('.celebrate').waitFor();
    check(same(api.writes.filter((w) => w.path.startsWith('applications')).at(-1).body, { ssmChecked: true, shopId: null, campuses: ['ukm'] }), `approved with the campuses that are left, and no position (${JSON.stringify(api.writes.at(-2).body)})`);
    await press(p, 'Next thing');
    const two = p.locator('#detail .rk-app');
    check((await two.textContent()).includes(XSS) && /not on our list/.test(await two.textContent()), 'a typed campus is shown as text');
    await by(two, 'The SSM number is real').check();
    check(await two.getByRole('button', { name: 'Approve', exact: true }).isDisabled() && /To approve: choose a campus\./.test(await two.textContent()), 'with no campus of ours it can only wait');
    await press(two, 'Waiting list'); await two.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'waitlist' }) && /Kampus anda belum ada dalam senarai kami/.test(await two.locator('.rk-bubble').textContent()), 'on the waiting list, with the reason in the message');
    await clean(p, errors, 'no premises');
    await ctx.close();
  },

  // It moves to other campuses, closes its premises or opens a shop.
  async moves(browser) {
    const asked = { ways: ['campus'], campuses: ['uptm', 'um'], other: 'Kampus Contoh' };
    const api = fakeApi({ partners: [live('rk-1', GOES), live('rk-2', { certificate: cert('valid') }), live('rk-3', GOES)], requests: [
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
    check(/12, Jalan Contoh/.test(await one.textContent()) && await one.locator('.sp-still').count() === 1 && await by(one, 'Area students see').inputValue() === 'Bangi', 'closing the premises: the old address and the area it wrote');
    await press(one, 'Ask for a new certificate');
    await one.locator('.rk-bubble').waitFor();
    check(api.writes.at(-1).path === 'partners/rk-2/certificate/ask' && /perlu semak semula sijil SSM Laptop Contoh/.test(await one.locator('.rk-bubble').textContent()), 'its new certificate is asked for on its own page');
    await press(one, 'Change to no physical shop');
    check(/Tick this after you checked the address/.test(await one.textContent()) && !api.writes.some((w) => w.path === 'requests/q2'), 'the SSM address is confirmed first');
    await by(one, 'The SSM address is confirmed').check();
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
    check(await by(p, 'Address').isHidden() && await by(p, 'Position on the map').isHidden() && !await p.getByText('Is this shop already in our list?').isVisible() && same((await left()).slice(-2), ['How it gives its service', 'Campuses it can reach']), `without premises other things are needed (${await left()})`);
    await press(p, 'Add this shop');
    check((await p.locator('.rk-error:visible').allTextContents()).slice(-2).join() === 'Choose at least one way.,Choose at least one campus.' && !api.writes.length, 'and each is named');
    for (const [k, v] of [['Shop name', 'Servis Contoh'], ['Contact name', 'A'], ['Contact WhatsApp number', '012-345 6789'], ['SSM number', '202601012345']]) await by(p, k).fill(v);
    await by(p, 'I checked this SSM number').check();
    await by(p, 'Receive laptops by post').check();
    check(/Post alone is not enough/.test(await p.textContent('#rakan')), 'post alone is not enough');
    await by(p, 'Meet on campus').check();
    await by(p, 'Campuses it can reach').selectOption('uptm');
    check(/UPTM: 0 of 5 partner places used\./.test(await p.textContent('#rakan')) && !(await left()).length, 'the places left at that campus show, and nothing else is needed');
    await press(p, 'Add this shop');
    await p.locator('.rk-steps').waitFor();
    const { path: where, body } = api.writes.find((w) => w.path === 'partners');
    check(where === 'partners' && same(body.reach, { ways: ['campus', 'post'], campuses: ['uptm'] }) && !body.address && body.lat == null && body.shopId === null && body.ssmChecked && !body.addressChecked && !('certificate' in body), `it is added without an address, which nobody has checked yet (${JSON.stringify(body)})`);
    const words = await p.textContent('#rakan');
    check(/Service hours/.test(words) && !/Opening hours/.test(words), 'its card has service hours');
    check(same(await by(p, 'What the new photo shows').locator('option').evaluateAll((o) => o.map((x) => x.value)), ['service', 'laptops', 'parts', 'other']), 'and no shop front or counter to photograph');
    await by(p, 'Area').fill('Cheras'); await by(p, 'State').selectOption('Kuala Lumpur');
    const see = await p.textContent('.rk-preview');
    check(/No physical shop/.test(see) && /Around Cheras, Kuala Lumpur/.test(see) && !/Directions/.test(see), `the preview has the label, the area and no directions (${see})`);
    await press(p, 'Discard');
    await toTab(p, 'Private');
    check(await by(p, 'Address').isHidden() && await by(p, 'Same shop in our list').isHidden() && /SSM address not checked yet/.test(await p.textContent('#rakan')), 'private details hold no address');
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
    const closed = fakeApi({ partners: [live('rk-1', { shopId: 'o-n1', certificate: cert('valid') })] });
    const c = await open(browser, closed);
    await c.p.locator('.rk-open').click();
    await toTab(c.p, 'Private');
    check(!await by(c.p, 'The SSM address is confirmed').isVisible(), 'a shop with premises has its address checked as before');
    await c.p.getByRole('radio', { name: /^No physical shop/ }).check();
    await by(c.p, 'Meet on campus').check(); await by(c.p, 'Campuses it can reach').selectOption('ukm');
    await press(c.p, 'Save');
    check(/Tick this after you checked the address/.test(await c.p.textContent('#rakan')) && !closed.writes.some((w) => /details/.test(w.path)), 'without premises, the SSM address is confirmed first');
    await by(c.p, 'The SSM address is confirmed').check();
    await press(c.p, 'Save');
    check(await says(c.p, 'Details saved.') && same(closed.writes.at(-1).body.reach, { ways: ['campus'], campuses: ['ukm'] }) && closed.writes.at(-1).body.shopId === null && !('address' in closed.writes.at(-1).body), 'its address, pin and listing are let go');
    await clean(c.p, c.errors, 'closing in admin');
    await c.ctx.close();
  },

  // A certificate that a shop sent, on Today.
  async 'ssm, checking'(browser) {
    const api = fakeApi({ partners: [
      partner('rk-1', { draft: { ...structuredClone(FULL), name: XSS }, certificate: sentCert() }),
      live('rk-2', { ...GOES, contactPhone: '60199999999', draft: { ...structuredClone(FULL), name: 'Servis Contoh' }, certificate: sentCert({ due: 'soon', checkedOn: '2026-01-01', expiresOn: '2027-01-10', sentAt: '2026-12-24T03:20:00Z' }) }),
      live('rk-3', { certificate: cert('valid') })] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    const one = p.locator('#detail .rk-cert');
    const text = () => one.textContent();
    check(await tab(p) === 2 && /Sent its SSM certificate.*Sent its SSM certificate, no physical shop/.test(await p.textContent('#queue')), `both wait on Today (${await p.textContent('#queue')})`);
    await one.locator('.sm-page img').waitFor();
    check(await one.locator('h3').textContent() === XSS && /Card not live yet\./.test(await text()) && /202601012345/.test(await text()) && /12, Jalan Contoh/.test(await text()) && await one.locator('.sm-page img').getAttribute('src') === `${BUCKET}/certificates/${F1}.webp?look=1`, `the picture beside what it must match, as text (${await text()})`);
    const verify = one.getByRole('button', { name: 'Verify', exact: true });
    check(await verify.isDisabled() && /To verify: tick that the name and number match, fill in the expiry date\./.test(await text()) && await by(one, 'The SSM address is confirmed').count() === 0, 'Verify waits, and says for what');
    await by(one, 'The name and number match').check();
    for (const day of ['2026-12-23', '2026-12-24']) { await by(one, 'Expiry date').fill(day); check(await verify.isDisabled() && /Reject it as “Already expired”\./.test(await text()), `${day}: expired, so it is rejected instead`); }
    await by(one, 'Expiry date').fill('2099-01-01');
    check(await verify.isDisabled() && /Check the year\./.test(await text()), 'a year far away is a typing mistake');
    await by(one, 'Expiry date').fill('2026-12-25');
    check(await verify.isEnabled() && /The file is deleted as soon as you verify\. Only the SSM number and dates are kept\./.test(await text()), 'tomorrow is fine; it says what is kept');
    await by(one, 'No expiry date (Sdn. Bhd. or PLT)').check();
    check(await verify.isEnabled() && await by(one, 'Expiry date').isDisabled() && /We ask for a new certificate 12 months from today\./.test(await text()), 'or no date at all');
    await one.getByRole('button', { name: 'Open the certificate large' }).click();
    const big = p.locator('dialog.sm-big');
    check(await big.isVisible() && await big.locator('img').getAttribute('src') === `${BUCKET}/certificates/${F1}.webp?look=1`, 'it opens large, without another link');
    await press(big, 'Zoom in');
    check(await big.getByRole('button', { name: 'Zoom out' }).isVisible(), 'and larger, to read small print');
    await press(big, 'Close'); await big.waitFor({ state: 'detached' });
    check(await p.evaluate(() => document.activeElement.className) === 'sm-page', 'closing goes back to it');
    await p.evaluate(() => { navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); }; });
    await press(one, 'Copy number');
    check(await says(p, 'Number copied.') && await p.evaluate(() => window.__copied) === '202601012345', 'the SSM number can be copied');
    await by(one, 'No expiry date (Sdn. Bhd. or PLT)').uncheck(); await by(one, 'Expiry date').fill('2027-12-31');
    // The shop sends another file while the owner looks at this one.
    api.partners[0].certificate.file = F2;
    await verify.click();
    check(await says(p, 'The shop sent another file meanwhile. This is the new one.') && await one.locator('.sm-page img').getAttribute('src').then((x) => x.includes(F2)) && await verify.isDisabled(), 'a file sent meanwhile is never verified unseen');
    await by(one, 'The name and number match').check(); await by(one, 'Expiry date').fill('2027-12-31');
    await verify.click();
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { file: F2, matches: true, expiresOn: '2027-12-31' }) && /Verified until 31 Dec 2027\./.test(await text()) && /The shop is reminded 30 days before\. The file is deleted\./.test(await text()) && await tab(p) === 1 && await one.locator('.sm-page').count() === 0, `verified (${JSON.stringify(api.writes.at(-1).body)})`);
    await press(one, 'Open its page');
    await p.locator('.rk-steps').waitFor();
    check(/1 step to go live/.test(await p.textContent('.rk-steps')) && await p.getByRole('button', { name: 'Publish', exact: true }).isEnabled(), 'and its page can be published');
    await at(p, 'Today');

    await by(one, 'The name and number match').check(); await by(one, 'No expiry date (Sdn. Bhd. or PLT)').check();
    check(/No physical shop\. Card is live\./.test(await text()) && /UPTM, Cheras.*UKM, Bangi/.test(await text()) && await verify.isDisabled() && /To verify: confirm the SSM address\./.test(await text()) && /it is not typed or kept here/.test(await text()), 'without premises the address is confirmed too');
    await press(one, 'Reject');
    check(same(await one.locator('.rk-ask label').allTextContents(), ['Blurry picture', 'Already expired', "Name or number doesn't match", 'Shows an IC number', 'Not an SSM certificate']) && !await verify.isVisible() && /can upload again at once/.test(await text()), 'Reject asks for one of five reasons');
    await press(one, 'Keep it');
    check(await verify.isVisible() && await p.evaluate(() => document.activeElement.textContent) === 'Reject', 'and can be left');
    await press(one, 'Reject'); await by(one, 'Shows an IC number').check();
    api.fail = [500, {}];
    await press(one, 'Reject certificate');
    check(await says(p, "Couldn't save. Try again.") && await one.getByRole('button', { name: 'Reject certificate' }).isEnabled(), 'a failure can be tried again');
    await press(one, 'Reject certificate');
    await one.locator('.rk-done').waitFor();
    const letter = await one.locator('.rk-bubble').textContent();
    check(same(api.writes.at(-1).body, { file: F1, reason: 'ic' }) && /Rejected: Shows an IC number\./.test(await text()) && letter === 'Hai, kami sudah semak sijil SSM Servis Contoh. Fail itu menunjukkan nombor IC. Hantar helaian sijil sahaja. Fail tadi sudah kami padam. Muat naik semula di siswaspecs.com/rakan.' && await tab(p) === 0, `rejected, with the message for the shop (${letter})`);
    check(await one.getByRole('link', { name: 'Open WhatsApp' }).getAttribute('href') === 'https://wa.me/60199999999?text=' + encodeURIComponent(letter), 'which opens in WhatsApp');
    await press(one, 'Copy message');
    check(await says(p, 'Message copied.') && await p.evaluate(() => window.__copied) === letter, 'or is copied');
    await clean(p, errors, 'checking a certificate');
    await ctx.close();

    // The picture: storage down, a broken link, and a file that is gone.
    const down = fakeApi({ noLink: [503, { detail: 'photos not available' }], partners: [partner('rk-1', { ...GOES, draft: structuredClone(FULL), certificate: sentCert() })] });
    const d = await open(browser, down, TODAY);
    const card = d.p.locator('#detail .rk-cert');
    await card.getByText("Couldn't load the picture.").waitFor();
    await by(card, 'The name and number match').check(); await by(card, 'The SSM address is confirmed').check(); await by(card, 'Expiry date').fill('2027-12-31');
    check(await card.getByRole('button', { name: 'Verify', exact: true }).isDisabled() && /To verify: look at the certificate\./.test(await card.textContent()), 'nothing is verified without having been seen');
    await press(card, 'Try again');
    await card.locator('.sm-page img').waitFor();
    await press(card, 'Verify');
    await card.locator('.rk-done').waitFor();
    check(same(down.writes.at(-1).body, { file: F1, matches: true, expiresOn: '2027-12-31', addressChecked: true }), `loaded again, then verified with its address (${JSON.stringify(down.writes.at(-1).body)})`);
    await d.ctx.close();
    const late = fakeApi({ partners: [partner('rk-1', { draft: structuredClone(FULL), certificate: sentCert() })] });
    const l = await open(browser, late, TODAY);
    await l.p.locator('.sm-page img').waitFor();
    await l.p.evaluate(() => document.querySelector('.sm-page img').dispatchEvent(new Event('error')));
    check(await l.p.getByText("Couldn't load the picture.").isVisible(), 'a link that ended says so');
    await press(l.p.locator('#detail'), 'Try again'); await l.p.locator('.sm-page img').waitFor();
    check(late.looks === 2, 'and a new one is made');
    late.partners[0].certificate = cert('none');
    await l.p.evaluate(() => document.querySelector('.sm-page img').dispatchEvent(new Event('error')));
    await press(l.p.locator('#detail'), 'Try again');
    check(await says(l.p, 'That was already handled. The list has been loaded again.') && await left(l.p, 0), 'gone meanwhile: the list is loaded again');
    await l.ctx.close();

    // Its page was sent as well: that can't be approved before the certificate.
    const both = fakeApi({ partners: [partner('rk-1', { draft: structuredClone(FULL), sentAt: '2026-12-24T03:02:00Z', certificate: sentCert() }), partner('rk-2', { draft: { ...structuredClone(FULL), name: 'Kedai Kedua' }, sentAt: '2026-12-24T03:03:00Z', certificate: cert('none') })] });
    const b = await open(browser, both, TODAY);
    const change = b.p.locator('#detail .rk-change');
    check(await change.getByRole('button', { name: 'Approve', exact: true }).isDisabled() && /Check its SSM certificate first\. It waits in this list\./.test(await change.textContent()), 'a new page waits for its certificate');
    await b.p.locator('#queue button', { hasText: 'Kedai Kedua' }).click();
    check(await change.getByRole('button', { name: 'Approve', exact: true }).isDisabled() && /has not uploaded its SSM certificate yet/.test(await change.textContent()) && /Hai, halaman Kedai Kedua hampir siap\. Kami cuma perlukan sijil SSM anda/.test(await change.locator('.rk-bubble').textContent()), 'one that never sent it gets a message');
    await b.p.locator('#queue button', { hasText: 'Sent its SSM certificate' }).click();
    await b.p.locator('.sm-page img').waitFor();
    await by(b.p, 'The name and number match').check(); await by(b.p, 'Expiry date').fill('2027-12-31');
    await press(b.p.locator('#detail'), 'Verify'); await b.p.locator('#detail .rk-done').waitFor();
    await b.p.locator('#queue button', { hasText: 'Laptop Contoh' }).click();
    check(await change.getByRole('button', { name: 'Approve', exact: true }).isEnabled(), 'then the page can be approved');
    await clean(b.p, b.errors, 'page and certificate');
    await b.ctx.close();
  },

  // A live card whose certificate has expired: never off by itself.
  async 'ssm, expired'(browser) {
    const late = (extra) => cert('expired', { late: true, ...extra });
    const api = fakeApi({ partners: [live('rk-1', { ssm: '202501009999', certificate: late() }), live('rk-2', { draft: { ...structuredClone(FULL), name: 'Kedai Kedua' }, certificate: late({ reason: 'blurry', state: 'rejected', expiresOn: '2026-12-10', waitUntil: '2026-12-24' }) }), live('rk-3', { certificate: cert('expired', { waitUntil: '2027-01-02' }) })] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    check(await tab(p) === 2 && /SSM expired 24 Dec 2026, card still live/.test(await p.textContent('#queue')), `two decisions wait; one that was given time does not (${await p.textContent('#queue')})`);
    await p.locator('#queue button', { hasText: 'Laptop Contoh' }).click();
    const one = p.locator('#detail .rk-cert');
    const text = () => one.textContent();
    check(/SSM expired/.test(await one.locator('.badge').textContent()) && /Expired 24 Dec 2026\. The card is still live\./.test(await text()) && /202501009999.*1 Dec 2026.*Not uploaded/.test(await text()) && /luput pada 24 Disember 2026\. Kad anda masih dipaparkan buat masa ini.*dalam 14 hari\./.test(await one.locator('.rk-bubble').textContent()), `what is known, and the message (${await text()})`);
    await press(one, 'Take off the site');
    check(!api.writes.length && /Take Laptop Contoh off the site\?/.test(await text()), 'taking it off asks first');
    await press(one, 'Keep it');
    await press(one, 'Give 14 days');
    await one.locator('.rk-done').waitFor();
    check(api.writes.at(-1).path === 'partners/rk-1/certificate/wait' && /The shop has until 7 Jan 2027\./.test(await text()) && await one.locator('.rk-bubble').count() === 1 && await tab(p) === 1, '14 days more, and it leaves the list');
    await press(p, 'Next thing');
    check(/Rejected: Blurry picture/.test(await text()) && /24 Dec 2026/.test(await text()), 'the second had its time, and a refused file');
    await press(one, 'Take off the site');
    await one.locator('.rk-ask').getByRole('button', { name: 'Take off the site' }).click();
    await one.locator('.rk-done').waitFor();
    check(api.writes.at(-1).path === 'partners/rk-2/hide' && /Kedai Kedua is off the site\./.test(await text()) && await tab(p) === 0, 'or it goes off, by the owner only');
    await at(p, 'Shops');
    check(/Still needed: SSM certificate/.test(await p.locator('.rk-open', { hasText: 'Kedai Kedua' }).textContent()) && /SSM certificate expired/.test(await p.locator('.rk-open').first().textContent()), 'the list of shops says it too');
    await clean(p, errors, 'expired certificate');
    await ctx.close();
    const gone = fakeApi({ partners: [live('rk-1', { certificate: late() })] });
    const g = await open(browser, gone, TODAY);
    gone.partners[0].certificate = cert('valid'); gone.fail = [409, { detail: 'not expired' }];
    await press(g.p.locator('#detail'), 'Give 14 days');
    check(await says(g.p, 'That was already handled. The list has been loaded again.') && await left(g.p, 0), 'checked meanwhile: the list is loaded again');
    await g.ctx.close();
  },

  // Before a shop is live, and its Private tab.
  async 'ssm, shop page'(browser) {
    const base = { draft: structuredClone(FULL) };
    const states = [
      [cert('none'), /The shop has not uploaded it yet\./, /Kami cuma perlukan sijil SSM anda sebelum kad dipaparkan/],
      [cert('expired'), /It expired on 24 Dec 2026\./, /Kami cuma perlukan sijil SSM anda/],
      [cert('none', { state: 'rejected', reason: 'mismatch' }), /Rejected: Name or number doesn't match\. Waiting for a new one\./, /Nama atau nombor tidak sama/],
      [cert('none', { state: 'rejected', reason: 'unchecked' }), /The last file was deleted after 30 days, unchecked\./, /Kami cuma perlukan sijil SSM anda/],
      [sentCert(), /The shop sent it\./, null]];
    for (const [certificate, words, letter] of states) {
      const { ctx, p } = await open(browser, fakeApi({ partners: [partner('rk-1', { ...base, certificate })] }));
      await p.locator('.rk-open').click();
      const li = p.locator('.rk-steps li').nth(2);
      const text = await li.textContent();
      check(words.test(text) && (letter ? letter.test(await li.locator('.rk-bubble').textContent()) : await li.getByRole('link', { name: 'Check it on Today' }).isVisible() && await li.locator('.rk-bubble').count() === 0) && /2 steps to go live/.test(await p.textContent('.rk-steps')) && await p.getByRole('button', { name: 'Publish', exact: true }).isDisabled() && /Check the SSM certificate first\./.test(await p.textContent('.rk-steps')), `${certificate.state} ${certificate.due} ${certificate.reason || ''}: a step before Publish (${text})`);
      await ctx.close();
    }
    const old = await open(browser, fakeApi({ partners: [partner('rk-1', base), live('rk-2')] }));
    await old.p.locator('.rk-open', { hasText: 'Not published' }).click();
    check(await old.p.locator('.rk-steps li').count() === 3 && !/certificate/i.test(await old.p.textContent('.rk-steps')) && await old.p.getByRole('button', { name: 'Publish', exact: true }).isEnabled(), 'before the SQL has run nothing is asked');
    await toTab(old.p, 'Private');
    check(!/SSM certificate/.test(await old.p.textContent('.rk-side')) && /SSM checked 21 Dec 2026/.test(await old.p.textContent('#rakan')), 'and Private is as it was');
    await old.ctx.close();

    const api = fakeApi({ partners: [partner('rk-1', { ...base, ...GOES, addressCheckedOn: null, certificate: cert('none') })] });
    const { ctx, p, errors } = await open(browser, api);
    await p.locator('.rk-open').click();
    const steps = p.locator('.rk-steps');
    await press(steps, 'I saw the certificate');
    check(await p.evaluate(() => document.activeElement.type) === 'checkbox', 'the focus goes to the first tick');
    await press(steps, 'Save');
    check(same(await steps.locator('.rk-error:visible').allTextContents(), ['Tick that you saw the certificate.', 'Tick this after you checked the address.', 'Fill in the expiry date.']) && !api.writes.length, `each thing missing is named (${await steps.locator('.rk-error:visible').allTextContents()})`);
    check(await steps.evaluate((n) => { const of = (q) => getComputedStyle(n.querySelector(q)).color; return of('.rk-error:not([hidden])') !== of('.rk-inside p, li p'); }), 'in red, not in the grey of the step');
    await press(steps, 'Cancel');
    check(!await by(steps, 'Expiry date').isVisible() && await p.evaluate(() => document.activeElement.textContent) === 'I saw the certificate', 'Cancel puts it away');
    await press(steps, 'I saw the certificate');
    await by(steps, 'I saw the certificate, the name and number match').check(); await by(steps, 'The SSM address is confirmed').check(); await by(steps, 'No expiry date (Sdn. Bhd. or PLT)').check();
    await toTab(p, 'Shop card'); await by(p, 'Shop name').fill('Belum simpan');
    await press(steps, 'Save');
    check(await says(p, 'Save or discard your changes first.') && !api.writes.length, 'a card being edited is not lost');
    await press(p, 'Discard');
    await press(steps, 'I saw the certificate');
    await by(steps, 'I saw the certificate, the name and number match').check(); await by(steps, 'The SSM address is confirmed').check(); await by(steps, 'No expiry date (Sdn. Bhd. or PLT)').check();
    await press(steps, 'Save');
    check(await says(p, 'Certificate saved.') && api.writes.at(-1).path === 'partners/rk-1/certificate/seen' && same(api.writes.at(-1).body, { matches: true, expiresOn: null, addressChecked: true }) && /No expiry date\. We ask again on 24 Dec 2027\./.test(await steps.textContent()) && await p.getByRole('button', { name: 'Publish', exact: true }).isEnabled(), `seen in person: no file, and it can be published (${JSON.stringify(api.writes.at(-1))})`);
    await clean(p, errors, 'certificate step');
    await ctx.close();

    const tabs = [
      [live('rk-1', { certificate: cert('valid') }), 'Checked', /Valid until 31 Dec 2027.*Checked 1 Dec 2026\. The shop is reminded from 1 Dec 2027\./],
      [live('rk-1', { certificate: cert('valid', { expiresOn: null }) }), 'Checked', /No expiry date.*The shop is asked for a new one from 1 Dec 2027\./],
      [live('rk-1', { certificate: cert('soon') }), 'Ends soon', /Valid until 10 Jan 2027.*The shop sees a reminder\./],
      [live('rk-1', { certificate: cert('expired', { waitUntil: '2027-01-07' }) }), 'Expired', /Expired on 24 Dec 2026.*You gave the shop until 7 Jan 2027\./],
      [live('rk-1', { certificate: cert('asked', { askedOn: '2026-12-20', expiresOn: '2027-12-31' }) }), 'Asked', /Valid until 31 Dec 2027.*You asked for a new one on 20 Dec 2026\./],
      [live('rk-1', { certificate: cert('none') }), 'Not checked', /The shop has not uploaded it yet\. It sees a reminder on its page\./],
      [live('rk-1', { certificate: sentCert() }), 'Waiting', /The shop sent it\..*Check it on Today/],
      [live('rk-1', { certificate: cert('valid', { state: 'rejected', reason: 'expired' }) }), 'Rejected', /Valid until 31 Dec 2027.*Rejected: Already expired\./],
      [partner('rk-1', { state: 'ended', endedOn: '2026-12-01', certificate: cert('valid') }), 'Checked', /Valid until 31 Dec 2027/]];
    for (const [x, tag, words] of tabs) {
      const t = await open(browser, fakeApi({ partners: [x] }));
      await t.p.locator('.rk-open').click(); await toTab(t.p, 'Private');
      const box = t.p.locator('.rk-side > .card').first();
      const says = await box.textContent();
      const buttons = await box.getByRole('button').allTextContents();
      const wants = x.state === 'ended' || x.certificate.file ? ['I saw the certificate'] : [/none|expired/.test(x.certificate.due) ? 'Send a reminder' : 'Ask for a new certificate', 'I saw the certificate'];
      check(await box.locator('.badge').textContent() === tag && words.test(says) && same(buttons.filter((n) => /certificate|reminder/.test(n)), wants), `Private, ${x.state} ${x.certificate.state} ${x.certificate.due}: ${tag} (${says})`);
      await t.ctx.close();
    }
    const mine = fakeApi({ partners: [live('rk-1', { certificate: cert('valid') })] });
    const m = await open(browser, mine);
    await m.p.locator('.rk-open').click(); await toTab(m.p, 'Private');
    const side = m.p.locator('.rk-side > .card').first();
    await press(side, 'Ask for a new certificate');
    await side.locator('.rk-bubble').waitFor();
    check(mine.writes.at(-1).path === 'partners/rk-1/certificate/ask' && /You asked for a new one on 24 Dec 2026\./.test(await side.textContent()) && await side.locator('.rk-bubble').textContent() === 'Hai, kami perlu semak semula sijil SSM Laptop Contoh. Sila muat naik sijil terkini di siswaspecs.com/rakan. Hantar helaian sijil sahaja. Kad anda kekal dipaparkan.', 'asked, with its message');
    await press(side, 'I saw the certificate');
    check(await side.locator('.rk-bubble').count() === 0, 'the message makes room for the form');
    await by(side, 'I saw the certificate, the name and number match').check(); await by(side, 'Expiry date').fill('2028-05-01');
    mine.fail = [500, {}]; await press(side, 'Save');
    check(await says(m.p, "Couldn't save. Try again.") && await by(side, 'Expiry date').inputValue() === '2028-05-01', 'a failure keeps what was typed');
    await press(side, 'Save');
    check(await says(m.p, 'Certificate saved.') && same(mine.writes.at(-1).body, { matches: true, expiresOn: '2028-05-01' }) && /Valid until 1 May 2028/.test(await side.textContent()), 'and saved');
    await clean(m.p, m.errors, 'certificate in Private');
    await m.ctx.close();
  },

  // Seen when the shop agreed: optional in Add a shop.
  async 'ssm, adding'(browser) {
    const api = fakeApi({ partners: [] });
    const { ctx, p, errors } = await open(browser, api);
    await press(p, 'Add a shop');
    const left = () => p.locator('.rk-left button').allTextContents();
    await p.getByRole('radio', { name: /^No physical shop/ }).check();
    for (const [k, v] of [['Shop name', 'Servis Contoh'], ['Contact name', 'A'], ['Contact WhatsApp number', '012-345 6789'], ['SSM number', '202601012345']]) await by(p, k).fill(v);
    await by(p, 'I checked this SSM number').check(); await by(p, 'Meet on campus').check(); await by(p, 'Campuses it can reach').selectOption('ukm');
    check(!(await left()).length && !await by(p, 'Expiry date').isVisible(), 'nobody has to have seen a certificate');
    await by(p, 'I saw the certificate, the name and number match (optional)').check();
    check(same(await left(), ['Expiry date of the certificate', 'Tick: SSM address confirmed']), `ticked, it needs its date, and here the address (${await left()})`);
    await by(p, 'Expiry date').fill('2027-06-30'); await by(p, 'The SSM address is confirmed').check();
    await press(p, 'Add this shop'); await p.locator('.rk-steps').waitFor();
    const { body } = api.writes.find((w) => w.path === 'partners');
    check(same(body.certificate, { matches: true, expiresOn: '2027-06-30' }) && body.addressChecked === true && /Valid until 30 Jun 2027\./.test(await p.textContent('.rk-steps')), `the shop starts with a checked certificate (${JSON.stringify(body)})`);
    await clean(p, errors, 'adding with a certificate');
    await ctx.close();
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
    check(d.rev === 2 && same(d.content, { name: 'Laptop Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo 10:00-19:00; Tu 10:00-18:00; We-Su off', phone: '03-9123 4567', whatsapp: '012-345 6789', services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: null }], pricesOn: null, offer: { ms: '10% diskaun', en: null, code: 'UPTM10' }, photos: [{ id: 'c'.repeat(32), label: 'counter' }], links: {} }), `exactly what was typed is sent (${JSON.stringify(d)})`);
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
    check(same(api.writes.at(-1).body.content.photos.map((x) => x.id[0]), ['b', 'a']) && same({ ...api.writes.at(-1).body.content, photos: 0, phone: 0, whatsapp: 0 }, { ...FULL, photos: 0, phone: 0, whatsapp: 0, links: {} }), 'another photo can be the main one, the rest stays as it was');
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
    check(/3 steps to go live/.test(await steps.textContent()) && await publish.isDisabled(), 'the page says what is left before it is live');
    check(same(await steps.locator('.rk-parts button').allTextContents(), ['Shop name, done', 'Area', 'Opening hours', 'WhatsApp number, done', 'Services', 'Photos (optional)', 'Student offer (optional)']), `part by part (${await steps.locator('.rk-parts button').allTextContents()})`);
    await toTab(p, 'Summary');
    await steps.getByRole('button', { name: 'Opening hours' }).click();
    check(await p.evaluate(() => document.activeElement.labels[0].textContent) === 'Monday', 'a part goes straight to its box on the card');
    await steps.getByRole('button', { name: 'Student offer (optional)' }).click();
    check(await p.evaluate(() => document.activeElement.labels[0].textContent) === 'Offer in Malay', 'the offer too');
    await by(p, 'Area').fill('Cheras'); await by(p, 'State').selectOption('Kuala Lumpur'); await by(p, 'Monday').check(); await by(p, 'Install SSD').check();
    check(!await publish.isVisible() && /Save or discard your changes before you publish/.test(await steps.textContent()), 'nothing is published while changes are unsaved');
    await press(p, 'Save'); await says(p, 'Shop card saved.');
    check(/2 steps to go live/.test(await steps.textContent()) && await publish.isDisabled() && /Check the SSM certificate first\./.test(await steps.textContent()), 'then its SSM certificate is left');
    await press(steps, 'I saw the certificate');
    await by(steps, 'I saw the certificate, the name and number match').check(); await by(steps, 'Expiry date').fill('2027-12-31');
    await press(steps, 'Save'); await says(p, 'Certificate saved.');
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
    check(/012-345 6789/.test(await two.textContent()) && /011-2345 6789/.test(await two.textContent()) && /Call the old number to confirm before you change it\.Old number not working\? Ask for a photo of the SSM certificate\. The name and the number must match: SSM 202601012345\./.test(await two.textContent()), 'a new number: old and new, a reminder to call, and what to do when nobody answers');
    check(await two.getByRole('link', { name: '012-345 6789' }).getAttribute('href') === 'tel:+60123456789', 'the old number can be tapped to call');
    check(await two.locator('.rk-goes').textContent() === 'Login and card change. The Call button keeps 03-9123 4567.', `what changes is said first (${await two.locator('.rk-goes').textContent()})`);
    api.fail = [409, { detail: 'number in use' }];
    await press(two, 'Change number');
    check(await says(p, 'Another partner already logs in with that number.'), 'a number in use is refused, and why');
    await press(two, 'Change number');
    await two.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'done', logout: false }) && await two.locator('.rk-done').textContent() === 'Number changed. The shop now logs in with 011-2345 6789.', 'then it is changed');
    const told = decodeURIComponent(await two.getByRole('link', { name: 'Open in WhatsApp' }).getAttribute('href'));
    check(told.startsWith('https://wa.me/601123456789?text=Hai, nombor WhatsApp untuk Laptop Contoh') && told.endsWith('Kad anda juga guna nombor ini.') && await p.locator('#detail .primary').count() === 1, `a message to the new number is ready (${told})`);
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

  // The Private tab: the login is this number, and the card may go along.
  async number(browser) {
    const own = structuredClone(FULL); own.whatsapp = '60160000000';
    const both = structuredClone(FULL); both.phone = '60123456789';
    const api = fakeApi({ partners: [live('rk-1', { hasPassword: true, draft: both, live: structuredClone(both) }), live('rk-2', { hasPassword: true, contactPhone: '60100000000', draft: own, live: structuredClone(own) }), partner('rk-3', { draft: { ...structuredClone(FULL), name: 'Belum Siap' } })],
      requests: [request('q1', 'number', '601123456789'), request('q2', 'number', '60177777777', { partnerId: 'rk-2', contactPhone: '60100000000' })] });
    const { ctx, p, errors } = await open(browser, api);
    const openShop = async (n) => { await at(p, 'Shops'); if (await p.locator('.rk-title').isVisible()) await press(p, 'Back to shops'); await p.locator('.rk-open').nth(n).click(); await p.locator('.rk-title').waitFor(); await toTab(p, 'Private'); };
    const box = p.getByLabel('Contact WhatsApp number');
    const goes = p.locator('.rk-goes'), quiet = p.locator('.rk-differs'), moved = p.locator('.rk-moved');
    const typed = async (v) => { await box.fill(v); return await goes.count() ? goes.textContent() : null; };

    await openShop(0);
    check(await goes.count() === 0 && await quiet.isHidden(), 'nothing is said while the card and the login are the same');
    check(await typed('011-2345') === null && await typed('012 345 6789') === null, 'nor for half a number, or the same one in other words');
    check(await typed('013-222 3333') === 'Login and card change. WhatsApp and Call use the new number.', 'a new number: what goes along');
    await goes.locator('svg').evaluate((e) => { e.dataset.first = ''; });
    check(/^Login and card/.test(await typed('013-222 33334')) && await goes.locator('svg[data-first]').count() === 1, 'the same words are not said, or moved, again');
    check(await typed('011-2345 6789') === "Login and card change. WhatsApp and Call use the new number. The shop's request closes too.", 'the number the shop asked for answers its request');
    api.fail = [409, { detail: 'number in use' }];
    await press(p, 'Save');
    check(await says(p, 'Another partner already logs in with that number.') && await moved.count() === 0 && await box.inputValue() === '011-2345 6789', 'a number in use changes nothing, and stays to be corrected');
    await press(p, 'Save');
    await moved.waitFor();
    check(await says(p, 'Details saved.') && api.writes.at(-1).path === 'partners/rk-1/details' && api.writes.at(-1).body.contactPhone === '011-2345 6789', 'saved like any other detail');
    check(await moved.locator('.rk-done').textContent() === 'Number changed. The shop now logs in with 011-2345 6789.' && await moved.locator('.rk-done').evaluate((e) => e === document.activeElement), 'what happened is read out first');
    const href = decodeURIComponent(await moved.getByRole('link', { name: 'Open in WhatsApp' }).getAttribute('href'));
    check(href.startsWith('https://wa.me/601123456789?text=') && href.endsWith('Kad anda juga guna nombor ini.') && await p.locator('#rakan .primary:visible').count() === 1, 'the message for the shop is the one gold button');
    check(await left(p, 1) && await quiet.isHidden(), 'the request is gone from Today, and the card shows the same number');
    await p.getByLabel('Your notes').fill('Sudah telefon');
    await press(p, 'Save');
    check(await says(p, 'Details saved.') && await moved.count() === 1 && !(await moved.locator('.rk-done').evaluate((e) => e === document.activeElement)), 'saving something else keeps the message, without jumping to it');
    await toTab(p, 'Summary'); await toTab(p, 'Private');
    check(await moved.count() === 0, 'another tab puts it away');

    await openShop(1);
    check(await quiet.textContent() === 'The card shows 016-000 0000.Edit the card', 'a card with its own number: a quiet line says so');
    check(await typed('013-222 3333') === 'Only the login changes. The card keeps 016-000 0000.', 'and that number stays');
    check(await typed('016-000 0000') === 'Only the login changes. The card already shows this number.', 'or is the same from now on');
    await box.fill('013-222 3333');
    await press(p, 'Discard');
    check(await goes.count() === 0 && await quiet.isVisible(), 'Discard takes it back');
    await box.fill('013-222 3333');
    await press(p, 'Save');
    await moved.waitFor();
    check(decodeURIComponent(await moved.getByRole('link', { name: 'Open in WhatsApp' }).getAttribute('href')).endsWith('Kata laluan anda tetap sama.') && await tab(p) === 1, 'the message leaves the card out; a request for another number stays open');
    await press(p, 'Edit the card');
    check(await p.getByRole('tab', { name: 'Shop card' }).getAttribute('aria-selected') === 'true', 'the quiet line leads to the card');

    await openShop(2);
    await box.fill('013-222 3333');
    await press(p, 'Save');
    await moved.waitFor();
    check(await moved.textContent() === 'Number changed to 013-222 3333.This shop has no password yet. A login link you sent before no longer works.Make a new login link', `a shop without a password needs a new link (${await moved.textContent()})`);
    await press(moved, 'Make a new login link');
    const letter = moved.getByRole('link', { name: 'Open in WhatsApp' });
    await letter.waitFor();
    check(api.writes.at(-1).path === 'partners/rk-3/link' && decodeURIComponent(await letter.getAttribute('href')).startsWith('https://wa.me/60132223333?text=Hai, permohonan Belum Siap') && await p.locator('#rakan .primary:visible').count() <= 1, 'made and ready to send to the new number');
    await clean(p, errors, 'number');
    await ctx.close();
  },

  // Asking for it on Today when the phone is lost, and a request a shop with
  // its own number on the card made.
  async lostPhone(browser) {
    const own = { ...structuredClone(FULL), whatsapp: '60160000000', phone: null };
    const api = fakeApi({ partners: [live('rk-1', { hasPassword: true, draft: own, live: structuredClone(own) })], requests: [request('q1', 'number', '601123456789')] });
    const { ctx, p, errors } = await open(browser, api, { ...TODAY, width: 390, scheme: 'dark' });
    await p.locator('#queue button').first().click().catch(() => {});
    const one = p.locator('#detail .rk-request');
    await one.locator('.rk-goes').waitFor();
    check(await one.locator('.rk-goes').textContent() === 'Only the login changes. The card keeps 016-000 0000.', 'the card keeps its own number');
    await one.getByLabel('Phone lost or stolen: also log out everywhere').check();
    await press(one, 'Change number');
    await one.locator('.rk-done').waitFor();
    check(same(api.writes.at(-1).body, { status: 'done', logout: true }) && await one.locator('.rk-done').textContent() === 'Number changed. The shop now logs in with 011-2345 6789. It is logged out everywhere.', 'changed and logged out in one press');
    check(decodeURIComponent(await one.getByRole('link', { name: 'Open in WhatsApp' }).getAttribute('href')).endsWith('Kata laluan anda tetap sama.'), 'and the message says nothing about the card');
    await clean(p, errors, 'lost phone');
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

  // What the API refuses is said beside the box, before anything is sent.
  async limits(browser) {
    const api = fakeApi({ partners: [live('rk-1')] });
    const { ctx, p, errors } = await open(browser, api);
    await p.locator('.rk-open').first().click(); await toTab(p, 'Period');
    const last = by(p, 'Last day');
    await last.fill('2029-12-29'); await press(p, 'Save');
    check(same(await p.locator('.rk-error:visible').allTextContents(), ['Choose 12 Jan 2029 or earlier.']) && !api.writes.length && await last.getAttribute('max') === '2029-01-12' && await last.evaluate((e) => e === document.activeElement), 'a last day too far away: the box names the latest one');
    await last.fill('2029-01-12'); await press(p, 'Save');
    check(await says(p, 'Period saved.') && api.writes.at(-1).body.endsOn === '2029-01-12', 'the latest day itself is saved');
    await toTab(p, 'Shop card');
    const ticks = p.getByRole('group', { name: 'Services and prices', exact: true }).getByRole('checkbox');
    for (let i = 0; i < await ticks.count(); i++) await ticks.nth(i).check();
    await press(p, 'Save');
    check(await says(p, 'Shop card saved.') && api.writes.at(-1).body.content.services.length === 10, 'all ten services can be chosen');
    await clean(p, errors, 'limits');
    await ctx.close();
  },

  // docs/specs/shop-links.md: the shop's own website and accounts.
  async links(browser) {
    const OLD = { website: 'https://lama.example.com', tiktok: 'kedaicontoh' };
    const taps = { thisMonth: { ...TAPS, open: 86, website: 7, social: 12 }, lastMonth: { ...TAPS, open: 61, website: 3, social: 8 } };
    const api = fakeApi({ partners: [
      live('rk-1', { taps, sentAt: '2026-12-24T03:02:00Z', live: { ...structuredClone(FULL), links: OLD }, draft: { ...structuredClone(FULL), links: { website: 'https://www.kedai-komputer-contoh-yang-panjang.com.my/servis/laptop', facebook: 'profile.php?id=100012345', instagram: 'kedai.contoh' } } }),
      partner('rk-2', { sentAt: '2026-12-24T03:30:00Z', contactPhone: '60199999999', draft: { ...structuredClone(FULL), name: 'Kedai Baharu', links: { threads: 'kedai.baharu' } } }),
      live('rk-3', { contactPhone: '60188888888', draft: { ...structuredClone(FULL), name: 'Tanpa Pautan' }, live: { ...structuredClone(FULL), name: 'Tanpa Pautan' } })], requests: [request('q1', 'continue', null, { createdAt: '2026-12-24T04:00:00Z' })] });
    const { ctx, p, errors } = await open(browser, api, TODAY);
    const one = p.locator('#detail .rk-change');
    const list = () => one.locator('.rk-tocheck li').evaluateAll((e) => e.map((li) => { const a = li.querySelector('a'); return [a.href, a.textContent, li.querySelector('small').textContent, a.target, /noopener/.test(a.rel)]; }));
    check(same(await list(), [
      ['https://www.kedai-komputer-contoh-yang-panjang.com.my/servis/laptop', 'kedai-komputer-contoh-yang-panjang.com.my/servis/laptop', 'Website, now lama.example.com', '_blank', true],
      ['https://www.facebook.com/profile.php?id=100012345', 'facebook.com/profile.php?id=100012345', 'Facebook, new', '_blank', true],
      ['https://www.instagram.com/kedai.contoh', '@kedai.contoh', 'Instagram, new', '_blank', true]]), `every new link is there to open (${JSON.stringify(await list())})`);
    const text = await one.textContent();
    check(/3 links to check/.test(text) && /Open each one and check that it is this shop\./.test(text), 'with how many, and what to look for');
    check(same(await one.locator('.rk-diff tbody tr').evaluateAll((trs) => trs.map((r) => [...r.cells].map((c) => c.textContent))), [['TikTokChanged', '@kedaicontoh', 'Nothing']]), 'a link that would go is in the table, like other changes');
    for (const width of [320, 1280]) {
      await p.setViewportSize({ width, height: 900 });
      if (width < 500) await p.locator('#queue button').first().click();
      const fit = await one.locator('.rk-tocheck').evaluate((u) => ({ out: [...u.querySelectorAll('a')].some((a) => a.getBoundingClientRect().right > u.getBoundingClientRect().right + 1), low: Math.min(...[...u.querySelectorAll('a')].map((a) => a.getBoundingClientRect().height)) }));
      check(!fit.out && fit.low >= 44, `the links fit at ${width} (${JSON.stringify(fit)})`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/links-check-${width}.png`, fullPage: true });
    }
    await p.evaluate(axe);
    const bad = await p.evaluate(() => window.axe.run('#detail', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
    check(!bad.length, `axe finds nothing (${bad})`);
    await press(one, 'Approve'); await one.locator('.rk-done').waitFor();
    check(api.partners[0].live.links.instagram === 'kedai.contoh', 'Approve puts them on the card');
    await press(p, 'Next thing');
    check(same(await list(), [['https://www.threads.com/@kedai.baharu', '@kedai.baharu', 'Threads', '_blank', true]]) && /1 link to check/.test(await one.textContent()) && /Open it and check that it is this shop\./.test(await one.textContent()), `a new page has its links to check too (${JSON.stringify(await list())})`);
    await p.locator('#queue').getByRole('button', { name: /Wants to continue/ }).click();
    const again = p.locator('#detail .rk-request');
    check(/Check that its links still work and are still this shop:/.test(await again.textContent()) && await again.locator('.sl a').count() === 3, 'a shop that wants to continue: its links to look at again');
    await at(p, 'Shops');
    await p.locator('.rk-open', { hasText: 'Laptop Contoh' }).first().click();
    const sum = (await p.locator('.rk-versus').innerText()).replace(/\s+/g, ' ');
    check(/Website 7 \/ 3 Social media 12 \/ 8/.test(sum), `the two totals are in Summary (${sum})`);
    const report = decodeURIComponent(await p.getByRole('link', { name: "Send last month's report" }).getAttribute('href'));
    check(/Kod dilihat: 0\. Laman web: 3\. Media sosial: 8\. Ini jumlah/.test(report), `and in the monthly report (${report.slice(60, 260)})`);

    await toTab(p, 'Shop card');
    const boxes = p.getByRole('group', { name: 'Website and social media', exact: true });
    const see = p.locator('.rk-preview .sl');
    check(same(await boxes.locator('input').evaluateAll((e) => e.map((i) => i.value)), ['www.kedai-komputer-contoh-yang-panjang.com.my/servis/laptop', 'facebook.com/profile.php?id=100012345', '@kedai.contoh', '', '']) && await see.locator('a').count() === 3, 'the card form has the five boxes');
    await by(boxes, 'Threads').fill('https://www.instagram.com/kedai.contoh');
    await press(p, 'Save');
    check(/This is an Instagram link\. Put it in the Instagram box\./.test(await boxes.textContent()) && await by(boxes, 'Threads').evaluate((e) => e === document.activeElement), 'a link in the wrong box is explained, and not saved');
    await by(boxes, 'Threads').fill('https://www.threads.com/@kedai.contoh'); await by(boxes, 'Facebook').fill('');
    check(same(await see.locator('a').evaluateAll((e) => e.map((a) => a.href)), ['https://www.kedai-komputer-contoh-yang-panjang.com.my/servis/laptop', 'https://www.instagram.com/kedai.contoh', 'https://www.threads.com/@kedai.contoh']), 'the preview follows');
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/links-form.png`, fullPage: true });
    await press(p, 'Save');
    check(await says(p, 'Shop card saved.') && same(api.writes.at(-1).body.content.links, { website: 'https://www.kedai-komputer-contoh-yang-panjang.com.my/servis/laptop', instagram: 'kedai.contoh', threads: 'kedai.contoh' }), `only the filled ones are sent (${JSON.stringify(api.writes.at(-1).body.content?.links)})`);
    await press(p, 'Back to shops');
    await p.locator('.rk-open', { hasText: 'Tanpa Pautan' }).click();
    check(!/Website/.test(await p.locator('.rk-versus').innerText()) && await p.locator('#rakan .sl').count() === 0, 'a shop without links has no totals for them');
    await clean(p, errors, 'links');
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
// Each step of a page: does it fit, can it be tapped, and does axe agree?
async function look(p, width, scheme, steps) {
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
        cut: [...document.querySelectorAll(':is(#rakan, #detail) .badge')].filter((e) => shown(e) && (e.getBoundingClientRect().height > 34 || e.scrollWidth > e.clientWidth + 1)).map((e) => e.textContent).concat([...document.querySelectorAll('.rk-rm input')].filter((e) => shown(e) && e.clientWidth < words(e)).map(() => 'price box')),
        broken: [...document.querySelectorAll('.rk-whole, .rk-save button')].filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return shown(e) && new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1; }).map((e) => e.textContent),
        hidden: [...document.querySelectorAll('.rk-filter, .rk-tabs')].filter((e) => shown(e) && e.scrollWidth > e.clientWidth + 1).length,
        gold: [...document.querySelectorAll('main .primary')].filter(shown).length,
      };
    });
    check(s.over <= 0 && !s.small.length && !s.wrapped.length && !s.cut.length && !s.broken.length && !s.hidden && s.gold <= 1, `${width} ${scheme} ${name}: fits, 44px targets, one-line buttons, one gold at most (${JSON.stringify(s)})`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/admin-${name}-${width}-${scheme}.png`, fullPage: true });
    await p.evaluate(axe);
    const bad = await p.evaluate(() => axe.run(document.querySelector('[data-page]:not([hidden])'), { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].failureSummary)));
    check(!bad.length, `${width} ${scheme} ${name}: axe finds nothing (${bad.join(' | ')})`);
  }
}

for (const [width, scheme] of [[320, 'light'], [390, 'dark'], [900, 'light'], [1280, 'light'], [1280, 'dark']]) {
  parts[`ssm look ${width} ${scheme}`] = async (browser) => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1414 } });
    await page.setContent('<body style="margin:60px;font:28px serif">' + '<p>CERTIFICATE OF REGISTRATION, CONTOH</p>'.repeat(18));
    const shot = await page.screenshot(); await page.close();
    const long = 'Kedai Komputer Dengan Nama Yang Sangat Panjang Sekali';
    const api = fakeApi({ partners: [partner('rk-1', { draft: { ...structuredClone(FULL), name: long }, certificate: sentCert() }), live('rk-2', { ...GOES, draft: { ...structuredClone(FULL), name: 'Servis Contoh' }, certificate: sentCert({ sentAt: '2026-12-24T03:20:00Z' }) }), live('rk-3', { certificate: cert('expired', { late: true }) }), partner('rk-4', { draft: { ...structuredClone(FULL), name: 'Kedai Belum' }, certificate: cert('none') }), live('rk-5', { draft: { ...structuredClone(FULL), name: 'Kedai Sah' }, certificate: cert('valid') }), live('rk-6', { state: 'stopped', endsOn: '2026-12-10', draft: { ...structuredClone(FULL), name: 'Kedai Berhenti' }, certificate: cert('expired') })], waiting: [], rejected: [] });
    const { ctx, p } = await open(browser, api, { width, scheme, hash: '#today' });
    await ctx.route(BUCKET + '/certificates/**', (r) => r.fulfill({ contentType: 'image/png', body: shot }));
    const card = p.locator('#detail .rk-cert');
    const job = async (name) => { if (await p.locator('#detail-close').isVisible()) await p.locator('#detail-close').click(); await p.locator('#queue button', { hasText: name }).click(); };
    await look(p, width, scheme, {
      check: async () => { await job(long); await card.locator('.sm-page img').waitFor(); },
      'check, reject': async () => { await by(card, 'The name and number match').check(); await by(card, 'Expiry date').fill('2026-12-01'); await press(card, 'Reject'); },
      'check, no shop': async () => { await job('Servis Contoh'); await card.locator('.sm-page img').waitFor(); await by(card, 'No expiry date (Sdn. Bhd. or PLT)').check(); },
      rejected: async () => { await press(card, 'Reject'); await press(card, 'Reject certificate'); await card.locator('.rk-done').waitFor(); },
      expired: async () => { await job('Laptop Contoh'); await press(card, 'Take off the site'); },
      steps: async () => { if (await p.locator('#detail-close').isVisible()) await p.locator('#detail-close').click(); await at(p, 'Shops'); await p.locator('.rk-open', { hasText: 'Kedai Belum' }).click(); await press(p.locator('.rk-steps'), 'I saw the certificate'); await press(p.locator('.rk-steps'), 'Save'); },
      'private, checked': async () => { await press(p, 'Back to shops'); await p.locator('.rk-open', { hasText: 'Kedai Sah' }).click(); await toTab(p, 'Private'); await press(p, 'Ask for a new certificate'); await p.locator('.rk-side .rk-bubble').waitFor(); await press(p, 'I saw the certificate'); },
      stopped: async () => { await press(p, 'Back to shops'); await p.locator('.rk-open', { hasText: 'Kedai Berhenti' }).click(); await toTab(p, 'Private'); },
      'add, seen': async () => { await press(p, 'Back to shops'); await press(p, 'Add a shop'); await by(p, 'I saw the certificate, the name and number match (optional)').check(); await press(p, 'Add this shop'); }
    });
    await ctx.close();
  };
  parts[`number look ${width} ${scheme}`] = async (browser) => {
    const own = { ...structuredClone(FULL), name: 'Kedai Nombor Lain', whatsapp: '60160000000' };
    const api = fakeApi({ partners: [live('rk-1', { hasPassword: true }), live('rk-2', { hasPassword: true, draft: own, live: structuredClone(own) }), partner('rk-3', { draft: { ...structuredClone(FULL), name: 'Belum Siap' } })], requests: [request('q1', 'number', '601123456789')] });
    const { ctx, p } = await open(browser, api, { width, scheme, ...TODAY });
    const shop = async (name) => { await p.locator('.rk-open', { hasText: name }).click(); await p.locator('.rk-title').waitFor(); await toTab(p, 'Private'); };
    const box = p.getByLabel('Contact WhatsApp number');
    await look(p, width, scheme, {
      'number asked': async () => { await p.locator('#queue button').first().click(); await p.locator('#detail .rk-goes').waitFor(); },
      'number changed': async () => { await press(p.locator('#detail'), 'Change number'); await p.locator('#detail .rk-bubble').waitFor(); },
      'number typed': async () => { if (await p.locator('#detail-close').isVisible()) await p.locator('#detail-close').click(); await at(p, 'Shops'); await shop('Laptop Contoh'); await box.fill('013-222 3333'); },
      'number saved': async () => { await press(p, 'Save'); await p.locator('.rk-moved .rk-bubble').waitFor(); },
      'number differs': async () => { await press(p, 'Back to shops'); await shop('Kedai Nombor Lain'); },
      'number, no password': async () => { await press(p, 'Back to shops'); await shop('Belum Siap'); await box.fill('013-222 3333'); await press(p, 'Save'); await p.locator('.rk-moved').waitFor(); },
    });
    await ctx.close();
  };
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
    await look(p, width, scheme, steps);
    await ctx.close();
  };
}

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  // Six at a time: all of them at once made a busy machine miss the 5 second waits.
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
