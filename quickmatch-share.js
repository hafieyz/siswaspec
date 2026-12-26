/* Sharing a Quick Match result, and the page its link opens
 * (docs/specs/quickmatch-share.md). app.js loads this with share-sheet.js once
 * there is a result or a link. The link holds the three answers, nothing else:
 *   #/quickmatch/cs-4000-performance          a friend sees the matches
 *   #/quickmatch/seller-cs[-4000]-performance a seller sees what is needed
 */
(function (root) {
  'use strict';
  const PRIOS = { performance: 'qms.prio-performance', balanced: 'qm.prio-balanced' };
  const MIN = 1000, MAX = 10000; // the budget slider's ends
  const $ = (id) => document.getElementById(id);

  const gb = (n) => advisor.formatGb(n);
  const day = (d) => d.toLocaleDateString(app.locale(), { day: 'numeric', month: 'short', year: 'numeric' });

  function needs(category, priority, budget) {
    const r = SEED_DATA.courseRequirements[category] || { minRamGb: 8 };
    const rows = [['RAM', tr('qms.or-more', { size: gb(r.minRamGb) })], [tr('spec.storage'), tr('qms.or-more', { size: gb(r.minStorageGb || 256) })],
      [tr('qms.priority'), tr(PRIOS[priority] || PRIOS.balanced)]];
    if (budget) rows.unshift([tr('qms.budget'), tr('filter.under', { price: app.formatPrice(budget) })]);
    return rows;
  }

  // ---- The link -----------------------------------------------------------
  function slug(a, seller, budget) {
    return [seller && 'seller', a.category.toLowerCase(), budget, a.priority].filter(Boolean).join('-');
  }
  const linkFor = (a, seller, budget) => app.SITE_URL + (I18n.lang === 'en' ? '/en' : '') + '/#/quickmatch/' + slug(a, seller, budget);
  function parse(id) {
    const m = /^(seller-)?([a-z-]+?)(?:-(\d{4,5}))?-(performance|balanced)$/.exec(String(id).toLowerCase());
    if (!m) return null;
    const cat = app.COURSE_CATEGORIES.find((c) => c[0].toLowerCase() === m[2]);
    const budget = m[3] ? Number(m[3]) : null;
    if (!cat || (budget !== null && (budget < MIN || budget > MAX))) return null;
    if (!m[1] && budget === null) return null; // matches need a budget
    return { seller: !!m[1], category: cat[0], budget: budget, priority: m[4] };
  }

  // ---- What each side gets ------------------------------------------------
  // One shape for both kinds of result: graduate reviews and shop laptops.
  function itemsOf(found) {
    return found.items.map((it) => {
      if (found.kind === 'reviews') {
        const tier = app.qmScoreTier(it.compatibilityScore, it.belowMin);
        const brand = it.laptopBrand === 'Lain-lain' ? '' : it.laptopBrand;
        return { name: ReviewPhoto.laptopName({ laptopBrand: brand, laptopModel: String(it.laptopModel || '') }), price: app.formatPrice(it.priceRm),
          score: it.compatibilityScore + '/100', label: tier.word, good: tier.cls === 'score-strong', meets: !it.belowMin };
      }
      const c = it.checks || {}, ok = c.ramOk === true && c.storageOk === true;
      return { name: advisor.cardTitle(it.displayName, String(it.name || '')),
        price: Number.isFinite(Number(it.priceRm)) ? app.priceText(Number(it.priceRm), it.priceFrom === true) : tr('models.no-price'),
        score: '', label: ok ? tr('qms.enough') : tr('qm.tier-partial'), good: ok, meets: ok };
    });
  }
  // Shop prices carry the day they were read, the oldest when shops differ.
  function pricesDay(found) {
    const by = found.dates || {};
    const days = found.items.map((it) => by[app.shopOf(it)] || found.asOf).filter((d) => Number.isFinite(Date.parse(d))).sort();
    return days.length ? day(new Date(days[0])) : '';
  }

  function friend(a, found) {
    const items = itemsOf(found), course = app.categoryLabel(a.category);
    const under = tr('qms.under', { price: app.formatPrice(a.budget) });
    const priced = found.kind === 'listings' ? pricesDay(found) : '';
    const list = items.map((it, i) => (i + 1) + '. ' + it.name + ', ' + it.price + (it.score ? ' (' + it.label + ')' : ''));
    return {
      event: 'quickmatch_share_friend', note: tr('qms.friend-note'), toggle: null, link: linkFor(a, false, a.budget),
      card: { tone: 'friend', title: tr('qms.friend-title'), foot: tr('qms.friend-foot'), items: items,
        sub: [course + ',', under, priced ? tr('qms.prices-on', { date: priced }) : day(new Date())] },
      text: [tr('qms.friend-lead', { course: course, under: under }), ...list, ...(priced ? [tr('qms.prices-on-line', { date: priced })] : []),
        '', tr('qms.friend-ask'), '', tr('qms.friend-link')].join('\n')
    };
  }
  function seller(a, found, withBudget) {
    const rows = needs(a.category, a.priority, withBudget ? a.budget : null), course = app.categoryLabel(a.category);
    return {
      event: 'quickmatch_share_seller', note: tr('qms.seller-note'), link: linkFor(a, true, withBudget ? a.budget : null),
      toggle: { label: tr('qms.show-budget'), hint: tr('qms.show-budget-hint') },
      card: { tone: 'seller', title: tr('qms.seller-title'), sub: [tr('qms.for-course', { course: course })], foot: tr('qms.seller-foot'),
        rows: rows, examplesTitle: tr('qms.examples'), examples: itemsOf(found).filter((it) => it.meets).map((it) => it.name) },
      text: [tr('qms.seller-lead', { course: course }), ...rows.map((r) => r.join(': ')), '', tr('qms.seller-ask'), '', tr('qms.seller-link')].join('\n')
    };
  }

  function share(side) {
    const found = app._qmFound;
    if (!found) return;
    const a = found.answers;
    const sides = { seller: (o) => seller(a, found, o.extra) };
    if (found.items.length) sides.friend = () => friend(a, found);
    ShareSheet.open({ title: tr(sides.friend ? 'qms.sheet-title' : 'qms.box-seller'), side: sides[side] ? side : 'seller', sides: sides });
  }

  // ---- What the receiver opens --------------------------------------------
  let waiting = null, opened = false;
  const pal = (name) => app.el('img', { src: '/assets/brand/mascot-' + name + '.webp', alt: '', width: 92, height: 92 });

  // False when the link can't be read; app.js then shows the first question.
  function openLink(id) {
    const a = parse(id);
    if (!a) return false;
    clearPage();
    if (!opened && typeof advisor !== 'undefined') advisor.track(a.seller ? 'quickmatch_open_seller' : 'quickmatch_open_friend');
    opened = true;
    const course = app.categoryLabel(a.category);
    const box = app.el('div', { id: 'qm-shared' });
    const view = $('view-quickmatch');
    view.classList.toggle('is-seller', a.seller);
    if (a.seller) {
      box.append(
        app.el('div', { class: 'qms-banner' }, [app.el('div', null, [app.el('h1', { text: tr('qms.open-seller') }), app.el('p', { text: tr('qms.open-seller-note') })]), pal('look')]),
        app.el('h2', { text: tr('qms.needs') }),
        app.el('dl', { class: 'qms-needs' }, [[tr('qms.course'), course], ...needs(a.category, a.priority, a.budget)]
          .map(([k, v]) => app.el('div', null, [app.el('dt', { text: k }), app.el('dd', { text: v })]))),
        app.el('div', { class: 'qms-banner' }, [app.el('div', null, [app.el('h2', { text: tr('qms.join-title') }), app.el('p', { text: tr('qms.join-note') })]), pal('talk'),
          app.el('a', { class: 'btn-primary', href: $('shop-join').getAttribute('href'), text: tr('qms.join') })]));
    } else {
      box.append(app.el('div', { class: 'qms-banner' }, [
        app.el('div', null, [app.el('h1', { text: tr('qms.open-friend') }),
          app.el('p', { text: tr('qms.open-friend-note', { course: course, under: tr('qms.under', { price: app.formatPrice(a.budget) }), priority: tr(PRIOS[a.priority]).toLowerCase() }) })]),
        pal('talk'), app.el('button', { type: 'button', class: 'btn-primary', 'data-act': 'tab', 'data-arg': 'quickmatch', text: tr('qms.try-mine') })]));
    }
    view.querySelector('.wizard-container').insertBefore(box, $('qm-stage'));
    if (a.seller) return true;
    app.state.qmData = { category: a.category, budget: a.budget, priority: a.priority };
    $('qm-results').classList.remove('hidden');
    app.renderQmSummary(a.category, a.budget, a.priority);
    $('qm-results-heading').textContent = tr('qm.searching');
    $('qm-budget-note').textContent = '';
    $('qm-results-grid').replaceChildren(app.el('p', { class: 'muted-note qm-loading', text: tr('common.loading') }));
    waiting = id;
    dataReady();
    return true;
  }
  // The matches need the reviews: run now, or when app.js says they are in.
  function dataReady() {
    if (!waiting || app.state.reviewsStatus === 'loading') return;
    waiting = null;
    app.calculateQuickMatch();
  }
  function clearPage() {
    waiting = null;
    const box = $('qm-shared');
    if (box) box.remove();
    $('view-quickmatch').classList.remove('is-seller');
  }

  root.QmShare = { share, openLink, dataReady, clearPage, parse };
})(window);
