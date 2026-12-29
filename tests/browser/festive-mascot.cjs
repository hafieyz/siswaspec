// Festive themes on Utama (docs/specs/festive-mascot.md): one accessory on the
// mascot, the theme's pictures around it, its first greeting and spark colour.
// Nothing changes, or downloads, on a plain day. The date list itself is
// checked in src/islands/festive/festive.test.ts.
const { chromium } = require('playwright');
const { say, run, page, askAndWait, check, failures } = require('./motion-chat.cjs');

const THEMES = {
  ny: { ms: 'Selamat Tahun Baru!', en: 'Happy New Year!', spark: 'rgb(106, 90, 224)', first: 'popper.webp', cloth: [38, 52, 111], share: 0.01 },
  cny: { ms: 'Selamat Tahun Baru Cina!', en: 'Happy Chinese New Year!', spark: 'rgb(197, 32, 42)', first: 'lantern.webp', cloth: [197, 32, 42], share: 0.003 },
  ramadan: { ms: 'Salam Ramadan!', en: 'Ramadan greetings!', spark: 'rgb(47, 125, 95)', first: 'moon.webp', cloth: [95, 159, 131], share: 0.01 },
  raya: { ms: 'Selamat Hari Raya!', en: 'Selamat Hari Raya!', spark: 'rgb(13, 107, 86)', first: 'ketupat.svg', cloth: [13, 90, 74], share: 0.003 },
  haji: { ms: 'Salam Aidiladha!', en: 'Salam Aidiladha!', spark: 'rgb(160, 122, 44)', first: 'mosque.webp', cloth: [251, 248, 240], near: 20, share: 0.005 },
  kaamatan: { ms: 'Selamat Pesta Kaamatan!', en: 'Happy Kaamatan!', spark: 'rgb(181, 101, 29)', first: 'rice.webp', cloth: [216, 65, 47], share: 0.0006 },
  gawai: { ms: 'Selamat Hari Gawai!', en: 'Happy Gawai!', spark: 'rgb(181, 101, 29)', first: 'rice.webp', cloth: [216, 65, 47], share: 0.0006 },
  merdeka: { ms: 'Selamat Hari Merdeka!', en: 'Happy Merdeka Day!', spark: 'rgb(16, 33, 107)', first: 'wau.svg' },
  malaysia: { ms: 'Selamat Hari Malaysia!', en: 'Happy Malaysia Day!', spark: 'rgb(16, 33, 107)', first: 'wau.svg' },
  grad: { ms: 'Tahniah, graduan!', en: 'Congratulations, graduates!', spark: 'rgb(35, 64, 124)', first: 'bouquet.webp', cloth: [35, 64, 124], share: 0.003 },
  deepavali: { ms: 'Selamat Hari Deepavali!', en: 'Happy Deepavali!', spark: 'rgb(192, 42, 120)', first: 'diya.webp', cloth: [224, 53, 127], share: 0.003 },
  xmas: { ms: 'Selamat Hari Krismas!', en: 'Merry Christmas!', spark: 'rgb(44, 122, 75)', first: 'tree.webp', cloth: [185, 35, 47], share: 0.003 },
};
const OURS = /assets\/festive\/|mascot-fur-mask|\/wear-/;

const open = async (browser, theme, o = {}) => {
  const asked = [];
  const t = await page(browser, { ...o, before: async (p) => {
    p.on('request', (r) => { if (OURS.test(r.url())) asked.push(r.url()); });
    if (o.height) await p.setViewportSize({ width: o.width, height: o.height });
    await p.addInitScript((f) => { window.__festive = f; }, theme);
    if (o.before) await o.before(p);
  } });
  await t.p.waitForSelector('.hero-mascot canvas[data-avatar-ready]:not([hidden])', { timeout: 15000 });
  await t.p.waitForSelector('[data-floater] img');
  return Object.assign(t, { asked });
};
const bubble = (t) => t.p.$eval('.hero-bubble', (e) => e.textContent.trim());
// How many pixels of the mascot are close to the cloth's colour, and a hash.
// near: how far off a colour may be. The laptop is a cool light grey, so haji's warm white
// has to match more closely than the others.
const cloth = (t, rgb, sel = '.hero-mascot canvas', near = 70) => t.p.$eval(sel, (c, [r, g, b, near]) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0, h = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 200 && Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b) < near) n++;
    h = (h * 31 + d[i] + d[i + 1] * 3) >>> 0;
  }
  return { share: n / (c.width * c.height), h };
}, [...rgb, near]);
// The cloth comes in its own file, after the mascot: look until at least `want`
// of the picture has its colour (10 seconds at most), or once, without `want`.
const wears = async (t, rgb, near, want) => {
  for (const end = Date.now() + 10000; ;) {
    await t.p.waitForTimeout(want ? 100 : 900);
    const { share } = await cloth(t, rgb, undefined, near);
    if (!want || share > want || Date.now() > end) return share;
  }
};
const layout = (t) => t.p.evaluate(() => {
  const r = (e) => e.getBoundingClientRect();
  const hit = (a, b) => a.width && b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const hero = r(document.getElementById('hero')), say = r(document.querySelector('.hero-bubble'));
  const pics = [...document.querySelectorAll('[data-floater]')].map(r).filter((x) => x.width);
  const text = ['#hero h1', '#hero-ask', '.hero-chips', '.review-strip'].map((s) => document.querySelector(s)).filter(Boolean).map(r);
  return {
    pics: pics.length,
    onText: pics.filter((p) => text.some((x) => hit(p, x))).length,
    onBubble: pics.filter((p) => hit(p, say)).length,
    bubbleIn: !say.width || (say.left >= hero.left && say.right <= hero.right && say.top >= hero.top),
    wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});

(async () => {
  const browser = await chromium.launch();
  const jobs = [];

  // ---- Every theme, in BM and English
  for (const [id, want] of Object.entries(THEMES)) jobs.push(async () => {
    const t = await open(browser, id);
    check(await bubble(t) === want.ms, `${id}: it greets "${want.ms}" (${await bubble(t)})`);
    const pics = await t.p.$$eval('[data-floater] img', (e) => e.map((i) => [i.getAttribute('src'), i.alt, i.naturalWidth]));
    check(pics.length === (want.cloth ? 4 : 3) && pics.every(([s, alt, w]) => s.startsWith('/assets/festive/') && alt === '' && w > 0) && pics[0][0].endsWith(want.first), `${id}: its pictures replace the usual ones (${pics.map((x) => x[0].split('/').pop()).join(', ')})`);
    check(await t.p.$eval('.hero-spark', (e) => getComputedStyle(e).color) === want.spark, `${id}: the sparks take its colour`);
    if (want.cloth) {
      const share = await wears(t, want.cloth, want.near, want.share);
      check(share > want.share, `${id}: the mascot wears its cloth (${(share * 100).toFixed(1)}% of the picture)`);
    } else {
      const flag = await t.p.$eval('.hero-flag', (e) => { const f = e.getBoundingClientRect(), h = document.getElementById('hero').getBoundingClientRect(); return { w: e.naturalWidth, alt: e.alt, in: f.right <= h.right && f.top > h.top }; });
      check(flag.w > 0 && flag.alt === '' && flag.in, `${id}: the flag stands beside the mascot (${JSON.stringify(flag)})`);
      check(!t.asked.some((u) => /fur-mask|\/wear-/.test(u)), `${id}: no accessory file is downloaded`);
    }
    await t.p.click('.hero-mascot-stage');
    check(await bubble(t) === 'Anda ambil kursus apa?', `${id}: a tap still asks the course`);
    await t.p.waitForTimeout(2600);
    check(await bubble(t) === want.ms, `${id}: then rests back to its own greeting`);
    check(t.errors.length === 0, `${id}: no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
    const e = await open(browser, id, { storage: { siswaSpecs_lang: 'en' }, width: 390 });
    check(await bubble(e) === want.en, `${id}: English greets "${want.en}" (${await bubble(e)})`);
    await e.ctx.close();
  });

  // ---- The longest greeting in each language fits, and the greeting-only days, with the Review strip
  for (const [id, lang] of [['cny', 'ms'], ['grad', 'en'], ['thaipusam', 'ms'], ['thaipusam', 'en'], ['wesak', 'ms']]) for (const [width, height] of [[320, 844], [360, 740], [390, 844], [900, 800], [1024, 768], [1280, 720]]) jobs.push(async () => {
    const t = await open(browser, id, { width, height, storage: { siswaSpecs_lang: lang } });
    const m = await layout(t), tag = `${id} ${lang} ${width}x${height}`;
    check(m.pics >= 2 && m.onText === 0 && m.onBubble === 0, `${tag}: the pictures stay off the text and the greeting (${JSON.stringify(m)})`);
    check(m.bubbleIn && !m.wide, `${tag}: the longest greeting stays inside the hero, no sideways scroll`);
    await t.ctx.close();
  });

  for (const width of [320, 390, 900]) jobs.push(async () => {
    const t = await open(browser, 'merdeka', { width, height: 844 });
    const m = await layout(t);
    const flag = await t.p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect(), f = r('.hero-flag'), h = r('#hero'), b = r('.hero-bubble');
      const pics = [...document.querySelectorAll('[data-floater]')].map((e) => e.getBoundingClientRect()).filter((x) => x.width);
      return { in: f.right <= h.right, clear: f.top >= b.bottom - 6, off: pics.every((p) => p.right <= f.left || p.left >= f.right || p.bottom <= f.top || p.top >= f.bottom) };
    });
    check(m.onText === 0 && m.onBubble === 0 && m.bubbleIn && !m.wide && flag.in && flag.clear && flag.off, `merdeka ${width}: the flag and pictures fit (${JSON.stringify({ ...m, ...flag })})`);
    await t.ctx.close();
  });

  // ---- A greeting only
  for (const [id, ms, en] of [['thaipusam', 'Selamat Hari Thaipusam!', 'Thaipusam greetings!'], ['wesak', 'Selamat Hari Wesak!', 'Wesak greetings!']]) jobs.push(async () => {
    const n = await open(browser, 'none');
    const usualSpark = await n.p.$eval('.hero-spark', (e) => getComputedStyle(e).color);
    await n.ctx.close();
    const t = await open(browser, id);
    check(await bubble(t) === ms, `${id}: it greets "${ms}" (${await bubble(t)})`);
    await t.p.waitForTimeout(500);
    check(t.asked.length === 0 && await t.p.$eval('.hero-spark', (e) => getComputedStyle(e).color) === usualSpark && await t.p.$$eval('[data-floater] img', (e) => e.length === 4 && e.every((i) => i.getAttribute('src').startsWith('/assets/floaters/'))), `${id}: everything else is as usual`);
    await t.ctx.close();
    const e = await open(browser, id, { storage: { siswaSpecs_lang: 'en' }, width: 390 });
    check(await bubble(e) === en, `${id}: English greets "${en}" (${await bubble(e)})`);
    await e.ctx.close();
  });

  // ---- By the calendar, and a plain day
  jobs.push(async () => {
    const at = (iso) => ({ before: (p) => p.clock.install({ time: new Date(iso) }) });
    const t = await open(browser, 'auto', at('2026-12-28T00:00:30+08:00'));
    check(await bubble(t) === 'Selamat Tahun Baru!', `28 December in Malaysia: New Year (${await bubble(t)})`);
    await t.ctx.close();
    const u = await open(browser, 'auto', at('2026-12-27T23:58:00+08:00'));
    check(await bubble(u) === 'Hai, saya SiswaSpecs!', `27 December: the usual greeting (${await bubble(u)})`);
    await u.p.waitForTimeout(500);
    check(u.asked.length === 0, `a plain day downloads nothing of a theme (${u.asked.join(', ')})`);
    check(await u.p.$eval('#hero', (e) => !e.dataset.festive) && await u.p.$$eval('[data-floater] img', (e) => e.every((i) => i.getAttribute('src').startsWith('/assets/floaters/'))), 'a plain day: the usual pictures and sparks');
    await u.ctx.close();
  });

  // ---- After a chat, and the chat header's own mascot
  jobs.push(async () => {
    const t = await open(browser, 'raya', { bodies: [run(say('Ini cadangan saya.'))] });
    await askAndWait(t, 'Kejuruteraan RM3000');
    await t.p.waitForSelector('.ai-avatar canvas[data-avatar-ready]');
    await t.p.waitForTimeout(500);
    check((await cloth(t, THEMES.raya.cloth, '.ai-avatar canvas')).share < 0.002, 'the chat header mascot stays as usual');
    await t.p.click('#ai-answer [data-act="ai-new"]'); await t.p.waitForTimeout(900);
    check(await bubble(t) === THEMES.raya.ms, `"Chat baharu" brings the festive greeting back (${await bubble(t)})`);
    // Crossing 900px swaps the sheet; the accessory stays.
    await t.p.setViewportSize({ width: 600, height: 844 });
    await t.p.waitForFunction(() => performance.getEntriesByType('resource').some((r) => r.name.endsWith('/siswa-mascot.webp')));
    await t.p.waitForSelector('.hero-mascot canvas:not([hidden])');
    const narrow = await wears(t, THEMES.raya.cloth, undefined, THEMES.raya.share);
    check(narrow > THEMES.raya.share, `a window made narrower: the accessory stays on (${(narrow * 100).toFixed(1)}%)`);
    await t.ctx.close();
  });

  // ---- Reduced motion: there, and still
  jobs.push(async () => {
    const t = await open(browser, 'cny', { reduced: true });
    const share = await wears(t, THEMES.cny.cloth, undefined, 0.01);
    const a = await cloth(t, THEMES.cny.cloth); await t.p.waitForTimeout(700); const b = await cloth(t, THEMES.cny.cloth);
    check(share > 0.01 && a.h === b.h, `reduced motion: the accessory shows and holds still (${(share * 100).toFixed(1)}%)`);
    check(await t.p.$eval('[data-floater] img', (e) => getComputedStyle(e).animationName) === 'none', 'reduced motion: the pictures are simply there');
    await t.ctx.close();
  });

  // ---- The mask or the accessory's file fails: the usual mascot
  for (const [what, url] of [['mask', /mascot-fur-mask/], ['accessory file', /\/wear-[^/]*\.js/]]) jobs.push(async () => {
    const t = await open(browser, 'cny', { before: (p) => p.route(url, (r) => r.fulfill({ status: 404 })) });
    const share = await wears(t, THEMES.cny.cloth);
    check(share < 0.002 && await t.p.$eval('.hero-mascot canvas', (c) => !c.hidden), `no ${what}: the mascot shows as usual`);
    check(t.errors.length === 0, `no ${what}: no page errors (${t.errors.join('; ')})`);
    await t.ctx.close();
  });

  // What a plain mascot has of each colour, so the shares above mean something.
  jobs.push(async () => {
    const t = await open(browser, 'none');
    for (const [id, want] of Object.entries(THEMES)) if (want.cloth) {
      const share = await wears(t, want.cloth, want.near);
      check(share < want.share, `a plain mascot has almost none of ${id}'s colour (${(share * 100).toFixed(2)}%)`);
    }
    await t.ctx.close();
  });

  // Three pages at a time.
  const next = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await j(); };
  await Promise.all([next(), next(), next()]);
  await browser.close();
  if (failures.length) { console.error(`${failures.length} failed`); process.exit(1); }
  console.log('All passed');
})().catch((e) => { console.error(e); process.exit(1); });
