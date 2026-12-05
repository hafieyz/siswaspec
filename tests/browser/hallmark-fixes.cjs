// Fixes from the Hallmark design audit (2026-12-05), items 1-6:
// 1. the model card's focus ring appears at once, it does not fade in;
// 2. no emoji used as icons on Utama (stat cards, tips): line icons instead;
// 3. small labels are sentence case and untracked (no spaced capitals);
// 4. the phone compare bar says "Bandingkan", no arrow glued on;
// 5. desktop buttons are at least 44px tall;
// 6. the Kongsi progress bar grows by transform, not by animating width.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function load(browser, width, height) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.route(/railway\.app/, (r) => r.request().url().endsWith('/health')
    ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"ok":true}' })
    : r.abort());
  await ctx.route(/shopee|susercontent|openstreetmap|slatic/, (r) => r.abort());
  await serveFixtureApi(ctx);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(1200);
  return { ctx, p, errors };
}

// Style of an element built from markup and dropped into <main>, so a rule is
// checked even where the page has not rendered that element yet.
const probe = (p, html, sel, props) => p.evaluate(([html, sel, props]) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  document.querySelector('main').appendChild(box);
  const cs = getComputedStyle(box.querySelector(sel));
  const out = {}; for (const k of props) out[k] = cs[k];
  const r = box.querySelector(sel).getBoundingClientRect(); out.h = r.height;
  box.remove();
  return out;
}, [html, sel, props]);

const EMOJI = /\p{Extended_Pictographic}/u;

(async () => {
  const browser = await chromium.launch();
  const { ctx, p, errors } = await load(browser, 1280, 800);

  // 1. Focus ring is instant: nothing transitions while the card has focus.
  const ring = await p.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = '<a class="model-card model-card-link" href="#x">Model</a>';
    document.querySelector('main').appendChild(box);
    const a = box.querySelector('a');
    a.focus();
    const cs = getComputedStyle(a);
    const out = { focusVisible: a.matches(':focus-visible'), durations: cs.transitionDuration, props: cs.transitionProperty };
    box.remove();
    return out;
  });
  check(ring.focusVisible, 'setup: the probe card matches :focus-visible');
  check(ring.durations.split(',').every((d) => parseFloat(d) === 0), `1. model card focus ring appears at once (transition ${ring.props} ${ring.durations})`);

  // 2. No emoji as icons on Utama; each stat card and tip has a line icon.
  const icons = await p.evaluate((src) => {
    const re = new RegExp(src, 'u');
    const stats = [...document.querySelectorAll('.stat-icon')].map((e) => ({ emoji: re.test(e.textContent), svg: !!e.querySelector('svg') }));
    const tips = [...document.querySelectorAll('#tips-container summary')].map((e) => ({ emoji: re.test(e.textContent), svg: !!e.querySelector('svg[aria-hidden="true"]'), text: e.textContent.trim() }));
    return { stats, tips };
  }, EMOJI.source);
  check(icons.stats.length === 3 && icons.stats.every((s) => !s.emoji && s.svg), `2. the 3 stat cards use line icons, no emoji (${JSON.stringify(icons.stats)})`);
  check(icons.tips.length === 6 && icons.tips.every((t) => !t.emoji && t.svg), `2. the 6 tips use line icons, no emoji (${icons.tips.map((t) => t.text).join(' | ')})`);
  check(icons.tips.some((t) => t.text === 'RAM 16GB Minimum untuk CS'), '2. tip titles read cleanly, with no icon text before them');

  // 3. Labels: no uppercase, no letter spacing.
  const labels = [
    ['<span class="card-stars">★★★★☆</span>', '.card-stars'],
    ['<span class="score-pill">Padan</span>', '.score-pill'],
    ['<div class="form-section-title">Butiran</div>', '.form-section-title'],
    ['<table class="compare-table"><tr><th>Model</th></tr></table>', '.compare-table th'],
    ['<table class="ranking-table"><tr><th>Universiti</th></tr></table>', '.ranking-table th'],
    ['<span class="qa-tag">CS</span>', '.qa-tag'],
    ['<span class="qa-answer-count">2 jawapan</span>', '.qa-answer-count'],
    ['<button class="answer-vote">Membantu</button>', '.answer-vote'],
  ];
  for (const [html, sel] of labels) {
    const s = await probe(p, html, sel, ['textTransform', 'letterSpacing']);
    check(s.textTransform === 'none' && (s.letterSpacing === 'normal' || parseFloat(s.letterSpacing) === 0), `3. ${sel} is sentence case and untracked (${s.textTransform}, ${s.letterSpacing})`);
  }

  // 5. Desktop buttons are at least 44px tall.
  for (const [html, sel] of [
    ['<button class="btn-link">Kongsi ulasan anda</button>', '.btn-link'],
    ['<button class="btn-secondary">Batal</button>', '.btn-secondary'],
    ['<button class="btn-primary">Hantar</button>', '.btn-primary'],
  ]) {
    const s = await probe(p, html, sel, []);
    check(s.h >= 44, `5. desktop: ${sel} is at least 44px tall (${Math.round(s.h)}px)`);
  }
  const kongsi = await p.$eval('.stats-note .btn-link, #dashboard .btn-link[data-arg="share"]', (e) => e.getBoundingClientRect().height);
  check(kongsi >= 44, `5. desktop: "Kongsi ulasan anda" on Utama is at least 44px tall (${Math.round(kongsi)}px)`);

  // 6. Progress bar: no width transition; step 2 shows two thirds.
  await p.evaluate(() => app.switchTab('share'));
  await p.waitForTimeout(200);
  const fill1 = await p.$eval('#share-progress-fill', (e) => ({ props: getComputedStyle(e).transitionProperty }));
  check(!/\bwidth\b|\ball\b/.test(fill1.props), `6. the progress fill does not animate width (${fill1.props})`);
  await p.evaluate(() => app.showShareStep(2, false));
  await p.waitForTimeout(400);
  const ratio = await p.evaluate(() => {
    const f = document.getElementById('share-progress-fill').getBoundingClientRect();
    const t = document.querySelector('.share-progress-track').getBoundingClientRect();
    return f.width / t.width;
  });
  check(Math.abs(ratio - 2 / 3) < 0.02, `6. step 2 fills two thirds of the bar (${ratio.toFixed(3)})`);
  await p.evaluate(() => app.showShareStep(3, false));
  await p.waitForTimeout(400);
  const full = await p.evaluate(() => document.getElementById('share-progress-fill').getBoundingClientRect().width / document.querySelector('.share-progress-track').getBoundingClientRect().width);
  check(Math.abs(full - 1) < 0.02, `6. step 3 fills the bar (${full.toFixed(3)})`);

  check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
  await ctx.close();

  // 4. Phone compare bar: "Bandingkan" with no arrow glued on.
  {
    const { ctx, p } = await load(browser, 390, 780);
    const txt = await p.$eval('.sb-compare', (e) => e.textContent);
    check(!/[→➜➔]/.test(txt), `4. the compare button has no glued arrow ("${txt.trim()}")`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
