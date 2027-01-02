// Previews only (docs/specs/preview-links.md). Runs before every other script
// on the page and answers what the site would ask the live API and the advisor:
// scripts/build-preview.mjs has already pointed both at addresses on this site.
// Nothing sent here is kept, and nothing leaves the page.
(() => {
  'use strict';
  const DATA = globalThis.PREVIEW_DATA;
  const API = '/preview-api', ADVISOR = '/preview-advisor';
  const realFetch = window.fetch.bind(window);
  // Jadi Rakan marks its language with a radio button, not on <html>.
  const isEn = () => document.documentElement.matches('[lang="en"], :has(#lang-en:checked)');
  const json = (status, body) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  let made = 0;

  // ------------------------------------------------------------- laptops --
  // Real laptops from the site's own files. A preview can be days old, so their
  // dates are set to now: the site hides prices that were not checked lately.
  async function models() {
    const res = await realFetch('/data/models.json');
    if (!res.ok) return res;
    const doc = await res.json(), now = new Date().toISOString();
    for (const k of ['generated_at', 'shopee_generated_at', 'lazada_generated_at']) if (doc[k]) doc[k] = now;
    for (const m of doc.models) if (m.priceCheckedAt) m.priceCheckedAt = now;
    return json(200, doc);
  }

  // A plain stand-in for the advisor's ranking: what meets the course's memory
  // and storage, the dearest within the budget first.
  async function laptops(category, budget) {
    const [doc, specs] = await Promise.all([models().then((r) => r.json()), realFetch('/data/model-specs.json').then((r) => r.json())]);
    const needs = (typeof SEED_DATA !== 'undefined' && SEED_DATA.courseRequirements[category]) || { minRamGb: 8, minStorageGb: 256, needsDiscreteGpu: false };
    const rows = doc.models.map((m) => ({ m, s: specs.specs[m.id] }))
      .filter(({ m, s }) => s && s.displayName && s.ramGb >= needs.minRamGb && s.storageGb >= needs.minStorageGb && (!needs.needsDiscreteGpu || s.gpu) && m.priceRm > 900)
      .sort((a, b) => b.m.priceRm - a.m.priceRm)
      .map(({ m, s }, i) => ({
        id: m.id, name: m.name, displayName: s.displayName, priceRm: m.priceRm, url: m.url, priceFrom: !!s.multiVariant, priceCheckedAt: m.priceCheckedAt || null, shop: m.shop, shopName: m.shopName || null,
        imageUrl: m.imageUrl || (m.imageHash ? doc.image_base + m.imageHash : null), ratingStar: null, sold: null, specs: { ramGb: s.ramGb, storageGb: s.storageGb, cpu: s.cpu, gpu: s.gpu, os: s.os, multiVariant: !!s.multiVariant },
        score: 90 - (i % 20), scoreParts: null, reviews: [], reason: '', overBudget: false, peers: null,
        checks: { category, minRamGb: needs.minRamGb, ramOk: true, minStorageGb: needs.minStorageGb, storageOk: true, needsDiscreteGpu: needs.needsDiscreteGpu, gpuOk: true, osOk: true, withinBudget: true },
      }));
    const fits = rows.filter((l) => l.priceRm <= budget).slice(0, 3);
    const dearer = fits.length ? null : rows[rows.length - 1] || null;
    return { category, budgetRm: budget, pricesAsOf: doc.generated_at, pricesAsOfByShop: { shopee: doc.shopee_generated_at, lazada: doc.lazada_generated_at }, listings: fits,
      cheapestMeetingMinimum: dearer && { ...dearer, overBudget: true, checks: { ...dearer.checks, withinBudget: false } } };
  }

  // ---------------------------------------------------------- Tanya's chat --
  const COURSES = [['Engineering', /kejuruteraan|engineer|mekanikal|elektrik|sivil/], ['Architecture', /seni bina|architect/], ['Art-Design', /reka bentuk|design|grafik|seni/], ['Multimedia-Film', /multimedia|film|filem|video/],
    ['Health-Medicine', /perubatan|medic|farmasi|nurs|kejururawatan/], ['Data-Science-AI', /data|\bai\b/], ['Business-Humanities', /perniagaan|business|akaun|account|undang|law|pendidikan|education/], ['CS', /./]];
  const budgetIn = (text) => {
    const m = /(\d+(?:\.\d+)?)\s*k\b/i.exec(text) || /(\d[\d,]{2,6})/.exec(text);
    if (!m) return 0;
    const n = Number(m[1].replace(/,/g, '')) * (/k\b/i.test(m[0]) ? 1000 : 1);
    return n >= 500 && n <= 20000 ? n : 0;
  };
  const WORDS = {
    ms: { start: 'Contoh jawapan untuk pratonton. ', cards: 'Ini tiga laptop yang cukup untuk kursus dan bajet anda.', none: 'Tiada laptop dalam bajet itu. Cuba naikkan sedikit.', compare: 'Ini perbandingan laptop itu, baris demi baris.',
      shops: 'Ini kedai komputer yang paling dekat dengan kampus.', ask: 'Apa kursus anda, dan berapa bajet laptop?' },
    en: { start: 'This is a sample answer for the preview. ', cards: 'These three laptops are enough for your course and budget.', none: 'No laptop fits that budget. Try raising it a little.', compare: 'Here is how those laptops compare, line by line.',
      shops: 'These are the computer shops nearest to the campus.', ask: 'What is your course, and how much is your laptop budget?' },
  };

  async function reply(body) {
    const said = (body.messages || []).filter((m) => m.role === 'user').map((m) => String(m.content)), last = (said.at(-1) || '').toLowerCase();
    const w = WORDS[body.forwardedProps && body.forwardedProps.lang === 'en' ? 'en' : 'ms'];
    const all = said.join(' ').toLowerCase(), budget = budgetIn(last) || budgetIn(all), category = COURSES.find(([, word]) => word.test(all))[0];
    if (/kedai|shop|baiki|repair/.test(last)) {
      const { campuses } = await realFetch('/data/campuses.json').then((r) => r.json());
      const at = campuses.find((c) => new RegExp(`\\b${c.id}\\b`).test(last)) || campuses[0];
      return { tool: ['show_shops', { campus: at.id }], text: w.shops };
    }
    if (/banding|compare|\bvs\b/.test(last)) {
      const found = await laptops(category, budget || 4000);
      return { step: true, tool: ['show_comparison', { listings: found.listings, pick: null, category: null, budgetRm: null, pricesAsOf: found.pricesAsOf }], text: w.compare };
    }
    if (!budget) return { tool: ['ask_for', { need: 'both' }], text: w.ask };
    const found = await laptops(category, budget);
    return found.listings.length ? { step: true, tool: ['show_laptops', found], text: w.cards } : { step: true, text: w.none };
  }

  function agent(body, signal) {
    const bytes = new TextEncoder();
    const stream = new ReadableStream({
      async start(out) {
        const send = (e) => out.enqueue(bytes.encode(`data: ${JSON.stringify(e)}\n\n`));
        try {
          if (signal) signal.addEventListener('abort', () => { try { out.error(new DOMException('Aborted', 'AbortError')); } catch { /* already finished */ } });
          send({ type: 'RUN_STARTED' });
          const r = await reply(body);
          if (r.step) send({ type: 'STEP_STARTED', stepName: 'search_laptops' });
          await wait(700);
          if (r.tool) {
            send({ type: 'TOOL_CALL_START', toolCallId: 't1', toolCallName: r.tool[0] });
            send({ type: 'TOOL_CALL_ARGS', toolCallId: 't1', delta: JSON.stringify(r.tool[1]) });
            send({ type: 'TOOL_CALL_END', toolCallId: 't1' });
          }
          const lang = body.forwardedProps && body.forwardedProps.lang === 'en' ? 'en' : 'ms';
          send({ type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' });
          for (const word of (WORDS[lang].start + r.text).split(/(?<= )/)) { send({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: word }); await wait(35); }
          send({ type: 'TEXT_MESSAGE_END', messageId: 'm1' });
          send({ type: 'RUN_FINISHED' });
          out.close();
        } catch (e) { try { out.error(e); } catch { /* stopped by the student */ } }
      },
    });
    return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }

  // ------------------------------------------------------------- answers --
  async function answer(path, post, init) {
    if (path.startsWith(ADVISOR)) {
      const url = new URL(path, location.origin), at = url.pathname.slice(ADVISOR.length);
      if (at === '/health') return json(200, { ok: true, capped: false });
      if (at === '/match') return json(200, await laptops(url.searchParams.get('category'), Number(url.searchParams.get('budget'))));
      if (at === '/agent' && post) return agent(JSON.parse(init.body), init.signal);
      return json(404, { detail: 'not in the preview' });
    }
    const at = path.slice(API.length).split('?')[0];
    await wait(post ? 500 : 120);
    if (!post) {
      const list = { '/api/submissions': DATA.submissions, '/api/qa': DATA.qa, '/api/partners': DATA.partners, '/api/aid': DATA.aid }[at];
      return list ? json(200, list) : json(404, { detail: 'not in the preview' });
    }
    // As if it was saved. A refresh brings the sample data back.
    const vote = /^\/api\/submissions\/([^/]+)\/helpful$/.exec(at);
    if (vote) return json(200, { helpfulCount: ((DATA.submissions.find((s) => s.id === decodeURIComponent(vote[1])) || {}).helpfulCount || 0) + 1 });
    if (/^\/api\/(submissions|qa\/questions|qa\/[^/]+\/answers)$/.test(at)) return json(201, { id: 'contoh-baru-' + (++made), photoCode: 'contoh' });
    if (/\/photo$|^\/api\/partner-applications$/.test(at)) return json(201, {});
    if (/\/report$/.test(at)) return json(204);
    return json(404, { detail: 'not in the preview' });
  }

  window.fetch = (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url || String(input), location.href);
    const path = url.pathname + url.search;
    if (url.origin === location.origin) {
      const method = (init.method || input.method || 'GET').toUpperCase();
      if (/^\/preview-(api|advisor)\//.test(path)) return answer(path, method === 'POST', init);
      // Admin and the shop's page have no sample data yet.
      if (/^\/(admin|rakan)-api\//.test(path)) return Promise.resolve(json(503, { detail: 'off in previews' }));
      if (url.pathname === '/data/models.json') return models();
      return realFetch(input, init);
    }
    return Promise.reject(new TypeError('Off in previews: ' + url.origin));
  };
  // Counts of taps and visits: taken, and dropped.
  navigator.sendBeacon = () => true;

  // --------------------------------------------------------------- links --
  // Shops' buy buttons, so test taps are not counted there, and the sample
  // shops' numbers and pages, which are nobody's or a stranger's.
  const SHOPS = /(^|\.)(shopee\.com\.my|lazada\.com\.my|invl\.me|shope\.ee)$/;
  const isOff = (a) => {
    let url;
    try { url = new URL(a.href); } catch { return false; }
    if (url.origin === location.origin) return false;
    // A share link carries its text in the query, which may name anything.
    return SHOPS.test(url.hostname) || /contoh|60123456789/i.test(url.protocol + url.hostname + url.pathname);
  };
  let note, hide;
  function say() {
    if (!note) { note = document.createElement('p'); note.className = 'preview-note'; note.setAttribute('role', 'status'); document.body.append(note); }
    clearTimeout(hide);
    note.textContent = '';
    requestAnimationFrame(() => { note.textContent = isEn() ? 'Off in preview' : 'Ditutup dalam pratonton'; });
    hide = setTimeout(() => { note.textContent = ''; }, 3000);
  }
  for (const type of ['click', 'auxclick']) {
    window.addEventListener(type, (e) => {
      const a = e.target instanceof Element && e.target.closest('a[href]');
      if (!a || !isOff(a) || e.button === 2) return;
      e.preventDefault();
      say();
    }, true);
  }

  // ------------------------------------------------ the strip at the top --
  const KEY = 'preview-strip-closed';
  const root = document.documentElement;
  try { if (sessionStorage.getItem(KEY)) root.setAttribute('data-preview-closed', ''); } catch { /* shown again next time */ }
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element) || !e.target.closest('.preview-strip button')) return;
    root.setAttribute('data-preview-closed', '');
    try { sessionStorage.setItem(KEY, '1'); } catch { /* shown again next time */ }
  });
})();
