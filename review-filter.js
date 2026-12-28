// Search, filters and order for the reviews in Teroka (docs/specs/review-filter.md).
// Holds what the student picked, says which reviews match, and draws the bar,
// its menus, the tags and the phone sheet. app.renderExploreView calls apply()
// and render(); app.js passes the clicks on.
(function (root) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEYS = ['category', 'brand', 'price'];
  const BRANDS = ['Acer', 'Apple', 'ASUS', 'Dell', 'HP', 'Lenovo', 'MSI'];
  const OTHER_BRAND = 'Lain-lain'; // as the Kongsi form stores it, in both languages
  // Up to and including each price; the last range has no top.
  const PRICES = [['low', 3000], ['mid', 4000], ['high', Infinity]];
  const time = (s) => Date.parse(s.createdAt) || 0;
  const SORTS = {
    newest: (a, b) => time(b) - time(a),
    helpful: (a, b) => b.helpfulCount - a.helpfulCount,
    rating: (a, b) => b.rating - a.rating,
    'price-asc': (a, b) => a.priceRm - b.priceRm,
    'price-desc': (a, b) => b.priceRm - a.priceRm
  };
  // Category names a student may type on the page in the other language.
  const WORDS = {
    CS: 'sains komputer computer science', 'Data-Science-AI': 'sains data science ai', Engineering: 'kejuruteraan engineering',
    Architecture: 'senibina seni bina architecture', 'Art-Design': 'seni reka bentuk art design', 'Multimedia-Film': 'multimedia filem film',
    'Health-Medicine': 'kesihatan perubatan health medicine', 'Business-Humanities': 'perniagaan kemanusiaan business humanities', Other: ''
  };
  const blank = () => ({ category: 'all', brand: 'all', price: 'all' });
  let picked = blank();
  let sort = 'newest';
  let menu = null; // { key, box, opener }

  const search = () => $('search-input').value.trim();
  const active = () => KEYS.filter((k) => picked[k] !== 'all');
  const narrowed = () => !!search() || active().length > 0;
  const priceOf = (s) => { const p = Number(s.priceRm); return p > 0 ? PRICES.find(([, top]) => p <= top)[0] : ''; };
  const valueOf = (s, key) => key === 'category' ? s.courseCategory : key === 'brand' ? s.laptopBrand : priceOf(s);

  const haystack = (s) => [s.laptopBrand, s.laptopModel, s.course, s.university, app.uniShort(s.university), app.cpuText(s), app.gpuText(s),
    s.ramGb + 'gb', s.storageGb + 'gb', app.categoryLabel(s.courseCategory), WORDS[s.courseCategory]].join(' ').toLowerCase();

  // Every word somewhere in the review's facts, in any order; or another
  // spelling of its course (the chat's peer strip searches by the common one).
  function finder() {
    const text = search().toLowerCase();
    if (!text) return () => true;
    const words = text.split(/\s+/), course = app.cleanCourse(text);
    return (s) => { const all = haystack(s); return words.every((w) => all.includes(w)) || (!!course && app.cleanCourse(s.course).includes(course)); };
  }
  const fits = (s, skip) => KEYS.every((k) => k === skip || picked[k] === 'all' || valueOf(s, k) === picked[k]);

  function apply(reviews) {
    const found = finder();
    return reviews.filter((s) => found(s) && fits(s)).sort(SORTS[sort]);
  }

  const label = (key, value) => value === 'all' ? tr('filter.all-' + key)
    : key === 'category' ? app.categoryLabel(value)
    : key === 'sort' ? tr('filter.sort-' + value)
    : key === 'price' ? tr('filter.price-' + value, { low: app.formatPrice(3000), next: app.formatPrice(3001), high: app.formatPrice(4000), top: app.formatPrice(4000).replace(/^RM\s*/, '') })
    : value === OTHER_BRAND ? tr('cat.other') : value;

  // [value, how many reviews it would leave], or no numbers until the reviews are in.
  function choices(key) {
    if (key === 'sort') return Object.keys(SORTS).map((v) => [v]);
    const all = app.state.allSubmissions;
    let values;
    if (key === 'category') values = app.COURSE_CATEGORIES.concat([app.OTHER_CATEGORY]).map(([v]) => v);
    else if (key === 'price') values = PRICES.map(([v]) => v);
    else values = [...new Set([...BRANDS, ...all.map((s) => s.laptopBrand).filter((b) => b && b !== OTHER_BRAND)])].sort((a, b) => a.localeCompare(b)).concat(OTHER_BRAND);
    values.unshift('all');
    if (app.state.reviewsStatus !== 'ok') return values.map((v) => [v]);
    const found = finder(), left = all.filter((s) => found(s) && fits(s, key));
    return values.map((v) => [v, v === 'all' ? left.length : left.filter((s) => valueOf(s, key) === v).length]);
  }
  const current = (key) => key === 'sort' ? sort : picked[key];
  // The choice in use stays open to the student, whatever the numbers say.
  const empty = (key, value, n) => n === 0 && value !== 'all' && value !== current(key);

  // --- The menus under the buttons ------------------------------------------
  function closeMenu(refocus) {
    if (!menu) return;
    const { box, opener } = menu;
    menu = null;
    box.remove();
    opener.setAttribute('aria-expanded', 'false');
    if (refocus) opener.focus();
  }

  function toggleMenu(opener) {
    const key = opener.dataset.arg, same = menu && menu.key === key;
    closeMenu(same);
    if (same) return;
    const box = app.el('div', { class: 'pick-menu', role: 'menu', 'aria-label': tr('filter.' + key) }, choices(key).map(([value, n]) => {
      const item = app.el('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(value === current(key)), tabindex: '-1',
        'data-act': 'pick', 'data-arg': key, 'data-value': value }, [
        app.lineIcon('check', 'pick-tick'), app.el('span', { text: label(key, value) }), n === undefined ? null : app.el('span', { class: 'pick-count', text: String(n) })]);
      item.disabled = empty(key, value, n);
      return item;
    }));
    opener.after(box);
    opener.setAttribute('aria-expanded', 'true');
    menu = { key, box, opener };
    box.querySelector('[aria-checked="true"]').focus();
  }

  document.addEventListener('click', (e) => { if (menu && !e.target.closest('.pick')) closeMenu(); });
  document.addEventListener('focusin', (e) => { if (menu && !menu.box.parentElement.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', (e) => {
    if (!menu) return;
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(true); return; }
    if (e.key === 'Tab') { closeMenu(true); return; } // goes on from the button
    const items = [...menu.box.querySelectorAll('button:not(:disabled)')], at = items.indexOf(document.activeElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    items.at(to % items.length).focus();
  });

  // --- What the student does --------------------------------------------------
  function pick(key, value, from) {
    if (key === 'sort') sort = value; else picked[key] = value;
    const inMenu = !!menu, wasTag = !!from.closest('#filter-chips'); // drawn anew below
    closeMenu(inMenu);
    app.renderExploreView();
    if (wasTag) backFrom(key);
  }
  // The tag that had the focus is gone: the next one, or where it was picked.
  function backFrom(key) {
    const next = [document.querySelector('#filter-chips .filter-chip'), $('filter-' + key), $('filter-open')].find((n) => n && n.offsetParent !== null);
    if (next) next.focus();
  }

  function clearFilters() { picked = blank(); app.renderExploreView(); }
  function clearAll() { $('search-input').value = ''; clearFilters(); $('search-input').focus({ preventScroll: true }); }
  function clearSearch() { $('search-input').value = ''; app.renderExploreView(); $('search-input').focus(); }
  // Another page opens these reviews: nothing else stays picked.
  function only({ text = '', category = 'all' }) {
    const known = app.COURSE_CATEGORIES.concat([app.OTHER_CATEGORY]).some(([v]) => v === category);
    picked = { ...blank(), category: known ? category : 'all' };
    $('search-input').value = text;
    app.renderExploreView();
  }

  // --- Drawing ----------------------------------------------------------------
  function render(shown) {
    const on = active();
    KEYS.forEach((k) => {
      const b = $('filter-' + k);
      b.classList.toggle('is-on', picked[k] !== 'all');
      b.setAttribute('aria-label', picked[k] === 'all' ? tr('filter.' + k) : `${tr('filter.' + k)}: ${label(k, picked[k])}`);
    });
    $('search-clear').hidden = !$('search-input').value;

    const open = $('filter-open'), count = open.querySelector('.filter-count');
    open.classList.toggle('is-on', on.length > 0);
    open.setAttribute('aria-label', on.length ? tr('filter.button-count', { n: on.length }) : tr('filter.button'));
    count.hidden = !on.length;
    count.textContent = String(on.length);

    $('filter-chips').replaceChildren(...on.map((k) => app.el('button', { type: 'button', class: 'filter-chip', 'data-act': 'pick', 'data-arg': k, 'data-value': 'all',
      'aria-label': tr('filter.remove-aria', { text: label(k, picked[k]) }) }, [label(k, picked[k]), app.lineIcon('x')])),
    ...(on.length ? [app.el('button', { type: 'button', class: 'btn-link filter-clear', 'data-act': 'filters-clear', text: tr('filter.clear-all') })] : []));

    $('sort-pick').hidden = shown < 2;
    $('sort-open').querySelector('span').textContent = tr('filter.sort-by', { order: label('sort', sort) });
    drawSheet(shown);
  }

  function drawSheet(shown) {
    const body = $('filter-sheet').querySelector('.filter-sheet-body');
    const at = body.scrollTop, focus = body.contains(document.activeElement) ? document.activeElement.dataset : null;
    body.replaceChildren(...KEYS.map((key) => app.el('div', { role: 'group', 'aria-labelledby': 'filter-group-' + key }, [
      app.el('h3', { id: 'filter-group-' + key, text: tr('filter.' + key) }),
      app.el('div', { class: 'filter-opts' }, choices(key).map(([value, n]) => {
        const b = app.el('button', { type: 'button', class: 'filter-opt', 'aria-pressed': String(value === picked[key]), 'data-act': 'pick', 'data-arg': key, 'data-value': value },
          [label(key, value), n === undefined ? null : app.el('span', { class: 'pick-count', text: String(n) })]);
        b.disabled = empty(key, value, n);
        return b;
      }))
    ])));
    body.scrollTop = at;
    if (focus) body.querySelector(`[data-arg="${focus.arg}"][data-value="${CSS.escape(focus.value)}"]`)?.focus({ preventScroll: true });
    $('filter-show').textContent = tr('filter.show-results', { reviews: tr(shown === 1 ? 'wall.count-one' : 'wall.count', { n: shown }) });
  }

  // Nothing matches: the mascot looks for it with its magnifying glass, and
  // there is a way back and a way on. While the student types on, the same
  // mascot stays and hops.
  function drawNone(grid) {
    const text = search() ? tr('filter.none-for', { text: search() }) : tr('filter.none');
    const was = grid.querySelector('.filter-none h3');
    if (was) {
      if (was.textContent === text) return;
      was.textContent = text;
      if (window.Mascot) window.Mascot.hop(grid.querySelector('.empty-pal'));
      return;
    }
    grid.replaceChildren(app.el('div', { class: 'filter-none full-width' }, [
      app.emptyPal('search'),
      app.el('h3', { text }),
      app.el('p', { text: tr('filter.none-hint') }),
      app.el('div', { class: 'filter-none-do' }, [
        app.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'filters-clear', text: tr('filter.clear-all') }),
        typeof advisor !== 'undefined' && advisor.enabled()
          ? app.el('button', { type: 'button', class: 'btn-primary', 'data-act': 'ai-open', text: tr('filter.ask-ai') }) : null
      ])
    ]));
    app.loadMascot();
  }

  // The long hint does not fit beside "Tapis" on a phone.
  const phone = window.matchMedia('(max-width: 640px)');
  function hint() { $('search-input').placeholder = tr(phone.matches ? 'filter.search-short' : 'filter.search'); closeMenu(); }
  phone.addEventListener('change', hint);
  document.addEventListener('DOMContentLoaded', hint);

  root.ReviewFilter = { apply, render, drawNone, narrowed, pick, toggleMenu, clearFilters, clearAll, clearSearch, only, state: () => ({ ...picked, sort, search: search() }) };
})(window);
