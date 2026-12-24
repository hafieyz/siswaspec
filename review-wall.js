// The page's side of the moving review wall in Teroka (docs/specs/review-wall.md):
// decides when it shows, hands its cards to the island (src/islands/review-wall)
// and opens the whole review in a dialog. app.renderExploreView calls render().
(function (root) {
  'use strict';
  const MIN = 6;   // fewer reviews than this: only the plain cards
  const MAX = 30;  // the newest ones move; "Lihat semua ulasan" lists them all
  const CUT = 150;
  const $ = (id) => document.getElementById(id);
  let showAll = false; // kept until the page is loaded again
  let returnTo = null;

  const reduced = () => typeof Motion !== 'undefined' && Motion.reduced();
  const time = (s) => Date.parse(s.createdAt) || 0;

  const toCard = (s) => ({
    id: String(s.id),
    name: String(s.name || '').trim().split(/\s+/)[0] || tr('strip.anonymous'),
    from: [app.uniShort(s.university), s.course].filter(Boolean).join(', '),
    laptop: ReviewPhoto.laptopName(s),
    price: app.formatPrice(s.priceRm),
    rating: Math.min(5, Math.max(0, parseInt(s.rating, 10) || 0)),
    text: app.cutText(s.reviewText, CUT),
    photo: s.hasPhoto ? ReviewPhoto.photoUrl(s, 'card') : null
  });

  // narrowed: a search, a filter or an order the student chose.
  function render({ shown, narrowed }) {
    const all = app.state.reviewsStatus === 'ok' ? app.state.allSubmissions : [];
    const can = all.length >= MIN && !reduced();
    const on = can && !narrowed && !showAll;
    const host = document.querySelector('[data-island="review-wall"]');
    host.dataset.wall = on ? 'on' : 'off';
    if (on) {
      const reviews = [...all].sort((a, b) => time(b) - time(a)).slice(0, MAX).map(toCard);
      const json = JSON.stringify(reviews);
      if (host.dataset.reviews !== json) {
        host.dataset.reviews = json;
        document.dispatchEvent(new CustomEvent('siswaspec:review-wall', { detail: { count: reviews.length } }));
      }
    }
    $('reviews-head').hidden = !all.length;
    $('reviews-title').textContent = narrowed ? tr('wall.results') : tr('wall.title');
    $('reviews-count').textContent = tr(shown === 1 ? 'wall.count-one' : 'wall.count', { n: shown });
    const link = $('reviews-all');
    link.hidden = !can || narrowed;
    link.textContent = showAll ? tr('wall.moving') : tr('wall.all');
    sync();
  }

  function toggleAll() {
    showAll = !showAll;
    app.renderExploreView();
  }

  // --- The whole review ----------------------------------------------------
  function dialog() {
    if ($('review-view')) return $('review-view');
    const close = app.el('button', { type: 'button', id: 'review-view-close', class: 'close-modal', 'aria-label': tr('common.close-text'), text: '×' });
    const d = app.el('dialog', { id: 'review-view', 'aria-labelledby': 'review-view-title' }, [
      app.el('div', { class: 'photo-view-body' }, [
        app.el('div', { class: 'photo-view-head' }, [app.el('h2', { id: 'review-view-title' }), close]),
        app.el('div', { id: 'review-view-card' }),
        app.el('p', { id: 'review-view-status', role: 'status' })
      ])
    ]);
    close.addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => {
      // The event comes a moment after close(): another review may be open by now.
      if (d.open) return;
      // A loop copy has no tab stop: go back to the card it repeats.
      const back = [...document.querySelectorAll('.review-wall .wall-card:not([tabindex="-1"])')].find((b) => b.dataset.id === returnTo);
      returnTo = null;
      $('review-view-card').replaceChildren();
      if (back) back.focus({ preventScroll: true });
    });
    document.body.appendChild(d);
    return d;
  }

  const isOpen = () => !!($('review-view') && $('review-view').open);
  const find = (id) => app.state.allSubmissions.find((s) => String(s.id) === id);

  function open(id) {
    const s = find(id);
    if (!s || isOpen()) return;
    const d = dialog();
    returnTo = id;
    d.dataset.id = id;
    $('review-view-title').textContent = tr('wall.by', { name: s.name });
    $('review-view-status').textContent = '';
    $('review-view-card').replaceChildren(app.reviewCard(s, { full: true }));
    d.showModal();
    d.scrollTop = 0;
  }

  function close() { if (isOpen()) $('review-view').close(); }

  // After the reviews were drawn again: a review that is gone (reported)
  // closes, and the compare box follows the real list.
  function sync() {
    if (!isOpen()) return;
    const id = $('review-view').dataset.id;
    if (!find(id)) { close(); return; }
    const box = document.querySelector('#review-view .compare-check input');
    if (box) box.checked = app.state.compareList.includes(id);
  }

  // A toast would be hidden behind the open review: say it inside instead.
  function say(message) {
    if (!isOpen()) return false;
    $('review-view-status').textContent = message;
    return true;
  }

  const mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  if (mq) mq.addEventListener('change', () => { if (app.state.reviewsStatus === 'ok') app.renderExploreView(); });

  root.ReviewWall = { render, toggleAll, open, close, say };
})(window);
