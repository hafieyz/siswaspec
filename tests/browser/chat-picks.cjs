// No Shopee picks in Tanya's chat (docs/specs/shopee-picks.md, removed 11 Dec).
// Even if an older advisor still sends `picks` in show_peers, the chat shows
// no picks section and no pick card; the peer strip or invite still shows.
const { chromium } = require('playwright');
const { tool, say, run, page, askAndWait, check, failures } = require('./motion-chat.cjs');

const PICK = (id) => ({ id, name: 'Laptop ' + id, variant: '16GB, 512GB', shopName: 'Kedai ' + id,
  why: 'Good ' + id, whyMs: 'Sesuai ' + id, url: 'https://invl.me/' + id });
const PEERS = (picks, scope = 'category') => tool('p1', 'show_peers', scope === 'none'
  ? { scope: 'none', category: 'CS', picks }
  : { scope, category: 'CS', label: 'CS', students: 3, searchTerms: [], picks });

const read = (t) => t.p.evaluate(() => ({
  sections: document.querySelectorAll('#ai-log .ai-picks').length,
  cards: document.querySelectorAll('#ai-log .pick-card').length,
  shopee: /Pilihan pelajar|Student pick|Semak harga di Shopee/.test(document.getElementById('ai-log').textContent),
  strip: document.querySelectorAll('#ai-log .ai-peers').length,
  invite: document.querySelectorAll('#ai-log .ai-peers-invite').length,
}));

(async () => {
  const browser = await chromium.launch();
  for (const scope of ['category', 'none']) {
    const t = await page(browser, { bodies: [run(PEERS([PICK('a'), PICK('b')], scope), say('Pelajar CS guna ini.'))] });
    await askAndWait(t, 'Saya pelajar CS');
    const r = await read(t);
    check(r.sections === 0 && r.cards === 0 && !r.shopee, `${scope}: no picks section or pick card in the chat (${JSON.stringify(r)})`);
    check(scope === 'none' ? r.invite === 1 : r.strip === 1, `${scope}: the peer ${scope === 'none' ? 'invite' : 'strip'} still shows (${JSON.stringify(r)})`);
    await t.ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
