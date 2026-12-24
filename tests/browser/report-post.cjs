// "Laporkan" on reviews, questions and answers (audit plan, owner 2026-12-12):
// a small text button, then a one-tap confirm ("Laporkan ulasan ini?") with no
// reason form. Confirming sends one POST to the API's report endpoint, hides
// the post on the reporter's own screen at once (remembered in this browser),
// and shows the toast "Terima kasih, kami akan semak." The API hides a post
// for everyone after 3 reports from different visitors.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function open(browser, url, { reportStatus = 200 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 } });
  const posts = [];
  await ctx.route(/cloudflareinsights/, (r) => r.abort());
  await ctx.route(/railway\.app/, (r) => {
    const req = r.request();
    if (req.method() === 'POST' && /\/report$/.test(req.url())) {
      posts.push(new URL(req.url()).pathname);
      if (reportStatus === 'abort') return r.abort();
      return r.fulfill({ status: reportStatus, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"reported":true,"hidden":false}' });
    }
    return r.abort();
  });
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + url);
  await p.waitForTimeout(900);
  // The plain cards sit behind "Lihat semua ulasan" (the moving wall is the default).
  if (/explore\/reviews/.test(url)) { await p.click('#reviews-all'); await p.waitForTimeout(200); }
  return { ctx, p, posts, errors };
}
const toastText = (p) => p.waitForFunction(() => {
  const t = document.querySelector('[data-sonner-toast]:not([data-removed="true"])') || document.querySelector('#toast.show');
  return t && t.textContent.trim();
}, null, { timeout: 5000 }).then((h) => h.jsonValue()).catch(() => null);
const count = (p, sel) => p.$$eval(sel, (els) => els.length);

(async () => {
  const browser = await chromium.launch();

  // --- Reviews ---
  {
    const { ctx, p, posts, errors } = await open(browser, '/index.html#/explore/reviews');
    const btn = await p.$('#pane-reviews .btn-report[data-kind="submission"][data-id="s1"]');
    check(!!btn, 'a review card has a Laporkan button');
    check(btn && (await btn.textContent()).trim() === 'Laporkan', `its label is "Laporkan" (${btn && (await btn.textContent()).trim()})`);
    check(await count(p, '#pane-reviews .btn-report') === await count(p, '#pane-reviews .laptop-card'), 'every review card has one');
    const h = btn && await btn.evaluate((b) => Math.round(b.getBoundingClientRect().height));
    check(h >= 44, `the button is at least 44px tall, the site's tap-target rule (${h})`);

    await btn.click();
    const confirm = await p.$('#pane-reviews .report-confirm');
    check(!!confirm, 'one tap opens a confirm');
    const q = confirm && (await confirm.$eval('.report-question', (e) => e.textContent.trim()));
    check(q === 'Laporkan ulasan ini?', `it asks "Laporkan ulasan ini?" (${q})`);
    check(posts.length === 0, 'nothing is sent before the confirm');
    check(await p.evaluate(() => document.activeElement && document.activeElement.matches('.report-yes')), 'focus moves to the Ya button');
    const hs = await p.$$eval('#pane-reviews .report-confirm button', (bs) => bs.map((b) => Math.round(b.getBoundingClientRect().height)));
    check(hs.length === 2 && hs.every((x) => x >= 44), `Ya and Batal are at least 44px tall (${hs})`);

    await p.click('#pane-reviews .report-no');
    check(!(await p.$('#pane-reviews .report-confirm')), 'Batal closes the confirm');
    check(posts.length === 0, 'Batal sends nothing');
    check(!!(await p.$('#pane-reviews .btn-report[data-id="s1"]')), 'and the review stays');

    await p.click('#pane-reviews .btn-report[data-id="s1"]');
    await p.click('#pane-reviews .report-yes');
    await p.waitForTimeout(300);
    check(posts.join() === '/api/submissions/s1/report', `Ya sends one POST to the report endpoint (${posts.join()})`);
    check(!(await p.$('#pane-reviews .btn-report[data-id="s1"]')), 'the review disappears at once');
    check(await toastText(p) === 'Terima kasih, kami akan semak.', 'the toast thanks the reporter');

    await p.reload();
    await p.waitForTimeout(900);
    check(!(await p.$('#pane-reviews .btn-report[data-id="s1"]')), 'after a reload it stays hidden in this browser');
    check(!!(await p.$('#pane-reviews .btn-report[data-id="s2"]')), 'other reviews still show');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // --- Questions and answers ---
  {
    const { ctx, p, posts, errors } = await open(browser, '/index.html#/qa');
    const qBtn = await p.$('#q-q1 .btn-report[data-kind="question"][data-id="q1"]');
    check(!!qBtn, 'a question has a Laporkan button');
    check(await count(p, '#q-q1 .answer-item .btn-report[data-kind="answer"]') === await count(p, '#q-q1 .answer-item'), 'every answer has one');

    await p.click('#q-q1 .answer-item .btn-report[data-id="a1"]');
    const aq = await p.$eval('.report-confirm .report-question', (e) => e.textContent.trim()).catch(() => null);
    check(aq === 'Laporkan jawapan ini?', `an answer asks "Laporkan jawapan ini?" (${aq})`);
    await p.click('.report-confirm .report-yes');
    await p.waitForTimeout(300);
    check(posts.join() === '/api/qa/answers/a1/report', `it posts to the answer report endpoint (${posts.join()})`);
    check(!(await p.$('.btn-report[data-kind="answer"][data-id="a1"]')), 'the answer disappears');
    check(!!(await p.$('#q-q1')), 'its question stays');
    const n = await p.$eval('#q-q1 .qa-answer-count', (e) => e.textContent.trim());
    check(/^1\b/.test(n), `the answer count drops by one (${n})`);

    await p.click('#q-q1 .btn-report[data-kind="question"]');
    const qq = await p.$eval('.report-confirm .report-question', (e) => e.textContent.trim()).catch(() => null);
    check(qq === 'Laporkan soalan ini?', `a question asks "Laporkan soalan ini?" (${qq})`);
    await p.click('.report-confirm .report-yes');
    await p.waitForTimeout(300);
    check(posts[1] === '/api/qa/q1/report', `it posts to the question report endpoint (${posts[1]})`);
    check(!(await p.$('#q-q1')), 'the question disappears');

    await p.reload();
    await p.waitForTimeout(900);
    check(!(await p.$('#q-q1')) && !(await p.$('.btn-report[data-id="a1"]')), 'both stay hidden after a reload');
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // --- The report fails: still hidden for this visitor, no crash ---
  {
    const { ctx, p, errors } = await open(browser, '/index.html#/explore/reviews', { reportStatus: 'abort' });
    await p.click('#pane-reviews .btn-report[data-id="s2"]');
    await p.click('#pane-reviews .report-yes');
    await p.waitForTimeout(400);
    check(!(await p.$('#pane-reviews .btn-report[data-id="s2"]')), 'offline: the review is still hidden for the reporter');
    check(errors.length === 0, `offline: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // --- English ---
  {
    const { ctx, p } = await open(browser, '/en/index.html#/explore/reviews');
    const label = await p.$eval('#pane-reviews .btn-report', (e) => e.textContent.trim()).catch(() => null);
    check(label === 'Report', `English label is "Report" (${label})`);
    await p.click('#pane-reviews .btn-report');
    const q = await p.$eval('.report-confirm .report-question', (e) => e.textContent.trim()).catch(() => null);
    check(q === 'Report this review?', `English confirm is "Report this review?" (${q})`);
    const yes = await p.$eval('.report-confirm .report-yes', (e) => e.textContent.trim()).catch(() => null);
    check(yes === 'Yes, report', `English yes is "Yes, report" (${yes})`);
    await p.click('.report-confirm .report-yes');
    check(await toastText(p) === 'Thanks, we will take a look.', 'English toast');
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
