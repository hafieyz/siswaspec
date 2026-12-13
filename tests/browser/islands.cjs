// React islands foundation (docs/specs/react-tailwind.md, round 1). Runs
// against the built site (`npm run build`, then serve dist/). The invisible
// "probe" island proves: lazy mounting near the screen, Tailwind on the site's
// own variables, dark mode on data-theme, the reduced-motion hook, the bridge,
// the fallback when a chunk fails or the island throws, no restyling of the old
// page (preflight off), the real CSP, and axe in light and dark.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const AXE = process.env.AXE || require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, { width = 1280, height = 720, scheme = 'light', reducedMotion = 'no-preference', block, init } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap|slatic|lazada|fonts\.g/, (r) => r.abort());
  // Serve the page under the real Content-Security-Policy from _headers.
  await ctx.route(/\/index\.html$/, async (r) => {
    const res = await r.fetch();
    r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  if (block) await ctx.route(block, (r) => r.abort());
  await serveFixtureApi(ctx); // reviews and Q&A come from the API only
  const p = await ctx.newPage();
  const errors = [];
  const requested = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('request', (q) => requested.push(q.url()));
  await p.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
    window.__mounted = [];
    document.addEventListener('siswaspec:island-mounted', (e) => window.__mounted.push(e.detail && e.detail.name));
  });
  if (init) await p.addInitScript(init);
  // A long page, so the probe at the end starts well off screen. (Utama is
  // the hero only since 2026-12-05 and fits one screen.)
  await p.goto(SITE + '/index.html#/leaderboard');
  await p.waitForTimeout(1200);
  return { ctx, p, errors, requested };
}

const state = (p) => p.$eval('[data-island="probe"]', (e) => e.dataset.islandState || null);
async function scrollToProbe(p) {
  await p.$eval('[data-island="probe"]', (e) => e.scrollIntoView({ block: 'center' }));
  await p.waitForFunction(() => { const s = document.querySelector('[data-island="probe"]').dataset.islandState; return s === 'mounted' || s === 'failed'; }, null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(1500); // let the old page's rise-in effects near the probe finish
}
// The colour a CSS variable resolves to right now, as the browser computes it.
const varColor = (p, name) => p.evaluate((name) => { const s = document.createElement('span'); s.style.color = `var(${name})`; document.body.appendChild(s); const c = getComputedStyle(s).color; s.remove(); return c; }, name);
async function axe(p) {
  await p.evaluate(fs.readFileSync(AXE, 'utf8')); // evaluate is not subject to the page CSP
  return p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => v.id));
}
// Computed styles of the old page's elements (outside islands).
const snapshot = (p) => p.evaluate(() => {
  const props = ['display', 'margin-top', 'margin-bottom', 'padding-top', 'padding-left', 'border-top-width', 'border-top-style', 'font-family', 'font-size', 'line-height', 'color', 'background-color', 'box-sizing', 'list-style-type', 'text-decoration-line'];
  // The changing hint's inner spans come and go over time (hero.js), which
  // would shift every later element; the hint layer itself is still compared.
  // The optional WebGL canvas appears only with the loader enabled.
  // Compare the button itself and keep the remaining elements aligned.
  const decoration = '.hero-hint-roll *, .hero-ask-send > canvas.liquid-glass[aria-hidden="true"]';
  return [...document.querySelectorAll('body *')].filter((e) => !e.closest('[data-island]') && !e.matches(decoration) && !/^(SCRIPT|STYLE|LINK)$/.test(e.tagName)).slice(0, 400)
    .map((e) => { const cs = getComputedStyle(e); return e.tagName + (e.id ? '#' + e.id : '') + ' ' + props.map((k) => cs.getPropertyValue(k)).join('|'); });
});

(async () => {
  const browser = await chromium.launch();

  // ---------------------------------------------------------------- light, desktop ----
  {
    const { ctx, p, errors, requested } = await load(browser);
    const placeholder = await p.$eval('[data-island="probe"]', (e) => ({ hidden: e.getAttribute('aria-hidden'), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height }));
    check(placeholder.hidden === 'true' && placeholder.w <= 1 && placeholder.h <= 1, `the probe is invisible and hidden from screen readers (${JSON.stringify(placeholder)})`);
    check(requested.some((u) => /\/islands\/loader\.js$/.test(u)), 'the island loader is loaded');
    check(await state(p) !== 'mounted' && !requested.some((u) => /\/islands\/c\/Probe-/.test(u)), 'the probe is not loaded until it comes near the screen');

    await scrollToProbe(p);
    check(await state(p) === 'mounted', `the probe mounts near the screen (${await state(p)})`);
    // (the hero's Floaters island, the toaster and, on this Leaderboard page,
    // the podium and the tips mount too; they are on screen)
    check(JSON.stringify(await p.evaluate(() => window.__mounted.filter((n) => !['hero-floaters', 'toaster', 'podium', 'tips'].includes(n)))) === '["probe"]', 'the bridge announces siswaspec:island-mounted with its name');
    check(await p.$('[data-island="probe"] [data-probe-fallback]') === null, 'the mounted island replaces its fallback markup');

    const probe = await p.$eval('[data-probe]', (e) => { const cs = getComputedStyle(e); return { color: cs.color, font: cs.fontFamily, mt: cs.marginTop, pad: cs.paddingTop, deco: cs.textDecorationLine, theme: e.dataset.probeTheme, reduced: e.dataset.reduced, merged: e.className }; });
    check(probe.color === await varColor(p, '--accent-deep'), `Tailwind colour comes from the site's --accent-deep (${probe.color})`);
    check(/Geist/.test(probe.font), `Tailwind font comes from the site's --font-body (${probe.font})`);
    check(probe.mt === '16px', `mt-4 is 1rem, the same as the site's own mt-4 (${probe.mt})`);
    check(probe.pad === '12px', `site spacing token p-sm is --space-sm (${probe.pad})`);
    check(probe.deco === 'none', 'dark: variant is off in light mode');
    check(probe.theme === 'light' && probe.reduced === 'false', `bridge theme and reduced-motion hook read light / motion allowed (${probe.theme}, ${probe.reduced})`);
    check(!/\bp-2\b/.test(probe.merged) && /\bp-sm\b/.test(probe.merged), `cn() merges conflicting classes (${probe.merged})`);

    // Theme toggle → dark: variables, dark: variant and the bridge follow.
    await p.click('#theme-toggle'); await p.waitForTimeout(200);
    const dark = await p.$eval('[data-probe]', (e) => ({ color: getComputedStyle(e).color, deco: getComputedStyle(e).textDecorationLine, theme: e.dataset.probeTheme }));
    check(dark.color === await varColor(p, '--accent-deep') && dark.color !== probe.color, `after the theme toggle the colour follows dark --accent-deep (${dark.color})`);
    check(dark.deco === 'underline', 'dark: variant follows data-theme="dark"');
    check(dark.theme === 'dark', 'the bridge reports the theme change');

    // Reduced motion, changed live.
    await p.emulateMedia({ reducedMotion: 'reduce' }); await p.waitForTimeout(150);
    check(await p.$eval('[data-probe]', (e) => e.dataset.reduced) === 'true', 'the reduced-motion hook follows a live change');

    check((await p.evaluate(() => window.__csp)).length === 0, `no CSP violations (${await p.evaluate(() => window.__csp.join(' | '))})`);
    check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
    await ctx.close();
  }

  // ---------------------------------------------------------------- old page untouched ----
  {
    const a = await load(browser, { block: /\/islands\// });
    await scrollToProbe(a.p);
    const before = await snapshot(a.p);
    const b = await load(browser);
    await scrollToProbe(b.p);
    const after = await snapshot(b.p);
    const diff = before.filter((x, i) => x !== after[i]);
    check(before.length > 100 && diff.length === 0, `islands CSS does not restyle the old page (${diff.length} of ${before.length} differ${diff.length ? ': ' + diff.slice(0, 2).join(' / ') : ''})`);
    await a.ctx.close(); await b.ctx.close();
  }

  // ---------------------------------------------------------------- fallbacks ----
  {
    const { ctx, p, errors } = await load(browser, { block: /\/islands\/c\/probe-[^/]*\.js$/i });
    await scrollToProbe(p);
    check(await state(p) === 'failed', `a probe chunk that fails to load leaves state "failed" (${await state(p)})`);
    check(await p.$('[data-island="probe"] [data-probe-fallback]') !== null, 'the fallback markup stays when the chunk fails');
    check(errors.length === 0, `a failed chunk causes no page errors ${errors.join(' | ')}`);
    await ctx.close();
  }
  {
    const { ctx, p, errors } = await load(browser, { init: () => document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.islandProbeThrow = '1'; }) });
    await scrollToProbe(p);
    check(await state(p) === 'failed', `an island that throws while rendering leaves state "failed" (${await state(p)})`);
    check(await p.$('[data-island="probe"] [data-probe-fallback]') !== null, 'the fallback markup stays when the island throws');
    check(errors.length === 0, `a throwing island causes no page errors ${errors.join(' | ')}`);
    await ctx.close();
  }

  // ---------------------------------------------------------------- reduced motion from the start, phone, axe ----
  {
    const { ctx, p } = await load(browser, { reducedMotion: 'reduce' });
    await scrollToProbe(p);
    check(await p.$eval('[data-probe]', (e) => e.dataset.reduced) === 'true', 'the reduced-motion hook reads "reduce" on first render');
    await ctx.close();
  }
  for (const scheme of ['light', 'dark']) {
    const { ctx, p, errors } = await load(browser, { width: 375, height: 812, scheme });
    await scrollToProbe(p);
    check(await state(p) === 'mounted', `phone ${scheme}: the probe mounts`);
    const v = await axe(p);
    check(v.length === 0, `phone ${scheme}: axe finds nothing (${v.join(', ')})`);
    check(errors.length === 0, `phone ${scheme}: no page errors ${errors.join(' | ')}`);
    await ctx.close();
  }
  {
    const { ctx, p } = await load(browser, { scheme: 'dark' });
    await scrollToProbe(p);
    const v = await axe(p);
    check(v.length === 0, `desktop dark: axe finds nothing (${v.join(', ')})`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
