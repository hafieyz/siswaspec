// Font swap (2026-12-07): the headline re-flowed when Bricolage arrived
// (Lighthouse CLS 0.017), because the fallback was system-ui, which is a
// different, often wider font on every device. Each web font now has a
// fallback face built from local Arial (or a font with the same widths),
// scaled and given the web font's line spacing, so swapping moves nothing.
// Check: Utama laid out with the web fonts blocked matches Utama with them.
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const PARTS = ['#hero h1', '.hero-invite', '#hero-ask', '.hero-chips'];

async function layout(browser, width, height, blockFonts) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
  if (blockFonts) await ctx.route(/\/vendor\/fonts\/.+\.woff2$/, (r) => r.abort());
  const p = await ctx.newPage();
  await p.goto(SITE + '/index.html#/dashboard');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(600);
  const out = await p.evaluate((parts) => {
    const r = {};
    for (const sel of parts) {
      const e = document.querySelector(sel);
      if (!e) continue;
      const b = e.getBoundingClientRect();
      r[sel] = { top: b.top, height: b.height, width: b.width };
    }
    const h1 = document.querySelector('#hero h1');
    const range = document.createRange(); range.selectNodeContents(h1);
    r.lines = new Set([...range.getClientRects()].map((x) => Math.round(x.top))).size;
    // Where the text itself sits: each line's left edge and width. Boxes
    // keep their size (fixed line heights); a font of another width makes
    // each centred line wider or narrower, and that is the shift.
    r.text = {};
    for (const sel of ['#hero h1', '.hero-invite']) {
      const e = document.querySelector(sel);
      if (!e) continue;
      const rg = document.createRange(); rg.selectNodeContents(e);
      const rows = new Map();
      for (const x of rg.getClientRects()) {
        const k = Math.round(x.top);
        const row = rows.get(k) || { left: Infinity, right: -Infinity };
        row.left = Math.min(row.left, x.left); row.right = Math.max(row.right, x.right);
        rows.set(k, row);
      }
      r.text[sel] = [...rows.values()].map((row) => ({ left: row.left, width: row.right - row.left }));
    }
    // Which local font the fallback face resolved to, by width (printed, so
    // a CI-only mismatch can be traced).
    const w = (fam) => { const sp = document.createElement('span'); sp.textContent = 'Laptop yang ngam dengan kursus anda'; sp.style.cssText = `position:absolute;white-space:nowrap;font:700 40px ${fam}`; document.body.appendChild(sp); const v = sp.getBoundingClientRect().width; sp.remove(); return Math.round(v); };
    const w4 = (fam) => { const sp = document.createElement('span'); sp.textContent = 'Laptop yang ngam dengan kursus anda'; sp.style.cssText = `position:absolute;white-space:nowrap;font:400 40px ${fam}`; document.body.appendChild(sp); const v = sp.getBoundingClientRect().width; sp.remove(); return Math.round(v); };
    r.probe = { bricolageFallback: w("'Bricolage Fallback'"), liberationBold: Math.round(w("'Liberation Sans'") * 0.998), liberationRegular: Math.round(w4("'Liberation Sans'") * 0.998), dejavuBold: Math.round(w("'DejaVu Sans'") * 0.998), geistFallback400: w4("'Geist Fallback'"), libReg101: Math.round(w4("'Liberation Sans'") * 1.018) };
    r.webFonts = [...document.fonts].filter((f) => f.status === 'loaded' && /Bricolage Grotesque|Geist/.test(f.family) && !/Fallback/.test(f.family)).length;
    return r;
  }, PARTS);
  await ctx.close();
  return out;
}

(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[1280, 800], [390, 844], [360, 740]]) {
    const tag = `${w}px`;
    const real = await layout(browser, w, h, false);
    const fb = await layout(browser, w, h, true);
    check(real.webFonts > 0 && fb.webFonts === 0, `${tag}: one load has the web fonts, the other only the fallback (${real.webFonts}, ${fb.webFonts})`);
    if (w === 1280) console.log(`DIAG fallback width probe (local fonts scaled as the faces are): ${JSON.stringify(fb.probe)}`);
    check(real.lines === fb.lines, `${tag}: the headline wraps the same with the fallback (${fb.lines} lines) as with Bricolage (${real.lines})`);
    // Each text block's total width, summed over its lines, within 5%.
    // Versions of the same local font differ: CI resolves local('Liberation
    // Sans Bold') to Liberation 1.x, which sets the headline 1.6-4.0% off
    // (4.0% at 390px with the two-column hero, 2026-12-12; 0.2-0.6% with
    // Liberation 2 here), and real visitors get Arial or
    // Roboto. What this guards against is losing the fallback faces: then
    // the text falls to system-ui, about 18% wider on CI (DejaVu Sans) and
    // 5.7% off at 1280px here.
    for (const sel of Object.keys(real.text)) {
      const a = real.text[sel], b = fb.text[sel] || [];
      if (!a.length) continue; // nothing measurable (e.g. the chips' text sits in buttons)
      const sum = (rows) => rows.reduce((t, row) => t + row.width, 0);
      const dW = Math.abs(sum(a) - sum(b)) / sum(a) * 100;
      check(a.length === b.length && dW <= 5, `${tag}: ${sel} text is as wide with the fallback (${b.length} lines, total width off ${dW.toFixed(1)}%)`);
    }
    for (const sel of PARTS) {
      if (!real[sel] || !fb[sel]) continue;
      const dTop = Math.abs(real[sel].top - fb[sel].top);
      const dH = Math.abs(real[sel].height - fb[sel].height);
      check(dTop <= 4 && dH <= 4, `${tag}: ${sel} sits in the same place with the fallback (moves ${dTop.toFixed(1)}px, height ${dH.toFixed(1)}px)`);
    }
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
})();
