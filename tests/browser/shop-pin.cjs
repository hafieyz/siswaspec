// Marking a shop on the map (shop-pin.js) in the Jadi Rakan form: what can be
// used as a position, "use my location", and a map that will not load.
// Map pictures and the API are faked; nothing reaches the real ones.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS;
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim().replace('; upgrade-insecure-requests', '');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const UPTM = { latitude: 3.1276, longitude: 101.7374 };

async function open(browser, { width = 390, height = 800, scheme = 'light', at, tiles = 'ok', script = 'ok' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce', hasTouch: width < 760, ...(at ? { geolocation: at, permissions: ['geolocation'] } : {}) });
  const net = { sent: [], tiles, script, leaflet: 0, tile: 0, referer: null };
  await ctx.route(/railway\.app/, (r) => { net.sent.push(r.request().postDataJSON()); r.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }); });
  await ctx.route(/tile\.openstreetmap\.org/, async (r) => { net.tile++; net.referer = (await r.request().allHeaders()).referer; return net.tiles === 'ok' ? r.fulfill({ contentType: 'image/png', body: PNG }) : r.abort(); });
  await ctx.route(/vendor\/leaflet\.js/, (r) => { net.leaflet++; return net.script === 'ok' ? r.continue() : r.abort(); });
  await ctx.route(/jadi-rakan\.html/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await p.goto(SITE + '/jadi-rakan.html');
  const f = p.locator('section[lang="ms"] form');
  return { ctx, p, f, net, errors, box: p.locator('dialog.sp-pick'), use: p.getByRole('button', { name: 'Guna lokasi ini' }), mark: f.getByRole('button', { name: 'Tandakan di peta' }) };
}
const says = (o) => o.box.locator('.sp-says').textContent();
const ready = (o) => o.p.waitForFunction(() => document.querySelector('.sp-pick .leaflet-tile-loaded'));
const zoomIn = async (o, n) => { for (let i = 0; i < n; i++) { await o.p.getByRole('button', { name: 'Zum masuk' }).click(); await o.p.waitForTimeout(60); } };
async function drag(o, dx, dy) {
  const b = await o.box.locator('.sp-area').boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 3;
  await o.p.mouse.move(x, y); await o.p.mouse.down(); await o.p.mouse.move(x + dx, y + dy, { steps: 6 }); await o.p.mouse.up();
  await o.p.waitForTimeout(150);
}
const fill = async (f) => {
  await f.locator('[name="state"]').selectOption('Kuala Lumpur');
  for (const [k, v] of Object.entries({ shopName: 'Kedai Contoh', address: '12, Jalan Contoh', area: 'Cheras', ssm: '202601012345', contactName: 'Contoh', whatsapp: '012-345 6789' })) await f.locator(`[name="${k}"]`).fill(v);
  await f.locator('[name="services"]').first().check();
  for (const k of ['agreeRules', 'agreeStore']) await f.locator(`[name="${k}"]`).check();
};
const send = (f) => f.locator('button[type="submit"]').click();

const parts = {
  async byHand(browser) {
    const o = await open(browser);
    check(o.net.leaflet === 0 && o.net.tile === 0, 'no map is loaded before it is asked for');
    await o.mark.click(); await ready(o);
    check(await o.use.isDisabled() && /Gerakkan peta sehingga/.test(await says(o)), 'the map opens with nothing chosen');
    const b = await o.box.boundingBox();
    check(b.x === 0 && b.y === 0 && b.width === 390 && b.height === 800, `on a phone it fills the screen (${JSON.stringify(b)})`);
    check(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(o.net.referer), `the map pictures learn the site, not the page (${o.net.referer})`);
    await zoomIn(o, 3);
    check(await o.use.isDisabled(), 'zooming alone does not choose where the map opened');
    await drag(o, -120, 40);
    check(await o.use.isEnabled() && /Semak: pin perlu tepat di pintu kedai/.test(await says(o)), 'moved, at street level: it can be used, with a reminder to check');
    await o.p.getByRole('button', { name: 'Zum keluar' }).click(); await o.p.getByRole('button', { name: 'Zum keluar' }).click();
    check(await o.use.isDisabled() && /Zum masuk/.test(await says(o)), 'too far out: it asks to zoom in');
    await o.p.keyboard.press('Escape'); await o.box.waitFor({ state: 'detached' });
    check(await o.box.count() === 0 && await o.mark.isVisible() && await o.p.evaluate(() => document.activeElement.id) === 'rf-ms-pin', 'Esc closes it, marks nothing, and focus returns to the button');

    await fill(o.f); await send(o.f);
    check(o.net.sent.length === 0 && /Tandakan lokasi kedai di peta/.test(await o.f.locator('.rf-summary').textContent()), 'the form asks for the pin');
    await o.f.locator('.rf-summary a').click();
    check(await o.p.evaluate(() => document.activeElement.id) === 'rf-ms-pin', 'and links to its button');
    await o.mark.click(); await ready(o); await zoomIn(o, 3); await drag(o, -120, 40); await o.use.click();
    await o.f.locator('.sp-still .leaflet-tile-loaded').first().waitFor();
    check(/Lokasi ditanda/.test(await o.f.textContent()) && await o.f.locator('.rf-error:not([hidden])').count() === 0 && await o.f.locator('.sp-far').count() === 0, 'then a small map, "marked", and the error is gone');
    await o.f.getByRole('button', { name: 'Ubah lokasi di peta' }).click(); await ready(o);
    check(await o.use.isEnabled(), 'Change opens on the pin that is there');
    await o.p.getByRole('button', { name: 'Tutup peta' }).click();
    check(/Lokasi ditanda/.test(await o.f.textContent()), 'closing keeps it');
    await send(o.f); await o.p.locator('section[lang="ms"] .celebrate').waitFor();
    const s = o.net.sent[0];
    check(s.lon > 101.7374 && s.lon < 101.742 && s.lat > 3.1276 && s.lat < 3.13 && Object.keys(s).length === 12, `the pin goes with the form (${s.lat}, ${s.lon})`);
    check(o.net.leaflet === 1 && !o.errors.length, `the map code loads once, no errors under the real CSP (${o.errors.join(' | ')})`);
    await o.ctx.close();
  },
  async keyboard(browser) {
    const o = await open(browser, { width: 1280, height: 800 });
    await o.mark.focus(); await o.p.keyboard.press('Enter'); await ready(o);
    const b = await o.box.boundingBox();
    check(b.width === 720 && b.height <= 720, `on a computer it is a window (${JSON.stringify(b)})`);
    await o.box.locator('.sp-map').focus();
    await o.p.keyboard.press('ArrowRight'); await o.p.waitForTimeout(100);
    for (let i = 0; i < 3; i++) { await o.p.keyboard.press('+'); await o.p.waitForTimeout(100); }
    check(await o.use.isEnabled(), 'arrow keys and + are enough');
    await o.use.focus(); await o.p.keyboard.press('Enter');
    check(/Lokasi ditanda/.test(await o.f.textContent()), 'and Enter uses the pin');
    await o.ctx.close();
  },
  async myLocation(browser) {
    const o = await open(browser, { at: { latitude: 3.139, longitude: 101.6869, accuracy: 20 } });
    await o.mark.click(); await ready(o);
    await o.p.getByRole('button', { name: 'Guna lokasi saya' }).click();
    await o.p.waitForFunction(() => !document.querySelector('.sp-use').disabled);
    check(/Semak:/.test(await says(o)), 'my location moves the map and asks to check the door');
    await o.use.click();
    await fill(o.f); await send(o.f); await o.p.locator('section[lang="ms"] .celebrate').waitFor();
    check(Math.abs(o.net.sent[0].lat - 3.139) < 1e-5 && Math.abs(o.net.sent[0].lon - 101.6869) < 1e-5, 'unmoved, the pin is where the phone was');
    await o.ctx.close();
    for (const [what, at] of [['refused', null], ['abroad', { latitude: 1.29, longitude: 98 }]]) {
      const x = await open(browser, { at });
      await x.mark.click(); await ready(x);
      await x.p.getByRole('button', { name: 'Guna lokasi saya' }).click();
      check(await x.p.waitForFunction(() => /tidak dapat dicari/.test(document.querySelector('.sp-says').textContent)).then(() => true, () => false) && await x.use.isDisabled(), `${what}: says so, and the map can still be moved`);
      await x.ctx.close();
    }
  },
  async far(browser) {
    const o = await open(browser, { at: { latitude: 4.2, longitude: 103.4, accuracy: 20 } });
    await o.mark.click(); await ready(o);
    await o.p.getByRole('button', { name: 'Guna lokasi saya' }).click();
    await o.p.waitForFunction(() => !document.querySelector('.sp-use').disabled);
    await o.use.click();
    await o.f.locator('.sp-far').waitFor();
    await fill(o.f); await send(o.f); await o.p.locator('section[lang="ms"] .celebrate').waitFor();
    check(o.net.sent[0].lat === 4.2, 'far from every campus: told about the waiting list, and still accepted');
    await o.ctx.close();
  },
  async noMap(browser) {
    for (const [what, extra] of [['the map code does not load', { script: 'down' }], ['no map picture loads', { tiles: 'down' }]]) {
      const o = await open(browser, extra);
      await o.mark.click();
      await o.p.waitForFunction(() => !document.querySelector('.sp-pick') && /Peta tidak dapat dimuatkan/.test(document.querySelector('section[lang="ms"] form').textContent));
      check(await o.mark.isVisible(), `${what}: said, and it can be tried again`);
      if (extra.script) { o.net.script = 'ok'; await o.mark.click(); await ready(o); check(true, 'the second try works'); await o.p.keyboard.press('Escape'); }
      await fill(o.f); await send(o.f); await o.p.locator('section[lang="ms"] .celebrate').waitFor();
      check(!('lat' in o.net.sent[0]) && Object.keys(o.net.sent[0]).length === 10, `${what}: the form still goes, without a pin`);
      await o.ctx.close();
    }
  },
};
for (const [width, scheme, height] of [[320, 'light', 568], [390, 'dark', 800], [1280, 'light', 800], [844, 'dark', 390]]) {
  parts[`look ${width} ${scheme}`] = async (browser) => {
    const o = await open(browser, { width, scheme, height, at: { ...UPTM, accuracy: 10 } });
    const edges = await o.p.locator('section[lang="ms"] .sp-body').evaluate((e) => { const a = e.getBoundingClientRect(), b = e.querySelector('.sp-open').getBoundingClientRect(); return [b.left - a.left, a.right - b.right]; });
    check(edges.every((n) => Math.abs(n) < 1), `${width} ${scheme}: the button lines up with the boxes (${edges})`);
    await o.mark.click(); await ready(o);
    for (const state of ['closed', 'ready']) {
      if (state === 'ready') { await o.p.getByRole('button', { name: 'Guna lokasi saya' }).click(); await o.p.waitForFunction(() => !document.querySelector('.sp-use').disabled); }
      const s = await o.p.evaluate(() => {
        const box = document.querySelector('.sp-pick'), r = box.getBoundingClientRect();
        const all = [...box.querySelectorAll('button')].map((e) => [e.textContent || e.getAttribute('aria-label'), e.getBoundingClientRect()]);
        const area = document.querySelector('.sp-area').getBoundingClientRect(), m = document.querySelector('.sp-pick .sp-marker').getBoundingClientRect();
        return { small: all.filter(([, b]) => b.height < 43.5 || b.width < 43.5).map(([t]) => t), out: all.filter(([, b]) => b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1).map(([t]) => t), over: box.scrollWidth > box.clientWidth, tip: [Math.round(m.left + 20 - area.left - area.width / 2), Math.round(m.top + 48 - area.top - area.height / 2)] };
      });
      check(!s.small.length && !s.out.length && !s.over && s.tip.every((n) => Math.abs(n) <= 1), `${width}x${height} ${scheme} ${state}: fits, 44px targets, the pin's tip in the middle (${JSON.stringify(s)})`);
      if (SHOTS) await o.p.screenshot({ path: `${SHOTS}/pin-${state}-${width}.png` });
      await o.p.evaluate(axe);
      const bad = await o.p.evaluate(() => axe.run('.sp-pick', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target + ' ' + v.nodes[0].failureSummary)));
      check(!bad.length, `${width} ${scheme} ${state}: axe finds nothing (${bad.join(' | ')})`);
    }
    await o.use.click();
    await o.f.locator('.sp-still .leaflet-tile-loaded').first().waitFor();
    await o.p.evaluate(axe);
    const bad = await o.p.evaluate(() => axe.run('section[lang="ms"] .sp-field', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((v) => v.id + ' ' + v.nodes[0].target)));
    const fit = await o.p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('section[lang="ms"] .sp-field button')].every((e) => e.getBoundingClientRect().height >= 44)]);
    check(!bad.length && fit.every(Boolean), `${width} ${scheme} marked: fits, axe finds nothing (${bad.join(' | ')} ${fit})`);
    if (SHOTS) await o.f.locator('.sp-field').screenshot({ path: `${SHOTS}/pin-marked-${width}.png` });
    await o.ctx.close();
  };
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(Object.entries(parts).map(([name, run]) => run(browser).catch((e) => check(false, `${name} stopped: ${e.message.slice(0, 400)}`))));
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
