// Kedai rakan on Kedai berdekatan (docs/superpowers/specs/2026-12-24-rakan-
// shops-design.md, step 2): the partner section above the full list. Partners
// come from the API; with none, or with the API down, the page is as before.
// ONLY=text runs the parts whose name has that text; SHOTS=dir saves pictures.
const { chromium } = require('playwright');
const fs = require('fs');
const axeCore = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const shops = require('../../data/shops.json').shops;
const LISTED = shops.find((s) => s.name === 'Asashi');

const photos = (n) => ['front', 'counter', 'service', 'laptops', 'parts'].slice(0, n).map((label, i) => ({ id: 'ph' + i, label }));
const partner = (o = {}) => ({
  id: 'rk-1', shopId: null, lat: 3.1300, lon: 101.7400, name: 'Kedai Komputer Contoh', place: 'Cheras, Kuala Lumpur',
  hours: 'Mo-Sa 10:00-19:00', phone: '60391234567', whatsapp: '60123456789',
  offer: { ms: '10% diskaun upah servis', en: '10% off labour', code: 'UPTM10' }, photos: photos(5),
  services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: 40 }, { key: 'used-check', priceRm: 30 }, { key: 'screen', priceRm: null }],
  pricesOn: '2026-12-24', askPrice: false, ...o });
const SECOND = partner({ id: 'rk-2', shopId: LISTED.id, lat: LISTED.lat, lon: LISTED.lon, name: 'Asashi', photos: photos(1), phone: null, offer: { ms: 'Pemeriksaan percuma', en: null, code: 'CEK' } });
const THIRD = partner({ id: 'rk-3', lat: 3.15, lon: 101.75, name: '<img src=x onerror=window.__x=1> IT', photos: [], offer: null, hours: null, services: [{ key: 'ram', priceRm: null }], pricesOn: null, askPrice: true });
// No premises: no position and no address (docs/specs/shops-without-premises.md).
const goes = (o = {}) => partner({ id: 'rk-n', lat: null, lon: null, name: 'Servis Contoh', reach: { ways: ['visit', 'campus'], campuses: ['uptm', 'ukm'] }, ...o });
const FAR = partner({ id: 'rk-far', lat: 3.3, lon: 101.9, name: 'Contoh Jauh' });

// The worst photo for white text: pure white.
const WHITE = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600"><rect width="900" height="600" fill="#fff"/></svg>';

async function open(browser, { lang = 'ms', width = 1280, height = 900, theme = 'light', partners = [FAR, SECOND, partner(), THIRD], feePaid = false, api = 200, photo = 200, delay = 0, ctxOpts = {}, at = '', time = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...ctxOpts });
  if (time) await ctx.clock.install({ time: new Date(time) });
  await ctx.addInitScript((t) => { localStorage.setItem('siswaSpecs_theme', t); window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective)); }, theme);
  const taps = []; const asked = []; const errors = [];
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  await serveFixtureApi(ctx);
  await ctx.route(/\/api\/shops\//, (r) => { taps.push(new URL(r.request().url()).pathname.replace('/api/shops/', '')); r.fulfill({ status: 204 }); });
  await ctx.route(/\/api\/partners$/, async (r) => {
    if (delay) await new Promise((d) => setTimeout(d, delay));
    await r.fulfill({ status: api, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: api === 200 ? JSON.stringify({ feePaid, partners }) : '{"detail":"Rakan not available"}' }).catch(() => {});
  });
  await ctx.route(/\/api\/partners\/.+\/photo\//, (r) => { asked.push(r.request().url().split('/api/')[1]); return photo === 200 ? r.fulfill({ status: 200, contentType: 'image/svg+xml', body: WHITE }) : r.fulfill({ status: photo }); });
  await ctx.route(/tile\.openstreetmap|google\.com\/maps|wa\.me/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  const files = []; p.on('request', (r) => files.push(r.url()));
  await p.goto(SITE + (lang === 'en' ? '/en/' : '/index.html') + '#/explore/shops' + at);
  await p.waitForSelector('#shop-list .shop-card');
  if (api === 200 && partners.length && !delay) await p.waitForSelector('.rakan-card, #rakan-shops[data-ready]', { state: 'attached' });
  return { ctx, p, taps, asked, errors, files };
}
const names = (p) => p.$$eval('.rakan-card h3', (e) => e.map((x) => x.textContent));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isOpen = (c) => c.locator('details').evaluate((d) => d.open);
const noMotion = { ctxOpts: { reducedMotion: 'reduce' } };

const parts = {
  // "Cari kawasan lain": the partners a search finds, on the list, on the map
  // and as cards, wherever the student starts from.
  async search(browser) {
    const KEDAH = partner({ id: 'rk-k', lat: 5.5185, lon: 100.5349, name: 'Contoh Kedah', place: 'Padang Serai, Kedah' });
    const PERAK = partner({ id: 'rk-p', lat: 4.6, lon: 101.08, name: 'Contoh Perak', place: 'Ipoh, Perak' });
    for (const [lang, width] of [['ms', 1280], ['en', 320]]) {
      const ms = lang === 'ms';
      const { ctx, p, errors } = await open(browser, { lang, width, partners: [partner(), KEDAH, PERAK] });
      const states = await p.$$eval('#shop-state option', (o) => o.map((x) => x.value));
      check(states.includes('Perak') && !states.includes('Melaka') && states.slice(1).join() === states.slice(1).sort().join(), `${lang}: the filter has every state with a shop, partners' too (${states})`);
      await p.click('.shop-more > summary');
      await p.selectOption('#shop-state', 'Kedah'); await p.fill('#shop-search', 'Padang Serai');
      check(JSON.stringify(await names(p)) === '["Contoh Kedah"]' && (await p.textContent('#rakan-shops h2')) === (ms ? 'Kedai rakan dalam carian anda' : 'Partner shops in your search') && await p.isVisible('.rakan-note'), `${lang}: area and state find the partner's card, with the partner note`);
      check((await p.locator('#shop-list .shop-card').count()) === 1 && (await p.textContent('#shop-list .shop-meta')).startsWith('Padang Serai, Kedah'), `${lang}: and its place in the list`);
      if (width > 860) check(await p.locator('.leaflet-marker-icon.rakan-pin').count() === 1, 'and on the map');
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}: nothing sticks out at ${width}`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/search-${width}.png` });
      await p.selectOption('#shop-campus', '');
      check(JSON.stringify(await names(p)) === '["Contoh Kedah"]' && !/km/.test(await p.textContent('.rakan-card .shop-meta')), `${lang}: with no starting point the card gives no distance`);
      await p.fill('#shop-search', 'zzzz');
      check(!(await p.isVisible('#rakan-shops')), `${lang}: a search that finds no partner shows no section`);
      check(!errors.length, `${lang}: no errors (${errors})`);
      await ctx.close();
    }
    const many = Array.from({ length: 7 }, (_, i) => partner({ id: 'rk-m' + i, lat: 5.5 + i / 10, lon: 100.5, name: 'Ramai ' + i, place: 'Sungai Petani, Kedah' }));
    const { ctx, p } = await open(browser, { partners: many, delay: 1 });
    await p.waitForFunction(() => window.RakanCards && app.state.partners);
    await p.click('.shop-more > summary'); await p.selectOption('#shop-state', 'Kedah');
    check(JSON.stringify(await names(p)) === JSON.stringify([0, 1, 2, 3, 4].map((i) => 'Ramai ' + i)) && await p.locator('#shop-list .rakan-mark').count() === 7, `five cards at most, nearest first; the list has them all (${await names(p)})`);
    await p.selectOption('#shop-campus', '');
    const order = await names(p);
    await p.selectOption('#shop-campus', 'uptm'); await p.selectOption('#shop-campus', '');
    check(order.length === 5 && JSON.stringify(order) === JSON.stringify(await names(p)), 'with no starting point: five, in the same order all day');
    await ctx.close();
  },

  // One card for a shop with branches: the nearest, and the way to the others
  // (docs/specs/shop-branches.md).
  async branches(browser) {
    const branch = (o) => ({ id: 'br-1', shopId: null, lat: 3.1100, lon: 101.7374, place: 'Bandar Tun Razak, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00', phone: null, whatsapp: '60123456789', photos: [{ id: 'bp1', label: 'front' }], closedUntil: null, ...o });
    const NEAR = branch(), OPEN = branch({ id: 'br-2', lat: 2.99, lon: 101.79, place: 'Kajang, Selangor', hours: 'Mo-Su 08:00-23:00', phone: '60387654321', whatsapp: '60198765432' });
    const SHOP = partner({ lat: 3.16, lon: 101.76, phone: null, hours: 'Mo-Sa 10:00-19:00', branches: [OPEN, NEAR] });
    const MANY = partner({ id: 'rk-b2', name: 'Contoh Kedua', lat: 3.1500, lon: 101.7374, branches: [branch({ id: 'br-9', shopId: LISTED.id, lat: LISTED.lat, lon: LISTED.lon, photos: [] })] });
    const time = '2027-01-06T20:30:00+08:00'; // a Wednesday evening: only Kajang is open
    for (const [lang, width] of [['ms', 1280], ['en', 320]]) {
      const ms = lang === 'ms';
      const { ctx, p, errors, taps, asked } = await open(browser, { lang, width, time, partners: [SHOP], ...noMotion });
      const c = p.locator('.rakan-card'), meta = () => c.locator('.shop-meta').textContent();
      check(await c.count() === 1 && /^Bandar Tun Razak, Kuala Lumpur, /.test(await meta()), `${lang}: one card, for the nearest branch even when it is shut (${await meta()})`);
      check((await c.locator('.rakan-more').textContent()) === (ms ? '2 cawangan lain, Kajang buka sekarang' : '2 other branches, Kajang is open now'), `${lang}: closed, it says how many more there are and which is open (${await c.locator('.rakan-more').textContent()})`);
      check((await c.locator('.rakan-more').boundingBox()).height >= (width < 861 ? 44 : 32), `${lang}: that line is big enough to tap`);
      await c.locator('.rakan-more').click();
      check(await isOpen(c) && await p.evaluate(() => document.activeElement.classList.contains('rakan-branch')), `${lang}: it opens the card at the branches`);
      check(same(taps, ['br-1/tap/open']), `${lang}: a tap counts for this branch (${taps})`);
      const rows = await c.locator('.rakan-branch').allTextContents();
      check((await c.locator('.rakan-branches h4').textContent()) === (ms ? '2 cawangan lain' : '2 other branches') && rows.length === 2 && /Cheras.*km/.test(rows[0]) && /Kajang.*km/.test(rows[1]), `${lang}: the others, nearest first (${rows})`);
      check((ms ? /Tutup sekarang/ : /Closed now/).test(rows[0]) && (ms ? /Buka/ : /Open/).test(rows[1]), `${lang}: with open or not`);
      check((await c.locator('.rakan-branch').evaluateAll((b) => b.every((x) => x.getBoundingClientRect().height >= 44))), `${lang}: rows are big enough to tap`);
      const chat = () => c.locator('.rakan-acts a[href*="wa.me"]').getAttribute('href').then(decodeURIComponent);
      check((await chat()) === 'https://wa.me/60123456789?text=' + (ms ? 'Hai, saya jumpa kedai anda di SiswaSpecs. Saya mahu tanya tentang cawangan Bandar Tun Razak. ' : "Hi, I found your shop on SiswaSpecs. I'd like to ask about the Bandar Tun Razak branch. "), `${lang}: the message names the branch (${await chat()})`);
      check(await c.locator('.rakan-services li').count() === 4 && await c.locator('.rakan-offer').isVisible(), `${lang}: services, prices and the offer are the shop's`);
      const service = decodeURIComponent(await c.locator('.rakan-services li a').first().getAttribute('href'));
      check(/Bandar Tun Razak/.test(service), `${lang}: so does a message about a service (${service})`);
      if (process.env.SHOTS) await c.screenshot({ path: `${process.env.SHOTS}/branches-${width}.png` });
      // To another branch, with the keyboard.
      await c.locator('.rakan-branch').nth(1).focus(); await p.keyboard.press('Enter');
      check(/^Kajang, Selangor, /.test(await meta()) && await isOpen(c) && await c.count() === 1, `${lang}: a branch turns the whole card to it (${await meta()})`);
      check(/^https:\/\/wa\.me\/60198765432/.test(await chat()) && await c.locator('.rakan-acts a[href^="tel:"]').count() === 1 && /2\.99/.test(await c.locator('.rakan-acts a[href*="maps"]').getAttribute('href')), `${lang}: with its own numbers and place`);
      check((await p.textContent('#rakan-shops [role="status"].sr-only')) === (ms ? 'Kad ini kini untuk cawangan Kajang.' : 'This card is now for the Kajang branch.') && await p.evaluate(() => document.activeElement.matches('.rakan-card h3')), `${lang}: and says so to a screen reader`);
      check((await c.locator('.rakan-branch').allTextContents()).map((t) => /Bandar|Cheras/.test(t)).join() === 'true,true', `${lang}: the first one is in the list now`);
      await c.locator('.rakan-acts a[href*="maps"]').click();
      check(taps.includes('br-2/tap/directions'), `${lang}: taps count for the branch shown (${taps})`);
      check(asked.every((a) => a.startsWith('partners/rk-1/photo/bp1')), `${lang}: only a branch's own photos are asked for (${[...new Set(asked)]})`);
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}: nothing sticks out at ${width}`);
      const listed = await p.$$eval('#shop-list .shop-card', (e) => e.filter((x) => x.querySelector('.rakan-mark')).map((x) => x.dataset.id + ' ' + x.querySelector('.shop-meta').textContent.split(',')[0]));
      check(same(listed, ['br-1 Bandar Tun Razak', 'rk-1 Cheras', 'br-2 Kajang']), `${lang}: "Semua kedai" has a row for each (${listed})`);
      if (width > 860) check(await p.locator('.leaflet-marker-icon.rakan-pin').count() === 3, 'and the map a pin for each');
      await p.addScriptTag({ content: axeCore });
      const bad = await p.evaluate(async () => (await axe.run('#rakan-shops', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => v.id + ' ' + v.nodes[0].html));
      check(!bad.length, `${lang}: no accessibility problems (${bad})`);
      // Another starting point: the nearest again.
      await p.selectOption('#shop-campus', 'ukm');
      check(/^Kajang, /.test(await meta()), `${lang}: near another campus it is the branch there (${await meta()})`);
      await p.selectOption('#shop-campus', 'uptm');
      check(/^Bandar Tun Razak, /.test(await meta()), `${lang}: and back`);
      // A search in another area finds the branch there, not the whole shop.
      await p.click('.shop-more > summary'); await p.fill('#shop-search', 'kajang');
      check(/^Kajang, /.test(await meta()) && await p.locator('#shop-list .rakan-mark').count() === 1, `${lang}: a search finds the branch in that area (${await meta()})`);
      check(!errors.length, `${lang}: no errors (${errors})`);
      await ctx.close();
    }
    // Two shops, one with a branch that is on our list, and one without any.
    const { ctx, p, taps } = await open(browser, { partners: [MANY, SHOP, THIRD], time: '2027-01-06T12:00:00+08:00' });
    const cards = p.locator('.rakan-card');
    const seen = await p.$$eval('.rakan-card', (e) => e.map((x) => x.querySelector('h3').textContent + ' ' + (x.querySelector('.rakan-more')?.textContent || 'none')));
    check(seen.length === 3 && seen.filter((x) => /1 cawangan lain$/.test(x)).length === 1 && seen.filter((x) => /2 cawangan lain$/.test(x)).length === 1 && seen.filter((x) => /none$/.test(x)).length === 1, `open now, the line names no other branch; without branches there is no line (${seen})`);
    const own = p.locator('#shop-list .shop-card', { hasText: 'Contoh Kedua' });
    check(await own.count() === 2 && await p.locator(`#shop-list .shop-card[data-id="${LISTED.id}"]`).count() === 1, 'a branch that is on our list is not there twice');
    const second = cards.filter({ hasText: 'Contoh Kedua' });
    await second.locator('summary').click();
    if (!/Bandar Tun Razak/.test(await second.locator('.shop-meta').textContent())) await second.locator('.rakan-branch').click();
    await second.locator('.rakan-acts a[href*="maps"]').click();
    check(taps.includes(LISTED.id + '/tap/directions'), `and its taps count under that listing (${taps})`);
    await ctx.close();
  },

  // The link on a partner's own page: students near UPTM do not get this card.
  async own(browser) {
    for (const [lang, delay, width] of [['ms', 0, 1280], ['en', 1800, 320]]) {
      const ms = lang === 'ms';
      const { ctx, p, errors } = await open(browser, { lang, delay, width, at: '/rk-far', partners: [partner(), FAR] });
      await p.waitForFunction(() => document.querySelector('.rakan-card h3')?.textContent === 'Contoh Jauh');
      check(JSON.stringify(await names(p)) === '["Contoh Jauh"]' && (await p.textContent('#shop-list .shop-name')).startsWith('Contoh Jauh'), `${lang}: a link to one partner starts from that shop, with its card on top`);
      check(await p.inputValue('#shop-campus') === '' && (await p.textContent('#shop-origin-note')) === (ms ? 'Anda melihat dari lokasi Contoh Jauh. Pilih kampus untuk tukar.' : 'You are looking from where Contoh Jauh is. Pick a campus to change.'), `${lang}: and the page says so (${await p.textContent('#shop-origin-note')})`);
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}: nothing sticks out at ${width}`);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/own-${width}.png` });
      await p.selectOption('#shop-campus', 'uptm');
      check(JSON.stringify(await names(p)) === '["Kedai Komputer Contoh"]' && (await p.textContent('#shop-origin-note')) === '', `${lang}: a campus takes over again`);
      check(!errors.length, `${lang}: no errors (${errors})`);
      await ctx.close();
    }
    const { ctx, p } = await open(browser, { at: '/rk-gone%3Cb%3E' });
    check((await names(p)).length === 3 && await p.inputValue('#shop-campus') === 'uptm', 'a shop that is no longer a partner: the page as usual');
    await ctx.close();
    const slow = await open(browser, { at: '/rk-far', delay: 2500 });
    await slow.p.selectOption('#shop-campus', 'um');
    await slow.p.waitForFunction(() => window.RakanCards); await slow.p.waitForTimeout(300);
    check(await slow.p.inputValue('#shop-campus') === 'um', 'a campus chosen while waiting is kept');
    await slow.ctx.close();
  },

  async section(browser) {
    for (const lang of ['ms', 'en']) {
      const ms = lang === 'ms';
      const { ctx, p, errors, files } = await open(browser, { lang });
      check((await p.textContent('#rakan-shops h2')) === (ms ? 'Kedai rakan berdekatan UPTM' : 'Partner shops near UPTM'), `${lang}: the heading names the campus`);
      check(JSON.stringify(await names(p)) === JSON.stringify(['Kedai Komputer Contoh', THIRD.name, 'Asashi']), `${lang}: within 10 km, nearest first, names as text (${await names(p)})`);
      check(!(await p.evaluate(() => window.__x)), `${lang}: a name is never run as HTML`);
      const note = await p.textContent('.rakan-note');
      check(ms ? /percubaan percuma/.test(note) && !/yuran/.test(note) : /free trial/.test(note) && !/pay a fee/.test(note), `${lang}: the free trial is said (${note})`);
      check(await p.evaluate(() => !!(document.getElementById('rakan-shops').compareDocumentPosition(document.getElementById('shop-heading')) & 4)), `${lang}: the section is above the full list`);

      const c = p.locator('.rakan-card').first();
      await c.locator('summary').click();
      const text = await c.innerText();
      check(text.includes(ms ? 'Format dan pasang Windows' : 'Format and install Windows') && /RM50/.test(text) && text.split(ms ? 'Yang tiada harga ikut sebut harga.' : 'No price shown means by quote.').length === 2, `${lang}: services with starting prices, and the quote note once`);
      check(text.includes(ms ? 'Upah sahaja, tidak termasuk alat ganti. Harga daripada kedai, 24 Dis 2026.' : 'Labour only, parts not included. Prices from the shop, 24 Dec 2026.'), `${lang}: what the price covers and when it was given`);
      check(text.includes(ms ? 'Isnin hingga Sabtu, 10:00 pagi hingga 7:00 malam' : 'Monday to Saturday, 10:00 am to 7:00 pm'), `${lang}: hours in plain words`);
      check(text.includes(ms ? '10% diskaun upah servis' : '10% off labour') && text.includes(ms ? 'Tunjuk kod di kaunter bersama kad pelajar.' : 'Show the code at the counter with your student card.'), `${lang}: the offer and how to use it`);
      const links = await c.locator('a').evaluateAll((els) => els.map((a) => [a.textContent.trim(), a.href, a.target, a.rel, a.getAttribute('aria-label')]));
      check(links[0][0] === 'WhatsApp' && links[0][1].startsWith('https://wa.me/60123456789?text=') && /SiswaSpecs/.test(decodeURIComponent(links[0][1])) && /noopener/.test(links[0][3]) && links[0][4].includes('Kedai Komputer Contoh'), `${lang}: WhatsApp opens a chat that says where they found the shop (${links[0]})`);
      check(/destination=3\.13,101\.74$/.test(links[1][1]) && links[2][1] === 'tel:+60391234567', `${lang}: directions and call (${links.slice(1).map((l) => l[1])})`);
      const third = p.locator('.rakan-card').nth(1);
      await third.locator('summary').click();
      const t3 = await third.innerText();
      check(t3.includes(ms ? 'Harga ikut sebut harga.' : 'Prices are by quote.') && !/RM/.test(t3) && !(await third.locator('.rakan-photo, .rakan-code').count()) && !/null|undefined/.test(t3), `${lang}: old prices are not shown; no photo, offer or hours leaves no gap`);
      const t2 = await p.locator('.rakan-card').nth(2).innerText();
      check(t2.includes('Pemeriksaan percuma') && !(await p.locator('.rakan-card').nth(2).locator('a[href^="tel:"]').count()), `${lang}: an offer with no English shows the Malay one; no number, no call button`);

      // The full list keeps them, marked, once each, at the same distance.
      const list = await p.$$eval('#shop-list .shop-card', (els) => els.map((e) => ({ name: e.querySelector('.shop-name').textContent, meta: e.querySelector('.shop-meta').textContent, mark: (e.querySelector('.rakan-mark') || {}).textContent })));
      const marked = list.filter((x) => x.mark);
      check(marked.length === 4 && marked.every((x) => x.mark === (ms ? 'Rakan' : 'Partner')) && list.filter((x) => x.name.includes('Asashi')).length === 1, `${lang}: partners stay in the full list, marked, never twice (${marked.map((x) => x.name)})`);
      const km = list.map((x) => parseFloat(/([\d.]+) km/.exec(x.meta)[1]));
      check(km.every((x, i) => !i || x >= km[i - 1]), `${lang}: the full list is still nearest first`);
      check((await c.locator('.shop-meta').textContent()) === list.find((x) => x.name.includes('Komputer Contoh')).meta, `${lang}: card and list give the same place and distance`);
      check(errors.length === 0 && !(await p.evaluate(() => window.__csp)).length, `${lang}: no page errors or blocked styles (${errors.concat(await p.evaluate(() => window.__csp)).join('; ')})`);
      check(files.some((u) => /rakan-cards\.js/.test(u)), `${lang}: the card files load`);
      await ctx.close();
    }
  },
  // Partners without premises: at the campuses they go to, after the shops.
  async links(browser) {
    const ALL = { website: 'https://www.kedaicontoh.com.my/servis', facebook: 'kedaicontoh', instagram: 'kedai.contoh', threads: 'kedai.contoh', tiktok: 'kedaicontoh' };
    const LONG = 'https://perkhidmatan-baiki-komputer-riba-pelajar-contoh.com.my/servis/laptop/pelajar/uptm';
    const OUT = /kedaicontoh\.com|facebook\.com|instagram\.com|threads\.com|tiktok\.com|contoh\.com\.my/;
    for (const [lang, width, theme] of [['ms', 1280, 'light'], ['en', 880, 'dark'], ['ms', 768, 'light'], ['en', 390, 'dark'], ['ms', 320, 'light']]) {
      const ms = lang === 'ms', at = `${lang} ${width}`;
      const { ctx, p, taps, errors, files } = await open(browser, { lang, width, theme, partners: [partner({ links: ALL }), partner({ id: 'rk-b', lat: 3.14, name: 'Alamat Panjang', hours: null, links: { website: LONG } }), partner({ id: 'rk-c', lat: 3.15, name: 'Tiada Pautan', links: null }), partner({ id: 'rk-d', lat: 3.16, name: 'Tiada Apa', hours: null })], ...noMotion });
      await ctx.route(OUT, (r) => r.fulfill({ contentType: 'text/html', body: '' }));
      const card = (n) => p.locator('.rakan-card').nth(n);
      check(await card(0).locator('.sl a').count() === 5 && await card(0).locator('.sl a:visible').count() === 0, `${at}: a closed card shows no links`);
      for (const n of [0, 1, 2, 3]) await card(n).locator('summary').click();
      const line = await card(0).locator('.sl a').evaluateAll((e) => e.map((a) => [a.href, a.textContent, a.getAttribute('aria-label'), a.target, a.rel]));
      const app = (n) => (ms ? `${n} Kedai Komputer Contoh, dibuka dalam tab baharu` : `Kedai Komputer Contoh on ${n}, opens in a new tab`);
      const how = ['_blank', 'noopener noreferrer nofollow'];
      check(JSON.stringify(line) === JSON.stringify([
        [ALL.website, 'kedaicontoh.com.my/servis', ms ? 'kedaicontoh.com.my/servis. Laman web Kedai Komputer Contoh, dibuka dalam tab baharu' : 'kedaicontoh.com.my/servis. Website of Kedai Komputer Contoh, opens in a new tab', ...how],
        ['https://www.facebook.com/kedaicontoh', '', app('Facebook'), ...how], ['https://www.instagram.com/kedai.contoh', '', app('Instagram'), ...how],
        ['https://www.threads.com/@kedai.contoh', '', app('Threads'), ...how], ['https://www.tiktok.com/@kedaicontoh', '', app('TikTok'), ...how]]), `${at}: the address in words, the accounts as icons with names, each in a new tab (${JSON.stringify(line)})`);
      check(await card(1).locator('.sl a').count() === 1 && await card(1).locator('.rakan-hours').count() === 0, `${at}: links without hours are shown`);
      check(await card(2).locator('.sl').count() === 0 && await card(2).locator('.rakan-hours').count() === 1 && await card(3).locator('.sl, .rakan-when').count() === 0, `${at}: no links, no line, and no empty place for it`);
      const fit = await p.evaluate(() => {
        const box = (e) => e.getBoundingClientRect();
        return { over: document.documentElement.scrollWidth - innerWidth, out: [...document.querySelectorAll('.rakan-card .sl a')].filter((a) => { const b = box(a), c = box(a.closest('.rakan-services')); return b.right > c.right + 13 || b.left < c.left - 13; }).length,
          low: [...document.querySelectorAll('.rakan-card .sl a')].map((a) => Math.min(box(a).height, a.className === 'sl-app' ? box(a).width : 99)).sort((a, b) => a - b)[0],
          cut: (() => { const s = document.querySelectorAll('.rakan-card')[1].querySelector('.sl-web span'); return [s.scrollWidth > s.clientWidth, getComputedStyle(s).textOverflow]; })(),
          whole: (() => { const s = document.querySelector('.rakan-card .sl-web span'); return s.scrollWidth <= s.clientWidth; })(),
          lines: [...document.querySelectorAll('.rakan-card')].slice(0, 2).map((c) => box(c.querySelector('.sl-web')).height) };
      });
      check(fit.over <= 0 && fit.out === 0 && fit.low >= (width > 860 ? 36 : 44), `${at}: everything fits, and can be tapped (${JSON.stringify(fit)})`);
      check(fit.whole, `${at}: a normal address is not cut`);
      if (width < 500) check(fit.cut[0] && fit.cut[1] === 'ellipsis' && fit.lines[1] <= 46, `${at}: a long address ends in dots, on one line (${JSON.stringify(fit)})`);
      check(!files.some((u) => OUT.test(u)), `${at}: none of those sites is contacted before a tap`);
      await p.evaluate(axeCore);
      const bad = await p.evaluate(() => axe.run('#rakan-shops', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
      check(!bad.length && !errors.length && !(await p.evaluate(() => window.__csp.length)), `${at}: axe finds nothing, no errors, no CSP violations (${bad} ${errors})`);
      if (process.env.SHOTS) for (const n of [0, 1]) await card(n).screenshot({ path: `${process.env.SHOTS}/links-${lang}-${width}-${n}.png` });
      taps.length = 0;
      for (const [n, to] of [[0, ALL.website], [2, 'https://www.instagram.com/kedai.contoh']]) {
        const [pop] = await Promise.all([p.waitForEvent('popup'), card(0).locator('.sl a').nth(n).click()]);
        await pop.waitForLoadState(); check(pop.url() === to, `${at}: opens ${to}`); await pop.close();
      }
      await p.waitForTimeout(100);
      check(JSON.stringify(taps) === '["rk-1/tap/website","rk-1/tap/social"]' && await isOpen(card(0)), `${at}: taps are counted as website and as social media, no more than that (${taps})`);
      await ctx.close();
    }
    const { ctx, p } = await open(browser, { partners: [goes({ links: { tiktok: 'kedaicontoh' } })], ...noMotion });
    await p.locator('.rakan-card summary').click();
    check(await p.locator('.rakan-card .sl a').count() === 1, 'a partner without premises can have links too');
    await ctx.close();
  },

  async noshop(browser) {
    const now = await browser.newPage(); const today = await now.evaluate(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date())); await now.close();
    for (const [lang, width, theme] of [['ms', 1280, 'light'], ['en', 320, 'dark']]) {
      const ms = lang === 'ms';
      const { ctx, p, errors, taps } = await open(browser, { lang, width, theme, partners: [goes(), SECOND, partner()], ...noMotion });
      check(JSON.stringify(await names(p)) === '["Kedai Komputer Contoh","Asashi","Servis Contoh"]', `${lang}: shops first, nearest first, then the one without premises (${await names(p)})`);
      const c = p.locator('.rakan-card').nth(2);
      const tag = ms ? 'Tiada kedai fizikal' : 'No physical shop';
      check(await c.locator('.rakan-noshop').innerText() === tag && await p.locator('.rakan-noshop').count() === 1, `${lang}: only it has the label "${tag}"`);
      check(await c.locator('.shop-meta').innerText() === (ms ? 'Sekitar Cheras, Kuala Lumpur. Datang ke tempat pelajar atau jumpa di kampus.' : 'Around Cheras, Kuala Lumpur. Comes to you or meets on campus.'), `${lang}: the area and how, no distance (${await c.locator('.shop-meta').innerText()})`);
      check(JSON.stringify(await c.locator('.rakan-acts a').evaluateAll((e) => e.map((a) => a.textContent.trim()))) === JSON.stringify(['WhatsApp', ms ? 'Telefon' : 'Call']), `${lang}: no directions to a place that is not there`);
      await c.locator('summary').click();
      const text = (await c.innerText()).replace(/\s+/g, ' ');
      check(text.includes(ms ? 'Tunjuk kod dan kad pelajar semasa berjumpa.' : 'Show the code and your student card when you meet.') && !/kaunter|counter/.test(text), `${lang}: the code is shown when they meet`);
      check(text.includes(ms ? 'Sebelum serah laptop Jumpa di tempat awam seperti di kampus, salin fail penting dahulu, dan bayar selepas laptop siap.' : 'Before you hand over your laptop Meet in a public place such as your campus, copy your important files first, and pay after the laptop is ready.') && await p.locator('.rakan-safe').count() === 1, `${lang}: with the safety advice, on this card only`);
      check(!/null|undefined|NaN/.test(await p.locator('#rakan-shops').innerText()), `${lang}: no gaps`);
      check(!(await p.locator('#shop-list').innerText()).includes('Servis Contoh') && (width < 860 || await p.locator('.leaflet-marker-icon.rakan-pin').count() === 2), `${lang}: not among the shops by distance, nor on the map`);
      const look = await p.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll('#rakan-shops :is(a, button, summary)')].filter((e) => e.offsetParent && e.getBoundingClientRect().height < 44 && !e.closest('.rakan-thumbs')).length }));
      await p.evaluate(axeCore);
      const bad = await p.evaluate(() => axe.run('#rakan-shops', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
      check(!look.over && !look.small && !bad.length, `${lang}: fits at ${width}, 44px targets, axe finds nothing (${JSON.stringify(look)} ${bad})`);
      if (process.env.SHOTS) await c.screenshot({ path: `${process.env.SHOTS}/noshop-${width}.png` });

      // Somewhere else: only a campus it goes to.
      await p.selectOption('#shop-campus', 'ukm');
      check(JSON.stringify(await names(p)) === '["Servis Contoh"]', `${lang}: at another campus it goes to, its card alone`);
      await p.selectOption('#shop-campus', 'usm');
      check(!(await p.isVisible('#rakan-shops')), `${lang}: not at a campus it does not go to`);

      // A search finds it, in the list too, last and with the label.
      await p.click('.shop-more > summary'); await p.fill('#shop-search', 'Cheras');
      const row = p.locator('#shop-list .shop-card').last();
      check((await names(p)).includes('Servis Contoh') && await row.locator('.rakan-noshop').innerText() === tag && await row.locator('.shop-meta').innerText() === (ms ? 'Sekitar Cheras, Kuala Lumpur' : 'Around Cheras, Kuala Lumpur'), `${lang}: a search finds its card and a labelled row, last (${await names(p)}, ${JSON.stringify(await row.innerText())})`);
      const links = await row.locator('a').evaluateAll((e) => e.map((a) => [a.textContent.trim(), a.href, a.rel]));
      check(links.length === 2 && links[0][0] === 'WhatsApp' && links[0][1].startsWith('https://wa.me/60123456789?text=') && /noopener/.test(links[0][2]) && links[1][1] === 'tel:+60391234567', `${lang}: the row has WhatsApp instead of directions (${links})`);
      if (process.env.SHOTS) await row.screenshot({ path: `${process.env.SHOTS}/noshop-row-${width}.png` });
      const [pop] = await Promise.all([p.waitForEvent('popup', { timeout: 6000 }), row.locator('a').first().click()]);
      await pop.close(); await p.waitForTimeout(100);
      check(taps.includes('rk-n/tap/whatsapp'), `${lang}: its taps are counted (${taps})`);
      await p.selectOption('#shop-campus', '');
      check((await names(p)).includes('Servis Contoh') && !errors.length, `${lang}: with no starting point as well, no errors (${errors})`);
      await ctx.close();
    }

    // Found by its name or by a state that has nothing else.
    const perlis = await open(browser, { partners: [goes({ place: 'Kangar, Perlis', closedUntil: today })] });
    await perlis.p.click('.shop-more > summary');
    await perlis.p.selectOption('#shop-state', 'Perlis');
    check(JSON.stringify(await names(perlis.p)) === '["Servis Contoh"]' && await perlis.p.locator('#shop-list .shop-card').count() === 1, 'its state is in the filter');
    check(await perlis.p.locator('.rakan-closed').innerText() === 'Tiada servis hari ini', 'closed today reads "no service today"');
    await perlis.ctx.close();

    // From the student's own position: a campus it goes to within 10 km.
    for (const [lat, lon, sees] of [[3.13, 101.74, true], [5.35, 100.3, false]]) {
      const { ctx, p } = await open(browser, { partners: [goes()], ctxOpts: { geolocation: { latitude: lat, longitude: lon }, permissions: ['geolocation'] } });
      await p.selectOption('#shop-campus', ''); await p.click('#btn-locate');
      await p.waitForFunction(() => app.state.userPos);
      await p.waitForTimeout(100);
      check(await p.isVisible('#rakan-shops') === sees, `own position: ${sees ? 'shown near' : 'not far from'} its campuses`);
      await ctx.close();
    }

    // Several take turns, a new order each day.
    const three = await open(browser, { partners: ['a', 'b', 'c'].map((x) => goes({ id: 'rk-' + x, name: 'Servis ' + x })) });
    const orders = await three.p.evaluate(() => { const real = Date.now; const out = []; for (let d = 0; d < 6; d += 1) { Date.now = () => real() + d * 864e5; for (let i = 0; i < 2; i += 1) { app.renderShops(); out.push([...document.querySelectorAll('.rakan-card h3')].map((e) => e.textContent.slice(-1)).join('')); } } Date.now = real; return out; });
    check(new Set(orders).size > 1 && orders.every((o, i) => o.length === 3 && (i % 2 === 0 || o === orders[i - 1])), `several take turns by day, the same all day (${orders})`);
    await three.ctx.close();

    // The link on its own page: from the first campus it goes to.
    for (const delay of [0, 1800]) {
      const { ctx, p } = await open(browser, { delay, at: '/rk-n', partners: [partner(), goes({ reach: { ways: ['campus'], campuses: ['ukm', 'uptm'] } })] });
      await p.waitForFunction(() => document.querySelector('.rakan-card h3')?.textContent === 'Servis Contoh').catch(() => {});
      check(await p.inputValue('#shop-campus') === 'ukm' && JSON.stringify(await names(p)) === '["Servis Contoh"]' && (await p.textContent('#shop-origin-note')) === '', `a link to it opens the first campus it goes to (${delay}, ${await p.inputValue('#shop-campus')})`);
      await ctx.close();
    }
  },

  async closed(browser) {
    const now = await browser.newPage(); const today = await now.evaluate(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date())); await now.close();
    const later = new Date(Date.parse(today) + 5 * 864e5).toISOString().slice(0, 10);
    for (const lang of ['ms', 'en']) {
      const ms = lang === 'ms';
      const { ctx, p } = await open(browser, { lang, width: 320, partners: [partner({ closedUntil: today }), { ...THIRD, closedUntil: later }, { ...SECOND, closedUntil: null }], ...noMotion });
      const said = await p.locator('.rakan-card').evaluateAll((els) => els.map((e) => e.querySelector('.rakan-closed')?.textContent.trim() || null));
      const [y, m, d] = later.split('-').map(Number);
      const day = `${d} ${new Intl.DateTimeFormat(ms ? 'ms-MY' : 'en-GB', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d))}`;
      check(JSON.stringify(said) === JSON.stringify([ms ? 'Tutup hari ini' : 'Closed today', (ms ? 'Tutup hingga ' : 'Closed until ') + day, null]), `${lang}: a closed shop says until when, an open one says nothing (${JSON.stringify(said)})`);
      check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}: and it fits at 320px`);
      await ctx.close();
    }
  },

  async where(browser) {
    const { ctx, p } = await open(browser, { ctxOpts: { geolocation: { latitude: 3.13, longitude: 101.74 }, permissions: ['geolocation'] } });
    const shown = () => p.isVisible('#rakan-shops');
    await p.selectOption('#shop-campus', 'usm');
    check(!(await shown()), 'no partner within 10 km: no section');
    await p.selectOption('#shop-campus', '');
    check(!(await shown()), 'no starting point: no section');
    await p.click('#btn-locate');
    await p.waitForFunction(() => /anda$/.test(document.querySelector('#rakan-shops h2')?.textContent || ''));
    check(await shown() && (await names(p)).length === 3, 'own position works the same');
    await p.selectOption('#shop-campus', 'uptm');
    await p.locator('.rakan-card').nth(2).locator('summary').click();
    await p.click('.shop-more > summary'); await p.fill('#shop-search', 'a');
    check((await p.textContent('#rakan-shops h2')) === 'Kedai rakan dalam carian anda', 'a search shows the partners it found');
    await p.fill('#shop-search', '');
    check(await shown() && await isOpen(p.locator('.rakan-card').nth(2)), 'clearing the search brings the cards back as they were');
    await p.selectOption('#shop-state', 'Kuala Lumpur');
    check((await p.locator('#shop-list').innerText()).includes('Kedai Komputer Contoh'), 'a partner new to the list is found under its state');
    await ctx.close();
    const paid = await open(browser, { feePaid: true, lang: 'ms' });
    check(/membayar yuran/.test(await paid.p.textContent('.rakan-note')) && /tidak mengubah susunan/.test(await paid.p.textContent('.rakan-note')), 'once a shop pays, the note says so');
    await paid.ctx.close();
  },
  async plain(browser) {
    for (const [what, opts] of [['none yet', { partners: [] }], ['not set up', { api: 503 }], ['odd answer', { partners: [{ id: 'x' }, null] }]]) {
      const { ctx, p, errors, files } = await open(browser, what === 'odd answer' ? { ...opts, delay: 1 } : opts);
      await p.waitForTimeout(300);
      check(!(await p.isVisible('#rakan-shops')) && (await p.$$('#shop-list .shop-card')).length === 60 && !(await p.$('.rakan-mark')) && errors.length === 0, `${what}: the plain list, nothing else (${errors})`);
      check(!files.some((u) => /rakan-cards|shop-links/.test(u)), `${what}: the card files are not downloaded`);
      await ctx.close();
    }
    const slow = await open(browser, { delay: 3000 });
    check(!(await slow.p.$('.rakan-card')), 'a slow answer does not hold up the list');
    await slow.p.waitForSelector('.rakan-card');
    check((await names(slow.p)).length === 3, 'the partners appear when it comes');
    await slow.ctx.close();
    const home = await browser.newContext(); const asked = [];
    await home.route(/railway\.app|cloudflareinsights/, (r) => { asked.push(r.request().url()); r.abort(); });
    const p = await home.newPage(); await p.goto(SITE + '/index.html#/dashboard'); await p.waitForTimeout(600);
    check(!asked.some((u) => /partners/.test(u)), 'Utama does not ask for partners');
    await home.close();
  },
  async card(browser) {
    const { ctx, p, taps } = await open(browser, { ctxOpts: { permissions: ['clipboard-read', 'clipboard-write'] } });
    const c = p.locator('.rakan-card').first();
    check(await p.locator('.rakan-card').count() === 3 && await p.locator('.rakan-card details[open]').count() === 0 && taps.length === 0, `every card starts closed, on computers too (${taps})`);
    await c.locator('summary').focus(); await p.keyboard.press('Enter');
    check(await isOpen(c), 'Enter opens it');
    await p.keyboard.press('Enter');
    check(!(await isOpen(c)), 'and closes it');
    const row = () => c.locator('.rakan-acts').boundingBox();
    const closed = await row(); const wide = (await c.boundingBox()).width;
    await c.locator('summary').click(); await p.waitForTimeout(500);
    const opened = await row();
    check(Math.abs(closed.x - opened.x) < 1 && Math.abs(closed.y - opened.y) < 1 && Math.abs((await c.boundingBox()).width - wide) < 1, `opening moves no button and keeps the width (${closed.y} ${opened.y})`);
    check(!(await c.locator('.rakan-line').isVisible()) && await c.locator('.rakan-offer').isVisible(), 'open: the offer is said once');
    await c.locator('summary').click(); await c.locator('summary').click(); await p.waitForTimeout(100);
    check(JSON.stringify(taps) === '["rk-1/tap/open"]', `opening is counted once (${taps})`);

    const code = c.locator('.rakan-code');
    check(/Lihat kod/.test(await code.getAttribute('aria-label')) && !(await c.locator('.rakan-code').innerText()).includes('UPTM10'), 'the code starts covered, for eyes and screen readers');
    await code.click(); await p.waitForTimeout(700);
    check(/UPTM10/.test(await code.getAttribute('aria-label')) && taps.includes('rk-1/tap/code'), 'one tap shows it and is counted');
    await code.click();
    check(await p.evaluate(() => navigator.clipboard.readText()) === 'UPTM10' && /Kod disalin\./.test(await c.locator('.rakan-offer [role=status]').textContent()), 'the next tap copies it and says so');
    await p.selectOption('#shop-campus', 'um'); await p.selectOption('#shop-campus', 'uptm');
    check(/UPTM10/.test(await p.locator('.rakan-card').first().locator('.rakan-code').getAttribute('aria-label')), 'a shown code stays shown');
    await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
    await p.locator('.rakan-card').first().locator('.rakan-code').click();
    await p.waitForFunction(() => /Tunjuk sahaja/.test(document.querySelector('.rakan-offer [role=status]').textContent));
    check(true, 'if copying fails it says to show the code');

    const [pop] = await Promise.all([p.waitForEvent('popup'), p.locator('.rakan-card').nth(2).locator('a').first().click()]);
    await pop.close(); await p.waitForTimeout(100);
    check(taps.includes(`${LISTED.id}/tap/whatsapp`), `a shop from our list is counted under its list id (${taps})`);
    await p.locator('.rakan-badge').first().click();
    check(await p.evaluate(() => document.activeElement.classList.contains('rakan-note')) && /explore\/shops/.test(p.url()), 'the badge goes to the note and stays on the page');
    await ctx.close();
  },
  // docs/specs/partner-card.md
  async services(browser) {
    const ALL = ['windows', 'ssd', 'ram', 'battery', 'screen', 'keyboard', 'cleaning', 'data', 'used-check', 'software'];
    const none = partner({ id: 'rk-a', name: 'Kedai A', offer: null, photos: photos(1), services: ALL.map((key) => ({ key, priceRm: null })), pricesOn: null });
    const some = partner({ id: 'rk-b', lat: 3.131, name: 'Kedai B', services: ALL.map((key, i) => ({ key, priceRm: [50, 40, null, 80, null, null, 60, null, 30, null][i] })) });
    const every = partner({ id: 'rk-c', lat: 3.132, name: 'Kedai C', whatsapp: null, services: [{ key: 'ssd', priceRm: 40 }] });
    for (const [lang, width] of [['ms', 1280], ['en', 320]]) {
      const ms = lang === 'ms';
      const { ctx, p, taps, errors } = await open(browser, { lang, width, partners: [none, some, every], ...noMotion });
      const card = (i) => p.locator('.rakan-card').nth(i);
      const pill = () => p.locator('.rakan-card summary').evaluateAll((e) => e.map((x) => [x.innerText.trim(), x.getAttribute('aria-label')]));
      const want = ms ? ['10 servis', '10 servis, dari RM30', '1 servis, dari RM40'] : ['10 services', '10 services, from RM30', '1 service, from RM40'];
      const got = await pill();
      check(JSON.stringify(got.map((x) => x[0])) === JSON.stringify(want) && got.every((x, i) => x[1] === `${want[i]}, Kedai ${'ABC'[i]}`), `${lang}: the button says how many services and the lowest price (${JSON.stringify(got)})`);
      for (const i of [0, 1, 2]) await card(i).locator('summary').click();
      const rows = (i) => card(i).locator('.rakan-services li').evaluateAll((e) => e.map((x) => x.innerText.trim().replace(/\s+/g, ' ')));
      const a = await rows(0), b = await rows(1);
      check(a.length === 10 && !/RM\d|sebut|quote/i.test(a.join()) && (await card(0).innerText()).split(ms ? 'ikut sebut harga' : 'by quote').length === 2, `${lang}: no prices: the quote note is said once (${a.slice(0, 3)})`);
      check(JSON.stringify(b.slice(0, 5).map((x) => /RM\d+$/.exec(x)?.[0])) === '["RM50","RM40","RM80","RM60","RM30"]' && !/RM/.test(b.slice(5).join()), `${lang}: some prices: those first, in the shop's order (${b})`);
      check(!/sebut harga|quote/i.test(await card(2).innerText()) && !(await card(2).locator('.rakan-services a').count()) && !/WhatsApp/.test(await card(2).innerText()), `${lang}: all priced and no WhatsApp: no quote note, nothing to tap`);
      check(await card(1).locator('.rakan-services li svg').count() >= 10, `${lang}: every service has an icon`);
      const link = card(0).locator('.rakan-services a').nth(3);
      const [href, rel, name] = await link.evaluate((e) => [e.href, e.rel, e.getAttribute('aria-label')]);
      const says = decodeURIComponent(href.split('?text=')[1] || '');
      check(href.startsWith('https://wa.me/60123456789?text=') && /noopener/.test(rel) && says === (ms ? 'Hai, saya pelajar. Saya jumpa kedai anda di SiswaSpecs. Saya ingin bertanya tentang tukar bateri. Model laptop saya: ' : "Hi, I'm a student. I found your shop on SiswaSpecs. I'd like to ask about: replace battery. My laptop model: "), `${lang}: a service opens WhatsApp with it in the message (${says})`);
      check(name === (ms ? 'Tukar bateri. Tanya Kedai A di WhatsApp' : 'Replace battery. Ask Kedai A on WhatsApp') && (await card(1).locator('.rakan-services a').first().getAttribute('aria-label')).includes('RM50'), `${lang}: and says so to screen readers, with the price (${name})`);
      taps.length = 0;
      const [pop] = await Promise.all([p.waitForEvent('popup'), link.click()]); await pop.close(); await p.waitForTimeout(100);
      check(JSON.stringify(taps) === '["rk-a/tap/whatsapp"]', `${lang}: counted once, as a WhatsApp tap (${taps})`);
      const cols = await card(0).locator('.rakan-services li').evaluateAll((e) => new Set(e.map((x) => Math.round(x.getBoundingClientRect().left))).size);
      // The photo controls: beside the button where there is room, never over the other buttons or off the photo.
      for (const w of width === 320 ? [320, 360, 390] : [761, 941, 1280]) {
        await p.setViewportSize({ width: w, height: 900 });
        const at = await p.locator('.rakan-card').evaluateAll((e) => e.slice(0, 2).map((x) => {
          const box = (s) => [...x.querySelectorAll(s)].find((n) => n.checkVisibility()).getBoundingClientRect();
          const pics = box('.rakan-pics'), pill = box('summary'), acts = box('.rakan-acts'), photo = box('.rakan-photo');
          const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
          return { line: pics.top < pill.bottom - 1, clear: !hit(pics, pill) && !hit(pics, acts), on: pics.bottom <= photo.bottom + 1 && pics.right <= photo.right + 1 };
        }));
        check(at.every((x) => x.clear && x.on) && at[0].line && (at[1].line || w < 380), `${lang}: photo controls have their place at ${w} (${JSON.stringify(at)})`);
      }
      // With the longest wording, the button keeps clear of WhatsApp, closed and open.
      await card(1).locator('summary .pill-more > span').evaluate((e) => { e.textContent = '10 services, from RM1200'; });
      for (const w of width === 320 ? [320, 390] : [761, 800, 860, 861, 941]) {
        await p.setViewportSize({ width: w, height: 900 });
        for (const state of ['open', 'closed']) {
          if (await isOpen(card(1)) !== (state === 'open')) await card(1).locator('summary').click();
          const gap = await card(1).evaluate((e) => { const a = e.querySelector('summary').getBoundingClientRect(), b = e.querySelector('.rakan-acts a').getBoundingClientRect(); return Math.round(Math.max(b.left - a.right, a.top - b.bottom)); });
          check(gap >= 8, `${lang} ${w} ${state}: room between the button and WhatsApp (${gap}px)`);
        }
      }
      await p.setViewportSize({ width, height: 900 });
      check(cols === 2 && !errors.length && !(await p.evaluate(() => window.__csp)).length, `${lang}: two columns at ${width}, no errors (${cols} ${errors})`);
      await ctx.close();
    }
  },
  async now(browser) {
    const shops3 = () => [partner({ hours: 'Mo-Su 10:00-21:30' }), partner({ id: 'rk-2', lat: 3.131, hours: null }), partner({ id: 'rk-3', lat: 3.132, hours: 'Mo-Su 10:00-21:30', closedUntil: '2026-12-30' }), goes({ hours: 'Mo-Su 10:00-21:30' })];
    for (const [lang, width] of [['ms', 1280], ['en', 320]]) {
      const ms = lang === 'ms';
      const { ctx, p } = await open(browser, { lang, width, partners: shops3(), time: '2026-12-28T21:28:30+08:00', ...noMotion });
      const said = () => p.locator('.rakan-card').evaluateAll((e) => e.map((x) => x.querySelector('.rakan-now')?.innerText.trim() || null));
      const first = await said();
      check(JSON.stringify(first) === JSON.stringify(ms ? ['Buka sekarang, tutup 9:30 malam', null, null, 'Ada servis sekarang, hingga 9:30 malam'] : ['Open now, closes 9:30 pm', null, null, 'Available now, until 9:30 pm']), `${lang}: open now, on the closed card; nothing without hours or when shut for days (${JSON.stringify(first)})`);
      await p.clock.runFor(120000);
      const next = await said();
      check(next[0] === (ms ? 'Tutup sekarang, buka esok 10:00 pagi' : 'Closed now, opens tomorrow 10:00 am') && next[1] === null, `${lang}: it changes while the page stays open (${JSON.stringify(next)})`);
      check(await p.locator('.rakan-now.is-shut').count() === 2 && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}: marked by shape as well as words, and fits at ${width}`);
      await ctx.close();
    }
  },
  async photos(browser) {
    const { ctx, p, asked } = await open(browser, { width: 390, height: 844 });
    const c = p.locator('.rakan-card').first();
    check(!(await isOpen(c)), 'phones: all start closed');
    check((await c.locator('.rakan-photo').innerText()) === '5 foto' && asked.every((u) => /size=card/.test(u)), `the cover says how many; no large photo yet (${asked.length})`);
    await c.locator('.rakan-photo').click();
    const d = p.locator('dialog.rakan-view');
    const said = () => d.locator('[aria-live]').textContent();
    check(await d.isVisible() && (await said()) === 'Depan kedai, foto 1 daripada 5' && asked.some((u) => /ph0\?size=full/.test(u)) && !asked.some((u) => /ph3\?size=full/.test(u)), `the cover opens the large photo (${await said()})`);
    await p.keyboard.press('ArrowRight'); check((await said()) === 'Kaunter, foto 2 daripada 5', 'right arrow key');
    await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); check((await said()) === 'Alat ganti, foto 5 daripada 5', 'goes round');
    await d.locator('.rakan-thumbs button').nth(2).click(); check((await said()) === 'Ruang servis, foto 3 daripada 5' && await d.locator('.rakan-thumbs button').nth(2).getAttribute('aria-current') === 'true', 'a small photo goes straight to it');
    const box = await d.locator('.rakan-stage').boundingBox();
    await p.mouse.move(box.x + 250, box.y + 60); await p.mouse.down(); await p.mouse.move(box.x + 100, box.y + 60); await p.mouse.up();
    check((await said()) === 'Laptop dijual, foto 4 daripada 5', `swipe (${await said()})`);
    check(await d.locator('.rakan-stage img').last().evaluate((i) => getComputedStyle(i).objectFit) === 'contain', 'the whole photo, never cropped');
    await p.keyboard.press('Escape');
    check(!(await d.isVisible()) && await p.evaluate(() => document.activeElement.classList.contains('rakan-photo')), 'Escape closes it and focus goes back');
    await c.locator('summary').click();
    check(await c.locator('.rakan-photo').evaluate((e) => e.tabIndex < 0) && await c.locator('.rakan-see').innerText() === '5 foto' && !(await c.locator('.rakan-thumbs').isVisible()), 'open: the cover is a background, one button takes over on phones');
    await c.locator('.rakan-see').click(); check((await said()) === 'Depan kedai, foto 1 daripada 5', 'it opens the first photo');
    await p.keyboard.press('Escape'); check(await p.evaluate(() => document.activeElement.classList.contains('rakan-see')), 'and gets the focus back');
    await p.setViewportSize({ width: 1280, height: 900 });
    check(!(await c.locator('.rakan-see').isVisible()) && await c.locator('.rakan-thumbs button').count() === 5, 'computers: small photos instead');
    await c.locator('.rakan-thumbs button').nth(1).click(); check((await said()) === 'Kaunter, foto 2 daripada 5', 'a small photo on the card opens it');
    await d.locator('.rakan-close').click();
    const one = p.locator('.rakan-card').nth(2);
    await one.locator('.rakan-photo').click();
    check((await said()) === 'Depan kedai' && !(await d.locator('.rakan-prev').isVisible()) && !(await d.locator('.rakan-thumbs').isVisible()), 'one photo: no arrows or small photos');
    await p.keyboard.press('Escape'); await one.locator('summary').click();
    check(await one.locator('.rakan-see').innerText() === 'Lihat foto', 'one photo: the open card has a button for it, on computers too');
    await one.locator('.rakan-see').click(); check((await said()) === 'Depan kedai', 'which opens it');
    await ctx.close();
    const bad = await open(browser, { photo: 404 });
    await bad.p.waitForFunction(() => !document.querySelector('.rakan-photo'));
    check(!(await bad.p.$('.rakan-card.has-photo')) && !(await bad.p.$('.rakan-card :is(.rakan-thumbs, .rakan-see)')), 'photos that fail leave the plain card, no empty box');
    await bad.ctx.close();
  },
  async motion(browser) {
    const { ctx, p } = await open(browser, noMotion);
    const c = p.locator('.rakan-card').first();
    await c.locator('summary').click(); await c.locator('.rakan-code').click(); await c.locator('summary').click(); await c.locator('summary').click();
    const moves = await p.evaluate(() => document.getAnimations().filter((a) => a.effect.target.closest('#rakan-shops') && a.effect.getComputedTiming().duration > 0).map((a) => (a.animationName || a.transitionProperty) + ' ' + a.effect.target.className + ' ' + a.effect.getComputedTiming().duration));
    check(!moves.length, `reduced motion: nothing moves (${moves})`);
    await ctx.close();
  },
};
for (const [lang, width, theme] of [['ms', 1280, 'light'], ['ms', 1280, 'dark'], ['en', 800, 'light'], ['ms', 390, 'dark'], ['en', 390, 'light'], ['en', 320, 'light'], ['ms', 320, 'light']]) {
  parts[`look ${lang} ${width} ${theme}`] = async (browser) => {
    const at = `${lang} ${width} ${theme}`;
    const { ctx, p } = await open(browser, { lang, width, theme, height: 1000, ...{ ctxOpts: { reducedMotion: 'reduce' } } });
    for (const state of ['closed', 'open']) {
      for (const d of await p.locator('.rakan-card details').all()) if ((await d.evaluate((x) => x.open)) !== (state === 'open')) await d.locator('summary').click();
      await p.waitForTimeout(150);
      const r = await p.evaluate(() => {
        const box = (e) => e.getBoundingClientRect();
        const vis = [...document.querySelectorAll('#rakan-shops :is(a, button, summary)')].filter((e) => e.checkVisibility() && getComputedStyle(e).pointerEvents !== 'none');
        const hit = (a, b) => { const x = box(a), y = box(b); return !a.contains(b) && !b.contains(a) && Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1; };
        return {
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          small: vis.filter((e) => box(e).height < 43.5).map((e) => e.className || e.textContent),
          clash: vis.flatMap((a, i) => vis.slice(i + 1).filter((b) => hit(a, b)).map((b) => (a.className || a.tagName) + ' / ' + (b.className || b.tagName))),
          wrapped: [...document.querySelectorAll('#rakan-shops :is(.rakan-acts a, .rakan-badge b, .pill-more)')].filter((e) => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].filter((q) => q.width > 2 && q.height > 12).map((q) => Math.round(q.bottom / 12))).size > 1 && box(e).height > 50; }).map((e) => e.textContent),
          outside: vis.filter((e) => { const k = box(e.closest('.rakan-card')); return box(e).right > k.right + 1 || box(e).left < k.left - 1; }).map((e) => e.className) };
      });
      check(r.over <= 0 && !r.small.length && !r.clash.length && !r.wrapped.length && !r.outside.length, `${at} ${state}: fits, 44px targets, nothing overlaps (${JSON.stringify(r)})`);
      await p.evaluate(axeCore);
      const bad = await p.evaluate(() => axe.run('#rakan-shops', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((x) => x.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
      check(!bad.length, `${at} ${state}: axe finds nothing (${bad.join('; ')})`);
      if (process.env.SHOTS) await p.locator('#rakan-shops').screenshot({ path: `${process.env.SHOTS}/kad-${lang}-${width}-${theme}-${state}.png` });
    }
    // White words on the darkened white photo: at least 4.5 to 1, also for a long name.
    const c = p.locator('.rakan-card.has-photo').first();
    await c.locator('h3').evaluate((e) => { e.textContent = 'Kedai Komputer Dengan Nama Yang Sangat Panjang Sekali '.repeat(2); });
    let worst = 99;
    for (const sel of ['h3', '.shop-meta', '.rakan-now', '.rakan-see']) {
      if (!(await c.locator(sel).isVisible())) continue;
      const words = c.locator(sel);
      await words.evaluate((e) => e.scrollIntoView({ block: 'center' })); // clear of the fixed header
      await words.evaluate((e) => { for (const x of [e, ...e.querySelectorAll('*')]) { x.style.setProperty('color', 'transparent', 'important'); x.style.setProperty('text-decoration-color', 'transparent', 'important'); if (x.tagName === 'I') x.style.visibility = 'hidden'; } }); // only what is behind the words
      const png = (await words.screenshot()).toString('base64');
      worst = Math.min(worst, await p.evaluate(async (b64) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const k = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d');
        k.drawImage(img, 0, 0); const d = k.getImageData(0, 0, img.width, img.height).data;
        let top = 0;
        for (let n = 0; n < d.length; n += 4) { const [r, g, b] = [d[n], d[n + 1], d[n + 2]].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); top = Math.max(top, 0.2126 * r + 0.7152 * g + 0.0722 * b); }
        return 1.0 / (top + 0.05);
      }, png));
    }
    check(worst >= 4.5, `${at}: white words on a white photo are readable (${worst.toFixed(1)} to 1)`);
    await ctx.close();
  };
}

(async () => {
  const browser = await chromium.launch();
  const wanted = Object.entries(parts).filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY));
  await Promise.all([0, 1, 2].map(async () => {
    for (let next; (next = wanted.shift());) await next[1](browser).catch((e) => check(false, `${next[0]} stopped: ${e.message.split('\n')[0]}`));
  }));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
