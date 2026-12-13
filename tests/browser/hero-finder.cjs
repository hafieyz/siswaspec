// Desktop course + budget form (owner's Choice 2 mockup, approved 2026-12-12;
// docs/specs/hero-redesign.md "Desktop: two columns"):
// - From 900px wide the full hero is two columns: Headline and Tanya AI
//   (the Ask box and chips) on the left, the mascot on the right. Tanya AI is
//   the main hero (owner, 2026-12-12); "Pilih kursus" swaps in the form
//   (intro line, course, budget). Phones keep the Ask box only.
// - "Cari laptop" with a field empty: no question; the cursor goes to the
//   first empty field, one message says what is missing (screen readers hear
//   it) and the mascot asks for it.
// - The budget takes digits only, with commas (3,000), RM1,000 to RM10,000.
// - A full form sends "Kejuruteraan, bajet RM3,000" as the student's question.
// - "Tanya AI" goes back to the Ask box and chips; so does "Lain-lain";
//   back to the full hero starts on Tanya AI (the form while the advisor
//   cannot answer).
// - The mascot: "Bajet anda berapa?" after a course, "RM3,000, ngam!" after
//   the budget, "Jom cari laptop!" when both are there; clicking it puts the
//   cursor in the first empty field, then on "Cari laptop".
// - Advisor down or out of messages: the form stays, "Tanya AI" goes, and
//   "Cari laptop" opens Quick Match on its last step with the course and
//   budget filled in.
const { chromium } = require('playwright');
const { say, run, page, check, failures } = require('./motion-chat.cjs');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');

const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const shows = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden'; }).catch(() => false);
const focused = (p) => p.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.className));
// The bubble is React state: give it a moment to settle on the expected line.
const saysSoon = (p, text) => p.waitForFunction((x) => document.querySelector('.hero-bubble')?.textContent.trim() === x, text, { timeout: 2000 }).then(() => true).catch(() => false);
const bubble = (p) => p.$eval('.hero-bubble', (e) => e.textContent.trim());

(async () => {
  const browser = await chromium.launch();

  // ---- Desktop opens on Tanya AI; "Pilih kursus" opens the form
  {
    const t = await page(browser, {});
    const { p } = t;
    await p.waitForTimeout(600);
    check(await p.$eval('#hero', (e) => e.getAttribute('data-entry')) === 'ask', 'desktop: the hero opens on Tanya AI');
    check(await shows(p, '#hero-ask') && await shows(p, '.hero-chips') && !(await shows(p, '#hero-finder')), 'desktop: the Ask box and chips show; the form waits');
    check(await shows(p, '.hero-switch-back'), 'desktop: a "Pilih kursus" link opens the form');
    await p.click('.hero-switch-back');
    check(await shows(p, '#hero-finder') && await focused(p) === 'hero-course', '"Pilih kursus": the form shows, the cursor in the course');
    // An outage shows the form.
    await p.evaluate(() => { hero.setEntry('ask'); hero.setDown(true); });
    check(await shows(p, '#hero-finder'), 'advisor down: the form');
    await t.ctx.close();
  }

  // ---- Out of messages before the first question (health says capped): the
  // Ask box cannot answer, so desktop shows the form, without the Tanya AI
  // switches; "Mula semula" later comes back to the form too.
  {
    const t = await page(browser, {
      before: (pg) => pg.route(/railway\.app\/health/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"capped":true}' })),
    });
    const { p } = t;
    await p.waitForFunction(() => advisor.state.status === 'capped', null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(300);
    check(await p.$eval('#hero', (e) => e.getAttribute('data-entry')) === 'finder', 'capped at load: desktop opens on the form');
    check(await shows(p, '#hero-finder') && !(await shows(p, '#hero-ask')), 'capped at load: the form shows, not the closed Ask box');
    check(!(await shows(p, '.hero-switch-back')) && !(await shows(p, '#hero-finder .hero-switch')), 'capped at load: no Tanya AI or Pilih kursus switch');
    await p.evaluate(() => { hero.setCompact(true); hero.setCompact(false); });
    check(await p.$eval('#hero', (e) => e.getAttribute('data-entry')) === 'finder', 'capped: back to the full hero stays on the form');
    await t.ctx.close();
  }

  // ---- Phones, out of messages before the first question (owner,
  // 2026-12-12): like the advisor down, "Cuba Quick Match" where the Ask box
  // was, with one line saying why, all on the first screen.
  {
    const t = await page(browser, {
      width: 390,
      before: (pg) => pg.route(/railway\.app\/health/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true,"capped":true}' })),
    });
    const { p } = t;
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForFunction(() => advisor.state.status === 'capped', null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(400);
    check(!(await shows(p, '#hero-ask')) && !(await shows(p, '.hero-chips')), 'phone, capped: no closed Ask box or chips');
    check(await shows(p, '.hero-fallback-btn'), 'phone, capped: "Cuba Quick Match" shows');
    const note = await p.$eval('.hero-fallback-note', (e) => ({ text: e.textContent.trim(), bottom: e.getBoundingClientRect().bottom, shown: !e.hidden && e.getClientRects().length > 0 })).catch(() => ({}));
    check(note.shown && note.text === 'Had harian AI telah dicapai. Cuba lagi esok.', `phone, capped: one line says why (${note.text})`);
    check(note.bottom < 844 - 80, `phone, capped: the line is on the first screen (${Math.round(note.bottom)})`);
    check(!(await shows(p, '#ai-answer')), 'phone, capped: no empty answer card');
    await t.ctx.close();
  }

  // ---- Desktop form: layout, checks, the bubble, sending, switching
  {
    const t = await page(browser, { entry: 'finder', bodies: [run(say('Ini cadangan saya.'))] });
    const { p } = t;
    await p.waitForSelector('.hero-mascot canvas[data-avatar-ready]', { timeout: 10000 }).catch(() => {});
    check(await shows(p, '#hero-finder'), 'desktop: the course + budget form shows');
    // On a short screen with the review strip (1366x800) the intro steps aside
    // so the hero still fits; a taller screen shows it.
    check(!(await shows(p, '.hero-intro')), 'desktop 1366x800 with the review strip: the intro line steps aside');
    await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(200);
    check(await shows(p, '.hero-intro'), 'desktop 1440x900: the intro line shows');
    await p.setViewportSize({ width: 1366, height: 800 }); await p.waitForTimeout(200);
    check(!(await shows(p, '#hero-ask')) && !(await shows(p, '.hero-chips')), 'desktop: the Ask box and chips wait behind "Tanya AI"');
    check(!(await shows(p, '.hero-switch-back')) && !(await shows(p, '.hero-fallback')), 'desktop: no "Pilih kursus" link or Quick Match button on the form');
    const cols = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      return { scene: r('.hero-scene').left, h1: r('#hero h1').right, form: r('#hero-finder').right, wide: document.documentElement.scrollWidth <= innerWidth, fits: document.documentElement.scrollHeight <= innerHeight + 1 };
    });
    check(cols.scene >= cols.h1 - 1 && cols.scene >= cols.form - 1, 'desktop: two columns, the mascot right of the Headline and the form');
    check(cols.wide && cols.fits, 'desktop: no scrolling at 1366x800');

    // Empty: nothing is sent; the course is asked for.
    await p.click('.hero-finder-send');
    const e1 = await p.evaluate(() => { const c = document.getElementById('hero-course'), err = document.getElementById('hero-finder-error');
      return { text: err.hidden ? '' : err.textContent, invalid: c.getAttribute('aria-invalid'), desc: c.getAttribute('aria-describedby'), live: err.getAttribute('aria-live') }; });
    check(e1.text === 'Pilih kursus anda.' && e1.invalid === 'true' && e1.desc === 'hero-finder-error' && e1.live === 'polite', `empty form: "Pilih kursus anda." on the course field, announced (${JSON.stringify(e1)})`);
    check(await focused(p) === 'hero-course', 'empty form: the cursor goes to the course');
    check(await saysSoon(p, 'Anda ambil kursus apa?'), `empty form: the mascot asks the course (${await bubble(p)})`);
    check(t.sent.agent.length === 0, 'empty form: no question is sent');

    await p.selectOption('#hero-course', 'Engineering');
    check(await p.$eval('#hero-finder-error', (e) => e.hidden) && !(await p.$eval('#hero-course', (e) => e.hasAttribute('aria-invalid'))), 'picking a course clears the message');
    check(await saysSoon(p, 'Bajet anda berapa?'), `after a course the mascot asks the budget (${await bubble(p)})`);

    // Mascot click: the first empty field is the budget.
    await p.click('.hero-mascot-stage');
    check(await focused(p) === 'hero-budget', 'clicking the mascot puts the cursor in the empty budget');

    await p.type('#hero-budget', 'RM3a000');
    check(await p.$eval('#hero-budget', (e) => e.value) === '3,000', `the budget keeps digits only, with commas (${await p.$eval('#hero-budget', (e) => e.value)})`);
    await p.keyboard.press('Tab');
    check(await saysSoon(p, 'RM3,000, ngam!'), `leaving the budget: "RM3,000, ngam!" (${await bubble(p)})`);
    await p.click('.hero-mascot-stage');
    check(String(await focused(p)).includes('hero-finder-send'), 'with both filled, clicking the mascot goes to "Cari laptop"');
    check(await saysSoon(p, 'Jom cari laptop!'), `and it says "Jom cari laptop!" (${await bubble(p)})`);
    await p.selectOption('#hero-course', 'CS');
    check(await saysSoon(p, 'Jom cari laptop!'), 'a course with the budget already there: "Jom cari laptop!"');

    // Out of range.
    await p.fill('#hero-budget', '500');
    await p.click('.hero-finder-send');
    const e2 = await p.evaluate(() => ({ text: document.getElementById('hero-finder-error').textContent, invalid: document.getElementById('hero-budget').getAttribute('aria-invalid') }));
    check(e2.text === 'Masukkan bajet antara RM1,000 dan RM10,000.' && e2.invalid === 'true', `RM500: the budget range message (${e2.text})`);
    check(await focused(p) === 'hero-budget', 'RM500: the cursor goes to the budget');
    check(t.sent.agent.length === 0, 'RM500: no question is sent');
    await p.fill('#hero-budget', '123456');
    await p.dispatchEvent('#hero-budget', 'input');
    check(await p.$eval('#hero-budget', (e) => e.value) === '12,345', 'at most five digits');

    // Send.
    await p.selectOption('#hero-course', 'Engineering');
    await p.fill('#hero-budget', '3000');
    await p.dispatchEvent('#hero-budget', 'input');
    await p.click('.hero-finder-send');
    await p.waitForFunction(() => advisor.state.status !== 'streaming' && advisor.state.items.some((i) => i.kind === 'user'), null, { timeout: 15000 }).catch(() => {});
    const q = await p.evaluate(() => advisor.state.items.filter((i) => i.kind === 'user').map((i) => i.text));
    check(q[0] === 'Kejuruteraan, bajet RM3,000', `"Cari laptop" asks "Kejuruteraan, bajet RM3,000" (${q[0]})`);
    check(JSON.stringify(t.sent.agent[0] || {}).includes('Kejuruteraan, bajet RM3,000'), 'and that question goes to the advisor');
    check(t.sent.events.some((e) => e.name === 'hero_prompt'), 'it counts as a hero question (hero_prompt)');
    await p.waitForTimeout(900);
    check(await p.$eval('#hero', (e) => e.classList.contains('is-compact')) && !(await shows(p, '#hero-finder')) && await shows(p, '#hero-ask'), 'then the Compact hero: the Ask box, no form');

    await p.click('#ai-answer [data-act="ai-new"]');
    await p.waitForTimeout(900);
    check(await p.$eval('#hero', (e) => e.getAttribute('data-entry')) === 'ask' && await shows(p, '#hero-ask'), '"Mula semula" comes back to Tanya AI, the main hero');

    // The form, then Tanya AI and back.
    await p.click('.hero-switch-back');
    await p.click('#hero-finder .hero-switch');
    check(await shows(p, '#hero-ask') && await shows(p, '.hero-chips') && !(await shows(p, '#hero-finder')), '"Tanya AI" shows the Ask box and chips instead of the form');
    check(await focused(p) === 'hero-input', '"Tanya AI" puts the cursor in the Ask box');
    check(await shows(p, '.hero-switch-back'), 'Tanya AI mode: "Pilih kursus" goes back');
    await p.click('.hero-switch-back');
    check(await shows(p, '#hero-finder') && !(await shows(p, '#hero-ask')) && await focused(p) === 'hero-course', '"Pilih kursus": back on the form, cursor on the course');

    await p.selectOption('#hero-course', 'other');
    check(await shows(p, '#hero-ask') && await focused(p) === 'hero-input', '"Lain-lain": straight to the Ask box');
    check(await p.$eval('#hero-course', (e) => e.value) === '', '"Lain-lain" leaves the course empty for next time');
    check(t.errors.length === 0, `no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  }

  // ---- English page: the question in English
  {
    const t = await page(browser, { entry: 'finder', path: '/en/index.html', bodies: [run(say('Okay.'))] });
    await t.p.selectOption('#hero-course', 'Engineering');
    await t.p.fill('#hero-budget', '3000');
    await t.p.dispatchEvent('#hero-budget', 'input');
    await t.p.click('.hero-finder-send');
    await t.p.waitForFunction(() => advisor.state.items.some((i) => i.kind === 'user'), null, { timeout: 15000 }).catch(() => {});
    const q = await t.p.evaluate(() => (advisor.state.items.find((i) => i.kind === 'user') || {}).text);
    check(q === 'Engineering, budget RM3,000', `English: "Engineering, budget RM3,000" (${q})`);
    await t.ctx.close();
  }

  // ---- Phone: no form, the Ask box as before
  {
    const t = await page(browser, { width: 390, entry: 'finder' });
    check(!(await shows(t.p, '#hero-finder')) && !(await shows(t.p, '.hero-intro')), 'phone: no course + budget form');
    check(await shows(t.p, '#hero-ask'), 'phone: the Ask box shows');
    await t.ctx.close();
  }

  // ---- Advisor down: the form opens Quick Match
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 800 } });
    await ctx.route(/railway\.app|cloudflareinsights/, (r) => r.abort());
    await serveFixtureApi(ctx, {});
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + '/index.html');
    await p.waitForFunction(() => document.getElementById('hero').classList.contains('is-ai-down'), null, { timeout: 15000 }).catch(() => {});
    check(await shows(p, '#hero-finder'), 'advisor down: the form stays');
    check(!(await shows(p, '#hero-finder .hero-switch')) && !(await shows(p, '.hero-fallback')), 'advisor down: no "Tanya AI", no separate Quick Match button');
    await p.selectOption('#hero-course', 'Engineering');
    await p.fill('#hero-budget', '3000');
    await p.dispatchEvent('#hero-budget', 'input');
    await p.click('.hero-finder-send');
    await p.waitForTimeout(500);
    const qm = await p.evaluate(() => ({ tab: app.state.activeTab, step: app.state.quickMatchStep, data: app.state.qmData,
      shown: !document.getElementById('qm-step-3').classList.contains('hidden') && document.getElementById('qm-step-1').classList.contains('hidden') }));
    check(qm.tab === 'quickmatch' && qm.step === 3 && qm.shown, `advisor down: "Cari laptop" opens Quick Match on Keutamaan (${JSON.stringify(qm)})`);
    check(qm.data.category === 'Engineering' && qm.data.budget === 3000, 'with the course and budget filled in');
    check(errors.length === 0, `advisor down: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
