// Kongsi step 2 "Laptop", Phase 1 (docs/specs/kongsi-laptop-step.md, owner
// 2026-12-18): RAM and storage start unpicked, "Saya tak pasti" for CPU and
// GPU (saved as "Tak pasti"), Model and CPU need 2+ letters or digits, six
// more brands, a closed "Cara semak?" guide, and "Tak pasti" specs shown as
// "tidak dinyatakan" in Teroka (never counted as a graphics card).
const { chromium } = require('playwright');
const { serveFixtureApi, FIXTURE } = require('../fixtures/fixture-api.cjs');
const SITE = process.env.SITE || 'http://127.0.0.1:8765';
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? 'ok   ' : 'FAIL ') + what); };

const UNSURE = Object.assign({}, FIXTURE.submissions[0], {
  id: 's-unsure', laptopModel: 'Unsure Book 14', cpu: 'Tak pasti', gpu: 'Tak pasti'
});

async function open(browser, url = '/') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const posts = [];
  await ctx.route(/cloudflareinsights/, (r) => r.abort());
  await ctx.route(/railway\.app/, (r) => {
    if (r.request().method() === 'POST' && /\/api\/submissions$/.test(r.request().url())) {
      posts.push(JSON.parse(r.request().postData()));
      return r.fulfill({ status: 201, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"id":"new-1","accepted":true}' });
    }
    return r.abort();
  });
  await serveFixtureApi(ctx, { submissions: FIXTURE.submissions.concat([UNSURE]) });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(SITE + url);
  await p.waitForTimeout(900);
  return { ctx, p, posts, errors };
}

// Step 1 filled; step 2 shown with brand, model, CPU and price filled.
async function toStep2(p) {
  await p.evaluate(() => {
    app.switchTab('share');
    const set = (id, v) => { document.getElementById(id).value = v; };
    set('share-name', 'Aina'); set('share-course', 'Sains Komputer'); set('share-category', 'CS');
    app.uniShowCustom(true); set('share-university-custom', 'Universiti Ujian');
    app.showShareStep(2, false);
    set('share-brand', 'Acer'); set('share-model', 'Nitro 5'); set('share-cpu', 'Ryzen 5 5600H'); set('share-price', '3000');
  });
}
const errShown = (p, id) => p.$eval('#err-' + id, (e) => !e.hidden && e.textContent.trim()).catch(() => false);
const step = (p) => p.evaluate(() => app._shareStep || 1);

(async () => {
  const browser = await chromium.launch();

  // 1. RAM and storage start unpicked and must be chosen.
  {
    const { ctx, p } = await open(browser);
    await toStep2(p);
    const start = await p.evaluate(() => ['share-ram', 'share-storage'].map((id) => document.getElementById(id).value));
    check(start[0] === '' && start[1] === '', `RAM and storage start unpicked (${JSON.stringify(start)})`);
    await p.evaluate(() => app.shareGo(1));
    check(await step(p) === 2 && !!(await errShown(p, 'share-ram')) && !!(await errShown(p, 'share-storage')),
      'Seterusnya with no RAM/storage: both errors shown, still on step 2');
    await ctx.close();
  }

  // 2. Six more brands before Lain-lain.
  {
    const { ctx, p } = await open(browser);
    const brands = await p.$$eval('#share-brand option', (os) => os.map((o) => o.value).filter(Boolean));
    const want = ['Microsoft', 'Gigabyte', 'Huawei', 'Xiaomi', 'Samsung', 'Infinix'];
    check(want.every((b) => brands.includes(b)) && brands[brands.length - 1] === 'Lain-lain', `brands include ${want.join(', ')} with Lain-lain last (${brands.join(',')})`);
    await ctx.close();
  }

  // 3. Placeholder text is refused; "tak tahu" in CPU points to the checkbox.
  {
    const { ctx, p } = await open(browser);
    await toStep2(p);
    await p.evaluate(() => {
      document.getElementById('share-model').value = '-';
      document.getElementById('share-cpu').value = 'tak tahu';
      document.getElementById('share-ram').value = '8'; document.getElementById('share-storage').value = '512';
      app.shareGo(1);
    });
    const model = await errShown(p, 'share-model');
    const cpu = await errShown(p, 'share-cpu');
    check(await step(p) === 2 && !!model, `Model "-" is refused (${model})`);
    check(!!cpu && /tak pasti/i.test(cpu), `CPU "tak tahu" points to "Saya tak pasti" (${cpu})`);
    await p.evaluate(() => { document.getElementById('share-model').value = 'M1'; document.getElementById('share-cpu').value = 'M1'; app.shareGo(1); });
    check(await step(p) === 3, 'short real names like "M1" are accepted');
    await ctx.close();
  }

  // 4. "Saya tak pasti" for CPU and GPU: the box greys out, "Tak pasti" is
  //    sent, and an empty GPU box is still sent as no graphics card (null).
  {
    const { ctx, p, posts } = await open(browser);
    await toStep2(p);
    await p.evaluate(() => { document.getElementById('share-cpu').value = ''; });
    await p.check('#share-cpu-unsure');
    const dis = await p.$eval('#share-cpu', (e) => e.disabled);
    check(dis, 'ticking CPU "Saya tak pasti" greys out the CPU box');
    await p.check('#share-gpu-unsure');
    await p.evaluate(() => {
      document.getElementById('share-ram').value = '8'; document.getElementById('share-storage').value = '512';
      app.shareGo(1);
    });
    check(await step(p) === 3, 'CPU "tak pasti" passes step 2 with the box empty');
    await p.evaluate(() => { app.setShareRating(4); document.getElementById('share-review').value = 'Laptop ini bagus untuk kelas saya.'; });
    await p.click('#share-form button[type="submit"]');
    await p.waitForTimeout(600);
    const sent = posts[0] || {};
    check(sent.cpu === 'Tak pasti' && sent.gpu === 'Tak pasti' && sent.ramGb === 8 && sent.storageGb === 512,
      `sent cpu/gpu "Tak pasti" and the picked RAM/storage (${JSON.stringify({ cpu: sent.cpu, gpu: sent.gpu, ram: sent.ramGb, st: sent.storageGb })})`);
    await ctx.close();
  }
  {
    const { ctx, p, posts } = await open(browser);
    await toStep2(p);
    await p.evaluate(() => {
      document.getElementById('share-ram').value = '16'; document.getElementById('share-storage').value = '1024';
      app.shareGo(1); app.setShareRating(5); document.getElementById('share-review').value = 'Laju dan senyap untuk kerja kursus.';
    });
    await p.click('#share-form button[type="submit"]');
    await p.waitForTimeout(600);
    const sent = posts[0] || {};
    check(sent.cpu === 'Ryzen 5 5600H' && sent.gpu === null, `empty GPU box is still sent as null (${JSON.stringify({ cpu: sent.cpu, gpu: sent.gpu })})`);
    await ctx.close();
  }

  // 5. The ticked boxes survive a reload with the draft.
  {
    const { ctx, p } = await open(browser);
    await toStep2(p);
    await p.check('#share-cpu-unsure');
    await p.evaluate(() => app.saveShareDraft());
    await p.reload(); await p.waitForTimeout(900);
    await p.evaluate(() => app.switchTab('share'));
    const r = await p.evaluate(() => ({ ticked: document.getElementById('share-cpu-unsure').checked, dis: document.getElementById('share-cpu').disabled }));
    check(r.ticked && r.dis, `CPU "Saya tak pasti" survives a reload (${JSON.stringify(r)})`);
    await ctx.close();
  }

  // 6. "Cara semak?" starts closed and holds the Windows and Mac steps.
  {
    const { ctx, p } = await open(browser);
    await toStep2(p);
    const r = await p.$eval('#share-spec-help', (d) => ({ open: d.open, text: d.textContent }));
    check(!r.open && /Perihal/.test(r.text) && /Apple/.test(r.text) && /Pengurus Tugas/.test(r.text), `"Cara semak?" is closed and covers Windows, Mac and GPU (${r.open})`);
    await ctx.close();
  }

  // 7. Teroka shows "Tak pasti" as "tidak dinyatakan"; it is never a graphics card.
  {
    const { ctx, p, errors } = await open(browser);
    await p.evaluate(() => { app.switchTab('explore', 'reviews'); document.getElementById('search-input').value = 'Unsure Book'; app.renderExploreView(); });
    await p.waitForTimeout(300);
    const text = await p.$eval('#explore-grid', (g) => g.textContent);
    check(/CPU tidak dinyatakan/.test(text) && /GPU tidak dinyatakan/.test(text) && !/Tak pasti/.test(text), 'Teroka card shows "CPU/GPU tidak dinyatakan", never "Tak pasti"');
    const gpu = await p.evaluate(() => [app.hasGpu({ gpu: 'Tak pasti' }), app.hasGpu({ gpu: 'RTX 4060' }), app.hasGpu({ gpu: null })]);
    check(gpu[0] === false && gpu[1] === true && gpu[2] === false, `"Tak pasti" GPU never counts as a graphics card (${gpu})`);
    check(errors.length === 0, `no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(browser, '/en/');
    await p.evaluate(() => { app.switchTab('explore', 'reviews'); document.getElementById('search-input').value = 'Unsure Book'; app.renderExploreView(); });
    await p.waitForTimeout(300);
    const text = await p.$eval('#explore-grid', (g) => g.textContent);
    const label = await p.$eval('label[for="share-cpu-unsure"]', (l) => l.textContent.trim());
    check(/CPU not stated/.test(text) && /GPU not stated/.test(text), '/en/ card shows "CPU/GPU not stated"');
    check(/not sure/i.test(label), `/en/ checkbox reads "not sure" (${label})`);
    await ctx.close();
  }

  // 6. Layout polish (Hallmark audit, 2026-12-19): CPU and GPU fields start
  // level, each error sits right under its own field, the GPU label has no
  // "- Pilihan" dash, and the GPU and step hints are linked to their field.
  for (const [url, hint, lead] of [['/', /berasingan/, /Saya tak pasti/], ['/en/', /separate graphics card/, /I'm not sure/]]) {
    const { ctx, p, errors } = await open(browser, url);
    await toStep2(p);
    await p.evaluate(() => { document.getElementById('share-cpu').value = ''; app.shareGo(1); });
    await p.waitForSelector('#share-gpu', { state: 'visible' });
    const m = await p.evaluate(() => {
      const top = (id) => document.getElementById(id).getBoundingClientRect().top;
      const next = (id) => (document.getElementById(id).nextElementSibling || {}).id;
      const gpu = document.getElementById('share-gpu');
      const hintId = (gpu.getAttribute('aria-describedby') || '').split(' ').find((x) => x && !x.startsWith('err-'));
      return {
        cpuTop: top('share-cpu'), gpuTop: top('share-gpu'),
        cpuNext: next('share-cpu'), gpuNext: next('share-gpu'),
        gpuLabel: document.querySelector('label[for="share-gpu"]').textContent.replace(/\s+/g, ' ').trim(),
        gpuPh: gpu.placeholder,
        gpuHint: hintId ? document.getElementById(hintId).textContent : '',
        lead: (document.getElementById('share-step2-lead') || {}).textContent || ''
      };
    });
    check(m.cpuTop > 0 && Math.abs(m.cpuTop - m.gpuTop) <= 1, `${url} CPU and GPU fields start level (${m.cpuTop} vs ${m.gpuTop})`);
    check(m.cpuNext === 'err-share-cpu' && m.gpuNext === 'err-share-gpu', `${url} each error sits right under its field (${m.cpuNext}, ${m.gpuNext})`);
    check(!/ - /.test(m.gpuLabel) && /\((pilihan|optional)\)/i.test(m.gpuLabel), `${url} GPU label has no dash ("${m.gpuLabel}")`);
    check(!/\(/.test(m.gpuPh), `${url} GPU placeholder is just the example ("${m.gpuPh}")`);
    check(hint.test(m.gpuHint), `${url} GPU hint is linked to the field ("${m.gpuHint}")`);
    check(lead.test(m.lead), `${url} step 2 lead line points to the checkbox ("${m.lead}")`);
    // Field edges reach 3:1 against the card in both themes (WCAG 1.4.11).
    // Borders animate, so each theme is measured after the transition ends.
    const edges = {};
    for (const theme of ['light', 'dark']) {
      await p.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
      await p.waitForTimeout(400);
      edges[theme] = await p.evaluate(() => {
        const cv = document.createElement('canvas').getContext('2d');
        const lum = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1);
          const v = [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
          return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
        const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const gpu = document.getElementById('share-gpu'); // valid, so not the red error edge
        let card = 'white'; // the first painted background behind the field
        for (let e = gpu.parentElement; e; e = e.parentElement) {
          const c = getComputedStyle(e).backgroundColor;
          if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { card = c; break; }
        }
        return +ratio(getComputedStyle(gpu).borderTopColor, card).toFixed(2);
      });
    }
    check(edges.light >= 3 && edges.dark >= 3, `${url} field edges reach 3:1 on the card (${JSON.stringify(edges)})`);
    check(errors.length === 0, `${url} no page errors (${errors.join(' | ')})`);
    await ctx.close();
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} FAILED`); process.exit(1); }
  console.log('\nall passed');
})();
