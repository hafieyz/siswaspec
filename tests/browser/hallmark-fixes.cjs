// Fixes from the Hallmark design audit (2026-12-05), items 1-6:
// 1. the model card's focus ring appears at once, it does not fade in;
// 2. no emoji used as icons on Utama (stat cards, tips): line icons instead;
// 3. small labels are sentence case and untracked (no spaced capitals);
// 4. the phone compare bar says "Bandingkan", no arrow glued on;
// 5. desktop buttons are at least 44px tall;
// 6. the Kongsi progress bar grows by transform, not by animating width.
// Then site-wide (owner's follow-up): no emoji or symbol glyphs used as icons
// on any tab (trophies, Helpful, badges, ratings, theme and menu buttons),
// and no arrows glued to the Shopee / Lazada buttons.
// Round 3: focus ring contrast, no " · " joins, no decorative dot, no prose
// dashes, three font weights, balanced headings, tidy spec notes.
const { chromium } = require('playwright');
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const { serveFreshModels } = require('../fixtures/fresh-models.cjs');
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
  // The real rows, dated today so they are not hidden, plus one listing with a
  // raw spec note: today's listings carry none, and check 6 tidies them.
  await serveFreshModels(ctx, { extraModels: [{ shop: 'lazada', id: 'z-spec-note', name: 'Acer Aspire 5 Laptop', specNote: 'I7-1255U, 16GB, 512GB SSD', priceRm: 999 }] });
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

  // Tip titles: a title that wraps to two lines (CI's fonts wrap one that
  // fits here) keeps the same height, so the tip text still lines up. The
  // line icon must not poke above the first line and make that title taller.
  const tipH = await p.$$eval('.tip-card h3', (hs) => {
    const t = hs[3].lastChild, was = t.textContent;
    t.textContent = was + ' dan Pelajar Jarak Jauh';
    const out = hs.map((h) => Math.round(h.getBoundingClientRect().height));
    t.textContent = was;
    return out;
  });
  check(new Set(tipH).size === 1, `a two-line tip title is as tall as a one-line one (${tipH.join(', ')})`);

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
    const tips = [...document.querySelectorAll('.tips-container summary')].map((e) => ({ emoji: re.test(e.textContent), svg: !!e.querySelector('svg[aria-hidden="true"]'), text: e.textContent.trim() }));
    return { stats, tips };
  }, EMOJI.source);
  check(icons.stats.length === 3 && icons.stats.every((s) => !s.emoji && s.svg), `2. the 3 stat cards use line icons, no emoji (${JSON.stringify(icons.stats)})`);
  check(icons.tips.length === 6 && icons.tips.every((t) => !t.emoji && t.svg), `2. the 6 tips use line icons, no emoji (${icons.tips.map((t) => t.text).join(' | ')})`);
  check(icons.tips.some((t) => t.text === 'RAM 16GB Minimum untuk CS'), '2. tip titles read cleanly, with no icon text before them');

  // 3. Labels: no uppercase, no letter spacing.
  const labels = [
    ['<span class="card-stars">★★★★☆</span>', '.card-stars'],
    ['<span class="score-pill">Padan</span>', '.score-pill'],
    ['<table class="compare-table"><tr><th>Model</th></tr></table>', '.compare-table th'],
    ['<table class="ranking-table"><tr><th>Universiti</th></tr></table>', '.ranking-table th'],
    ['<span class="qa-tag">CS</span>', '.qa-tag'],
    ['<span class="qa-answer-count">2 jawapan</span>', '.qa-answer-count'],
    ['<button class="answer-vote">Membantu</button>', '.answer-vote'],
    ['<span class="brand-badge">Apple</span>', '.brand-badge'],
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
  await p.evaluate(() => app.switchTab('leaderboard')); await p.waitForTimeout(500);
  const kongsi = await p.$eval('.stats-note .btn-link', (e) => e.getBoundingClientRect().height);
  check(kongsi >= 44, `5. desktop: "Kongsi ulasan anda" on the Leaderboard page is at least 44px tall (${Math.round(kongsi)}px)`);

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

  // Site-wide: no emoji or icon glyphs on any tab, at desktop, tablet and phone.
  // Emoji presentation (👍 🥇 ⭐ 💎 🌟), the variation selector that turns ⚙ into
  // ⚙️, and the symbols that stood in for icons (☾ ☀ ☰ ↗ →). Typographic ★ ☆
  // for ratings are text, not icons, and stay. The footer is prose and is
  // checked separately below.
  const BAD = /\p{Emoji_Presentation}|️|[☀☾☰↗→]/u;
  for (const [w, h] of [[1280, 800], [768, 900], [390, 844]]) {
    const { ctx, p, errors } = await load(browser, w, h);
    // A podium needs three universities with enough reviews; add them.
    await p.evaluate(() => {
      const base = app.state.allSubmissions[0] || {};
      const add = [];
      ['Uni A', 'Uni B', 'Uni C'].forEach((u, k) => { for (let i = 0; i < 3; i++) add.push({ ...base, id: `t-${k}-${i}`, university: u, name: `Tester ${k}${i}`, helpfulCount: 4, rating: 5 - k }); });
      // Enough from one name for both badges (5 reviews, 10 helpful).
      app.state.allSubmissions.push(...add);
      app.renderLeaderboard();
    });
    const seen = [];
    const scan = async (where) => {
      const bad = await p.evaluate((src) => {
        const re = new RegExp(src, 'u');
        const out = [];
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode());) {
          const el = n.parentElement;
          if (!el || el.closest('footer, script, style, [hidden], .hidden')) continue;
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden' || getComputedStyle(el).display === 'none') continue;
          if (re.test(n.textContent)) out.push(n.textContent.trim().slice(0, 40));
        }
        return out;
      }, BAD.source);
      if (bad.length) seen.push(`${where}: ${bad.slice(0, 4).join(' | ')}`);
    };
    await scan('dashboard');
    for (const tab of ['quickmatch', 'compare', 'share', 'qa']) { await p.evaluate((t) => app.switchTab(t), tab); await p.waitForTimeout(250); await scan(tab); }
    await p.evaluate(() => app.switchTab('explore'));
    for (const sub of ['reviews', 'models', 'shops']) { await p.click('#subtab-' + sub); await p.waitForTimeout(700); await scan('explore/' + sub); }
    // Dark mode swaps the theme icon; check it too.
    if (w > 640) { await p.click('#theme-toggle'); await p.waitForTimeout(150); await scan('dark'); }
    check(seen.length === 0, `${w}px: no emoji or symbol glyphs used as icons on any tab${seen.length ? ' (' + seen.join('; ') + ')' : ''}`);
    check(errors.length === 0, `${w}px: no page errors (${errors.join(' | ')})`);

    if (w === 1280) {
      await p.evaluate(() => app.switchTab('dashboard'));
      const pod = await p.$$eval('#podium .trophy', (els) => els.map((e) => ({ t: e.textContent.trim(), label: e.getAttribute('aria-label') })));
      check(pod.length === 3 && pod.map((x) => x.t).join() === '1,2,3' && pod.every((x) => /^Tempat (pertama|kedua|ketiga)$/.test(x.label)),
        `leaderboard podium shows places 1, 2, 3 (not medal emoji), names kept (${JSON.stringify(pod)})`);
      const avg = await p.$$eval('#ranking-body tr td:nth-child(5), .ranking-table tbody tr td:nth-child(5)', (els) => els.map((e) => e.textContent.trim()));
      check(avg.length > 0 && avg.every((t) => /^\d\.\d$/.test(t)), `leaderboard average is a plain number (${avg.slice(0, 3).join(', ')})`);
      const icons = await p.evaluate(() => ({ theme: !!document.querySelector('#theme-toggle svg'), menuSvg: !!document.querySelector('.menu-toggle svg') }));
      check(icons.theme && icons.menuSvg, `theme and menu buttons use line icons (${JSON.stringify(icons)})`);
      await p.evaluate(() => app.switchTab('explore')); await p.click('#subtab-reviews'); await p.waitForTimeout(600);
      const help = await p.$eval('.btn-helpful', (e) => ({ svg: !!e.querySelector('svg[aria-hidden="true"]'), text: e.textContent.replace(/\s+/g, ' ').trim() }));
      check(help.svg && /^Helpful \d+$/.test(help.text), `the Helpful button has a line icon, no emoji ("${help.text}")`);
    }
    await ctx.close();
  }

  // ---- Round 3 ----
  {
    const { ctx, p, errors } = await load(browser, 1280, 800);
    // 2. The model card focus ring is at least 3:1 against the page, light and dark.
    for (const scheme of ['light', 'dark']) {
      if (scheme === 'dark') { await p.click('#theme-toggle'); await p.waitForTimeout(150); }
      const c = await p.evaluate(() => {
        const rgb = (col) => { const cv = document.createElement('canvas'); cv.width = cv.height = 1; const x = cv.getContext('2d'); x.fillStyle = col; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
        const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const box = document.createElement('div'); box.innerHTML = '<a class="model-card model-card-link" href="#x">M</a>';
        document.querySelector('main').appendChild(box); const a = box.querySelector('a'); a.focus();
        const ring = getComputedStyle(a).outlineColor; const bg = getComputedStyle(document.body).backgroundColor; box.remove();
        const [h, l] = [lum(rgb(ring)), lum(rgb(bg))].sort((m, n) => n - m);
        return Math.round(((h + 0.05) / (l + 0.05)) * 100) / 100;
      });
      check(c >= 3, `2. ${scheme}: model card focus ring is at least 3:1 against the page (${c}:1)`);
    }
    await p.click('#theme-toggle'); await p.waitForTimeout(150);

    // 4. No decorative dot before the Quick Match source line.
    const dot = await probe(p, '<p class="qm-source">Berdasarkan ulasan graduan</p>', '.qm-source', []);
    const before = await p.evaluate(() => { const e = document.createElement('p'); e.className = 'qm-source'; document.querySelector('main').appendChild(e); const c = getComputedStyle(e, '::before').content; e.remove(); return c; });
    check(before === 'none' || before === 'normal', `4. no decorative dot before the Quick Match source line (${before})`);

    // 6. Headings balance their lines; three font weights at most.
    const wrap = await p.evaluate(() => ['h1', 'h2', 'h3'].map((t) => { const e = document.createElement(t); document.querySelector('main').appendChild(e); const cs = getComputedStyle(e); const v = cs.textWrapStyle || cs.textWrap; e.remove(); return v; }));
    check(wrap.every((v) => /balance/.test(v)), `6. h1-h3 balance their lines (${wrap.join(', ')})`);
    const weights = new Set();
    const collect = () => p.evaluate(() => {
      const out = new Set();
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('footer, script, style')) continue;
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
        out.add(getComputedStyle(el).fontWeight);
      }
      return [...out];
    });
    (await collect()).forEach((w) => weights.add(w));
    for (const tab of ['quickmatch', 'compare', 'share', 'qa']) { await p.evaluate((t) => app.switchTab(t), tab); await p.waitForTimeout(250); (await collect()).forEach((w) => weights.add(w)); }
    await p.evaluate(() => app.switchTab('explore'));
    for (const sub of ['reviews', 'models', 'shops']) { await p.click('#subtab-' + sub); await p.waitForTimeout(600); (await collect()).forEach((w) => weights.add(w)); }
    check(weights.size <= 3, `6. three font weights at most in running text (${[...weights].sort().join(', ')})`);

    // 6. Spec notes read as specs: "Core i7", not "I7".
    await p.click('#subtab-models'); await p.selectOption('#model-sort', 'price-asc'); await p.waitForTimeout(500);
    const notes = await p.$$eval('#model-grid .model-spec', (els) => els.map((e) => e.textContent.trim()));
    check(notes.length > 0 && !notes.some((t) => /\b(I[3579](-\d+)?|RYZEN ?\d|ULTRA ?\d|COREI\d)\b/.test(t)), `6. spec notes are tidied (${notes.slice(0, 4).join(' | ')})`);
    check(notes.some((t) => /Core i7/.test(t)), '6. "I7" reads as "Core i7"');
    check(errors.length === 0, `round 3: no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // 3 and 5. No " · " joins and no prose dashes in visible text, at desktop
  // and phone, on every tab (a lone "–" standing for "no value yet" is fine).
  for (const [w, h] of [[1280, 800], [390, 844]]) {
    const { ctx, p } = await load(browser, w, h);
    await p.evaluate(() => {
      const base = app.state.allSubmissions[0] || {};
      ['Uni A', 'Uni B', 'Uni C'].forEach((u, k) => { for (let i = 0; i < 3; i++) app.state.allSubmissions.push({ ...base, id: `d-${k}-${i}`, university: u, name: `T ${k}${i}` }); });
      app.state.allSubmissions.push({ ...base, id: 'd-x', university: 'Uni D', name: 'T x' });
      app.renderLeaderboard();
    });
    const found = { dots: [], dashes: [], pseudo: [] };
    const scan = async (where) => {
      const r = await p.evaluate(() => {
        const dots = [], dashes = [], pseudo = [];
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode());) {
          const el = n.parentElement;
          if (!el || el.closest('script, style, .hidden, .card-review, .qa-question-text, .answer-text, .card-quote, .model-shop')) continue;
          const b = el.getBoundingClientRect(); if (!b.width || !b.height || getComputedStyle(el).visibility === 'hidden') continue;
          const t = n.textContent;
          if (t.includes('·')) dots.push(t.trim().slice(0, 50));
          if (/[—–]/.test(t) && !/^[—–]$/.test(t.trim())) dashes.push(t.trim().slice(0, 60));
        }
        for (const el of document.querySelectorAll('.model-meta, .user-meta, .qm-source')) {
          const c = getComputedStyle(el, '::before').content; if (/·|●/.test(c)) pseudo.push(el.className + ' ' + c);
        }
        return { dots, dashes, pseudo };
      });
      for (const k of Object.keys(found)) if (r[k].length) found[k].push(`${where}: ${r[k].slice(0, 3).join(' | ')}`);
    };
    await scan('dashboard');
    for (const tab of ['quickmatch', 'compare', 'share', 'qa']) { await p.evaluate((t) => app.switchTab(t), tab); await p.waitForTimeout(250); await scan(tab); }
    await p.evaluate(() => app.switchTab('explore'));
    for (const sub of ['reviews', 'models', 'shops']) { await p.click('#subtab-' + sub); await p.waitForTimeout(700); await scan('explore/' + sub); }
    check(found.dots.length === 0 && found.pseudo.length === 0, `3. ${w}px: no " · " joins on any tab${found.dots.length + found.pseudo.length ? ' (' + found.dots.concat(found.pseudo).join('; ') + ')' : ''}`);
    check(found.dashes.length === 0, `5. ${w}px: no prose dashes on any tab${found.dashes.length ? ' (' + found.dashes.join('; ') + ')' : ''}`);
    if (w === 1280) {
      const head = await p.evaluate(() => [document.title, ...[...document.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')].map((m) => m.content || '')].filter((t) => /[—–]/.test(t)));
      check(head.length === 0, `5. page title and share titles have no dashes (${head.join(' | ')})`);
    }
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
