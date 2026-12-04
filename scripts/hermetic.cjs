// Preloaded into every browser test by scripts/run-browser-tests.mjs
// (`node --require`). Each new browser context aborts any request that is not
// to the local test server, unless the test routes that host itself: a test's
// own ctx.route() calls are registered later, so Playwright tries them first.
// Google Fonts stay allowed: the layout checks (page length, wrapping) were
// calibrated with the real fonts. Everything else (map tiles, shop images,
// unmocked APIs) fails at once, as in the sandbox where the suite was written,
// instead of really loading on CI and changing the page's timing.
const pw = require('playwright');

const ALLOWED = /^(https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/|https:\/\/fonts\.(googleapis|gstatic)\.com\/|data:|blob:|about:)/;
const isLocal = (url) => ALLOWED.test(url.href || String(url));

function wrapBrowser(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const ctx = await newContext(...args);
    await ctx.route((url) => !isLocal(url), (route) => route.abort());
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
pw.chromium.launch = async (...args) => wrapBrowser(await launch(...args));
