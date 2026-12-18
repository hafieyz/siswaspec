// University list logic for the share form search box, the leaderboard and
// the admin page (docs/specs/university-list.md). Pure functions over
// data/universities.json; no DOM. Loaded as a classic script and exposed as
// window.Universities (the node tests run it the same way, in node:vm).
(function (root) {
  'use strict';

  const MAX_RESULTS = 30;

  // Lowercase, keep only a-z and 0-9. "Poly-Tech  MALAYSIA" -> "polytechmalaysia".
  function fold(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  const byName = (a, b) => a.name.localeCompare(b.name, 'ms');

  // Each word start as a folded suffix: "Universiti Poly-Tech Malaysia" ->
  // ["universitipolytechmalaysia", "polytechmalaysia", "malaysia"].
  function wordStarts(text) {
    const words = String(text).split(/\s+/).map(fold).filter(Boolean);
    return words.map((_, i) => words.slice(i).join(''));
  }

  function buildIndex(doc) {
    const list = (doc && Array.isArray(doc.universities) ? doc.universities : [])
      .filter((u) => u && typeof u.name === 'string' && u.name.trim())
      .map((u) => ({
        name: u.name,
        short: typeof u.short === 'string' ? u.short : '',
        type: u.type === 'awam' ? 'awam' : 'swasta',
        aliases: Array.isArray(u.aliases) ? u.aliases.filter((a) => typeof a === 'string') : [],
      }));
    const keys = new Map();
    const entries = list.map((u) => {
      const terms = [u.name, u.short, ...u.aliases].filter(Boolean);
      for (const t of terms) {
        const k = fold(t);
        if (k && !keys.has(k)) keys.set(k, u.name);
      }
      return {
        u,
        shortKey: fold(u.short),
        starts: [u.name, ...u.aliases].flatMap(wordStarts),
        all: terms.map(fold),
      };
    });
    return { list, keys, entries, byName: new Map(list.map((u) => [u.name, u])) };
  }

  function rank(e, q) {
    if (e.shortKey && e.shortKey === q) return 0;
    if (e.shortKey && e.shortKey.startsWith(q)) return 1;
    if (e.starts.some((s) => s.startsWith(q))) return 2;
    if (e.all.some((s) => s.includes(q))) return 3;
    return -1;
  }

  // Best matches first, at most 30. A blank query gives [].
  function search(index, query) {
    const q = fold(query);
    if (!q || !index) return [];
    const hits = [];
    for (const e of index.entries) {
      const r = rank(e, q);
      if (r >= 0) hits.push({ r, u: e.u });
    }
    hits.sort((a, b) => a.r - b.r || byName(a.u, b.u));
    return hits.slice(0, MAX_RESULTS).map((h) => h.u);
  }

  // The list before typing: public then private, each A to Z.
  function grouped(index) {
    const list = index ? index.list : [];
    return {
      awam: list.filter((u) => u.type === 'awam').sort(byName),
      swasta: list.filter((u) => u.type === 'swasta').sort(byName),
    };
  }

  // The official name for a typed name, alias or short name; null when it is
  // not on the list. Exact after folding, never fuzzy.
  function canonical(index, typed) {
    const k = fold(typed);
    if (!k || !index) return null;
    return index.keys.get(k) || null;
  }

  // Short name for display; the name itself when the list has none.
  function shortName(index, name) {
    const u = index && index.byName.get(name);
    return (u && u.short) || name;
  }

  const api = { fold, buildIndex, search, grouped, canonical, shortName };
  root.Universities = api;
})(typeof window !== 'undefined' ? window : globalThis);
