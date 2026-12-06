// The footer gives a contact address, hello@siswaspecs.com (owner's request,
// 2026-12-06), as a mailto link. It is used for reports too.
const { chromium } = require('playwright');
const { page } = require('./motion-chat.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };
const EMAIL = 'hello@siswaspecs.com';

(async () => {
  const browser = await chromium.launch();
  for (const width of [1280, 360]) {
    const tag = `${width}px`;
    const t = await page(browser, { width });
    await t.p.goto(SITE + '/index.html#/leaderboard'); await t.p.waitForTimeout(1000);
    const links = await t.p.$$eval('.site-footer a[href^="mailto:"]', (as) => as.map((a) => {
      const r = a.getBoundingClientRect();
      return { href: a.getAttribute('href'), text: a.textContent.trim(), w: r.width, right: r.right, size: parseFloat(getComputedStyle(a).fontSize) };
    }));
    check(links.length >= 1, `${tag}: the footer has a mailto link (${links.length})`);
    check(links.every((l) => l.href === 'mailto:' + EMAIL && l.text === EMAIL), `${tag}: every mailto link is ${EMAIL} and shows the address`);
    const vw = await t.p.evaluate(() => document.documentElement.clientWidth);
    check(links.every((l) => l.w > 2 && l.right <= vw), `${tag}: the address is visible and fits the screen`);
    check(links.every((l) => l.size >= 13), `${tag}: the address is at least 13px`);
    const report = await t.p.$$eval('.site-footer p', (ps) => ps.some((p) => /Jumpa harga salah/.test(p.textContent) && p.querySelector('a[href^="mailto:"]')));
    check(report, `${tag}: the report line points to the address`);
    const sideScroll = await t.p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(sideScroll <= 0, `${tag}: no sideways scroll (${sideScroll}px)`);
    check(t.errors.length === 0, `${tag}: no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
