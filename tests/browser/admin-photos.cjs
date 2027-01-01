// Admin page, Photos tab: the owner approves, rejects or removes photos on
// reviews. Every /admin-api call and the photo bucket are faked.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const BUCKET = 'https://contained-briefcase-c7syhq.t3.storageapi.dev';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const OVERVIEW = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8')).healthy.body;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const XSS = '<img src=x onerror=window.__pwned=1>';
const photo = (id, extra) => ({ submissionId: id, author: 'Aina', title: 'Acer Swift 3', text: 'Fine laptop.', status: 'pending', reviewStatus: 'approved', createdAt: '2026-12-24T04:00:00Z', cardUrl: `${BUCKET}/reviews/${id}-card.webp?X-Amz-Signature=1`, fullUrl: `${BUCKET}/reviews/${id}-full.webp?X-Amz-Signature=1`, ...extra });
const review = { kind: 'submission', id: 'p2', author: 'Siti', title: 'HP 15', text: 'Ok.', questionTitle: null, status: 'approved', reports: 1, createdAt: '2026-12-12T04:00:00Z' };

function fakeApi() {
  const api = {
    signedIn: false, writes: [], calls: 0, next: null, hold: null, off: false, log: [],
    photos: {
      waiting: [photo('p1', { author: XSS, text: 'Bateri tahan lama.' }), photo('p2', { author: 'Siti', title: 'HP 15' })],
      approved: [photo('p3', { title: 'Asus Vivobook', status: 'approved' })],
    },
  };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const req = route.request();
    const p = new URL(req.url()).pathname.replace('/admin-api/', '');
    if (p === 'login') { api.signedIn = true; return route.fulfill({ status: 204 }); }
    if (p === 'logout') { api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, {});
    if (p === 'session') return json(route, 200, { expiresAt: '2026-12-24T10:00:00Z' });
    if (p === 'posts') return json(route, 200, /reported/.test(req.url()) ? [review] : []);
    if (p === 'posts/submission/p2/hide') return json(route, 200, { status: 'rejected' });
    if (p === 'log') return json(route, 200, api.log);
    if (p === 'overview') return json(route, 200, OVERVIEW);
    if (p === 'applications') return json(route, 200, { waiting: [], rejected: [] });
    if (p === 'partners' || p === 'requests') return json(route, 200, []);
    if (p === 'aid') return json(route, 200, { aids: [], waiting: [], lastSeen: null });
    if (p === 'photos') { api.calls++; return api.off ? json(route, 503, {}) : json(route, 200, api.photos); }
    const m = p.match(/^photos\/(\w+)\/(approve|delete)$/);
    if (!m || req.method() !== 'POST') return json(route, 404, {});
    api.writes.push({ path: p, headers: req.headers() });
    if (api.hold) await api.hold;
    if (api.next) { const s = api.next; api.next = null; return json(route, s, {}); }
    const verb = { approve: 'photo-approve', delete: m[1] === 'p3' ? 'photo-remove' : 'photo-reject' }[m[2]];
    api.log.unshift({ at: '2026-12-24T03:05:00Z', action: verb, ok: true, kind: 'submission', postId: m[1], detail: '' });
    return json(route, 200, { status: m[2] === 'approve' ? 'approved' : 'deleted' });
  };
  return api;
}

async function open(browser, api, { width = 1280, height = 900, scheme = 'light', broken = [], gate = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  const images = [];
  // A 1200x800 picture, drawn once in a blank page.
  const blank = await ctx.newPage();
  const png = Buffer.from((await blank.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#a9814f'; g.fillRect(0, 0, 1200, 800); g.fillStyle = '#334'; g.fillRect(300, 150, 600, 400); return c.toDataURL(); })).split(',')[1], 'base64');
  await blank.close();
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route(BUCKET + '/**', async (r) => { images.push(r.request().url()); if (gate) await gate; return broken.some((id) => r.request().url().includes(`/${id}-`)) ? r.fulfill({ status: 403, body: '' }) : r.fulfill({ contentType: 'image/png', body: png }); });
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|403|404|503)/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.clock.install({ time: new Date('2026-12-24T04:30:00Z') });
  await p.goto(SITE + '/admin.html#posts');
  await p.fill('#password', 'not-the-real-password');
  await p.fill('#code', '123456');
  await p.click('button.primary');
  await p.waitForSelector('#dashboard:not([hidden])');
  await until(p, () => !/…/.test((document.querySelector('#tab-photos') || document.body).textContent));
  return { ctx, p, errors, images };
}

const until = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 4000 }).catch(() => {});
const tab = (p) => p.$eval('#tab-photos', (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => 'no tab');
const status = (p) => p.textContent('#status');
const says = (p, text) => until(p, (t) => document.querySelector('#status').textContent === t, text);
const button = (p, title, name) => p.locator('#photos article', { hasText: title }).getByRole('button', { name, exact: true });
// The panel in reading order: headings, notices and cards.
const list = (p) => p.$$eval('#photos > *', (els) => els.map((e) => (e.matches('article')
  ? `${e.querySelector('h3').textContent}: ${[...e.querySelectorAll('.actions button')].map((b) => b.textContent).join('/')}`
  : e.textContent)));
// Scroll a card's lazy photo into view and wait until Approve opens.
const seen = async (p, title) => { await p.locator('#photos article', { hasText: title }).scrollIntoViewIfNeeded(); await p.waitForFunction((t) => [...document.querySelectorAll('#photos article')].some((a) => a.textContent.includes(t) && a.querySelector('.approve:enabled')), title, { timeout: 4000 }).catch(() => {}); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const browser = await chromium.launch();
  {
    const api = fakeApi();
    const { ctx, p, errors, images } = await open(browser, api);
    check(await tab(p) === 'Photos (2)', `a Photos tab counts only waiting photos (${await tab(p)})`);
    if (await tab(p) === 'no tab') { await browser.close(); console.log('\nno Photos tab'); process.exit(1); }
    await p.focus('#tab-reported');
    await p.keyboard.press('End');
    check(await p.evaluate(() => document.activeElement.id) === 'tab-photos', 'End reaches the last tab');
    await p.keyboard.press('ArrowRight');
    check(await p.evaluate(() => document.activeElement.id) === 'tab-latest', 'the arrow key wraps to Latest');
    await p.keyboard.press('ArrowLeft');
    check(await p.$eval('#photos', (e) => !e.hidden), 'the arrow key opens the Photos panel');

    let now = await list(p);
    check(same(now, ['Acer Swift 3: Approve/Reject', 'HP 15: Approve/Reject', 'Approved photos', 'Asus Vivobook: Remove photo']), `waiting photos first, then approved (${now.join(' | ')})`);
    const first = await p.$eval('#photos article', (a) => ({ author: a.querySelector('.meta strong').textContent, text: a.querySelector('.content').textContent, alt: a.querySelector('img').alt }));
    check(first.author === XSS && first.text === 'Bateri tahan lama.', `the card shows the name and review as plain text (${first.author})`);
    check(first.alt === `Photo of Acer Swift 3 by ${XSS}`, `the photo has alt text (${first.alt})`);
    await until(p, () => { const i = document.querySelector('#photos img'); return i.complete && i.naturalWidth; });
    check(await p.$eval('#photos img', (i) => i.naturalWidth) === 1200, 'the photo loads from the bucket under the real CSP');
    check(images.some((u) => u.includes('p1-full')) && !images.some((u) => u.includes('p1-card')), 'a waiting photo is shown at full size, to check faces and screens');
    check(await p.evaluate(() => window.__pwned) === undefined && await p.$$eval('#photos img', (e) => e.length) === 3, 'markup in a name never runs');

    // Approve, held open so the saving state can be seen.
    await seen(p, 'HP 15');
    let release; api.hold = new Promise((r) => { release = r; });
    await button(p, 'HP 15', 'Approve').click();
    check(await p.$$eval('#photos .actions button', (b) => b.every((x) => x.disabled)), 'every button waits while saving');
    release(); api.hold = null;
    await says(p, 'Photo approved.');
    now = await list(p);
    check(same(now, ['Acer Swift 3: Approve/Reject', 'Approved photos', 'HP 15: Remove photo', 'Asus Vivobook: Remove photo']) && await tab(p) === 'Photos (1)', `Approve moves the card to Approved photos (${now.join(' | ')}; ${await tab(p)})`);
    check(api.writes[0].path === 'photos/p2/approve' && api.writes[0].headers['x-admin'] === '1', `Approve sends POST photos/p2/approve with X-Admin (${api.writes[0].path})`);
    check(await p.evaluate(() => document.activeElement.textContent) === 'Approve', 'focus moves to the next waiting photo');
    await until(p, () => /You approved a photo of HP 15/.test(document.querySelector('#log').textContent));
    check(/You approved a photo of HP 15/.test(await p.textContent('#log')), 'the log says "You approved a photo of HP 15"');
    check(api.calls === 1, `without reloading the list (${api.calls})`);

    // Hiding the review elsewhere labels its photo.
    await p.click('#tab-reported');
    await p.click('#reported .actions button');
    await says(p, 'Hidden.');
    await p.click('#tab-photos');
    check(/Review hidden/.test(await p.locator('#photos article', { hasText: 'HP 15' }).textContent()), 'a photo whose review is hidden says "Review hidden"');

    // Reject asks first.
    await button(p, 'Acer Swift 3', 'Reject').click();
    const ask = await p.$eval('#photos article .actions', (e) => ({ text: e.textContent, focus: document.activeElement.textContent }));
    check(await p.evaluate(() => { const id = document.activeElement.getAttribute('aria-describedby'); return id && document.getElementById(id).textContent; }) === 'Delete this photo for good?', 'a screen reader hears the question with Cancel');
    check(/Delete this photo for good\?/.test(ask.text) && ask.focus === 'Cancel', `Reject asks first, with Cancel focused (${ask.text})`);
    await button(p, 'Acer Swift 3', 'Cancel').click();
    check(api.writes.length === 1 && await p.evaluate(() => document.activeElement.textContent) === 'Reject', 'Cancel sends nothing and goes back to Reject');
    await button(p, 'Acer Swift 3', 'Reject').click();
    await button(p, 'Acer Swift 3', 'Delete').click();
    await says(p, 'Photo deleted.');
    now = await list(p);
    check(api.writes[1].path === 'photos/p1/delete' && now[0] === 'No photos waiting.' && await tab(p) === 'Photos (0)', `Delete removes it (${now.join(' | ')}; ${await tab(p)})`);
    await until(p, () => /You rejected a photo/.test(document.querySelector('#log').textContent));
    check(/You rejected a photo/.test(await p.textContent('#log')), 'the log says "You rejected a photo"');

    // The bucket fails: hidden already, but the files are still there.
    api.next = 503;
    await button(p, 'Asus Vivobook', 'Remove photo').click();
    await button(p, 'Asus Vivobook', 'Delete').click();
    await says(p, "Couldn't delete. Try again.");
    now = await list(p);
    check(await status(p) === "Couldn't delete. Try again." && now[0] === 'Asus Vivobook: Delete' && await tab(p) === 'Photos (1)', `a failed delete stays, waiting, with only Delete (${now.join(' | ')}; ${await tab(p)})`);
    check(/Hidden, not deleted yet/.test(await p.textContent('#photos article')), 'and says "Hidden, not deleted yet"');
    check(await p.evaluate(() => document.activeElement.textContent) === 'Delete', 'with Delete focused for another try');
    await button(p, 'Asus Vivobook', 'Delete').click();
    await says(p, 'Photo deleted.');
    check((await list(p)).every((x) => !/Asus/.test(x)), 'the second try deletes it');
    await until(p, () => /You removed a photo/.test(document.querySelector('#log').textContent));
    check(/You removed a photo/.test(await p.textContent('#log')), 'the log says "You removed a photo"');

    // Already dealt with in another window.
    api.next = 404; api.photos = { waiting: [], approved: [] };
    await button(p, 'HP 15', 'Remove photo').click();
    await button(p, 'HP 15', 'Delete').click();
    await says(p, 'That photo is already gone.');
    await until(p, () => !document.querySelector('#photos article'));
    check(await status(p) === 'That photo is already gone.' && same(await list(p), ['No photos waiting.']), 'a photo that is already gone refreshes the list');

    // Links last 10 minutes: coming back later asks for new ones.
    const before = api.calls;
    await p.click('#tab-reported'); await p.click('#tab-photos');
    check(api.calls === before, 'coming back soon does not reload');
    await p.clock.fastForward('09:30');
    await p.click('#tab-reported'); await p.click('#tab-photos');
    await until(p, () => !/…/.test(document.querySelector('#tab-photos').textContent));
    check(api.calls === before + 1, 'coming back after 9 minutes loads fresh links');

    await p.click('#logout');
    await p.waitForSelector('#login:not([hidden])');
    check(await p.$eval('#photos', (e) => e.childElementCount) === 0, 'signing out clears the photos');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    check((await p.evaluate(() => window.__csp)).length === 0, `no CSP violations (${await p.evaluate(() => window.__csp.join(' | '))})`);
    await ctx.close();
  }
  {
    const api = fakeApi();
    const { ctx, p } = await open(browser, api, { broken: ['p1'] });
    await p.click('#tab-photos');
    await until(p, () => /didn't load/.test(document.querySelector('#photos').textContent));
    check(/Photo didn't load\./.test(await p.textContent('#photos article')), 'a photo that fails says "Photo didn\'t load."');
    check(await button(p, 'Acer Swift 3', 'Approve').isDisabled(), 'and cannot be approved unseen');
    await button(p, 'Acer Swift 3', 'Try again').click();
    await until(p, () => !/…/.test(document.querySelector('#tab-photos').textContent));
    check(api.calls === 2, 'Try again asks for fresh links');
    check(await p.evaluate(() => document.activeElement.id) === 'photos', 'and keeps keyboard focus in the panel');
    await ctx.close();
  }
  // Nothing can be approved before its photo is on screen.
  {
    let go; const gate = new Promise((r) => { go = r; });
    const { ctx, p } = await open(browser, fakeApi(), { gate, broken: ['p1'] });
    await p.click('#tab-photos');
    check(await button(p, 'Acer Swift 3', 'Approve').isDisabled() && await button(p, 'HP 15', 'Approve').isDisabled(), 'Approve waits until the photo has loaded');
    check(await p.$eval('#photos img', (e) => e.getBoundingClientRect().height) > 200, 'space is kept for a photo that is still loading');
    await button(p, 'Acer Swift 3', 'Reject').click();
    go();
    await until(p, () => /didn't load/.test(document.querySelector('#photos').textContent));
    await button(p, 'Acer Swift 3', 'Cancel').click();
    check(await button(p, 'Acer Swift 3', 'Approve').isDisabled(), 'a photo that fails while the question is open still cannot be approved');
    await seen(p, 'HP 15');
    check(await button(p, 'HP 15', 'Approve').isEnabled(), 'a photo that loaded can be approved');
    await ctx.close();
  }
  // The list is loaded again while a save is still running.
  for (const [action, code, want] of [['Approve', null, 'Photo approved.'], ['Delete', null, 'Photo deleted.'], ['Delete', 503, "Couldn't delete. Try again."]]) {
    const api = fakeApi();
    const { ctx, p, errors } = await open(browser, api, { broken: ['p1'] });
    await p.click('#tab-photos');
    await seen(p, 'HP 15');
    await until(p, () => /didn't load/.test(document.querySelector('#photos').textContent));
    let release; api.hold = new Promise((r) => { release = r; }); api.next = code;
    if (action === 'Delete') await button(p, 'HP 15', 'Reject').click();
    await button(p, 'HP 15', action).click();
    await button(p, 'Acer Swift 3', 'Try again').click();
    await until(p, () => !/…/.test(document.querySelector('#tab-photos').textContent));
    const hp = photo('p2', { title: 'HP 15', status: action === 'Approve' ? 'approved' : 'deleting' });
    api.photos = { waiting: [api.photos.waiting[0], ...(code ? [hp] : [])], approved: action === 'Approve' ? [hp] : [] };
    release();
    await says(p, want);
    await until(p, () => !/…/.test(document.querySelector('#tab-photos').textContent));
    const n = (await list(p)).filter((x) => /HP 15/.test(x));
    check(await status(p) === want && n.length === (action === 'Delete' && !code ? 0 : 1) && errors.length === 0, `reload during ${action}${code || ''}: right message and list ("${await status(p)}"; ${n.join(' | ')}; ${errors.join(' | ')})`);
    await ctx.close();
  }
  // Approving after the links ran out must not show a broken photo.
  {
    const api = fakeApi();
    const { ctx, p } = await open(browser, api);
    await p.click('#tab-photos');
    await seen(p, 'HP 15');
    await p.clock.fastForward('11:00');
    await button(p, 'HP 15', 'Approve').click();
    await says(p, 'Photo approved.');
    await until(p, () => !/…/.test(document.querySelector('#tab-photos').textContent));
    check(api.calls === 2, `approving after 11 minutes loads fresh links (${api.calls})`);
    await seen(p, 'Acer Swift 3');
    api.next = 404;
    await button(p, 'Acer Swift 3', 'Approve').click();
    await says(p, 'That photo was already handled.');
    check(await status(p) === 'That photo was already handled.', 'approving one already approved elsewhere does not say it is gone');
    await ctx.close();
  }
  {
    const api = fakeApi(); api.off = true;
    const { ctx, p } = await open(browser, api);
    await p.click('#tab-photos');
    check(same(await list(p), ['Photos are not set up yet.']) && await tab(p) === 'Photos', `photos off: says so (${(await list(p)).join(' | ')})`);
    await p.click('#tab-reported');
    check(await p.$$eval('#reported article', (e) => e.length) === 1, 'and the other tabs still work');
    await ctx.close();
  }
  for (const [width, scheme] of [[320, 'light'], [360, 'light'], [390, 'dark'], [390, 'light'], [1280, 'dark']]) {
    const { ctx, p } = await open(browser, fakeApi(), { width, height: 844, scheme });
    await p.click('#tab-photos');
    await until(p, () => document.querySelector('#photos img').naturalWidth);
    await button(p, 'HP 15', 'Reject').click();
    const fit = await p.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      cut: [...document.querySelectorAll('.tabs button, .actions *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth || e.scrollWidth > e.clientWidth + 1) && getComputedStyle(e).display !== 'inline'; }).map((e) => e.textContent),
      short: [...document.querySelectorAll('button')].filter((b) => { const h = b.getBoundingClientRect().height; return h && h < 44; }).map((b) => b.textContent),
      tabLines: Math.max(...[...document.querySelectorAll('.tabs button')].map((b) => b.getBoundingClientRect().height)),
      edge: (() => { const i = document.querySelector('#photos img').getBoundingClientRect(); const c = document.querySelector('#photos article').getBoundingClientRect(); return Math.round(Math.max(Math.abs(i.left - c.left), Math.abs(i.right - c.right))); })(),
      photo: Math.round(document.querySelector('#photos img').getBoundingClientRect().height),
    }));
    check(fit.over <= 0 && !fit.cut.length, `${width}px ${scheme}: nothing cut or sideways (${fit.over}; ${fit.cut.join(', ')})`);
    check(!fit.short.length && fit.photo > 100, `${width}px ${scheme}: 44px buttons, photo ${fit.photo}px tall (${fit.short.join(', ')})`);
    check(fit.tabLines <= 52, `${width}px ${scheme}: each tab name stays on one line (${fit.tabLines}px)`);
    check(fit.edge <= 1, `${width}px ${scheme}: the photo meets the card's edges, not cropped (${fit.edge}px)`);
    if (process.env.SHOTS) await p.locator('[data-page="posts"] .tabs').evaluate((e) => e.scrollIntoView()).then(() => p.screenshot({ path: path.join(process.env.SHOTS, `photos-${width}-${scheme}.png`) }));
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
