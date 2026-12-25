// The mascot where a page has nothing to show (owner, 2026-12-25): Tanya
// Komuniti without questions, Bandingkan without laptops, the empty podium and
// 404. It lands, moves for 12 seconds and stops; opening the page again or a
// tap plays it again. Reduced motion: the still picture only, nothing
// downloaded. And a link straight to a page never shows Utama first.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const SHOTS = process.env.SHOTS;
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const PLACES = [
  { name: 'qa', url: '/#/qa', box: '#qa-list', first: 'Tanya je, senior kampus boleh bantu!', text: /Belum ada soalan/ },
  { name: 'compare', url: '/#/compare', box: '#compare-slots', first: 'Yang mana satu ya? Pilih dulu!', text: /Belum ada laptop dipilih/ },
  { name: 'podium', url: '/#/leaderboard', box: '.podium-island', first: 'Saya jaga tempat ni je!', text: /1/ },
  { name: '404', url: '/404.html', box: 'main', first: 'Eh, kita kat mana ni?', text: /tidak dijumpai/ },
];

async function open(browser, url, o = {}) {
  const ctx = await browser.newContext({ viewport: { width: o.width || 1280, height: 860 }, colorScheme: o.theme || 'light', reducedMotion: o.calm ? 'reduce' : 'no-preference' });
  await ctx.route(/railway\.app|cloudflareinsights|makakami/, (r) => r.abort());
  await ctx.route(/railway\.app\/api\/(submissions|qa)$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  if (o.holdApp) await ctx.route(/\/app\.js$/, async (r) => { await o.holdApp; r.continue(); });
  await ctx.route((u) => /^\/(en\/)?$|\.html$/.test(u.pathname) && u.origin === SITE, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  p.sheets = []; p.errors = [];
  p.on('request', (r) => { if (/mascot-move-/.test(r.url())) p.sheets.push(r.url()); });
  p.on('pageerror', (e) => p.errors.push(String(e)));
  await p.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => { throw new Error('CSP ' + e.violatedDirective + ' ' + e.blockedURI); }));
  await p.goto(SITE + url, { waitUntil: o.holdApp ? 'commit' : 'load' });
  return p;
}
const picture = (p, box) => p.$eval(`${box} .empty-pal canvas`, (c) => c.toDataURL());

async function place(browser, { name, url, box, first, text }, width, theme) {
  const tag = `${name} ${width}px ${theme}`;
  const p = await open(browser, url, { width, theme });
  await p.waitForSelector(`${box} .empty-pal-tap`, { timeout: 10000 }); // not its img: hidden once it moves
  check(await p.textContent(`${box} .empty-pal-say`) === first && text.test(await p.textContent(box)), `${tag}: the mascot and its first line`);
  await p.$eval(`${box} .empty-pal`, (e) => e.scrollIntoView({ block: 'center' }));
  const live = await p.waitForSelector(`${box} .empty-pal.is-live`, { timeout: 8000 }).then(() => true, () => false);
  const a = await picture(p, box); await p.waitForTimeout(700);
  check(live && a !== await picture(p, box), `${tag}: it moves`);
  check(p.sheets.length === 1, `${tag}: one mood downloaded (${p.sheets.length})`);
  // Owner, 2026-12-25: the words stay on one row.
  const rows = () => p.$eval(`${box} .empty-pal-say`, (e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; });
  const n = [await rows()];
  for (let i = 0; i < 2; i++) { await p.click(`${box} .empty-pal-tap`); await p.waitForTimeout(350); n.push(await rows()); }
  check(n.every((x) => x === 1), `${tag}: every line fits on one row (${n})`);
  await p.click(`${box} .empty-pal-tap`); await p.waitForTimeout(350);
  await p.click(`${box} .empty-pal-tap`);
  check(await p.textContent(`${box} .empty-pal-say`) !== first, `${tag}: a tap changes the words`);
  const m = await p.evaluate((b) => { const t = document.querySelector(b + ' .empty-pal-tap').getBoundingClientRect(), s = document.querySelector(b + ' .empty-pal-say').getBoundingClientRect(); return { tap: Math.min(t.width, t.height), over: document.documentElement.scrollWidth - document.documentElement.clientWidth, in: s.left >= 0 && s.right <= innerWidth, gold: [...document.querySelectorAll('.view-section:not(.hidden) .btn-primary, .not-found .btn-primary')].filter((e) => e.offsetParent).length }; }, box);
  check(m.tap >= 44 && m.over <= 0 && m.in && m.gold <= 1, `${tag}: fits, no sideways scroll, one gold button at most (${JSON.stringify(m)})`);
  if (SHOTS) { await p.waitForTimeout(900); await p.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` }); }
  check(p.errors.length === 0, `${tag}: no page or CSP errors (${p.errors.join(' | ')})`);
  await p.context().close();
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(PLACES.map(async (w) => { await place(browser, w, 1280, 'light'); await place(browser, w, 390, 'dark'); await place(browser, w, 320, 'light'); }));

  // It stops, and plays again when the page is opened again.
  {
    const p = await open(browser, '/#/compare', {});
    const box = '#compare-slots';
    await p.waitForSelector(`${box} .empty-pal.is-live`);
    await p.waitForTimeout(12500);
    const a = await picture(p, box); await p.waitForTimeout(400);
    check(a === await picture(p, box), 'after 12 seconds it stands still');
    await p.evaluate(() => { location.hash = '#/qa'; });
    await p.waitForSelector('#qa-list .empty-pal.is-live');
    await p.waitForTimeout(12500);
    await p.evaluate(() => { location.hash = '#/explore'; }); await p.waitForTimeout(500);
    await p.evaluate(() => { location.hash = '#/qa'; }); await p.waitForTimeout(900);
    const b = await picture(p, '#qa-list'); await p.waitForTimeout(500);
    check(b !== await picture(p, '#qa-list'), 'opened again, it plays again');
    await p.context().close();
  }

  // Reduced motion.
  await Promise.all(PLACES.map(async ({ name, url, box }) => {
    const p = await open(browser, url, { calm: true });
    await p.waitForSelector(`${box} .empty-pal img`); await p.waitForTimeout(1200);
    await p.click(`${box} .empty-pal-tap`); await p.waitForTimeout(300);
    const s = await p.$eval(`${box} .empty-pal`, (e) => ({ live: e.classList.contains('is-live'), seen: getComputedStyle(e.querySelector('img')).visibility, moving: e.getAnimations({ subtree: true }).length }));
    check(!s.live && s.seen === 'visible' && !s.moving && p.sheets.length === 0, `${name}, reduced motion: a still picture, nothing downloaded (${JSON.stringify(s)})`);
    await p.context().close();
  }));

  // Utama: its own mascot, none of this one's files.
  {
    const p = await open(browser, '/', {}); let mine = 0;
    p.on('request', (r) => { if (/\/mascot\.js|mascot-(move|talk|look|idle|think)/.test(r.url())) mine++; });
    await p.reload(); await p.waitForTimeout(2000);
    check(mine === 0 && p.sheets.length === 0, `Utama downloads nothing of the empty pages (${mine})`);
    await p.context().close();
  }

  // A direct link shows its own page before app.js arrives.
  for (const [hash, id] of [['#/qa', 'qa'], ['#/share', 'share'], ['#/explore/shops', 'explore'], ['#/leaderboard', 'leaderboard'], ['', 'dashboard'], ['#/nonsense', 'dashboard']]) {
    let release; const holdApp = new Promise((r) => { release = r; });
    const p = await open(browser, '/' + hash, { holdApp });
    await p.waitForSelector('footer', { state: 'attached' }); await p.waitForTimeout(300);
    const shown = () => p.$$eval('.view-section', (v) => v.filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.id.slice(5)).join());
    const before = await shown();
    release();
    await p.waitForFunction(() => typeof app !== 'undefined' && app.state && app._routedOnce, null, { timeout: 10000 });
    const after = await shown();
    await p.evaluate(() => { location.hash = '#/quickmatch'; }); await p.waitForTimeout(700);
    check(before === id && after === id && await shown() === 'quickmatch', `link "${hash}": ${before} at first, ${after} after, and the menu still works`);
    await p.context().close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})().catch((e) => { console.error(e); process.exit(1); });
