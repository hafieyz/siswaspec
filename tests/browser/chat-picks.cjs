// Shopee picks in Tanya's course step (docs/specs/shopee-picks.md, Delivery 2).
// The advisor's show_peers payload may carry `picks` (at most 3, no price).
// - Shown once per chat, at the end of that turn, under "Pilihan pelajar di
//   Shopee", as the same cards as Teroka: name, variant, why, shop, "Semak
//   harga di Shopee" to the invl.me link, the commission line right under it.
// - Only https invl.me links survive; a turn with none shows no section.
// - Shown with scope "none" too. Never a price. Text stays text.
// - English page in English. Phones: 44px button, no sideways scroll at 320px.
const { chromium } = require('playwright');
const { tool, say, run, page, askAndWait, check, failures } = require('./motion-chat.cjs');

const PICK = (id, url, extra = {}) => ({ id, name: 'Laptop ' + id, variant: '16GB, 512GB', shopName: 'Kedai ' + id,
  why: 'Good ' + id, whyMs: 'Sesuai ' + id, url, ...extra });
const PEERS = (picks, scope = 'category') => tool('p1', 'show_peers', scope === 'none'
  ? { scope: 'none', category: 'CS', picks }
  : { scope, category: 'CS', label: 'CS', students: 3, searchTerms: [], picks });

const read = (t) => t.p.evaluate(() => {
  const secs = [...document.querySelectorAll('#ai-log .ai-picks')];
  const s = secs[0];
  if (!s) return { n: 0 };
  const turn = s.closest('.ai-turn');
  const kids = [...turn.children];
  return {
    n: secs.length,
    last: kids[kids.length - 1] === s,
    title: (s.querySelector('h3, h2') || {}).textContent || '',
    cards: [...s.querySelectorAll('.pick-card')].map((c) => {
      const a = c.querySelector('a.pick-cta');
      const line = c.querySelector('.pick-commission');
      const ch = [...c.children];
      return {
        name: (c.querySelector('.pick-name') || {}).textContent || '', why: (c.querySelector('.pick-why') || {}).textContent || '',
        cta: a ? a.textContent.trim() : '', href: a ? a.href : '', rel: a ? a.rel : '', target: a ? a.target : '',
        line: line ? line.textContent.trim() : '', after: !!(a && line && ch.indexOf(line) === ch.indexOf(a) + 1),
        price: /RM\s?\d/.test(c.textContent),
      };
    }),
    pwned: window.__pwned === 1 || !!s.querySelector('img, b'),
  };
});

(async () => {
  const browser = await chromium.launch();
  {
    const picks = [PICK('a', 'https://invl.me/a'), PICK('b', 'http://invl.me/b'), PICK('c', 'https://invl.me.evil.test/c'),
      PICK('d', 'javascript:alert(1)'), PICK('e', 'https://invl.me/e', { name: '<img src=x onerror=window.__pwned=1>E', whyMs: '<b>x</b>' }),
      PICK('f', 'https://invl.me/f'), PICK('g', 'https://invl.me/g')];
    const t = await page(browser, { bodies: [run(PEERS(picks), say('Pelajar CS guna ini.'))] });
    await askAndWait(t, 'Saya pelajar CS');
    const r = await read(t);
    check(r.n === 1, `one picks section in the chat (${r.n})`);
    check(r.last, 'the picks come at the end of that turn, after the reply');
    check(/Pilihan pelajar di Shopee/.test(r.title), `titled "Pilihan pelajar di Shopee" (${r.title})`);
    check(r.cards.map((c) => c.href).join(' ') === 'https://invl.me/a https://invl.me/e https://invl.me/f',
      `only https invl.me links, at most 3 (${r.cards.map((c) => c.href).join(' ')})`);
    const a = r.cards[0] || {};
    check(a.name === 'Laptop a' && a.why === 'Sesuai a', `card name and Malay why (${a.name} / ${a.why})`);
    check(a.cta === 'Semak harga di Shopee' && a.target === '_blank' && /sponsored/.test(a.rel) && /nofollow/.test(a.rel), `button and rel (${a.cta}, ${a.rel})`);
    check(r.cards.every((c) => c.line === 'Kami mungkin terima komisen. Harga anda sama.' && c.after), 'commission line right under every button');
    check(r.cards.every((c) => !c.price), 'no price on a pick');
    check(!r.pwned && /<img/.test((r.cards[1] || {}).name), 'text from the advisor stays text');

    // Once per chat: a second show_peers in a later turn adds no second section.
    await t.ctx.close();
  }
  {
    const t = await page(browser, { bodies: [run(PEERS([PICK('a', 'https://invl.me/a')]), say('Satu.')), run(PEERS([PICK('z', 'https://invl.me/z')]), say('Dua.'))] });
    await askAndWait(t, 'CS');
    await askAndWait(t, 'CS lagi');
    const r = await read(t);
    check(r.n === 1 && (r.cards[0] || {}).name === 'Laptop a', `once per chat (${r.n})`);
    await t.ctx.close();
  }
  {
    const t = await page(browser, { bodies: [run(PEERS([PICK('a', 'https://invl.me/a')], 'none'), say('Belum ada.'))] });
    await askAndWait(t, 'CS');
    const r = await read(t);
    const invite = await t.p.$$eval('#ai-log .ai-peers-invite', (b) => b.length);
    check(r.n === 1 && invite === 1, `nobody shared yet: the invite and the picks both show (${invite}, ${r.n})`);
    await t.ctx.close();
  }
  {
    const t = await page(browser, { bodies: [run(PEERS([PICK('b', 'http://invl.me/b')]), say('Ok.'))] });
    await askAndWait(t, 'CS');
    const r = await read(t);
    const strip = await t.p.$$eval('#ai-log .ai-peers', (b) => b.length);
    check(r.n === 0 && strip === 1, `no usable link: no picks section, the peer strip still shows (${r.n}, ${strip})`);
    await t.ctx.close();
  }
  {
    const t = await page(browser, { path: '/en/index.html', bodies: [run(PEERS([PICK('a', 'https://invl.me/a')]), say('Ok.'))] });
    await askAndWait(t, 'CS');
    const r = await read(t);
    const a = r.cards[0] || {};
    check(/Student picks on Shopee/.test(r.title) && a.why === 'Good a' && a.cta === 'Check the price on Shopee'
      && a.line === 'We may earn a commission. Your price is the same.', `English (${r.title} / ${a.why} / ${a.cta})`);
    await t.ctx.close();
  }
  for (const width of [390, 320]) {
    const t = await page(browser, { width, bodies: [run(PEERS([PICK('a', 'https://invl.me/a')]), say('Ok.'))] });
    await askAndWait(t, 'CS');
    const h = await t.p.$eval('#ai-log .ai-picks a.pick-cta', (e) => Math.round(e.getBoundingClientRect().height)).catch(() => 0);
    const wide = await t.p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(h >= 44, `${width}px: the Shopee button is at least 44px tall (${h})`);
    check(wide <= 0, `${width}px: no sideways scroll (${wide}px)`);
    await t.ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall ok');
})();
