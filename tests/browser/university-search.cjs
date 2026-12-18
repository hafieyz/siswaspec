// University search box in Kongsi (docs/specs/university-list.md, plan
// docs/superpowers/plans/2026-12-18-university-list.md Task 2):
// - The university field is a search box over data/universities.json.
//   Before typing: "Universiti Awam" and "Universiti & Kolej Universiti
//   Swasta", each A to Z. While typing: flat results. Last row always
//   "Tak jumpa? Taip nama penuh", which opens the free-text field.
// - The saved value is the official full name. A typed name, short name or
//   alias is matched exactly after folding, never fuzzily.
// - If the list file fails, the free-text field is shown and required.
// - Review cards show the list's short name; the leaderboard shows the full
//   name with the short name beside it.
const { chromium } = require('playwright');
const { page, check, failures } = require('./motion-chat.cjs');
const { FIXTURE } = require('../fixtures/fixture-api.cjs');

const UPTM = 'Universiti Poly-Tech Malaysia';
const DRAFT_KEY = 'siswaSpecs_shareDraft';

// Captures the Kongsi POST and answers 201; GETs fall through to the fixture.
const capturePosts = (posts) => (p) => p.route(/railway\.app\/api\/submissions$/, (r) => {
  if (r.request().method() !== 'POST') return r.fallback();
  posts.push(JSON.parse(r.request().postData()));
  return r.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"id":"new-1"}' });
});

async function openShare(t) {
  await t.p.evaluate(() => app.switchTab('share'));
  await t.p.waitForFunction(() => !!app.uniIndex || document.getElementById('share-university-custom').required, null, { timeout: 5000 }).catch(() => {});
}

// Steps 1 (except the university), 2 and 3, filled directly.
async function fillRest(t) {
  await t.p.evaluate(() => {
    const set = (id, v) => { document.getElementById(id).value = v; };
    const firstOption = (id) => { const s = document.getElementById(id); s.value = [...s.options].find((o) => o.value).value; };
    set('share-name', 'Aina'); set('share-course', 'Sains Komputer'); firstOption('share-category');
    firstOption('share-brand'); set('share-model', 'Vivobook 15'); set('share-cpu', 'Core i5');
    firstOption('share-ram'); firstOption('share-storage'); set('share-price', '2500');
    app.setShareRating(4); set('share-review', 'Laptop ini bagus untuk kelas dan tugasan saya.');
  });
}

async function submit(t) {
  await t.p.evaluate(() => app.showShareStep(3, false));
  await t.p.click('#share-form button[type="submit"]');
  await t.p.waitForTimeout(500);
}

const listState = (t) => t.p.evaluate(() => {
  const input = document.getElementById('share-university');
  const list = document.getElementById('share-university-list');
  const opts = [...list.querySelectorAll('[role="option"]')];
  return {
    expanded: input.getAttribute('aria-expanded'),
    open: !list.hidden,
    headings: [...list.querySelectorAll('.uni-group-label')].map((h) => h.textContent.trim()),
    groups: [...list.querySelectorAll('[role="group"]')].map((g) => g.querySelectorAll('[role="option"]').length),
    names: opts.map((o) => o.dataset.name || ''),
    last: opts.length ? opts[opts.length - 1].textContent.trim() : '',
    count: opts.length,
    official: input.dataset.official || '',
  };
});

(async () => {
  const browser = await chromium.launch();

  // ---- 1, 7: type "uptm", keyboard pick, the POST carries the official name
  {
    const posts = [];
    const t = await page(browser, { before: capturePosts(posts) });
    await openShare(t);
    await t.p.click('#share-university');
    await t.p.keyboard.type('uptm');
    let s = await listState(t);
    check(s.names[0] === UPTM, `"uptm" lists ${UPTM} first (got "${s.names[0]}")`);
    check(s.expanded === 'true' && s.open, 'the input has aria-expanded="true" while the list is open');
    check(await t.p.$$eval('#share-university-list li, #share-university-list [data-name]', (els) => els.every((e) => e.getAttribute('role') === 'option')), 'every row has role="option"');
    await t.p.keyboard.press('Enter');
    s = await listState(t);
    check(s.official === UPTM && await t.p.inputValue('#share-university') === UPTM, `Enter picks it: the box reads "${await t.p.inputValue('#share-university')}"`);
    check(s.expanded === 'false' && !s.open, 'and the list closes');
    await fillRest(t);
    await submit(t);
    check(posts.length === 1 && posts[0].university === UPTM, `the POST carries university "${posts[0] && posts[0].university}"`);
    check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
    await t.ctx.close();
  }

  // ---- 7: ArrowDown + Enter picks
  {
    const t = await page(browser);
    await openShare(t);
    await t.p.focus('#share-university');
    await t.p.keyboard.type('malaya');
    await t.p.keyboard.press('ArrowDown');
    const active = await t.p.evaluate(() => { const i = document.getElementById('share-university'); const id = i.getAttribute('aria-activedescendant'); return id && document.getElementById(id).getAttribute('aria-selected') === 'true' ? document.getElementById(id).dataset.name : ''; });
    await t.p.keyboard.press('Enter');
    const s = await listState(t);
    check(!!active && s.official === active, `ArrowDown then Enter picks the highlighted row (${active})`);
    await t.ctx.close();
  }

  // ---- 2: before typing, two headed groups, 20 public universities
  {
    const t = await page(browser);
    await openShare(t);
    await t.p.click('#share-university');
    const s = await listState(t);
    check(s.headings.join(' | ') === 'Universiti Awam | Universiti & Kolej Universiti Swasta', `headings: ${s.headings.join(' | ')}`);
    check(s.groups[0] === 20 && s.groups[1] === 106, `20 under Awam, 106 under Swasta (got ${s.groups.join(', ')})`);
    check(s.names[0] === 'Universiti Islam Antarabangsa Malaysia', `A to Z: first is "${s.names[0]}"`);
    check(s.last === 'Tak jumpa? Taip nama penuh', `the last row is "${s.last}"`);
    await t.ctx.close();
  }

  // ---- 3: no match: only "Tak jumpa"; Enter saves nothing; validation blocks
  {
    const t = await page(browser);
    await openShare(t);
    await t.p.click('#share-university');
    await t.p.keyboard.type('zzzz');
    let s = await listState(t);
    check(s.count === 1 && s.last === 'Tak jumpa? Taip nama penuh', `"zzzz" lists only "Tak jumpa" (${s.count} rows)`);
    await t.p.keyboard.press('Enter');
    s = await listState(t);
    check(s.official === '', 'Enter with nothing highlighted picks nothing');
    check(await t.p.evaluate(() => document.getElementById('share-university-custom').classList.contains('hidden')), 'and does not open the free-text field');
    await t.p.evaluate(() => { document.getElementById('share-name').value = 'Aina'; document.getElementById('share-course').value = 'X'; const c = document.getElementById('share-category'); c.value = [...c.options].find((o) => o.value).value; });
    const errs = await t.p.evaluate(() => app.validateShareStep(1).map((e) => e.id));
    check(errs.includes('share-university'), 'step 1 does not pass with a half-typed name');
    // Moving to "Tak jumpa" and picking it opens the free-text field.
    await t.p.click('#share-university');
    await t.p.click('#share-university-list [data-none]');
    check(await t.p.evaluate(() => { const c = document.getElementById('share-university-custom'); return !c.classList.contains('hidden') && c.required; }), '"Tak jumpa" opens the free-text field, required');
    await t.ctx.close();
  }

  // ---- After "Tak jumpa", a name typed back in the box that is on the list
  // wins: the free-text field closes and the post carries the box's name.
  {
    const posts = [];
    const t = await page(browser, { before: capturePosts(posts) });
    await openShare(t);
    await t.p.click('#share-university');
    await t.p.keyboard.type('Kolej Y');
    await t.p.click('#share-university-list [data-none]');
    await t.p.fill('#share-university', 'uitm');
    await t.p.press('#share-university', 'Tab');
    const st = await t.p.evaluate(() => ({ box: document.getElementById('share-university').value, shown: !document.getElementById('share-university-custom').classList.contains('hidden') }));
    check(st.box === 'Universiti Teknologi MARA' && !st.shown, `"uitm" typed back after "Tak jumpa" resolves and closes the free-text field (${JSON.stringify(st)})`);
    await fillRest(t);
    await submit(t);
    check(posts.length === 1 && posts[0].university === 'Universiti Teknologi MARA', `and the post carries the box's name ("${posts[0] && posts[0].university}")`);
    await t.ctx.close();
  }

  // ---- 4: the free-text field: official casing / short name / not on the list
  for (const [typed, saved] of [['universiti malaya', 'Universiti Malaya'], ['uptm', UPTM], ['Kolej Komuniti Ampang', 'Kolej Komuniti Ampang']]) {
    const posts = [];
    const t = await page(browser, { before: capturePosts(posts) });
    await openShare(t);
    await t.p.click('#share-university');
    await t.p.click('#share-university-list [data-none]');
    await t.p.fill('#share-university-custom', typed);
    await fillRest(t);
    await submit(t);
    check(posts.length === 1 && posts[0].university === saved, `free text "${typed}" posts "${posts[0] && posts[0].university}"`);
    await t.ctx.close();
  }

  // ---- 5: the list file fails: free-text field, required; posting works
  {
    const posts = [];
    const t = await page(browser, { before: async (p) => { await p.route(/\/data\/universities\.json/, (r) => r.fulfill({ status: 404, body: '' })); await capturePosts(posts)(p); } });
    await openShare(t);
    const st = await t.p.evaluate(() => {
      const c = document.getElementById('share-university-custom');
      const box = document.getElementById('share-university');
      return { custom: !c.classList.contains('hidden') && c.required, box: box.offsetParent === null, label: document.querySelector('label[for="share-university-custom"]')?.textContent.trim() };
    });
    check(st.custom && st.box, 'list fails: the free-text field shows, required, and the search box is hidden');
    check(st.label === 'Universiti', `its label still reads "${st.label}"`);
    await t.p.fill('#share-university-custom', 'Universiti Teknologi MARA');
    await fillRest(t);
    await submit(t);
    check(posts.length === 1 && posts[0].university === 'Universiti Teknologi MARA', `and the post goes through (${posts[0] && posts[0].university})`);
    await t.ctx.close();
  }

  // ---- 6: drafts saved before this change restore
  {
    const draft = (d) => (p) => p.addInitScript(([k, v]) => sessionStorage.setItem(k, v), [DRAFT_KEY, JSON.stringify(d)]);
    let t = await page(browser, { before: draft({ 'share-university': 'Universiti Malaya', 'share-university-custom': '' }) });
    await openShare(t);
    let s = await listState(t);
    check(s.official === 'Universiti Malaya' && await t.p.inputValue('#share-university') === 'Universiti Malaya', `an old draft "Universiti Malaya" restores as picked ("${s.official}")`);
    await t.ctx.close();
    t = await page(browser, { before: draft({ 'share-university': 'Lain-lain', 'share-university-custom': 'Kolej X' }) });
    await openShare(t);
    const c = await t.p.evaluate(() => { const c = document.getElementById('share-university-custom'); return { shown: !c.classList.contains('hidden'), v: c.value, box: document.getElementById('share-university').value }; });
    check(c.shown && c.v === 'Kolej X' && c.box !== 'Lain-lain', `"Lain-lain" + "Kolej X" restores into the free-text field (${JSON.stringify(c)})`);
    await t.ctx.close();
  }

  // ---- 8: phone width
  {
    const t = await page(browser, { width: 360 });
    await openShare(t);
    await t.p.click('#share-university');
    const m = await t.p.evaluate(() => {
      const r = document.getElementById('share-university-list').getBoundingClientRect();
      const cs = getComputedStyle(document.getElementById('share-university-list'));
      return { left: r.left, right: r.right, h: r.height, vh: innerHeight, oy: cs.overflowY, sw: document.documentElement.scrollWidth };
    });
    check(m.left >= 0 && m.right <= 360 && m.sw <= 360, `360px: the open list fits (${Math.round(m.left)}..${Math.round(m.right)}, page ${m.sw}px wide)`);
    check(m.h <= m.vh * 0.6 && /auto|scroll/.test(m.oy), `it is about half a screen tall and scrolls inside itself (${Math.round(m.h)}px of ${m.vh}, overflow-y ${m.oy})`);
    await t.ctx.close();
  }

  // ---- 9: short names from the list on cards and the leaderboard
  {
    const subs = FIXTURE.submissions.slice(0, 4).map((s, i) => ({ ...s, university: i < 3 ? UPTM : s.university }));
    const t = await page(browser, { submissions: subs });
    await t.p.waitForFunction((n) => [...document.querySelectorAll('.uni-full')].some((e) => e.textContent === n), UPTM, { timeout: 8000 }).catch(() => {});
    const card = await t.p.evaluate((n) => { const f = [...document.querySelectorAll('.uni-full')].find((e) => e.textContent === n); return f ? f.parentElement.querySelector('.uni-short').textContent : null; }, UPTM);
    check(card === 'UPTM', `a review card for ${UPTM} shows "${card}"`);
    const row = await t.p.evaluate((n) => { const a = [...document.querySelectorAll('td .uni-link[data-uni]')].find((e) => e.dataset.uni === n); return a ? a.parentElement.textContent.replace(/\s+/g, ' ').trim() : null; }, UPTM);
    check(!!row && row.includes(UPTM) && row.includes('UPTM'), `the leaderboard row shows the full name and "UPTM" ("${row}")`);
    await t.ctx.close();
  }

  // ---- 10: English page
  {
    const t = await page(browser, { path: '/en/' });
    await openShare(t);
    await t.p.click('#share-university');
    const s = await listState(t);
    check(s.headings.join(' | ') === 'Public universities | Private universities & university colleges', `English headings: ${s.headings.join(' | ')}`);
    check(s.last === "Can't find it? Type the full name", `English last row: "${s.last}"`);
    check(s.names.includes('Universiti Malaya') && s.names.includes(UPTM), 'names stay as on the list');
    await t.ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s)`); process.exit(1); }
  console.log('\nall ok');
})().catch((e) => { console.error(e); process.exit(1); });
