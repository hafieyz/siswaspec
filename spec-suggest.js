// Kongsi laptop step, Phase 2 (docs/specs/kongsi-laptop-step.md): the
// suggestions under the Model box, from the hand-made MacBook table
// (data/macbooks.json) and the shop list (data/model-specs.json). Pure
// functions; no DOM. Loaded as a classic script and exposed as
// window.SpecSuggest (the node tests run it the same way, in node:vm).
(function (root) {
  'use strict';

  const MAX_RESULTS = 6;

  // The form's brands, by their lowercase first word in a shop name.
  const BRANDS = {
    asus: 'ASUS', apple: 'Apple', lenovo: 'Lenovo', hp: 'HP', dell: 'Dell', acer: 'Acer', msi: 'MSI',
    microsoft: 'Microsoft', gigabyte: 'Gigabyte', huawei: 'Huawei', xiaomi: 'Xiaomi', samsung: 'Samsung',
    infinix: 'Infinix',
  };
  // Sub-brands sold under a form brand. They stay in the model name
  // ("OMEN 16" under HP).
  const SUB_BRANDS = { omen: 'HP', hyperx: 'HP', victus: 'HP', thinkpad: 'Lenovo', thinkbook: 'Lenovo',
    legion: 'Lenovo', tuf: 'ASUS', rog: 'ASUS', redmi: 'Xiaomi', alienware: 'Dell', predator: 'Acer' };

  function fold(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  }

  // A shop SKU: "ANV15-52-5914", "16-am2163TX", "M3607K", "16IAX10", "PV14250".
  // Not "G14", "5i", "A16", "Gen" or "2024".
  function isCode(tok) {
    if (/-/.test(tok) && /\d/.test(tok)) return true;
    const letters = (tok.match(/\p{L}/gu) || []).length;
    const digits = (tok.match(/\d/g) || []).length;
    return tok.length >= 5 && letters >= 1 && digits >= 2 && letters + digits === tok.length && !/^\d+$/.test(tok)
      && (letters >= 2 || digits >= 4);
  }

  // "MSI Cyborg 15 A13VEO-2494MY" -> { brand: 'MSI', model: 'Cyborg 15' }.
  // Trailing codes are dropped while a model word is left; a name that is
  // only a code, or a brand the form doesn't list, gives null.
  function cleanName(name) {
    const words = String(name == null ? '' : name).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    const first = words[0].toLowerCase();
    let brand, model;
    if (BRANDS[first]) { brand = BRANDS[first]; model = words.slice(1); }
    else if (SUB_BRANDS[first]) { brand = SUB_BRANDS[first]; model = words.slice(); }
    else return null;
    // HP writes the screen size into the SKU: "OMEN 16-am2163TX" is an OMEN 16.
    const last = model.length && model[model.length - 1].match(/^(\d{2})-[\p{L}\p{N}]+$/u);
    if (last) model[model.length - 1] = last[1];
    // A hyphenated code goes while a word is left; a plain one ("Y9000P")
    // only while two are left, as it may be the model's own name.
    for (;;) {
      const tok = model[model.length - 1];
      if (model.length > 1 && /-/.test(tok) && isCode(tok)) model.pop();
      else if (model.length > 2 && isCode(tok)) model.pop();
      else break;
    }
    if (!model.length || (model.length === 1 && isCode(model[0]))) return null;
    return { brand, model: model.join(' ') };
  }

  const str = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : null);
  // A GPU is filled only when it names a card: not "NVIDIA (unspecified)".
  const CARD = /\b(?:RTX|GTX|RX|Arc|Quadro|MX)\s?[A-Z]?\d/i;
  const card = (v) => { const g = str(v); return g && CARD.test(g) && !/unspecified/i.test(g) ? g : null; };
  const num = (v) => (Number.isInteger(v) && v > 0 ? v : null);

  // One row per brand + model. A field the listings disagree on is left
  // blank, and a multi-variant listing (its specs are the lowest option)
  // never sets RAM or storage.
  function buildShopIndex(doc) {
    const specs = doc && doc.specs && typeof doc.specs === 'object' ? doc.specs : {};
    const rows = new Map();
    const merge = (row, key, v) => {
      if (v === null) return;
      if (row[key] === undefined) row[key] = v;
      else if (row[key] !== v) row[key] = null;
    };
    Object.keys(specs).forEach((id) => {
      const s = specs[id];
      if (!s || s.confidence === 'low') return;
      const n = cleanName(s.displayName);
      if (!n) return;
      const key = n.brand + '|' + fold(n.model);
      let row = rows.get(key);
      if (!row) { row = { src: 'shop', brand: n.brand, model: n.model, count: 0, _seen: {} }; rows.set(key, row); }
      row.count += 1;
      merge(row, 'cpu', str(s.cpu));
      // An empty GPU on one listing and a card on another: unknown.
      merge(row, 'gpu', card(s.gpu) || '');
      if (s.multiVariant !== true) { merge(row, 'ramGb', num(s.ramGb)); merge(row, 'storageGb', num(s.storageGb)); }
    });
    return [...rows.values()].map((r) => ({
      src: 'shop', brand: r.brand, model: r.model,
      cpu: r.cpu || null, gpu: r.gpu || null, ramGb: r.ramGb || null, storageGb: r.storageGb || null,
      count: r.count,
    }));
  }

  // A MacBook's graphics are part of the chip (no graphics card), and RAM
  // and storage differ per unit: the table fills the model and CPU only.
  function buildMacIndex(doc) {
    const rows = doc && Array.isArray(doc.models) ? doc.models : [];
    return rows.filter((m) => m && str(m.model) && str(m.cpu)).map((m) => ({
      src: 'mac', brand: 'Apple', model: str(m.model), cpu: str(m.cpu), gpu: null, ramGb: null, storageGb: null,
      year: Number.isInteger(m.year) ? m.year : null, count: 0,
    }));
  }

  // Every typed word must be in the name, in any order. Names starting with
  // the first typed word come first, then the most-listed, then A to Z.
  function search(entries, brand, query, max) {
    const words = String(query == null ? '' : query).split(/\s+/).map(fold).filter(Boolean);
    if (!brand || words.join('').length < 2) return [];
    const hits = (entries || []).filter((e) => e.brand === brand).map((e) => {
      const f = fold(e.model);
      if (!words.every((w) => f.includes(w))) return null;
      const starts = fold(e.model.split(/\s+/)[0]).startsWith(words[0]) || f.startsWith(words.join(''));
      return { e, starts };
    }).filter(Boolean);
    hits.sort((a, b) => (b.starts - a.starts) || ((b.e.count || 0) - (a.e.count || 0))
      || ((b.e.year || 0) - (a.e.year || 0)) || a.e.model.localeCompare(b.e.model));
    return hits.slice(0, max || MAX_RESULTS).map((h) => h.e);
  }

  // Phase 3 (Q13): specs that are rare enough to be a typo. Shown on
  // Seterusnya; they never block. A card from the RTX 40 or 50 series at
  // x070 or higher (4070, 5070, 5080, 5090...) under RM4,000.
  const BIG_RTX = /\bRTX\s*([45])0([789])0\b/i;
  function softWarnings(f) {
    const out = [];
    const price = Number(f && f.priceRm);
    const ram = Number(f && f.ramGb);
    if (f && f.brand === 'Apple' && ram > 0 && ram < 8) out.push({ key: 'mac-ram' });
    const card = f && typeof f.gpu === 'string' && f.gpu.match(BIG_RTX);
    if (card && price > 0 && price < 4000) out.push({ key: 'gpu-price', gpu: 'RTX ' + card[1] + '0' + card[2] + '0' });
    if (price > 15000) out.push({ key: 'price-high' });
    return out;
  }

  // Cari Model cards (docs/specs/cari-model.md): one listing's specs as
  // short parts, or null when they are unsure or incomplete (never guessed).
  // `multi`: the listing sells several versions, and these are the lowest.
  function listingSpec(s) {
    if (!s || s.confidence === 'low' || !num(s.ramGb) || !num(s.storageGb) || !str(s.cpu)) return null;
    const gb = (n) => (n >= 1024 && n % 1024 === 0 ? n / 1024 + 'TB' : n + 'GB');
    const parts = [gb(s.ramGb), gb(s.storageGb), str(s.cpu)];
    const gpu = card(s.gpu);
    if (gpu) parts.push(gpu);
    return { parts, multi: s.multiVariant === true };
  }

  // "Spesifikasi jelas dahulu": not marked used, specs known, 8GB or more.
  const clearFirst = (listing, s) => !!listing && listing.used !== true && !!listingSpec(s) && s.ramGb >= 8;

  root.SpecSuggest = { fold, cleanName, buildShopIndex, buildMacIndex, search, softWarnings, listingSpec, clearFirst, MAX_RESULTS };
})(typeof window !== 'undefined' ? window : globalThis);
