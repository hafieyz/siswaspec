// Admin page: laptop aid (docs/specs/laptop-aid.md). What OpenBot sent and what
// students reported wait on Today, and the page "Aid" has the list. Every
// /admin-api call is faked, with the answers of the real one (aid_api.py).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const FIXTURES = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8'));
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (x) => JSON.parse(JSON.stringify(x));

const XSS = '<img src=x onerror=window.__pwned=1>';
const NOW = '2027-01-01T04:30:00Z';
const TODAY = '2027-01-01';
const LONG = 'Skim Peranti Digital Pelajar Institusi Pengajian Tinggi Anak Negeri 2027'.slice(0, 70);
const DETAILS = { place: 'Sabah', uni: '', name: { ms: 'Baucar Laptop Siswa', en: 'Student laptop voucher' }, giver: 'Yayasan Contoh Sabah', gives: 'voucher', amount: 3000, who: ['native', 'b40'], note: { ms: 'Satu sekeluarga', en: 'One per family' }, opens: '2026-12-20', closes: '2027-01-20', url: 'https://contoh.sabah.gov.my/laptop' };
const aid = (id, extra) => ({ id, rev: 1, ...clone(DETAILS), hidden: false, tooOld: false, checked: TODAY, unchecked: false, linkBadAt: null, reports: 0, reportedAt: null, taps: { page: 0, whatsapp: 0 }, ...extra });
const isOfficial = (url) => /\.(gov|edu)\.my$/.test(new URL(url).hostname);
const stateOf = (a) => (a.closes && a.closes < TODAY ? 'shut' : a.opens && a.opens > TODAY ? 'soon' : 'open');
// id, the aid it is about (or null), and the details (new) or what changed.
const sent = (id, aidId, data, extra) => ({ id, rev: 1, aidId, data, quote: 'Permohonan dibuka sehingga 20 Januari 2027.', sentAt: '2026-12-31T04:30:00Z', ...extra });
const A = 'aid-00000000000a', B = 'aid-00000000000b', C = 'aid-00000000000c', D = 'aid-00000000000d', F = 'aid-00000000000f';
const some = () => [
  aid(A, { taps: { page: 12, whatsapp: 3 } }),
  aid(B, { place: 'Johor', name: { ms: 'Laptop Johor', en: 'Johor laptop' }, gives: 'laptop', amount: null, who: [], note: { ms: '', en: '' }, opens: null, closes: null, url: 'https://www.contoh.com.my/laptop' }),
  aid(C, { place: 'all', name: { ms: 'Peranti Siswa', en: 'Student device' }, who: ['b40'], opens: '2027-02-01', closes: '2027-03-01', url: 'https://contoh.gov.my/peranti' }),
  aid(D, { place: 'uni', uni: 'Universiti Contoh', who: [], name: { ms: 'Tabung Laptop', en: 'Laptop fund' }, opens: '2026-01-01', closes: '2026-02-01', url: 'https://contoh.edu.my/tabung' }),
];
const waiting = () => [
  sent('ap-00000000000a', null, { ...clone(DETAILS), place: 'Perlis', name: { ms: 'Komputer Riba Perlis', en: 'Perlis laptop' }, url: 'https://contoh.perlis.gov.my/komputer' }, { sentAt: '2026-12-29T04:30:00Z' }),
  sent('ap-00000000000b', A, { closes: '2027-02-10' }, { sentAt: '2026-12-30T04:30:00Z' }),
];

function fakeApi(over = {}) {
  const api = { signedIn: false, aids: [], waiting: [], lastSeen: '2027-01-01T01:30:00Z', log: [], writes: [], fail: null, down: 0, off: false, reads: 0, next: 1, ...over };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.list = () => ({
    aids: api.aids.map((a) => ({ ...a, state: stateOf(a), official: isOfficial(a.url) })), lastSeen: api.lastSeen,
    waiting: api.waiting.map(({ data, ...p }) => {
      const now = api.aids.find((a) => a.id === p.aidId), whole = { ...Object.fromEntries(Object.keys(DETAILS).map((k) => [k, now?.[k]])), ...data };
      return { ...p, aid: whole, set: p.aidId ? data : null, official: isOfficial(whole.url), askAddress: !isOfficial(whole.url) && now?.url !== whole.url };
    }),
  });
  api.handle = async (route) => {
    const req = route.request(), p = new URL(req.url()).pathname.replace('/admin-api/', '');
    if (p === 'login') { api.signedIn = true; return route.fulfill({ status: 204 }); }
    if (p === 'logout') { api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, {});
    if (p === 'session') return json(route, 200, { expiresAt: '2027-01-01T10:00:00Z' });
    if (req.method() === 'GET') {
      if (p === 'aid') { api.reads++; await api.slow; return api.off ? json(route, 503, { detail: 'laptop aid not available yet' }) : api.down ? json(route, api.down, { detail: 'database unavailable' }) : json(route, 200, api.list()); }
      if (/-key$/.test(p)) return json(route, 200, { exists: false, createdAt: null, lastUsedAt: null });
      if (p === 'applications') return json(route, 200, { waiting: [], rejected: [] });
      if (p === 'photos') return json(route, 200, { waiting: [], approved: [] });
      if (p === 'overview') return json(route, 200, FIXTURES.healthy.body);
      if (p === 'log') { const log = [...api.log]; await new Promise((done) => setTimeout(done, 150)); return json(route, 200, log); } // later than the other lists
      return json(route, 200, []);
    }
    const body = req.postDataJSON();
    api.writes.push({ path: p, body });
    if (api.fail) { const [s, b] = api.fail; api.fail = null; return json(route, s, b); }
    const [, a, b, c] = p.split('/');
    api.log.unshift({ at: NOW, action: 'aid-' + (c || b || (a ? 'save' : 'add')), ok: true, kind: 'aid', postId: a === 'proposals' ? api.waiting.find((x) => x.id === b)?.aidId : a });
    if (!a) { const id = `aid-${String(api.next++).padStart(12, '0')}`; api.aids.unshift(aid(id, body)); return json(route, 201, { id }); }
    if (a === 'proposals') {
      const one = api.waiting.find((x) => x.id === b), now = one && api.aids.find((x) => x.id === one.aidId);
      if (!one) return json(route, 404, { detail: 'not found' });
      if (one.rev !== body.rev) return json(route, 409, { detail: 'stale' });
      if (c === 'approve') {
        const data = body.aid || { ...now, ...one.data };
        if (!isOfficial(data.url) && now?.url !== data.url && !body.checked) return json(route, 422, { detail: 'address not checked' });
        if (now) Object.assign(now, data, { rev: now.rev + 1 }); else api.aids.unshift(aid(`aid-${String(api.next++).padStart(12, '0')}`, data));
      }
      api.waiting = api.waiting.filter((x) => x !== one);
      return json(route, 200, { id: b });
    }
    const one = api.aids.find((x) => x.id === a);
    if (!one) return json(route, 404, { detail: 'not found' });
    if (!b) {
      if (one.rev !== body.rev) return json(route, 409, { detail: 'stale' });
      Object.assign(one, body.aid, { rev: one.rev + 1, reports: 0, reportedAt: null, linkBadAt: null, unchecked: false, checked: TODAY });
    }
    if (b === 'hide' || b === 'show') { one.hidden = b === 'hide'; one.rev++; if (one.hidden) { one.reports = 0; api.waiting = api.waiting.filter((x) => x.aidId !== a); } }
    if (b === 'right') one.reports = 0;
    if (b === 'opens') Object.assign(one, { linkBadAt: null, unchecked: false, checked: TODAY });
    return json(route, 200, { id: a });
  };
  return api;
}

async function open(browser, api, { width = 1280, height = 860, scheme = 'light', reduce = true, hash = '', zone = 'Asia/Kuala_Lumpur' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference', hasTouch: width < 700, timezoneId: zone });
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route('**/data/models.json*', (r) => r.fulfill({ contentType: 'application/json', body: '{"models":[]}' }));
  await ctx.route('**/data/shops.json', (r) => r.fulfill({ contentType: 'application/json', body: '{"shops":[]}' }));
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|404|409|422|500|503)/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.clock.install({ time: new Date(NOW) });
  await p.goto(SITE + '/admin.html' + hash, { timeout: 30000 }); // a busy machine is not a fault
  await p.fill('#password', 'not-the-real-password');
  await p.fill('#code', '123456');
  await p.click('button.primary');
  await p.waitForSelector('#dashboard:not([hidden])');
  if (!hash) await p.waitForFunction(() => !/Checking/.test(document.querySelector('#lead').textContent) && !document.querySelector('.rk-loading'));
  return { ctx, p, errors, d: p.locator('#detail'), page: p.locator('[data-page="aid"]') };
}
const due = (p) => p.$eval('#due', (e) => (e.hidden ? '' : e.textContent));
const rows = (p) => p.$$eval('#queue li:not(.gone)', (els) => els.map((e) => [e.querySelector('strong').textContent, e.querySelector('small').textContent]));
const press = (where, name) => where.getByRole('button', { name, exact: true }).click();
const reads = (p, sel, text) => p.waitForFunction(([s, t]) => document.querySelector(s).textContent === t, [sel, text], { timeout: 4000 }).then(() => true, async () => { console.log(`  ${sel}: ` + await p.textContent(sel)); return false; });
const says = (where, text) => where.getByText(text).first().waitFor().then(() => true, async () => { console.log('  ' + (await where.textContent()).slice(0, 600)); return false; });
const list = (p) => p.$$eval('#aid .aa-open', (els) => els.map((e) => ({ name: e.querySelector('strong').textContent, who: e.querySelector('small').textContent, badge: e.querySelector('.badge').textContent, when: e.querySelector('.rk-seen strong').textContent, more: e.querySelector('.rk-seen small').textContent })));
const menu = (p, name) => p.locator('#menu').getByRole('link', { name: new RegExp('^' + name) }).click();
const clean = async (p, errors, what) => { const bad = await p.evaluate(() => [window.__csp, window.__pwned]); check(!errors.length && !bad[0].length && !bad[1], `${what}: no errors, no CSP violations (${JSON.stringify([errors, bad])})`); };

const parts = {
  async approve(browser) {
    const one = sent('ap-00000000000a', null, { ...clone(DETAILS), note: { ms: XSS, en: 'One per family' } }, { quote: XSS });
    const api = fakeApi({ waiting: [one] });
    const { ctx, p, errors, d, page } = await open(browser, api);
    check(same(await rows(p), [['Laptop aid in Sabah', 'New, voucher worth RM3,000']]) && await due(p) === '1', `a new aid waits on Today (${JSON.stringify(await rows(p))})`);
    const text = await d.textContent();
    check(['Student laptop voucher, Sabah', 'Baucar Laptop Siswa', 'Yayasan Contoh Sabah', 'From Sabah, B40 family', '20 Dec 2026', '20 Jan 2027', 'One per family', 'contoh.sabah.gov.my', 'Ends in .gov.my'].every((t) => text.includes(t)), `everything a student would read is on the card (${text})`);
    check(await d.locator('.aa-quote p').textContent() === XSS && text.split(XSS).length === 3, 'what the bot sent shows as text');
    const link = d.getByRole('link', { name: 'Open the page' });
    check(await link.getAttribute('href') === DETAILS.url && await link.getAttribute('rel') === 'noopener noreferrer' && await link.getAttribute('target') === '_blank', 'its page opens beside admin');
    check(!await d.getByRole('checkbox').count() && await d.getByRole('button', { name: 'Approve' }).isEnabled(), 'an official address needs no tick');
    const logs = api.writes.length;
    await press(d, 'Approve');
    check(await says(d, 'Approved. It is on the list under Sabah now.') && same(api.writes.slice(logs), [{ path: `aid/proposals/${one.id}/approve`, body: { rev: 1, checked: false } }]), `approved, in the version that was on the screen (${JSON.stringify(api.writes)})`);
    check(await reads(p, '#lead', 'All done. Nothing is waiting') && await p.evaluate(() => document.activeElement.className) === 'rk-done', 'nothing waits, and the focus is on what happened');
    await menu(p, 'Aid');
    await says(page, 'Student laptop voucher');
    check((await list(p)).length === 1 && await says(page, 'Nothing waits for you.'), 'it is on the list');
    await clean(p, errors, 'approve');
    await ctx.close();
  },

  // Somebody has to open an address that is not .gov.my or .edu.my.
  async address(browser) {
    const api = fakeApi({ waiting: [sent('ap-00000000000a', null, { ...clone(DETAILS), url: 'https://gov.my.contoh.com/laptop' })] });
    const { ctx, p, errors, d } = await open(browser, api);
    check((await rows(p))[0][1] === 'New, voucher worth RM3,000, check the address' && await says(d, 'Check this address. It is not .gov.my or .edu.my'), 'another address stands out');
    const yes = d.getByRole('button', { name: 'Approve', exact: true });
    check(await yes.isDisabled() && await says(d, 'To approve: open the page and check the box above.'), 'Approve waits, and says for what');
    await d.getByLabel('I opened it, and it is the official page').check();
    await yes.click();
    check(await says(d, 'Approved.') && api.writes.at(-1).body.checked === true, 'then it can be approved');
    await clean(p, errors, 'address');
    await ctx.close();
  },

  async change(browser) {
    const api = fakeApi({ aids: some(), waiting: [sent('ap-00000000000b', A, { closes: '2027-02-10', amount: null, who: [] }), sent('ap-00000000000c', B, { url: 'https://www.contoh.com.my/baharu' }, { sentAt: '2026-12-31T05:30:00Z' })] });
    const { ctx, p, errors, d } = await open(browser, api);
    check(same(await rows(p), [['Student laptop voucher, Sabah', '3 things changed'], ['Johor laptop, Johor', 'New address, check the address']]), `what changed, in short (${JSON.stringify(await rows(p))})`);
    const table = () => d.locator('table').evaluate((t) => [...t.rows].map((r) => [...r.cells].map((c) => c.textContent)));
    check(same(await table(), [['', 'Now', 'New'], ['Gives', 'Voucher worth RM3,000', 'Voucher for a laptop'], ['Who', 'From Sabah, B40 family', 'None given'], ['Closes', '20 Jan 2027', '10 Feb 2027']]), `now and new side by side (${JSON.stringify(await table())})`);
    await press(d, 'Approve');
    check(await says(d, 'Approved. The list has the new details now.') && api.aids[0].closes === '2027-02-10', 'approved');
    await press(d, 'Next thing');
    check(same((await table())[1], ['Page', 'https://www.contoh.com.my/laptop', 'https://www.contoh.com.my/baharu']) && await d.getByRole('button', { name: 'Approve' }).isDisabled(), 'a new address shows in full, and is asked about');
    await clean(p, errors, 'change');
    await ctx.close();
  },

  async edit(browser) {
    const api = fakeApi({ aids: some(), waiting: waiting() });
    const { ctx, p, errors, d } = await open(browser, api);
    await press(d, 'Edit first');
    const box = (name) => d.getByLabel(name, { exact: true });
    check(await box('Where').inputValue() === 'Perlis' && await box('Name in English').inputValue() === 'Perlis laptop' && await box('Amount in RM').inputValue() === '3000' && await box('Closes').inputValue() === '2027-01-20' && await box('From that state').isChecked() && !await box('University').isVisible(), 'the form has what the bot sent');
    await box('Name in English').fill('');
    await box('Amount in RM').fill('3000.50');
    await box('Closes').fill('2026-12-01');
    await box('Official page').fill('http://contoh.com');
    await press(d, 'Save and approve');
    const said = await d.locator('.rk-error:visible').allTextContents();
    check(said.length === 3 && !api.writes.length && await box('Amount in RM').evaluate((e) => e === document.activeElement), `each fault beside its box, the first has the focus (${said.join(' / ')})`);
    await box('B40 or M40 family').check();
    check(!await box('B40 family').isChecked(), 'B40 alone and B40 or M40 exclude each other');
    await box('Amount in RM').fill('RM2,500');
    await box('Closes').fill('');

    // What was typed stays when another thing is opened, and when Today checks again.
    await p.locator('#queue button').nth(1).click();
    await d.locator('table').waitFor();
    await press(p, 'Check again');
    await p.waitForTimeout(200);
    await p.locator('#queue button').nth(0).click();
    check(await box('Amount in RM').inputValue() === 'RM2,500', 'what was typed is still there after looking at another thing');

    await box('Official page').fill('https://contoh.com/laptop');
    check(await says(d, 'Check this address. It is not .gov.my or .edu.my'), 'a typed address is judged too');
    await press(d, 'Save and approve');
    check(await says(d, 'Open the page first, then tick this.') && !api.writes.length, 'and has to be opened first');
    const opened = d.getByLabel('I opened it, and it is the official page');
    await opened.check();
    await box('Official page').fill('https://contoh.com/laptop2');
    check(!await opened.isChecked(), 'another address has to be opened again');
    await box('Official page').fill('https://contoh.com/laptop');
    await opened.check();
    await press(d, 'Save and approve');
    await says(d, 'Approved. It is on the list under Perlis now.');
    const { body } = api.writes[0];
    check(same(body, { rev: 1, checked: true, aid: { ...clone(DETAILS), place: 'Perlis', name: { ms: 'Komputer Riba Perlis', en: '' }, amount: 2500, who: ['native', 'b40m40'], closes: null, url: 'https://contoh.com/laptop' } }), `the corrected details are approved (${JSON.stringify(body)})`);
    await clean(p, errors, 'edit');
    await ctx.close();
  },

  async reject(browser) {
    const api = fakeApi({ aids: some(), waiting: waiting() });
    const { ctx, p, errors, d } = await open(browser, api);
    await press(d, 'Reject');
    check(await says(d, 'OpenBot will not send it again unless its dates or address change.') && !await d.getByRole('button', { name: 'Approve', exact: true }).isVisible() && !api.writes.length, 'it asks first');
    await press(d, 'Keep it');
    check(await d.getByRole('button', { name: 'Approve', exact: true }).isVisible() && await d.getByRole('button', { name: 'Reject', exact: true }).evaluate((e) => e === document.activeElement), 'and can be kept');
    api.fail = [500, {}];
    await press(d, 'Reject'); await d.locator('.rk-ask').getByRole('button', { name: 'Reject', exact: true }).click();
    check(await reads(p, '#status', "Couldn't save. Try again.") && await due(p) === '2', 'a failed save changes nothing');
    await d.locator('.rk-ask').getByRole('button', { name: 'Reject', exact: true }).click();
    check(await says(d, 'Rejected.') && same(api.writes.at(-1), { path: 'aid/proposals/ap-00000000000a/reject', body: { rev: 1 } }) && await due(p) === '1', 'rejected');
    await press(d, 'Next thing');

    // OpenBot sent a newer one while this was on the screen.
    Object.assign(api.waiting[0], { rev: 2, data: { closes: '2027-02-15' } });
    await press(d, 'Approve');
    check(await reads(p, '#status', 'This changed meanwhile. What you see now is the newest.') && await says(d, '15 Feb 2027') && api.aids[0].closes === '2027-01-20', 'an older version is not approved: the newer one shows');
    await press(d, 'Approve');
    check(await says(d, 'Approved.') && api.writes.at(-1).body.rev === 2 && api.aids[0].closes === '2027-02-15', 'and that one can be');
    await clean(p, errors, 'reject');
    await ctx.close();

    // The owner added it by hand meanwhile; or another tab was faster.
    const two = fakeApi({ aids: some(), waiting: waiting() });
    const s = await open(browser, two);
    two.fail = [409, { detail: { why: 'already listed', id: A } }];
    await press(s.d, 'Approve');
    check(await reads(s.p, '#status', 'The list already has this page for the same place. Change that one, or reject this.') && await due(s.p) === '2', 'one that is listed already says so');
    two.waiting.shift();
    await press(s.d, 'Approve');
    check(await reads(s.p, '#status', 'This changed meanwhile. What you see now is the newest.') && await reads(s.p, '#due', '1'), 'one handled in another tab goes');
    await s.ctx.close();
  },

  async reports(browser) {
    const list = [aid(A, { reports: 2, reportedAt: '2026-12-30T04:30:00Z' }), aid(B, { place: 'Johor', name: { ms: 'L', en: 'Johor laptop' }, linkBadAt: '2026-12-31T00:30:00Z' }), aid(C, { place: 'Kedah', name: { ms: 'K', en: 'Kedah laptop' }, reports: 1, reportedAt: '2026-12-31T01:30:00Z' }), aid(D, { hidden: true, linkBadAt: '2026-12-31T00:30:00Z' })];
    const api = fakeApi({ aids: list });
    const { ctx, p, errors, d } = await open(browser, api);
    check(same(await rows(p), [['Student laptop voucher, Sabah', '2 students said it is wrong'], ['Johor laptop, Johor', 'The official page did not open'], ['Kedah laptop, Kedah', '1 student said it is wrong']]), `reports and broken links wait; a hidden one does not (${JSON.stringify(await rows(p))})`);
    await press(p, 'Aid');
    check((await rows(p)).length === 3, 'Today can show only aid');
    await press(d, 'It is right');
    check(await says(d, 'Kept. The reports are cleared.') && api.writes.at(-1).path === `aid/${A}/right`, 'a wrong report is cleared');
    await press(d, 'Next thing');
    check(await says(d, 'Students cannot press its button until it opens again.'), 'a broken link says what students see');
    await press(d, 'It opens now');
    check(await says(d, 'The button is back on the card.') && api.writes.at(-1).path === `aid/${B}/opens`, 'a page that opens again');
    await press(d, 'Next thing');
    await press(d, 'Edit');
    await d.getByLabel('Closes', { exact: true }).fill('2027-01-31');
    await press(d, 'Save');
    check(await says(d, 'Saved.') && api.writes.at(-1).path === `aid/${C}` && api.writes.at(-1).body.rev === 1 && api.writes.at(-1).body.aid.closes === '2027-01-31', 'a right report is corrected');
    await clean(p, errors, 'reports');
    await ctx.close();
    const two = fakeApi({ aids: [aid(A, { reports: 1, reportedAt: '2026-12-30T04:30:00Z', linkBadAt: '2026-12-31T00:30:00Z' })] });
    const s = await open(browser, two);
    check(await due(s.p) === '2', 'one aid can have both');
    let arrive;
    two.slow = new Promise((go) => { arrive = go; }); // the new list takes its time
    await press(s.d, 'Hide');
    check(await says(s.d, 'Hidden. You can show it again on the page Aid.') && two.writes.at(-1).path === `aid/${A}/hide` && await reads(s.p, '#lead', 'All done. Nothing is waiting'), 'hiding settles both, before the new list is here');
    arrive();
    await s.ctx.close();
  },

  async page(browser) {
    const aids = [...some(), aid('aid-00000000000e', { place: 'Kedah', name: { ms: 'Lama', en: 'Old one' }, opens: '2024-01-01', closes: '2024-02-01', tooOld: true }),
      aid(F, { place: 'Selangor', name: { ms: 'Selangor', en: 'Selangor laptop' }, closes: '2027-01-10', checked: '2026-12-12', unchecked: true })];
    Object.assign(aids[2], { reports: 2, reportedAt: '2026-12-31T04:30:00Z' });
    const api = fakeApi({ aids, waiting: waiting() });
    const { ctx, p, errors, page } = await open(browser, api, { hash: '#aid' });
    await says(page, 'Student laptop voucher');
    const want = [['Selangor laptop', 'Open', 'Closes 10 Jan 2027', 'Not checked since 12 Dec 2026'], ['Student laptop voucher', 'Open', 'Closes 20 Jan 2027', 'This month: 12 opened, 3 shared'], ['Johor laptop', 'Open', 'No closing date', 'No taps this month'],
      ['Student device', 'Opens soon', 'Opens 1 Feb 2027', '2 students said it is wrong'], ['Laptop fund', 'Closed', 'Closed 1 Feb 2026', 'No taps this month'], ['Old one', 'Closed', 'Closed 1 Feb 2024', 'Too old, students no longer see it']];
    check(same((await list(p)).map((r) => [r.name, r.badge, r.when, r.more]), want), `open first, the one that closes soonest on top (${JSON.stringify(await list(p))})`);
    check((await list(p))[4].who === 'Universiti Contoh, Yayasan Contoh Sabah' && (await list(p))[3].who.startsWith('All of Malaysia'), 'for whom, and who gives it');
    const head = await page.locator('.aa-bot').textContent();
    check(/^OpenBot last looked 3 h ago\. 3 things wait for you\./.test(head), `when OpenBot last looked, and what waits (${head})`);
    const none = await page.locator('.aa-none').textContent();
    check(/^Nothing found yet for Kedah, Kelantan, .* and Terengganu\.$/.test(none) && !/Sabah|Johor|Selangor/.test(none), `the states with nothing (${none})`);

    await page.locator('.aa-open', { hasText: 'Selangor laptop' }).click();
    check(await says(page, 'Nobody has checked this since 12 Dec 2026.'), 'one not checked for long says so');
    await press(page, 'It is still right');
    check(await reads(p, '#status', 'Checked today.') && api.writes.at(-1).path === `aid/${F}/opens` && (await list(p))[0].more === 'No taps this month', 'and can be confirmed');

    await page.locator('.aa-open', { hasText: 'Johor laptop' }).click();
    const box = (name) => page.getByLabel(name, { exact: true });
    await box('Closes').fill('2027-03-31');
    await menu(p, 'Today'); await menu(p, 'Aid');
    check(await box('Closes').inputValue() === '2027-03-31', 'a form with something in it stays while looking at another page');
    api.fail = [500, {}];
    await press(page, 'Save');
    check(await reads(p, '#status', "Couldn't save. Try again.") && await box('Closes').inputValue() === '2027-03-31', 'and when saving fails');
    await press(page, 'Save');
    check(await reads(p, '#status', 'Saved.') && same((await list(p)).map((r) => r.name).slice(0, 3), ['Selangor laptop', 'Student laptop voucher', 'Johor laptop']) && (await list(p))[2].when === 'Closes 31 Mar 2027', 'saved, and the list is right');

    // Changed somewhere else while the form was open: start from the newest.
    await page.locator('.aa-open', { hasText: 'Johor laptop' }).click();
    Object.assign(api.aids.find((a) => a.id === B), { rev: 9, giver: 'Yayasan Baharu' });
    await box('Closes').fill('2027-04-30');
    await press(page, 'Save');
    check(await reads(p, '#status', 'This changed meanwhile. What you see now is the newest.') && await box('Who gives it').inputValue() === 'Yayasan Baharu' && await box('Closes').inputValue() === '2027-03-31', 'an older version does not overwrite a newer one');
    await press(page, 'Hide from students');
    check(await reads(p, '#status', 'Hidden.') && (await list(p)).at(-1).badge === 'Hidden' && /Johor/.test(await page.locator('.aa-none').textContent()), 'hidden: at the end, and its state has nothing');
    await page.locator('.aa-open', { hasText: 'Johor laptop' }).click();
    await press(page, 'Show to students');
    check(await reads(p, '#status', 'On the list again.') && !(await list(p)).some((r) => r.badge === 'Hidden'), 'and shown again');

    await press(page, 'Add aid');
    check(!await page.getByRole('button', { name: 'Show to students' }).count() && await box('Where').evaluate((e) => e === document.activeElement), 'an empty form');
    await press(page, 'Add aid');
    check(await page.locator('.rk-error:visible').count() === 5 && api.writes.at(-1).path.endsWith('/show'), 'nothing is sent while something is missing');
    await box('Where').selectOption('uni');
    check(!await box('From that state').isVisible(), '"From that state" needs a state');
    await box('University').fill('Universiti Baharu'); await box('Name in Malay').fill('Tabung Peranti'); await box('Who gives it').fill('Universiti Baharu');
    await box('Opens').fill('2026-12-28'); await box('Official page').fill('https://baharu.edu.my/tabung');
    check(await says(page, 'Ends in .edu.my'), 'its address is judged while typing');
    await press(page, 'Add aid');
    const made = api.writes.at(-1);
    check(await reads(p, '#status', 'Added.') && made.path === 'aid' && same(made.body, { place: 'uni', uni: 'Universiti Baharu', name: { ms: 'Tabung Peranti', en: '' }, giver: 'Universiti Baharu', gives: 'laptop', amount: null, who: [], note: { ms: '', en: '' }, opens: '2026-12-28', closes: null, url: 'https://baharu.edu.my/tabung' }), `added by hand (${JSON.stringify(made)})`);
    await press(page, 'Open Today');
    check(await p.evaluate(() => location.hash) === '#today', 'from the page to what waits');
    await menu(p, 'Log');
    await p.waitForTimeout(400);
    const log = await p.locator('#log li span').allTextContents();
    check(log.length === api.log.length && log[0] === 'You added a laptop aid' && log[1] === 'You let students see Johor laptop, Johor', `the log has what was just done (${JSON.stringify(log)})`);
    await clean(p, errors, 'page');
    await menu(p, 'Aid');
    await press(p, 'Sign out');
    await p.waitForSelector('#login:not([hidden])');
    check(await p.$eval('#aid', (e) => e.childElementCount) === 0, 'signing out clears the page');
    await ctx.close();
  },

  async trouble(browser) {
    const api = fakeApi({ down: 503, waiting: waiting().slice(0, 1) });
    let { ctx, p, errors, page, d } = await open(browser, api);
    check(await reads(p, '#lead', "Some lists couldn't load") && (await p.textContent('#missing')).includes("Couldn't load laptop aid."), 'a list that fails is never "all done"');
    await menu(p, 'Aid');
    check(await says(page, "Couldn't load.") && !await page.getByRole('button', { name: 'Add aid' }).isVisible(), 'and the page says so');
    api.down = 0;
    await press(page, 'Try again');
    check(await says(page, '1 thing waits for you.') && await says(page, 'No laptop aid yet.'), 'Try again brings it back');
    await menu(p, 'Today');
    // It fails again while something is being typed.
    await press(d, 'Edit first');
    await d.getByLabel('Who gives it').fill('Yayasan Lain');
    api.down = 500;
    await press(p, 'Check again');
    await p.locator('#missing').waitFor();
    api.down = 0;
    await press(p.locator('#missing'), 'Try again');
    await p.locator('#queue button').first().waitFor();
    if (!await d.getByLabel('Who gives it').count()) await p.locator('#queue button').first().click();
    check(await d.getByLabel('Who gives it').inputValue() === 'Yayasan Lain', 'what was typed survives a failed check');
    await clean(p, errors, 'trouble');
    await ctx.close();

    const off = fakeApi({ off: true });
    ({ ctx, p, errors, page } = await open(browser, off));
    check(await reads(p, '#lead', 'All done. Nothing is waiting'), 'before the SQL has run, Today works as it did');
    await menu(p, 'Aid');
    check(await says(page, 'Laptop aid is not set up yet.'), 'and the page says it is not set up');
    await ctx.close();

    const quiet = fakeApi({ lastSeen: null, aids: some() });
    ({ ctx, p, errors, page } = await open(browser, quiet, { hash: '#aid' }));
    check(await says(page, 'OpenBot has not looked yet.'), 'no bot yet');
    await press(page, 'Its key is on Numbers');
    check(await p.evaluate(() => location.hash) === '#numbers', 'and where to start it');
    await ctx.close();
    const stopped = fakeApi({ lastSeen: '2026-12-28T04:30:00Z', aids: some() });
    ({ ctx, p, errors, page } = await open(browser, stopped, { hash: '#aid', zone: 'America/Los_Angeles' }));
    await says(page, 'OpenBot last looked 4 days ago.');
    check(await page.locator('.aa-bot .aa-check').count() === 1, 'a bot that has stopped stands out');
    check((await list(p))[0].when === 'Closes 20 Jan 2027', 'the days are those of Malaysia on a device elsewhere');
    await ctx.close();
  },

  // A slow answer from before an approval does not bring the card back.
  async slow(browser) {
    const api = fakeApi({ waiting: waiting().slice(0, 1) });
    const { ctx, p, errors, d } = await open(browser, api);
    let arrive;
    api.slow = new Promise((done) => { arrive = done; });
    const before = api.list();
    const handle = api.handle;
    let first = true;
    await ctx.unroute('**/admin-api/**');
    await ctx.route('**/admin-api/**', async (r) => {
      if (first && r.request().method() === 'GET' && /\/aid$/.test(r.request().url())) { first = false; await api.slow; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(before) }); }
      return handle(r);
    });
    await press(p, 'Check again');
    const gate = api.slow; api.slow = null;
    await press(d, 'Approve');
    await says(d, 'Approved.');
    arrive(); await gate;
    await p.waitForTimeout(300);
    check(await due(p) === '' && await reads(p, '#lead', 'All done. Nothing is waiting'), 'a late list does not bring back what was approved');
    await clean(p, errors, 'slow');
    await ctx.close();
  },

  async phone(browser) {
    const { ctx, p, errors, d } = await open(browser, fakeApi({ aids: some(), waiting: waiting() }), { width: 390, height: 780, reduce: false });
    await p.locator('#queue button').first().tap();
    await p.waitForTimeout(500);
    const seen = await d.getByRole('button', { name: 'Approve', exact: true }).evaluate((b) => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; });
    check(seen, 'phone: Approve is on the screen without scrolling');
    await press(d, 'Approve');
    await says(d, 'Approved.');
    await press(p, 'Close');
    await p.waitForFunction(() => getComputedStyle(document.querySelector('#detail')).visibility === 'hidden');
    check(await due(p) === '1' && await p.locator('[inert]').count() === 0, 'phone: done, back to the list');
    const loops = await p.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().iterations === Infinity).length);
    check(loops === 0, 'nothing loops for ever');
    await clean(p, errors, 'phone');
    await ctx.close();
  },
};

for (const [width, scheme] of [[320, 'dark'], [390, 'light'], [900, 'light'], [1280, 'light'], [1280, 'dark']]) {
  parts[`look ${width} ${scheme}`] = async (browser) => {
    const aids = some();
    Object.assign(aids[0], { name: { ms: LONG, en: LONG }, giver: LONG, reports: 2, reportedAt: '2026-12-30T06:30:00Z', unchecked: true, checked: '2026-12-01' });
    Object.assign(aids[1], { linkBadAt: '2026-12-31T00:30:00Z', url: `https://www.contoh-alamat-yang-sangat-panjang-sekali.com.my/${'laman-'.repeat(20)}` });
    aids.push(aid(F, { place: 'Negeri Sembilan', hidden: true }));
    const odd = sent('ap-00000000000c', B, { url: `https://www.contoh.com.my/${'baharu-'.repeat(20)}`, closes: '2027-05-01' }, { sentAt: '2026-12-31T04:30:00Z', quote: 'perkataan'.repeat(30) });
    const { ctx, p, d, page } = await open(browser, fakeApi({ aids, waiting: [...waiting(), odd] }), { width, scheme });
    const phone = width < 700;
    const sheet = async (text) => { if (phone && await d.isVisible()) { await press(p, 'Close'); await p.waitForTimeout(400); } await p.locator('#queue button', { hasText: text }).first().click(); };
    const steps = {
      new: () => sheet('New, '),
      form: async () => { await press(d, 'Edit first'); await d.getByLabel('Official page', { exact: true }).fill('https://contoh.com'); await d.getByLabel('Amount in RM').fill('x'); await press(d, 'Save and approve'); },
      change: () => sheet('closing date'),
      odd: () => sheet('things changed'),
      reject: () => press(d, 'Reject'),
      report: () => sheet('said it is wrong'),
      link: () => sheet('did not open'),
      list: async () => { if (phone) await press(p, 'Close'); await menu(p, 'Aid'); },
      old: async () => { await page.locator('.aa-open').first().click(); },
      add: async () => { await press(page, 'Back to the list'); await press(page, 'Add aid'); await page.getByLabel('Where').selectOption('uni'); },
    };
    for (const [name, go] of Object.entries(steps)) {
      await go();
      if (phone) await p.waitForTimeout(400);
      const s = await p.evaluate(() => {
        const shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[inert]');
        const box = [...document.querySelectorAll('#dashboard button, #dashboard a, #dashboard .rk-tick, #dashboard :is(#aid, #detail) :is(input:not([type="checkbox"]), select)')].filter(shown);
        const words = [...document.querySelectorAll('#aid *, #detail *')].filter((e) => shown(e) && !e.closest('.sr-only') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()));
        return {
          over: document.documentElement.scrollWidth - innerWidth,
          small: box.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent),
          cut: box.filter((e) => e.localName !== 'input' && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.textContent),
          out: words.filter((e) => { const r = e.getBoundingClientRect(), c = (e.closest('.card') || document.body).getBoundingClientRect(); return r.right > c.right + 1 || r.left < c.left - 1; }).map((e) => e.textContent.slice(0, 60)),
          tiny: words.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12.75).map((e) => e.textContent),
          gold: [...document.querySelectorAll('#dashboard .primary')].filter(shown).length,
        };
      });
      check(s.over <= 0 && !s.small.length && !s.cut.length && !s.out.length && !s.tiny.length && s.gold <= 1, `${width} ${scheme} ${name}: fits, 44px targets, nothing cut, one gold at most (${JSON.stringify(s)})`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/aid-${name}-${width}-${scheme}.png`, fullPage: ['list', 'old', 'add'].includes(name) });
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
  const todo = Object.entries(parts).filter(([n]) => !only || n.includes(only));
  // Three at a time: all at once is too much for a small machine.
  await Promise.all([0, 1, 2].map(async () => {
    for (let next; (next = todo.shift());) await next[1](browser).catch((e) => check(false, `${next[0]} stopped: ${e.message.split('\n').slice(0, 4).join(' ')}`));
  }));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
