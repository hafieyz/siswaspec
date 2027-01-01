// Admin Overview (docs/specs/admin-dashboard-v2.md, "3. Site"): the panels at
// the top of /admin for the DeepSeek balance and Tanya activity, shop taps,
// listing freshness and traffic. Every /admin-api call and
// /data/models.json are faked here with page.route; no real API is called.
// The overview states come from tests/browser/fixtures/admin-overview.json.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const FIXTURES = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/admin-overview.json'), 'utf8'));
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const XSS = '<img src=x onerror=window.__pwned=1>';
const clone = (x) => JSON.parse(JSON.stringify(x));
// generatedAt is 2026-12-14T06:05:00Z (14:05 in Kuala Lumpur); ages count from it.
const hoursBefore = (h) => new Date(Date.parse('2026-12-14T06:05:00Z') - h * 3600000).toISOString();
const KEY = 'ssb_' + 'Ab3-_xYz9'.repeat(5).slice(0, 43);
const LONG = 'ASUS Vivobook 15 X1504VA Intel Core i5-1335U 16GB 512GB SSD 15.6 FHD Windows 11 Home';
const MODELS = {
  generated_at: hoursBefore(4),
  lazada_generated_at: hoursBefore(40),
  models: [
    { id: 'm-1:101', shop: 'shopee', name: '🔥 Lenovo IdeaPad Slim 3 15 💻 | 16GB | 512GB SSD', priceCheckedAt: hoursBefore(4) },
    { id: 'm-2:202', shop: 'lazada', name: LONG },
    { id: 'm-3:303', shop: 'shopee', name: XSS, priceCheckedAt: hoursBefore(6) },
    { id: 'm-9:909', shop: 'shopee', name: 'Acer Aspire 5', priceCheckedAt: hoursBefore(50) },
  ],
};

// A fake /admin-api: sign-in always works; the overview answers from `state.overview`.
function fakeApi(overview = 'healthy') {
  const api = { signedIn: false, overview, delay: 0, overviewCalls: 0, keys: { 'bot-key': { exists: false, createdAt: null, lastUsedAt: null }, 'aid-key': { exists: false, createdAt: null, lastUsedAt: null } }, botCalls: [], botFails: 0, models: { status: 200, body: MODELS }, modelsRequests: [] };
  const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  api.handle = async (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname.replace('/admin-api/', '');
    if (p === 'login') { api.signedIn = true; return route.fulfill({ status: 204 }); }
    if (p === 'logout') { api.signedIn = false; return route.fulfill({ status: 204 }); }
    if (!api.signedIn) return json(route, 401, { detail: 'Not signed in' });
    if (p === 'session') return json(route, 200, { expiresAt: '2026-12-14T10:00:00Z' });
    if (p === 'posts') return json(route, 200, []);
    if (p === 'photos') return json(route, 200, { waiting: [], approved: [] });
    if (p === 'applications') return json(route, 200, { waiting: [], rejected: [] });
    if (p === 'partners' || p === 'requests') return json(route, 200, []);
    if (p === 'aid') return json(route, 200, { aids: [], waiting: [], lastSeen: null });
    if (p === 'log') return json(route, 200, []);
    const which = p.split('/')[0];
    if (api.keys[which]) {
      if (api.botFails) return json(route, api.botFails, { detail: 'x' });
      if (route.request().method() === 'GET') return json(route, 200, api.keys[which]);
      api.botCalls.push(p);
      api.keys[which] = p === which ? { exists: true, createdAt: new Date().toISOString(), lastUsedAt: null } : { exists: false, createdAt: null, lastUsedAt: null };
      return p === which ? json(route, 201, { key: KEY }) : json(route, 200, { revoked: true });
    }
    if (p === 'overview') {
      api.overviewCalls++;
      if (api.delay) await new Promise((r) => setTimeout(r, api.delay));
      const o = typeof api.overview === 'string' ? FIXTURES[api.overview] : api.overview;
      if (o.status === 401) api.signedIn = false;
      return json(route, o.status, o.body);
    }
    return json(route, 404, { detail: 'Not Found' });
  };
  api.handleModels = async (route) => {
    api.modelsRequests.push(route.request());
    return json(route, api.models.status, api.models.body);
  };
  return api;
}

async function open(browser, api, opts = {}) {
  const { width = 1280, height = 900, scheme = 'light', signedIn = true } = opts;
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme });
  await ctx.route('**/admin-api/**', api.handle);
  await ctx.route('**/data/models.json*', api.handleModels);
  if (opts.universitiesFail) await ctx.route('**/data/universities.json*', (r) => r.fulfill({ status: 500, body: '' }));
  await ctx.route(/\/admin\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of (401|500|503)/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + '/admin.html#numbers');
  await p.waitForSelector('#login:not([hidden])');
  await p.fill('#password', 'not-the-real-password');
  await p.fill('#code', '123456');
  await p.click('button.primary');
  if (signedIn) await p.waitForSelector('#dashboard:not([hidden])');
  return { ctx, p, errors };
}

// A wait that gives up quietly; the check after it reports what was seen.
const waitFor = (p, fn) => p.waitForFunction(fn, null, { timeout: 5000 }).catch(() => {});
const ready = (p) => waitFor(p, () => /^Updated |couldn't|not set up/i.test(document.querySelector('#updated').textContent));
const text = (p, sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => null);
const texts = (p, sel) => p.$$eval(sel, (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
const visible = (p, sel) => p.$eval(sel, (e) => !e.closest('[hidden]') && e.getBoundingClientRect().height > 0).catch(() => false);

async function scenario(browser, overview, fn, opts) {
  const api = fakeApi(overview);
  if (opts && opts.models) api.models = opts.models;
  const s = await open(browser, api, opts);
  await ready(s.p);
  await fn(s.p, api, s);
  check(s.errors.length === 0, `${overview}: no page errors (${s.errors.join(' | ')})`);
  check((await s.p.evaluate(() => window.__csp)).length === 0, `${overview}: no CSP violations (${await s.p.evaluate(() => window.__csp.join(' | '))})`);
  await s.ctx.close();
}

(async () => {
  const browser = await chromium.launch();

  // Healthy: everything renders.
  await scenario(browser, 'healthy', async (p, api) => {
    check(await visible(p, '#overview #panels'), 'healthy: the Overview panels show');
    check(await text(p, '#updated') === 'Updated 14:05', `"Updated 14:05" ("${await text(p, '#updated')}")`);
    check(await text(p, '#health') === 'Healthy' && await p.$eval('#health', (e) => e.className) === 'good', `badge "Healthy", green (${await text(p, '#health')})`);
    check((await texts(p, '#alerts .alert')).length === 0, 'healthy: no warning message');
    const money = await p.$eval('#deepseek .money strong', (e) => e.textContent);
    check(money === '$4.82 USD', `balance renders as "$4.82 USD" ("${money}")`);
    check(await text(p, '#deepseek .money small') === 'about 19 days left, checked 14:00', `days left and when it was checked ("${await text(p, '#deepseek .money small')}")`);
    check(await text(p, '#spend .quiet') === 'The daily cap is $3.00.', `the daily cap ("${await text(p, '#spend .quiet')}")`);
    check(await text(p, '#deepseek .lines') === 'Daily limit hits3 today, 11 in 7 days', `daily limit hits ("${await text(p, '#deepseek .lines')}")`);
    // The big numbers count up, then stand still at the right one.
    const tiles = () => texts(p, '#tiles strong');
    const settled = async (want) => { await p.waitForFunction((w) => [...document.querySelectorAll('#tiles strong')].map((e) => e.textContent).join() === w, want.join(), { timeout: 3000 }).catch(() => {}); return JSON.stringify(await tiles()) === JSON.stringify(want); };
    check(await settled(['42', '31', '58', '$0.31']), `today's four numbers (${await tiles()})`);
    await p.evaluate(() => { window.__seen = []; new MutationObserver(() => window.__seen.push(document.querySelector('#tiles strong').textContent)).observe(document.querySelector('#tiles'), { subtree: true, childList: true, characterData: true }); });
    await p.getByRole('button', { name: '7 days', exact: true }).click();
    check(await settled(['260', '180', '371', '$1.78']), `the 7 day numbers (${await tiles()})`);
    const between = await p.evaluate(() => window.__seen.map(Number));
    check(between.some((n) => n > 42 && n < 260) && between.every((n, i) => i === 0 || n >= between[i - 1]), `they count from one to the other (${between.length} steps)`);
    check(await p.$eval('[data-range="last7"]', (e) => e.getAttribute('aria-pressed')) === 'true' && await p.$eval('[data-range="today"]', (e) => e.getAttribute('aria-pressed')) === 'false', 'the period button is pressed');
    await p.click('#menu a[href="#log"]');
    await p.click('#menu a[href="#numbers"]');
    check(await settled(['260', '180', '371', '$1.78']), 'the period stays after looking at another page');
    const bars = await p.$$eval('#spend .bars li', (els) => els.map((li) => li.lastElementChild.textContent));
    check(bars.length === 7 && bars[6] === 'Today', `7 spend bars, the last labelled "Today" (${bars.join(', ')})`);
    const courses = await texts(p, '#deepseek .courses li');
    check(JSON.stringify(courses) === JSON.stringify(['Engineering', 'Computer Science', 'Business & Humanities']), `top courses use English names (${courses.join(', ')})`);
    const legend = await p.$$eval('#clicks .legend', (els) => [...els[1].children].map((e) => e.textContent.replace(/\s+/g, ' ').trim())).catch(() => []);
    check(JSON.stringify(legend) === JSON.stringify(['Tanya 150', 'Browse 141', 'Picks 56', 'Quick Match 24']), `place legend has Tanya, Browse, Picks, Quick Match (${legend.join(', ')})`);
    check(await p.$$eval('#clicks .strip', (els) => els[1] && els[1].children.length) === 4, 'the place strip has 4 parts');
    const laptops = await p.$$eval('#laptops .laptops li > span', (els) => els.map((e) => e.textContent));
    check(laptops[0] === 'Lenovo IdeaPad Slim 3 15', `a top laptop name is tidied: no emoji, cut at "|" ("${laptops[0]}")`);
    check(laptops[1] === LONG.slice(0, 60).trim() && laptops[1].length <= 60, `a long name is cut at 60 characters ("${laptops[1]}")`);
    check(laptops[2] === XSS, `a laptop name with HTML stays text ("${laptops[2]}")`);
    check(laptops[3] === 'lz-404', `an unknown laptop id shows the id ("${laptops[3]}")`);
    const lines = await texts(p, '#listings .lines > div');
    const shopee = lines.find((l) => /^Shopee/.test(l)) || '';
    const lazada = lines.find((l) => /^Lazada/.test(l)) || '';
    check(/Overdue/.test(lazada) && /40 h ago/.test(lazada), `Lazada (40 h, over 36) is Overdue ("${lazada}")`);
    check(!/Overdue/.test(shopee) && /4 h ago/.test(shopee), `Shopee (4 h) is not Overdue ("${shopee}")`);
    check(lines.includes('Prices too old to show1 of 3'), `"Prices too old to show 1 of 3" (${lines.join(' / ')})`);
    check(await text(p, '#listings > small') === 'Prices over 48 h old are hidden from students.', 'the listings note says stale prices are hidden');
    const req = api.modelsRequests[0];
    check(api.modelsRequests.length === 1 && new URL(req.url()).pathname === '/data/models.json', 'models.json is fetched once from the same origin');
    const links = await p.$$eval('#overview a[target]', (els) => els.map((a) => [a.textContent.replace(/\s+/g, ' ').trim(), a.href, a.target, a.rel]));
    check(JSON.stringify(links) === JSON.stringify([
      ['Open DeepSeek ↗', 'https://platform.deepseek.com/', '_blank', 'noopener noreferrer'],
      ['Open Involve Asia ↗', 'https://app.involve.asia/', '_blank', 'noopener noreferrer'],
      ['Visitors in Cloudflare ↗', 'https://dash.cloudflare.com/', '_blank', 'noopener noreferrer'],
    ]), `outside links open in a new tab, noopener noreferrer (${JSON.stringify(links)})`);
    check(await p.evaluate(() => window.__pwned) === undefined, 'no injected script ran (window.__pwned undefined)');
    check(await p.$$eval('#overview img', (els) => els.length) === 0, 'no img element was made from the data');
    const short = await p.$$eval('#overview button, #overview a', (els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()));
    check(short.length === 0, `overview buttons and links are at least 44px tall (${short.join(', ')})`);

    // Refresh: disabled while loading, then the new time.
    api.delay = 400;
    await p.click('#refresh');
    check(await p.$eval('#refresh', (e) => e.disabled), 'Refresh is disabled while loading');
    await waitFor(p, () => !document.querySelector('#refresh').disabled);
    check(api.overviewCalls === 2 && api.modelsRequests.length === 2, `Refresh asks for the overview and models.json again (${api.overviewCalls}, ${api.modelsRequests.length})`);
    check(await text(p, '#updated') === 'Updated 14:05', `then "Updated 14:05" ("${await text(p, '#updated')}")`);
  });

  // Each balance state: badge, colour and message from the spec table.
  const states = [
    ['low', 'Low', 'caution', ['Top up DeepSeek soon']],
    ['very_low', 'Very low', 'critical', ['Top up DeepSeek soon']],
    ['failing', 'Check failing', 'caution', ["Couldn't check balance since 11:00"]],
    ['failing_never', 'Check failing', 'caution', ["Couldn't check balance yet"]],
    ['down', 'Down', 'critical', ['DeepSeek account not usable: Tanya is down']],
  ];
  for (const [name, badge, tone, alerts] of states) {
    await scenario(browser, name, async (p) => {
      check(await text(p, '#health') === badge && await p.$eval('#health', (e) => e.className) === tone, `${name}: badge "${badge}" (${tone}) ("${await text(p, '#health')}")`);
      const seen = await texts(p, '#alerts .alert');
      check(JSON.stringify(seen) === JSON.stringify(alerts), `${name}: message ${JSON.stringify(alerts)} (${JSON.stringify(seen)})`);
      if (name === 'failing_never') {
        check(await p.$eval('#deepseek .money strong', (e) => e.textContent) === '—', 'no good reading: the balance shows "—"');
        check(!/days/.test(await text(p, '#deepseek .money')), 'no days left are made up');
      }
    });
  }

  // Unknown currency, no cap, unknown course key, XSS course key.
  {
    const odd = clone(FIXTURES.healthy);
    odd.body.advisor.balance.currency = 'XYZ';
    odd.body.advisor.spend.cap = null;
    odd.body.advisor.topCourses = ['CS', 'Foo', XSS];
    await scenario(browser, odd, async (p) => {
      const money = await p.$eval('#deepseek .money strong', (e) => e.textContent);
      check(money === '4.82 XYZ', `an unknown currency renders as "4.82 XYZ" ("${money}")`);
      check(await p.locator('#spend .quiet').count() === 0, 'no cap: nothing is said about it');
      const courses = await texts(p, '#deepseek .courses li');
      check(JSON.stringify(courses) === JSON.stringify(['Computer Science', 'Foo', XSS]), `an unknown course key shows as is, HTML as text (${courses.join(', ')})`);
      check(await p.evaluate(() => window.__pwned) === undefined, 'the course key never ran (window.__pwned undefined)');
    });
  }

  // Daily cap reached: above the low message, under the down message.
  for (const [base, expected] of [
    ['low', ['Daily cap reached: Tanya is paused until 00:00', 'Top up DeepSeek soon']],
    ['down', ['DeepSeek account not usable: Tanya is down', 'Daily cap reached: Tanya is paused until 00:00']],
  ]) {
    const capped = clone(FIXTURES[base]);
    capped.body.advisor.spend.today = 3.0;
    capped.body.advisor.spend.cap = 3.0;
    await scenario(browser, capped, async (p) => {
      const seen = await texts(p, '#alerts .alert');
      check(JSON.stringify(seen) === JSON.stringify(expected), `cap reached with ${base}: ${JSON.stringify(expected)} (${JSON.stringify(seen)})`);
      check(await p.$eval('#alerts .alert', (e) => e.classList.contains('critical')), `cap reached with ${base}: the first message is red`);
    });
  }

  // University names not on the list (docs/specs/university-list.md): names
  // from the overview minus the official names in /data/universities.json.
  await scenario(browser, 'healthy', async (p) => {
    const rows = await p.$$eval('#unlisted .body li', (els) => els.map((li) => li.querySelector('span').textContent + ' | ' + li.querySelector('strong').textContent));
    check(JSON.stringify(rows) === JSON.stringify(['UPTM | 2 posts', 'Kolej X | 1 post', '<b>Kolej</b> Y | 1 post']),
      `unlisted: names not on the list with counts, "Universiti Malaya" left out (${JSON.stringify(rows)})`);
    check(await p.$$eval('#unlisted .body b', (els) => els.length) === 0, 'unlisted: a name with HTML stays text');
    check(await text(p, '#unlisted h3') === 'Universities not in the list', `unlisted: heading ("${await text(p, '#unlisted h3')}")`);
  });
  await scenario(browser, (() => { const o = clone(FIXTURES.healthy); o.body.universities = [{ name: 'Universiti Malaya', count: 3 }]; return o; })(), async (p) => {
    check(await text(p, '#unlisted .body') === 'Every university name is in the list.', `unlisted, all on the list: empty state ("${await text(p, '#unlisted .body')}")`);
  });
  await scenario(browser, 'empty', async (p) => {
    check(await text(p, '#unlisted .body') === 'No university data yet.', `unlisted, panel null: "No university data yet." ("${await text(p, '#unlisted .body')}")`);
  });
  await scenario(browser, 'healthy', async (p) => {
    check(await text(p, '#unlisted .body') === "Couldn't read the university list.", `universities.json 500: "Couldn't read the university list." ("${await text(p, '#unlisted .body')}")`);
    check(await text(p, '#health') === 'Healthy', 'and the other panels still render');
  }, { universitiesFail: true });

  // Empty: every panel null.
  await scenario(browser, 'empty', async (p) => {
    check(await text(p, '#deepseek .body') === 'No advisor data yet.' && await text(p, '#spend .body') === 'No daily spend data yet.', `empty: "No advisor data yet." ("${await text(p, '#deepseek .body')}")`);
    check((await texts(p, '#tiles strong')).join() === '—,—,—,—', `empty: no number is made up (${await texts(p, '#tiles strong')})`);
    check(await text(p, '#laptops .body') === 'No laptop clicks yet.', 'empty: "No laptop clicks yet."');
    check(await text(p, '#clicks .body') === 'No click data yet.', 'empty: "No click data yet."');
    check(!(await visible(p, '#health')), 'empty: no badge');
  });

  // Nearby shops: taps on Arah and Telefon, names from data/shops.json.
  const REAL = require('../../data/shops.json').shops[0];
  const tapped = { status: 200, body: { ...FIXTURES.healthy.body, shopTaps: { last7: 12, last30: 1340, topShops: [
    { id: REAL.id, directions: 9, phone: 1 }, { id: 'o-gone', directions: 0, phone: 2 }] } } };
  for (const width of [1280, 390]) await scenario(browser, tapped, async (p) => {
    const body = await text(p, '#shop-taps .body');
    check(/Last 7 days\s*12/.test(body.replace(/\n/g, ' ')) && /Last 30 days\s*1,340/.test(body.replace(/\n/g, ' ')), `nearby shops ${width}px: 7 and 30 day totals ("${body.slice(0, 80)}")`);
    const rows = await p.$$eval('#shop-taps .laptops li', (els) => els.map((e) => [...e.children].slice(0, 3).map((c) => c.textContent)));
    check(JSON.stringify(rows) === JSON.stringify([[REAL.name, '9 directions, 1 call', '10'], ['o-gone', '0 directions, 2 calls', '2']]), `nearby shops ${width}px: named, with each button's taps (${JSON.stringify(rows)})`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `nearby shops ${width}px: no sideways scroll`);
  }, { width });
  await scenario(browser, 'healthy', async (p) => {
    check(await text(p, '#shop-taps .body') === 'No shop taps yet.', 'nearby shops: an API without the figure says "No shop taps yet."');
  });

  // models.json fails: only Listings says so; names fall back to ids.
  await scenario(browser, 'healthy', async (p) => {
    check(await text(p, '#listings .body') === "Couldn't read listings.", `models.json 500: "Couldn't read listings." ("${await text(p, '#listings .body')}")`);
    check(await text(p, '#health') === 'Healthy' && (await texts(p, '#deepseek .courses li')).length === 3, 'and the other panels still render');
    const laptops = await p.$$eval('#laptops .laptops li > span', (els) => els.map((e) => e.textContent));
    check(laptops[0] === 'm-1:101', `and top laptops show ids (${laptops.join(', ')})`);
  }, { models: { status: 500, body: { detail: 'nope' } } });

  // models.json without Shopee rows counts as unreadable too.
  await scenario(browser, 'healthy', async (p) => {
    check(await text(p, '#listings .body') === "Couldn't read listings.", `no Shopee rows: "Couldn't read listings." ("${await text(p, '#listings .body')}")`);
  }, { models: { status: 200, body: { lazada_generated_at: hoursBefore(2), models: [MODELS.models[1]] } } });

  // Overview 500: message and Retry, which works once the API recovers.
  await scenario(browser, 'error', async (p, api) => {
    check(await text(p, '#updated') === "Overview couldn't load.", `500: "Overview couldn't load." ("${await text(p, '#updated')}")`);
    check(await text(p, '#refresh') === 'Retry' && !(await visible(p, '#panels')), 'with Retry and no panels');
    await p.click('#menu a[href="#posts"]');
    check((await texts(p, '#tab-reported')).length === 1 && await visible(p, '#latest'), 'the posts stay usable');
    await p.click('#menu a[href="#numbers"]');
    api.overview = 'healthy';
    await p.click('#refresh');
    await waitFor(p, () => /^Updated/.test(document.querySelector('#updated').textContent));
    check(await visible(p, '#panels') && await text(p, '#health') === 'Healthy', 'Retry renders the panels');
    check(await text(p, '#refresh') === 'Refresh', 'and the button says Refresh again');
  });

  // Overview 503.
  await scenario(browser, { status: 503, body: { detail: 'Admin not configured' } }, async (p) => {
    check(await text(p, '#updated') === 'Admin is not set up yet.', `503: "Admin is not set up yet." ("${await text(p, '#updated')}")`);
  });

  // Overview 401 signs out.
  {
    const api = fakeApi({ status: 401, body: { detail: 'Not signed in' } });
    const s = await open(browser, api, { signedIn: false });
    await waitFor(s.p, () => !document.querySelector('#login').hidden && document.querySelector('#message').textContent);
    check(await visible(s.p, '#credentials') && !(await visible(s.p, '#dashboard')), `overview 401: back on the sign-in form (${await visible(s.p, '#credentials')}, ${await visible(s.p, '#dashboard')}, ${api.overviewCalls})`);
    check(await text(s.p, '#message') === 'Signed out. Please sign in again.', `overview 401: "Signed out. Please sign in again." ("${await text(s.p, '#message')}")`);
    check(await s.p.$$eval('#panels .body > *', (els) => els.length) === 0, 'overview 401: no overview data is left in the page');
    await s.ctx.close();
  }

  // Reduced motion: the numbers are there at once.
  {
    const s = await open(browser, fakeApi('healthy'));
    await s.p.emulateMedia({ reducedMotion: 'reduce' });
    await ready(s.p);
    await s.p.getByRole('button', { name: '7 days', exact: true }).click();
    check((await texts(s.p, '#tiles strong')).join() === '260,180,371,$1.78', 'reduced motion: no counting');
    await s.p.click('#logout');
    await s.p.waitForSelector('#login:not([hidden])');
    await s.p.waitForTimeout(900);
    check((await texts(s.p, '#tiles strong')).join() === '—,—,—,—' && await s.p.$$eval('#panels .body > *', (els) => els.length) === 0, 'signing out clears the numbers');
    await s.ctx.close();
  }

  // OpenBot's two keys: made, shown once, checked, revoked. times: a check in
  // time, and one so long ago that it stands out.
  const other = { openbot: 'openbot-aid', 'openbot-aid': 'openbot' };
  for (const width of [1280, 390]) for (const [id, route, times, stops] of [['openbot', 'bot-key', [[0.5, '30 min ago'], [2, '2 h ago']], 'stops getting notices'], ['openbot-aid', 'aid-key', [[47, '1 day ago'], [50, '2 days ago']], 'no longer send you laptop aid']]) await scenario(browser, 'healthy', async (p, api) => {
    const tag = `${id} ${width}px`;
    const press = (name) => p.click(`#${id} button:text-is("${name}")`);
    const has = (name) => p.waitForSelector(`#${id} button:text-is("${name}")`, { timeout: 5000 }).then(() => true, () => false);
    const kept = () => p.evaluate(() => document.documentElement.outerHTML + [...document.querySelectorAll('input')].map((e) => e.value) + JSON.stringify({ ...localStorage, ...sessionStorage }));
    const shot = (name) => process.env.SHOTS && p.locator('#' + id).screenshot({ path: path.join(process.env.SHOTS, `${id}-${width}-${name}.png`) });
    check(await has('Create key'), `${tag}: no key yet, Create key is offered`);
    await shot('none');
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await press('Create key');
    check(await has('Copy key') && await p.$eval(`#${id} input`, (e) => e.value) === KEY, `${tag}: the new key shows`);
    check((await text(p, `#${id} .bot-ask`)).includes('not shown again'), `${tag}: it says the key is shown once`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag}: the key does not widen the page`);
    await shot('key');
    await press('Copy key');
    await p.waitForFunction(() => document.querySelector('#status').textContent === 'Key copied.');
    check(await p.evaluate(() => navigator.clipboard.readText()) === KEY, `${tag}: Copy key copies it`);
    await p.click('#refresh');
    await p.waitForFunction(() => !document.querySelector('#refresh').disabled);
    check(await p.$eval(`#${id} input`, (e) => e.value).catch(() => '') === KEY, `${tag}: Refresh does not take the key away`);
    await press('Done');
    check(await has('Revoke') && !(await kept()).includes(KEY), `${tag}: after Done the key is nowhere on the page`);
    check((await text(p, `#${id} dl`)).includes('Not yet'), `${tag}: last check "Not yet"`);
    const late = [];
    for (const [ago, words] of times) {
      api.keys[route] = { exists: true, createdAt: new Date(Date.now() - 86400000 * 3).toISOString(), lastUsedAt: new Date(Date.now() - ago * 3600000).toISOString() };
      await p.click('#refresh');
      await p.waitForFunction(([sel, t]) => document.querySelector(sel)?.textContent === t, [`#${id} dd time`, words]);
      late.push(await p.locator(`#${id} dd time.caution`).count());
    }
    check(late.join() === '0,1', `${tag}: a check ${times[1][1]} stands out, one in time does not (${late})`);
    await shot('has');
    const calls = api.botCalls.length;
    await press('Revoke');
    check(await text(p, ':focus') === 'Cancel' && api.botCalls.length === calls, `${tag}: Revoke asks first`);
    await shot('ask');
    check((await text(p, `#${id} .bot-ask`)).includes(stops), `${tag}: and says what stops`);
    await press('Cancel');
    await press('New key');
    check((await text(p, `#${id} .bot-ask`)).includes('old one stops'), `${tag}: New key asks first`);
    await press('Cancel');
    api.botFails = 500;
    await press('Revoke'); await press('Revoke key');
    await p.waitForFunction(() => document.querySelector('#status').textContent.startsWith("Couldn't revoke"));
    check(await has('Revoke key'), `${tag}: a failed revoke can be tried again`);
    api.botFails = 0;
    await press('Revoke key');
    check(await has('Create key') && api.botCalls.at(-1) === route + '/revoke', `${tag}: revoked`);
    check(await p.locator(`#${other[id]} button`).allTextContents().then((l) => l.join()) === 'Create key' && api.botCalls.every((c) => c.startsWith(route)), `${tag}: the other key is left alone`);
    await press('Create key'); await has('Copy key');
    await p.click('#logout');
    await p.waitForSelector('#login:not([hidden])');
    check(!(await kept()).includes(KEY), `${tag}: signing out takes the key away`);
  }, { width });
  await scenario(browser, 'healthy', async (p, api) => {
    api.botFails = 503;
    await p.click('#refresh');
    await p.waitForFunction(() => document.querySelector('#openbot .body').textContent === 'Not set up yet.');
    check(await visible(p, '#deepseek'), 'OpenBot not set up: the other cards still show');
  });

  // Phone, both themes: no sideways scroll, phone order, 44px targets.
  const backgrounds = {};
  for (const [scheme, width] of [['light', 390], ['dark', 390], ['light', 320]]) {
    await scenario(browser, 'healthy', async (p) => {
      const tag = `${width}px ${scheme}`;
      check(await p.evaluate(() => document.documentElement.scrollWidth) <= width, `${tag}: no sideways scroll (${await p.evaluate(() => document.documentElement.scrollWidth)})`);
      const order = await p.evaluate(() => {
        const ids = ['tiles', 'spend', 'deepseek', 'clicks', 'laptops', 'listings', 'unlisted'].map((id) => document.getElementById(id));
        const all = ids;
        const tops = all.map((e) => e.getBoundingClientRect().top);
        const domOk = all.every((e, i) => i === 0 || (all[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING));
        return { domOk, visualOk: tops.every((t, i) => i === 0 || t > tops[i - 1]) };
      });
      check(order.domOk && order.visualOk, `${tag}: one column, in order (${JSON.stringify(order)})`);
      const row = await p.$$eval('#overview-title, #range, #refresh', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.bottom) / 2); }));
      check(Math.max(...row) - Math.min(...row) <= 4, `${tag}: the name, the period and Refresh share one row (${row})`);
      const short = await p.$$eval('#overview button, #overview a', (els) => els.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 44).map((e) => e.textContent.trim()));
      check(short.length === 0, `${tag}: overview targets at least 44px tall (${short.join(', ')})`);
      backgrounds[scheme] = await p.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('#deepseek')).backgroundColor]);
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `admin-overview-${width}-${scheme}.png`), fullPage: true });
    }, { width, height: 844, scheme });
  }
  const bg = (c) => c && c !== 'rgba(0, 0, 0, 0)' && c !== 'rgb(255, 255, 255)';
  check(bg(backgrounds.dark[0]) && backgrounds.dark[0] !== backgrounds.light[0] && backgrounds.dark[1] !== backgrounds.light[1],
    `dark theme gives the page and the cards their own background (${JSON.stringify(backgrounds)})`);

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
