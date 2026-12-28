/* Kedai rakan: the partner cards above the full shop list, and the large
   photo view (docs/superpowers/specs/2026-12-24-rakan-shops-design.md).
   app.js downloads this file only when the API lists a partner. Everything a
   shop typed goes in as text, never as HTML. */
(function () {
    'use strict';

    const el = (tag, attrs, children) => app.el(tag, attrs, children);
    const icon = (name, cls) => app.lineIcon(name, cls);
    Object.assign(app.LINE_ICONS, {
        copy: [['rect', { x: 9, y: 9, width: 11, height: 11, rx: 2 }], ['path', { d: 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1' }]],
        close: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
        toolbox: [['rect', { x: 3, y: 8, width: 18, height: 12, rx: 2 }], ['path', { d: 'M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13.500h18M10.500 12v3h3v-3' }]]
    });
    const wide = window.matchMedia('(min-width: 761px)');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hover = window.matchMedia('(hover: hover)');

    const shown = new Set(); // shops whose code this visitor has opened
    const chosen = new Map(); // cards this visitor opened or closed: kept through a search
    let drawn = '';          // what is on the page now, so a redraw of the list leaves the cards alone

    const photoUrl = (p, ph, size) => `${API_BASE}/api/partners/${encodeURIComponent(p.id)}/photo/${encodeURIComponent(ph.id)}?size=${size}`;
    const word = (key, other) => { const t = tr(key); return t === key ? tr(other) : t; };
    const photoLabel = (ph) => word('rakan.p-' + ph.label, 'rakan.p-other');
    const count = (p, kind) => app.countShopTap(p.shopId || p.id, kind);
    const logo = () => el('img', { src: '/assets/brand/logo-mark-rakan.svg', alt: '', width: 30, height: 25, decoding: 'async' });

    const mark = () => el('span', { class: 'rakan-mark' }, [logo(), el('span', { text: tr('rakan.mark') })]);

    // A partner without premises (docs/specs/shops-without-premises.md): p.reach.
    const noShop = () => el('p', { class: 'rakan-noshop' }, [icon('toolbox'), tr('rakan.no-shop')]);
    const chatUrl = (p) => (/^60\d{8,10}$/.test(p.whatsapp || '') ? `https://wa.me/${p.whatsapp}?text=${encodeURIComponent(tr('rakan.whatsapp-text') + ' ')}` : null);

    // --- The large photo view ------------------------------------------------
    let view = null;

    function buildView() {
        const name = el('strong');
        const close = el('button', { type: 'button', class: 'rakan-round rakan-close', 'aria-label': tr('rakan.close') }, [icon('close')]);
        const prev = el('button', { type: 'button', class: 'rakan-round rakan-prev', 'aria-label': tr('rakan.prev') }, [icon('chevron')]);
        const next = el('button', { type: 'button', class: 'rakan-round rakan-next', 'aria-label': tr('rakan.next') }, [icon('chevron')]);
        const stage = el('div', { class: 'rakan-stage' }, [prev, next]);
        const says = el('p', { class: 'rakan-says', 'aria-live': 'polite' });
        const thumbs = el('div', { class: 'rakan-thumbs' });
        const box = el('dialog', { class: 'rakan-view', 'aria-label': tr('rakan.view') }, [
            el('div', { class: 'rakan-view-head' }, [name, close]), stage, says, thumbs]);
        let shop = null, at = 0, timer;

        const show = (n, first) => {
            const all = shop.photos;
            at = (n + all.length) % all.length;
            const label = photoLabel(all[at]);
            const img = el('img', { alt: label, src: photoUrl(shop, all[at], 'full'), class: first ? null : 'is-new' });
            const old = [...stage.querySelectorAll('img')];
            clearTimeout(timer);
            if (first || still.matches) old.forEach((x) => x.remove());
            else {
                old.slice(0, -1).forEach((x) => x.remove());
                timer = setTimeout(() => old.forEach((x) => x.remove()), 470);
            }
            stage.insertBefore(img, prev);
            says.textContent = all.length > 1 ? tr('rakan.photo-at', { label, i: at + 1, n: all.length }) : label;
            img.addEventListener('error', () => { if (img.isConnected) says.textContent = tr('rakan.photo-error'); });
            [...thumbs.children].forEach((b, i) => { if (i === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
        };
        const step = (by) => { if (shop.photos.length > 1) show(at + by); };

        close.onclick = () => box.close();
        prev.onclick = () => step(-1);
        next.onclick = () => step(1);
        box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
        box.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft') step(-1);
            if (e.key === 'ArrowRight') step(1);
        });
        let from = null;
        stage.addEventListener('pointerdown', (e) => { from = e.clientX; });
        stage.addEventListener('pointercancel', () => { from = null; });
        stage.addEventListener('pointerup', (e) => {
            if (from !== null && Math.abs(e.clientX - from) > 40) step(e.clientX < from ? 1 : -1);
            from = null;
        });
        stage.addEventListener('dragstart', (e) => e.preventDefault());
        document.body.appendChild(box);
        return {
            open(p, n) {
                shop = p;
                name.textContent = p.name;
                box.toggleAttribute('data-one', p.photos.length < 2);
                thumbs.replaceChildren(...p.photos.map((ph, i) => thumb(p, ph, photoLabel(ph), () => { if (i !== at) show(i); })));
                show(n, true);
                box.showModal();
            }
        };
    }

    const openPhoto = (p, n) => { view = view || buildView(); view.open(p, n); };

    function thumb(p, ph, label, act) {
        const b = el('button', { type: 'button', 'aria-label': label }, [
            el('img', { src: photoUrl(p, ph, 'card'), alt: '', width: 34, height: 34, decoding: 'async' })]);
        b.onclick = act;
        return b;
    }

    // --- One card --------------------------------------------------------------
    function codeButton(p, says) {
        const code = p.offer.code;
        const b = el('button', { type: 'button', class: 'rakan-code', 'aria-label': tr('rakan.code-name', { name: p.name }) }, [
            el('span', { class: 'rakan-code-in', 'aria-hidden': 'true' }),
            el('span', { class: 'rakan-code-cover', 'aria-hidden': 'true', text: tr('rakan.code') }),
            el('i', { class: 'rakan-code-fold', 'aria-hidden': 'true' })
        ]);
        const reveal = () => {
            b.classList.add('is-shown');
            b.firstChild.replaceChildren(el('b', { text: code }), icon('copy', 'rakan-i-copy'), icon('check', 'rakan-i-done'));
            b.setAttribute('aria-label', tr('rakan.code-shown', { code }));
        };
        if (shown.has(p.id)) reveal();
        let timer;
        b.onclick = async () => {
            if (!shown.has(p.id)) { shown.add(p.id); reveal(); count(p, 'code'); return; }
            let text = 'rakan.copied';
            try { await navigator.clipboard.writeText(code); b.classList.add('is-copied'); } catch (e) { text = 'rakan.not-copied'; }
            says.textContent = tr(text);
            clearTimeout(timer);
            timer = setTimeout(() => { b.classList.remove('is-copied'); says.textContent = ''; }, 2500);
        };
        return b;
    }

    function offerBox(p, text) {
        const says = el('span', { role: 'status' });
        return el('div', { class: 'rakan-offer' }, [
            el('small', { text: tr('rakan.offer') }),
            el('strong', { text }),
            p.offer.code ? codeButton(p, says) : null,
            p.offer.code ? el('p', { class: 'rakan-use' }, [el('span', { text: p.reach ? tr('rakan.code-use-meet') : tr('rakan.code-use') }), says]) : null
        ]);
    }

    function services(p) {
        const price = (s) => (p.askPrice ? tr('rakan.ask') : s.priceRm ? 'RM' + s.priceRm : tr('rakan.quote'));
        const priced = !p.askPrice && p.services.some((s) => s.priceRm);
        const day = priced && p.pricesOn ? new Date(p.pricesOn + 'T12:00:00') : null;
        const date = day && !isNaN(day) ? day.toLocaleDateString(app.locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
        return el('div', { class: 'rakan-services' }, [
            el('h4', { text: tr('rakan.prices') }),
            el('dl', null, p.services.map((s) => el('div', null, [
                el('dt', { text: word('rakan.s-' + s.key, 'rakan.p-other') }), el('dd', { text: price(s) })]))),
            priced ? el('p', { class: 'shop-extra', text: tr('rakan.labour') + (date ? ' ' + tr('rakan.from-shop', { date }) : '') }) : null,
            p.reach ? el('p', { class: 'rakan-safe' }, [el('b', { text: tr('rakan.safe-title') }), tr('rakan.safe')]) : null
        ]);
    }

    function badge(note) {
        const b = el('button', { type: 'button', class: 'rakan-badge', 'aria-label': tr('rakan.badge-label') }, [
            logo(), el('span', null, [el('small', { text: tr('rakan.badge') }), el('b', { text: 'SiswaSpecs' })])]);
        b.onclick = () => { note.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' }); note.focus({ preventScroll: true }); };
        const put = (x, ry, rx) => { b.style.setProperty('--x', x); b.style.setProperty('--ry', ry); b.style.setProperty('--rx', rx); };
        b.addEventListener('pointermove', (e) => {
            if (!hover.matches || still.matches) return;
            const r = b.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
            b.classList.add('is-lit');
            put(x * 100 + '%', (x - 0.5) * 16 + 'deg', (0.5 - y) * 14 + 'deg');
        });
        b.addEventListener('pointerleave', () => put('115%', '0deg', '0deg'));
        return b;
    }

    // "Tutup hari ini" or "Tutup hingga 5 April", in Malaysian days.
    function closedText(p) {
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
        if (!/^\d{4}-\d\d-\d\d$/.test(p.closedUntil || '') || p.closedUntil < today) return '';
        if (p.closedUntil === today) return p.reach ? tr('rakan.no-service-today') : tr('rakan.closed-today');
        const date = new Date(p.closedUntil + 'T00:00:00Z').toLocaleDateString(app.locale(), { timeZone: 'UTC', day: 'numeric', month: 'long' });
        return p.reach ? tr('rakan.no-service-until', { date }) : tr('rakan.closed-until', { date });
    }

    function card(p, from, note, startOpen) {
        const place = p.reach ? `${ShopInfo.around(p.place, I18n.lang)}. ${ShopInfo.waysText(p.reach.ways, I18n.lang)}.`
            : [ShopInfo.place({ city: p.place }), from ? tr('shops.km-from', { km: p.km.toFixed(1), name: from.name }) : ''].filter(Boolean).join(', ');
        const offer = p.offer && ((I18n.lang === 'en' && p.offer.en) || p.offer.ms);
        const hours = ShopInfo.hoursText(p.hours, I18n.lang);
        const closed = closedText(p);
        const tel = p.phone ? ShopInfo.telHref('+' + p.phone) : null;
        const chat = chatUrl(p);
        const link = (kind, ic, href, text, label, main) => {
            const a = el('a', Object.assign({ class: main ? 'btn-primary' : 'btn-secondary', href, 'aria-label': label },
                kind === 'phone' ? {} : { target: '_blank', rel: 'noopener noreferrer' }), [icon(ic), text]);
            a.addEventListener('click', () => count(p, kind));
            return a;
        };

        const node = el('article', { class: 'rakan-card glass-panel' + (p.photos.length ? ' has-photo' : '') });
        const cover = p.photos.length ? el('button', { type: 'button', class: 'rakan-photo', 'aria-label': tr('rakan.photos-name', { n: p.photos.length, name: p.name }) }, [
            el('img', { src: photoUrl(p, p.photos[0], 'card'), alt: '', decoding: 'async' }),
            p.photos.length > 1 ? el('span', { 'aria-hidden': 'true', text: tr('rakan.photos', { n: p.photos.length }) }) : null]) : null;
        const small = p.photos.length > 1 ? el('div', { class: 'rakan-thumbs' }, p.photos.map((ph, i) =>
            thumb(p, ph, tr('rakan.photo-name', { name: p.name, label: photoLabel(ph) }), () => openPhoto(p, i)))) : null;
        if (cover) {
            cover.onclick = () => openPhoto(p, 0);
            // No photo to show: the plain card, not an empty box.
            cover.firstChild.addEventListener('error', () => { cover.remove(); if (small) small.remove(); node.classList.remove('has-photo'); });
        }

        const summary = el('summary', { 'aria-label': tr('rakan.open-name', { name: p.name }) }, [
            el('span', { class: 'pill-more' }, [el('span', { text: tr('rakan.open') }), el('b', null, [icon('chevron')])])]);
        const details = el('details', null, [summary, el('div', { class: 'rakan-body' }, [
            services(p),
            offer || hours ? el('div', { class: 'rakan-side' }, [offer ? offerBox(p, offer) : null, hours ? el('p', { class: 'shop-extra', text: hours }) : null]) : null])]);
        const set = (open) => {
            details.open = open;
            node.classList.toggle('is-open', open);
            if (cover) cover.tabIndex = open ? -1 : 0;
        };
        summary.addEventListener('click', (e) => {
            e.preventDefault();
            set(!details.open);
            chosen.set(p.id, details.open);
            if (details.open) count(p, 'open');
        });
        details.addEventListener('toggle', () => { if (details.open !== node.classList.contains('is-open')) set(details.open); }); // find in page opens it too

        app.append(node, [
            el('div', { class: 'rakan-top' }, [
                cover,
                el('h3', { text: p.name }),
                badge(note),
                el('div', { class: 'rakan-info' }, [
                    p.reach ? noShop() : null,
                    el('p', { class: 'shop-meta', text: place }),
                    closed ? el('p', { class: 'rakan-closed', text: closed }) : null,
                    offer ? el('p', { class: 'rakan-line' }, [el('span', { text: tr('rakan.offer-line') }), ' ' + offer]) : null]),
                el('div', { class: 'rakan-acts' }, [
                    chat ? link('whatsapp', 'whatsapp', chat, 'WhatsApp', tr('rakan.whatsapp-name', { name: p.name }), true) : null,
                    p.reach ? null : link('directions', 'pin', ShopInfo.directionsUrl(p), tr('shops.directions'), tr('shops.directions-to', { name: p.name })),
                    tel ? link('phone', 'phone', tel, tr('shops.call'), tr('shops.call-name', { name: p.name })) : null]),
                small]),
            details]);
        set(startOpen);
        return node;
    }

    // partners: in the order they are shown, each shop with its km from `from`.
    // searched: these answer a search, so they are not "near" the starting point.
    function render(box, partners, from, feePaid, searched) {
        box.hidden = !partners.length;
        if (!partners.length) return;
        const key = JSON.stringify([from && from.name, searched, partners.map((p) => [p.id, p.km, closedText(p)]), feePaid]);
        if (key === drawn) return;
        drawn = key;
        const note = el('p', { class: 'rakan-note', tabindex: '-1', text: tr(feePaid ? 'rakan.paid' : 'rakan.trial') });
        box.replaceChildren(
            el('h2', { id: 'rakan-heading', text: searched ? tr('rakan.found') : tr('rakan.near', { name: from.name }) }), note,
            ...partners.map((p, i) => card(p, from, note, chosen.has(p.id) ? chosen.get(p.id) : !i && wide.matches)));
        box.setAttribute('data-ready', '');
    }

    window.RakanCards = { render, mark, noShop, chatUrl };
})();
