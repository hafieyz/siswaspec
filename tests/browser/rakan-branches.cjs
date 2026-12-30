// A partner shop's branches on its own page, /rakan (docs/specs/shop-branches.md):
// adding one, changing it, closing it for a day, removing it. Every /rakan-api
// call, the map and the photo bucket are faked, in the API's shapes and rules.
// ONLY=text runs the parts whose name has that text; SHOTS=dir saves pictures.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS;
const BUCKET = 'https://contained-briefcase-c7syhq.t3.storageapi.dev';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (x) => structuredClone(x);

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const PICTURE = path.join(os.tmpdir(), `cawangan-${process.pid}.png`);
fs.writeFileSync(PICTURE, PNG);
const TODAY = '2026-12-24'; // a Thursday
const XSS = '<img src=x onerror=window.__pwned=1>';
const NONE = { open: 0, code: 0, whatsapp: 0, directions: 0, phone: 0, website: 0, social: 0 };
const taps = (o) => ({ thisMonth: { ...NONE, ...o }, lastMonth: { ...NONE } });
const CARD = { name: 'Kedai Komputer Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00', phone: '60391000000', whatsapp: '60123456789', services: [{ key: 'windows', priceRm: 50 }], pricesOn: '2026-12-20', offer: null, photos: [{ id: 'a'.repeat(32), label: 'front' }] };
const KAJANG = { place: 'Kajang, Selangor', address: '5, Jalan Contoh, 43000 Kajang', lat: 2.9935, lon: 101.7874, hours: 'Mo-Su 09:00-21:00', phone: null, whatsapp: null, photos: [{ id: 'b'.repeat(32), label: 'front' }] };
const branch = (o = {}) => ({ id: 'br-1', rev: 1, state: 'live', draft: copy(KAJANG), live: copy(KAJANG), sentAt: null, reason: null, closedToday: false, closedFrom: null, closedTo: null, closedUntil: null, taps: taps({}), ...o });
const waiting = (o = {}) => branch({ id: 'br-2', state: 'waiting', draft: { ...copy(KAJANG), place: 'Bangi, Selangor' }, live: null, sentAt: '2026-12-23T04:00:00Z', ...o });
const refused = (o = {}) => waiting({ id: 'br-3', state: 'rejected', draft: { ...copy(KAJANG), place: 'Semenyih, Selangor' }, sentAt: null, reason: 'Papan tanda tidak nampak. ' + XSS, ...o });
const shop = (over = {}) => ({ state: 'live', canEdit: true, rev: 7, draft: copy(CARD), live: copy(CARD), sentAt: null, rejectReason: null, askPrices: false, closedToday: false, closedFrom: null, closedTo: null, closedUntil: null, plan: 'trial',
  certificate: { state: 'valid', due: 'valid', reason: null, checkedOn: '2026-01-02', expiresOn: '2027-12-31' }, address: '12, Jalan Contoh, 56100 Cheras', lat: 3.1, lon: 101.7374, reach: null, loginPhone: '60123456789', requests: [], card: { id: 'rk-1' }, missing: [],
  endsOn: '2027-03-24', endedOn: null, taps: taps({ whatsapp: 9, directions: 5, phone: 2, open: 20 }), mainTaps: taps({ whatsapp: 6, directions: 4, phone: 2, open: 15 }), branches: [], ...over });

function fakeApi(over = {}) {
  const api = { me: shop(), notices: [], writes: [], fail: null, uploads: 0, ...over };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const req = route.request(), p = new URL(req.url()).pathname.replace('/rakan-api/', ''), me = api.me;
    const upload = p === 'branch-photos', post = req.method() === 'POST', body = post && !upload ? req.postDataJSON() : null;
    if (p === 'notices') return json(route, 200, { notices: api.notices });
    if (p === 'notices/seen') return route.fulfill({ status: 204 });
    if (post) api.writes.push({ path: p, body, header: req.headers()['x-rakan'], type: req.headers()['content-type'], bytes: upload ? req.postDataBuffer().length : 0 });
    if (post && api.fail) { const f = api.fail; api.fail = null; return f === 'drop' ? route.abort() : json(route, ...f); }
    if (p === 'me') {
      for (const b of me.branches || []) b.closedUntil = b.closedFrom && b.closedFrom <= TODAY ? b.closedTo : b.closedToday ? TODAY : null;
      const ids = [me.draft, me.live, ...(me.branches || []).flatMap((b) => [b.draft, b.live])].filter(Boolean).flatMap((v) => v.photos.map((f) => f.id));
      return json(route, 200, { ...me, photoUrls: Object.fromEntries(ids.map((i) => [i, { full: `${BUCKET}/${i}-full.webp`, card: `${BUCKET}/${i}-card.webp` }])) });
    }
    if (upload) return json(route, 201, { id: 'cdef'[api.uploads++].repeat(32) });
    if (p === 'branches') {
      const id = 'br-' + (90 + me.branches.length);
      me.branches.push(branch({ id, state: 'waiting', draft: body.branch, live: null, sentAt: '2026-12-24T04:30:00Z' }));
      return json(route, 201, { id });
    }
    const [, id, act] = p.split('/'), b = (me.branches || []).find((x) => x.id === id);
    if (!p.startsWith('branches/') || !b) return json(route, 404, { detail: 'not found' });
    if (act === 'remove') { me.branches = me.branches.filter((x) => x !== b); return json(route, 200, { status: 'removed' }); }
    if (act === 'closed-today') { b.closedToday = body.closed; if (!body.closed) b.closedFrom = b.closedTo = null; return json(route, 200, { status: 'saved' }); }
    if (act === 'closing') { b.closedFrom = body.first; b.closedTo = body.last; b.closedToday = false; return json(route, 200, { status: 'saved' }); }
    if (body.rev !== b.rev) return json(route, 409, { detail: 'stale' });
    b.rev++;
    if (act === 'discard') { b.draft = copy(b.live); b.sentAt = b.reason = null; return json(route, 200, { status: 'saved' }); }
    b.draft = body.branch; b.reason = null;
    if (b.live) Object.assign(b.live, { hours: b.draft.hours, phone: b.draft.phone }); else b.state = 'waiting';
    const key = (v) => JSON.stringify(Object.keys(KAJANG).map((k) => v[k]));
    b.sentAt = b.live && key(b.draft) === key(b.live) ? null : '2026-12-24T04:30:00Z';
    return json(route, 200, { status: 'saved' });
  };
  return api;
}

async function open(browser, api, { width = 1280, height = 900, scheme = 'light', reduce = true, lang = 'ms' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference', serviceWorkers: 'block' });
  await ctx.route('**/rakan-api/**', api.handle);
  await ctx.route(/\/rakan\.html$/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  await ctx.route(BUCKET + '/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route(/tile\.openstreetmap\.org/, (r) => (api.noMap ? r.abort() : r.fulfill({ status: 200, contentType: 'image/png', body: PNG })));
  await ctx.addInitScript((l) => { localStorage.setItem('siswaSpecs_rakanLang', l); localStorage.setItem('siswaSpecs_rakanServis', '1'); window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective)); }, lang);
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date(TODAY + 'T12:30:00+08:00'));
  p.setDefaultTimeout(9000);
  const errors = []; p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(SITE + '/rakan.html');
  await p.waitForSelector('.rs.is-home h1');
  return { ctx, p, errors };
}
const rows = (p) => p.locator('.br-row').evaluateAll((e) => e.map((x) => [...x.querySelectorAll('.br-names b, .br-names small, .rs-badge')].map((y) => y.textContent).join(' | ')));
const errorsOf = (p) => p.locator('.is-edit :is(.rs-error)').evaluateAll((e) => e.filter((x) => !x.hidden && x.textContent && x.getClientRects().length).map((x) => x.textContent));
const go = (p) => p.locator('.is-edit .rs-big');
const label = (p, text) => p.getByLabel(text, { exact: true });
// The map opens at the main shop, which is no answer: it has to be moved.
async function pin(p) {
  await p.locator('#br-pin').click();
  await p.waitForSelector('dialog .leaflet-container');
  for (let i = 0; i < 3; i++) await p.getByRole('button', { name: /Zum masuk|Zoom in/ }).first().click();
  check(await p.locator('.sp-use').isDisabled(), "the map starts at the main shop, which is not a choice yet");
  const { x, y, width, height } = await p.locator('.sp-map').boundingBox(); // the arrow keys pan by the clock, which stands still here
  await p.mouse.move(x + width / 3, y + height / 3); await p.mouse.down(); await p.mouse.move(x + width / 3 + 60, y + height / 3 + 40, { steps: 5 }); await p.mouse.up();
  await p.locator('.sp-use:enabled').click();
  await p.waitForSelector('.sp-done');
}
async function clean(p, at, errors) {
  await p.evaluate(axe);
  const bad = await p.evaluate(() => window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
  check(!bad.length, `${at}: no accessibility problems (${bad})`);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(wide <= 0, `${at}: nothing sticks out (${wide})`);
  const small = await p.evaluate(() => (innerWidth > 760 ? [] : [...document.querySelectorAll('.br-panel button, .br-form button, .br-today button, .br-out button, .br-form input:not([type=checkbox]), .br-form select')].filter((b) => b.getClientRects().length && !b.closest('[hidden]') && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent || b.id)));
  check(!small.length, `${at}: everything is big enough to tap (${small})`);
  const csp = await p.evaluate(() => window.__csp);
  check(!errors.length && !csp.length && !(await p.evaluate(() => window.__pwned)), `${at}: no errors (${errors}${csp})`);
}
const shot = (p, name) => (SHOTS ? p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) : null);

const parts = {
  // The list on the shop's home.
  async list(browser) {
    const all = [branch({ taps: taps({ whatsapp: 3, directions: 1 }) }), waiting(), refused(), branch({ id: 'br-4', draft: { ...copy(KAJANG), place: 'Nilai, Negeri Sembilan', address: 'Baharu' }, live: { ...copy(KAJANG), place: 'Nilai, Negeri Sembilan' }, sentAt: '2026-12-23T04:00:00Z' }), branch({ id: 'br-5', draft: { ...copy(KAJANG), place: 'Ampang, Selangor', address: 'Baharu' }, live: { ...copy(KAJANG), place: 'Ampang, Selangor' }, reason: 'Alamat tidak lengkap.', closedToday: true })];
    for (const [lang, width, scheme] of [['ms', 1280, 'light'], ['en', 320, 'dark']]) {
      const ms = lang === 'ms', api = fakeApi({ me: shop({ branches: copy(all) }) });
      const { ctx, p, errors } = await open(browser, api, { lang, width, scheme });
      const seen = await rows(p);
      check(seen.length === 6 && seen[0] === (ms ? 'Cheras | Cawangan utama | Dipaparkan' : 'Cheras | Main branch | Live'), `${lang}: the main branch comes first (${seen[0]})`);
      check(/^Kajang \| (Hari ini|Today) 9.* \| (Dipaparkan|Live)$/.test(seen[1]), `${lang}: a live one shows today's hours (${seen[1]})`);
      check(seen[2] === (ms ? 'Bangi | Kami sedang semak | Menunggu' : 'Bangi | We are checking it | Waiting') && seen[3] === (ms ? 'Semenyih | Belum diluluskan. Lihat sebabnya | Perlu dibetulkan' : 'Semenyih | Not approved yet. See why | Needs fixing'), `${lang}: one that waits and one to fix (${seen[2]}; ${seen[3]})`);
      check(/Nilai .*(Perubahan menunggu|Change waiting)$/.test(seen[4]) && seen[5] === (ms ? 'Ampang | Perubahan belum diluluskan. Lihat sebabnya | Perlu dibetulkan' : 'Ampang | Change not approved yet. See why | Needs fixing'), `${lang}: and changes to a live one (${seen[4]}; ${seen[5]})`);
      check(await p.locator('.br-add').count() === 0 && (ms ? /sudah ada 5/ : /already have 5/).test(await p.locator('.br-panel').textContent()), `${lang}: with five, there is no button to add`);
      check((await p.locator('.br-main').textContent()) === (ms ? 'Cawangan utama, Cheras' : 'Main branch, Cheras'), `${lang}: "today" says which shop it is for`);
      const by = await p.locator('.br-by tbody tr').evaluateAll((r) => r.map((x) => [...x.children].map((c) => c.textContent).join(' ')));
      check(same(by, ['Cheras 6 4 2', 'Kajang 3 1 0', 'Nilai 0 0 0', 'Ampang 0 0 0']), `${lang}: this month, by branch (${by})`);
      await clean(p, `${lang} ${width} list`, errors);
      await shot(p, `list-${lang}-${width}`);
      await ctx.close();
    }
    for (const [what, me, there] of [['no branches yet', shop(), true], ['without premises', shop({ address: null, lat: null, lon: null, reach: { ways: ['visit'], campuses: ['uptm'] } }), false], ['before the database has them', shop({ branches: undefined, mainTaps: undefined }), false], ['a new shop', shop({ state: 'draft', live: null, card: null, endsOn: null }), false], ['an ended shop', shop({ state: 'ended', canEdit: false, live: null, card: null, endsOn: null, endedOn: '2026-12-01', branches: [branch()] }), false]]) {
      const { ctx, p, errors } = await open(browser, fakeApi({ me }));
      check(await p.locator('.br-panel').count() === (there ? 1 : 0) && await p.locator('.br-main').count() === 0 && !errors.length, `${what}: ${there ? 'an offer to add one' : 'no word of branches'} (${errors})`);
      if (there) check(/Kedai anda ada di tempat lain juga/.test(await p.locator('.br-panel').textContent()) && await p.locator('.br-by').count() === 0, 'and says why');
      await ctx.close();
    }
  },

  // A new one, from the button to the list.
  async add(browser) {
    for (const [lang, width] of [['ms', 1280], ['en', 320]]) {
      const ms = lang === 'ms', api = fakeApi({ me: shop({ branches: [branch()] }) });
      const { ctx, p, errors } = await open(browser, api, { lang, width });
      await p.locator('.br-add button').click();
      check((await p.locator('h1').textContent()) === (ms ? 'Tambah cawangan' : 'Add a branch'), `${lang}: the form opens`);
      check((await p.locator('.rs-sum').textContent()) === (ms ? 'Isnin hingga Sabtu, 10:00 pagi hingga 7:00 malam. Tutup Ahad.' : 'Monday to Saturday, 10:00 am to 7:00 pm. Closed Sunday.'), `${lang}: with the main branch's hours in it (${await p.locator('.rs-sum').textContent()})`);
      check((ms ? /Guna WhatsApp cawangan utama, 012-345 6789/ : /Use the main branch's WhatsApp, 012-345 6789/).test(await p.locator('.br-form').textContent()) && !(await label(p, ms ? 'Nombor WhatsApp cawangan ini' : "This branch's WhatsApp number").isVisible()), `${lang}: and its WhatsApp`);
      await go(p).click();
      check(same(await errorsOf(p), ms ? ['Isi kawasan.', 'Pilih negeri.', 'Isi alamat, tidak lebih 300 aksara.', 'Tandakan lokasi di peta.', 'Tambah satu foto dari luar kedai.', 'Tandakan kotak ini jika betul.'] : ['Enter the area.', 'Choose the state.', 'Enter the address, at most 300 characters.', 'Mark the location on the map.', 'Add one photo from outside the shop.', 'Tick this box if it is right.']) && !api.writes.length, `${lang}: empty, it says what is missing (${await errorsOf(p)})`);
      check(await p.evaluate(() => document.activeElement.placeholder === 'Kajang'), `${lang}: and goes to the first`);
      await clean(p, `${lang} ${width} errors`, errors);
      await label(p, ms ? 'Kawasan' : 'Area').fill(' kajang '); await p.locator('#br-state').selectOption('Selangor');
      await label(p, ms ? 'Alamat penuh' : 'Full address').fill('https://maps.app.goo.gl/x');
      await p.setInputFiles('.br-form input[type=file]', PICTURE);
      await p.waitForSelector('.br-photos img[src^="data:"]');
      const up = api.writes[0];
      check(up.path === 'branch-photos' && up.header === '1' && up.type === 'image/jpeg' && up.bytes > 100, `${lang}: a photo is sent at once, made smaller (${up.type})`);
      await p.setInputFiles('.br-form input[type=file]', PICTURE); await p.waitForFunction(() => document.querySelectorAll('.br-photos img').length === 2);
      await p.setInputFiles('.br-form input[type=file]', PICTURE); await p.waitForFunction(() => document.querySelectorAll('.br-photos img').length === 3);
      check(await p.locator('.br-photos .rs-add').count() === 0 && await p.locator('.rs-cover').count() === 1, `${lang}: three at most, and the first is the main one`);
      await p.locator('.br-photos .rs-drop').first().click();
      await pin(p);
      await p.locator('.br-own input').check();
      await go(p).click();
      check(same(await errorsOf(p), ms ? ['Anda sudah ada cawangan di Kajang. Tulis kawasan yang lebih kecil, contohnya nama taman.', 'Tulis alamat penuh, bukan pautan. Tandakan lokasi pada peta di bawah.'] : ['You already have a branch in Kajang. Write a smaller area, for example the name of the taman.', 'Write the full address, not a link. Mark the location on the map below.']), `${lang}: no two in one area, and no link for an address (${await errorsOf(p)})`);
      await label(p, ms ? 'Kawasan' : 'Area').fill('Bandar Baru Bangi'); await label(p, ms ? 'Alamat penuh' : 'Full address').fill('7, Jalan Contoh, 43650 Bangi');
      await p.locator('.br-form .rs-tick input').first().uncheck();
      await label(p, ms ? 'Nombor WhatsApp cawangan ini' : "This branch's WhatsApp number").fill('019-876 54');
      await go(p).click();
      check(same(await errorsOf(p), [ms ? 'Nombor ini tidak lengkap. Contoh: 012-345 6789' : 'This number is not complete. Example: 012-345 6789']), `${lang}: a number has to be complete (${await errorsOf(p)})`);
      await label(p, ms ? 'Nombor WhatsApp cawangan ini' : "This branch's WhatsApp number").fill('019-876 5432');
      await label(p, ms ? 'Nombor telefon' : 'Phone number').fill('03-8765 0000');
      await shot(p, `add-${lang}-${width}`);
      api.fail = [503, { detail: 'Rakan not available' }];
      await go(p).click();
      await p.waitForFunction(() => document.querySelector('.rs-says').textContent);
      check(await label(p, ms ? 'Kawasan' : 'Area').inputValue() === 'Bandar Baru Bangi' && await go(p).isEnabled(), `${lang}: when it fails, nothing typed is lost`);
      await go(p).click();
      await p.waitForSelector('.is-home .rs-done');
      const sent = api.writes[api.writes.length - 1];
      check(sent.path === 'branches' && sent.body.same === true && same(sent.body.branch, { place: 'Bandar Baru Bangi, Selangor', address: '7, Jalan Contoh, 43650 Bangi', lat: sent.body.branch.lat, lon: sent.body.branch.lon, hours: 'Mo-Sa 10:00-19:00; Su off', phone: '60387650000', whatsapp: '60198765432', photos: [{ id: 'd'.repeat(32), label: 'front' }, { id: 'e'.repeat(32), label: 'other' }] }) && Math.abs(sent.body.branch.lat - 3.1) < 0.02, `${lang}: it is sent as the API wants it (${JSON.stringify(sent.body)})`);
      check((ms ? /Cawangan Bandar Baru Bangi dihantar/ : /The Bandar Baru Bangi branch is sent/).test(await p.locator('.rs-done').textContent()) && (await rows(p)).some((x) => /^Bandar Baru Bangi/.test(x)), `${lang}: and it is in the list`);
      check(!errors.length, `${lang}: no errors (${errors})`);
      await ctx.close();
    }
    // The API refuses what this page could not know.
    const api = fakeApi({ me: shop({ branches: [refused()] }) });
    const { ctx, p } = await open(browser, api);
    await p.locator('button.br-row').click();
    api.fail = [409, { detail: 'same area' }];
    await go(p).click(); await p.waitForFunction(() => document.querySelector('.rs-says').textContent);
    check(/sudah ada cawangan di Semenyih/.test(await p.locator('.rs-says').textContent()), 'the same area, found by the API');
    api.fail = [404, { detail: 'not found' }];
    await go(p).click(); await p.waitForSelector('.is-home');
    check(/telah berubah di tempat lain/.test(await p.locator('.rs').textContent()), 'gone meanwhile: the page is loaded again, and says so');
    await ctx.close();
    // No map: the pin can't be left out, so the page doesn't say so.
    const off = await open(browser, fakeApi({ noMap: true }));
    await off.p.locator('.br-add button').click(); await off.p.locator('#br-pin').click();
    await off.p.waitForSelector('.sp-field [role=status]', { timeout: 20000 });
    check(!/tanpa lokasi/.test(await off.p.locator('.sp-field').textContent()) && /Peta tidak dapat dimuatkan/.test(await off.p.locator('.sp-field').textContent()), `without a map it asks to try again (${await off.p.locator('.sp-field').textContent()})`);
    await off.ctx.close();
  },

  // Changing one that students see.
  async change(browser) {
    for (const [lang, width] of [['ms', 390], ['en', 1280]]) {
      const ms = lang === 'ms', api = fakeApi({ me: shop({ branches: [branch(), waiting()] }) });
      const { ctx, p, errors } = await open(browser, api, { lang, width });
      const kajang = p.locator('button.br-row', { hasText: 'Kajang' });
      await kajang.click();
      check((await p.locator('h1').textContent()) === 'Kajang' && (await go(p).textContent()) === (ms ? 'Simpan' : 'Save') && await p.locator('.br-own').count() === 0, `${lang}: its own page`);
      await go(p).click();
      check((await p.locator('.rs-says').textContent()) === (ms ? 'Tiada apa yang berubah.' : 'Nothing changed.') && !api.writes.length, `${lang}: nothing changed, nothing sent`);
      await clean(p, `${lang} ${width} branch`, errors);
      await shot(p, `branch-${lang}-${width}`);
      await label(p, ms ? 'Nombor telefon' : 'Phone number').fill('03-8765 1111');
      check((await go(p).textContent()) === (ms ? 'Simpan' : 'Save') && (ms ? /terus dipaparkan/ : /show at once/).test(await p.locator('.is-edit > .rs-n').last().textContent()), `${lang}: a phone number shows at once`);
      await go(p).click(); await p.waitForSelector('.is-home .rs-done');
      check(api.writes[0].path === 'branches/br-1' && api.writes[0].body.rev === 1 && api.writes[0].body.branch.phone === '60387651111' && same(api.writes[0].body.branch.photos, KAJANG.photos) && /Dipaparkan|Live/.test((await rows(p))[1]), `${lang}: it is saved and stays live (${(await rows(p))[1]})`);
      await kajang.click();
      await label(p, ms ? 'Alamat penuh' : 'Full address').fill('9, Jalan Baharu, 43000 Kajang');
      check((await go(p).textContent()) === (ms ? 'Hantar untuk semakan' : 'Send for checking') && (ms ? /Yang lama kekal/ : /The old ones stay/).test(await p.locator('.is-edit > .rs-n').last().textContent()), `${lang}: an address is checked first`);
      await go(p).click(); await p.waitForSelector('.is-home .rs-done');
      check((ms ? /Perubahan Kajang dihantar/ : /Your Kajang changes are sent/).test(await p.locator('.rs-done').textContent()) && /menunggu|waiting/.test((await rows(p))[1]), `${lang}: it waits (${(await rows(p))[1]})`);
      // And back, before the owner looks.
      await kajang.click();
      check(/masih nampak yang lama|still see the old/.test(await p.locator('.is-edit').textContent()), `${lang}: its page says students see the old one`);
      await p.getByRole('button', { name: ms ? 'Batalkan perubahan' : 'Cancel the changes' }).click();
      await p.getByRole('button', { name: ms ? 'Ya, batalkan' : 'Yes, cancel them' }).click();
      await p.waitForSelector('.is-home .rs-done');
      check(api.writes[api.writes.length - 1].path === 'branches/br-1/discard' && !/menunggu|waiting/.test((await rows(p))[1]), `${lang}: a change can be taken back`);
      // One that waits is still open to change, and can't be cancelled, only removed.
      await p.locator('button.br-row', { hasText: 'Bangi' }).click();
      check(await p.getByRole('button', { name: ms ? 'Batalkan perubahan' : 'Cancel the changes' }).count() === 0 && await p.locator('.br-today').count() === 0, `${lang}: a new one has no day to close and nothing to go back to`);
      await p.goBack(); await p.waitForSelector('.is-home');
      check(!errors.length, `${lang}: no errors (${errors})`);
      await ctx.close();
    }
  },

  // Rejected: the reason, and everything still filled in.
  async fix(browser) {
    const api = fakeApi({ me: shop({ branches: [refused(), branch({ draft: { ...copy(KAJANG), address: 'Jalan' }, reason: 'Alamat tidak lengkap.' })] }) });
    const { ctx, p, errors } = await open(browser, api, { width: 390 });
    await p.locator('button.br-row', { hasText: 'Semenyih' }).click();
    check((await p.locator('.br-why').textContent()).includes('“Papan tanda tidak nampak. ' + XSS + '”') && await label(p, 'Alamat penuh').inputValue() === KAJANG.address, 'the reason is on top, as text, and the form is as it was sent');
    await clean(p, 'rejected', errors);
    await shot(p, 'fix-390');
    await go(p).click(); await p.waitForSelector('.is-home .rs-done');
    check(api.writes[0].path === 'branches/br-3' && /^Semenyih .*Menunggu$/.test((await rows(p))[1]), `it can be sent again as it is (${(await rows(p))[1]})`);
    await p.locator('button.br-row', { hasText: 'Kajang' }).click();
    check(/Alamat tidak lengkap/.test(await p.locator('.br-why').textContent()) && await label(p, 'Alamat penuh').inputValue() === 'Jalan' && await p.getByRole('button', { name: 'Batalkan perubahan' }).count() === 1, 'a change that was refused keeps what was typed, and can be dropped');
    await ctx.close();
  },

  // Closed today, for some days, and gone.
  async closing(browser) {
    const api = fakeApi({ me: shop({ branches: [branch()] }) });
    const { ctx, p, errors } = await open(browser, api, { width: 390 });
    await p.locator('button.br-row').click();
    await label(p, 'Nombor telefon').fill('03-8765 1111');
    const flip = p.getByRole('switch');
    await flip.click(); await p.waitForFunction(() => document.querySelector('.br-today [role=switch]').getAttribute('aria-checked') === 'false');
    check(same(api.writes, [{ ...api.writes[0], path: 'branches/br-1/closed-today', body: { closed: true } }]) && (await p.locator('.br-today h2').textContent()) === 'Cawangan ditutup hari ini', 'the switch closes this branch only');
    check(await label(p, 'Nombor telefon').inputValue() === '03-8765 1111' && await go(p).isEnabled() && await p.evaluate(() => document.activeElement.getAttribute('role') === 'switch'), 'and leaves what was typed below alone');
    await flip.click(); await p.waitForFunction(() => document.querySelector('.br-today [role=switch]').getAttribute('aria-checked') === 'true');
    await p.getByRole('button', { name: 'Cuti lebih lama? Pilih tarikh' }).click();
    await label(p, 'Hari pertama').fill('2026-12-30'); await label(p, 'Hari terakhir').fill('2026-12-28');
    await p.getByRole('button', { name: 'Simpan tarikh' }).click();
    check(/Hari terakhir mesti/.test((await errorsOf(p)).join()) && api.writes.length === 2, `dates in the wrong order are not sent (${await errorsOf(p)})`);
    await go(p).click();
    check(api.writes.length === 2 && /Simpan tarikh/.test((await errorsOf(p)).join()), `dates that were not saved are not forgotten (${await errorsOf(p)})`);
    await label(p, 'Hari terakhir').fill('2027-01-02');
    await p.getByRole('button', { name: 'Simpan tarikh' }).click();
    await p.waitForFunction(() => /30 Disember/.test(document.querySelector('.br-today').textContent));
    check(same(api.writes[2].body, { first: '2026-12-30', last: '2027-01-02' }) && (await p.locator('.br-today h2').textContent()) === 'Cawangan dibuka hari ini', `dates ahead are shown (${await p.locator('.br-today').textContent()})`);
    await clean(p, 'closing', errors);
    await p.getByRole('button', { name: 'Buang tarikh tutup' }).click();
    await p.waitForFunction(() => !/30 Disember/.test(document.querySelector('.br-today').textContent));
    check(same(api.writes[3].body, { first: null, last: null }), 'and can be taken away');
    // Leaving asks, because the phone number was never saved.
    await p.locator('.rs-back').click();
    check(await p.getByText('Ya, keluar').or(p.locator('.rs-ask:not([hidden])')).first().isVisible(), 'leaving still asks about what was typed');
    await p.locator('.rs-ask:not([hidden]) button').last().click();
    await p.getByRole('button', { name: 'Buang cawangan ini' }).click();
    check(/Buang cawangan Kajang\?/.test(await p.locator('.br-out').textContent()) && api.writes.length === 4, 'removing asks first');
    await p.getByRole('button', { name: 'Ya, buang' }).click();
    await p.waitForSelector('.is-home .rs-done');
    check(api.writes[4].path === 'branches/br-1/remove' && /Cawangan Kajang sudah dibuang/.test(await p.locator('.rs-done').textContent()) && await p.locator('.br-row').count() === 0, 'then it is gone at once');
    check(!errors.length, `no errors (${errors})`);
    await ctx.close();
  },

  // The bell leads to the list.
  async bell(browser) {
    const at = '2026-12-24T03:00:00Z';
    const api = fakeApi({ me: shop({ branches: [branch()] }), notices: [{ id: 1, kind: 'branch', at, seen: false, branch: 'br-1', place: 'Kajang, Selangor' }] });
    const { ctx, p, errors } = await open(browser, api, { width: 390 });
    await p.locator('.rb:not([hidden]) button').first().click();
    await p.locator('.nt', { hasText: 'Cawangan Kajang kini dipaparkan' }).click();
    await p.waitForFunction(() => { const b = document.querySelector('.br-panel').getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; });
    check(!errors.length, `a notice about a branch leads to the list (${errors})`);
    await p.locator('.is-face .rs-link').click();
    check(/Cheras, Kajang/.test(await p.locator('dialog.rs-full').textContent()), 'the full card names the places');
    await ctx.close();
  }
};

(async () => {
  const browser = await chromium.launch();
  const only = process.env.ONLY;
  await Promise.all(Object.entries(parts).filter(([name]) => !only || name.includes(only)).map(([name, run]) =>
    run(browser).catch((e) => check(false, `${name} stopped: ${e.message.split('\n').slice(0, 4).join(' ')}`))));
  await browser.close();
  fs.rmSync(PICTURE, { force: true });
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
