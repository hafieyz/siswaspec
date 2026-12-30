// Computer shops near a campus in the chat (docs/specs/shops-in-chat.md): the
// card, partners, choosing a campus, other places, and Kedai berdekatan.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { L, tool, say, run, page, askAndWait, chipLabels, check, failures } = require('./motion-chat.cjs');
const { campuses } = require('../../data/campuses.json');
const SHOTS = process.env.SHOTS;
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const CARD = '#ai-log .ai-shops';
const shops = (p) => tool('s1', 'show_shops', p);
const at = (id) => campuses.find((c) => c.id === id);
const partner = (id, name, lat, lon, o = {}) => ({ id, shopId: null, lat, lon, name, place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00', phone: '60391234567',
  whatsapp: null, offer: null, photos: [], services: [{ key: 'ssd', priceRm: 40 }], pricesOn: null, askPrice: false, ...o });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function open(browser, opts = {}, { partners = null, feePaid = true, data = 200 } = {}) {
  const t = await page(browser, opts);
  t.taps = [];
  await t.ctx.route(/\/api\/shops\//, (r) => { t.taps.push(new URL(r.request().url()).pathname.replace('/api/shops/', '')); r.fulfill({ status: 204 }); });
  if (partners) await t.ctx.route(/\/api\/partners$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ feePaid, partners }) }));
  if (data !== 200) await t.ctx.route(/\/data\/shops\.json/, (r) => r.fulfill({ status: data, body: '' }));
  await t.ctx.route(/tile\.openstreetmap|google\.com\/maps/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '' }));
  return t;
}
const ready = (t) => t.p.waitForFunction((s) => { const c = [...document.querySelectorAll(s)].pop(); return c && !c.querySelector('.ai-shops-wait'); }, CARD);
const read = (t) => t.p.$$eval(CARD, (els) => { const c = els[els.length - 1]; const q = (s) => (c.querySelector(s) || { textContent: '' }).textContent;
  return { title: q('.ai-shops-title'), says: q('.ai-shops-head p'), foot: q('.ai-shops-foot p'), open: q('.ai-shops-open'), choose: !!c.querySelector('select'),
    rows: [...c.querySelectorAll('li')].map((li) => ({ name: li.querySelector('h4').firstChild.data, km: parseFloat(li.querySelector('.ai-shops-km').textContent), rakan: !!li.querySelector('.rakan-mark'), first: li.classList.contains('is-rakan'),
      text: li.textContent, links: [...li.querySelectorAll('a')].map((a) => ({ text: a.textContent, href: a.href, target: a.target, rel: a.rel, label: a.getAttribute('aria-label') })) })) }; });

(async () => {
  const browser = await chromium.launch();

  const near = async () => { // Shops within 10 km.
    const t = await open(browser, { bodies: [run(shops({ campus: 'uitm' }), say('Saya cari kedai komputer dekat UiTM, Shah Alam.')), run(say('Okay.'))] });
    await askAndWait(t, 'Kedai baiki laptop dekat UiTM?'); await ready(t);
    const c = await read(t);
    check(c.title === 'Kedai dekat UiTM, Shah Alam' && c.says === '4 kedai dalam 10 km', 'the card says where and how many ' + JSON.stringify([c.title, c.says]));
    check(c.rows.length === 3 && c.rows.every((r, i) => r.km <= 10 && (!i || r.km >= c.rows[i - 1].km)), 'three shops, nearest first ' + c.rows.map((r) => r.km));
    check(c.rows.every((r) => r.links[0].text === 'Arah' && r.links[0].target === '_blank' && /noopener/.test(r.links[0].rel) && r.links[0].label.includes(r.name)), 'each has safe directions');
    check(c.rows.every((r) => (r.links.length === 2 ? /^tel:\+?\d{8,13}$/.test(r.links[1].href) : /Tiada nombor telefon/.test(r.text))), 'a call button, or it says there is no number');
    check(c.rows.some((r) => /Isnin hingga Sabtu/.test(r.text)), 'opening hours in plain words when we have them');
    check(c.foot === 'Jarak garis lurus dari kampus.', 'no partner: no word about partners');
    check(await t.p.$eval('#ai-log .ai-turn', (n) => { const k = [...n.children].map((x) => x.className); return k.findIndex((x) => /ai-reply/.test(x)) < k.findIndex((x) => /ai-shops/.test(x)); }), 'the reply comes before the card');
    check(same(await chipLabels(t), ['Kampus lain', 'Banding laptop']), 'its chips');
    await t.p.waitForFunction(() => /3 kedai dekat UiTM/.test(document.getElementById('ai-live').textContent)).catch(() => {});
    check(/3 kedai dekat UiTM/.test(await t.p.textContent('#ai-live')), 'a screen reader hears about the shops');
    await t.p.$eval(`${CARD} li a`, (a) => a.addEventListener('click', (e) => e.preventDefault()));
    await t.p.click(`${CARD} li a`); await t.p.waitForTimeout(100);
    check(t.taps.length === 1 && /\/tap\/directions$/.test(t.taps[0]), 'the tap is counted ' + t.taps);
    await t.p.waitForTimeout(2300);
    await t.p.reload(); await t.p.waitForSelector(CARD); await ready(t);
    check((await read(t)).rows.length === 3 && !(await t.p.$(`${CARD}.is-new`)), 'the card survives a reload, without its entrance');
    await t.p.click(`${CARD} .ai-shops-open`);
    await t.p.waitForSelector('#shop-list .shop-card');
    check(await t.p.$eval('#shop-campus', (s) => s.value) === 'uitm' && /terdekat dari UiTM/.test(await t.p.textContent('#shop-heading')), '"Lihat semua di peta" opens Kedai berdekatan from that campus');
    check(t.errors.length === 0, 'no page errors ' + t.errors.join());
    await t.ctx.close();
  };
  const far = async () => { // None within 10 km, and none within 50.
    const t = await open(browser, { bodies: [run(shops({ campus: 'usim' }), say('Saya cari.')), run(shops({ campus: 'uthm' }), say('Saya cari lagi.')), run(shops({ campus: 'umpsa' }), say('Lagi.'))] });
    await askAndWait(t, 'USIM?'); await ready(t);
    let c = await read(t);
    check(/^Tiada kedai dalam 10 km/.test(c.says) && c.rows.length === 3 && c.rows[0].km > 10, 'none within 10 km: says so, with the real distance');
    await askAndWait(t, 'UTHM?'); await ready(t); c = await read(t);
    check(/lebih 50 km/.test(c.says) && !c.rows.length && c.open === 'Lihat semua di peta', 'none within 50 km: only the map');
    await askAndWait(t, 'UMPSA?'); await ready(t); c = await read(t);
    check(c.rows.length > 0 && c.rows.every((r) => r.km <= 50), 'never a shop over 50 km away ' + c.rows.map((r) => r.km));
    await t.ctx.close();
  };
  const partners = async () => {
    const u = at('uptm');
    const two = [partner('rk-1', '<img src=x onerror=window.__x=1> IT', u.lat + 0.04, u.lon), partner('rk-2', 'Rakan Kedua', u.lat + 0.06, u.lon),
      partner('rk-n', 'Servis Tanpa Kedai', null, null, { reach: { ways: ['visit'], campuses: ['uptm'] } })]; // never here: it has no distance
    let t = await open(browser, { bodies: [run(shops({ campus: 'uptm' }), say('Saya cari.'))] }, { partners: two });
    await askAndWait(t, 'UPTM?'); await ready(t);
    let c = await read(t);
    check(c.rows.length === 3 && c.rows[0].rakan && c.rows[0].first && c.rows.filter((r) => r.rakan).length === 1, 'the nearest partner is first, and the only one');
    check(c.rows[0].km > c.rows[1].km && c.rows[1].km <= c.rows[2].km, 'the others go by distance ' + c.rows.map((r) => r.km));
    check(/membayar yuran/.test(c.foot), 'the card says partners pay');
    check(!(await t.p.evaluate(() => window.__x)) && !(await t.p.$(`${CARD} img[src="x"]`)), 'a shop name is text, never HTML');
    await t.ctx.close();
    t = await open(browser, { bodies: [run(shops({ campus: 'uptm' }), say('Saya cari.'))] }, { partners: two, feePaid: false });
    await askAndWait(t, 'UPTM?'); await ready(t); c = await read(t);
    check(/dipaparkan di atas/.test(c.foot) && !/yuran/.test(c.foot), 'free trial: no word about a fee');
    await t.ctx.close();
    // With branches: the nearest one, once.
    const far = { ...partner('rk-1', 'Rakan Bercawangan', u.lat + 0.3, u.lon), branches: [{ id: 'br-1', shopId: null, lat: u.lat + 0.05, lon: u.lon, place: 'Kajang, Selangor', hours: null, phone: '60387654321', whatsapp: null, photos: [], closedUntil: null }] };
    t = await open(browser, { bodies: [run(shops({ campus: 'uptm' }), say('Saya cari.'))] }, { partners: [far] });
    await askAndWait(t, 'UPTM?'); await ready(t); c = await read(t);
    check(c.rows.length === 3 && c.rows[0].first && /Kajang, Selangor/.test(c.rows[0].text) && Math.abs(c.rows[0].km - 5.6) < 0.2 && c.rows.filter((r) => r.rakan).length === 1, 'a partner with branches: the nearest branch ' + c.rows[0].text);
    await t.p.locator(`${CARD} .is-rakan a`).first().click();
    check(t.taps.includes('br-1/tap/directions'), 'and its taps count for that branch ' + t.taps);
    await t.ctx.close();
    const m = at('usim');
    t = await open(browser, { bodies: [run(shops({ campus: 'usim' }), say('Saya cari.'))] }, { partners: [partner('rk-1', 'Rakan Jauh', m.lat + 0.108, m.lon)] });
    await askAndWait(t, 'USIM?'); await ready(t); c = await read(t);
    check(c.rows.some((r) => r.rakan) && !c.rows.some((r) => r.first) && c.rows.every((r, i) => !i || r.km >= c.rows[i - 1].km) && !/Kedai rakan/.test(c.foot), 'a partner further than 10 km keeps its place by distance ' + JSON.stringify(c.rows.map((r) => [r.km, r.rakan])));
    await t.ctx.close();
  };
  const choose = async () => { // Campus not known.
    const t = await open(browser, { bodies: [run(shops({}), say('Boleh saya carikan. Pilih kampus anda dulu.')), run(say('Okay.'))] });
    await askAndWait(t, 'Kedai baiki laptop dekat kampus saya?'); await ready(t);
    check((await t.p.$$(`${CARD} option`)).length === campuses.length + 1 && (await chipLabels(t)).length === 0, 'every campus can be chosen');
    await t.p.click(`${CARD} button`);
    check(await t.p.evaluate(() => document.activeElement.tagName) === 'SELECT', 'nothing chosen: the cursor goes to the list');
    await t.p.selectOption(`${CARD} select`, 'ums');
    await t.p.click(`${CARD} button`); await ready(t);
    const c = await read(t);
    check(c.title === 'Kedai dekat UMS, Kota Kinabalu' && c.says === '1 kedai dalam 10 km' && c.rows.length === 1, 'the campus chosen gets its card ' + JSON.stringify([c.title, c.says]));
    check((await t.p.$$(CARD)).length === 1, 'the list has gone');
    check(same(await t.p.$$eval('#ai-log .ai-question', (e) => e.map((x) => x.lastChild.data)), ['Kedai baiki laptop dekat kampus saya?', 'UMS, Kota Kinabalu']), 'the choice shows as the student\'s own line');
    check(t.sent.agent.length === 1, 'choosing uses no message');
    check(await t.p.evaluate(() => !!document.activeElement.closest('.ai-shops')), 'the keyboard lands on the card');
    await t.p.click('.ai-followups .ai-chip:has-text("Kampus lain")'); await ready(t);
    check((await read(t)).choose && t.sent.agent.length === 1, '"Kampus lain" brings the list back, with no message');
    await askAndWait(t, 'terima kasih');
    check(t.sent.agent[1].messages.some((m) => m.content === 'UMS, Kota Kinabalu'), 'Tanya knows the campus afterwards');
    check(t.errors.length === 0, 'choosing: no page errors ' + t.errors.join());
    await t.ctx.close();
  };
  const places = async () => { // Not one of our campuses.
    const t = await open(browser, { width: 390, bodies: ['Puchong', 'Ipoh', 'Kedah'].map((town) => run(shops({ town }), say('Cuba di Kedai Berdekatan.'))) });
    const label = () => t.p.$$eval(`${CARD} .ai-shops-open`, (e) => e[e.length - 1].textContent);
    const go = async () => { await (await t.p.$$(`${CARD} .ai-shops-open`)).pop().click(); await t.p.waitForSelector('#shop-list .shop-card'); await t.p.waitForTimeout(400);
      return t.p.evaluate(() => ({ q: document.getElementById('shop-search').value, st: document.getElementById('shop-state').value, campus: document.getElementById('shop-campus').value, n: document.querySelectorAll('#shop-list .shop-card').length, map: document.getElementById('shop-map-toggle').getAttribute('aria-expanded'), drawn: !!document.querySelector('#shop-map .leaflet-pane') })); };
    await askAndWait(t, 'Puchong?'); await ready(t);
    check(await label() === 'Cari "Puchong" di Kedai Berdekatan', 'a town with shops: a search button');
    let r = await go();
    check(r.q === 'Puchong' && r.campus === '' && r.n > 0 && r.map === 'true' && r.drawn, 'it opens with the town searched and the map open ' + JSON.stringify(r));
    await askAndWait(t, 'Ipoh?'); await ready(t);
    check(await label() === 'Buka Kedai Berdekatan', 'a town with no shops: no search is promised');
    r = await go();
    check(r.q === '' && r.st === 'all' && r.n > 20, 'and the page opens with every shop ' + JSON.stringify(r));
    await askAndWait(t, 'Kedah?'); await ready(t);
    r = await go();
    check(r.st === 'Kedah' && r.q === '' && r.n > 0, 'a state is chosen in the state list ' + JSON.stringify(r));
    check(t.errors.length === 0, 'places: no page errors ' + t.errors.join());
    await t.ctx.close();
  };
  const broken = async () => {
    const bad = [null, 'x', [], [1]];
    let t = await open(browser, { bodies: [...bad.map((p) => run(shops(p), say('Okay.'))), run(shops({ campus: 'harvard' }), say('Okay.')), run(shops({ town: '<b>' + 'x'.repeat(90) }), say('Okay.'))] });
    for (let i = 0; i < bad.length; i++) await askAndWait(t, 'q' + i);
    check(!(await t.p.$(CARD)), 'broken payloads show no card');
    await askAndWait(t, 'h'); await ready(t);
    check((await read(t)).choose, 'a campus we do not have: the list of campuses');
    await askAndWait(t, 'long'); await ready(t);
    check(t.errors.length === 0 && !(await t.p.$(`${CARD} b`)), 'nothing breaks ' + t.errors.join());
    await t.ctx.close();
    t = await open(browser, { bodies: [run(shops({ campus: 'um' }), say('Saya cari.'))] }, { data: 500 });
    await askAndWait(t, 'UM?'); await t.p.waitForFunction((s) => /tidak dapat dimuatkan/.test(document.querySelector(s).textContent), CARD);
    check(t.errors.length === 0, 'the shop list is down: the card says so ' + t.errors.join());
    await t.ctx.close();
    t = await open(browser, { bodies: [run(tool('c1', 'show_laptops', { listings: [L('1'), L('2')], category: 'CS', budgetRm: 4000 }), shops({ campus: 'um' }), say('Ini dia.'))] });
    await askAndWait(t, 'laptop dan kedai'); await ready(t);
    check(!!(await t.p.$('#ai-log .ai-cards')) && (await chipLabels(t))[0] === 'Bandingkan 2 ini', 'laptops and shops in one answer both show');
    await t.ctx.close();
  };
  // Layout, both languages, light and dark, under the site's own CSP.
  const layout = async ([width, lang, dark, reduced]) => {
    const u = at('uptm');
    for (const [name, p] of [['partner', { campus: 'uptm' }], ['near', { campus: 'uitm' }], ['far', { campus: 'uthm' }], ['choose', {}], ['town', { town: 'Bandar Baru Bangi' }]]) {
      const t = await open(browser, { width, reduced: !!reduced, path: lang === 'en' ? '/en/' : '/index.html', storage: dark ? { siswaSpecs_theme: 'dark' } : null, bodies: [run(shops(p), say('Saya cari kedai komputer dekat kampus anda.'))] },
        name === 'partner' ? { partners: [partner('rk-1', 'Kedai Komputer Contoh', u.lat + 0.04, u.lon)] } : {});
      await t.ctx.route((x) => /^\/(en\/)?$|\.html$/.test(x.pathname), async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
      await t.p.reload(); await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled());
      await askAndWait(t, 'kedai'); await ready(t);
      const anim = await t.p.$eval(CARD, (c) => c.getAnimations({ subtree: true }).map((a) => (a.animationName || a.transitionProperty) + ' ' + a.effect.getTiming().duration + ' ' + a.effect.target.className));
      check(!reduced || !anim.length, `${width} ${name}: reduced motion plays nothing ` + anim);
      await t.p.waitForTimeout(2300);
      const r = await t.p.evaluate((sel) => {
        const c = document.querySelector(sel), b = c.getBoundingClientRect(), all = [...c.querySelectorAll('*')].filter((e) => !e.closest('.rakan-mark') && e.tagName !== 'OPTION');
        return { page: document.documentElement.scrollWidth <= innerWidth, new: c.classList.contains('is-new'),
          over: all.filter((e) => { const q = e.getBoundingClientRect(); return q.width > 1 && (q.right > b.right + 1 || q.left < b.left - 1 || (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline')); }).map((e) => e.className || e.tagName),
          small: [...c.querySelectorAll('a, button, select')].filter((e) => e.getBoundingClientRect().height < 43.5).length,
          thin: [...c.querySelectorAll('.ai-shops-info')].filter((e) => e.offsetWidth < 85).length,
          tiny: [...c.querySelectorAll('*')].filter((e) => [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).length };
      }, CARD);
      check(r.page && !r.new && !r.over.length && !r.small && !r.thin && !r.tiny, `${width} ${lang} ${name}: fits, 44px targets, readable text ` + JSON.stringify(r));
      check(t.errors.length === 0, `${width} ${lang} ${name}: no errors under the CSP ` + t.errors.join());
      if (SHOTS) await (await t.p.$('#ai-answer')).screenshot({ path: `${SHOTS}/shops-${width}-${lang}-${name}${dark ? '-dark' : ''}.png` });
      await t.ctx.close();
    }
  };
  for (const part of [near, far, partners, choose, places, broken]) await part();
  await Promise.all([[1280, 'ms', 0, 0], [390, 'ms', 0, 0], [320, 'en', 0, 1], [390, 'en', 1, 0], [700, 'ms', 1, 1]].map(layout));
  await browser.close();
  if (failures.length) { console.error('\n' + failures.length + ' failed'); process.exit(1); }
  console.log('\nall passed');
})();
