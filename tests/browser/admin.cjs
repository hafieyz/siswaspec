// Admin page (docs/specs/admin-dashboard.md): /admin.html signs the owner in
// with a password and an authenticator code, then lists Reported, Hidden and
// Latest 50 posts with Hide / Unhide, the admin log and Sign out. Every
// /admin-api call is faked here with page.route; no real API is ever called.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
// The Overview's own states are covered by admin-overview.cjs; here it is healthy.
const OVERVIEW = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8')).healthy.body;
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const XSS = '<img src=x onerror=window.__pwned=1>';
const EXPIRES = '2026-12-13T10:00:00Z'; // 18:00 in Kuala Lumpur
const LOCKED = '2026-12-13T02:15:00Z'; // 10:15 in Kuala Lumpur
const post = (kind, id, extra) => ({ kind, id, author: 'Aina', title: null, text: 'Fine laptop.', questionTitle: null, status: 'approved', reports: 0, createdAt: '2026-12-12T04:00:00Z', ...extra });
const s1 = post('submission', 's1', { author: 'Hacker', title: 'Acer Aspire 5', text: XSS, reports: 3 });
const a1 = post('answer', 'a1', { text: 'Get 16GB.', questionTitle: 'Which laptop for CS?', reports: 2 });
const q1 = post('question', 'q1', { title: 'Which laptop for CS?', text: 'Budget RM 3000.', reports: 1 });
const h1 = post('submission', 'h1', { title: 'HP 15', status: 'rejected' });
const l1 = post('submission', 'l1', { title: 'Lenovo IdeaPad', createdAt: '2026-12-12T05:00:00Z' });

// A fake /admin-api with just enough state for the page.
function fakeApi(opts = {}) {
  const api = {
    signedIn: false, logins: [], writes: [], logouts: 0, expireOnPosts: false,
    lists: { reported: [s1, a1, q1], hidden: [h1], latest: [l1, s1, a1, q1, h1] },
    log: [{ at: '2026-12-13T03:00:00Z', action: 'login', ok: true, kind: null, postId: null, detail: 'step' }],
  };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const p = url.pathname.replace('/admin-api/', '');
    if (opts.notConfigured) return json(route, 503, { detail: 'Admin not configured' });
    if (p === 'login') {
      const next = api.logins.shift() || { status: 204 };
      if (next.status === 204) { api.signedIn = true; return route.fulfill({ status: 204 }); }
      return json(route, next.status, next.body);
    }
    if (p === 'logout') { api.logouts++; api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, { detail: 'Not signed in' });
    if (p === 'session') return json(route, 200, { expiresAt: EXPIRES });
    if (p === 'posts') {
      if (api.expireOnPosts) { api.signedIn = false; return json(route, 401, { detail: 'Not signed in' }); }
      return json(route, 200, api.lists[url.searchParams.get('list')]);
    }
    if (p === 'photos') return json(route, 200, { waiting: [], approved: [] });
    if (p === 'applications') return json(route, 200, { waiting: [], rejected: [] });
    if (p === 'partners' || p === 'requests') return json(route, 200, []);
    if (p === 'aid') return json(route, 200, { aids: [], waiting: [], lastSeen: null });
    if (p === 'log') return json(route, 200, api.log);
    if (p === 'overview') return json(route, 200, OVERVIEW);
    const m = p.match(/^posts\/(\w+)\/(\w+)\/(hide|unhide)$/);
    if (m && req.method() === 'POST') {
      api.writes.push({ path: url.pathname, method: req.method(), headers: req.headers() });
      const [, kind, id, action] = m;
      const all = Object.values(api.lists).flat();
      const found = all.find((x) => x.kind === kind && x.id === id);
      const status = action === 'hide' ? 'rejected' : 'approved';
      // The API: hide keeps reports; unhide approves and clears them.
      const updated = { ...found, status, reports: action === 'unhide' ? 0 : found.reports };
      const keep = (list) => list.filter((x) => !(x.kind === kind && x.id === id));
      api.lists.reported = keep(api.lists.reported);
      api.lists.hidden = action === 'hide' ? [updated, ...keep(api.lists.hidden)] : keep(api.lists.hidden);
      api.lists.latest = api.lists.latest.map((x) => (x.kind === kind && x.id === id ? updated : x));
      api.log.unshift({ at: '2026-12-13T03:05:00Z', action, ok: true, kind, postId: id, detail: '' });
      return json(route, 200, { status });
    }
    const d = p.match(/^posts\/(\w+)\/(\w+)\/delete$/);
    if (d && req.method() === 'POST') {
      api.writes.push({ path: url.pathname, method: req.method(), headers: req.headers() });
      if (api.slow) await new Promise((r) => setTimeout(r, api.slow));
      if (api.deleteFails) return json(route, api.deleteFails.status, { detail: api.deleteFails.detail });
      const [, kind, id] = d;
      const found = Object.values(api.lists).flat().find((x) => x.kind === kind && x.id === id);
      const goes = (x) => (x.kind === kind && x.id === id) || (kind === 'question' && x.kind === 'answer' && x.questionTitle === found.title);
      for (const name of Object.keys(api.lists)) api.lists[name] = api.lists[name].filter((x) => !goes(x));
      api.log.unshift({ at: '2026-12-13T03:06:00Z', action: 'delete', ok: true, kind, postId: id, detail: '' });
      return json(route, 200, { deleted: true, answers: found.answers });
    }
    return json(route, 404, { detail: 'Not Found' });
  };
  return api;
}

async function open(browser, api, { width = 1280, height = 900, scheme = 'light' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|404|409|429|503)/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + '/admin.html#posts');
  return { ctx, p, errors };
}

// A wait that gives up quietly; the check after it reports what was seen.
const waitFor = (p, fn) => p.waitForFunction(fn, null, { timeout: 5000 }).catch(() => {});
const message = (p) => p.$eval('#message', (e) => e.textContent);
const focused = (p) => p.evaluate(() => document.activeElement && document.activeElement.id);
const visible = (p, sel) => p.$eval(sel, (e) => !e.hidden && e.getBoundingClientRect().height > 0).catch(() => false);
const cards = (p, panel) => p.$$eval(`#${panel} article`, (els) => els.map((a) => ({
  title: (a.querySelector('h3') || {}).textContent || '',
  text: (a.querySelector('.content') || {}).textContent || '',
  reports: (a.querySelector('.actions .danger:not(button)') || {}).textContent || '',
  badge: (a.querySelector('.actions .badge') || {}).textContent || '',
  button: a.querySelector('.actions button').textContent,
})));
const tabCount = (p, id) => p.$eval(`#tab-${id}`, (e) => e.textContent.replace(/\s+/g, ' ').trim());
async function signIn(p, code = '123456') {
  await p.fill('#password', 'not-the-real-password');
  await p.fill('#code', code);
  await p.click('button.primary');
}
const settle = (p) => p.waitForFunction(() => !document.querySelector('#dashboard .notice') || ![...document.querySelectorAll('#dashboard .notice')].some((n) => n.textContent === 'Loading…'));

(async () => {
  const res = await fetch(SITE + '/admin.html#posts');
  check(res.ok, `admin.html is in the build (${res.status})`);
  for (const f of ['admin.js', 'admin.css']) check((await fetch(SITE + '/' + f)).ok, `${f} is in the build`);
  const html = res.ok ? await res.text() : '';
  check(/<meta name="robots" content="noindex, nofollow">/.test(html), 'the page asks search engines to stay away (noindex, nofollow)');
  check(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html) && !/<style/.test(html) && !/\sstyle="/.test(html), 'no inline script, style block or style attribute');
  // Three outside links on Numbers open in a new tab; nothing is loaded from them.
  const links = /href="https:\/\/(app\.involve\.asia|dash\.cloudflare\.com|platform\.deepseek\.com)\/"/g;
  check(!/https?:\/\//.test(html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '').replace(links, '')), 'no outside hosts in the page (apart from the three links on Numbers)');

  const browser = await chromium.launch();

  // Admin not configured: every route answers 503.
  {
    const { ctx, p, errors } = await open(browser, fakeApi({ notConfigured: true }));
    await waitFor(p, () => document.querySelector('#message').textContent);
    check(await message(p) === 'Admin is not set up yet.', `503 says "Admin is not set up yet." ("${await message(p)}")`);
    check(errors.length === 0, `503: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  const api = fakeApi();
  const { ctx, p, errors } = await open(browser, api);
  await p.waitForSelector('#login:not([hidden])');
  check(await focused(p) === 'password', `signed out: the password field is focused on first load (${await focused(p)})`);
  const codeAttrs = await p.$eval('#code', (e) => ({ mode: e.getAttribute('inputmode'), ac: e.getAttribute('autocomplete') }));
  check(codeAttrs.mode === 'numeric' && codeAttrs.ac === 'one-time-code', `the code field is numeric and one-time-code (${JSON.stringify(codeAttrs)})`);
  check(await p.$eval('#message', (e) => e.getAttribute('aria-live')) === 'polite', 'the error line is aria-live="polite"');
  check(await visible(p, '#switch-code'), 'a "Use a recovery code" toggle is shown');
  check(/Use a recovery code/.test(await p.textContent('#switch-code')), 'the toggle says "Use a recovery code instead"');

  // Recovery code mode takes xxxx-xxxx and is sent as typed.
  await p.click('#switch-code');
  check(await p.$eval('#code-label', (e) => e.textContent) === 'Recovery code', 'the toggle switches to a recovery code');
  check(await p.$eval('#code', (e) => e.inputMode) === 'text', 'the recovery code field takes letters');
  await p.click('#switch-code');
  check(await p.$eval('#code', (e) => e.getAttribute('inputmode')) === 'numeric', 'and back to the authenticator code');

  // Wrong password or code.
  api.logins.push({ status: 401, body: { detail: 'Wrong password or code' } });
  await signIn(p);
  await waitFor(p, () => document.querySelector('#message').textContent);
  check(await message(p) === 'Wrong password or code.', `401 says "Wrong password or code." ("${await message(p)}")`);
  check(await focused(p) === 'password', `401 keeps the password field focused (${await focused(p)})`);

  // Locked out: the time it opens again, in HH:MM.
  api.logins.push({ status: 429, body: { detail: 'Locked', until: LOCKED } });
  await p.evaluate(() => { document.querySelector('#message').textContent = ''; });
  await signIn(p);
  await waitFor(p, () => document.querySelector('#message').textContent);
  check(await message(p) === 'Too many tries. Try again at 10:15.', `429 lockout gives the time ("${await message(p)}")`);

  // Per-IP rate limit: no until.
  api.logins.push({ status: 429, body: { detail: 'Too many requests' } });
  await p.evaluate(() => { document.querySelector('#message').textContent = ''; });
  await signIn(p);
  await waitFor(p, () => document.querySelector('#message').textContent);
  const rate = await message(p);
  check(rate === 'Too many tries. Wait a minute and try again.' && !/Invalid/.test(rate), `429 rate limit asks to wait a minute ("${rate}")`);

  // Signed in.
  await signIn(p);
  await p.waitForSelector('#dashboard:not([hidden])');
  await settle(p);
  check(!(await visible(p, '#login')), 'signed in: the sign-in form is gone');
  check(await p.textContent('#expiry') === 'Signed in until 18:00', `"Signed in until 18:00" ("${await p.textContent('#expiry')}")`);
  check(api.logins.length === 0, 'the login was sent');
  check(await visible(p, '#latest') && !(await visible(p, '#reported')), 'Posts opens on Latest');
  check((await cards(p, 'latest')).filter((c) => c.badge === 'Hidden').length === await p.locator('#latest .post.off').count(), 'a hidden post is set back');
  check(await p.$eval('#latest time', (e) => e.title) === '12 Dec 2026, 13:00', `a post says how long ago, with the full time on hover (${await p.$eval('#latest time', (e) => e.title)})`);
  await p.click('#tab-reported');
  const reported = await cards(p, 'reported');
  check(JSON.stringify(reported.map((c) => c.reports)) === JSON.stringify(['3 reports', '2 reports', '1 report']), `Reported lists the posts in order with counts (${reported.map((c) => c.reports).join(', ')})`);
  check(reported[0].title === 'Acer Aspire 5' && reported[2].title === 'Which laptop for CS?', 'Reported keeps the API order (s1, a1, q1)');
  check(await tabCount(p, 'reported') === 'Reported (3)' && await tabCount(p, 'hidden') === 'Hidden (1)', `tabs show counts (${await tabCount(p, 'reported')}, ${await tabCount(p, 'hidden')})`);
  check(await p.$eval('#reported article:nth-child(2) .context', (e) => e.textContent) === 'On: Which laptop for CS?', 'an answer names its question');

  // Review Focus 5: students' text is text.
  check(reported[0].text === XSS, `a post's HTML shows as literal text ("${reported[0].text}")`);
  check(await p.evaluate(() => window.__pwned) === undefined, 'the post\'s onerror never ran (window.__pwned undefined)');
  check(await p.$$eval('#dashboard article img', (els) => els.length) === 0, 'no img element was made from the post');

  // The menu's laptop drawing renders even though the sign-in card is hidden.
  const bar = await p.$eval('.brand svg use', (u) => { const r = u.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
  check(bar.w > 0 && bar.h > 0, `the menu's laptop drawing renders (${bar.w}x${bar.h})`);

  // Admin log.
  const logText = await p.textContent('#log');
  check(/You signed in/.test(logText) && /11:00/.test(logText), `the admin log lists the sign-in ("${logText.slice(0, 60)}")`);

  // Hide s1.
  await p.click('#reported article:first-child .actions button');
  await waitFor(p, () => /Hidden\./.test(document.querySelector('#status').textContent));
  const w = api.writes[0] || { headers: {} };
  check(w.path === '/admin-api/posts/submission/s1/hide' && w.method === 'POST', `Hide sends POST /admin-api/posts/submission/s1/hide (${w.method} ${w.path})`);
  check(w.headers['x-admin'] === '1', `with X-Admin: 1 (${w.headers['x-admin']})`);
  check(/application\/json/.test(w.headers['content-type'] || ''), 'and a JSON body');
  let now = await cards(p, 'reported');
  check(!now.some((c) => c.title === 'Acer Aspire 5') && now.length === 2, `the card leaves Reported (${now.map((c) => c.title).join(', ')})`);
  await p.click('#tab-hidden');
  let hidden = await cards(p, 'hidden');
  check(hidden[0] && hidden[0].title === 'Acer Aspire 5' && hidden[0].button === 'Unhide', `and appears under Hidden with Unhide (${hidden.map((c) => c.title).join(', ')})`);
  check(await tabCount(p, 'reported') === 'Reported (2)' && await tabCount(p, 'hidden') === 'Hidden (2)', `counts follow (${await tabCount(p, 'reported')}, ${await tabCount(p, 'hidden')})`);
  await p.click('#tab-latest');
  let latest = await cards(p, 'latest');
  const s1Latest = latest.find((c) => c.title === 'Acer Aspire 5');
  check(s1Latest && s1Latest.badge === 'Hidden' && s1Latest.button === 'Unhide', `Latest marks it Hidden (${s1Latest && s1Latest.badge})`);

  // Unhide reverses, and the API cleared its reports: never back into Reported.
  await p.click('#tab-hidden');
  await p.click('#hidden article:first-child .actions button');
  await waitFor(p, () => /Unhidden\./.test(document.querySelector('#status').textContent));
  const u = api.writes[1] || { headers: {} };
  check(u.path === '/admin-api/posts/submission/s1/unhide' && u.headers['x-admin'] === '1', `Unhide sends POST /admin-api/posts/submission/s1/unhide (${u.path})`);
  hidden = await cards(p, 'hidden');
  check(!hidden.some((c) => c.title === 'Acer Aspire 5'), `the card leaves Hidden (${hidden.map((c) => c.title).join(', ')})`);
  now = await cards(p, 'reported');
  check(!now.some((c) => c.title === 'Acer Aspire 5') && now.length === 2, `an unhidden post does not go back into Reported (its reports were cleared) (${now.map((c) => c.title).join(', ')})`);
  check(await tabCount(p, 'reported') === 'Reported (2)' && await tabCount(p, 'hidden') === 'Hidden (1)', `counts follow (${await tabCount(p, 'reported')}, ${await tabCount(p, 'hidden')})`);
  latest = await cards(p, 'latest');
  const back = latest.find((c) => c.title === 'Acer Aspire 5');
  check(back && back.badge === 'Showing' && back.button === 'Hide', `Latest shows it again with Hide (${back && back.badge})`);
  await waitFor(p, () => /You let students see a review of Acer Aspire 5/.test(document.querySelector('#log').textContent));
  const said = await p.$$eval('#log li > span', (els) => els.map((e) => e.textContent));
  check(JSON.stringify(said) === JSON.stringify(['You let students see a review of Acer Aspire 5', 'You hid a review of Acer Aspire 5', 'You signed in']), `the log says what was done, newest first (${said.join(' | ')})`);
  await p.click('#menu a[href="#log"]');
  check(await p.$$eval('#log h2', (els) => els.length) === 1 && await p.$$eval('#log ul', (els) => els.length) === 1, 'one heading for each day');

  // Sign out.
  await p.click('#logout');
  await p.waitForSelector('#login:not([hidden])');
  check(api.logouts === 1, `Sign out calls /admin-api/logout (${api.logouts})`);
  check(await visible(p, '#credentials') && !(await visible(p, '#dashboard')), 'and shows the sign-in form');
  check(await p.$$eval('#dashboard article', (els) => els.length) === 0, 'no posts are left in the page after signing out');

  // Session expired: a 401 on /posts goes back to sign-in.
  api.expireOnPosts = true;
  await signIn(p);
  await waitFor(p, () => document.querySelector('#message').textContent === 'Signed out. Please sign in again.');
  check(await message(p) === 'Signed out. Please sign in again.', `a 401 after sign-in says "Signed out. Please sign in again." ("${await message(p)}")`);
  check(await visible(p, '#credentials') && !(await visible(p, '#dashboard')), 'and is back on the sign-in form');
  check(await focused(p) === 'password', 'with the password field focused');

  check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  check((await p.evaluate(() => window.__csp)).length === 0, `no CSP violations under the real CSP (${await p.evaluate(() => window.__csp.join(' | '))})`);
  await ctx.close();

  // Phone: 390x844, light and dark.
  for (const scheme of ['light', 'dark']) {
    const tag = `390px ${scheme}`;
    const phoneApi = fakeApi();
    const ph = await open(browser, phoneApi, { width: 390, height: 844, scheme });
    await ph.p.waitForSelector('#login:not([hidden])');
    const fit = (q) => q.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      short: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 44).map((b) => b.textContent.trim() || b.getAttribute('aria-label')),
    }));
    let f = await fit(ph.p);
    check(!f.overflow, `${tag} sign-in: no sideways scroll`);
    check(f.short.length === 0, `${tag} sign-in: buttons at least 44px tall (${f.short.join(', ')})`);
    await signIn(ph.p);
    await ph.p.waitForSelector('#dashboard:not([hidden])');
    await settle(ph.p);
    await ph.p.click('#menu a[href="#log"]');
    check(!(await fit(ph.p)).overflow, `${tag} log: no sideways scroll`);
    await ph.p.click('#menu a[href="#posts"]');
    for (const tab of ['reported', 'hidden', 'latest']) {
      await ph.p.click('#tab-' + tab);
      f = await fit(ph.p);
      check(!f.overflow, `${tag} ${tab}: no sideways scroll`);
      check(f.short.length === 0, `${tag} ${tab}: buttons at least 44px tall (${f.short.join(', ')})`);
    }
    if (process.env.SHOTS) await ph.p.screenshot({ path: path.join(process.env.SHOTS, `admin-390-${scheme}.png`), fullPage: true });
    check(ph.errors.length === 0, `${tag}: no page errors (${ph.errors.join(' | ')})`);
    check((await ph.p.evaluate(() => window.__csp)).length === 0, `${tag}: no CSP violations`);
    await ph.ctx.close();
  }

  // Deleting a hidden post: only on Hidden, asked once more, and gone for good.
  {
    const api = fakeApi();
    api.signedIn = true;
    const at = { createdAt: '2026-12-13T01:00:00Z', answers: 0, hasPhoto: false };
    const auto = post('submission', 'd1', { title: 'Dell 14', status: 'pending', reports: 3, ...at, hasPhoto: true });
    const asked = post('question', 'd2', { title: 'Beli mana?', text: 'Di KL.', status: 'rejected', ...at, answers: 2 });
    const plain = post('submission', 'd3', { title: 'HP 15', status: 'rejected', ...at });
    const reply = post('answer', 'd4', { questionTitle: 'Beli mana?', text: 'Low Yat.', ...at });
    api.lists = { reported: [], hidden: [auto, asked, plain], latest: [auto, asked, plain, reply] };
    const { ctx, p, errors } = await open(browser, api);
    await p.waitForSelector('#dashboard:not([hidden])');
    await settle(p);
    const texts = (sel) => p.$$eval(sel, (els) => els.filter((e) => e.getClientRects().length).map((e) => e.textContent));
    const said = () => p.$eval('#status', (e) => e.textContent);
    const card = (n) => `#hidden article:nth-child(${n})`;
    const press = (n, name) => p.locator(card(n)).getByRole('button', { name, exact: true }).click();
    const titles = async (list) => (await cards(p, list)).map((c) => c.title || c.context || '?');
    check(!(await texts('#latest button')).includes('Delete'), 'Latest has no Delete');
    await p.click('#tab-hidden');
    check((await texts(card(1) + ' .actions button')).join() === 'Unhide,Keep hidden,Delete', `a post hidden by reports has three buttons (${await texts(card(1) + ' .actions button')})`);
    check((await texts(card(3) + ' .actions button')).join() === 'Unhide,Delete', `one the owner hid has two (${await texts(card(3) + ' .actions button')})`);
    check(/Hidden by 3 reports/.test(await p.textContent(card(1))) && !/Hidden by/.test(await p.textContent(card(3))), 'and only the first says "Hidden by 3 reports"');

    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'hidden-1280.png') });
    await press(1, 'Keep hidden');
    await waitFor(p, () => /Kept hidden/.test(document.querySelector('#status').textContent));
    check(api.writes.at(-1).path === '/admin-api/posts/submission/d1/hide', `Keep hidden hides it for good (${api.writes.at(-1).path})`);
    check((await texts(card(1) + ' .actions button')).join() === 'Unhide,Delete' && !/Hidden by/.test(await p.textContent(card(1))), 'the card stays in its place, without the note');
    check(await p.evaluate(() => document.querySelector('#hidden article').contains(document.activeElement)), 'and keeps the focus');

    const before = api.writes.length;
    await press(1, 'Delete');
    let sure = await p.textContent(card(1) + ' .sure');
    check(/can't be undone/.test(sure) && /photo will be deleted too/.test(sure), `a review with a photo says so (${sure})`);
    check(await p.evaluate(() => document.activeElement.textContent) === 'Cancel', 'the focus is on Cancel');
    await press(1, 'Cancel');
    check(await p.evaluate(() => document.activeElement.textContent) === 'Delete' && !(await p.locator('.sure').count()) && api.writes.length === before, 'Cancel changes nothing and goes back to Delete');

    api.deleteFails = { status: 503, detail: 'bucket not reachable' };
    await press(1, 'Delete');
    await press(1, 'Delete for good');
    await waitFor(p, () => /photo storage/.test(document.querySelector('#status').textContent));
    check(/photo storage did not answer/.test(await said()) && (await titles('hidden')).length === 3, `storage down: the review stays (${await said()})`);
    api.deleteFails = null;
    api.slow = 300;
    if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, 'delete-1280.png') });
    await p.locator(card(1)).getByRole('button', { name: 'Delete for good' }).evaluate((b) => { b.click(); b.click(); });
    await waitFor(p, () => /Deleted\./.test(document.querySelector('#status').textContent));
    api.slow = 0;
    const deletes = () => api.writes.filter((w) => /delete$/.test(w.path));
    check(deletes().length === 2 && deletes()[1].path === '/admin-api/posts/submission/d1/delete' && deletes()[1].headers['x-admin'] === '1', `two taps send one delete (${deletes().map((w) => w.path)})`);
    check((await titles('hidden')).join() === 'Beli mana?,HP 15' && !(await titles('latest')).includes('Dell 14') && await tabCount(p, 'hidden') === 'Hidden (2)', `the review leaves Hidden and Latest (${await titles('hidden')})`);
    check(await p.evaluate(() => document.querySelector('#hidden article').contains(document.activeElement)), 'the focus goes to the next card');
    check(!(await said()).includes('Undo') && await p.locator('#toast-do').isHidden(), 'and nothing promises an undo');

    await press(1, 'Delete');
    sure = await p.textContent(card(1) + ' .sure');
    check(/2 answers will be deleted too/.test(sure), `a question says how many answers go (${sure})`);
    await press(1, 'Delete for good');
    await waitFor(p, () => /with 2 answers/.test(document.querySelector('#status').textContent));
    await settle(p);
    check((await titles('hidden')).join() === 'HP 15' && !/Low Yat/.test(await p.textContent('#latest')), 'its answers leave the page too');
    check(await p.evaluate(() => !!document.activeElement.closest('#hidden')), 'and the focus stays in the list');

    api.deleteFails = { status: 409, detail: 'still showing' };
    api.lists.hidden = [];
    await press(1, 'Delete');
    await press(1, 'Delete for good');
    await waitFor(p, () => /can see/.test(document.querySelector('#status').textContent));
    await settle(p);
    check(/Students can see this post again/.test(await said()) && (await titles('hidden')).length === 0, `shown again elsewhere: it says so and loads the lists again (${await said()})`);
    await waitFor(p, () => /You deleted/.test(document.querySelector('#log').textContent));
    check(/You deleted a question/.test(await p.textContent('#log')), 'the log says it');
    check(errors.length === 0 && (await p.evaluate(() => window.__csp)).length === 0, `deleting: no page errors, no CSP violations (${errors.join(' | ')})`);
    await ctx.close();

    // Already gone: another window deleted it.
    const gone = fakeApi();
    gone.signedIn = true;
    gone.lists = { reported: [], hidden: [plain], latest: [plain] };
    gone.deleteFails = { status: 404, detail: 'not found' };
    const g = await open(browser, gone, { width: 320, height: 700, scheme: 'dark' });
    await g.p.waitForSelector('#dashboard:not([hidden])');
    await settle(g.p);
    await g.p.click('#tab-hidden');
    const b = (name) => g.p.locator('#hidden').getByRole('button', { name, exact: true });
    await b('Delete').click();
    const fit = await g.p.evaluate(() => ({ wide: document.documentElement.scrollWidth, short: [...document.querySelectorAll('#hidden button')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).length }));
    check(fit.wide <= 320 && fit.short === 0, `320px: the question fits, with 44px buttons (${JSON.stringify(fit)})`);
    if (process.env.SHOTS) await g.p.screenshot({ path: path.join(process.env.SHOTS, 'delete-320.png') });
    await b('Delete for good').click();
    await waitFor(g.p, () => /already gone/.test(document.querySelector('#status').textContent));
    check(/No hidden posts/.test(await g.p.textContent('#hidden')) && /already gone/.test(await g.p.textContent('#status')), 'a post that was already gone leaves the list');
    await g.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
