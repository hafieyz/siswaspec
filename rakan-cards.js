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
        toolbox: [['rect', { x: 3, y: 8, width: 18, height: 12, rx: 2 }], ['path', { d: 'M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13.500h18M10.500 12v3h3v-3' }]],
        clock: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M12 7v5l3 2' }]],
        photo: [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }], ['circle', { cx: 9, cy: 10, r: 1.6 }], ['path', { d: 'M21 16l-5-5-9 9' }]],
        // One for each service, drawn for this card.
        's-windows': [['path', { d: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' }]],
        's-ssd': [['rect', { x: 5, y: 3, width: 14, height: 18, rx: 2 }], ['path', { d: 'M9 17h6M9 7h6v5H9z' }]],
        's-ram': [['path', { d: 'M3 7h18v9H3zM7.5 10v3M12 10v3M16.5 10v3M6 16v3M10 16v3M14 16v3M18 16v3' }]],
        's-battery': [['rect', { x: 2, y: 7, width: 16, height: 10, rx: 2 }], ['path', { d: 'M22 11v2M6 10.5v3M10 10.5v3' }]],
        's-screen': [['rect', { x: 4, y: 4, width: 16, height: 12, rx: 1 }], ['path', { d: 'M2 20h20M12 4l-2 4 3.5 2L12 13' }]],
        's-keyboard': [['rect', { x: 2, y: 6, width: 20, height: 12, rx: 2 }], ['path', { d: 'M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8' }]],
        's-cleaning': [['path', { d: 'M12 3s6 6.2 6 10.5a6 6 0 0 1-12 0C6 9.2 12 3 12 3zM9.5 14a2.5 2.5 0 0 0 2.5 2.5' }]],
        's-data': [['path', { d: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM12 16v-5M9.5 13l2.5-2.5 2.5 2.5' }]],
        's-used-check': [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'M20.5 20.5L16 16M8 11l2 2 4-4' }]],
        's-software': [['rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }], ['path', { d: 'M3 8.5h18M12 11.5v5M9.5 14l2.5 2.5 2.5-2.5' }]]
    });
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hover = window.matchMedia('(hover: hover)');

    const shown = new Set(); // shops whose code this visitor has opened
    const chosen = new Map(); // cards this visitor opened or closed: kept through a search
    let statuses = [];       // the open or closed line of each card on the page
    let drawn = '';          // what is on the page now, so a redraw of the list leaves the cards alone

    const photoUrl = (p, ph, size) => `${API_BASE}/api/partners/${encodeURIComponent(p.id)}/photo/${encodeURIComponent(ph.id)}?size=${size}`;
    const word = (key, other) => { const t = tr(key); return t === key ? tr(other) : t; };
    const photoLabel = (ph) => word('rakan.p-' + ph.label, 'rakan.p-other');
    const count = (p, kind) => app.countShopTap(p.key, kind);
    const logo = () => el('img', { src: '/assets/brand/logo-mark-rakan.svg', alt: '', width: 30, height: 25, decoding: 'async' });

    const mark = () => el('span', { class: 'rakan-mark' }, [logo(), el('span', { text: tr('rakan.mark') })]);

    // A partner without premises (docs/specs/shops-without-premises.md): p.reach.
    const noShop = () => el('p', { class: 'rakan-noshop' }, [icon('toolbox'), tr('rakan.no-shop')]);

    // --- More than one branch (docs/specs/shop-branches.md) --------------------
    // The card shows one, the nearest first. p.spots: all of the shop's places.
    const onto = new Map(); // shops this visitor turned to another branch
    const areaOf = (p) => ShopInfo.splitPlace(p.place).area;
    const othersOf = (p) => (p.spots || []).filter((x) => x.key !== p.key);
    const howMany = (n) => (n === 1 ? tr('rakan.branch-one') : tr('rakan.branches', { n }));
    const openNow = (p) => !closedText(p) && !!(ShopInfo.nowText(p.hours, I18n.lang, Date.now()) || {}).open;

    // The message names the branch: branches may share one number.
    const wa = (p, text) => (/^60\d{8,10}$/.test(p.whatsapp || '') ? `https://wa.me/${p.whatsapp}?text=${encodeURIComponent(text + ' ')}` : null);
    const chatUrl = (p) => wa(p, othersOf(p).length ? tr('rakan.whatsapp-branch', { area: areaOf(p) }) : tr('rakan.whatsapp-text'));
    const serviceUrl = (p, name) => {
        const service = name.charAt(0).toLowerCase() + name.slice(1);
        return wa(p, othersOf(p).length ? tr('rakan.whatsapp-service-branch', { service, area: areaOf(p) }) : tr('rakan.whatsapp-service', { service }));
    };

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

    // Old prices (askPrice) are not shown. Those with a price come first.
    const pricesOf = (p) => (p.askPrice ? [] : p.services.filter((s) => s.priceRm));

    function services(p, hours) {
        const list = pricesOf(p), priced = list.length > 0, chat = chatUrl(p);
        const rest = p.services.filter((s) => !list.includes(s));
        const row = (s) => {
            const name = word('rakan.s-' + s.key, 'rakan.p-other'), price = list.includes(s) ? 'RM' + s.priceRm : '';
            const inside = [icon(app.LINE_ICONS['s-' + s.key] ? 's-' + s.key : 'wrench'), el('span', null, [el('span', { text: name }), price ? el('b', { text: price }) : null]), chat && !price ? icon('whatsapp', 'rakan-go') : null];
            if (!chat) return el('li', null, [el('div', null, inside)]);
            const a = el('a', { href: serviceUrl(p, name), target: '_blank', rel: 'noopener noreferrer',
                'aria-label': tr('rakan.tap-name', { service: price ? `${name}, ${price}` : name, name: p.name }) }, inside);
            a.addEventListener('click', () => count(p, 'whatsapp'));
            return el('li', null, [a]);
        };
        const links = ShopLinks.line(p.links, { lang: I18n.lang, shop: p.name, tap: (kind) => count(p, kind === 'website' ? 'website' : 'social') });
        const how = [rest.length ? tr(priced ? 'rakan.some-quote' : 'rakan.all-quote') : '', chat ? tr('rakan.tap') : ''].filter(Boolean).join(' ');
        const day = priced && p.pricesOn ? new Date(p.pricesOn + 'T12:00:00') : null;
        const date = day && !isNaN(day) ? day.toLocaleDateString(app.locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '';
        return el('div', { class: 'rakan-services' }, [
            el('div', { class: 'rakan-head' }, [
                el('div', null, [el('h4', { text: tr(priced ? 'rakan.prices' : 'rakan.services') }), how ? el('p', { class: 'rakan-how', text: how }) : null]),
                hours || links ? el('div', { class: 'rakan-when' }, [hours ? el('p', { class: 'rakan-hours' }, [icon('clock'), hours]) : null, links]) : null]),
            el('ul', null, list.concat(rest).map(row)),
            priced ? el('p', { class: 'shop-extra', text: tr('rakan.labour') + (date ? ' ' + tr('rakan.from-shop', { date }) : '') }) : null,
            p.reach ? el('p', { class: 'rakan-safe' }, [el('b', { text: tr('rakan.safe-title') }), tr('rakan.safe')]) : null
        ]);
    }

    // "10 servis, dari RM30": what the button opens.
    function inside(p) {
        const n = p.services.length, list = pricesOf(p);
        const services = n === 1 ? tr('rakan.open-one') : tr('rakan.open', { n });
        return list.length ? tr('rakan.open-from', { services, price: Math.min(...list.map((s) => s.priceRm)) }) : services;
    }

    // Open or closed now. Kept right while the page stays open.
    function status(p, tag = 'p') {
        const line = el(tag, { class: 'rakan-now' });
        const put = () => {
            const now = ShopInfo.nowText(p.hours, I18n.lang, Date.now(), !!p.reach);
            line.hidden = !now;
            if (!now) return;
            line.classList.toggle('is-shut', !now.open);
            line.replaceChildren(el('i', { 'aria-hidden': 'true' }), el('span', null, [el('b', { text: now.lead }), ', ' + now.rest]));
        };
        put();
        if (line.hidden) return null;
        statuses.push(put);
        return line;
    }
    setInterval(() => statuses.forEach((put) => put()), 60000);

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

    // The other branches, in the open card.
    function branchList(p, go) {
        const rest = othersOf(p);
        return el('div', { class: 'rakan-branches' }, [
            el('h4', { text: howMany(rest.length) }),
            el('ul', null, rest.map((x) => {
                const shut = closedText(x);
                const b = el('button', { type: 'button', class: 'rakan-branch' }, [
                    el('span', { class: 'sr-only', text: tr('rakan.branch-show') + ' ' }),
                    el('span', { class: 'rakan-branch-name' }, [el('b', { text: areaOf(x) }), x.km === undefined ? null : el('small', { text: ` ${x.km.toFixed(1)} km` })]),
                    shut ? el('span', { class: 'rakan-now is-shut' }, [el('i', { 'aria-hidden': 'true' }), el('span', null, [el('b', { text: shut })])]) : status(x, 'span'),
                    icon('chevron', 'rakan-go')]);
                b.onclick = () => go(x);
                return el('li', null, [b]);
            }))]);
    }

    // On a closed card: how many more, and which is open when this one is shut.
    function branchLine(p, act) {
        const rest = othersOf(p), words = el('span');
        const put = () => {
            const open = openNow(p) ? null : rest.find(openNow);
            words.replaceChildren(el('span', { class: 'rakan-more-n', text: howMany(rest.length) }),
                ...(open ? [', ', el('b', { text: tr('rakan.branch-open', { area: areaOf(open) }) })] : []));
        };
        put();
        statuses.push(put);
        const b = el('button', { type: 'button', class: 'rakan-more' }, [icon('pin'), words]);
        b.onclick = act;
        return b;
    }

    function card(p, from, note, startOpen) {
        const more = othersOf(p).length > 0;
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

        const node = el('article', { class: 'rakan-card glass-panel' + (p.photos.length ? ' has-photo' : '') + (pricesOf(p).length ? ' is-priced' : '') });
        const cover = p.photos.length ? el('button', { type: 'button', class: 'rakan-photo', 'aria-label': tr('rakan.photos-name', { n: p.photos.length, name: p.name }) }, [
            el('img', { src: photoUrl(p, p.photos[0], 'card'), alt: '', decoding: 'async' }),
            p.photos.length > 1 ? el('span', { 'aria-hidden': 'true', text: tr('rakan.photos', { n: p.photos.length }) }) : null]) : null;
        // Open, the cover is a background: the photos are opened from here.
        const many = p.photos.length > 1;
        const see = cover ? el('button', { type: 'button', class: 'rakan-see', 'aria-label': `${many ? tr('rakan.photos', { n: p.photos.length }) : tr('rakan.see')}, ${p.name}` },
            [icon('photo'), el('span', { text: many ? tr('rakan.photos', { n: p.photos.length }) : tr('rakan.see') })]) : null;
        if (see) see.onclick = () => openPhoto(p, 0);
        const small = cover ? el('div', { class: 'rakan-pics' + (many ? ' is-many' : '') }, [
            many ? el('div', { class: 'rakan-thumbs' }, p.photos.map((ph, i) =>
                thumb(p, ph, tr('rakan.photo-name', { name: p.name, label: photoLabel(ph) }), () => openPhoto(p, i)))) : null, see]) : null;
        if (cover) {
            cover.onclick = () => openPhoto(p, 0);
            // No photo to show: the plain card, not an empty box.
            cover.firstChild.addEventListener('error', () => { cover.remove(); small.remove(); node.classList.remove('has-photo'); });
        }

        const summary = el('summary', { 'aria-label': `${inside(p)}, ${p.name}` }, [
            el('span', { class: 'pill-more' }, [el('span', { text: inside(p) }), el('b', null, [icon('chevron')])])]);
        const details = el('details', null, [summary, small, el('div', { class: 'rakan-body' }, [
            services(p, hours),
            offer || more ? el('div', { class: 'rakan-side' }, [offer ? offerBox(p, offer) : null, more ? branchList(p, turnTo) : null]) : null])]);
        const set = (open) => {
            details.open = open;
            node.classList.toggle('is-open', open);
            if (cover) cover.tabIndex = open ? -1 : 0;
        };
        const toggle = () => {
            set(!details.open);
            chosen.set(p.id, details.open);
            if (details.open) count(p, 'open');
        };
        summary.addEventListener('click', (e) => { e.preventDefault(); toggle(); });
        const toBranches = () => {
            if (!details.open) toggle();
            const list = details.querySelector('.rakan-branches');
            list.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' });
            list.querySelector('button').focus({ preventScroll: true });
        };
        // The same card, now for another branch: open, from its top.
        function turnTo(x) {
            onto.set(p.id, x.key);
            const next = card({ ...x, spots: p.spots }, from, note, true);
            next.classList.add('is-turned');
            node.replaceWith(next);
            if (next.getBoundingClientRect().top < 0) next.scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
            const name = next.querySelector('h3');
            name.tabIndex = -1;
            name.focus({ preventScroll: true });
            told.textContent = tr('rakan.branch-now', { area: areaOf(x) });
        }
        details.addEventListener('toggle', () => { if (details.open !== node.classList.contains('is-open')) set(details.open); }); // find in page opens it too

        app.append(node, [
            el('div', { class: 'rakan-top' }, [
                cover,
                el('h3', { text: p.name }),
                badge(note),
                el('div', { class: 'rakan-info' }, [
                    p.reach ? noShop() : null,
                    el('p', { class: 'shop-meta', text: place }),
                    closed ? el('p', { class: 'rakan-closed', text: closed }) : status(p),
                    offer ? el('p', { class: 'rakan-line' }, [el('span', { text: tr('rakan.offer-line') }), ' ' + offer]) : null,
                    more ? branchLine(p, toBranches) : null]),
                el('div', { class: 'rakan-acts' }, [
                    chat ? link('whatsapp', 'whatsapp', chat, 'WhatsApp', tr('rakan.whatsapp-name', { name: p.name }), true) : null,
                    p.reach ? null : link('directions', 'pin', ShopInfo.directionsUrl(p), tr('shops.directions'), tr('shops.directions-to', { name: p.name })),
                    tel ? link('phone', 'phone', tel, tr('shops.call'), tr('shops.call-name', { name: p.name })) : null])]),
            details]);
        set(startOpen);
        return node;
    }

    const told = el('p', { class: 'sr-only', role: 'status' }); // says that a card turned
    let origin = '';

    // partners: in the order they are shown, each shop with its km from `from`.
    // searched: these answer a search, so they are not "near" the starting point.
    function render(box, partners, from, feePaid, searched) {
        box.hidden = !partners.length;
        if (!partners.length) return;
        const key = JSON.stringify([from && from.name, searched, partners.map((p) => [p.key, p.spots.map((x) => [x.key, x.km, closedText(x)])]), feePaid]);
        if (key === drawn) return;
        drawn = key;
        statuses = [];
        // Another starting point or search: the nearest branch again.
        const where = JSON.stringify([from && [from.lat, from.lon], searched, partners.map((p) => p.key)]);
        if (where !== origin) onto.clear();
        origin = where;
        const at = (p) => { const x = p.spots.find((s) => s.key === onto.get(p.id)); return x ? { ...x, spots: p.spots } : p; };
        told.textContent = '';
        const note = el('p', { class: 'rakan-note', tabindex: '-1', text: tr(feePaid ? 'rakan.paid' : 'rakan.trial') });
        box.replaceChildren(
            el('h2', { id: 'rakan-heading', text: searched ? tr('rakan.found') : tr('rakan.near', { name: from.name }) }), note,
            ...partners.map((p) => card(at(p), from, note, !!chosen.get(p.id))), told);
        box.setAttribute('data-ready', '');
    }

    window.RakanCards = { render, mark, noShop, chatUrl };
})();
