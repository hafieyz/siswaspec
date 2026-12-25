// Preloaded into every browser test by scripts/run-browser-tests.mjs
// (`node --require`), so no test touches the internet:
// - The fonts are the site's own (vendor/fonts/, ADR 0016), so they load from
//   the local test server like any other file.
// - Chromium resolves no host but the local server (HERMETIC_ARGS), and
//   any request that is not to the local test server is aborted, unless
//   the test routes that host itself: a test's own ctx.route() calls are
//   registered later, so Playwright tries them first.
const pw = require('playwright');
const { chromiumExecutable } = require('./chromium.cjs');

// Context routes miss the first load of a noopener popup (a shop or WhatsApp
// link opened in a new tab), so the browser also resolves no host but the
// local server and ignores any system proxy (audit 2026-12-18).
const HERMETIC_ARGS = [
  '--no-proxy-server',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
];

const LOCAL = /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/;

async function handle(route) {
  return route.abort();
}

// Diagnostics for CI: any request slower than 2s, and the page's console
// errors, go to stderr with SLOW / CONSOLE prefixes (the runner prints them
// when a test fails).
const SLOW_MS = 2000;
function diagnose(page) {
  const started = new Map();
  const t0 = Date.now();
  const at = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
  page.on('request', (r) => started.set(r, Date.now()));
  const done = (how) => (r) => {
    const ms = Date.now() - (started.get(r) || Date.now());
    started.delete(r);
    if (ms > SLOW_MS) process.stderr.write(`SLOW ${at()} ${ms}ms ${how} ${r.method()} ${r.url().slice(0, 120)}\n`);
  };
  page.on('requestfinished', done('finished'));
  page.on('requestfailed', done('failed'));
  page.on('console', (m) => { if (m.type() === 'error') process.stderr.write(`CONSOLE ${at()} ${m.text().slice(0, 200)}\n`); });
  page.on('load', () => {
    const pending = [...started.entries()].filter(([, s]) => Date.now() - s > 500);
    if (pending.length) process.stderr.write(`PENDING-AT-LOAD ${at()} ${pending.map(([r, s]) => `${Date.now() - s}ms ${r.url().slice(0, 80)}`).join(' | ')}\n`);
  });
}

// Utama's mascot dresses up by date (docs/specs/festive-mascot.md). Tests see
// it on a plain day, whatever today is, unless a test names a theme itself.
const plainDay = () => { window.__festive ??= 'none'; };

function wrapBrowser(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const ctx = await newContext(...args);
    await ctx.addInitScript(plainDay);
    await ctx.route((url) => !LOCAL.test(url.href || String(url)), handle);
    ctx.on('page', diagnose);
    return ctx;
  };
  browser.newPage = async (...args) => {
    const ctx = await browser.newContext(...args);
    const page = await ctx.newPage();
    page.on('close', () => ctx.close().catch(() => {}));
    return page;
  };
  return browser;
}

const launch = pw.chromium.launch.bind(pw.chromium);
// Tests call chromium.launch() with no options; fill in a fallback browser
// when Playwright's own isn't installed (scripts/chromium.cjs).
pw.chromium.launch = async (opts = {}, ...rest) => {
  const executablePath = opts.executablePath || chromiumExecutable();
  const args = [...(opts.args || []), ...HERMETIC_ARGS];
  return wrapBrowser(await launch({ ...opts, args, ...(executablePath ? { executablePath } : {}) }, ...rest));
};

module.exports = { HERMETIC_ARGS };
