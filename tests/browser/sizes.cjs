// Mobile round PR 2: on phones every tap target is at least 44px, text is at
// least 13px (body copy 14px), and nothing scrolls sideways at 320px.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

// Every view and the states inside it a student reaches on a phone.
const STATES = [
  ['dashboard', (p) => p.evaluate(() => app.switchTab('dashboard'))],
  ['explore/reviews', (p) => p.evaluate(() => app.switchTab('explore'))],
  ['explore/filter-sheet', async (p) => { await p.evaluate(() => app.switchTab('explore')); await p.click('#filter-open'); }],
  ['explore/shops', async (p) => { await p.evaluate(() => app.switchTab('explore')); await p.evaluate(() => app.switchTab('explore', 'shops')); }],
  ['explore/models', async (p) => { await p.evaluate(() => app.switchTab('explore')); await p.evaluate(() => app.switchTab('explore', 'models')); await p.waitForSelector('#pane-models .model-card'); }],
  ['share/step1', (p) => p.evaluate(() => { app.switchTab('share'); app.showShareStep(1); })],
  ['share/step2', (p) => p.evaluate(() => { app.switchTab('share'); app.showShareStep(2); })],
  ['share/step3', (p) => p.evaluate(() => { app.switchTab('share'); app.showShareStep(3); })],
  ['quickmatch', (p) => p.evaluate(() => app.switchTab('quickmatch'))],
  ['compare', (p) => p.evaluate(() => app.switchTab('compare'))],
  ['qa', (p) => p.evaluate(() => app.switchTab('qa'))],
];

// Runs in the page: returns "too small" findings, grouped by a readable selector.
function audit() {
  // Labels and credits, not body copy: the spec allows 13px for these.
  const FINE_PRINT = '.user-info p, .footer-note, #model-attrib, #model-freshness, #shop-attrib, .qm-caveat';
  const visible = (el) => {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && el.closest('[hidden], .hidden') === null && el.getClientRects().length > 0;
  };
  const name = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) return s + '#' + el.id.replace(/-\d+$/, '-N');
    const c = [...el.classList].filter((x) => !/^(active|is-|hidden)/.test(x)).slice(0, 2);
    if (c.length) s += '.' + c.join('.');
    if (el.type && el.tagName === 'INPUT') s += `[type=${el.type}]`;
    return s;
  };
  const out = {};
  const add = (key, detail) => { (out[key] = out[key] || []).push(detail); };

  // Tap targets. A checkbox/radio is judged by its label (the real target).
  const targets = document.querySelectorAll('a[href], a[role=button], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab]');
  for (let el of targets) {
    if (el.closest('#ai-panel') && !document.body.classList.contains('ai-open')) continue;
    if (el.matches('input[type=checkbox], input[type=radio]')) el = el.closest('label') || document.querySelector(`label[for="${el.id}"]`) || el;
    if (!visible(el)) continue;
    // Map pins and the map's credit line: the shop list beside the map is the
    // same content at full size (WCAG 2.5.8 equivalent-control exception).
    if (el.closest('.leaflet-marker-pane, .leaflet-control-attribution')) continue;
    if (el.closest('.hp-field')) continue;   // off-screen spam trap, never seen or tapped
    // A link inside running text is exempt (WCAG 2.5.8 inline exception).
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.parentElement.closest('p, li, td, dd')) continue;
    const r = el.getBoundingClientRect();
    const iconOnly = el.textContent.trim().length <= 2;
    if (r.height < 43.5) add(`target height ${name(el)}`, Math.round(r.height));
    else if (iconOnly && r.width < 43.5) add(`target width ${name(el)}`, Math.round(r.width));
  }

  // Text sizes: any text node under 13px; body copy (p, li, td, dd) under 14px.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode; if (!t.textContent.trim()) continue;
    const el = t.parentElement; if (seen.has(el) || !visible(el)) continue;
    if (el.closest('.sr-only, svg, canvas, #ai-panel, script, style')) continue;
    seen.add(el);
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 12.95) add(`text ${name(el)}`, fs);
    else if (fs < 13.95 && el.matches('p, li, td, dd') && !el.matches(FINE_PRINT) && el.textContent.trim().length > 60) add(`body text ${name(el)}`, fs);
  }
  // Expandable rows keep their disclosure triangle (display: list-item).
  for (const sm of document.querySelectorAll('summary')) {
    if (visible(sm) && getComputedStyle(sm).display !== 'list-item') add(`summary lost its marker ${name(sm.parentElement)}`, getComputedStyle(sm).display);
  }
  return out;
}

(async () => {
  const browser = await chromium.launch();
  const all = {};
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, colorScheme: scheme });
    await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
      ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
      : r.abort());
    await ctx.route(/shopee|susercontent|openstreetmap/, (r) => r.abort());
    await serveFixtureApi(ctx); // reviews and Q&A come from the API only
    const p = await ctx.newPage();
    await p.goto(SITE + '/index.html');
    await p.waitForTimeout(800);
    for (const [label, go] of STATES) {
      await p.keyboard.press('Escape');
      await go(p); await p.waitForTimeout(250);
      const found = await p.evaluate(audit);
      for (const [k, v] of Object.entries(found)) { all[k] = all[k] || { views: new Set(), values: new Set() }; all[k].views.add(label); v.forEach((x) => all[k].values.add(x)); }
    }
    await ctx.close();
  }
  const keys = Object.keys(all).sort();
  for (const k of keys) console.log(`FAIL ${k} = ${[...all[k].values].slice(0, 4).join('/')}px in ${[...all[k].views].slice(0, 4).join(', ')}${all[k].views.size > 4 ? ` +${all[k].views.size - 4}` : ''}`);
  check(keys.length === 0, `360px: every tap target >= 44px and text >= 13px (body 14px) [${keys.length} problems]`);

  // 320px: no sideways scroll in any state.
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 } });
  await ctx.route(/railway\.app|shopee|susercontent|openstreetmap/, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(800);
  for (const [label, go] of STATES) {
    await p.keyboard.press('Escape'); await go(p); await p.waitForTimeout(200);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `320px ${label}: no sideways scroll (${over}px over)`);
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
