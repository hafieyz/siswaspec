/* Where a shop is on the map: the full-screen map for placing a pin, the small
   still map, and the form field that joins them. Used by the Jadi Rakan form
   (rakan-form.js), a partner's own page (rakan-shop.js) and the admin
   (admin-rakan.js). Nothing loads until a map is opened or shown, and nothing
   leaves the phone here: the page that asked gets the pin's position, never the
   phone's own location. */
(function () {
    'use strict';
    const START = { lat: 3.1276, lon: 101.7374 }; // UPTM, Cheras
    const STREET = 17; // zoomed in this far, single streets and buildings show
    const MOST = 19;
    const BOUNDS = [[0.8, 99.5], [7.5, 119.5]]; // Malaysia, the same as the API
    const NEAR_M = 10000;
    const WAIT_MS = 15000;

    const WORDS = {
        ms: {
            label: 'Lokasi di peta', open: 'Tandakan di peta', hint: 'Supaya pelajar sampai ke kedai yang betul.', set: 'Lokasi ditanda', change: 'Ubah', changeName: 'Ubah lokasi di peta',
            broken: 'Peta tidak dapat dimuatkan. Cuba lagi, atau hantar tanpa lokasi dan kami akan tandakan untuk anda.', brokenNeeded: 'Peta tidak dapat dimuatkan. Semak internet anda, kemudian cuba lagi.',
            far: 'Kedai anda di luar kawasan permulaan kami. Anda masih boleh mohon, dan kami akan simpan dalam senarai menunggu.',
            still: 'Peta kecil dengan pin di kedai', noMap: 'Peta tidak dapat dimuatkan.',
            title: 'Lokasi kedai anda', close: 'Tutup peta', loading: 'Memuatkan peta…', map: 'Peta. Guna anak panah untuk gerakkan, + dan - untuk zum.', zoomIn: 'Zum masuk', zoomOut: 'Zum keluar',
            me: 'Guna lokasi saya', finding: 'Mencari lokasi anda…', lost: 'Lokasi anda tidak dapat dicari. Gerakkan peta ke kedai anda.',
            idle: 'Gerakkan peta sehingga pin berada di kedai anda, atau guna lokasi anda jika anda di kedai.', closer: 'Zum masuk sehingga nampak jalan kedai anda.',
            check: ['Semak:', ' pin perlu tepat di pintu kedai. Gerakkan peta jika perlu.'], use: 'Guna lokasi ini', only: 'Kami terima kedudukan pin sahaja, bukan lokasi telefon anda.'
        },
        en: {
            label: 'Location on the map', open: 'Mark on the map', hint: 'So students reach the right shop.', set: 'Location marked', change: 'Change', changeName: 'Change the location on the map',
            broken: "The map couldn't load. Try again, or send without it and we will mark it for you.", brokenNeeded: "The map couldn't load. Check your internet, then try again.",
            far: 'Your shop is outside our starting area. You can still apply, and we will keep you on the waiting list.',
            still: 'Small map with a pin at the shop', noMap: "The map couldn't load.",
            title: "Your shop's location", close: 'Close the map', loading: 'Loading the map…', map: 'Map. Use the arrow keys to move, + and - to zoom.', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
            me: 'Use my location', finding: 'Finding your location…', lost: "Your location couldn't be found. Move the map to your shop.",
            idle: 'Move the map until the pin is on your shop, or use your location if you are at the shop.', closer: "Zoom in until you can see your shop's street.",
            check: ['Check:', " the pin should be right at the shop's door. Move the map if needed."], use: 'Use this location', only: "We only receive the pin's position, not your phone's location."
        }
    };
    // The owner is not at the shop, so there is no "my location" for them.
    const OWNER = { title: 'Position of the shop', idle: 'Move the map until the pin is on the shop.', closer: "Zoom in until you can see the shop's street.", check: ['Check:', " the pin should be right at the shop's door."], only: '', me: '' };

    const SHAPES = {
        pin: '<path d="M12 21s-7-6.200-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11z"/><circle cx="12" cy="10" r="2.500"/>',
        me: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.200"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
        close: '<path d="M6 6l12 12M18 6L6 18"/>',
        plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
        ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.500l2.800 2.800L16 9.500"/>'
    };
    function drawn(cls, svg) {
        const node = make('span', cls);
        node.setAttribute('aria-hidden', 'true');
        node.innerHTML = svg; // ours, never a visitor's
        return node;
    }
    const icon = (shape) => drawn('sp-i', `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SHAPES[shape]}</svg>`);
    const marker = () => drawn('sp-marker', '<svg viewBox="0 0 40 52"><ellipse cx="20" cy="49" rx="7" ry="2.500" fill="rgba(0,0,0,.35)"/><path d="M20 48S3 30 3 18a17 17 0 0 1 34 0c0 12-17 30-17 30z" fill="#b45309" stroke="#fff" stroke-width="2.500"/><path d="M12 16l1.500-5h13l1.500 5M13 17v8h14v-8M12 16h16" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>');
    function make(tag, cls, ...children) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        node.append(...children.filter(Boolean));
        return node;
    }
    function press(cls, act, ...children) {
        const node = make('button', cls, ...children);
        node.type = 'button';
        node.addEventListener('click', act);
        return node;
    }

    // Leaflet (vendored) comes with the first map, as in app.js. Its stylesheet
    // goes first, so ours still win.
    let loading = null;
    function load() {
        if (window.L) return Promise.resolve();
        loading = loading || new Promise((resolve, reject) => {
            const css = make('link');
            css.rel = 'stylesheet';
            css.href = '/vendor/leaflet.css';
            document.head.insertBefore(css, document.querySelector('link[rel="stylesheet"]'));
            const js = make('script');
            js.src = '/vendor/leaflet.js';
            const styled = new Promise((done, failed) => { css.onload = done; css.onerror = failed; });
            const ready = new Promise((done, failed) => { js.onload = done; js.onerror = failed; });
            Promise.all([styled, ready]).then(resolve, () => { loading = null; css.remove(); js.remove(); reject(new Error('leaflet')); });
            document.head.append(js);
        });
        return loading;
    }
    // OpenStreetMap refuses tiles without a Referer: these alone send the
    // site's origin, never the page.
    function tiles(map) {
        map.attributionControl.setPrefix(false);
        return window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: MOST, referrerPolicy: 'strict-origin', attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    }
    const spot = (at) => [at.lat, at.lon];

    // A small map nobody moves. move() puts the pin somewhere else.
    function still(lang, at) {
        const area = make('div', 'sp-map');
        const node = make('div', 'sp-still', area, marker());
        node.setAttribute('role', 'img');
        node.setAttribute('aria-label', WORDS[lang].still);
        let map = null;
        let begun = false;
        const place = () => { map.invalidateSize({ animate: false, pan: false }); map.setView(spot(at), STREET, { animate: false }); };
        // A map can only be drawn once it has a size: a folded card has none.
        new ResizeObserver(() => {
            if (!area.clientWidth) return;
            if (map) { place(); return; }
            if (begun) return;
            begun = true;
            load().then(() => {
                map = window.L.map(area, { zoomControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tapHold: false, trackResize: false, zoomAnimation: false, fadeAnimation: false });
                map.setView(spot(at), STREET);
                tiles(map);
            }).catch(() => {
                node.removeAttribute('role');
                node.removeAttribute('aria-label');
                node.classList.add('is-off');
                node.textContent = WORDS[lang].noMap;
            });
        }).observe(area);
        return { node, move(to) { at = to; if (map) place(); } };
    }

    // The large map. at: a pin that is already set. start: only where the map
    // opens. Gives { at } for a pin, { broken: true } when the map cannot load,
    // {} when closed.
    function pick({ lang, at, start, owner }) {
        const w = owner ? { ...WORDS[lang], ...OWNER } : WORDS[lang];
        const from = at || start || START;
        return new Promise((resolve) => {
            const area = make('div', 'sp-map');
            const wait = make('p', 'sp-wait', w.loading);
            const says = make('p', 'sp-says', w.idle);
            says.setAttribute('role', 'status');
            const title = make('h2', null, w.title);
            title.id = 'sp-title';
            const end = (result) => { answer = result; box.close(); };
            const close = press('sp-close', () => end({}), icon('close'));
            close.setAttribute('aria-label', w.close);
            const zoom = (by, name, shape) => {
                const node = press('', () => map && map.setZoom(map.getZoom() + by), icon(shape));
                node.setAttribute('aria-label', name);
                return node;
            };
            const me = w.me && press('sp-me', locate, icon('me'), w.me);
            const use = press('sp-use', () => { const c = map.getCenter(); end({ at: at && map.distance(c, spot(at)) < 1 ? at : { lat: Number(c.lat.toFixed(6)), lon: Number(c.lng.toFixed(6)) } }); }, w.use);
            use.disabled = true;
            const box = make('dialog', 'sp-pick',
                make('header', null, title, close),
                make('div', 'sp-area', area, wait, marker(), make('div', 'sp-zoom', zoom(1, w.zoomIn, 'plus'), zoom(-1, w.zoomOut, 'minus')), me),
                make('div', 'sp-foot', says, use, w.only && make('small', null, w.only)));
            box.lang = lang;
            box.setAttribute('aria-labelledby', title.id);

            let map = null;
            let answer = {};
            let placed = !!at; // a pin exists, or the map was moved from where it opened
            let asked = 0;
            const broken = () => end({ broken: true });
            const timer = setTimeout(broken, WAIT_MS);
            const leave = () => end({});
            const watch = new ResizeObserver(() => map && map.invalidateSize({ pan: false }));

            const tell = (...text) => says.replaceChildren(...text);
            function look() {
                if (!placed && map.distance(map.getCenter(), spot(from)) > 5) placed = true;
                const near = map.getZoom() >= STREET;
                use.disabled = !(placed && near);
                if (!placed) tell(w.idle);
                else if (!near) tell(w.closer);
                else tell(make('strong', null, w.check[0]), w.check[1]);
            }
            function locate() {
                if (!map) return;
                const mine = ++asked; // moving the map, or asking again, makes an old answer late
                const lost = () => { if (mine === asked && box.open) tell(w.lost); };
                if (!navigator.geolocation) { lost(); return; }
                tell(w.finding);
                navigator.geolocation.getCurrentPosition((pos) => {
                    if (mine !== asked || !box.open) return;
                    const here = [pos.coords.latitude, pos.coords.longitude];
                    if (!window.L.latLngBounds(BOUNDS).contains(here)) { lost(); return; }
                    placed = true;
                    map.setView(here, 18, { animate: false });
                    look();
                }, lost, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
            }

            box.addEventListener('close', () => {
                clearTimeout(timer);
                window.removeEventListener('popstate', leave);
                watch.disconnect();
                if (map) map.remove();
                box.remove();
                resolve(answer);
            });
            window.addEventListener('popstate', leave);
            document.body.append(box);
            box.showModal();

            load().then(() => {
                if (!box.open) return;
                const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
                // Zooming keeps the middle in place: the pin must not slide off the shop.
                map = window.L.map(area, { zoomControl: false, scrollWheelZoom: 'center', touchZoom: 'center', doubleClickZoom: 'center', boxZoom: false, minZoom: 6, maxZoom: MOST, maxBounds: BOUNDS, maxBoundsViscosity: 1, inertia: !calm, zoomAnimation: !calm, fadeAnimation: !calm });
                map.setView(spot(from), at ? 18 : 15);
                area.setAttribute('role', 'application');
                area.setAttribute('aria-label', w.map);
                let seen = false;
                const layer = tiles(map);
                layer.on('tileload', () => { if (!seen) { seen = true; wait.remove(); clearTimeout(timer); } });
                layer.on('load', () => { if (!seen) broken(); }); // all have answered, none with a picture
                map.on('movestart', () => { asked++; });
                map.on('moveend zoomend', look);
                watch.observe(area);
                look();
            }).catch(broken);
        });
    }

    function metres(a, b) {
        const rad = Math.PI / 180;
        const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
        return 2 * 6371000 * Math.asin(Math.sqrt(h));
    }

    let campuses = null;
    // No campus on our list within 10 km. Needs no map.
    async function isFar(at) {
        campuses = campuses || fetch('/data/campuses.json').then((r) => r.json()).then((d) => d.campuses);
        const list = await campuses.catch(() => { campuses = null; return []; });
        return list.length > 0 && !list.some((c) => metres(at, c) <= NEAR_M);
    }

    // Label, button, and after placing: the still map, "marked" and Change.
    // value is null until then; broken means the shop could not open a map.
    // id goes to the button, so a list of problems can link to it. needed: the
    // form can't be sent without a pin, even when the map is broken.
    function field({ lang, id, start, errorClass, warnFar, needed, changed = () => {} }) {
        const w = WORDS[lang];
        const label = make('span', 'sp-label', w.label);
        label.id = id + '-label';
        const error = make('div', errorClass);
        error.id = id + '-error';
        error.hidden = true;
        const body = make('div', 'sp-body');
        const node = make('div', 'sp-field', label, body, error);
        node.setAttribute('role', 'group');
        node.setAttribute('aria-labelledby', label.id);
        const self = {
            node, value: null, broken: false,
            focus() { node.querySelector('button').focus(); },
            complain(text) { error.textContent = text || ''; error.hidden = !text; },
            // Take over what another field holds (the same form in the other language).
            copy(from) { self.broken = from.broken; place(from.value); }
        };
        let map = null;
        let placed = 0;

        async function open() {
            const got = await pick({ lang, at: self.value, start });
            if (got.at || got.broken) { self.broken = !got.at; place(got.at || self.value); changed(); }
            self.focus();
        }
        async function place(at) {
            self.value = at;
            self.complain('');
            draw();
            const mine = ++placed; // only the latest answer counts
            if (!at || !warnFar) return;
            const far = await isFar(at);
            if (mine === placed && far) body.append(make('div', 'sp-far', w.far));
        }
        function draw() {
            const go = self.value ? press('sp-change', open, w.change) : press('btn-secondary sp-open', open, icon('pin'), w.open);
            go.id = id;
            go.setAttribute('aria-describedby', error.id);
            if (!self.value) {
                body.replaceChildren(go, make('small', null, !self.broken ? w.hint : needed ? w.brokenNeeded : w.broken));
                if (self.broken) body.lastChild.setAttribute('role', 'status');
                return;
            }
            go.setAttribute('aria-label', w.changeName);
            if (map) map.move(self.value); else map = still(lang, self.value);
            body.replaceChildren(map.node, make('div', 'sp-done', make('span', null, icon('ok'), w.set), go));
        }
        draw();
        return self;
    }

    // An address box holding a link: the map has taken over what links were for.
    const isLink = (text) => /https?:\/\/|\bwww\.|\bgoo\.gl\b|\bgoogle\.com/i.test(text);

    window.ShopPin = { pick, still, field, isLink, isFar };
})();
