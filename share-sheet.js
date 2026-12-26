/* The Kongsi sheet (docs/specs/quickmatch-share.md): two sides, a friend or a
 * seller, each with a picture, a message and a link. Loaded by app.js when
 * there is something to share. Works on any content; what the sides say comes
 * from the caller (quickmatch-share.js).
 *
 * ShareSheet.open({ title, side, sides }) where sides is
 *   { friend: build, seller: build } and build({ extra }) returns
 *   { card, text, link, note, event, toggle: { label, hint } | null,
 *     copy: { label, text } }   what the copy button gives; left out: the link
 *
 * The preview IS the picture: one canvas, 1080 x 1350, drawn here and sent as
 * it is. Nothing leaves the browser until the person shares it.
 */
(function (root) {
  'use strict';
  const W = 1080, H = 1350, PAD = 76;
  const DISPLAY = "'Bricolage Grotesque', 'Bricolage Fallback', sans-serif";
  const BODY = "Geist, 'Geist Fallback', sans-serif";
  // The picture keeps its own colours: it is seen outside the site's themes.
  const TONES = {
    friend: { bg: '#f3b43c', ink: '#2a211a', sub: '#2a211a', pal: 'idle' },
    seller: { bg: '#2f2720', ink: '#fff6e6', sub: '#f3b43c', pal: 'look' }
  };
  const PANEL = { bg: '#fffdf8', ink: '#2a211a', soft: '#5d5044', rule: '#eadfcd', good: '#1f7443', mid: '#8a4310' };
  const ICONS = {
    share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7',
    save: 'M12 4v11M8 11.5l4 4 4-4M5 20h14',
    copy: 'M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1',
    show: 'M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM11 18h2',
    done: 'M5 12.5l4.5 4.5L19 7.5',
    close: 'M6 6l12 12M18 6L6 18',
    more: 'M6 9l6 6 6-6',
    friend: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.1.8 3.5 2.7 3.5 5.5',
    seller: 'M4 10v10h16V10M3 10l1.5-6h15L21 10a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5'
  };
  function icon(name) {
    const svg = app.lineIcon('', 'share-ico');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', ICONS[name]);
    svg.appendChild(p);
    return svg;
  }

  // ---- The picture --------------------------------------------------------
  const mascots = {};
  function mascot(name) {
    mascots[name] = mascots[name] || new Promise((ok) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => { mascots[name] = null; ok(null); }; // the card still works without it
      img.src = '/assets/brand/mascot-' + name + '.webp';
    });
    return mascots[name];
  }
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // A slow font never holds the picture back: the fallback is close in shape.
  const fonts = () => (document.fonts ? Promise.race([Promise.all(
    ['700 90px ' + DISPLAY, '400 50px ' + BODY, '600 50px ' + BODY].map((f) => document.fonts.load(f))).catch(() => {}), wait(2500)]) : Promise.resolve());

  const cut = (g, text, max) => {
    if (g.measureText(text).width <= max) return text;
    let s = text;
    while (s && g.measureText(s.trimEnd() + '…').width > max) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  };
  function wrap(g, text, max, lines) {
    const out = [''];
    text.split(' ').forEach((w) => {
      const next = out[out.length - 1] ? out[out.length - 1] + ' ' + w : w;
      if (g.measureText(next).width <= max || !out[out.length - 1]) out[out.length - 1] = next;
      else out.push(w);
    });
    if (out.length > lines) out.splice(lines - 1, out.length, out.slice(lines - 1).join(' '));
    return out.map((l) => cut(g, l, max));
  }
  function put(g, text, x, y, font, color, o) {
    const { max = W, right = false, shrinkTo = 0 } = o || {};
    let f = font;
    g.font = f;
    for (let size = parseInt(font.match(/(\d+)px/)[1], 10); shrinkTo && size > shrinkTo && g.measureText(text).width > max; size -= 2) {
      f = font.replace(/\d+px/, size + 'px'); g.font = f;
    }
    g.fillStyle = color;
    g.textAlign = right ? 'right' : 'left';
    const s = cut(g, text, max);
    g.fillText(s, x, y);
    return g.measureText(s).width;
  }
  function rule(g, x0, x1, y) { g.fillStyle = PANEL.rule; g.fillRect(x0, y, x1 - x0, 3); }

  // card: { tone, title, sub: [], foot, items: [{ name, price, score, label, good }] }
  //    or { tone, title, sub: [], foot, rows: [[k, v]], examplesTitle, examples: [] }
  //    or { tone, title, sub: [], foot, name, price, priceNote, rows } for one laptop
  function draw(canvas, card, pal) {
    const g = canvas.getContext('2d');
    const t = TONES[card.tone];
    g.textBaseline = 'alphabetic';
    g.fillStyle = t.bg; g.fillRect(0, 0, W, H);
    if (pal) g.drawImage(pal, 700, 60, 336, 336);

    g.font = '700 94px ' + DISPLAY;
    let y = 168;
    let title = wrap(g, card.title, 610, 2);
    // Two even lines, not one word alone on the second.
    for (let max = 600; title.length === 2 && max > 300; max -= 10) {
      const t2 = wrap(g, card.title, max, 3);
      if (t2.length !== 2 || t2.some((l) => l.endsWith('…'))) break;
      title = t2;
    }
    title.forEach((l) => { put(g, l, PAD, y, '700 94px ' + DISPLAY, t.ink, { max: 610, shrinkTo: 70 }); y += 98; });
    y -= 24;
    card.sub.forEach((l) => { put(g, l, PAD, y, '600 48px ' + BODY, t.sub, { max: 610, shrinkTo: 38 }); y += 62; });

    const x0 = 106, x1 = 974;
    let top = 540, bottom = 1192, nameLines = [], step = 72;
    if (card.name) { // as tall as what we know about the laptop, in the middle
      g.font = '700 58px ' + DISPLAY;
      nameLines = wrap(g, card.name, x1 - x0, 2);
      const n = card.rows.length, fixed = (n ? 110 : 74) + nameLines.length * 66 + (card.priceNote ? 74 : 0);
      if (n) step = Math.max(72, Math.min(96, (722 - fixed) / n));
      const h = Math.min(722, fixed + n * step);
      top = Math.round(470 + (722 - h) / 2); bottom = top + h;
    }
    g.fillStyle = PANEL.bg;
    g.beginPath();
    if (g.roundRect) g.roundRect(54, top, W - 108, bottom - top, 50); else g.rect(54, top, W - 108, bottom - top);
    g.fill();

    if (card.items) {
      const h = (bottom - top - 40) / 3;
      card.items.slice(0, 3).forEach((it, i) => {
        const a = top + 20 + i * h;
        if (i) rule(g, x0, x1, a);
        const color = it.good ? PANEL.good : PANEL.mid;
        const w = it.score ? put(g, it.score, x1, a + 86, '700 52px ' + BODY, color, { right: true }) + 36 : 0;
        put(g, it.name, x0, a + 86, '700 58px ' + DISPLAY, PANEL.ink, { max: x1 - x0 - w, shrinkTo: 48 });
        const label = put(g, it.label, x1, a + 154, (it.score ? '400' : '600') + ' 48px ' + BODY, it.score ? PANEL.soft : color, { right: true });
        put(g, it.price, x0, a + 154, '400 48px ' + BODY, PANEL.soft, { max: x1 - x0 - label - 30 });
      });
    } else {
      let r = top + 90;
      if (card.name) {
        nameLines.forEach((l) => { put(g, l, x0, r, '700 58px ' + DISPLAY, PANEL.ink, { max: x1 - x0 }); r += 66; });
        if (card.priceNote) {
          const w = card.price ? put(g, card.price, x0, r + 8, '700 58px ' + BODY, PANEL.ink) + 24 : 0;
          put(g, card.priceNote, x0 + w, r + 8, '400 46px ' + BODY, PANEL.soft, { max: x1 - x0 - w });
          r += 74;
        }
        if (card.rows.length) { rule(g, x0, x1, r - 26); r += step - 28; }
      }
      card.rows.forEach(([k, v]) => {
        const w = put(g, v, x1, r, '700 50px ' + BODY, PANEL.ink, { right: true, max: 640, shrinkTo: 40 });
        put(g, k, x0, r, '400 50px ' + BODY, PANEL.soft, { max: x1 - x0 - w - 30 });
        r += step;
      });
      if (card.examples && card.examples.length) {
        r = Math.max(r - 24, 872);
        rule(g, x0, x1, r - 8);
        put(g, card.examplesTitle, x0, r + 60, '700 48px ' + BODY, PANEL.ink);
        card.examples.slice(0, 3).forEach((n, i) => put(g, n, x0, r + 124 + i * 62, '400 48px ' + BODY, PANEL.soft, { max: x1 - x0 }));
      }
    }
    const site = put(g, 'siswaspecs.com', PAD, 1278, '700 54px ' + DISPLAY, t.ink);
    put(g, card.foot, W - PAD, 1278, '600 46px ' + BODY, t.ink, { right: true, max: W - PAD * 2 - site - 30, shrinkTo: 38 });
  }

  // The same content in words, for people who can't see the picture.
  function describe(card) {
    return [card.title, ...card.sub, card.name, [card.price, card.priceNote].filter(Boolean).join(' '),
      ...(card.items || []).map((it) => [it.name, it.price, it.label, it.score].filter(Boolean).join(', ')),
      ...(card.rows || []).map((r) => r.join(': ')),
      card.examples && card.examples.length ? card.examplesTitle + ': ' + card.examples.join(', ') : '',
      card.foot].filter(Boolean).join('. ');
  }

  // ---- The sheet ----------------------------------------------------------
  let dialog = null, ui = null, now = null, drawing = 0;
  const FILE = 'siswaspecs-laptop.png';
  const copy = (text) => (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text) : Promise.reject(new Error('clipboard')));

  // Phones and tablets whose browser can share a picture (owner: computers
  // always save it, though some have a share menu).
  function canSharePicture() {
    try {
      return matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
        && navigator.canShare({ files: [new File([''], FILE, { type: 'image/png' })] });
    } catch (e) { return false; }
  }

  function counted() {
    if (now.counted[now.side]) return;
    now.counted[now.side] = true;
    if (typeof advisor !== 'undefined') advisor.track(now.content.event);
  }
  const say = (text) => { ui.status.textContent = text; };

  function doing(btn, label) {
    clearTimeout(btn._back);
    const [i, s] = btn.children;
    if (!btn._label) btn._label = s.textContent;
    i.replaceWith(icon('done')); s.textContent = label;
    btn._back = setTimeout(() => reset(btn), 1800);
  }
  function reset(btn) {
    clearTimeout(btn._back);
    if (!btn._label) return;
    btn.children[0].replaceWith(icon(btn.dataset.do)); btn.children[1].textContent = btn._label; btn._label = '';
  }

  function savePicture(btn) {
    const url = URL.createObjectURL(now.file);
    const a = app.el('a', { href: url, download: FILE, class: 'hidden' });
    dialog.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    doing(btn, tr('sheet.saved'));
  }
  function sharePicture(btn) {
    const text = now.content.text + '\n' + now.content.link;
    // Both start inside the tap: a share menu may only open from one.
    const copied = copy(text).then(() => true, () => false);
    navigator.share({ files: [now.file], text: text }).then(null, (e) => {
      if (e && e.name === 'AbortError') return; // they closed the menu
      savePicture(btn);
    });
    const mine = now;
    copied.then((ok) => { if (ok && now === mine) say(tr('sheet.copied-hint')); });
  }

  function act(btn) {
    const what = btn.dataset.do;
    if (what === 'close') { dialog.close(); return; }
    if (what === 'unshow') { full(false); return; }
    if ((what === 'share' || what === 'save') && !now.file) return; // still drawing
    if (what === 'share') sharePicture(btn);
    else if (what === 'save') savePicture(btn);
    else if (what === 'show') full(true);
    else if (what === 'copy') {
      copy(toCopy()).then(() => doing(btn, tr('sheet.copied')), () => say(tr('sheet.copy-failed')));
    }
    counted();
  }
  const toCopy = () => {
    const c = now.content;
    return c.copy ? c.copy.text || c.text + '\n' + c.link : c.link;
  };
  function full(on) {
    dialog.classList.toggle('is-full', on);
    (on ? ui.unshow : ui.show).focus();
  }

  const button = (what, label, cls) => app.el('button', { type: 'button', class: cls, 'data-do': what }, [icon(what), app.el('span', { text: label })]);

  function build() {
    const canvas = app.el('canvas', { width: W, height: H, role: 'img' });
    const x = app.el('button', { type: 'button', class: 'share-x', 'data-do': 'close', 'aria-label': tr('sheet.close') }, [icon('close')]);
    const side = (k) => app.el('button', { type: 'button', 'data-side': k }, [icon(k), tr('sheet.' + k)]);
    ui = {
      title: app.el('h2', { id: 'share-sheet-title' }), canvas,
      sides: app.el('div', { class: 'share-sides', role: 'group', 'aria-label': tr('sheet.who') }, [side('friend'), side('seller')]),
      toggle: app.el('label', { class: 'share-toggle' }), gold: app.el('div', { class: 'share-gold' }),
      wa: app.el('a', { target: '_blank', rel: 'noopener noreferrer' }, [app.shopIcon('whatsapp', 20), app.el('span', { text: tr('sheet.wa') })]),
      save: button('save', tr('sheet.save'), null), show: button('show', tr('sheet.show'), null), copy: button('copy', tr('sheet.copy'), null),
      msg: app.el('pre'), note: app.el('p', { class: 'share-note' }), status: app.el('p', { class: 'share-status', role: 'status' }),
      unshow: app.el('button', { type: 'button', class: 'btn-secondary share-unshow', 'data-do': 'unshow', text: tr('sheet.close') }),
      details: app.el('details', null, [app.el('summary', null, [tr('sheet.message'), icon('more')])])
    };
    ui.details.appendChild(ui.msg);
    dialog = app.el('dialog', { id: 'share-sheet', 'aria-labelledby': 'share-sheet-title' }, [app.el('div', { class: 'share-in' }, [
      app.el('div', { class: 'share-head' }, [ui.title, x]), ui.sides,
      app.el('div', { class: 'share-body' }, [canvas, app.el('div', { class: 'share-opts' }, [
        ui.toggle, ui.gold, app.el('div', { class: 'share-more' }, [ui.wa, ui.save, ui.show, ui.copy]), ui.status, ui.details, ui.note
      ])]),
      app.el('p', { class: 'share-counter', text: tr('sheet.at-counter') }), ui.unshow
    ])]);
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) { dialog.close(); return; } // the backdrop
      const s = e.target.closest('[data-side]');
      if (s) { now.side = s.dataset.side; now.extra = false; fill(); return; }
      const b = e.target.closest('button[data-do]');
      if (b && b.getAttribute('aria-disabled') !== 'true') act(b);
    });
    ui.wa.addEventListener('click', counted);
    ui.wa.addEventListener('auxclick', (e) => { if (e.button === 1) counted(); });
    dialog.addEventListener('cancel', (e) => { if (dialog.classList.contains('is-full')) { e.preventDefault(); full(false); } });
    // The page's own keys (the chat closes on Escape) wait until this is shut.
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    dialog.addEventListener('close', () => { dialog.classList.remove('is-full'); now = null; drawing++; });
    document.body.appendChild(dialog);
  }

  // Everything that depends on the side. The switch is only rebuilt with it,
  // so turning it keeps focus.
  function fill() {
    const both = Object.keys(now.sides).length > 1;
    ui.sides.hidden = !both;
    ui.sides.querySelectorAll('[data-side]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.side === now.side)));
    refresh();
    const tg = now.content.toggle;
    ui.toggle.hidden = !tg;
    if (tg) {
      const box = app.el('input', { type: 'checkbox', role: 'switch' });
      box.addEventListener('change', () => { now.extra = box.checked; refresh(); });
      ui.toggle.replaceChildren(app.el('span', null, [tg.label, app.el('small', { text: tg.hint })]), box);
    }
    const share = canSharePicture();
    ui.gold.replaceChildren(button(share ? 'share' : 'save', '', 'btn-primary'));
    ui.save.hidden = !share || now.side === 'seller';
    ui.show.hidden = now.side !== 'seller';
    ui.gold.dataset.label = tr(share ? 'sheet.share-picture' : 'sheet.save');
    goldState();
    ui.canvas.classList.remove('is-new'); void ui.canvas.offsetWidth; ui.canvas.classList.add('is-new');
  }
  function goldState() {
    const b = ui.gold.firstChild;
    b._label = ''; clearTimeout(b._back);
    b.setAttribute('aria-disabled', String(!now.file));
    b.children[0].replaceWith(icon(b.dataset.do));
    b.children[1].textContent = now.file ? ui.gold.dataset.label : tr('sheet.preparing');
  }
  function refresh() {
    const c = now.content = now.sides[now.side]({ extra: now.extra });
    const all = c.text + '\n' + c.link;
    [ui.save, ui.copy].forEach(reset);
    ui.copy.children[1].textContent = c.copy ? c.copy.label : tr('sheet.copy');
    say('');
    ui.msg.textContent = all;
    ui.note.textContent = c.note;
    ui.wa.href = 'https://wa.me/?text=' + encodeURIComponent(all);
    ui.canvas.setAttribute('aria-label', describe(c.card));
    now.file = null;
    if (ui.gold.firstChild) goldState();
    const run = ++drawing;
    Promise.all([mascot(TONES[c.card.tone].pal), fonts()]).then(([pal]) => {
      if (run !== drawing) return;
      draw(ui.canvas, c.card, pal);
      ui.canvas.toBlob((blob) => {
        if (run !== drawing || !blob) return;
        now.file = new File([blob], FILE, { type: 'image/png' });
        goldState();
      }, 'image/png');
    });
  }

  function open(o) {
    if (!dialog) build();
    if (dialog.open) return;
    now = { sides: o.sides, side: o.side, extra: false, counted: {}, file: null, content: null };
    ui.title.textContent = o.title;
    ui.details.open = false;
    fill();
    dialog.showModal();
    const first = ui.sides.hidden ? ui.gold.firstChild : ui.sides.querySelector('[aria-pressed="true"]');
    first.focus();
    dialog.scrollTop = 0;
  }
  const close = () => { if (dialog && dialog.open) dialog.close(); };

  root.ShareSheet = { open, close };
})(window);
