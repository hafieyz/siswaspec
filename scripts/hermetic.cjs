// Preloaded into every browser test by scripts/run-browser-tests.mjs
// (`node --require`), so no test touches the internet:
// - Google Fonts are served from tests/fixtures/google-fonts (a saved copy of
//   exactly what the page loads). The layout checks were calibrated with the
//   real fonts, and fetching them live made page load slow at random on CI.
// - Any other request that is not to the local test server is aborted, unless
//   the test routes that host itself: a test's own ctx.route() calls are
//   registered later, so Playwright tries them first.
const fs = require('fs');
const path = require('path');
const pw = require('playwright');
const { chromiumExecutable } = require('./chromium.cjs');

const FONTS_DIR = path.join(__dirname, '../tests/fixtures/google-fonts');
const fonts = JSON.parse(fs.readFileSync(path.join(FONTS_DIR, 'manifest.json'), 'utf8'));
const LOCAL = /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|data:|blob:|about:)/;

async function handle(route) {
  const url = route.request().url();
  const font = fonts[url];
  if (font) {
    return route.fulfill({ status: 200, contentType: font.contentType, headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(FONTS_DIR, font.file)) });
  }
  return route.abort();
}

function wrapBrowser(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const ctx = await newContext(...args);
    await ctx.route((url) => !LOCAL.test(url.href || String(url)), handle);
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
  return wrapBrowser(await launch(executablePath ? { ...opts, executablePath } : opts, ...rest));
};
