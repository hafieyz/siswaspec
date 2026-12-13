// English support (docs/specs/english-support.md), live since step 4: the
// build writes an English copy of the page at /en/, the BM | EN switch shows
// in the header, the Lagi sheet and the footer, Malay is the default, and a
// remembered English choice sends / to /en/ before paint.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const ORIGIN = 'https://siswaspecs.com';
const AXE = require.resolve('axe-core/axe.min.js', { paths: [process.cwd(), __dirname] });
const MS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'i18n', 'ms.json'), 'utf8'));
const EN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'i18n', 'en.json'), 'utf8'));
const SHOPS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'shops.json'), 'utf8'));
const { serveFixtureApi } = require('../fixtures/fixture-api.cjs');
const failures = [];
const I18nExpect = (D, key, vars) => D[key].replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

async function open(browser, url, opts = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  const errors = [];
  const bad = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  p.on('response', (r) => { if (r.url().startsWith(SITE) && r.status() >= 400) bad.push(`${r.status()} ${r.url().slice(SITE.length)}`); });
  await p.goto(SITE + url);
  await p.waitForTimeout(900);
  return { ctx, p, errors, bad };
}

(async () => {
  const browser = await chromium.launch();

  // Malay page: the default, switch showing.
  {
    const { ctx, p, errors } = await open(browser, '/');
    check(await p.getAttribute('html', 'lang') === 'ms', 'the home page is in Malay');
    check(await p.evaluate(() => window.I18n && I18n.lang === 'ms' && I18n.locale === 'ms-MY'), 'I18n.lang is ms');
    check(await p.evaluate(() => !document.querySelector('.lang-switch-nav').classList.contains('hidden')), 'the BM | EN switch shows in the header');
    check(await p.$('footer .lang-switch') === null, 'the footer has no BM | EN switch (header only)');
    check(await p.$('meta[name="robots"]') === null, 'the Malay page is indexable');
    const alt = await p.$$eval('link[hreflang]', (l) => l.map((e) => `${e.hreflang}=${e.getAttribute('href')}`));
    check(alt.join(' ') === `ms=${ORIGIN}/ en=${ORIGIN}/en/ x-default=${ORIGIN}/`, `/ has hreflang for both languages (${alt.join(' ')})`);
    check((await p.textContent('.hero-headline')).includes('Laptop yang ngam'), 'the Malay headline is unchanged');
    check(await p.evaluate(() => I18n.t('no.such.key') === 'no.such.key'), 'I18n.t falls back to the key');
    check(errors.length === 0, `no page or CSP errors on / (${errors.join('; ')})`);
    await ctx.close();
  }

  // English page.
  {
    const { ctx, p, errors, bad } = await open(browser, '/en/');
    check(await p.getAttribute('html', 'lang') === 'en', '/en/ is <html lang="en">');
    check(await p.evaluate(() => I18n.lang === 'en' && I18n.locale === 'en-MY'), 'I18n.lang is en on /en/');
    check(await p.getAttribute('link[rel="canonical"]', 'href') === ORIGIN + '/en/', 'canonical is /en/');
    check(await p.$('meta[name="robots"]') === null, '/en/ is indexable');
    const enAlt = await p.$$eval('link[hreflang]', (l) => l.map((e) => `${e.hreflang}=${e.getAttribute('href')}`));
    check(enAlt.join(' ') === `ms=${ORIGIN}/ en=${ORIGIN}/en/ x-default=${ORIGIN}/`, `/en/ has the same hreflang links (${enAlt.join(' ')})`);
    check(await p.getAttribute('meta[property="og:locale"]', 'content') === 'en_MY', 'og:locale is en_MY');
    const ld = JSON.parse(await p.textContent('script[type="application/ld+json"]'));
    check(ld['@graph'].find((n) => n['@type'] === 'WebSite').inLanguage === 'en-MY', 'JSON-LD inLanguage is en-MY');
    check(await p.title() === EN['html.head.siswaspecs-portal-spesifikasi'], 'the title is English');
    check(await p.getAttribute('.hero-headline', 'aria-label') === EN['html.hero.laptop-yang-ngam-2'], 'the headline is English');
    const wave = await p.$$eval('.hero-accent .wave-letter', (s) => s.map((e) => e.textContent).join(''));
    check(wave === EN['html.hero.accent'].replace(/ /g, ''), `the wave letters spell the English accent (${wave})`);
    // The built HTML, before any script runs: scripts still write some Malay
    // (advisor.js, review-strip.js ...), which steps 2 and 3 translate.
    const raw = await (await fetch(SITE + '/en/')).text();
    const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const leaves = [...raw.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)];
    const wrong = leaves.filter((m) => dec(m[2]) !== EN[m[1]]).map((m) => m[1]);
    check(leaves.length > 150 && wrong.length === 0, `every tagged text in /en/ is the English string (${leaves.length} checked; ${wrong.slice(0, 5).join(', ')})`);
    check(await p.isVisible('.hero-headline'), 'the page renders (styles and scripts load from /en/)');
    check(bad.length === 0, `no failed requests from /en/ (${bad.join(', ')})`);
    check(errors.length === 0, `no page or CSP errors on /en/ (${errors.join('; ')})`);
    await ctx.close();
  }

  // Malay is the default: no stored choice, no redirect (whatever the browser language).
  {
    const ctx = await browser.newContext({ locale: 'en-GB' });
    const p = await ctx.newPage();
    await p.goto(SITE + '/#/teroka'); await p.waitForTimeout(500);
    check(new URL(p.url()).pathname === '/', 'an English browser with no stored choice stays on the Malay page');
    await ctx.close();
  }

  // The switch: switching keeps the hash, the choice is remembered.
  {
    const { ctx, p, errors } = await open(browser, '/#/teroka', { viewport: { width: 1280, height: 800 } });
    check(await p.isVisible('.lang-switch-nav'), 'the header switch shows');
    check(await p.getAttribute('.lang-switch-nav [data-lang="ms"]', 'aria-pressed') === 'true', 'BM is pressed on the Malay page');
    await Promise.all([p.waitForURL(/\/en\//), p.click('.lang-switch-nav [data-lang="en"]')]);
    const u = new URL(p.url());
    check(u.pathname === '/en/' && u.hash === '#/teroka', `EN goes to /en/ on the same hash (${u.pathname}${u.hash})`);
    await p.waitForTimeout(500);
    check(await p.getAttribute('.lang-switch-nav [data-lang="en"]', 'aria-pressed') === 'true', 'EN is pressed on the English page');
    await p.goto(SITE + '/#/leaderboard'); await p.waitForURL(/\/en\//);
    const r = new URL(p.url());
    check(r.pathname === '/en/' && r.hash === '#/leaderboard', `a remembered English choice sends / to /en/ (${r.pathname}${r.hash})`);
    await p.waitForTimeout(500);
    await Promise.all([p.waitForURL((x) => new URL(x).pathname === '/'), p.click('.lang-switch-nav [data-lang="ms"]')]);
    await p.waitForTimeout(500);
    check(new URL(p.url()).pathname === '/' && await p.getAttribute('html', 'lang') === 'ms', 'BM goes back to the Malay page and stays there');
    check(errors.length === 0, `no page or CSP errors while switching (${errors.join('; ')})`);
    await ctx.close();
  }

  // Step 2: text app.js writes follows the page language (and Malay is unchanged).
  for (const [url, D, lang] of [['/', MS, 'ms'], ['/en/', EN, 'en']]) {
    const { ctx, p, errors } = await open(browser, url + '#/quickmatch', { viewport: { width: 1280, height: 860 } });
    const cats = await p.$$eval('#qm-cat-cards .qm-cat-name', (e) => e.map((x) => x.textContent));
    check(cats[0] === D['cat.cs'] && cats[2] === D['cat.engineering'], `${lang}: Quick Match course cards (${cats.slice(0, 3).join(', ')})`);
    const prio = await p.$$eval('#qm-prio-cards .qm-cat-name', (e) => e.map((x) => x.textContent));
    check(prio.join('|') === [D['qm.prio-performance'], D['qm.prio-balanced']].join('|'), `${lang}: Quick Match priority cards (${prio.join(', ')})`);
    const opt = await p.$eval('#filter-category', (s) => s.options[1] && s.options[1].textContent);
    check(opt === D['cat.cs'], `${lang}: course filter options (${opt})`);
    check(await p.evaluate(() => app.categoryLabel('Health-Medicine')) === D['cat.health-medicine'], `${lang}: course tag labels`);
    const step = await p.evaluate(() => { app.showShareStep(2, false); return document.getElementById('share-step-status').textContent; });
    check(step === I18nExpect(D, 'share.step-status', { n: 2, name: D['share.step-laptop'] }), `${lang}: Kongsi step status (${step})`);
    const filterBtn = await p.textContent('#filter-open');
    check(filterBtn.trim().startsWith(D['filter.button']), `${lang}: the filter button (${filterBtn.trim()})`);
    const leaked = await p.evaluate(() => [...document.body.querySelectorAll('*')].filter((e) => e.children.length === 0 && /^[a-z]+\.[a-z0-9-]+$/.test(e.textContent.trim())).map((e) => e.textContent.trim()));
    check(leaked.length === 0, `${lang}: no raw dictionary keys on the page (${leaked.slice(0, 5).join(', ')})`);
    check(errors.length === 0, `${lang}: no page errors (${errors.join('; ')})`);
    await ctx.close();
  }

  // Step 3: advisor.js, hero.js, review-strip.js, the islands, the tips and
  // the shop notes follow the page language; the chat sends it as
  // forwardedProps.lang so the AI answers in it.
  for (const [url, D, lang] of [['/', MS, 'ms'], ['/en/', EN, 'en']]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const agent = [];
    await ctx.route(/railway\.app/, async (r) => {
      const u = r.request().url();
      const cors = { 'access-control-allow-origin': '*' };
      if (u.endsWith('/health')) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"ok":true}' });
      if (u.endsWith('/event')) return r.fulfill({ status: 204, headers: cors });
      if (u.endsWith('/agent')) {
        agent.push(JSON.parse(r.request().postData()));
        return r.fulfill({ status: 200, contentType: 'text/event-stream', headers: cors, body: 'data: {"type":"RUN_STARTED"}\n\ndata: {"type":"RUN_FINISHED"}\n\n' });
      }
      return r.abort();
    });
    await ctx.route(/shopee|susercontent|lazada/, (r) => r.abort());
    await serveFixtureApi(ctx);
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(SITE + url);
    await p.waitForFunction(() => typeof advisor !== 'undefined' && advisor.enabled(), null, { timeout: 5000 }).catch(() => {});
    await p.waitForTimeout(500);
    check(await p.getAttribute('#hero-input', 'placeholder') === D['ai.placeholder'], `${lang}: the AI box placeholder`);
    const tip = await p.$eval('.tips-container .tip-card h3', (e) => e.textContent.trim());
    check(tip === D['tip.t1.title'], `${lang}: survival tips (${tip})`);
    const invite = await p.evaluate(() => { const e = document.querySelector('#hero-invite .hero-invite-text'); return e ? e.textContent : ''; });
    const countRe = new RegExp('^' + D['strip.invite-count'].replace(/[.?*+()[\]\\^$|]/g, '\\$&').replace('{count}', '\\d+') + '$');
    check(invite === D['strip.invite-first'] || countRe.test(invite), `${lang}: the Review invite (${invite})`);
    await p.evaluate(() => app.switchTab('leaderboard'));
    await p.waitForSelector('.podium-stage', { timeout: 3000 }).catch(() => {});
    const podium = await p.getAttribute('.podium-stage', 'aria-label').catch(() => null);
    check(podium === D['podium.stage-label'], `${lang}: the podium island (${podium})`);
    await p.evaluate(() => { app.switchTab('explore'); document.getElementById('subtab-shops').click(); });
    await p.waitForFunction(() => document.getElementById('shop-attrib').textContent.length > 0, null, { timeout: 5000 }).catch(() => {});
    const attrib = await p.textContent('#shop-attrib');
    check(attrib === (lang === 'en' ? SHOPS.attribution_en : SHOPS.attribution), `${lang}: shop data attribution (${attrib})`);
    const cloud = SHOPS.shops.find((x) => x.id === 'c-cloud-tech-computer');
    await p.fill('#shop-search', cloud.name);
    await p.waitForTimeout(400);
    const notes = await p.$$eval('#shop-list .shop-extra', (e) => e.map((x) => x.textContent));
    check(notes.includes(lang === 'en' ? cloud.note_en : cloud.note), `${lang}: shop notes are in the page language (${notes.join(', ')})`);
    await p.evaluate(() => app.switchTab('dashboard'));
    await p.waitForTimeout(300);
    // Desktop opens on the course + budget form; the chips are in Tanya AI mode.
    await p.evaluate(() => hero.setEntry('ask'));
    await p.click('.hero-chip >> nth=0');
    await p.waitForTimeout(800);
    check(agent[0] && agent[0].forwardedProps && agent[0].forwardedProps.lang === lang, `${lang}: the chat sends forwardedProps.lang=${lang}`);
    check(errors.length === 0, `${lang}: no page errors in step 3 (${errors.join('; ')})`);
    await ctx.close();
  }

  // axe on the English page, light and dark.
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await open(browser, '/en/', { viewport: { width: 1280, height: 860 }, colorScheme: scheme });
    await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), scheme);
    await p.addScriptTag({ content: fs.readFileSync(AXE, 'utf8') });
    const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }))
      .violations.map((x) => `${x.id}(${x.nodes.map((n) => n.target.join(' ')).join('|')})`));
    check(v.length === 0, `${scheme}: axe finds nothing on /en/ with the switch showing (${v.join(', ')})`);
    await ctx.close();
  }

  // Phones: BM | EN and the theme button sit in the header beside the logo,
  // not in the Lagi sheet, and all three fit down to 320px.
  for (const width of [320, 360]) {
    const { ctx, p } = await open(browser, '/', { viewport: { width, height: 740 }, hasTouch: true, isMobile: true });
    check(await p.isVisible('.lang-switch-nav') && await p.isVisible('#theme-toggle'), `${width}px: the header shows BM | EN and the theme button`);
    const b = await p.evaluate(() => Object.fromEntries(['.navbar .logo', '.lang-switch-nav', '#theme-toggle', '.lang-switch-nav [data-lang="en"]'].map((s) => {
      const r = document.querySelector(s).getBoundingClientRect(); return [s, [r.left, r.right, r.width, r.height]];
    })));
    const [logo, sw, theme, opt] = [b['.navbar .logo'], b['.lang-switch-nav'], b['#theme-toggle'], b['.lang-switch-nav [data-lang="en"]']];
    check(logo[1] <= sw[0] && sw[1] <= theme[0] && theme[1] <= width, `${width}px: logo, switch and theme button do not overlap or overflow (${Math.round(logo[1])} ${Math.round(sw[0])}-${Math.round(sw[1])} ${Math.round(theme[0])}-${Math.round(theme[1])})`);
    check(opt[2] >= 44 && opt[3] >= 44 && theme[2] >= 44 && theme[3] >= 44, `${width}px: switch and theme buttons are a real touch size (${opt[2]}x${opt[3]}, ${theme[2]}x${theme[3]})`);
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: no sideways scroll`);
    await p.click('[data-act="more-open"]'); await p.waitForTimeout(400);
    check(await p.$('#more-sheet .lang-switch') === null && await p.$('#more-theme') === null, `${width}px: the Lagi sheet has no language or dark mode rows`);
    await ctx.close();
  }

  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
