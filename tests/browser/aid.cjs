// The laptop aid page, "Bantuan Laptop" at #/bantuan (docs/specs/laptop-aid.md):
// the map of home states with the mascot, and the aid. The API is faked with
// the public fields of the real one (aid_api.py, GET /api/aid).
// ONLY=<part> runs one part, SHOTS=<folder> keeps pictures.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] }), 'utf8');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const { ONLY, SHOTS } = process.env;
const DICT = { ms: JSON.parse(fs.readFileSync(path.join(__dirname, '../../i18n/ms.json'), 'utf8')), en: JSON.parse(fs.readFileSync(path.join(__dirname, '../../i18n/en.json'), 'utf8')) };
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const NOW = '2027-01-01T04:30:00Z'; // 12:30 in Malaysia
const XSS = '<img src=x onerror=window.__pwned=1>';
const ID = (n) => 'aid-' + String(n).padStart(12, '0');
const one = (n, place, name, more) => ({
  id: ID(n), place, uni: '', name: { ms: name, en: name + ' (EN)' }, giver: 'Yayasan Contoh', gives: 'voucher', amount: 3000, who: ['b40'], note: { ms: '', en: '' },
  opens: '2026-12-20', closes: '2027-01-20', url: `https://www.contoh.gov.my/laptop/${n}`, checked: '2027-01-01', linkBad: false, ...more,
});
const LIST = () => [
  one(1, 'Johor', 'Laptop Johor', { closes: null, gives: 'money', amount: 2500, who: ['native', 'muslim', 'left3'], note: { ms: 'Bawa surat tawaran semasa temu duga.', en: 'Bring your offer letter to the interview.' } }),
  one(2, 'Sarawak', 'Komputer Riba Sarawak', { closes: '2027-01-05', who: ['native', 'b40m40', 'year1'] }),
  one(3, 'all', 'Baucar Laptop Siswa', { closes: '2027-01-17', amount: 1500 }),
  one(4, 'Kedah', 'Skim Laptop Kedah', { closes: '2027-01-23', gives: 'laptop', amount: null, checked: '2026-12-15', url: 'https://yayasan-contoh.org.my/skim' }),
  one(5, 'Selangor', 'Laptop Selangor', { opens: '2027-01-14', closes: '2027-02-14', gives: 'laptop', amount: null }),
  one(6, 'uni', 'Dana Laptop Pelajar', { uni: 'Universiti Contoh', opens: '2027-02-04', closes: '2027-03-04', url: 'https://hep.contoh.edu.my' }),
  one(7, 'Kelantan', 'Laptop Kelantan', { opens: '2026-06-03', closes: '2026-07-02' }),
  one(8, 'Terengganu', 'Laptop Terengganu', { opens: null, closes: '2026-09-23' }),
];
const STATES = ['Perlis', 'Kedah', 'Pulau Pinang', 'Perak', 'Kelantan', 'Terengganu', 'Pahang', 'Selangor', 'Kuala Lumpur', 'Putrajaya', 'Negeri Sembilan', 'Melaka', 'Johor', 'Sarawak', 'Sabah', 'Labuan'];

// o: width, height, lang, theme, calm, touch, zone, now, list, home, url, errorsOk.
async function open(browser, o = {}) {
  const ctx = await browser.newContext({
    viewport: { width: o.width || 1280, height: o.height || 900 }, colorScheme: o.theme || 'light', reducedMotion: o.calm ? 'reduce' : 'no-preference',
    timezoneId: o.zone || 'Asia/Kuala_Lumpur', ...(o.touch ? { hasTouch: true, isMobile: true } : {}),
  });
  const api = { list: o.list || LIST(), status: 200, reads: 0, posts: [], urls: [], postStatus: 204, hold: null };
  ctx.on('request', (r) => api.urls.push(r.url() + ' ' + (r.postData() || '') + ' ' + (r.headers().referer || '')));
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await ctx.route(/^https:\/\/([\w-]+\.)*contoh\.(gov|edu)\.my|yayasan-contoh\.org\.my|wa\.me/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'page' }));
  await serveFixtureApi(ctx);
  await ctx.route(/railway\.app\/api\/aid/, async (r) => {
    const headers = { 'access-control-allow-origin': '*' };
    if (r.request().method() === 'POST') { api.posts.push(new URL(r.request().url()).pathname.replace('/api/aid/', '')); return r.fulfill({ status: api.postStatus, headers }); }
    api.reads++;
    await api.hold;
    return r.fulfill({ status: api.status, headers, contentType: 'application/json', body: JSON.stringify(api.status === 200 ? api.list : { detail: 'down' }) });
  });
  const p = await ctx.newPage();
  p.errors = [];
  p.api = api;
  p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.clock.setFixedTime(new Date(o.now || NOW));
  if (o.home) await p.addInitScript((home) => localStorage.setItem('siswaSpecs_homeState', home), o.home);
  await p.goto(SITE + (o.lang === 'en' ? '/en/' : '/') + (o.url ?? '#/bantuan'), { timeout: 30000 });
  if (o.url === undefined && !o.raw) { await p.waitForSelector('#aid-list h2', { timeout: 15000 }); await p.waitForTimeout(o.calm ? 400 : 1500); }
  return p;
}
const close = async (p, tag) => { check(!p.errors.length, `${tag}: no errors on the page ${p.errors.join(' ').slice(0, 200)}`); await p.context().close(); };
const text = (p, s) => p.locator(s).innerText();
const says = async (p) => (await text(p, '#aid-map .empty-pal-say')).replace(/\s+/g, ' ').trim();
const button = (s) => `#aid-map button[data-s="${s}"]`;
const home = (p) => p.evaluate(() => [...document.querySelectorAll('#aid-map button[aria-pressed="true"]')].map((b) => b.dataset.s).join());
const names = (p) => p.$$eval('#aid-list section', (all) => Object.fromEntries(all.map((s) => [s.querySelector('h2').textContent, [...s.querySelectorAll('.aid h3, .aid-shut b')].map((e) => e.textContent)])));
const card = (p, n) => p.locator('.aid', { hasText: n });
const land = (p, name, dx = 0, dy = 0) => p.evaluate(([n, dx, dy]) => { const c = document.querySelector(`#aid-map .rise [data-s="${n}"]`).getBoundingClientRect(); return [c.x + c.width / 2 + dx, c.y + c.height / 2 + dy]; }, [name, dx, dy]);
const stands = (p, name) => p.evaluate((n) => {
  const him = document.querySelector('#aid-map .empty-pal-tap').getBoundingClientRect(), on = document.querySelector(n ? `#aid-map .rise [data-s="${n}"]` : '#aid-map .aid-boat').getBoundingClientRect(), x = him.x + him.width / 2;
  return x > on.x - 8 && x < on.right + 8 && him.bottom > on.y - 20 && him.bottom < on.bottom + 12;
}, name);
const until = async (ok, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await ok()) return true; await new Promise((r) => setTimeout(r, 60)); } return false; };
const settled = (p, name) => until(() => p.evaluate(() => !document.querySelector('#aid-map .is-flying, #aid-map .aid-bit, #aid-map .aid-ring, #aid-map .aid-toss')).then(async (still) => still && await home(p) === name));
const shot = async (p, name, full) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: !!full }); };

const PARTS = {
  // From Utama, which downloads nothing of this page, through the menu.
  async menu(browser) {
    const p = await open(browser, { url: '' });
    await p.waitForTimeout(800);
    check(p.api.reads === 0 && !p.api.urls.some((u) => /\/aid/.test(u)), 'menu: Utama asks for nothing of this page');
    await p.click('#nav-komuniti-toggle');
    const items = await p.$$eval('#nav-komuniti-menu .nav-tab', (b) => b.map((x) => x.textContent.trim()));
    check(same(items, ['Kongsi', 'Q&A', 'Bantuan Laptop']), `menu: under Q&A in Komuniti (${items})`);
    await p.click('#tab-bantuan');
    await p.waitForSelector('#aid-list h2');
    check(await p.evaluate(() => location.hash) === '#/bantuan' && await text(p, '#view-bantuan h1') === 'Bantuan Laptop', 'menu: opens #/bantuan');
    check(await p.getAttribute('#tab-bantuan', 'aria-current') === 'page' && !(await p.isVisible('#nav-komuniti-menu')), 'menu: marked as the page one is on, and the menu closes');
    const lede = await text(p, '#view-bantuan .aid-intro p');
    check(/kerajaan, yayasan, zakat dan universiti/.test(lede) && /laman rasmi sahaja/.test(lede) && /tidak minta nombor IC/.test(lede), 'menu: the first lines say who gives, where to apply, and that we ask for no IC number');
    await p.click('#tab-dashboard'); await p.waitForTimeout(400);
    check(!(await p.isVisible('#view-bantuan')) && await p.isVisible('#view-dashboard'), 'menu: and back to Utama');
    await close(p, 'menu');
  },

  async list(browser) {
    const p = await open(browser);
    check(same(await names(p), {
      'Sedang dibuka': ['Komputer Riba Sarawak', 'Baucar Laptop Siswa', 'Skim Laptop Kedah', 'Laptop Johor'], 'Akan dibuka': ['Laptop Selangor', 'Dana Laptop Pelajar'], 'Sudah tutup': ['Laptop Terengganu', 'Laptop Kelantan'],
    }), `list: open first, the one that closes first on top, then soon, then closed (${JSON.stringify(await names(p))})`);
    check(await says(p) === 'Anda dari negeri mana? 4 bantuan sedang dibuka.', `list: the mascot asks (${await says(p)})`);
    const s = await card(p, 'Komputer Riba Sarawak').innerText();
    for (const part of ['Sarawak', '4 hari lagi', 'Yayasan Contoh', 'Baucar RM3,000', 'Anak negeri Sarawak', 'Keluarga B40 atau M40', 'Tahun pertama', 'Tutup 5 Januari 2027', 'Mohon di laman rasmi', 'contoh.gov.my', 'Disemak 1 Jan', 'Kongsi', 'Maklumat salah?']) check(s.includes(part), `list: the card says "${part}"`);
    check(await card(p, 'Komputer Riba Sarawak').locator('.aid-go').getAttribute('href') === 'https://www.contoh.gov.my/laptop/2' && await card(p, 'Komputer Riba Sarawak').locator('.aid-go').getAttribute('rel') === 'noopener', 'list: its button leads to the official page');
    check(/Tarikh tutup belum diumumkan/.test(await card(p, 'Laptop Johor').innerText()) && /RM2,500 untuk laptop/.test(await card(p, 'Laptop Johor').innerText()) && /Bawa surat tawaran/.test(await card(p, 'Laptop Johor').innerText()), 'list: no closing date, the amount and the note');
    check(/Pelajar Universiti Contoh sahaja/.test(await card(p, 'Dana Laptop Pelajar').innerText()) && /Lihat laman rasmi/.test(await card(p, 'Dana Laptop Pelajar').innerText()), 'list: one university says so, and what is not open yet says "Lihat"');
    check(/Dibuka 14 Januari 2027\. Tutup 14 Februari 2027/.test(await card(p, 'Laptop Selangor').innerText()) && /Dibuka dalam 13 hari/.test(await card(p, 'Laptop Selangor').innerText()), 'list: when it opens and closes');
    const old = await card(p, 'Skim Laptop Kedah').innerText();
    check(/Sahkan tarikh di laman rasmi\. Kali terakhir kami semak: 15 Disember 2026/.test(old) && !/Disemak/.test(old), 'list: not checked for more than 14 days asks to confirm the dates');
    check(/Kali terakhir dibuka 3 Jun 2026 hingga 2 Julai 2026/.test(await text(p, '.aid-shut')) && /Tutup 23 September 2026/.test(await text(p, '.aid-shut')), 'list: closed ones with their last dates');
    check(!/tiada bantuan|affiliate|komisen/i.test(await text(p, '#view-bantuan')), 'list: never "tiada bantuan"');
    await shot(p, 'list-1280', true);
    await close(p, 'list');
  },

  // A click on the land, on a name, again on the same one, and "Semua negeri".
  async choose(browser) {
    const p = await open(browser);
    check(await stands(p, '') && !(await p.isVisible('#aid-every')), 'choose: he waits in the boat');
    await p.mouse.move(...await land(p, 'Pahang', 8));
    check(await until(async () => /^Pahang, belum jumpa bantuan$/.test(await text(p, '.aid-tip.is-on').catch(() => ''))), 'choose: a tag beside the pointer');
    await p.mouse.click(...await land(p, 'Sarawak'));
    check(await until(() => p.evaluate(() => !!document.querySelector('#aid-map .is-flying'))), 'choose: he jumps');
    check(await settled(p, 'Sarawak') && await stands(p, 'Sarawak'), 'choose: and lands in Sarawak');
    check(await says(p) === 'Sarawak ada 1 bantuan sekarang. Tinggal 4 hari!' && await p.locator('#aid-map .empty-pal-say .aid-pic').count() === 1, `choose: says what is there, with its picture (${await says(p)})`);
    check(same(await names(p), { 'Sedang dibuka': ['Komputer Riba Sarawak', 'Baucar Laptop Siswa'], 'Akan dibuka': ['Dana Laptop Pelajar'] }), `choose: that state, the whole country and universities (${JSON.stringify(await names(p))})`);
    check(await p.evaluate(() => localStorage.getItem('siswaSpecs_homeState')) === 'Sarawak', 'choose: kept in this browser');
    await shot(p, 'sarawak-1280');
    await p.reload(); await p.waitForSelector('#aid-list h2'); await p.waitForTimeout(600);
    check(await home(p) === 'Sarawak' && await stands(p, 'Sarawak') && /^Sarawak ada/.test(await says(p)), 'choose: still there after opening the page again');
    await p.click('#aid-every');
    check(await settled(p, '') && await stands(p, '') && /negeri mana/.test(await says(p)), 'choose: "Semua negeri" sends him back to the boat');
    check(await p.evaluate(() => localStorage.getItem('siswaSpecs_homeState')) === null && await p.evaluate(() => document.activeElement.dataset.s) === 'Sarawak', 'choose: forgotten, and the focus is on the state again');
    await p.mouse.click(...await land(p, 'Perlis'));
    check(await settled(p, 'Perlis') && await says(p) === 'Belum jumpa bantuan di Perlis. Cuba bantuan seluruh Malaysia.', 'choose: nothing found');
    check(/Kami belum jumpa bantuan laptop untuk pelajar IPT di Perlis\. Bantuan ini untuk pelajar dari semua negeri\./.test(await text(p, '#aid-list')) && (await names(p))['Sedang dibuka'].join() === 'Baucar Laptop Siswa', 'choose: says so, with the aid for the whole country');
    await shot(p, 'perlis-1280');
    await p.mouse.click(...await land(p, 'Perlis'));
    check(await settled(p, ''), 'choose: again on the same state is all states');
    for (const n of ['Sabah', 'Kedah', 'Johor']) { await p.mouse.click(...await land(p, n)); await p.waitForTimeout(140); }
    check(await settled(p, 'Johor') && await stands(p, 'Johor') && /^Johor/.test(await says(p)), 'choose: three quick clicks end at the last one');
    await p.setViewportSize({ width: 390, height: 900 }); await p.waitForTimeout(150);
    check(!(await p.evaluate(() => document.getAnimations().some((a) => ['aid-rise', 'aid-fade', 'aid-sail'].includes(a.animationName)))), 'choose: on another width the map is there at once, without coming in again');
    await p.waitForTimeout(350);
    check(await stands(p, 'Johor') && await home(p) === 'Johor', 'choose: and he is still there on the narrow map');
    check(!p.api.urls.some((u) => /johor|perlis|sarawak|kedah|sabah/i.test(u)), 'choose: no request has the home state');
    await close(p, 'choose');
  },

  // Nothing for the whole country either.
  async none(browser) {
    const p = await open(browser, { list: LIST().slice(1, 2), home: 'Melaka', calm: true });
    const list = await text(p, '#aid-list');
    check(/Kami belum jumpa bantuan laptop untuk pelajar IPT di Melaka\./.test(list) && !/Bantuan ini untuk/.test(list) && await says(p) === 'Belum jumpa bantuan di Melaka. Cuba lagi nanti.', `none: says only that we found nothing (${list})`);
    await close(p, 'none');
    const q = await open(browser, { list: [], calm: true });
    check(/Belum ada yang dibuka sekarang/.test(await says(q)) && /Tiada yang sedang dibuka sekarang\./.test(await text(q, '#aid-list')), 'none: an empty list still shows the map');
    await close(q, 'none, empty');
    const r = await open(browser, { home: 'Atlantis', calm: true });
    check(await home(r) === '' && /negeri mana/.test(await says(r)), 'none: a home state nobody knows is ignored');
    await close(r, 'none, unknown');
  },

  async broken(browser) {
    const list = LIST();
    list[0].linkBad = true; list[6].linkBad = true;
    const p = await open(browser, { list, calm: true }), c = card(p, 'Laptop Johor');
    check(await c.locator('.aid-go').isDisabled() && await c.locator('.aid-go').innerText() === 'Pautan sedang disemak' && await c.locator('a[href*="contoh.gov.my/laptop"]').count() === 0, 'broken: the button is off and leads nowhere');
    check(!/contoh\.gov\.my/.test(decodeURIComponent(await c.locator('.aid-share').getAttribute('href'))), 'broken: the address is not passed on');
    const row = p.locator('.aid-shut li', { hasText: 'Laptop Kelantan' });
    check(await row.locator('a').count() === 0 && /Pautan sedang disemak/.test(await row.innerText()), 'broken: also in the closed ones');
    await shot(p, 'broken-1280', true);
    await close(p, 'broken');
  },

  // The list or a file does not come.
  async fails(browser) {
    const p = await open(browser, { raw: true, url: '' });
    p.api.status = 503;
    await p.evaluate(() => { location.hash = '#/bantuan'; });
    await p.waitForSelector('#aid-body .btn-secondary', { timeout: 30000 });
    check(await text(p, '#aid-body p') === DICT.ms['aid.error'] && await text(p, '#aid-body .btn-secondary') === 'Cuba lagi', `fails: says so, with a button (${await text(p, '#aid-body')})`);
    await shot(p, 'fails-1280');
    await p.click('#aid-body .btn-secondary'); await p.waitForTimeout(500);
    check(await p.isVisible('#aid-body .btn-secondary') && p.api.reads === 2, 'fails: it can fail again');
    p.api.status = 200;
    let go; p.api.hold = new Promise((r) => { go = r; });
    await p.focus('#aid-body .btn-secondary'); await p.keyboard.press('Enter');
    check(await until(async () => await text(p, '#aid-body') === DICT.ms['aid.loading']), 'fails: says that it is loading');
    go();
    await p.waitForSelector('#aid-list h2');
    check((await names(p))['Sedang dibuka'].length === 4 && !(await p.isVisible('#aid-body .data-status')), 'fails: then the list is there');
    check(await p.evaluate(() => document.activeElement.tagName) === 'H1', 'fails: the focus is at the top of the page, not lost');
    await close(p, 'fails');

    const q = await open(browser, { raw: true, url: '' });
    let down = true;
    await q.context().route(/\/aid-map\.js/, (r) => (down ? r.abort() : r.continue()));
    await q.evaluate(() => { location.hash = '#/bantuan'; });
    await q.waitForSelector('#aid-body .btn-secondary', { timeout: 30000 });
    down = false;
    await q.click('#aid-body .btn-secondary');
    await q.waitForSelector('#aid-list h2');
    check(await q.locator('#aid-map button[data-s]').count() === 16, 'fails: a file that did not come is asked for again');
    await close(q, 'fails, file');
  },

  // Counted once per page view, and nothing about the visitor.
  async taps(browser) {
    const p = await open(browser, { home: 'Sarawak' }), c = card(p, 'Komputer Riba Sarawak');
    for (const s of ['.aid-go', '.aid-share', '.aid-go', '.aid-share']) {
      const [tab] = await Promise.all([p.context().waitForEvent('page'), c.locator(s).click()]);
      if (s === '.aid-go') check(tab.url() === 'https://www.contoh.gov.my/laptop/2', 'taps: the official page opens in a new tab');
      await tab.close();
    }
    check(await until(() => p.api.posts.length >= 2) && same(p.api.posts, [`${ID(2)}/tap/page`, `${ID(2)}/tap/whatsapp`]), `taps: one of each (${p.api.posts})`);
    check(!p.api.urls.some((u) => /railway\.app/.test(u) && /sarawak/i.test(u)), 'taps: without the home state');
    const sent = decodeURIComponent((await c.locator('.aid-share').getAttribute('href')).replace('https://wa.me/?text=', ''));
    check(sent === 'Komputer Riba Sarawak (Sarawak): Baucar RM3,000. Tutup 5 Januari 2027.\nMohon di laman rasmi: https://www.contoh.gov.my/laptop/2\nLagi bantuan laptop: https://siswaspecs.com/#/bantuan', `taps: the message (${sent})`);

    // "Maklumat salah?": one press. When it did not arrive, it says so and can be pressed again.
    p.api.posts.length = 0; p.api.postStatus = 503;
    await c.locator('.aid-wrong').click();
    check(await until(async () => /Tak dapat dihantar/.test(await c.locator('.aid-wrong').innerText())), 'taps: a report that did not arrive is not thanked for');
    p.api.postStatus = 204;
    await c.locator('.aid-wrong').click();
    check(await until(async () => await c.locator('.aid-wrong').innerText() === 'Terima kasih, kami akan semak'), 'taps: thanks for the report');
    check(await p.evaluate(() => document.activeElement.className) === 'aid-wrong', 'taps: the focus stays');
    await c.locator('.aid-wrong').click({ force: true }); await p.click('#aid-every'); await settled(p, '');
    check(await c.locator('.aid-wrong').innerText() === 'Terima kasih, kami akan semak', 'taps: still thanked after the list is drawn again');
    await c.locator('.aid-wrong').click({ force: true }); await p.waitForTimeout(200);
    check(same(p.api.posts, [`${ID(2)}/report`, `${ID(2)}/report`]), `taps: reported once more only (${p.api.posts})`);
    await p.locator('.aid-shut a').first().evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault()); a.click(); });
    check(await until(() => p.api.posts.includes(`${ID(8)}/tap/page`)), 'taps: the link of a closed one counts too');
    await close(p, 'taps');
  },

  // What the bot read on another site is text here.
  async text(browser) {
    const list = [one(1, 'Sabah', XSS, { giver: XSS, who: ['b40', XSS], note: { ms: XSS, en: XSS } }), one(2, 'uni', 'Dana', { uni: XSS }), one(3, 'Sabah', 'Jahat', { url: 'javascript:alert(1)' }), one(4, XSS, 'Entah'), one(5, 'Perak', XSS, { opens: '2026-01-01', closes: '2026-02-01' }), { id: 7 }];
    const p = await open(browser, { list, calm: true });
    check(!(await p.evaluate(() => window.__pwned)) && await p.locator('#aid-list img').count() === 0 && await card(p, XSS).first().locator('h3').innerText() === XSS, 'text: a script inside a name shows as text');
    check(!/Jahat|Entah/.test(await text(p, '#aid-list')) && await p.locator('[href^="javascript"]').count() === 0, 'text: an address that is not https, or a place nobody knows, is left out');
    await p.click('.aid-go >> nth=0', { trial: true });
    await close(p, 'text');
  },

  // Midnight in Malaysia, on a phone in Los Angeles.
  async zone(browser) {
    const at = async (now) => { const p = await open(browser, { zone: 'America/Los_Angeles', now, calm: true, list: [one(1, 'Perak', 'Tutup hari satu', { closes: '2027-01-01' }), one(2, 'Perak', 'Buka hari dua', { opens: '2027-01-02' })] }); const n = await names(p); await close(p, 'zone'); return n; };
    check(same(await at('2027-01-01T15:59:30Z'), { 'Sedang dibuka': ['Tutup hari satu'], 'Akan dibuka': ['Buka hari dua'] }), 'zone: until midnight in Malaysia it is open');
    check(same(await at('2027-01-01T16:00:30Z'), { 'Sedang dibuka': ['Buka hari dua'], 'Sudah tutup': ['Tutup hari satu'] }), 'zone: a minute later it has closed, and the next one is open');
    // A page that was left open over midnight.
    const p = await open(browser, { now: '2027-01-01T15:59:30Z', calm: true, list: [one(1, 'Perak', 'Tutup hari satu', { closes: '2027-01-01' })] });
    await p.clock.setFixedTime(new Date('2027-01-01T16:05:00Z'));
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    check(await until(async () => 'Sudah tutup' in await names(p)), 'zone: a page left open follows when one comes back to it');
    check(p.api.reads === 1, `zone: without asking for the list again so soon (${p.api.reads})`);
    await p.clock.setFixedTime(new Date('2027-01-01T18:05:00Z'));
    p.api.list = [one(9, 'Perak', 'Baharu')];
    await p.evaluate(() => { location.hash = '#/qa'; }); await p.waitForTimeout(200);
    await p.evaluate(() => { location.hash = '#/bantuan'; });
    check(await until(async () => JSON.stringify(await names(p)) === '{"Sedang dibuka":["Baharu"]}'), 'zone: opened again hours later it has the new list');
    p.api.status = 503;
    await p.clock.setFixedTime(new Date('2027-01-01T22:05:00Z'));
    await p.evaluate(() => { location.hash = '#/qa'; }); await p.waitForTimeout(200);
    await p.evaluate(() => { location.hash = '#/bantuan'; }); await p.waitForTimeout(500);
    check((await names(p))['Sedang dibuka'].join() === 'Baharu' && p.api.reads === 3, 'zone: and keeps the old one when the new one does not come');
    await close(p, 'zone, later');
  },

  async keyboard(browser) {
    const p = await open(browser);
    const all = await p.$$eval('#aid-map button[data-s]', (b) => b.map((x) => [x.dataset.s, x.getAttribute('aria-label'), x.getAttribute('aria-pressed')]));
    check(same(all.map((x) => x[0]), STATES) && all.every((x) => x[2] === 'false'), 'keyboard: 16 states as buttons, north to south');
    const label = (s) => all.find((x) => x[0] === s)[1];
    check(label('Perlis') === 'Perlis, belum jumpa bantuan' && label('Selangor') === 'Selangor, akan dibuka' && label('Kelantan') === 'Kelantan, sudah tutup' && /^Sarawak 4 hari lagi, sedang dibuka$/.test(label('Sarawak')), `keyboard: each says what is there (${label('Sarawak')})`);
    check(await p.$eval('#aid-map', (m) => m.getAttribute('role') + ' ' + document.getElementById(m.getAttribute('aria-labelledby')).textContent) === 'group Negeri asal anda', 'keyboard: in a group with a name');
    await p.focus(button('Perlis')); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
    check(await p.evaluate(() => document.activeElement.dataset.s) === 'Pulau Pinang' && await p.locator('.aid-tip.is-on').count() === 1, 'keyboard: Tab goes from state to state, each comes up');
    await p.keyboard.press('Enter');
    check(await settled(p, 'Pulau Pinang') && await p.evaluate(() => document.activeElement.dataset.s) === 'Pulau Pinang', 'keyboard: Enter chooses, and the focus stays');
    check(await p.getAttribute('#aid-map .empty-pal-say', 'role') === 'status', 'keyboard: what he says is read out');
    await p.focus('#aid-map .empty-pal-tap'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
    check(/^Belum jumpa bantuan di Pulau Pinang/.test(await says(p)) && await p.locator('#aid-map .empty-pal-say .aid-pic').count() === 1, 'keyboard: pressing the mascot changes nothing he said');
    await close(p, 'keyboard');
  },

  // A finger: small states, and the page under "Lagi".
  async phone(browser) {
    const p = await open(browser, { width: 390, height: 844, touch: true, url: '' });
    await p.waitForSelector('#bottom-nav-more'); await p.waitForTimeout(800);
    await p.click('#bottom-nav-more'); await p.waitForTimeout(400);
    const items = await p.$$eval('#more-sheet .more-item', (b) => b.map((x) => x.firstElementChild ? x.firstElementChild.textContent : x.textContent));
    check(items[items.length - 1] === 'Bantuan Laptop' && items[items.length - 2] === 'Q&A komuniti', `phone: in "Lagi", under Q&A (${items})`);
    await shot(p, 'lagi-390');
    await p.click('#more-sheet [data-arg="bantuan"]');
    await p.waitForSelector('#aid-list h2'); await p.waitForTimeout(1500);
    check(!(await p.isVisible('#more-sheet')) && await p.$eval('#bottom-nav-more', (b) => b.dataset.current === 'true' || b.classList.contains('active')), 'phone: the sheet closes and "Lagi" is marked');
    await p.$eval('#aid-map', (e) => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(700);
    for (const [name, dx] of [['Kuala Lumpur', 0], ['Labuan', -9], ['Perlis', -8]]) {
      await p.touchscreen.tap(...await land(p, name, dx));
      check(await settled(p, name) && await stands(p, name), `phone: a tap ${dx ? 'beside' : 'on'} ${name}`);
    }
    await shot(p, 'perlis-390');
    await close(p, 'phone');
  },

  // At every width, in both languages and for every choice: no name over another
  // one, over the bubble or the edge, and the bubble over neither.
  async names(browser) {
    const list = [...LIST(), one(10, 'Sabah', 'S', { closes: '2027-01-08' }), one(11, 'Pahang', 'P', { closes: '2027-01-01' }), one(12, 'Johor', 'J', { closes: '2027-01-02' }), one(13, 'Perak', 'P', { closes: '2027-01-07' }), one(14, 'Kuala Lumpur', 'K', { closes: '2027-01-08' }), one(15, 'Terengganu', 'T', { closes: '2027-01-08' })];
    const widths = [320, 344, 360, 390, 430, 520, 640, 641, 700, 768, 820, 900, 901, 1000, 1120, 1280, 1600];
    for (let i = 0; i < widths.length; i += 3) await Promise.all(widths.slice(i, i + 3).map(async (width) => {
      const bad = [];
      for (const lang of ['ms', 'en']) {
        const p = await open(browser, { width, height: 1000, lang, calm: true, list });
        for (const name of ['', ...STATES]) {
          if (name) await p.$eval(button(name), (b) => b.click());
          await p.waitForTimeout(40);
          const r = await p.evaluate((home) => {
            const out = [], all = (s) => [...document.querySelectorAll('#aid-map ' + s)], R = (x) => { const b = x.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
            const over = (a, b, gap) => a.l < b.r + gap && b.l < a.r + gap && a.t < b.b + gap && b.t < a.b + gap;
            const words = all('button[data-s]').flatMap((b) => (b.classList.contains('is-out') ? [b] : [...b.children]).filter((x) => x.offsetWidth).map((x) => ({ ...R(x), n: b.dataset.s + (x.tagName === 'SMALL' ? ' days' : '') })));
            const box = R(document.querySelector('#aid-map')), say = R(all('.empty-pal-say')[0]), pal = R(all('.empty-pal-tap')[0]), boat = R(all('.aid-boat')[0]);
            words.forEach((a, i) => {
              if (!home) words.slice(i + 1).forEach((c) => over(a, c, -2) && out.push(a.n + ' x ' + c.n));
              if (over(a, boat, -4)) out.push(a.n + ' x boat');
              if (over(a, say, -1)) out.push(a.n + ' x bubble');
              if (a.l < box.l || a.r > box.r || a.t < box.t || a.b > box.b) out.push(a.n + ' over the edge');
            });
            if (!home) words.forEach((a) => over(a, pal, -6) && out.push(a.n + ' x mascot'));
            if (over(pal, say, -4)) out.push('mascot x bubble');
            if (box.t - pal.t > 12) out.push('mascot over the top');
            if (say.l < box.l || say.r > box.r) out.push('bubble over the edge');
            const pic = all('.empty-pal-say .aid-pic')[0];
            if (!!pic !== !!home) out.push('picture ' + !!pic);
            if (document.documentElement.scrollWidth > innerWidth) out.push('scrolls sideways');
            return out;
          }, name);
          if (r.length) bad.push(`${lang} ${name || 'none'}: ${r.join(', ')}`);
        }
        await p.context().close();
      }
      check(!bad.length, `names: clear at ${width} px ${bad.slice(0, 6).join(' | ')}`);
    }));
  },

  // The days left in the last week are on the map.
  async days(browser) {
    const list = STATES.map((s, i) => one(i + 1, s, 'L', { closes: '2027-01-05' }));
    const p = await open(browser, { list, calm: true });
    const tags = await p.$$eval('#aid-map button[data-s]', (b) => b.filter((x) => x.lastElementChild.offsetWidth && /4 hari lagi/.test(x.lastElementChild.textContent)).map((x) => x.dataset.s));
    for (const s of ['Sarawak', 'Sabah', 'Johor', 'Pahang']) check(tags.includes(s), `days: on ${s}`);
    console.log('     days shown on: ' + tags.join(', '));
    await shot(p, 'days-1280');
    await close(p, 'days');
  },

  async calm(browser) {
    const p = await open(browser, { calm: true, width: 390, height: 844 });
    const moving = () => p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.transitionProperty || '?'));
    await p.click(button('Melaka')); await p.waitForTimeout(80);
    check(await stands(p, 'Melaka') && /Melaka/.test(await says(p)), 'calm: he is there at once');
    check(!(await moving()).length && !(await p.$('#aid-map .is-live')), `calm: nothing moves (${await moving()})`);
    await close(p, 'calm');
  },

  // Nothing goes on for ever, and nothing when one is on another page.
  async still(browser) {
    const p = await open(browser, { home: 'Perlis' });
    check(await until(() => p.$('#aid-map .empty-pal.is-live').then(Boolean)), 'still: the mascot moves');
    await p.waitForTimeout(5500);
    const going = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target.closest('#view-bantuan')).map((a) => a.animationName || '?'));
    check(!going.length, `still: map and cards rest after a few seconds (${going})`);
    const frames = () => p.evaluate(async () => { const c = document.querySelector('#aid-map canvas').getContext('2d'), was = c.clearRect; let n = 0; c.clearRect = function (...a) { n += 1; return was.apply(this, a); }; await new Promise((r) => setTimeout(r, 500)); delete c.clearRect; return n; });
    check(await frames() > 3, 'still: he keeps looking where nothing was found');
    await p.evaluate(() => { location.hash = '#/qa'; }); await p.waitForTimeout(700);
    check(await frames() === 0, 'still: not when one is on another page');
    await p.evaluate(() => { location.hash = '#/bantuan'; }); await p.waitForTimeout(900);
    check(await frames() > 3 && await stands(p, 'Perlis'), 'still: and again when one comes back');
    await close(p, 'still');
  },

  // The page in the link from the first paint, before app.js.
  async first(browser) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    await ctx.route(/\/app\.js/, () => {}); // never comes
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    p.goto(SITE + '/#/bantuan').catch(() => {});
    await p.waitForSelector('#view-bantuan h1', { state: 'visible', timeout: 30000 });
    check(!(await p.isVisible('#view-dashboard')) && await text(p, '#aid-body') === DICT.ms['aid.loading'], 'first: this page, with a line that it is loading');
    await ctx.close();
  },

  async looks(browser) {
    const all = [[1280, 'light', 'ms', ''], [1280, 'dark', 'en', 'Sarawak'], [820, 'light', 'en', 'Sabah'], [390, 'dark', 'ms', 'Johor'], [390, 'light', 'en', ''], [320, 'light', 'ms', 'Perlis']];
    for (let i = 0; i < all.length; i += 3) await Promise.all(all.slice(i, i + 3).map(async ([width, theme, lang, from]) => {
      const tag = `looks: ${width} px ${theme} ${lang} ${from || 'all'}`, p = await open(browser, { width, theme, lang, home: from, height: width < 700 ? 844 : 900 });
      await p.waitForTimeout(1200);
      if (lang === 'en') {
        const malay = (await text(p, '#view-bantuan')).match(/dibuka|tutup|hari lagi|negeri(?! Sembilan)|bantuan|semak/i);
        check(await text(p, '#view-bantuan h1') === 'Laptop aid' && /Open now/.test(await text(p, '#aid-list')) && !malay, `${tag}: in English only ${malay || ''}`);
      }
      const s = await p.evaluate(() => {
        const seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', view = document.getElementById('view-bantuan');
        const tall = (e) => { const r = e.getBoundingClientRect(), more = getComputedStyle(e, '::after'); return r.height + (more.content !== 'none' && more.position === 'absolute' ? 14 : 0); };
        return {
          small: [...view.querySelectorAll('button, a')].filter((e) => seen(e) && !(e.dataset.s && !e.classList.contains('is-out')) && tall(e) < 44).map((e) => e.textContent.trim() + ' ' + tall(e)),
          tiny: [...new Set([...view.querySelectorAll('*')].filter((e) => seen(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className || e.tagName))],
          weights: [...new Set([...view.querySelectorAll('*')].filter(seen).map((e) => getComputedStyle(e).fontWeight))].sort(),
          tall: [...view.querySelectorAll('.aid-top b')].filter((e) => e.offsetHeight > 75).map((e) => e.textContent),
          over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          cut: [...view.querySelectorAll('.aid *, .aid-shut *')].filter((e) => seen(e) && !e.closest('svg, .sr-only') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.className),
        };
      });
      check(!s.small.length && !s.tiny.length && !s.tall.length && s.over <= 0 && !s.cut.length, `${tag}: buttons a finger high, no tiny text, nothing cut (${JSON.stringify(s)})`);
      check(same(s.weights.filter((w) => !['400', '600', '700'].includes(w)), []), `${tag}: three weights (${s.weights})`);
      await p.evaluate(AXE);
      const axe = await p.evaluate(async () => (await window.axe.run('#view-bantuan', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target).join(' | ')}`));
      check(!axe.length, `${tag}: axe finds nothing ${axe.join('; ')}`);
      await shot(p, `looks-${width}-${theme}-${lang}`, true);
      await close(p, tag);
    }));
  },
};

(async () => {
  const browser = await chromium.launch();
  const all = Object.entries(PARTS).filter(([name]) => !ONLY || ONLY.split(',').includes(name));
  const run = async () => { for (let next; (next = all.shift());) await next[1](browser).catch((e) => check(false, `${next[0]}: ${String(e).slice(0, 300)}`)); };
  await Promise.all([run(), run(), run()]);
  await browser.close();
  console.log(failures.length ? `\n${failures.length} FAILED:\n` + failures.join('\n') : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
