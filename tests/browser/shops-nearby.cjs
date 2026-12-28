// Kedai berdekatan, step 1 of the rakan shops plan (2026-12-24): the list
// starts from a campus (UPTM first), the visitor's own position replaces it,
// and every shop has directions and, where known, a call button. Each tap adds
// one to that shop's total in the API and must never get in the way of the link.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const { campuses } = require('../../data/campuses.json');
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const T = {
  ms: { path: '/index.html', near: (n) => `Semua kedai, terdekat dari ${n}`, you: 'Semua kedai, terdekat dari anda', all: 'Semua kedai',
    km: (n) => new RegExp(`^(.+, )?\\d+\\.\\d km dari ${n}$`), dir: 'Arah', tel: 'Telefon', noTel: 'Tiada nombor telefon',
    far: 'Kami belum ada kedai dalam 5 km dari UniMAP. Ini yang paling dekat.', refused: 'Lokasi tidak dapat digunakan. Senarai kekal ikut kampus.',
    none: /Tiada kedai sepadan/, open: 'Lihat peta', close: 'Tutup peta', hours: /^(Setiap hari|Isnin|Rabu|Ahad)/, join: '/jadi-rakan.html' },
  en: { path: '/en/', near: (n) => `All shops, nearest to ${n}`, you: 'All shops, nearest to you', all: 'All shops',
    km: (n) => new RegExp(`^(.+, )?\\d+\\.\\d km from ${n}$`), dir: 'Directions', tel: 'Call', noTel: 'No phone number',
    far: "We don't have a shop within 5 km of UniMAP yet. These are the closest.", refused: "Your location can't be used. The list still goes by campus.",
    none: /No shops match/, open: 'Show map', close: 'Hide map', hours: /^(Every day|Monday|Wednesday|Sunday)/, join: '/jadi-rakan.html#english' },
};

async function open(browser, { lang = 'ms', width = 1280, height = 900, theme = 'light', api = 204, ctxOpts = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, ...ctxOpts });
  const taps = []; const asked = []; const errors = [];
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  await serveFixtureApi(ctx);
  await ctx.route(/\/api\/shops\//, (r) => { taps.push(`${r.request().method()} ${new URL(r.request().url()).pathname} ${r.request().postData() || ''}`.trim()); r.fulfill({ status: api }); });
  await ctx.route(/tile\.openstreetmap|google\.com\/maps/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('request', (r) => asked.push(r.url()));
  await p.goto(SITE + T[lang].path + '#/explore/shops');
  await p.waitForSelector('#shop-list .shop-card');
  return { ctx, p, taps, asked, errors };
}
const heading = (p) => p.textContent('#shop-heading').then((t) => t.trim());
const cards = (p) => p.$$eval('#shop-list .shop-card', (els) => els.map((e) => ({
  name: e.querySelector('.shop-name').textContent, meta: e.querySelector('.shop-meta').textContent,
  links: [...e.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim(), href: a.href, target: a.target, rel: a.rel, label: a.getAttribute('aria-label') })),
  extra: [...e.querySelectorAll('.shop-extra')].map((x) => x.textContent), text: e.textContent })));
const kms = (list) => list.map((c) => parseFloat((/(\d+\.\d) km/.exec(c.meta) || [])[1]));
const sorted = (n) => n.length > 5 && n.every((x, i) => Number.isFinite(x) && (!i || x >= n[i - 1]));

(async () => {
  const browser = await chromium.launch();
  for (const lang of ['ms', 'en']) {
    const L = T[lang];
    const { ctx, p, taps, errors } = await open(browser, { lang });
    let c = await cards(p);
    check(await heading(p) === L.near('UPTM'), `${lang}: starts from UPTM (${await heading(p)})`);
    check((await p.$$('#shop-campus option')).length === campuses.length + 1, `${lang}: every campus can be chosen`);
    check(sorted(kms(c)) && L.km('UPTM').test(c[0].meta), `${lang}: nearest first, with the distance (${c[0].meta})`);
    check(!c.some((x) => /Kuala Lumpur, Kuala Lumpur/.test(x.meta)), `${lang}: no place is said twice`);
    const dir = c[0].links[0];
    check(dir.text === L.dir && /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=[\d.]+,[\d.]+$/.test(dir.href) && dir.target === '_blank' && /noopener/.test(dir.rel) && dir.label.includes(c[0].name), `${lang}: directions to the shop (${dir.href})`);
    check(c.every((x) => x.links.length === 2 ? x.links[1].text === L.tel && /^tel:\+?\d{8,13}$/.test(x.links[1].href) : x.text.includes(L.noTel)), `${lang}: each shop has a call link or says it has no number`);
    check(c.some((x) => x.links.length === 2) && c.some((x) => x.links.length === 1), `${lang}: both kinds are in the list`);
    const extras = c.flatMap((x) => x.extra);
    check(extras.some((t) => L.hours.test(t)) && !extras.some((t) => /\b(Mo|Tu|We|Th|Fr|Sa|Su)\b[- ]/.test(t)), `${lang}: hours in plain words`);

    // Counting: one POST per shop and button, nothing in it, link still opens.
    const [pop] = await Promise.all([p.waitForEvent('popup'), p.click('#shop-list .shop-card >> nth=0 >> a')]);
    await pop.close(); await p.waitForTimeout(150);
    const [pop2] = await Promise.all([p.waitForEvent('popup'), p.click('#shop-list .shop-card >> nth=0 >> a')]);
    await pop2.close(); await p.waitForTimeout(150);
    const id = await p.getAttribute('#shop-list .shop-card >> nth=0', 'data-id');
    check(taps.length === 1 && taps[0] === `POST /api/shops/${id}/tap/directions`, `${lang}: one tap counted, nothing sent with it (${taps.join(' | ')})`);
    await p.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('a[href^="tel:"]')) e.preventDefault(); }));
    await p.click('#shop-list a[href^="tel:"] >> nth=0'); await p.waitForTimeout(150);
    check(/^POST \/api\/shops\/[a-z0-9-]+\/tap\/phone$/.test(taps[1] || ''), `${lang}: a call tap is counted (${taps[1]})`);

    // Another campus, and one with nothing near.
    await p.selectOption('#shop-campus', 'usm'); c = await cards(p);
    check(await heading(p) === L.near('USM') && sorted(kms(c)) && kms(c)[0] < 15, `${lang}: another campus reorders the list (${c[0].meta})`);
    check(!(await p.isVisible('#shop-far')), `${lang}: no "nothing near" line at USM`);
    await p.selectOption('#shop-campus', 'unimap'); c = await cards(p);
    check((await p.textContent('#shop-far')).trim() === L.far && await p.isVisible('#shop-far') && c.length > 5, `${lang}: nothing within 5 km is said, and the closest are listed (${c[0].meta})`);
    await p.selectOption('#shop-campus', ''); c = await cards(p);
    check(await heading(p) === L.all && !/km/.test(c[0].meta) && !(await p.isVisible('#shop-far')), `${lang}: no campus means no distance`);
    await p.selectOption('#shop-campus', 'uptm');

    // Search sits behind its button and says when nothing matches.
    check(!(await p.isVisible('#shop-search')), `${lang}: the search starts closed`);
    await p.click('.shop-more > summary'); await p.fill('#shop-search', 'zzzz');
    check(L.none.test(await p.textContent('#shop-list')) && !(await p.isVisible('#shop-far')), `${lang}: a search with no match says so`);
    await p.fill('#shop-search', 'Shah Alam');
    const first = await Promise.all([p.waitForEvent('popup', { timeout: 3000 }).catch(() => null), p.click('#shop-list .shop-card >> nth=0 >> a')]);
    check(!!first[0], `${lang}: the first tap after typing a search opens the link`);
    if (first[0]) await first[0].close();
    await p.fill('#shop-search', ''); await p.selectOption('#shop-state', 'Pulau Pinang'); c = await cards(p);
    check(c.length >= 11 && c.every((x) => /Pulau Pinang/.test(x.meta)) && !(await p.isVisible('#shop-far')), `${lang}: Pulau Pinang shops are under Pulau Pinang (${c.length})`);
    check((await p.getAttribute('#shop-join', 'href')) === L.join, `${lang}: the shop owners' link`);
    const pins = await p.$$eval('#shop-map img.leaflet-marker-icon', (els) => els.map((e) => [e.alt, e.tabIndex]));
    check(pins.length > 10 && pins.every(([alt, tab]) => alt && alt !== 'Marker' && tab < 0), `${lang}: map pins carry the shop's name and are not Tab stops (${pins.length})`);
    check(errors.length === 0, `${lang}: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }

  // The visitor's own position, then a campus again.
  {
    const { ctx, p, asked } = await open(browser, { ctxOpts: { geolocation: { latitude: 5.4141, longitude: 100.3288 }, permissions: ['geolocation'] } });
    await p.click('#btn-locate');
    await p.waitForFunction((h) => document.getElementById('shop-heading').textContent === h, T.ms.you, { timeout: 3000 }).catch(() => {});
    const c = await cards(p);
    check(await heading(p) === T.ms.you && (await p.inputValue('#shop-campus')) === '' && kms(c)[0] < 5 && /km dari anda$/.test(c[0].meta), `own position: sorted from there, campus cleared (${c[0].meta})`);
    check(!asked.some((u) => /5\.41|100\.32/.test(u.replace(/tile\.openstreetmap.*/, ''))) && c.every((x) => !/100\.3288/.test(x.links[0].href)), 'own position: never sent anywhere');
    await p.selectOption('#shop-campus', 'uptm');
    check(await heading(p) === T.ms.near('UPTM') && (await p.textContent('#shop-origin-note')).trim() === '', 'choosing a campus replaces the position');
    await ctx.close();
  }
  for (const lang of ['ms', 'en']) {
    const { ctx, p } = await open(browser, { lang });
    await p.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok, no) => setTimeout(() => no({ code: 1 }), 20); });
    await p.click('#btn-locate'); await p.waitForTimeout(200);
    check((await p.textContent('#shop-origin-note')).trim() === T[lang].refused && await heading(p) === T[lang].near('UPTM'), `${lang}: refused location keeps the campus order and says so`);
    await ctx.close();
  }
  {
    // A slow answer must not undo a campus chosen in the meantime.
    const { ctx, p } = await open(browser);
    await p.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok) => setTimeout(() => ok({ coords: { latitude: 5.4, longitude: 100.3 } }), 200); });
    await p.click('#btn-locate'); await p.selectOption('#shop-campus', 'um'); await p.waitForTimeout(400);
    check(await heading(p) === T.ms.near('UM'), 'a late position does not replace the campus just chosen');
    await ctx.close();
  }
  {
    // Before the API is updated the route answers 503: nothing may show.
    const { ctx, p, errors } = await open(browser, { api: 503 });
    const before = await p.innerText('#pane-shops');
    const [pop] = await Promise.all([p.waitForEvent('popup'), p.click('#shop-list a >> nth=0')]);
    await pop.close(); await p.waitForTimeout(200);
    check(await p.innerText('#pane-shops') === before && errors.length === 0, 'counting being unavailable changes nothing on the page');
    await ctx.close();
  }
  {
    // The campus list fails to load: the shops still show.
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.route(/railway\.app|cloudflareinsights|tile\.openstreetmap|campuses\.json/, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(SITE + '/index.html#/explore/shops'); await p.waitForSelector('#shop-list .shop-card');
    check(await heading(p) === T.ms.all && (await cards(p)).length === 60, 'without the campus list the shops still show');
    await ctx.close();
  }

  // Phones: list first, map only when asked for.
  for (const [lang, width, theme] of [['ms', 390, 'light'], ['en', 390, 'dark'], ['ms', 320, 'light'], ['en', 320, 'light']]) {
    const L = T[lang]; const at = `${lang} ${width}px:`;
    const { ctx, p, asked, errors } = await open(browser, { lang, width, height: 800, theme });
    await p.waitForTimeout(400);
    check(!asked.some((u) => /leaflet|tile\.openstreetmap/.test(u)) && !(await p.isVisible('#shop-map')), `${at} no map is downloaded before it is asked for`);
    const btn = p.locator('#shop-map-toggle');
    check((await btn.textContent()).trim() === L.open && await btn.getAttribute('aria-expanded') === 'false', `${at} "${L.open}"`);
    await p.click('.shop-more > summary');
    const small = await p.$$eval('#pane-shops :is(a,button,select,input,summary)', (els) => els.filter((e) => e.offsetParent && !e.closest('#shop-map') && e.getBoundingClientRect().height < 43.5).map((e) => (e.id || e.textContent).trim()));
    check(small.length === 0, `${at} everything to tap is 44px high (${small.join(', ')})`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${at} no sideways scroll`);
    await btn.click(); await p.waitForSelector('#shop-map .leaflet-marker-icon', { timeout: 8000 });
    check((await btn.textContent()).trim() === L.close && await btn.getAttribute('aria-expanded') === 'true', `${at} "${L.close}" once open`);
    check(await p.$$eval('#shop-map .shop-origin-pin', (e) => e.map((x) => x.textContent).join()) === 'UPTM', `${at} the map names the campus`);
    await btn.click();
    check(!(await p.isVisible('#shop-map')), `${at} the map closes again`);
    check(errors.length === 0, `${at} no page errors (${errors.join('; ')})`);
    await ctx.close();
  }
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
