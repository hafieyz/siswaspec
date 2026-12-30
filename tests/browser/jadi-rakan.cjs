// "Jadi Rakan SiswaSpecs" (rakan shops plan, 2026-12-24; bento page
// 2026-12-25): one page for shop owners, one language at a time. It carries
// what a shop gets, the joining rules, the trust rules, small examples to try, and the
// application form (rakan-form.cjs). Nothing here reaches the real API.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const { noteShown, neverBlank } = require('./motion-chat.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS;
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim().replace('; upgrade-insecure-requests', '');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const SAYS = [
  ['the label and the place above the list', /di atas senarai[\s\S]*label Rakan SiswaSpecs/i, /above the list[\s\S]*SiswaSpecs partner label/i],
  ['the buttons', /WhatsApp, arah dan telefon/i, /WhatsApp, directions and call/i],
  ['the profile', /foto, waktu buka, servis dan harga bermula/i, /photos, opening hours, services and starting prices/i],
  ['an offer only if they want one', /tawaran pelajar, jika anda mahu/i, /student offer, if you want one/i],
  ['the monthly report', /laporan setiap bulan/i, /report every month/i],
  ['we help set up', /anda beri maklumat, kami siapkan/i, /you give us the details, we prepare/i],
  ['SSM', /berdaftar dengan SSM/i, /registered with SSM/i],
  ['an address that can be checked', /alamat kedai atau alamat SSM yang boleh disahkan/i, /a shop address or SSM address we can check/i],
  ['clear starting prices', /harga bermula yang jelas/i, /clear starting prices/i],
  ['a quote before repairs', /sebut harga sebelum/i, /quote before/i],
  ['paid shops are labelled', /dilabel dengan jelas/i, /clearly labelled/i],
  ['payment changes no review or order', /tidak mengubah ulasan, cadangan laptop atau susunan kedai terdekat/i, /never changes reviews, laptop suggestions or the nearest-first order/i],
  ['the label can be taken back', /ditarik balik/i, /taken away/i],
  ['unused months are refunded', /dipulangkan/i, /refunded/i],
  ['no promised number of customers', /tidak menjanjikan bilangan pelanggan/i, /can't promise how many customers/i],
  ['every shop is listed free', /senarai biasa kekal percuma/i, /ordinary list stays free/i],
  ['the numbers are examples', /nombor contoh sahaja/i, /example numbers only/i],
  ['the partner login', /log masuk rakan/i, /partner login/i],
];

async function open(browser, { width = 1280, scheme = 'light', reduce = false, js = true, hash = '', stored, before } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, reducedMotion: reduce ? 'reduce' : 'no-preference', javaScriptEnabled: js, geolocation: { latitude: 3.13, longitude: 101.74 }, permissions: ['geolocation'] });
  const sent = [];
  await ctx.route(/railway\.app/, (r) => { sent.push(r.request().postDataJSON()); r.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }); });
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
  await ctx.route(/jadi-rakan\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  if (stored) await ctx.addInitScript((v) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('siswaSpecs_lang', v); } }, stored);
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (before) await before(p);
  await p.goto(SITE + '/jadi-rakan.html' + hash);
  return { ctx, p, errors, sent, s: (lang, sel) => p.locator(`section[lang="${lang}"] ${sel}`) };
}
const pick = (p, lang) => p.locator(`label[for="lang-${lang}"]`).click();
const shown = (p) => Promise.all(['ms', 'en'].map((l) => p.locator(`main section[lang="${l}"]`).isVisible())).then((v) => v.join());
const settled = (p) => p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));

const parts = {
  async words(browser) {
    for (const [scheme, width] of [['light', 1280], ['dark', 390], ['light', 320], ['dark', 768]]) {
      const { ctx, p, errors } = await open(browser, { scheme, width, reduce: true });
      const at = `${scheme} ${width}px:`;
      for (const [lang, i, h1] of [['ms', 1, 'Jadi Rakan SiswaSpecs'], ['en', 2, 'Become a SiswaSpecs partner']]) {
        await pick(p, lang);
        const s = await p.evaluate(() => ({
          lang: document.documentElement.lang, text: document.querySelector('main').innerText,
          h1: [...document.querySelectorAll('h1')].filter((e) => e.offsetParent).map((e) => e.textContent.trim()),
          canonical: document.querySelector('link[rel="canonical"]').href, theme: document.documentElement.dataset.theme,
          over: document.documentElement.scrollWidth > innerWidth,
          small: [...document.querySelectorAll('button, main a, .doc-bar label, main label')].filter((e) => e.offsetParent && !e.closest('.rf') && e.getBoundingClientRect().height < 43.5).map((e) => e.className || e.textContent),
          weights: [...new Set([...document.querySelectorAll('main *')].filter((e) => e.offsetParent).map((e) => getComputedStyle(e).fontWeight))],
        }));
        check(s.lang === lang && s.h1.join() === h1 && s.canonical === 'https://siswaspecs.com/jadi-rakan.html' && s.theme === scheme, `${at} ${lang} page (${s.h1})`);
        // No price and no free months on this page (owner, 2026-12-28), the mascot's lines included.
        const said = s.text + (await p.locator(`section[lang="${lang}"] .rj-pal`).getAttribute('data-lines'));
        check(!/RM30\b|RM300|3 bulan|3 months|DuitNow|tempoh percuma|free months/i.test(said), `${at} ${lang} says no price or free months`);
        const lost = SAYS.filter((w) => !w[i].test(s.text)).map((w) => w[0]);
        check(!lost.length, `${at} ${lang} says everything (missing: ${lost.join(', ') || 'nothing'})`);
        check(!/[—·]|afiliat|affiliate/i.test(s.text), `${at} ${lang} plain wording`);
        check(!s.over && !s.small.length && s.weights.length <= 3, `${at} ${lang} fits, 44px targets, three weights at most (${JSON.stringify([s.over, s.small, s.weights])})`);
        await p.waitForTimeout(150); // styles.css turns every change into a one-frame transition here
        await p.evaluate(axe);
        const bad = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].any[0]?.message)));
        check(!bad.length, `${at} ${lang} axe finds nothing (${bad.join(', ')})`);
        if (SHOTS) await p.screenshot({ path: `${SHOTS}/join-${width}-${scheme}-${lang}.png`, fullPage: true });
      }
      const links = await p.evaluate(() => ({
        forms: [...document.querySelectorAll('.rakan-form')].map((b) => [b.previousElementSibling.id, b.closest('section').lang, !!b.querySelector('form')]),
        jumps: [...document.querySelectorAll('.rj-acts a[href^="#"], .rf-tick a[href^="#"]')].map((a) => !!document.querySelector(a.getAttribute('href'))),
        ids: [...document.querySelectorAll('[id]')].map((e) => e.id).filter((id, i, all) => all.indexOf(id) !== i),
      }));
      check(JSON.stringify(links.forms) === '[["mohon","ms",true],["apply","en",true]]' && links.jumps.length === 4 && links.jumps.every(Boolean) && !links.ids.length, `${at} one form per language, links to it and to the rules work, no id twice (${links.ids})`);
      check(errors.length === 0, `${at} no errors under the real CSP (${errors.join(' | ')})`);
      await ctx.close();
    }
  },

  // Never both languages at once: that is what the owner saw in a mockup whose
  // button needed a script.
  async language(browser) {
    for (const [hash, stored, want] of [['', '', 'ms'], ['#english', '', 'en'], ['#apply', '', 'en'], ['#terms', '', 'en'], ['', 'en', 'en'], ['#mohon', 'en', 'ms'], ['#syarat', 'en', 'ms']]) {
      const { ctx, p } = await open(browser, { hash, stored });
      check(await shown(p) === (want === 'ms' ? 'true,false' : 'false,true') && await p.evaluate(() => document.documentElement.lang) === want, `opened with "${hash}", remembered "${stored}": only ${want}`);
      if (hash === '#english') check(await p.evaluate(() => scrollY) === 0, 'the English link opens at the top of the page');
      if (hash === '#apply') check(await p.evaluate(() => { const y = document.getElementById('apply').getBoundingClientRect().top; return y >= 0 && y < 200; }), 'a link to the English form lands on it');
      await ctx.close();
    }
    const { ctx, p } = await open(browser);
    await p.locator('#lang-ms').focus(); await p.keyboard.press('ArrowRight');
    check(await shown(p) === 'false,true', 'the arrow keys change the language');
    check(await p.evaluate(() => [localStorage.siswaSpecs_lang, document.title, document.querySelector('.logo').getAttribute('href')].join('|')) === 'en|Become a SiswaSpecs partner | For computer shops|/en/', 'the choice is remembered, and the title and the way home follow');
    await p.reload();
    check(await shown(p) === 'false,true', 'and it stays after a reload');
    await ctx.close();
    const o = await open(browser, { js: false, width: 390 });
    check(await shown(o.p) === 'true,false', 'without JavaScript: only Malay');
    await pick(o.p, 'en');
    check(await shown(o.p) === 'false,true' && await o.s('en', '.rj-cell').first().evaluate((e) => getComputedStyle(e).opacity) === '1', 'without JavaScript: the button still changes the language, and every card shows');
    check(!await o.p.locator('.theme-toggle').isVisible(), 'without JavaScript: no dark button that would do nothing');
    await ctx.close(); await o.ctx.close();
  },

  async theme(browser) {
    const { ctx, p } = await open(browser);
    const b = p.locator('.theme-toggle');
    const now = () => p.evaluate(() => [document.documentElement.dataset.theme, document.querySelector('.theme-toggle').getAttribute('aria-pressed'), localStorage.siswaSpecs_theme, document.querySelector('.theme-toggle').getAttribute('aria-label')].join());
    check(await now() === 'light,false,,Mod gelap', `light to begin with (${await now()})`);
    await b.click();
    check(await now() === 'dark,true,dark,Mod gelap', 'the button turns the page dark and the site remembers');
    await p.reload(); await pick(p, 'en');
    check(await now() === 'dark,true,dark,Dark mode', `still dark after a reload and in English (${await now()})`);
    await ctx.close();
  },

  async examples(browser) {
    for (const js of [true, false]) {
      const { ctx, p, s, sent } = await open(browser, { js, width: 390 });
      const at = js ? '' : 'without JavaScript: ';
      const tag = () => s('ms', '.rj-tag').evaluate((e) => getComputedStyle(e).visibility);
      const order = () => s('ms', '.rj-order b').allTextContents().then((t) => t.join());
      const before = await order();
      check(await tag() === 'hidden', `${at}no label before the shop pays`);
      await s('ms', '.rj-switch').click();
      check(await tag() === 'visible' && await order() === before && await s('ms', '.rj-same').innerText() === 'Label muncul. Susunan kedai terdekat tetap sama.', `${at}paying adds the label and moves nobody`);
      await s('ms', '.rj-switch').click();
      check(await tag() === 'hidden', `${at}and it can be turned off again`);
      const panes = () => s('ms', '.rj-pane').evaluateAll((all) => all.map((e) => !!e.offsetParent).join());
      const seen = [await panes()];
      for (const n of [1, 2]) { await s('ms', '.rj-tabs label').nth(n).click(); seen.push(await panes()); }
      check(seen.join(' ') === 'true,false,false false,true,false false,false,true', `${at}photo, hours and prices take turns (${seen.join(' ')})`);
      await s('ms', '.rj-code').click();
      check(await s('ms', '.rj-code input, input.rj-code-on').first().isChecked(), `${at}the code opens`);
      check(sent.length === 0, `${at}trying the examples sends nothing`);
      await ctx.close();
    }
    const { ctx, p, s } = await open(browser);
    const n = () => s('ms', '[data-row="0"] dd').innerText();
    const from = Number(await n());
    for (let i = 0; i < 3; i++) await s('ms', '.rj-tap').first().click();
    check(Number(await n()) === from + 3 && await s('ms', '[data-row="0"] progress').evaluate((e) => e.value) === from + 3 && await s('en', '[data-row="0"] dd').textContent() === String(from), 'every press counts once in the example report');
    check(await s('ms', '.rj-said').textContent() === `WhatsApp: ${from + 3} dalam laporan contoh`, 'and is told to screen readers');
    await ctx.close();
  },

  async mascot(browser) {
    const { ctx, p, s, errors } = await open(browser, { before: noteShown });
    const canvas = s('ms', '.rj-pal canvas');
    await canvas.waitFor({ state: 'visible' });
    const [solid, shown] = await neverBlank(p, 1);
    check(solid, `the mascot is drawn before it is shown, so it never blinks (${shown})`);
    const frame = () => canvas.evaluate((c) => c.toDataURL());
    const a = await frame(); await p.waitForTimeout(400);
    check(await frame() !== a, 'the mascot moves');
    const say = s('ms', '.rj-say'); const lines = new Set([await say.innerText()]);
    for (let i = 0; i < 2; i++) { await s('ms', '.rj-pal').click(); lines.add(await say.innerText()); }
    check(lines.size === 3, `each tap says something new (${[...lines].join(' / ')})`);
    await pick(p, 'en');
    await s('en', '.rj-pal canvas').waitFor({ state: 'visible' });
    check(true, 'and it moves in English too');
    const sheets = await p.evaluate(() => performance.getEntriesByType('resource').filter((r) => /siswa-mascot[^/]*\.webp/.test(r.name) && !/still/.test(r.name)).length);
    const react = await p.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.js$/.test(r.name)).map((r) => r.name.split('/').pop()));
    check(sheets <= 2 && !react.some((n) => /mount|react/i.test(n)), `no React on this page (${react.join(', ')})`);
    check(!errors.length, `no errors (${errors.join(' | ')})`);
    await ctx.close();
    const r = await open(browser, { reduce: true });
    await r.s('ms', '.rj-pal canvas').waitFor({ state: 'visible' });
    const c = r.s('ms', '.rj-pal canvas'); const x = await c.evaluate((e) => e.toDataURL()); await r.p.waitForTimeout(400);
    check(await c.evaluate((e) => e.toDataURL()) === x && await r.p.evaluate(() => document.getAnimations().length) === 0, 'reduced motion: everything holds still');
    check(await r.p.$$eval('.rj-cell', (e) => e.every((y) => getComputedStyle(y).opacity === '1')), 'reduced motion: every card shows at once');
    await r.ctx.close();
  },

  async reveal(browser) {
    const { ctx, p, s } = await open(browser);
    const last = s('ms', '.rj-cell').last();
    check(await last.evaluate((e) => getComputedStyle(e).opacity) === '0', 'a card further down waits');
    await last.scrollIntoViewIfNeeded();
    const shown = await last.elementHandle().then((e) => p.waitForFunction((x) => getComputedStyle(x).opacity === '1', e, { timeout: 5000 })).then(() => true, () => false);
    check(shown, 'and arrives when it is scrolled to');
    await ctx.close();
    const o = await open(browser, { hash: '#mohon' });
    await o.p.waitForTimeout(400); await settled(o.p);
    check(await o.s('ms', '.rj-cell').evaluateAll((e) => e.every((x) => getComputedStyle(x).opacity === '1')), 'nothing above a jump stays hidden');
    await o.ctx.close();
  },

  // Someone who changes language half way keeps what they typed.
  async carry(browser) {
    const { ctx, p, s, sent, errors } = await open(browser, { width: 390 });
    const f = s('ms', 'form'), g = s('en', 'form');
    for (const [k, v] of Object.entries({ shopName: '<b>Kedai</b>', address: '12, Jalan Contoh', area: 'Cheras', ssm: '202601012345', contactName: 'Contoh' })) await f.locator(`[name="${k}"]`).fill(v);
    await f.locator('[name="state"]').selectOption('Selangor');
    await f.locator('[name="services"][value="ssd"]').check();
    await f.locator('.sp-open').click();
    await p.locator('.sp-pick .leaflet-tile-loaded').first().waitFor();
    await p.locator('.sp-me').click(); await p.locator('.sp-use:enabled').click();
    await f.locator('button[type="submit"]').click();
    check(await f.locator('.rf-error:not([hidden])').count() === 3, 'Malay form: three things left to fix');
    await pick(p, 'en');
    const got = await g.evaluate((e) => [...['shopName', 'address', 'area', 'ssm', 'contactName', 'state'].map((k) => e.elements[k].value), [...e.querySelectorAll('[name="services"]:checked')].map((x) => x.value).join()].join('|'));
    check(got === '<b>Kedai</b>|12, Jalan Contoh|Cheras|202601012345|Contoh|Selangor|ssd', `English form: everything typed is there (${got})`);
    check(/Location marked/.test(await g.textContent()) && await g.locator('.rf-error:not([hidden])').count() === 0 && !await g.locator('.rf-summary').isVisible(), 'the pin too, and no Malay complaints');
    await g.locator('.sp-still .leaflet-tile-loaded').first().waitFor();
    await g.locator('[name="whatsapp"]').fill('012-345 6789');
    await pick(p, 'ms');
    check(await f.locator('[name="whatsapp"]').inputValue() === '012-345 6789', 'and back again');
    for (const k of ['agreeRules', 'agreeStore']) await f.locator(`[name="${k}"]`).check();
    await pick(p, 'en');
    await g.locator('button[type="submit"]').click();
    await s('en', '.celebrate').waitFor();
    check(sent.length === 1 && sent[0].shopName === '<b>Kedai</b>' && sent[0].lat === 3.13 && sent[0].area === 'Cheras, Selangor', 'it is sent once, with the pin');
    await pick(p, 'ms');
    check(await s('ms', '.celebrate').isVisible() && await p.locator('form').count() === 0 && /Permohonan diterima/.test(await s('ms', '.celebrate').textContent()), 'and the other language says it was received, not an empty form');
    check(!errors.length, `no errors (${errors.join(' | ')})`);
    await ctx.close();
  },

  async links(browser) {
    for (const [from, href, text] of [['/index.html', '/jadi-rakan.html', 'Jadi Rakan SiswaSpecs'], ['/en/', '/jadi-rakan.html#english', 'Become a SiswaSpecs partner']]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
      const p = await ctx.newPage();
      await p.goto(SITE + from);
      const links = await p.$$eval('.footer-about a, #shop-join', (els) => els.map((a) => [a.getAttribute('href'), a.textContent.trim()]));
      check(links.length === 2 && links.every(([h, t]) => h === href && t === text), `${from}: linked from the shop list and the footer (${JSON.stringify(links)})`);
      await ctx.close();
    }
  },
};

(async () => {
  const browser = await chromium.launch();
  const only = (process.env.ONLY || '').split(' ').filter(Boolean);
  await Promise.all(Object.entries(parts).filter(([n]) => !only.length || only.includes(n)).map(([n, run]) => run(browser).catch((e) => check(false, `${n}: ${e.message.split('\n')[0]}`))));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)\n${failures.join('\n')}` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
