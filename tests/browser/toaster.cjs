// Toasts are Sonner (owner, 2026-12-07): the "toaster" island shows every
// app.showToast message as a Sonner card, with its action button ("Buat
// asal", "Batal"). The old #toast stays as the fallback, used until the
// island has mounted or if it fails to load (ADR 0007). Sonner's own inline
// <style> is stripped at build time and its stylesheet ships as a file, so
// the CSP stays as it is.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const sonner = (p) => p.evaluate(() => {
  // The newest toast is the one in front (Sonner lists it first).
  const t = document.querySelector('[data-sonner-toast][data-front="true"]:not([data-removed="true"])');
  if (!t) return null;
  const r = t.getBoundingClientRect();
  const btn = t.querySelector('[data-button]');
  return { text: t.querySelector('[data-title]')?.textContent, btn: btn && btn.textContent, bottom: Math.round(r.bottom), bg: getComputedStyle(t).backgroundColor };
});
const tokenColour = (p, token) => p.evaluate((tk) => { const d = document.createElement('div'); d.style.background = `var(${tk})`; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; }, token);

async function open(browser, { width, theme, blockIsland = false }) {
  const ctx = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: theme });
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  if (blockIsland) await ctx.route(/\/islands\/c\/Toaster-[^/]+\.js$/, (r) => r.abort());
  await ctx.route(/\/index\.html$/, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } }); });
  const p = await ctx.newPage();
  await p.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI)); });
  await p.goto(SITE + '/index.html#/dashboard');
  await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
  return { ctx, p };
}

(async () => {
  const browser = await chromium.launch();
  for (const [width, theme] of [[1280, 'light'], [390, 'dark']]) {
    const tag = `${width}px ${theme}`;
    const { ctx, p } = await open(browser, { width, theme });
    await p.waitForFunction(() => document.querySelector('[data-island="toaster"]')?.dataset.islandState === 'mounted', null, { timeout: 15000 }).catch(() => {});
    check(await p.$eval('[data-island="toaster"]', (e) => e.dataset.islandState) === 'mounted', `${tag}: the toaster island mounts`);

    await p.evaluate(() => app.showToast('Ditambah ke ruang perbandingan.'));
    await p.waitForTimeout(500);
    let s = await sonner(p);
    check(s && s.text === 'Ditambah ke ruang perbandingan.', `${tag}: a message shows as a Sonner toast (${JSON.stringify(s)})`);
    check(await p.evaluate(() => !document.getElementById('toast').classList.contains('show')), `${tag}: the old toast stays hidden`);
    check(s && s.bg === await tokenColour(p, '--card'), `${tag}: the toast uses the site's card colour (${s && s.bg})`);
    if (width < 600) {
      const navTop = await p.$eval('.bottom-nav', (e) => Math.round(e.getBoundingClientRect().top));
      check(s && s.bottom <= navTop, `${tag}: the toast sits above the bottom bar (${s && s.bottom} vs ${navTop})`);
    }

    await p.evaluate(() => { window.__undone = 0; app.showToast('Perbualan dipadam', { label: 'Buat asal', onClick: () => { window.__undone++; } }); });
    await p.waitForTimeout(500);
    s = await sonner(p);
    check(s && s.text === 'Perbualan dipadam' && s.btn === 'Buat asal', `${tag}: an action shows as the toast's button (${JSON.stringify(s)})`);
    // The button is outlined (owner, 2026-12-08): the accent-deep border and
    // text on the card, not a solid amber pill like the page's main action.
    const btn = await p.$eval('[data-sonner-toast][data-front="true"] [data-button]', (b) => { const s = getComputedStyle(b), r = b.getBoundingClientRect(); return { bg: s.backgroundColor, border: s.borderTopColor, bw: s.borderTopWidth, color: s.color, h: Math.round(r.height) }; });
    const deep = await p.evaluate(() => { const d = document.createElement('div'); d.style.color = 'var(--accent-deep)'; document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); return c; });
    check(btn.bg === 'rgba(0, 0, 0, 0)' && btn.border === deep && btn.bw !== '0px' && btn.color === deep, `${tag}: the toast's button is outlined in the accent colour (${JSON.stringify(btn)} vs ${deep})`);
    check(btn.h >= 36, `${tag}: and still easy to tap (${btn.h}px)`);
    await p.click('[data-sonner-toast][data-front="true"] [data-button]');
    await p.waitForTimeout(700);
    check(await p.evaluate(() => window.__undone) === 1, `${tag}: the button runs its action once`);
    check(!(await p.$('[data-sonner-toast]:not([data-removed="true"]) [data-button]')), `${tag}: and the toast closes`);

    await p.evaluate(() => app.showToast('Perbualan dipadam', { label: 'Buat asal', onClick: () => {} }));
    if (width > 600) {
      // A toast with a button stays 8 seconds (was 6; owner, 2026-12-08).
      await p.mouse.move(5, 5);
      await p.waitForTimeout(7000);
      check(!!(await p.$('[data-sonner-toast]:not([data-removed="true"]) [data-button]')), `${tag}: a toast with a button is still up after 7 seconds`);
    }
    await p.waitForTimeout(400);
    await p.evaluate(() => app.hideToast());
    await p.waitForTimeout(700);
    check(!(await p.$('[data-sonner-toast]:not([data-removed="true"])')), `${tag}: app.hideToast closes it (a new question retires "Buat asal")`);

    check(await p.evaluate(() => window.__csp.length) === 0, `${tag}: no CSP violations (${await p.evaluate(() => window.__csp.join(' | '))})`);
    await ctx.close();
  }

  // The island fails to load: the old toast still works.
  {
    const { ctx, p } = await open(browser, { width: 1280, theme: 'light', blockIsland: true });
    await p.waitForFunction(() => document.querySelector('[data-island="toaster"]')?.dataset.islandState === 'failed', null, { timeout: 15000 }).catch(() => {});
    check(await p.$eval('[data-island="toaster"]', (e) => e.dataset.islandState) === 'failed', 'blocked island: it reports failed');
    await p.evaluate(() => { window.__undone = 0; app.showToast('Perbualan dipadam', { label: 'Buat asal', onClick: () => { window.__undone++; } }); });
    await p.waitForTimeout(300);
    check(await p.evaluate(() => document.getElementById('toast').classList.contains('show') && document.getElementById('toast').textContent.includes('Perbualan dipadam')), 'blocked island: the old toast shows the message');
    await p.click('#toast .toast-action');
    check(await p.evaluate(() => window.__undone) === 1, 'blocked island: its button still works');
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
