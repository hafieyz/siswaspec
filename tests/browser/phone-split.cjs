// Mobile round PR 1: every event and the first chat message say whether the
// window was phone-width (<= 640px), and Teroka Model listing clicks are counted.
const { chromium } = require('playwright');
const { serveFreshModels } = require('../fixtures/fresh-models.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function page(browser, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 } });
  await serveFreshModels(ctx);
  const sent = { events: [], agent: [] };
  await ctx.route(/railway\.app/, async (r) => {
    const url = r.request().url();
    if (url.endsWith('/health')) return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' });
    if (url.endsWith('/event')) { sent.events.push(JSON.parse(r.request().postData())); return r.fulfill({ status: 204 }); }
    if (url.endsWith('/agent')) {
      sent.agent.push(JSON.parse(r.request().postData()));
      return r.fulfill({ status: 200, contentType: 'text/event-stream', headers: { 'access-control-allow-origin': '*' }, body: 'data: {"type":"RUN_STARTED"}\n\ndata: {"type":"RUN_FINISHED"}\n\n' });
    }
    return r.abort();
  });
  await ctx.route(/shopee|susercontent/, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(SITE + '/index.html');
  await p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 5000 }).catch(() => {});
  return { ctx, p, sent, errors };
}

(async () => {
  const browser = await chromium.launch();

  // Phone: hero chip, chat, Model listing
  const phone = await page(browser, 360);
  await phone.p.click('.hero-chip >> nth=0');
  await phone.p.waitForTimeout(600);
  const hero = phone.sent.events.find((e) => e.name === 'hero_prompt');
  check(hero && hero.phone === true, 'phone: hero_prompt sent with phone=true');
  check(phone.sent.agent[0] && phone.sent.agent[0].forwardedProps && phone.sent.agent[0].forwardedProps.phone === true,
    'phone: first chat message has forwardedProps.phone=true');

  await phone.p.keyboard.press('Escape');
  await phone.p.evaluate(() => { app.switchTab('explore'); });
  await phone.p.evaluate(() => app.switchTab('explore', 'models'));
  await phone.p.waitForSelector('#pane-models .model-card a.model-cta', { timeout: 5000 });
  const [popup] = await Promise.all([
    phone.ctx.waitForEvent('page', { timeout: 3000 }).catch(() => null),
    phone.p.click('#pane-models .model-card a.model-cta >> nth=0'),
  ]);
  await phone.p.waitForTimeout(300);
  const listing = phone.sent.events.find((e) => e.name === 'listing_shopee_click');
  check(listing && listing.phone === true, 'phone: listing_shopee_click sent with phone=true');
  check(!!popup, 'phone: the listing still opens Shopee in a new tab');
  check(phone.errors.length === 0, 'phone: no page errors ' + JSON.stringify(phone.errors));

  // Desktop: hero chip and chat say phone=false
  const desk = await page(browser, 1366);
  await desk.p.click('.hero-chip >> nth=0');
  await desk.p.waitForTimeout(600);
  const dHero = desk.sent.events.find((e) => e.name === 'hero_prompt');
  check(dHero && dHero.phone === false, 'desktop: hero_prompt sent with phone=false');
  check(desk.sent.agent[0] && desk.sent.agent[0].forwardedProps.phone === false,
    'desktop: first chat message has forwardedProps.phone=false');
  check(desk.errors.length === 0, 'desktop: no page errors ' + JSON.stringify(desk.errors));

  // Every event body has exactly the two expected fields; a shop tap also
  // carries the laptop id (docs/specs/admin-dashboard-v2.md, "3. Site").
  const all = [...phone.sent.events, ...desk.sent.events];
  const fields = (e) => (/_click$/.test(e.name) && typeof e.laptop === 'string' ? 'laptop,name,phone' : 'name,phone');
  check(all.every((e) => Object.keys(e).sort().join() === fields(e)), 'events carry only name and phone (and a shop tap its laptop id) ' + JSON.stringify(all.map((e) => Object.keys(e).sort().join())));

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
