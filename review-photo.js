// The optional photo on a review (docs/superpowers/specs/
// 2026-12-24-review-photos-design.md): choosing and shrinking it in Kongsi,
// and showing it in Teroka. Loaded before app.js, so API_BASE, app and tr are
// only read when something is clicked or drawn.
(function (root) {
  'use strict';

  const MAX_FILE = 10 * 1024 * 1024;
  const MAX_SIDE = 1600;
  const MAX_SENT = 3000000; // the API refuses more
  const TYPES = /^image\/(jpe?g|pjpeg|png|webp)$/;
  const $ = (id) => document.getElementById(id);

  // --- Kongsi: choose, shrink, remove -------------------------------------
  let blob = null;             // the photo that would be sent
  let job = Promise.resolve(); // settles when the newest choice is handled
  let pending = false;         // the newest choice is still being shrunk
  let turn = 0;                // a newer choice (or Buang) cancels an older one

  function readUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('unreadable'));
      img.src = url;
    });
  }

  // Redrawing on a canvas turns a sideways photo upright and leaves its
  // location and camera details behind.
  function draw(img, side) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; // JPEG has no see-through parts
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // As a JPEG the API takes, or null when it stays too large.
  async function jpeg(canvas) {
    for (const quality of [0.85, 0.7, 0.5]) {
      const out = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!out || out.type !== 'image/jpeg') throw new Error('unreadable');
      if (out.size <= MAX_SENT) return out;
    }
    return null;
  }

  async function shrink(file, sides = [MAX_SIDE, 1100]) {
    const img = await loadImage(await readUrl(file));
    for (const side of sides) {
      const canvas = draw(img, side);
      const out = await jpeg(canvas);
      if (out) return { canvas, out };
    }
    throw new Error('too detailed');
  }

  function showError(key) {
    const p = $('err-share-photo');
    p.hidden = !key;
    p.textContent = key ? tr(key) : '';
  }

  function show() {
    $('share-photo-add').hidden = !!blob;
    $('share-photo-chosen').hidden = !blob;
    $('share-photo-status').textContent = blob ? tr('photo.ready') : '';
  }

  // A refused file changes nothing else: the photo already chosen, or still
  // being shrunk, stays.
  function pick(file) {
    showError(null);
    if (file.type && !TYPES.test(file.type)) showError('photo.err-type');
    else if (file.size > MAX_FILE) showError('photo.err-size');
    else job = choose(file);
  }

  // Resolves to whether this file became the photo.
  async function choose(file) {
    const mine = ++turn;
    pending = true;
    $('share-photo-status').textContent = tr('common.loading');
    let made = null;
    try { made = await shrink(file); } catch (e) { made = null; }
    if (mine !== turn) return false;
    pending = false;
    if (made) {
      blob = made.out;
      const preview = $('share-photo-preview');
      preview.width = made.canvas.width;
      preview.height = made.canvas.height;
      preview.getContext('2d').drawImage(made.canvas, 0, 0);
    }
    const onAdd = document.activeElement === $('share-photo-add');
    show();
    if (!made) showError('photo.err-read');
    // The focused button just went away; anyone who moved on is left alone.
    else if (onAdd) $('share-photo-change').focus();
    return !!made;
  }

  function clear() {
    turn++;
    pending = false;
    blob = null;
    job = Promise.resolve();
    showError(null);
    show();
  }

  function init() {
    const input = $('share-photo');
    if (!input) return;
    $('share-photo-add').addEventListener('click', () => input.click());
    $('share-photo-change').addEventListener('click', () => input.click());
    $('share-photo-remove').addEventListener('click', () => { clear(); $('share-photo-add').focus(); });
    input.addEventListener('change', (e) => {
      // The form clears a field's error when that field changes; this one
      // would lose the message it has just been given.
      e.stopPropagation();
      const file = input.files && input.files[0];
      if (file) pick(file);
      input.value = ''; // so the same file can be picked again
    });
  }

  // While a review is being sent, its photo can't be changed or removed.
  function lock(on) {
    ['share-photo-add', 'share-photo-change', 'share-photo-remove'].forEach((id) => { $(id).disabled = on; });
  }

  // null when no photo was chosen; otherwise a promise of the photo. When the
  // newest choice turns out unreadable it gives null, never the photo that the
  // student was replacing.
  function take() {
    if (pending) return job.then((ok) => (ok ? blob : null));
    return blob ? Promise.resolve(blob) : null;
  }

  // Shown once the review itself is saved.
  function uploading() {
    showError(null);
    $('share-photo-status').textContent = tr('photo.uploading');
  }

  // --- Teroka: the card photo and the large view --------------------------
  const photoUrl = (s, size) => `${API_BASE}/api/submissions/${encodeURIComponent(s.id)}/photo?size=${size}`;

  function laptopName(s) {
    const model = s.laptopModel;
    return !s.laptopBrand || model.toLowerCase().startsWith(s.laptopBrand.toLowerCase()) ? model : s.laptopBrand + ' ' + model;
  }

  const altText = (s) => tr('photo.alt', { laptop: laptopName(s), name: s.name });

  function cardButton(s) {
    const img = app.el('img', { loading: 'lazy', decoding: 'async', alt: altText(s) });
    const button = app.el('button', { type: 'button', class: 'card-photo', 'data-photo': s.id, 'aria-haspopup': 'dialog' }, [img]);
    img.addEventListener('error', () => button.remove());
    button.addEventListener('click', () => open(s, button));
    img.src = photoUrl(s, 'card');
    return button;
  }

  let returnTo = null;

  function viewer() {
    const existing = $('photo-view');
    if (existing) return existing;
    const close = app.el('button', { type: 'button', id: 'photo-view-close', class: 'close-modal', 'aria-label': tr('common.close-text'), text: '×' });
    const img = app.el('img', { id: 'photo-view-img' });
    const status = app.el('p', { id: 'photo-view-status', role: 'status' });
    const dialog = app.el('dialog', { id: 'photo-view', 'aria-labelledby': 'photo-view-title' }, [
      app.el('div', { class: 'photo-view-body' }, [
        app.el('div', { class: 'photo-view-head' }, [app.el('h2', { id: 'photo-view-title' }), close]),
        img, status,
        app.el('p', { id: 'photo-view-by' })
      ])
    ]);
    close.addEventListener('click', () => dialog.close());
    // The dialog itself is only hit outside its content: on the backdrop.
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      img.removeAttribute('src');
      // The cards may have been drawn again meanwhile: find the same one.
      const id = returnTo && returnTo.getAttribute('data-photo');
      const back = returnTo && !returnTo.isConnected
        ? [...document.querySelectorAll('.card-photo')].find((b) => b.getAttribute('data-photo') === id) : returnTo;
      returnTo = null;
      if (back) back.focus();
    });
    img.addEventListener('load', () => { img.hidden = false; status.textContent = ''; });
    img.addEventListener('error', () => { if (dialog.open) status.textContent = tr('photo.err-open'); });
    document.body.appendChild(dialog);
    return dialog;
  }

  function open(s, from) {
    const dialog = viewer();
    const img = $('photo-view-img');
    returnTo = from || null;
    $('photo-view-title').textContent = laptopName(s);
    $('photo-view-by').textContent = tr('photo.by', { name: s.name, university: s.university });
    $('photo-view-status').textContent = tr('common.loading');
    img.hidden = true;
    img.alt = altText(s);
    dialog.showModal();
    img.src = photoUrl(s, 'full');
  }

  function closeView() {
    const dialog = $('photo-view');
    if (dialog && dialog.open) dialog.close();
  }

  // shrink is also used by a partner shop's page (rakan-shop.js); its SSM
  // certificate (rakan-ssm.js) uses jpeg as well.
  root.ReviewPhoto = { init, shrink, jpeg, clear, current: () => blob, ready: () => job, take, uploading, lock, cardButton, open, closeView, photoUrl, laptopName };
  init();
})(window);
