// SEO basics (owner's go-ahead, 2026-12-06): robots.txt and sitemap.xml are
// served at the site root, and the page describes itself to search engines
// with Schema.org data (a WebSite and an Organization). Since English went
// live, the sitemap lists /en/ too.
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const ORIGIN = 'https://siswaspecs.com';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

(async () => {
  const robots = await fetch(SITE + '/robots.txt');
  const robotsText = robots.ok ? await robots.text() : '';
  check(robots.ok, `robots.txt is served (${robots.status})`);
  check(/^User-agent: \*$/m.test(robotsText) && /^Allow: \/$/m.test(robotsText), 'robots.txt lets every crawler in');
  check(!/^Disallow: \/\s*$/m.test(robotsText), 'robots.txt does not block the whole site');
  check(robotsText.includes(`Sitemap: ${ORIGIN}/sitemap.xml`), 'robots.txt names the sitemap');

  const sitemap = await fetch(SITE + '/sitemap.xml');
  const xml = sitemap.ok ? await sitemap.text() : '';
  check(sitemap.ok, `sitemap.xml is served (${sitemap.status})`);
  check(xml.startsWith('<?xml') && xml.includes('http://www.sitemaps.org/schemas/sitemap/0.9'), 'sitemap.xml is a sitemap');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  check(locs.join(' ') === `${ORIGIN}/ ${ORIGIN}/jadi-rakan.html ${ORIGIN}/en/`, `sitemap.xml lists the Malay and English home pages and Jadi Rakan (${locs.join(', ')})`);

  const browser = await chromium.launch();
  const p = await browser.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  await p.goto(SITE + '/index.html'); await p.waitForTimeout(800);
  const blocks = await p.$$eval('script[type="application/ld+json"]', (s) => s.map((e) => e.textContent));
  check(blocks.length === 1, `one Schema.org block (${blocks.length})`);
  let graph = [];
  try { graph = JSON.parse(blocks[0])['@graph'] || []; } catch (e) { check(false, 'the Schema.org block is valid JSON'); }
  const site = graph.find((n) => n['@type'] === 'WebSite');
  const org = graph.find((n) => n['@type'] === 'Organization');
  check(site && site.name === 'SiswaSpecs' && site.url === ORIGIN + '/' && site.inLanguage === 'ms-MY', 'a WebSite named SiswaSpecs at siswaspecs.com, in Malay');
  check(org && org.name === 'SiswaSpecs' && org.url === ORIGIN + '/' && org.email === 'hello@siswaspecs.com', 'an Organization with the contact address');
  check(org && org.logo === ORIGIN + '/assets/apple-touch-icon.png', 'the Organization logo is the site icon');
  check(site && org && site.publisher && site.publisher['@id'] === org['@id'], 'the WebSite is published by the Organization');
  const canonical = await p.getAttribute('link[rel="canonical"]', 'href');
  check(canonical === ORIGIN + '/', 'canonical is the bare origin');
  check(errors.length === 0, `no page or CSP errors (${errors.join('; ')})`);
  await browser.close();
  console.log(failures.length ? `\n${failures.length} failure(s)` : '\nall ok');
  process.exit(failures.length ? 1 : 0);
})();
