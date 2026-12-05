// Motion round PR 3 (docs/specs/motion-round.md, part C): button shimmer and
// press, Dashboard count-up, cards rising in, card lift, Quick Match stagger,
// and the cross-fade between tabs.
const { chromium } = require('playwright');
const { page, L, check } = require('./motion-chat.cjs');
const failures = [];
const ok = (cond, what) => { if (!cond) failures.push(what); check(cond, what); };
const running = (p, sel) => p.evaluate((s) => {
  const root = s ? document.querySelector(s) : document;
  const list = s ? (root ? root.getAnimations({ subtree: true }) : []) : document.getAnimations();
  return list.filter((a) => a.playState === 'running' && a.animationName).map((a) => a.animationName);
}, sel);

(async () => {
  const browser = await chromium.launch();

  // ---- Dashboard counters
  {
    const t = await page(browser);
    // Record the count-up's split the moment it appears: on a slow run the
    // count can be over before the first read.
    await t.ctx.addInitScript(() => {
      new MutationObserver((ms, obs) => {
        const el = document.getElementById('stat-reviews');
        const sr = el && el.querySelector('.sr-only');
        if (!sr) return;
        window.__split = { sr: sr.textContent, hidden: !!el.querySelector('[aria-hidden="true"]') };
        obs.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await t.p.reload();
    await t.p.waitForFunction(() => typeof app !== 'undefined' && app.state.allSubmissions.length > 0);
    const final = await t.p.evaluate(() => String(app.state.allSubmissions.length));
    await t.p.waitForFunction(() => window.__split, null, { timeout: 3000 }).catch(() => {});
    const early = await t.p.evaluate(() => window.__split || { sr: null, hidden: false });
    ok(early.sr === final && early.hidden, 'stat counts up behind an aria-hidden number, real value for screen readers ' + JSON.stringify(early));
    // Wait for the count-up to land (it can take longer than 1.2s on a busy machine).
    await t.p.waitForFunction((f) => document.getElementById('stat-reviews').textContent === f, final, { timeout: 4000 }).catch(() => {});
    ok(await t.p.evaluate(() => document.getElementById('stat-reviews').textContent) === final, 'stat ends on the real value (' + final + ')');
    ok(await t.p.evaluate(() => document.getElementById('stat-rating').textContent) === await t.p.evaluate(() => (app.state.allSubmissions.reduce((a, s) => a + s.rating, 0) / app.state.allSubmissions.length).toFixed(1)), 'rating ends on the real value with one decimal');
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForTimeout(300);
    await t.p.evaluate(() => app.switchTab('dashboard'));
    await t.p.waitForTimeout(150);
    ok(await t.p.evaluate(() => !document.querySelector('#stat-reviews [aria-hidden="true"]')), 'coming back to the Dashboard does not count up again');
    await t.ctx.close();
    const r = await page(browser, { reduced: true });
    ok(await r.p.evaluate(() => { const el = document.getElementById('stat-reviews'); return !el.querySelector('span') && el.textContent === String(app.state.allSubmissions.length); }), 'reduced: final value at once, no split');
    await r.ctx.close();
  }

  // ---- Cards rise in on scroll (Teroka reviews)
  {
    const t = await page(browser, { width: 1366 });
    await t.p.evaluate(() => app.switchTab('explore'));
    // The tab changes inside a view transition, which waits for a frame:
    // wait for the view, not a fixed time.
    await t.p.waitForFunction(() => !document.getElementById('view-explore').classList.contains('hidden') && document.querySelector('#explore-grid .laptop-card'));
    await t.p.waitForTimeout(300);
    const st = await t.p.evaluate(() => {
      const cards = [...document.querySelectorAll('#explore-grid .laptop-card')];
      const vh = innerHeight;
      return {
        n: cards.length,
        visibleWithReveal: cards.filter((c) => c.getBoundingClientRect().top < vh && c.classList.contains('reveal')).length,
        belowWithReveal: cards.filter((c) => c.getBoundingClientRect().top >= vh && c.classList.contains('reveal')).length,
        below: cards.filter((c) => c.getBoundingClientRect().top >= vh).length,
      };
    });
    ok(st.n > 0 && st.visibleWithReveal === 0, 'cards already on screen do not animate ' + JSON.stringify(st));
    ok(st.below > 0 && st.belowWithReveal === st.below, 'cards below the fold wait to rise in ' + JSON.stringify(st));
    await t.p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await t.p.waitForTimeout(700);
    ok(await t.p.evaluate(() => [...document.querySelectorAll('#explore-grid .laptop-card.reveal')].some((c) => c.classList.contains('is-revealed'))), 'scrolled-to cards are revealed');
    await t.p.evaluate(() => window.scrollTo(0, 0));
    await t.p.waitForTimeout(300);
    await t.p.evaluate(() => app.renderExploreView());
    await t.p.waitForTimeout(100);
    ok(await t.p.evaluate(() => [...document.querySelectorAll('#explore-grid .laptop-card')].filter((c) => c.getBoundingClientRect().top < innerHeight).every((c) => !c.classList.contains('reveal'))), 're-render does not re-animate on-screen cards');
    await t.ctx.close();
  }

  // ---- Quick Match stagger
  {
    const t = await page(browser);
    await t.p.evaluate((ls) => { app.switchTab('quickmatch'); document.getElementById('qm-results').classList.remove('hidden'); app.renderQmSpecs({ listings: ls, pricesAsOf: '2026-07-30' }, 'Engineering', 3000); }, [L('1'), L('2'), L('3')]);
    const iv = await t.p.$$eval('#qm-results-grid .ai-card', (els) => els.map((e) => e.classList.contains('stagger-in') ? getComputedStyle(e).getPropertyValue('--i').trim() : null));
    ok(JSON.stringify(iv) === JSON.stringify(['0', '1', '2']), 'Quick Match cards reveal one by one ' + JSON.stringify(iv));
    await t.ctx.close();
  }

  // ---- Buttons: shimmer and press
  {
    // The Ask box's send button has its own flame effect instead (flame-send.cjs),
    // so the shimmer is checked on Quick Match's "Seterusnya".
    const showQm = (p) => p.evaluate(() => { app.switchTab('quickmatch'); document.getElementById('qm-step-1').classList.add('hidden'); document.getElementById('qm-step-2').classList.remove('hidden'); });
    const QM = '#qm-step-2 .btn-primary';
    const t = await page(browser, { width: 1366 });
    await showQm(t.p); await t.p.waitForTimeout(300);
    await t.p.hover(QM);
    await t.p.waitForTimeout(80);
    ok((await running(t.p, QM)).includes('shimmer'), 'desktop: hovering a primary button plays the shimmer');
    await t.p.hover('#hero-ask .hero-ask-send').catch(() => {});
    await t.ctx.close();
    const ph = await page(browser, { width: 360 });
    await ph.p.waitForTimeout(400);
    ok(!(await ph.p.evaluate(() => document.querySelector('#hero-ask .hero-ask-send').classList.contains('shimmer-once'))), 'phone: the Ask box\'s send button doesn\'t shimmer (it has the flame)');
    await showQm(ph.p); await ph.p.waitForTimeout(400);
    ok(await ph.p.evaluate((q) => document.querySelector(q).classList.contains('shimmer-once'), QM), 'phone: a primary button shimmers once when it first shows');
    await ph.ctx.close();
  }

  // ---- Reduced motion: nothing running on Dashboard, Teroka, Quick Match
  {
    const t = await page(browser, { reduced: true });
    for (const tab of ['dashboard', 'explore', 'quickmatch']) {
      await t.p.evaluate((x) => app.switchTab(x), tab);
      await t.p.waitForTimeout(500);
      await t.p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await t.p.waitForTimeout(400);
      const r = await running(t.p);
      ok(r.length === 0, `reduced: no running animations on ${tab} ` + JSON.stringify(r));
      await t.p.evaluate(() => window.scrollTo(0, 0));
    }
    ok(t.errors.length === 0, 'no page errors ' + JSON.stringify(t.errors));
    await t.ctx.close();
  }

  // ---- Task 9: cross-fade between tabs
  const spy = (ctx) => ctx.addInitScript(() => {
    window.__vt = 0;
    if (document.startViewTransition) {
      const orig = document.startViewTransition.bind(document);
      document.startViewTransition = (cb) => { window.__vt++; return orig(cb); };
    }
  });
  {
    const t = await page(browser, { width: 1366 });
    await spy(t.ctx);
    await t.p.reload();
    await t.p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 15000 }).catch(() => {});
    await t.p.waitForTimeout(300);
    ok(await t.p.evaluate(() => window.__vt) === 0, 'first load does not cross-fade');
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForTimeout(500);
    ok(await t.p.evaluate(() => window.__vt) === 1, 'switching tab cross-fades');
    ok(await t.p.evaluate(() => !document.getElementById('view-explore').classList.contains('hidden') && document.getElementById('view-dashboard').classList.contains('hidden')), 'the new view is shown after the fade');
    // Review Focus 5: things that switch tab and then use the new view.
    await t.p.evaluate(() => app.switchTab('leaderboard'));
    await t.p.waitForTimeout(400);
    await t.p.click('.stats-note [data-act="tab"][data-arg="share"]');
    await t.p.waitForTimeout(1000);
    ok(await t.p.evaluate(() => !document.getElementById('view-share').classList.contains('hidden')), '"Kongsi ulasan anda" lands on Kongsi');
    ok(await t.p.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('#view-share, .nav-tabs, .bottom-nav, .stats-note')), 'focus is not stranded in a hidden view: ' + await t.p.evaluate(() => document.activeElement.id || document.activeElement.className));
    await t.ctx.close();
  }
  {
    const t = await page(browser, { width: 1366, bodies: [require('./motion-chat.cjs').run(require('./motion-chat.cjs').tool('c1', 'show_laptops', { listings: [L('1'), L('2'), L('3')] }), require('./motion-chat.cjs').say('Ini dia.'))] });
    await spy(t.ctx);
    await t.p.evaluate(() => advisor.ask('Kejuruteraan RM3000'));
    await t.p.waitForFunction(() => advisor.state.status !== 'streaming', null, { timeout: 15000 }).catch(() => {});
    await t.p.waitForTimeout(200);
    await t.p.click('.ai-followups .ai-chip:has-text("Bandingkan 3 ini")');
    await t.p.waitForTimeout(1000);
    ok(await t.p.evaluate(() => !document.getElementById('view-compare').classList.contains('hidden') && document.querySelectorAll('#compare-tbody tr').length > 0), '"Bandingkan 3 ini" lands on a filled compare table');
    await t.ctx.close();
  }
  {
    const t = await page(browser, { reduced: true });
    await spy(t.ctx);
    await t.p.reload();
    await t.p.waitForTimeout(300);
    await t.p.evaluate(() => app.switchTab('explore'));
    await t.p.waitForTimeout(400);
    ok(await t.p.evaluate(() => window.__vt) === 0, 'reduced: tabs switch without a cross-fade');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
