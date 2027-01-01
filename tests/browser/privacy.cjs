// Privacy notice (audit 2026-12-12, owner approved): one plain page,
// /privasi.html, Malay first with an English section, linked from the footer's
// Privasi panel in both languages. It says what is collected, what is public,
// where Tanya questions go, how long things are kept and who to write to.
const { chromium } = require('playwright');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

(async () => {
  const res = await fetch(SITE + '/privasi.html');
  check(res.ok, `privasi.html is in the build (${res.status})`);

  const browser = await chromium.launch();
  for (const [scheme, width] of [['light', 1280], ['dark', 390]]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await p.goto(SITE + '/privasi.html'); await p.waitForTimeout(300);
    const s = await p.evaluate(() => {
      const en = document.getElementById('english');
      const ms = document.querySelector('main section[lang="ms"]') || document.querySelector('main');
      return {
        lang: document.documentElement.lang,
        title: document.title,
        h1: (document.querySelector('h1') || {}).textContent || '',
        enLang: en ? en.getAttribute('lang') : null,
        enH: en ? (en.querySelector('h2') || {}).textContent || '' : '',
        msText: ms.innerText,
        enText: en ? en.innerText : '',
        all: document.body.innerText,
        mail: [...document.querySelectorAll('a[href="mailto:hello@siswaspecs.com"]')].length,
        home: !!document.querySelector('a[href="/"]'),
        theme: document.documentElement.dataset.theme || '',
        overflow: document.documentElement.scrollWidth > innerWidth,
        canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '',
      };
    });
    const tag = `${scheme} ${width}px`;
    check(s.lang === 'ms' && /privasi/i.test(s.title), `${tag}: a Malay page titled for privacy ("${s.title}")`);
    check(s.h1.trim() === 'Dasar privasi', `${tag}: the heading reads "Dasar privasi" ("${s.h1}")`);
    check(s.enLang === 'en' && /Privacy notice/.test(s.enH), `${tag}: an English section (#english, lang="en", "${s.enH}")`);
    check(s.canonical === 'https://siswaspecs.com/privasi.html', `${tag}: its own canonical address (${s.canonical})`);
    for (const [label, text] of [['Malay', s.msText], ['English', s.enText]]) {
      const t = text.toLowerCase();
      check(/deepseek/.test(t), `${tag}: ${label} says Tanya questions go to DeepSeek`);
      check(/cloudflare/.test(t), `${tag}: ${label} names the anonymous visit counter (Cloudflare)`);
      check(/30 (hari|days)/.test(t), `${tag}: ${label} says the visitor code is deleted after 30 days`);
      check(label === 'Malay' ? /secara awam/.test(t) : /public/.test(t), `${tag}: ${label} says names and reviews are public`);
      check(label === 'Malay' ? /laporkan/.test(t) : /report/.test(t), `${tag}: ${label} explains what a report keeps`);
      // Review photos (2026-12-24): optional, cleaned, checked first, deleted when rejected.
      for (const [what, ms, en] of [['photos are optional', /gambar[^.]*pilihan/, /photo[^.]*optional/], ['location details are removed', /lokasi[^.]*dibuang/, /location[^.]*removed/], ['photos are checked first', /disemak dahulu/, /checked first/], ['rejected photos are deleted', /ditolak[^.]*dipadam/, /reject[^.]*deleted/], ['a photo can be removed by email', /ulasan, gambar atau soalan/, /review, photo or question/]]) {
        check((label === 'Malay' ? ms : en).test(t), `${tag}: ${label} says ${what}`);
      }
      // Nearby shops (2026-12-24): taps counted per shop, Arah opens Google Maps.
      check(label === 'Malay' ? /arah dan telefon[^.]*dikira bagi setiap kedai setiap hari/.test(t) && /google maps/.test(t) : /directions and call[^.]*counted per shop per day/.test(t) && /google maps/.test(t), `${tag}: ${label} says nearby shop taps are counted and Directions opens Google Maps`);
      // Partner shops (2026-12-28): each uploads its SSM certificate; the owner looks at it, then it is deleted.
      check(label === 'Malay' ? /setiap kedai rakan memuat naik sijil pendaftaran ssm/.test(t) && /padam gambar itu selepas semakan, atau selepas 30 hari/.test(t) && /bukan alamat pada sijil itu/.test(t) : /every partner shop uploads its ssm registration certificate/.test(t) && /delete the picture after checking, or after 30 days/.test(t) && /not the address on the certificate/.test(t), `${tag}: ${label} says the SSM certificate is deleted and its address not kept`);
      // The bell on a partner shop's page (2026-12-29).
      check(label === 'Malay' ? /mempunyai loceng notis/.test(t) && /serta masa kedai membukanya, selama 90 hari/.test(t) : /has a notice bell/.test(t) && /when the shop opened them, for 90 days/.test(t), `${tag}: ${label} says the bell's notices and messages are kept for 90 days`);
      check(label === 'Malay' ? /boleh menambah cawangan/.test(t) && /semua ini kecuali alamat/.test(t) && /dipadam apabila cawangan itu dibuang/.test(t) : /can add its branches/.test(t) && /all of this except the address/.test(t) && /deleted when the branch is removed/.test(t), `${tag}: ${label} says what is kept and shown of a branch`);
      // Laptop aid (2027-01-01): the home state stays in the browser; taps are totals; reports go after the check.
      check(label === 'Malay' ? /negeri asal yang anda pilih[^.]*disimpan dalam pelayar anda sahaja dan tidak dihantar kepada kami/.test(t) && /laman rasmi dan kongsi bagi setiap bantuan setiap hari, tanpa negeri asal anda/.test(t) && /"maklumat salah\?"[^.]*kod pelawat[^.]*memadamnya selepas kami menyemak/.test(t) : /home state you choose[^.]*kept in your browser only and is not sent to us/.test(t) && /official page and share buttons of each aid per day, without your home state/.test(t) && /"something wrong\?"[^.]*visitor code[^.]*delete it once we have checked/.test(t), `${tag}: ${label} says what is kept on the laptop aid page`);
      check(label === 'Malay' ? !/pengenalan ditutup/.test(t) && /ditunjukkan melalui whatsapp juga kami padam/.test(t) : !/ic number covered/.test(t) && /shown on whatsapp is also deleted/.test(t), `${tag}: ${label} no longer asks for the certificate on WhatsApp`);
      check(/hello@siswaspecs\.com/.test(t), `${tag}: ${label} gives the removal email`);
    }
    check(s.mail >= 2, `${tag}: the email is a mailto link in both languages (${s.mail})`);
    check(!/afiliat|affiliate|komisen|commission/i.test(s.all), `${tag}: no affiliate wording`);
    check(s.home, `${tag}: a way back to the home page`);
    check(scheme !== 'dark' || s.theme === 'dark', `${tag}: dark mode follows the visitor's setting (${s.theme})`);
    check(!s.overflow, `${tag}: no sideways scroll`);
    check(errors.length === 0, `${tag}: no console or CSP errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  // The footer's Privasi panel links to the page, in each language.
  for (const [path, href, text] of [['/index.html', '/privasi.html', 'Baca dasar privasi penuh'], ['/en/', '/privasi.html#english', 'Read the full privacy notice']]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.route(/railway\.app|cloudflareinsights|makakami/, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(SITE + path); await p.waitForTimeout(500);
    const link = await p.evaluate(() => { const a = document.querySelector('footer .trust-body a.privacy-link'); return a && { href: a.getAttribute('href'), text: a.textContent.trim() }; });
    check(link && link.href === href && link.text === text, `${path}: the footer links to the notice ("${link && link.text}" -> ${link && link.href})`);
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
  console.log('\nall passed');
})();
