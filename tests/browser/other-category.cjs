// "Lain-lain" course category (owner 2026-12-18): a course that fits none of
// the 8 categories is stored as Other. Kongsi, the Teroka filter and the Q&A
// tag offer it as the last option; Quick Match keeps its 8 cards, because
// Other has no laptop needs. The English page calls it "Other".
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const OTHER = Object.assign({}, FIXTURE.submissions[0], {
  id: 's-other', course: 'Sarjana Muda Sains Sukan', courseCategory: 'Other', laptopModel: 'Sukan Book 14'
});

async function open(browser, url) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/cloudflareinsights/, (r) => r.abort());
  await ctx.route(/railway\.app/, (r) => r.abort());
  await serveFixtureApi(ctx, { submissions: FIXTURE.submissions.concat([OTHER]) });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + url);
  await p.waitForTimeout(900);
  return { ctx, p, errors };
}
const lastOption = (p, id) => p.$eval('#' + id, (s) => {
  const o = s.options[s.options.length - 1];
  return { value: o.value, text: o.textContent.trim(), count: s.options.length };
});

(async () => {
  const browser = await chromium.launch();

  // Malay page: the three selects end with Lain-lain; Quick Match has 8 cards.
  {
    const { ctx, p, errors } = await open(browser, '/');
    for (const id of ['share-category', 'filter-category', 'qa-tag']) {
      const o = await lastOption(p, id);
      check(o.value === 'Other' && o.text === 'Lain-lain' && o.count === 10, `${id} ends with Lain-lain (${JSON.stringify(o)})`);
    }
    await p.evaluate(() => app.switchTab('quickmatch'));
    await p.waitForTimeout(300);
    const qm = await p.$$eval('#qm-cat-cards .qm-cat-card', (els) => els.map((e) => e.getAttribute('data-arg')));
    check(qm.length === 8 && !qm.includes('Other'), `Quick Match keeps its 8 category cards (${qm.join(',')})`);

    // Teroka: filtering by Lain-lain shows the Other review and its chip.
    await p.evaluate(() => { app.switchTab('explore', 'reviews'); document.getElementById('filter-category').value = 'Other'; app.handleFilter(); });
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({
      cards: [...new Set([...document.querySelectorAll('#explore-grid [data-id]')].map((c) => c.getAttribute('data-id')))],
      chips: [...document.querySelectorAll('#filter-chips .filter-chip')].map((c) => c.textContent.trim())
    }));
    check(r.cards.length === 1 && r.cards[0] === 's-other', `Teroka filter Lain-lain shows only the Other review (${r.cards.join(',')})`);
    check(r.chips.some((t) => t.includes('Lain-lain')), `the filter chip reads Lain-lain (${r.chips.join(' | ')})`);
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // Kongsi: Lain-lain can be picked (the Kongsi submit sends the select's value
  // as courseCategory; the API accepts Other from siswaspec-api PR 13).
  {
    const { ctx, p } = await open(browser, '/');
    await p.evaluate(() => app.switchTab('share'));
    await p.selectOption('#share-category', 'Other');
    const picked = await p.$eval('#share-category', (s) => s.value);
    check(picked === 'Other', `Kongsi can pick Lain-lain (${picked})`);
    await ctx.close();
  }

  // English page: the option is called Other.
  {
    const { ctx, p } = await open(browser, '/en/');
    for (const id of ['share-category', 'filter-category', 'qa-tag']) {
      const o = await lastOption(p, id);
      check(o.value === 'Other' && o.text === 'Other', `/en/ ${id} ends with Other (${JSON.stringify(o)})`);
    }
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} FAILED`); process.exit(1); }
  console.log('\nall passed');
})();
