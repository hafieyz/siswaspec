// Admin, the branches of a partner shop (docs/specs/shop-branches.md): what
// waits on Today, the Branches tab and the lines about them elsewhere. Every
// /admin-api call, the map and the photo bucket are faked, in the API's shapes
// and rules. ONLY=text runs the parts whose name has that text.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS; // a folder: save pictures
const BUCKET = 'https://contained-briefcase-c7syhq.t3.storageapi.dev';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const OVERVIEW = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8')).healthy.body;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (x) => structuredClone(x);

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const XSS = '<img src=x onerror=window.__pwned=1>';
const UKM = { lat: 2.9241, lon: 101.781 };
const SHOPS = [{ id: 'o-n1', name: 'Contoh Komputer Bangi', lat: 2.9251, lon: 101.781, city: 'Bangi', state: 'Selangor' }, { id: 'o-n2', name: 'Laptop Jaya', lat: 2.926, lon: 101.783, city: 'Bangi', state: 'Selangor' }];
const NONE = { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0, website: 0, social: 0 };
const taps = (now, was) => ({ thisMonth: { ...NONE, ...now }, lastMonth: { ...NONE, ...was } });
const CARD = { name: 'Kedai Komputer Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00', phone: '60391000000', whatsapp: '60123456789', services: [{ key: 'windows', priceRm: 50 }], pricesOn: '2026-12-20', offer: null, photos: [{ id: 'a'.repeat(32), label: 'front' }] };
const BANGI = { place: 'Bangi, Selangor', address: '5, Jalan Contoh, 43650 Bangi', ...UKM, hours: 'Mo-Su 09:00-21:00', phone: null, whatsapp: null, photos: [{ id: 'b'.repeat(32), label: 'front' }] };
const branch = (o = {}) => ({ id: 'br-1', rev: 3, shopId: null, state: 'live', draft: copy(BANGI), live: copy(BANGI), sentAt: null, reason: null, closedToday: false, closedFrom: null, closedTo: null, closedUntil: null, taps: taps({ whatsapp: 3, directions: 1 }, { whatsapp: 2 }), ...o });
const fresh = (o = {}) => branch({ id: 'br-2', rev: 1, state: 'waiting', live: null, sentAt: '2026-12-24T03:14:00Z', taps: taps(), ...o });
const partner = (o = {}) => ({ id: 'rk-1', shopId: null, state: 'live', rev: 4, contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', address: '12, Jalan Contoh, Cheras', lat: 3.1276, lon: 101.7374, reach: null, notes: '', agreedOn: '2026-12-01', ssmCheckedOn: '2026-12-01', addressCheckedOn: '2026-12-01',
  plan: 'trial', amountRm: null, paidOn: null, startsOn: '2026-12-01', endsOn: '2027-03-01', endedOn: null, closedUntil: null, hasPassword: true, sentAt: null, rejectReason: null, certificate: null, draft: copy(CARD), live: copy(CARD), changed: false, missing: [],
  taps: taps({ open: 20, whatsapp: 9, directions: 5, phone: 2 }, { open: 10, whatsapp: 5, directions: 4 }), mainTaps: taps({ open: 15, whatsapp: 6, directions: 4, phone: 2 }, { open: 9, whatsapp: 3, directions: 4 }), branches: [], ...o });
const other = (id, o = {}) => partner({ id, ...UKM, draft: { ...copy(CARD), name: 'Lain ' + id }, live: { ...copy(CARD), name: 'Lain ' + id }, ...o });

function fakeApi(over = {}) {
  const api = { signedIn: false, writes: [], fail: null, waiting: [], partners: [partner()], requests: [], ...over };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const req = route.request(), p = new URL(req.url()).pathname.replace('/admin-api/', '');
    if (p === 'login') { api.signedIn = true; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, {});
    if (p === 'session') return json(route, 200, { expiresAt: '2026-12-24T10:00:00Z' });
    if (p === 'aid') return json(route, 200, { aids: [], waiting: [], lastSeen: null });
    if (p === 'posts' || p === 'log') return json(route, 200, []);
    if (p === 'photos') return json(route, 200, { waiting: [], approved: [] });
    if (p === 'overview') return json(route, 200, OVERVIEW);
    if (req.method() === 'GET') {
      if (p === 'requests') return json(route, 200, api.requests);
      if (p === 'applications') return json(route, 200, { waiting: api.waiting, rejected: [] });
      if (p === 'partners') return json(route, 200, api.partners.map((x) => ({ ...x, photoUrls: Object.fromEntries([x.draft, x.live, ...(x.branches || []).flatMap((b) => [b.draft, b.live])].filter(Boolean).flatMap((v) => v.photos).map((f) => [f.id, { full: `${BUCKET}/${f.id}-full.webp`, card: `${BUCKET}/${f.id}-card.webp` }])) })));
      return json(route, 404, {});
    }
    const body = req.postDataJSON();
    api.writes.push({ path: p, body });
    if (api.fail) { const [s, b] = api.fail; api.fail = null; return json(route, s, b); }
    const [kind, id, what, bid, act] = p.split('/');
    if (kind === 'applications') { api.waiting = api.waiting.filter((a) => a.id !== id); return json(route, 200, {}); }
    const x = api.partners.find((y) => y.id === id), b = (x?.branches || []).find((y) => y.id === bid);
    if (what !== 'branches' || !x || (bid && !b)) return json(route, 404, { detail: 'not found' });
    if (!bid) { x.branches.push(branch({ id: 'br-new', rev: 1, shopId: body.shopId, draft: body.branch, live: body.branch, taps: taps() })); return json(route, 201, { id: 'br-new' }); }
    if (act === 'remove') { x.branches = x.branches.filter((y) => y !== b); return json(route, 200, {}); }
    if (body.rev !== b.rev || (act === 'save' && b.sentAt)) return json(route, 409, { detail: 'stale' });
    b.rev++;
    if (act === 'reject') Object.assign(b, { sentAt: null, reason: body.reason, state: b.live ? 'live' : 'rejected' });
    if (act === 'approve') { const now = { ...b.draft, ...(body.lat != null && { lat: body.lat, lon: body.lon }) }; Object.assign(b, { sentAt: null, reason: null, state: 'live', draft: now, live: now, shopId: body.shopId }); }
    if (act === 'save') Object.assign(b, { reason: null, state: 'live', draft: body.branch, live: body.branch, shopId: body.shopId });
    return json(route, 200, {});
  };
  return api;
}

async function open(browser, api, { width = 1280, scheme = 'light', hash = '#today' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route('**/data/shops.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ shops: SHOPS }) }));
  await ctx.route(BUCKET + '/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective)); });
  await p.clock.install({ time: new Date('2026-12-24T04:30:00Z') });
  await p.goto(SITE + '/admin.html' + hash, { timeout: 30000 });
  await p.fill('#password', 'not-the-real-password'); await p.fill('#code', '123456'); await p.click('button.primary');
  await p.waitForSelector('#dashboard:not([hidden])'); await p.waitForFunction(() => !document.querySelector('.rk-loading'));
  return { ctx, p, errors };
}
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const by = (where, name) => where.getByLabel(name, { exact: true });
const says = (p, text) => p.waitForFunction((t) => document.querySelector('#status').textContent === t, text, { timeout: 4000 }).then(() => true, async () => { console.log('  status: ' + await p.textContent('#status')); return false; });
const due = (p) => p.$eval('#due', (e) => Number(e.textContent));
const seen = (where) => where.locator('.rk-error').evaluateAll((e) => e.filter((x) => !x.hidden && x.textContent && x.getClientRects().length).map((x) => x.textContent));
const shot = (p, name) => (SHOTS ? p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : null);
async function clean(p, at, errors) {
  await p.evaluate(axe);
  const bad = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
  check(!bad.length, `${at}: no accessibility problems (${bad})`);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(wide <= 0, `${at}: nothing sticks out (${wide})`);
  const small = await p.evaluate(() => (innerWidth > 760 ? [] : [...document.querySelectorAll('.ab-tab :is(button, a), .rk-change :is(button, a:not(.leaflet-control-attribution a))')].filter((b) => b.getClientRects().length && !b.querySelector('img') && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent)));
  check(!small.length, `${at}: everything is big enough to tap (${small})`);
  const csp = await p.evaluate(() => [window.__csp, window.__pwned]);
  check(!errors.length && !csp[0].length && !csp[1], `${at}: no errors (${errors}${csp[0]})`);
}
const toShop = async (p, tab) => { await p.locator('.rk-open', { hasText: 'Kedai Komputer Contoh' }).click(); if (tab) await p.getByRole('tab', { name: tab, exact: true }).click(); };

const parts = {
  // A new one: what the owner checks, and what is sent.
  async approve(browser) {
    for (const [width, scheme] of [[1280, 'light'], [320, 'dark']]) {
      const api = fakeApi({ partners: [partner({ branches: [fresh()] })] });
      const { ctx, p, errors } = await open(browser, api, { width, scheme });
      check(await due(p) === 1 && /Kedai Komputer Contoh[\s\S]*New branch in Bangi/.test(await p.locator('#queue').textContent()), `${width}: it waits on Today (${await due(p)})`);
      if (width < 760) await p.locator('#queue button').first().click();
      const box = p.locator('.rk-change');
      const text = await box.textContent();
      check(/Bangi, Selangor/.test(text) && /5, Jalan Contoh, 43650 Bangi/.test(text) && /9:00 am to 9:00 pm/.test(text) && /Same as the main branch, 012-345 6789/.test(text) && /No call button/.test(text) && /1 of 5, with this one/.test(text) && await box.locator('.rk-map').isVisible() && await box.locator('.ab-photos img').count() === 1, `${width}: everything to check is there (${text.slice(0, 260)})`);
      check(/0 m from UKM\. 0 of 5 partner places used\./.test(text), `${width}: with the campus and its room`);
      const yes = box.getByRole('button', { name: 'Approve', exact: true });
      check(await yes.isDisabled() && /To approve: check the box above\./.test(text), `${width}: and it can't be approved unseen`);
      check(await by(box, 'Yes, Contoh Komputer Bangi, 111 m away').isChecked() && await box.getByRole('radio').count() === 3, `${width}: a shop on our list right there is asked about, and one with its name is chosen`);
      await by(box, 'No, it is new').check();
      await clean(p, `${width} new branch`, errors);
      await shot(p, `today-${width}`);
      await box.getByRole('checkbox').check(); await yes.click();
      await box.locator('.rk-done').waitFor();
      check(same(api.writes, [{ path: 'partners/rk-1/branches/br-2/approve', body: { rev: 1, checked: true, shopId: null } }]), `${width}: approved, the pin left as it was (${JSON.stringify(api.writes)})`);
      check(/Students see the Bangi branch now/.test(await box.textContent()) && /cawangan Bangi untuk Kedai Komputer Contoh sudah kami semak/.test(await box.locator('.rk-bubble').textContent()) && /wa\.me\/60123456789\?text=/.test(await box.locator('.rk-acts a').getAttribute('href')), `${width}: with a message ready for the shop`);
      await p.waitForFunction(() => Number(document.querySelector('#due').textContent) === 0);
      check(!errors.length, `${width}: nothing waits any more (${errors})`);
      await ctx.close();
    }
    // The owner moves the pin: sent with it, and the listing follows.
    const api = fakeApi({ partners: [partner({ branches: [fresh()] })] });
    const { ctx, p } = await open(browser, api);
    const box = p.locator('.rk-change');
    await press(box, 'Edit position');
    await by(box, 'Position on the map').fill('3.0500, 101.7900');
    check(await box.getByRole('radio').count() === 0 && /15\.\d km from|No campus within 10 km|km from/.test(await box.locator('.rk-where').textContent()), `with the pin elsewhere, other shops and another campus (${await box.locator('.rk-where').textContent()})`);
    await by(box, 'Position on the map').fill('2.9252, 101.7810');
    await box.getByRole('checkbox').check();
    api.fail = [409, { detail: 'full' }];
    await press(box, 'Approve');
    check(await says(p, 'A campus near this branch already has 5 partners.'), 'no room, found by the API: said, and the card stays');
    await press(box, 'Approve'); await box.locator('.rk-done').waitFor();
    check(same(api.writes[1].body, { rev: 1, checked: true, shopId: 'o-n1', lat: 2.9252, lon: 101.781 }), `the owner's pin and the listing are sent (${JSON.stringify(api.writes[1].body)})`);
    await ctx.close();
  },

  // A change to one that is live: only what differs.
  async change(browser) {
    const draft = { ...copy(BANGI), place: 'Bandar Baru Bangi, Selangor', whatsapp: '60198765432', photos: [...BANGI.photos, { id: 'c'.repeat(32), label: 'other' }] };
    const api = fakeApi({ partners: [partner({ branches: [branch({ draft, sentAt: '2026-12-24T03:14:00Z', shopId: 'o-n2' })] })] });
    const { ctx, p, errors } = await open(browser, api, { width: 390 });
    check(/Changed its Bangi branch/.test(await p.locator('#queue').textContent()), 'the list says which branch changed');
    await p.locator('#queue button').first().click();
    const box = p.locator('.rk-change'), text = await box.textContent();
    check(/Bandar Baru Bangi, Selangor, now Bangi, Selangor/.test(text) && /019-876 5432, now the main number/.test(text) && !/Hours/.test(text) && await box.locator('.rk-map').count() === 0 && await box.getByRole('radio').count() === 0, `only what changed is shown (${text.slice(0, 220)})`);
    check(await box.locator('.ab-photos img').count() === 2 && /Photo 2, new/.test(await box.locator('.ab-photos li').last().textContent()), 'with the photos, the new one marked');
    await clean(p, 'change', errors);
    await box.getByRole('checkbox').check(); await press(box, 'Approve'); await box.locator('.rk-done').waitFor();
    check(same(api.writes[0].body, { rev: 3, checked: true, shopId: 'o-n2' }) && /perubahan cawangan Bandar Baru Bangi/.test(await box.locator('.rk-bubble').textContent()), `approved, on the same listing (${JSON.stringify(api.writes[0].body)})`);
    await ctx.close();
    // A new address: the old one beside it, and the pin.
    const moved = fakeApi({ partners: [partner({ branches: [branch({ draft: { ...copy(BANGI), address: '9, Jalan Baharu', lat: 2.93 }, sentAt: '2026-12-24T03:14:00Z' })] })] });
    const two = await open(browser, moved);
    const card = two.p.locator('.rk-change');
    check(/Old address\s*5, Jalan Contoh, 43650 Bangi/.test(await card.textContent()) && /9, Jalan Baharu/.test(await card.locator('.rk-step').textContent()) && await card.locator('.rk-map').isVisible() && await card.locator('.ab-photos').count() === 0, 'an address comes with the old one and the map');
    // Meanwhile the shop sent another version.
    moved.partners[0].branches[0].rev = 9;
    await card.getByRole('checkbox').check(); await press(card, 'Approve');
    check(await says(two.p, 'The shop changed this again. The list has been loaded again.'), 'an old version is never approved');
    await two.ctx.close();
  },

  // Rejected with a reason, or no room.
  async reject(browser) {
    const api = fakeApi({ partners: [partner({ branches: [fresh({ draft: { ...copy(BANGI), address: XSS } })] })] });
    const { ctx, p, errors } = await open(browser, api);
    const box = p.locator('.rk-change');
    await press(box, 'Reject'); await press(box, 'Reject branch');
    check(same(await seen(box), ['Write what the shop should fix.']) && !api.writes.length, 'a reason is needed');
    await by(box, 'Reason').fill('Papan tanda tidak nampak'); await press(box, 'Reject branch'); await box.locator('.rk-done').waitFor();
    check(same(api.writes[0], { path: 'partners/rk-1/branches/br-2/reject', body: { rev: 1, reason: 'Papan tanda tidak nampak' } }) && /perlu dibetulkan: Papan tanda tidak nampak\. Apa yang anda isi/.test(await box.locator('.rk-bubble').textContent()), 'it is rejected, and the message says why');
    await p.locator('#menu').getByRole('link', { name: /^Shops/ }).click(); await toShop(p, 'Branches');
    check(/Rejected: “Papan tanda tidak nampak”/.test(await p.locator('.ab-tab').textContent()), 'the Branches tab says so too');
    await clean(p, 'rejected', errors);
    await ctx.close();
    const full = fakeApi({ partners: [partner({ branches: [fresh()] }), ...['a', 'b', 'c', 'd', 'e'].map((x) => other('rk-' + x))] });
    const two = await open(browser, full), card = two.p.locator('.rk-change');
    await card.getByRole('checkbox').check();
    check(await card.getByRole('button', { name: 'Approve', exact: true }).isDisabled() && /UKM already has 5 partners within 10 km, so this branch can't be approved now/.test(await card.textContent()), 'no room at the campus: it says so, and can only wait or be rejected');
    await press(card, 'Reject');
    check(/Tempat rakan di UKM sudah penuh/.test(await by(card, 'Reason').inputValue()), 'with that reason written already');
    await two.ctx.close();
    // Its own place there already: no new one is used.
    const own = fakeApi({ partners: [partner({ branches: [branch(), fresh({ draft: { ...copy(BANGI), place: 'Kajang, Selangor' } })] }), ...['a', 'b', 'c', 'd'].map((x) => other('rk-' + x))] });
    const three = await open(browser, own);
    check(/This shop already has its place there, so no new one is used\./.test(await three.p.locator('.rk-change .rk-where').textContent()), 'a second branch at one campus takes no place');
    await three.ctx.close();
  },

  // The tab: the list, adding, changing, removing.
  async tab(browser) {
    for (const [width, scheme] of [[1280, 'light'], [320, 'dark']]) {
      const api = fakeApi({ partners: [partner({ branches: [branch(), fresh({ draft: { ...copy(BANGI), place: 'Kajang, Selangor' } }), branch({ id: 'br-3', draft: { ...copy(BANGI), place: 'Nilai, Negeri Sembilan', address: 'Baharu' }, live: { ...copy(BANGI), place: 'Nilai, Negeri Sembilan' }, reason: 'Alamat tidak lengkap' })] })] });
      const { ctx, p, errors } = await open(browser, api, { width, scheme, hash: '#shops' });
      check(/Cheras, Kuala Lumpur, and 2 branches/.test(await p.locator('.rk-open').textContent()), `${width}: the list says how many are live`);
      await by(p, 'Find a shop').fill('nilai');
      check(await p.locator('.rk-open').count() === 1, `${width}: and finds a shop by the area of a branch`);
      await toShop(p);
      const table = await p.locator('.ab-by tbody tr').evaluateAll((r) => r.map((x) => [...x.children].map((c) => c.textContent).join(' ')));
      check(same(table, ['Cheras 4 6 2', 'Bangi 1 3 0', 'Nilai 1 3 0']), `${width}: the summary has them one by one (${table})`);
      const report = decodeURIComponent(await p.getByRole('link', { name: "Send last month's report" }).getAttribute('href'));
      check(/Ikut cawangan \(WhatsApp, arah\): Cheras 3, 4; Bangi 2, 0; Nilai 2, 0\. Ini jumlah tekanan sahaja/.test(report), `${width}: and so does the report for the shop (${report.slice(-260)})`);
      await p.getByRole('tab', { name: 'Period', exact: true }).click();
      check(/This shop has 3 places with the main one\. Agree on one total for all of them\./.test(await p.locator('.rk-panel').textContent()), `${width}: the period is for all of them`);
      await p.getByRole('tab', { name: 'Branches', exact: true }).click();
      const tab = p.locator('.ab-tab');
      const rows = await tab.locator('.ab-row').evaluateAll((e) => e.map((x) => [...x.querySelectorAll('strong, small, .badge, button, a')].map((y) => y.textContent).join(' | ')));
      check(same(rows, ['Cheras | Main branch. 12, Jalan Contoh, Cheras | Live', 'Bangi | 5, Jalan Contoh, 43650 Bangi | Live | Edit', 'Kajang | 5, Jalan Contoh, 43650 Bangi | Waiting | Check on Today', 'Nilai | Change rejected: “Alamat tidak lengkap” | Live | Edit']), `${width}: every place with its state (${rows.join('; ')})`);
      const over = await tab.locator('.ab-row').evaluateAll((e) => e.flatMap((x) => { const b = x.querySelector('.badge').getBoundingClientRect(), a = x.querySelector('button, a')?.getBoundingClientRect(); return a && b.right > a.left && b.bottom > a.top && a.bottom > b.top ? [x.textContent] : []; }));
      check(!over.length, `${width}: nothing in a row covers another (${over})`);
      const tabs = await p.locator('.rk-tabs').evaluate((e) => [e.scrollWidth - e.clientWidth, e.getBoundingClientRect().right <= innerWidth]);
      check(tabs[0] <= 0 && tabs[1], `${width}: five tabs still fit (${tabs})`);
      // Adding: what is missing, then sent.
      await press(tab, 'Add a branch');
      const form = tab.locator('.ab-form');
      check(await by(form, 'Area').evaluate((e) => e === document.activeElement) && await form.getByRole('button', { name: 'Cancel', exact: true }).isVisible() && await tab.getByRole('button', { name: 'Add a branch', exact: true }).count() === 0, `${width}: a form opens, with Cancel beside its button`);
      check(await by(form, 'Monday opens').inputValue() === '10:00' && !(await by(form, 'Sunday').isChecked()), `${width}: a new one starts with the main shop's hours`);
      await press(form, 'Add branch');
      check(same(await seen(form), ['Enter the area.', 'Choose the state.', 'Enter the address.', 'Choose the position on the map, or paste the two numbers.']) && !api.writes.length, `${width}: what is missing is said (${await seen(form)})`);
      await clean(p, `${width} tab`, errors);
      await shot(p, `tab-${width}`);
      await by(form, 'Area').fill('Semenyih'); await by(form, 'State').selectOption('Selangor'); await by(form, 'Address').fill('1, Jalan Contoh');
      await by(form, 'Position on the map').fill('2.9252, 101.7810'); await by(form, 'WhatsApp number').fill('012-345 6789'); await by(form, 'Phone number to call').fill('03-1');
      await by(form, 'Monday closes').fill('09:00');
      await press(form, 'Add branch');
      check(same(await seen(form), ['Enter a Malaysian phone number.', 'Closing time must be after opening time, on the same day.']), `${width}: and what is wrong (${await seen(form)})`);
      await by(form, 'Phone number to call').fill('03-8765 0000'); await by(form, 'Monday closes').fill('18:00');
      // Never lost by looking elsewhere.
      await p.getByRole('tab', { name: 'Period', exact: true }).click();
      check(await says(p, 'Save this branch or press Cancel first.') && await form.isVisible(), `${width}: leaving asks to finish it first`);
      api.fail = [409, { detail: 'same area' }];
      await press(form, 'Add branch');
      check(await says(p, 'This shop already has a branch in that area. Write a smaller one, for example the taman.'), `${width}: two in one area are refused`);
      await press(form, 'Add branch');
      check(await says(p, 'Branch added. Students see it now.'), `${width}: added`);
      check(same(api.writes[1], { path: 'partners/rk-1/branches', body: { shopId: 'o-n1', branch: { place: 'Semenyih, Selangor', address: '1, Jalan Contoh', lat: 2.9252, lon: 101.781, hours: 'Mo 10:00-18:00; Tu-Sa 10:00-19:00; Su off', phone: '60387650000', whatsapp: null, photos: [] } } }), `${width}: as the API wants it (${JSON.stringify(api.writes[1])})`);
      check(await tab.locator('.ab-row').count() === 5 && await p.getByRole('tab', { name: 'Branches', exact: true }).getAttribute('aria-selected') === 'true', `${width}: and in the list, still on this tab`);
      // Changing one, from what students see.
      const nilai = tab.locator('.ab-row', { hasText: 'Nilai' });
      await nilai.getByRole('button').click();
      check(await by(form, 'Address').inputValue() === BANGI.address && await form.locator('.ab-photos img').count() === 1, `${width}: Edit opens what students see now`);
      await by(form, 'Address').fill('7, Jalan Contoh');
      await tab.locator('.ab-row', { hasText: 'Bangi' }).first().getByRole('button').click();
      check(await says(p, 'Save this branch or press Cancel first.') && await tab.locator('.ab-form').count() === 1, `${width}: one at a time`);
      await nilai.getByRole('button', { name: /^Cancel/ }).click();
      check(await tab.locator('.ab-form').count() === 0 && api.writes.length === 2, `${width}: Cancel drops what was typed`);
      await nilai.getByRole('button').click(); await by(form, 'Address').fill('7, Jalan Contoh'); await press(form, 'Save branch');
      check(await says(p, 'Branch saved. Students see it now.') && api.writes[2].path === 'partners/rk-1/branches/br-3/save' && api.writes[2].body.rev === 3 && api.writes[2].body.branch.address === '7, Jalan Contoh' && same(api.writes[2].body.branch.photos, BANGI.photos), `${width}: saved, with its photos (${JSON.stringify(api.writes[2])})`);
      await nilai.getByRole('button').click(); await press(form, 'Remove branch');
      check(/Remove the Nilai branch\? It leaves the card at once/.test(await form.textContent()) && api.writes.length === 3, `${width}: removing asks first`);
      await form.locator('.rk-ask').getByRole('button', { name: 'Remove branch', exact: true }).click();
      check(await says(p, 'Branch removed.') && api.writes[3].path === 'partners/rk-1/branches/br-3/remove' && await tab.locator('.ab-row').count() === 4, `${width}: and it is gone`);
      check(!errors.length, `${width}: no errors (${errors})`);
      await ctx.close();
    }
  },

  // Shops where branches have no place, or are off the site too.
  async where(browser) {
    const tabs = async (o) => { const api = fakeApi({ partners: [partner(o)] }); const s = await open(browser, api, { hash: '#shops' }); await toShop(s.p); return { ...s, api, names: await s.p.getByRole('tab').allTextContents() }; };
    for (const [what, o, there] of [['live, none yet', {}, true], ['before the database has them', { branches: undefined, mainTaps: undefined }, false], ['without premises', { address: null, lat: null, lon: null, reach: { ways: ['visit'], campuses: ['ukm'] } }, false], ['not published yet', { state: 'draft', live: null, startsOn: null, endsOn: null }, false]]) {
      const s = await tabs(o);
      check(s.names.includes('Branches') === there && !s.errors.length, `${what}: ${there ? 'a' : 'no'} Branches tab (${s.names}) ${s.errors}`);
      if (there) check(await s.p.locator('.ab-by').count() === 0 && !/Ikut cawangan/.test(decodeURIComponent(await s.p.getByRole('link', { name: "Send last month's report" }).getAttribute('href'))), 'and no word of branches in its numbers');
      await s.ctx.close();
    }
    const off = await tabs({ state: 'draft', live: null, branches: [branch()] });
    await off.p.getByRole('tab', { name: 'Branches', exact: true }).click();
    const tab = off.p.locator('.ab-tab');
    check(/off the site too\. They come back with it\./.test(await tab.textContent()) && await tab.getByRole('button', { name: 'Add a branch' }).count() === 0, 'a shop that is hidden: its branches are off with it');
    await tab.getByRole('button', { name: 'Remove, Bangi' }).click(); await tab.locator('.rk-ask').getByRole('button', { name: 'Remove branch', exact: true }).click();
    check(await says(off.p, 'Branch removed.') && off.api.writes[0].path === 'partners/rk-1/branches/br-1/remove', 'one can still be removed');
    await off.ctx.close();
    const most = await tabs({ branches: [1, 2, 3, 4, 5].map((n) => branch({ id: 'br-' + n })) });
    await most.p.getByRole('tab', { name: 'Branches', exact: true }).click();
    check(/5 of 5/.test(await most.p.locator('.ab-tab').textContent()) && await most.p.getByRole('button', { name: 'Add a branch' }).count() === 0, 'five is the most');
    await most.ctx.close();
  },

  // An application that is a branch of a shop we have.
  async application(browser) {
    const app = (o) => ({ id: 'ap-1', shopName: 'Kedai Contoh Bangi', address: '5, Jalan Contoh, Bangi', area: 'Bangi, Selangor', contactName: 'Contoh', contactPhone: '60123456789', ssm: '202601012345', services: ['windows'], status: 'new', reason: null, repeat: true, branchOf: 'Kedai Komputer Contoh', reach: null, ...UKM, createdAt: '2026-12-24T03:14:00Z', ...o });
    const api = fakeApi({ waiting: [app()], partners: [partner({ branches: [branch({ shopId: 'o-n1' })] })] });
    const { ctx, p, errors } = await open(browser, api);
    const box = p.locator('.rk-app');
    check(/May be a branch/.test(await box.textContent()) && /same as Kedai Komputer Contoh, already a partner/.test(await box.textContent()) && !/also in another application/.test(await box.textContent()), 'the same SSM number: it may be a branch');
    check(await box.getByRole('radio').count() === 0, 'a listing that a branch has is not offered again');
    await clean(p, 'application', errors);
    await press(box, 'Reject');
    check(await box.locator('select').inputValue() === 'branch', 'and that is the reason chosen');
    await press(box, 'Reject application'); await box.locator('.rk-done').waitFor();
    check(same(api.writes[0].body, { status: 'rejected', reason: 'branch' }) && /tekan Tambah cawangan/.test(await box.locator('.rk-bubble').textContent()), 'the message tells the shop where to add it');
    await ctx.close();
    const plain = await open(browser, fakeApi({ waiting: [app({ branchOf: null })] }));
    check(await by(plain.p.locator('.rk-app'), 'No, it is a new shop').count() === 1, 'one that no branch has is');
    await press(plain.p.locator('.rk-app'), 'Reject');
    check(!(await plain.p.locator('.rk-app select option').allTextContents()).includes('A branch of a partner') && /also in another application/.test(await plain.p.locator('.rk-app').textContent()), 'any other application has no such reason');
    await plain.ctx.close();
    // One payment for all of them.
    const closing = fakeApi({ partners: [partner({ branches: [branch()] })], requests: [{ id: 'rq-1', kind: 'continue', value: null, status: 'open', lat: null, lon: null, nowLat: 3.1276, nowLon: 101.7374, place: 'Cheras, Kuala Lumpur', partnerId: 'rk-1', shopName: 'Kedai Komputer Contoh', contactPhone: '60123456789', address: '12, Jalan Contoh', reach: null, nowReach: null, endsOn: '2027-03-01', createdAt: '2026-12-24T03:14:00Z' }] });
    const three = await open(browser, closing);
    check(/This shop has 2 places with the main one\. Agree on one total/.test(await three.p.locator('.rk-request').textContent()), 'a shop that wants to continue: how many places it has');
    await three.ctx.close();
  }
};

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  await Promise.all(Object.entries(parts).filter(([name]) => !only || name.includes(only)).map(([name, run]) =>
    run(browser).catch((e) => check(false, `${name} stopped: ${e.message.split('\n').slice(0, 4).join(' ')}`))));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
