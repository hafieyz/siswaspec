// Cloudflare Web Analytics (ADR 0015, owner's choice 2026-12-06): one deferred
// beacon script from static.cloudflareinsights.com with the site's token; it
// reports to cloudflareinsights.com. Under the real CSP the script loads and
// its report is allowed, and no other outside script origin is allowed.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const CSP = fs.readFileSync(path.join(__dirname, '../../_headers'), 'utf8').match(/Content-Security-Policy:\s*(.+)/)[1].trim();
const BEACON = 'https://static.cloudflareinsights.com/beacon.min.js';
const TOKEN = 'a5a5928954134e19b267d3a6610dc212';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const directive = (name) => (CSP.split(';').map((d) => d.trim()).find((d) => d.startsWith(name + ' ')) || '').split(/\s+/).slice(1);

(async () => {
  check(JSON.stringify(directive('script-src')) === JSON.stringify(["'self'", 'https://static.cloudflareinsights.com']), `script-src is 'self' plus the beacon host only (${directive('script-src').join(' ')})`);
  check(directive('connect-src').includes('https://cloudflareinsights.com'), 'connect-src allows the report host');

  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const reports = [];
  // Stand-in beacon: reports the way the real one does, so the CSP is tested.
  await ctx.route(BEACON, (r) => r.fulfill({ status: 200, contentType: 'application/javascript',
    body: "window.__beaconRan = true; fetch('https://cloudflareinsights.com/cdn-cgi/rum', { method: 'POST', body: '{}', keepalive: true }).catch(function () {});" }));
  await ctx.route('https://cloudflareinsights.com/**', (r) => { reports.push(r.request().url()); r.fulfill({ status: 204, body: '' }); });
  await ctx.route(/railway\.app/, (r) => r.abort());
  await ctx.route(/\/index\.html$/, async (r) => {
    const res = await r.fetch();
    r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': CSP } });
  });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  });
  await p.goto(SITE + '/index.html#/dashboard'); await p.waitForTimeout(1500);

  const tags = await p.$$eval('script[src*="cloudflareinsights"]', (s) => s.map((e) => ({ src: e.getAttribute('src'), defer: e.defer, beacon: e.getAttribute('data-cf-beacon') })));
  check(tags.length === 1, `one beacon script (${tags.length})`);
  const tag = tags[0] || {};
  check(tag.src === BEACON && tag.defer, 'it loads the beacon, deferred');
  let cfg = {};
  try { cfg = JSON.parse(tag.beacon || '{}'); } catch (e) { /* checked below */ }
  check(cfg.token === TOKEN, 'it carries the site token');
  const outside = await p.$$eval('script[src]', (s) => s.map((e) => e.src).filter((u) => !u.startsWith(location.origin)));
  check(outside.length === 1 && outside[0] === BEACON, `the beacon is the only outside script (${outside.join(', ')})`);
  check(await p.evaluate(() => window.__beaconRan === true), 'the beacon runs under the real CSP');
  check(reports.length >= 1, `its report is sent (${reports.length})`);
  const csp = await p.evaluate(() => window.__csp);
  check(csp.length === 0, `no CSP violations (${csp.join('; ')})`);
  check(await p.isVisible('#hero'), 'the page still renders');
  check(errors.length === 0, `no page errors (${errors.join('; ')})`);

  // Blocked (an ad blocker, a school network): the site works without it.
  const ctx2 = await browser.newContext();
  await ctx2.route(/cloudflareinsights|railway\.app/, (r) => r.abort());
  const p2 = await ctx2.newPage();
  const errors2 = [];
  p2.on('pageerror', (e) => errors2.push(String(e)));
  await p2.goto(SITE + '/index.html#/dashboard'); await p2.waitForTimeout(1200);
  check(await p2.isVisible('#hero') && errors2.length === 0, `with the beacon blocked the page still works (${errors2.join('; ')})`);

  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
