// Single place the API origin is declared. It must stay in sync with the
// connect-src directive in _headers: the CSP allows exactly this origin and
// nothing else, so pointing this elsewhere fails closed (browser blocks the
// fetch) rather than silently talking to an unexpected host.
const API_BASE = 'https://api-production-60dc.up.railway.app';
const API_TIMEOUT_MS = 12000;

const app = {
    state: {
        allSubmissions: [],
        qaData: [],
        survivalTips: [],
        courseRequirements: {},
        // Teroka sub-pane data (Shape B: repo-local JSON, daily cron).
        shops: [],
        models: [],
        userPos: null,
        compareList: [],
        activeTab: 'dashboard',
        quickMatchStep: 1,
        qmData: { category: '', budget: 4000, priority: '' },
        helpfulVotes: new Set(),
        // 'seed' | 'local' | 'api'. Tracks where the data on screen came from,
        // so an offline visit is a known state rather than a mystery.
        dataSource: 'seed'
    },

    init: function() {
        // Paint first from seed/localStorage, THEN reconcile with the API.
        //
        // Deviation from the plan's literal "API-first": fetching before the
        // first paint would mean a blank screen for as long as the network
        // takes, and a permanently blank one if the API is down. Painting from
        // the local copy first guarantees the site always renders something
        // real, and the API result upgrades it a moment later. Same end state,
        // no failure mode where the visitor stares at nothing.
        this.loadFromStorage();
        this.renderAll();
        this.initShareForm();
        this.initDelegatedEvents();
        this.switchTab('dashboard');

        // Fire and forget: a rejected promise here must never break the page.
        this.refreshFromApi().catch(() => {});
    },

    renderAll: function() {
        this.renderDashboard();
        this.renderExploreView();
        this.renderQAView();
        this.renderLeaderboard();
    },

    // All interaction is delegated off data-act attributes. There are zero
    // inline on* handlers anywhere in the markup, which is what lets the CSP
    // omit 'unsafe-inline' from script-src. Adding an inline handler back
    // would silently break that guarantee.
    initDelegatedEvents: function() {
        document.addEventListener('click', (e) => {
            const uni = e.target.closest('.uni-link[data-uni]');
            if (uni) {
                // Name travels in a data attribute, never interpolated into markup.
                this.openUniModal(uni.getAttribute('data-uni'));
                return;
            }

            const el = e.target.closest('[data-act]');
            if (!el) return;
            const act = el.getAttribute('data-act');
            const arg = el.getAttribute('data-arg');

            switch (act) {
                case 'tab': this.switchTab(arg); break;
                case 'subtab': this.switchSubtab(arg); break;
                case 'shop-focus': this.focusShop(el.getAttribute('data-id')); break;
                case 'shop-locate': this.locateMe(); break;
                case 'menu': this.toggleMenu(); break;
                case 'close-modal': this.closeModal(); break;
                case 'qm-cat': this.qmSelectCategory(arg); break;
                case 'qm-prio': this.qmSelectPriority(arg); break;
                case 'qm-next': this.qmNextStep(); break;
                case 'qm-prev': this.qmPrevStep(); break;
                case 'qm-reset': this.qmReset(); break;
                case 'vote': this.handleHelpfulVote(el.getAttribute('data-id')); break;
                case 'uncompare':
                    this.toggleCompare(el.getAttribute('data-id'), false);
                    this.renderCompareView();
                    break;
                default: break;
            }
        });

        document.addEventListener('input', (e) => {
            const el = e.target.closest('[data-act]');
            if (!el) return;
            switch (el.getAttribute('data-act')) {
                case 'search': this.handleSearch(); break;
                case 'filter': this.handleFilter(); break;
                case 'shop-search': this.renderShops(); break;
                case 'model-search': this.renderModels(); break;
                case 'qm-budget': this.qmUpdateBudget(el.value); break;
                case 'charcount': this.updateCharCount(el); break;
                default: break;
            }
        });

        document.addEventListener('change', (e) => {
            const el = e.target.closest('[data-act]');
            if (!el) return;
            switch (el.getAttribute('data-act')) {
                case 'filter': this.handleFilter(); break;
                case 'sort': this.handleSort(); break;
                case 'shop-search': this.renderShops(); break;
                case 'model-search': this.renderModels(); break;
                case 'uni-change': this.handleUniversityChange(el); break;
                case 'compare': this.toggleCompare(el.getAttribute('data-id'), el.checked); break;
                default: break;
            }
        });

        // A modal that only closes via its × button is a trap: Escape is the
        // expected exit on every platform, and clicking the dimmed backdrop is
        // the second. Both were missing.
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const modal = document.getElementById('uni-modal');
                if (modal && !modal.classList.contains('hidden')) {
                    this.closeModal();
                }
                return;
            }

            // .uni-link is an <a> without href carrying role="button", so the
            // browser gives it no default activation. Without this, the link is
            // reachable by Tab but cannot actually be triggered by keyboard.
            if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
                const uni = e.target.closest && e.target.closest('.uni-link[data-uni]');
                if (uni) {
                    e.preventDefault(); // Space would otherwise scroll the page
                    this.openUniModal(uni.getAttribute('data-uni'));
                }
            }
        });

        // Backdrop only: a click that started inside .modal-content must not
        // close the dialog, or selecting text in it would dismiss it.
        document.addEventListener('click', (e) => {
            const modal = document.getElementById('uni-modal');
            if (!modal || modal.classList.contains('hidden')) return;
            if (e.target === modal) this.closeModal();
        });

        document.addEventListener('submit', (e) => {
            const form = e.target.closest('[data-act]');
            if (!form) return;
            switch (form.getAttribute('data-act')) {
                case 'share-submit': this.handleFormSubmit(e); break;
                case 'ask-submit': this.handleAskQuestion(e); break;
                case 'answer-submit':
                    this.handleAnswerQuestion(e, form.getAttribute('data-id'));
                    break;
                default: break;
            }
        });
    },

    loadFromStorage: function() {
        // localStorage is attacker-writable: any XSS, any browser extension, or
        // the user themselves via devtools can put arbitrary JSON here. OWASP is
        // explicit that these contents must be treated as untrusted input, so
        // everything read back is schema-checked and coerced before it reaches
        // state. A malformed or hostile payload falls back to seed data instead
        // of propagating through the render path.
        this.state.allSubmissions = this.readStored(
            'siswaSpecs_submissions',
            raw => this.coerceSubmissions(raw),
            () => [...SEED_DATA.laptopSubmissions]
        );

        this.state.qaData = this.readStored(
            'siswaSpecs_qa',
            raw => this.coerceQa(raw),
            () => [...SEED_DATA.qaDiscussions]
        );

        this.state.helpfulVotes = new Set(this.readStored(
            'siswaSpecs_helpful',
            raw => (Array.isArray(raw) ? raw.filter(v => typeof v === 'string').slice(0, 5000) : null),
            () => []
        ));

        this.state.compareList = this.readStored(
            'siswaSpecs_compare',
            raw => (Array.isArray(raw) ? raw.filter(v => typeof v === 'string') : null),
            () => []
        )
            // Drop ids that no longer exist in the current submission set
            .filter(id => this.state.allSubmissions.some(s => s.id === id))
            .slice(0, 3);
    },

    // Parse one key, hand it to a validator, fall back on any failure.
    readStored: function(key, validate, fallback) {
        let raw;
        try {
            raw = localStorage.getItem(key);
        } catch (e) {
            // Storage can throw outright when disabled or partitioned.
            return fallback();
        }
        if (!raw) return fallback();
        try {
            const parsed = JSON.parse(raw);
            const clean = validate(parsed);
            if (clean === null || clean === undefined) return fallback();
            return clean;
        } catch (e) {
            return fallback();
        }
    },

    // --- Schema coercion ------------------------------------------------
    // Strings are length-capped so a huge stored value cannot be used to
    // wedge the render path, and numbers are clamped to sane ranges so the
    // charts and scores cannot be skewed by absurd input.

    cleanStr: function(v, max) {
        if (typeof v !== 'string') return '';
        return this.sanitizeInput(v).slice(0, max);
    },

    cleanInt: function(v, min, max, fallback) {
        const n = parseInt(v, 10);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, n));
    },

    coerceSubmissions: function(raw) {
        if (!Array.isArray(raw)) return null;
        const out = raw.slice(0, 2000).map(s => {
            if (!s || typeof s !== 'object') return null;
            const model = this.cleanStr(s.laptopModel, 100);
            if (!model) return null; // a row with no model is unusable
            return {
                id: this.cleanStr(s.id, 64) || this.generateId(),
                name: this.cleanStr(s.name, 50) || 'Anonim',
                university: this.cleanStr(s.university, 100) || 'Tidak dinyatakan',
                course: this.cleanStr(s.course, 100),
                courseCategory: this.cleanStr(s.courseCategory, 40),
                laptopBrand: this.cleanStr(s.laptopBrand, 40),
                laptopModel: model,
                cpu: this.cleanStr(s.cpu, 100),
                gpu: s.gpu ? this.cleanStr(s.gpu, 100) : null,
                ramGb: this.cleanInt(s.ramGb, 1, 1024, 8),
                storageGb: this.cleanInt(s.storageGb, 1, 65536, 256),
                priceRm: this.cleanInt(s.priceRm, 0, 1000000, 0),
                rating: this.cleanInt(s.rating, 1, 5, 3),
                reviewText: this.cleanStr(s.reviewText, 500),
                helpfulCount: this.cleanInt(s.helpfulCount, 0, 1000000, 0),
                createdAt: this.cleanStr(s.createdAt, 40)
            };
        }).filter(Boolean);
        return out.length ? out : null;
    },

    coerceQa: function(raw) {
        if (!Array.isArray(raw)) return null;
        return raw.slice(0, 2000).map(q => {
            if (!q || typeof q !== 'object') return null;
            const title = this.cleanStr(q.questionTitle, 100);
            if (!title) return null;
            return {
                id: this.cleanStr(q.id, 64) || this.generateId(),
                questionTitle: title,
                questionBody: this.cleanStr(q.questionBody, 500),
                askedBy: this.cleanStr(q.askedBy, 50) || 'Anonim',
                courseTag: this.cleanStr(q.courseTag, 40),
                answers: Array.isArray(q.answers)
                    ? q.answers.slice(0, 500).map(a => (a && typeof a === 'object') ? {
                        id: this.cleanStr(a.id, 64) || this.generateId(),
                        answeredBy: this.cleanStr(a.answeredBy, 50) || 'Anonim',
                        answerBody: this.cleanStr(a.answerBody, 200),
                        createdAt: this.cleanStr(a.createdAt, 40)
                    } : null).filter(Boolean)
                    : [],
                createdAt: this.cleanStr(q.createdAt, 40)
            };
        }).filter(Boolean);
    },

    // setItem throws on quota exhaustion, and in Safari private mode it throws
    // for every write. An unguarded write would take down the whole handler
    // that called it, so failures are contained and surfaced to the user.
    saveToStorage: function() {
        const writes = [
            ['siswaSpecs_submissions', this.state.allSubmissions],
            ['siswaSpecs_qa', this.state.qaData],
            ['siswaSpecs_helpful', Array.from(this.state.helpfulVotes)],
            ['siswaSpecs_compare', this.state.compareList]
        ];
        try {
            writes.forEach(([key, value]) => {
                localStorage.setItem(key, JSON.stringify(value));
            });
            return true;
        } catch (e) {
            this.showToast('Storan penuh atau disekat. Perubahan tidak disimpan.');
            return false;
        }
    },

    // --- API layer -------------------------------------------------------
    //
    // Every response is pushed through the SAME coercion functions used for
    // localStorage. An API response is not more trustworthy than localStorage
    // was: it crosses a network, it can be stale, it can be a proxy error page
    // with a 200. Validate at the boundary, once.

    apiFetch: function(path, options) {
        // AbortController rather than relying on the browser's default timeout,
        // which can hang for a minute or more. A slow API must degrade to the
        // local copy quickly, not freeze the UI.
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

        return fetch(API_BASE + path, Object.assign({
            signal: controller.signal,
            headers: { 'Accept': 'application/json' }
        }, options || {}))
            .then(res => res.text().then(text => {
                let body = null;
                if (text) {
                    try {
                        body = JSON.parse(text);
                    } catch (e) {
                        // A non-JSON body on a 2xx means something in front of
                        // the API answered (proxy, captive portal). Treat as
                        // failure rather than feeding garbage into state.
                        body = null;
                    }
                }
                return { ok: res.ok, status: res.status, body: body };
            }))
            .finally(() => clearTimeout(timer));
    },

    refreshFromApi: function() {
        return Promise.all([
            this.apiFetch('/api/submissions'),
            this.apiFetch('/api/qa')
        ]).then(([subsRes, qaRes]) => {
            let changed = false;

            // Each endpoint is applied independently: if submissions load and
            // Q&A fails, the visitor still gets fresh submissions instead of
            // both silently falling back.
            if (subsRes.ok && Array.isArray(subsRes.body)) {
                const clean = this.coerceSubmissions(subsRes.body);
                if (clean && clean.length) {
                    this.state.allSubmissions = clean;
                    changed = true;
                }
            }

            if (qaRes.ok && Array.isArray(qaRes.body)) {
                const clean = this.coerceQa(qaRes.body);
                if (clean) {
                    this.state.qaData = clean;
                    changed = true;
                }
            }

            if (changed) {
                this.state.dataSource = 'api';
                // Drop compare selections whose ids no longer exist server-side.
                this.state.compareList = this.state.compareList
                    .filter(id => this.state.allSubmissions.some(s => s.id === id));
                this.renderAll();
            }
            return changed;
        }).catch(() => {
            // Offline, DNS failure, CSP block, API down: the already-rendered
            // local data stands. No error screen, no empty state.
            return false;
        });
    },

    // --- Teroka sub-panes: kedai + model ---------------------------------
    //
    // Both datasets are Shape B: plain JSON files in the repo, refreshed by a
    // daily cron outside the product. Reference data that changes once a day has
    // no business costing an API request, and this keeps the map working even if
    // the API is down.

    switchSubtab: function(name) {
        const panes = { reviews: 'pane-reviews', shops: 'pane-shops', models: 'pane-models' };
        Object.keys(panes).forEach(k => {
            const pane = document.getElementById(panes[k]);
            const btn = document.getElementById('subtab-' + k);
            const on = (k === name);
            if (pane) pane.classList.toggle('hidden', !on);
            if (btn) {
                btn.classList.toggle('active', on);
                btn.setAttribute('aria-selected', on ? 'true' : 'false');
            }
        });

        if (name === 'shops') this.loadShops();
        if (name === 'models') this.loadModels();
    },

    // Fetch a repo-local JSON file. Same defensive posture as the API layer: a
    // non-JSON body or a missing file must degrade to a readable message, never
    // an exception that halts rendering.
    loadJson: function(path) {
        return fetch(path, { headers: { 'Accept': 'application/json' } })
            .then(res => res.ok ? res.text() : Promise.reject(new Error('HTTP ' + res.status)))
            .then(text => JSON.parse(text));
    },

    loadShops: function() {
        if (this._shopsLoaded) { this.renderShops(); return; }

        this.loadJson('data/shops.json').then(data => {
            const rows = Array.isArray(data && data.shops) ? data.shops : [];
            // Coordinate sanity: a bad lat/lon silently throws the whole map to
            // the wrong continent, so reject anything outside Malaysia.
            this.state.shops = rows.filter(s =>
                typeof s.lat === 'number' && typeof s.lon === 'number' &&
                s.lat > 0.5 && s.lat < 7.6 && s.lon > 99.4 && s.lon < 119.6 &&
                typeof s.name === 'string' && s.name.length > 0);
            this._shopsLoaded = true;

            const attrib = document.getElementById('shop-attrib');
            if (attrib) attrib.textContent = (data && data.attribution) || '';

            // Populate the state filter from the data, not a hardcoded list, so
            // it can never drift from what is actually present.
            const sel = document.getElementById('shop-state');
            if (sel && sel.options.length <= 1) {
                const states = Array.from(new Set(this.state.shops.map(s => s.state).filter(Boolean))).sort();
                states.forEach(st => {
                    const o = document.createElement('option');
                    o.value = st;
                    o.textContent = st;
                    sel.appendChild(o);
                });
            }
            this.renderShops();
        }).catch(() => {
            const list = document.getElementById('shop-list');
            if (list) list.textContent = 'Senarai kedai tidak dapat dimuatkan. Cuba muat semula halaman.';
        });
    },

    filteredShops: function() {
        const q = (document.getElementById('shop-search') || {}).value || '';
        const st = (document.getElementById('shop-state') || {}).value || 'all';
        const needle = q.trim().toLowerCase();
        let rows = this.state.shops.slice();
        if (st !== 'all') rows = rows.filter(s => s.state === st);
        if (needle) {
            rows = rows.filter(s =>
                s.name.toLowerCase().includes(needle) ||
                (s.city || '').toLowerCase().includes(needle));
        }
        // If the visitor shared their location, nearest-first is the only sort
        // that makes sense for "kedai berdekatan".
        if (this.state.userPos) {
            const p = this.state.userPos;
            rows.forEach(s => { s._km = this.distanceKm(p.lat, p.lon, s.lat, s.lon); });
            rows.sort((a, b) => a._km - b._km);
        }
        return rows;
    },

    distanceKm: function(aLat, aLon, bLat, bLon) {
        const R = 6371;
        const dLat = (bLat - aLat) * Math.PI / 180;
        const dLon = (bLon - aLon) * Math.PI / 180;
        const l1 = aLat * Math.PI / 180, l2 = bLat * Math.PI / 180;
        const h = Math.sin(dLat / 2) ** 2 +
                  Math.cos(l1) * Math.cos(l2) * Math.sin(dLon / 2) ** 2;
        return 2 * R * Math.asin(Math.sqrt(h));
    },

    renderShops: function() {
        const rows = this.filteredShops();
        const list = document.getElementById('shop-list');
        if (!list) return;

        if (!rows.length) {
            list.textContent = '';
            const p = document.createElement('p');
            p.className = 'muted-note';
            p.textContent = 'Tiada kedai sepadan. Cuba kata kunci lain atau pilih Semua Negeri.';
            list.appendChild(p);
        } else {
            // Built with DOM methods, not innerHTML: shop names come from OSM,
            // which anyone can edit. textContent cannot execute markup.
            list.textContent = '';
            rows.slice(0, 60).forEach(s => {
                const card = document.createElement('button');
                card.className = 'shop-card';
                card.setAttribute('data-act', 'shop-focus');
                card.setAttribute('data-id', s.id);
                card.type = 'button';

                const h = document.createElement('span');
                h.className = 'shop-name';
                h.textContent = s.name;
                card.appendChild(h);

                const meta = document.createElement('span');
                meta.className = 'shop-meta';
                const bits = [s.city, s.state].filter(Boolean).join(', ');
                meta.textContent = s._km !== undefined
                    ? `${bits} · ${s._km.toFixed(1)} km` : bits;
                card.appendChild(meta);

                if (s.note || s.hours || s.phone) {
                    const extra = document.createElement('span');
                    extra.className = 'shop-extra';
                    extra.textContent = s.note || s.hours || s.phone;
                    card.appendChild(extra);
                }
                if (s.source === 'curated') {
                    const b = document.createElement('span');
                    b.className = 'badge badge-trusted';
                    b.textContent = 'Disemak';
                    card.appendChild(b);
                }
                list.appendChild(card);
            });
        }
        // Say out loud how many are shown vs how many matched. The list caps at
        // 60 for render cost, which was previously invisible: a user filtering
        // 84 shops saw 60 cards and no indication the rest existed.
        const counter = document.getElementById('shop-count');
        if (counter) {
            const shown = Math.min(rows.length, 60);
            counter.textContent = !rows.length
                ? ''
                : (rows.length > shown
                    ? `Menunjukkan ${shown} daripada ${rows.length} kedai. Skrol senarai untuk lihat lagi.`
                    : `${rows.length} kedai dijumpai.`);
        }
        this.renderShopMap(rows);
    },

    renderShopMap: function(rows) {
        const el = document.getElementById('shop-map');
        // Leaflet is vendored locally, but guard anyway: if the file failed to
        // load the text list must still work rather than throwing here.
        if (!el || typeof L === 'undefined') return;

        if (!this._map) {
            this._map = L.map(el, { scrollWheelZoom: false })
                .setView([4.6, 108.0], 6);
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 18,
                attribution: '&copy; OpenStreetMap contributors'
            }).addTo(this._map);
            this._markers = L.layerGroup().addTo(this._map);
        }

        this._markers.clearLayers();
        const pts = [];
        rows.slice(0, 200).forEach(s => {
            const m = L.marker([s.lat, s.lon]).addTo(this._markers);
            // bindPopup takes a string; build it escaped since OSM names are
            // third-party text.
            m.bindPopup(`<strong>${this.sanitizeInput(s.name)}</strong><br>` +
                        `${this.sanitizeInput([s.city, s.state].filter(Boolean).join(', '))}`);
            this._shopMarkers = this._shopMarkers || {};
            this._shopMarkers[s.id] = m;
            pts.push([s.lat, s.lon]);
        });

        this.fitShopMap(pts);
    },

    // Leaflet cannot measure a container inside a display:none ancestor. Fitting
    // then is not a no-op, it is worse: getBoundsZoom against a 0x0 viewport
    // returns a huge zoom, so `maxZoom` becomes the value applied instead of a
    // cap. The map lands on the correct centre at zoom 13 — which for a dataset
    // spanning the peninsula and Borneo is open sea, markers all off-screen.
    // So: only fit once the container really has a size, and re-fit after the
    // pane is revealed. invalidateSize alone fixes the size, never the view.
    fitShopMap: function(pts, attempt) {
        if (!this._map) return;
        if (pts && pts.length) this._pendingFit = pts;
        const fit = this._pendingFit;
        if (!fit || !fit.length) return;

        const el = this._map.getContainer();
        this._map.invalidateSize();

        if (!el.clientWidth || !el.clientHeight) {
            // Pane still hidden. Retry on a short bounded schedule rather than
            // fitting blind; give up after ~2s so this cannot spin forever.
            const n = (attempt || 0) + 1;
            if (n <= 20) setTimeout(() => this.fitShopMap(null, n), 100);
            return;
        }

        this._map.fitBounds(fit, { padding: [30, 30], maxZoom: 13 });
        this._pendingFit = null;
    },

    focusShop: function(id) {
        const s = this.state.shops.find(x => x.id === id);
        if (!s || !this._map) return;
        this._map.setView([s.lat, s.lon], 15);
        const m = this._shopMarkers && this._shopMarkers[id];
        if (m) m.openPopup();
    },

    locateMe: function() {
        if (!navigator.geolocation) {
            this.showToast('Peranti anda tidak menyokong lokasi.');
            return;
        }
        this.showToast('Mendapatkan lokasi anda...');
        navigator.geolocation.getCurrentPosition(pos => {
            this.state.userPos = { lat: pos.coords.latitude, lon: pos.coords.longitude };
            this.showToast('Kedai disusun ikut yang terdekat.');
            this.renderShops();
        }, () => {
            // Denied or unavailable. The list still works unsorted, so this is
            // informational rather than an error state.
            this.showToast('Tidak dapat lokasi. Senarai kekal ikut nama.');
        }, { timeout: 10000, maximumAge: 300000 });
    },

    loadModels: function() {
        if (this._modelsLoaded) { this.renderModels(); return; }

        this.loadJson('data/models.json').then(data => {
            const rows = Array.isArray(data && data.models) ? data.models : [];
            this.state.models = rows.filter(m =>
                m && typeof m.name === 'string' && m.name.length > 0);
            this._modelsLoaded = true;
            // Say where the data came from and admit what is missing. The
            // affiliate dashboard exposes price and commission read-only but
            // NOT a product URL, so no card can link out. Stating that beats
            // leaving a user hunting for a button that was never there.
            const attrib = document.getElementById('model-attrib');
            if (attrib) {
                const parts = [];
                if (data && data.generated_at) {
                    parts.push(`Harga dikemas kini ${String(data.generated_at).slice(0, 10)}.`);
                }
                if (data && data.source) parts.push(`Sumber: ${data.source}.`);
                parts.push('Harga di Shopee boleh berubah.');
                if (data && data.has_product_links === false) {
                    parts.push('Link terus ke produk belum tersedia, cari nama model di Shopee.');
                }
                attrib.textContent = parts.join(' ');
            }
            this.renderModels();
        }).catch(() => {
            const grid = document.getElementById('model-grid');
            if (grid) grid.textContent = 'Senarai model tidak dapat dimuatkan. Cuba muat semula halaman.';
        });
    },

    renderModels: function() {
        const grid = document.getElementById('model-grid');
        if (!grid) return;
        const q = ((document.getElementById('model-search') || {}).value || '').trim().toLowerCase();
        const sort = (document.getElementById('model-sort') || {}).value || 'price-asc';

        let rows = this.state.models.slice();
        if (q) rows = rows.filter(m => m.name.toLowerCase().includes(q));
        rows.sort((a, b) => {
            if (sort === 'name') return a.name.localeCompare(b.name);
            const pa = a.priceRm === null || a.priceRm === undefined ? Infinity : a.priceRm;
            const pb = b.priceRm === null || b.priceRm === undefined ? Infinity : b.priceRm;
            return sort === 'price-desc' ? pb - pa : pa - pb;
        });

        grid.textContent = '';
        if (!rows.length) {
            const p = document.createElement('p');
            p.className = 'muted-note';
            p.textContent = this.state.models.length
                ? 'Tiada model sepadan dengan carian anda.'
                : 'Senarai model belum tersedia.';
            grid.appendChild(p);
            return;
        }

        rows.slice(0, 60).forEach(m => {
            const card = document.createElement('div');
            card.className = 'model-card';

            const h = document.createElement('h3');
            h.textContent = m.name;
            card.appendChild(h);

            const price = document.createElement('p');
            price.className = 'model-price';
            price.textContent = (m.priceRm === null || m.priceRm === undefined)
                ? 'Harga tidak tersedia' : this.formatPrice(m.priceRm);
            card.appendChild(price);

            if (m.specNote) {
                const sp = document.createElement('p');
                sp.className = 'model-spec';
                sp.textContent = m.specNote;
                card.appendChild(sp);
            }

            if (m.url) {
                const a = document.createElement('a');
                a.className = 'btn-secondary';
                a.href = m.url;
                a.target = '_blank';
                // noopener is required with target=_blank: without it the opened
                // page can reach back through window.opener.
                a.rel = 'noopener noreferrer nofollow sponsored';
                a.textContent = 'Lihat di Shopee';
                card.appendChild(a);
            }
            grid.appendChild(card);
        });
    },

    // --- Navigation ---
    switchTab: function(tabName) {
        // Hide all views
        document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
        document.querySelectorAll('.nav-tab').forEach(el => el.classList.remove('active'));
        
        // Show selected view
        document.getElementById(`view-${tabName}`).classList.remove('hidden');
        document.getElementById(`tab-${tabName}`).classList.add('active');
        
        this.state.activeTab = tabName;
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // Close mobile menu if open
        const navTabs = document.getElementById('nav-tabs');
        if (navTabs.classList.contains('show')) {
            navTabs.classList.remove('show');
        }

        // Specific tab renders
        if (tabName === 'explore') this.renderExploreView();
        if (tabName === 'compare') this.renderCompareView();
        if (tabName === 'leaderboard') this.renderLeaderboard();
        if (tabName === 'dashboard') this.renderDashboard();
    },

    toggleMenu: function() {
        document.getElementById('nav-tabs').classList.toggle('show');
    },

    // --- Utility ---
    sanitizeInput: function(str) {
        if (!str) return '';
        return str.replace(/[&<>"']/g, function(m) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[m];
        }).trim();
    },

    formatPrice: function(rm) {
        return 'RM ' + parseInt(rm).toLocaleString('en-MY');
    },

    renderStars: function(rating) {
        const fullStars = '★'.repeat(rating);
        const emptyStars = '☆'.repeat(5 - rating);
        return `<span style="color:var(--gold)">${fullStars}</span><span style="color:var(--text-secondary)">${emptyStars}</span>`;
    },

    generateId: function() {
        return 'id-' + Math.random().toString(36).substr(2, 9);
    },

    // Escape a value for safe use inside a double-quoted HTML attribute.
    // sanitizeInput() alone is not enough here: it leaves the raw value
    // usable for attribute breakout when interpolated into markup.
    escapeAttr: function(str) {
        if (str === null || str === undefined) return '';
        return String(str).replace(/[&<>"']/g, function(m) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            }[m];
        });
    },

    showToast: function(message) {
        const toast = document.getElementById('toast');
        if (!toast) return;

        // Clear the timer from a previous toast. Without this, two toasts within
        // 3s share one timeout and the second disappears early.
        if (this._toastTimer) clearTimeout(this._toastTimer);

        // Blank the live region before writing the new text. Assigning the SAME
        // string twice is not a DOM mutation, so a screen reader announces
        // nothing the second time -- and the repeated case is the one that
        // matters most here ("Tiada sambungan" on retry after retry).
        toast.textContent = '';
        toast.textContent = message;
        toast.classList.add('show');
        this._toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
    },

    _toastTimer: null,

    // --- Dashboard ---
    renderDashboard: function() {
        const reviewsCount = this.state.allSubmissions.length;
        const unis = new Set(this.state.allSubmissions.map(s => s.university)).size;
        const avgRating = (this.state.allSubmissions.reduce((acc, s) => acc + s.rating, 0) / reviewsCount || 0).toFixed(1);

        document.getElementById('stat-reviews').textContent = reviewsCount;
        document.getElementById('stat-universities').textContent = unis;
        document.getElementById('stat-rating').textContent = avgRating;

        // Render Survival Tips
        const tipsContainer = document.getElementById('tips-container');
        tipsContainer.innerHTML = '';
        SEED_DATA.survivalTips.forEach(tip => {
            const div = document.createElement('div');
            div.className = 'tip-card';
            div.innerHTML = `<h4><span>${tip.icon}</span> ${this.sanitizeInput(tip.title)}</h4><p>${this.sanitizeInput(tip.content)}</p>`;
            tipsContainer.appendChild(div);
        });

        this.renderAnalytics();
    },

    renderAnalytics: function() {
        const container = document.getElementById('analytics-container');
        container.innerHTML = '';

        const subs = this.state.allSubmissions;
        const total = subs.length;

        // RAM Distribution
        const ramCounts = { '8GB': 0, '16GB': 0, '32GB+': 0 };
        subs.forEach(s => {
            if (s.ramGb <= 8) ramCounts['8GB']++;
            else if (s.ramGb <= 16) ramCounts['16GB']++;
            else ramCounts['32GB+']++;
        });

        // Budget Distribution
        const budgetCounts = {
            'Bawah RM3000': 0,
            'RM3000 - RM4499': 0,
            'RM4500 - RM5999': 0,
            'RM6000+': 0
        };
        subs.forEach(s => {
            if (s.priceRm < 3000) budgetCounts['Bawah RM3000']++;
            else if (s.priceRm < 4500) budgetCounts['RM3000 - RM4499']++;
            else if (s.priceRm < 6000) budgetCounts['RM4500 - RM5999']++;
            else budgetCounts['RM6000+']++;
        });

        // Brand Distribution (top 5 only, keeps the chart readable)
        const brandTally = {};
        subs.forEach(s => {
            brandTally[s.laptopBrand] = (brandTally[s.laptopBrand] || 0) + 1;
        });
        const brandCounts = Object.fromEntries(
            Object.entries(brandTally).sort((a, b) => b[1] - a[1]).slice(0, 5)
        );

        // Discrete GPU adoption
        const gpuCounts = { 'Ada GPU diskrit': 0, 'Integrated sahaja': 0 };
        subs.forEach(s => {
            if (s.gpu) gpuCounts['Ada GPU diskrit']++;
            else gpuCounts['Integrated sahaja']++;
        });

        [
            { title: 'RAM Pilihan Graduan', data: ramCounts },
            { title: 'Julat Harga Dibeli', data: budgetCounts },
            { title: 'Jenama Paling Popular', data: brandCounts },
            { title: 'Penggunaan GPU Diskrit', data: gpuCounts }
        ].forEach(chart => {
            container.innerHTML += this.renderBarChart(chart.title, chart.data, total);
        });
    },

    renderBarChart: function(title, counts, total) {
        let html = `<div class="chart-container"><h3>${this.sanitizeInput(title)}</h3><div class="mt-3">`;
        for (const [label, count] of Object.entries(counts)) {
            const pct = total ? Math.round((count / total) * 100) : 0;
            html += `
                <div class="chart-row">
                    <div class="chart-label">${this.sanitizeInput(label)}</div>
                    <div class="chart-bar-wrap">
                        <div class="chart-bar" style="width: ${pct}%"></div>
                    </div>
                    <div class="chart-val">${pct}%</div>
                </div>`;
        }
        html += `</div></div>`;
        return html;
    },

    // --- Explore ---
    handleSearch: function() { this.renderExploreView(); },
    handleFilter: function() { 
        document.getElementById('budget-display').textContent = 'RM' + document.getElementById('filter-budget').value;
        this.renderExploreView(); 
    },
    handleSort: function() { this.renderExploreView(); },

    renderExploreView: function() {
        const search = document.getElementById('search-input').value.toLowerCase();
        const category = document.getElementById('filter-category').value;
        const brand = document.getElementById('filter-brand').value;
        const budget = parseInt(document.getElementById('filter-budget').value);
        const sort = document.getElementById('sort-select').value;

        let filtered = this.state.allSubmissions.filter(s => {
            const matchSearch = s.laptopModel.toLowerCase().includes(search) || s.laptopBrand.toLowerCase().includes(search) || s.course.toLowerCase().includes(search);
            const matchCat = category === 'all' || s.courseCategory === category;
            const matchBrand = brand === 'all' || s.laptopBrand === brand;
            const matchBudget = s.priceRm <= budget;
            return matchSearch && matchCat && matchBrand && matchBudget;
        });

        if (sort === 'helpful') filtered.sort((a, b) => b.helpfulCount - a.helpfulCount);
        if (sort === 'newest') filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        if (sort === 'rating') filtered.sort((a, b) => b.rating - a.rating);
        if (sort === 'price-asc') filtered.sort((a, b) => a.priceRm - b.priceRm);
        if (sort === 'price-desc') filtered.sort((a, b) => b.priceRm - a.priceRm);

        const grid = document.getElementById('explore-grid');
        grid.innerHTML = '';
        
        if (filtered.length === 0) {
            grid.innerHTML = '<p class="full-width text-center">Tiada laptop dijumpai untuk carian/tapisan ini.</p>';
            return;
        }

        filtered.forEach(s => {
            const isVoted = this.state.helpfulVotes.has(s.id);
            const isCompared = this.state.compareList.includes(s.id);
            const badgeTop = this.getBadges(s.name);
            
            const div = document.createElement('div');
            div.className = 'laptop-card';
            div.innerHTML = `
                <div class="card-header">
                    <span class="brand-badge">${this.sanitizeInput(s.laptopBrand)}</span>
                    <span class="card-price">${this.formatPrice(s.priceRm)}</span>
                </div>
                <h3 class="laptop-model">${this.sanitizeInput(s.laptopModel)}</h3>
                <div class="card-stars">${this.renderStars(s.rating)}</div>
                
                <ul class="specs-list">
                    <li><strong>CPU:</strong> ${this.sanitizeInput(s.cpu)}</li>
                    <li><strong>GPU:</strong> ${s.gpu ? this.sanitizeInput(s.gpu) : 'Integrated'}</li>
                    <li><strong>RAM:</strong> ${s.ramGb}GB | <strong>Storan:</strong> ${s.storageGb}GB</li>
                </ul>
                
                <p class="card-review">"${this.sanitizeInput(s.reviewText)}"</p>
                
                <div class="card-user">
                    <div class="avatar">${s.name.charAt(0)}</div>
                    <div class="user-info">
                        <h5>${this.sanitizeInput(s.name)} ${badgeTop}</h5>
                        <p>${this.sanitizeInput(s.university)} • ${this.sanitizeInput(s.course)}</p>
                    </div>
                </div>
                
                <div class="card-actions">
                    <button class="btn-helpful ${isVoted ? 'voted' : ''}" data-act="vote" data-id="${this.escapeAttr(s.id)}">
                        👍 Helpful <span id="help-count-${this.escapeAttr(s.id)}">${s.helpfulCount}</span>
                    </button>
                    <label class="compare-check">
                        <input type="checkbox" data-act="compare" data-id="${this.escapeAttr(s.id)}" ${isCompared ? 'checked' : ''}> Bandingkan
                    </label>
                </div>
            `;
            grid.appendChild(div);
        });
    },

    getBadges: function(name) {
        const userSubs = this.state.allSubmissions.filter(s => s.name === name);
        const totalHelpful = userSubs.reduce((acc, s) => acc + s.helpfulCount, 0);
        let badges = '';
        if (userSubs.length >= 5) badges += '<span class="badge">🌟 Top Contributor</span>';
        if (totalHelpful >= 10) badges += '<span class="badge badge-trusted">💎 Trusted</span>';
        return badges;
    },

    // Toggle: a second click withdraws the vote instead of being a no-op.
    handleHelpfulVote: function(id) {
        const sub = this.state.allSubmissions.find(s => s.id === id);
        if (!sub) return;

        const hadVoted = this.state.helpfulVotes.has(id);

        // The API only increments; there is no un-vote endpoint and adding one
        // would need per-visitor identity, which this site deliberately does not
        // have. So un-voting stays local: the visitor's own toggle is honoured
        // in their browser, and the server count only ever goes up. Stated
        // plainly because it means the displayed count can drift below the
        // server's after an un-vote, and that is an accepted trade rather than
        // an oversight.
        const applyLocal = () => {
            if (hadVoted) {
                sub.helpfulCount = Math.max(0, sub.helpfulCount - 1);
                this.state.helpfulVotes.delete(id);
            } else {
                sub.helpfulCount++;
                this.state.helpfulVotes.add(id);
            }
            this.saveToStorage();

            const btn = document.querySelector(`.btn-helpful[data-id="${this.escapeAttr(id)}"]`);
            if (btn) btn.classList.toggle('voted', !hadVoted);
            const countEl = document.getElementById(`help-count-${id}`);
            if (countEl) countEl.textContent = sub.helpfulCount;
        };

        if (hadVoted) {
            applyLocal();
            return;
        }

        // Optimistic is correct here, unlike the form submits: a lost vote costs
        // nothing and blocking the UI on a network round-trip for a +1 would
        // feel broken. On failure the optimistic change is rolled back.
        applyLocal();

        this.apiFetch(`/api/submissions/${encodeURIComponent(id)}/helpful`, {
            method: 'POST',
            headers: { 'Accept': 'application/json' }
        }).then(res => {
            if (res.ok) {
                // Trust the server's count over the local guess.
                if (res.body && typeof res.body.helpfulCount === 'number') {
                    sub.helpfulCount = res.body.helpfulCount;
                    const countEl = document.getElementById(`help-count-${id}`);
                    if (countEl) countEl.textContent = sub.helpfulCount;
                    this.saveToStorage();
                }
                return;
            }
            // Roll back.
            sub.helpfulCount = Math.max(0, sub.helpfulCount - 1);
            this.state.helpfulVotes.delete(id);
            this.saveToStorage();
            const btn = document.querySelector(`.btn-helpful[data-id="${this.escapeAttr(id)}"]`);
            if (btn) btn.classList.remove('voted');
            const countEl = document.getElementById(`help-count-${id}`);
            if (countEl) countEl.textContent = sub.helpfulCount;
            if (res.status === 429) this.showToast('Terlalu banyak undian. Tunggu sebentar.');
        }).catch(() => {
            // Offline: keep the local vote. It is harmless and the visitor's
            // intent is preserved for their own session.
        });
    },

    // --- Compare ---
    toggleCompare: function(id, isChecked) {
        if (isChecked) {
            if (this.state.compareList.includes(id)) return;
            if (this.state.compareList.length >= 3) {
                this.showToast('Maksimum 3 laptop sahaja untuk perbandingan.');
                // uncheck
                setTimeout(() => this.renderExploreView(), 100);
                return;
            }
            this.state.compareList.push(id);
            this.showToast('Ditambah ke ruang perbandingan.');
        } else {
            this.state.compareList = this.state.compareList.filter(item => item !== id);
        }
        this.saveToStorage();
    },

    renderCompareView: function() {
        const slots = document.getElementById('compare-slots');
        const table = document.getElementById('compare-table');
        const thead = document.getElementById('compare-thead');
        const tbody = document.getElementById('compare-tbody');
        
        slots.innerHTML = '';
        
        if (this.state.compareList.length === 0) {
            slots.innerHTML = '<p class="text-center full-width">Sila pilih sekurang-kurangnya 1 laptop dari tab Teroka untuk dibandingkan.</p>';
            table.classList.add('hidden');
            return;
        }
        
        table.classList.remove('hidden');
        
        // Render slots
        const laptopsToCompare = this.state.compareList.map(id => this.state.allSubmissions.find(s => s.id === id)).filter(Boolean);
        
        let theadHtml = '<th>Spesifikasi</th>';
        
        laptopsToCompare.forEach(laptop => {
            slots.innerHTML += `
                <div class="compare-slot">
                    <button class="btn-remove-compare" data-act="uncompare" data-id="${this.escapeAttr(laptop.id)}">×</button>
                    <strong>${this.sanitizeInput(laptop.laptopBrand)}</strong>
                    <span>${this.sanitizeInput(laptop.laptopModel)}</span>
                    <span class="card-price">${this.formatPrice(laptop.priceRm)}</span>
                </div>
            `;
            theadHtml += `<th>${this.sanitizeInput(laptop.laptopModel)}</th>`;
        });
        thead.innerHTML = theadHtml;
        
        // Render Table Rows
        const rows = [
            { label: 'CPU', key: 'cpu' },
            { label: 'GPU', key: 'gpu', format: val => val ? val : 'Integrated' },
            { label: 'RAM', key: 'ramGb', format: val => val + ' GB' },
            { label: 'Storan', key: 'storageGb', format: val => val + ' GB' },
            { label: 'Harga', key: 'priceRm', format: val => this.formatPrice(val) },
            { label: 'Rating Alumni', key: 'rating', format: val => this.renderStars(val) }
        ];
        
        let tbodyHtml = '';
        rows.forEach(row => {
            tbodyHtml += `<tr><td><strong>${row.label}</strong></td>`;
            laptopsToCompare.forEach(laptop => {
                let val = laptop[row.key];
                let displayVal = row.format ? row.format(val) : this.sanitizeInput(val);
                tbodyHtml += `<td>${displayVal}</td>`;
            });
            tbodyHtml += `</tr>`;
        });
        tbody.innerHTML = tbodyHtml;
    },

    // --- Share Form ---
    handleUniversityChange: function(selectElement) {
        const customInput = document.getElementById('share-university-custom');
        if (selectElement.value === 'Lain-lain') {
            customInput.classList.remove('hidden');
            customInput.setAttribute('required', 'true');
        } else {
            customInput.classList.add('hidden');
            customInput.removeAttribute('required');
            customInput.value = '';
        }
    },

    initShareForm: function() {
        const ratingInput = document.getElementById('share-rating-input');
        const stars = ratingInput.querySelectorAll('.star');
        const hiddenRating = document.getElementById('share-rating');
        
        stars.forEach(star => {
            star.addEventListener('click', (e) => {
                const val = parseInt(e.target.getAttribute('data-val'));
                hiddenRating.value = val;
                stars.forEach(s => {
                    if (parseInt(s.getAttribute('data-val')) <= val) {
                        s.classList.add('active');
                    } else {
                        s.classList.remove('active');
                    }
                });
            });
        });
    },

    updateCharCount: function(textarea) {
        const count = textarea.value.length;
        document.getElementById('char-count').textContent = `${count}/500 aksara`;
    },

    handleFormSubmit: function(e) {
        e.preventDefault();
        const rating = document.getElementById('share-rating').value;
        if (rating === '0') {
            alert('Sila berikan rating bintang!');
            return;
        }

        let selectedUniversity = document.getElementById('share-university').value;
        if (selectedUniversity === 'Lain-lain') {
            selectedUniversity = this.sanitizeInput(document.getElementById('share-university-custom').value);
        }

        const newSub = {
            id: this.generateId(),
            name: this.sanitizeInput(document.getElementById('share-name').value),
            university: selectedUniversity,
            course: this.sanitizeInput(document.getElementById('share-course').value),
            courseCategory: document.getElementById('share-category').value,
            laptopBrand: document.getElementById('share-brand').value,
            laptopModel: this.sanitizeInput(document.getElementById('share-model').value),
            cpu: this.sanitizeInput(document.getElementById('share-cpu').value),
            gpu: this.sanitizeInput(document.getElementById('share-gpu').value) || null,
            ramGb: parseInt(document.getElementById('share-ram').value),
            storageGb: parseInt(document.getElementById('share-storage').value),
            priceRm: parseInt(document.getElementById('share-price').value),
            rating: parseInt(rating),
            reviewText: this.sanitizeInput(document.getElementById('share-review').value),
            helpfulCount: 0,
            createdAt: new Date().toISOString()
        };

        // Write to the API FIRST, and only touch local state once the server
        // confirms. The reverse order (optimistic insert, then POST) would show
        // the visitor their submission on screen while it silently failed to
        // persist -- it would vanish on the next reload with no explanation.
        const submitBtn = e.target.querySelector('button[type="submit"]');
        const originalLabel = submitBtn ? submitBtn.textContent : '';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Menghantar...';
        }

        const restoreButton = () => {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalLabel;
            }
        };

        const payload = {
            name: newSub.name,
            university: newSub.university,
            course: newSub.course,
            courseCategory: newSub.courseCategory,
            laptopBrand: newSub.laptopBrand,
            laptopModel: newSub.laptopModel,
            cpu: newSub.cpu,
            gpu: newSub.gpu,
            ramGb: newSub.ramGb,
            storageGb: newSub.storageGb,
            priceRm: newSub.priceRm,
            rating: newSub.rating,
            reviewText: newSub.reviewText,
            website: this.honeypotValue(e.target)
        };

        this.apiFetch('/api/submissions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify(payload)
        }).then(res => {
            restoreButton();

            if (!res.ok) {
                this.showToast(this.writeErrorMessage(res));
                return;
            }

            // Adopt the server's id so a later helpful-vote targets the real row.
            if (res.body && typeof res.body.id === 'string') {
                newSub.id = res.body.id;
            }
            this.state.allSubmissions.unshift(newSub);
            this.saveToStorage();
            this.showToast('Spesifikasi anda berjaya dikongsi!');

            e.target.reset();
            document.getElementById('share-rating').value = 0;
            document.querySelectorAll('.star').forEach(s => s.classList.remove('active'));
            document.getElementById('char-count').textContent = `0/500 aksara`;

            this.renderAll();
            setTimeout(() => this.switchTab('explore'), 1000);
        }).catch(() => {
            restoreButton();
            this.showToast('Tiada sambungan. Spesifikasi anda tidak dihantar, sila cuba lagi.');
        });
    },

    // One place that turns a failed write into something a human can act on.
    // A bare "error" toast tells the visitor nothing about whether to retry or
    // fix their input.
    writeErrorMessage: function(res) {
        if (res.status === 429) {
            return 'Terlalu banyak hantaran. Tunggu seminit sebelum cuba lagi.';
        }
        if (res.status === 422 || res.status === 400) {
            return 'Ada maklumat yang tidak sah. Sila periksa borang anda.';
        }
        if (res.status === 404) {
            return 'Item ini sudah tiada.';
        }
        if (res.status >= 500) {
            return 'Pelayan bermasalah. Sila cuba lagi sebentar nanti.';
        }
        return 'Gagal menghantar. Sila cuba lagi.';
    },

    // --- Leaderboard ---
    renderLeaderboard: function() {
        const uniStats = {};
        
        this.state.allSubmissions.forEach(s => {
            if (!uniStats[s.university]) {
                uniStats[s.university] = { count: 0, helpful: 0, ratingSum: 0 };
            }
            uniStats[s.university].count++;
            uniStats[s.university].helpful += s.helpfulCount;
            uniStats[s.university].ratingSum += s.rating;
        });

        const ranking = Object.keys(uniStats).map(name => {
            const stats = uniStats[name];
            const avg = stats.ratingSum / stats.count;
            const score = (stats.count * 3) + (stats.helpful * 2) + (avg * 10);
            return { name, count: stats.count, helpful: stats.helpful, avg: avg.toFixed(1), score: score };
        }).sort((a, b) => b.score - a.score);

        // Render Podium
        const podium = document.getElementById('podium');
        podium.innerHTML = '';
        
        if (ranking.length >= 3) {
            // order: 2, 1, 3 for visual layout
            const places = [
                { data: ranking[1], class: 'silver', icon: '🥈' },
                { data: ranking[0], class: 'gold', icon: '🥇' },
                { data: ranking[2], class: 'bronze', icon: '🥉' }
            ];
            
            places.forEach(p => {
                podium.innerHTML += `
                    <div class="podium-bar ${p.class}">
                        <div class="trophy">${p.icon}</div>
                        <div class="podium-uni"><a class="uni-link" role="button" tabindex="0" data-uni="${this.escapeAttr(p.data.name)}">${this.sanitizeInput(p.data.name)}</a></div>
                        <div class="podium-score">${Math.round(p.data.score)}</div>
                    </div>
                `;
            });
        }

        // Render Table
        const tbody = document.getElementById('ranking-tbody');
        tbody.innerHTML = '';
        ranking.forEach((r, idx) => {
            tbody.innerHTML += `
                <tr>
                    <td>#${idx + 1}</td>
                    <td><a class="uni-link" role="button" tabindex="0" data-uni="${this.escapeAttr(r.name)}">${this.sanitizeInput(r.name)}</a></td>
                    <td>${r.count}</td>
                    <td>${r.helpful}</td>
                    <td>⭐ ${r.avg}</td>
                    <td><strong>${Math.round(r.score)}</strong></td>
                </tr>
            `;
        });
    },

    openUniModal: function(uniName) {
        document.getElementById('modal-uni-name').textContent = uniName;
        const body = document.getElementById('modal-body');
        
        const subs = this.state.allSubmissions.filter(s => s.university === uniName);
        let html = `<h4>Senarai Sumbangan (${subs.length})</h4><ul class="modal-sub-list">`;

        subs.forEach(s => {
            html += `<li class="modal-sub-item">
                <strong>${this.sanitizeInput(s.laptopBrand)} ${this.sanitizeInput(s.laptopModel)}</strong><br>
                <small>${this.sanitizeInput(s.course)} — oleh ${this.sanitizeInput(s.name)}</small>
            </li>`;
        });
        html += '</ul>';
        
        body.innerHTML = html;
        // Remember who opened the dialog so focus can go back there on close,
        // otherwise a keyboard user is dumped at the top of the document.
        this._modalReturnFocus = document.activeElement;
        document.getElementById('uni-modal').classList.remove('hidden');
        const closeBtn = document.querySelector('#uni-modal .close-modal');
        if (closeBtn) closeBtn.focus();
    },

    closeModal: function() {
        document.getElementById('uni-modal').classList.add('hidden');
        const back = this._modalReturnFocus;
        this._modalReturnFocus = null;
        if (back && typeof back.focus === 'function' && document.contains(back)) {
            back.focus();
        }
    },

    // --- Quick Match ---
    qmSelectCategory: function(cat) {
        this.state.qmData.category = cat;
        this.qmNextStep();
    },
    qmUpdateBudget: function(val) {
        document.getElementById('qm-budget-val').textContent = 'RM' + val;
        this.state.qmData.budget = parseInt(val);
    },
    qmSelectPriority: function(prio) {
        this.state.qmData.priority = prio;
        this.calculateQuickMatch();
    },
    qmNextStep: function() {
        if (this.state.quickMatchStep < 3) {
            document.getElementById(`qm-step-${this.state.quickMatchStep}`).classList.add('hidden');
            this.state.quickMatchStep++;
            document.getElementById(`qm-step-${this.state.quickMatchStep}`).classList.remove('hidden');
            this.updateQmIndicator();
        }
    },
    qmPrevStep: function() {
        if (this.state.quickMatchStep > 1) {
            document.getElementById(`qm-step-${this.state.quickMatchStep}`).classList.add('hidden');
            this.state.quickMatchStep--;
            document.getElementById(`qm-step-${this.state.quickMatchStep}`).classList.remove('hidden');
            this.updateQmIndicator();
        }
    },
    updateQmIndicator: function() {
        for(let i=1; i<=3; i++) {
            const ind = document.getElementById(`step-${i}-ind`);
            if (i <= this.state.quickMatchStep) ind.classList.add('active');
            else ind.classList.remove('active');
        }
    },
    qmReset: function() {
        document.getElementById('qm-results').classList.add('hidden');
        document.getElementById(`qm-step-${this.state.quickMatchStep}`).classList.add('hidden');
        this.state.quickMatchStep = 1;
        document.getElementById('qm-step-1').classList.remove('hidden');
        this.updateQmIndicator();
    },
    calculateQuickMatch: function() {
        const { category, budget, priority } = this.state.qmData;
        const reqs = SEED_DATA.courseRequirements[category] || { minRamGb: 8, needsDiscreteGpu: false };
        
        const minStorage = reqs.minStorageGb || 256;

        let scored = this.state.allSubmissions.map(s => {
            let score = 50; // base
            if (s.courseCategory === category) score += 20;
            if (s.priceRm <= budget) score += 10;
            if (s.ramGb >= reqs.minRamGb) score += 10;
            else score -= 20;
            if (s.storageGb >= minStorage) score += 10;
            else score -= 10;
            if (reqs.needsDiscreteGpu && s.gpu) score += 10;

            if (priority === 'lightweight' && (!s.gpu || s.priceRm < budget)) score += 5;
            if (priority === 'performance' && s.gpu) score += 10;

            score = Math.min(100, Math.max(0, score));
            return { ...s, compatibilityScore: score };
        });

        scored.sort((a,b) => b.compatibilityScore - a.compatibilityScore);
        const best = scored.slice(0, 3); // top 3

        document.getElementById('qm-step-3').classList.add('hidden');
        const resultsEl = document.getElementById('qm-results');
        resultsEl.classList.remove('hidden');
        
        const grid = document.getElementById('qm-results-grid');
        grid.innerHTML = '';
        
        best.forEach(s => {
            const div = document.createElement('div');
            div.className = 'laptop-card';
            div.innerHTML = `
                <div class="score-pill">${s.compatibilityScore}% Sesuai</div>
                <div class="card-header">
                    <span class="brand-badge">${this.sanitizeInput(s.laptopBrand)}</span>
                    <span class="card-price">${this.formatPrice(s.priceRm)}</span>
                </div>
                <h3 class="laptop-model">${this.sanitizeInput(s.laptopModel)}</h3>
                <ul class="specs-list">
                    <li><strong>CPU:</strong> ${this.sanitizeInput(s.cpu)}</li>
                    <li><strong>GPU:</strong> ${s.gpu ? this.sanitizeInput(s.gpu) : 'Integrated'}</li>
                    <li><strong>RAM:</strong> ${s.ramGb}GB | <strong>Storan:</strong> ${s.storageGb}GB</li>
                </ul>
            `;
            grid.appendChild(div);
        });
    },

    // --- Q&A ---
    renderQAView: function() {
        const list = document.getElementById('qa-list');
        list.innerHTML = '';
        
        this.state.qaData.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)).forEach(qa => {
            const div = document.createElement('div');
            div.className = 'qa-item';
            
            let answersHtml = '';
            qa.answers.forEach(ans => {
                answersHtml += `
                    <div class="answer-item">
                        <div>${this.sanitizeInput(ans.answerBody)}</div>
                        <div class="answer-meta">Oleh ${this.sanitizeInput(ans.answeredBy)}</div>
                    </div>
                `;
            });

            div.innerHTML = `
                <span class="qa-tag">${this.sanitizeInput(qa.courseTag)}</span>
                <h3 class="qa-title">${this.sanitizeInput(qa.questionTitle)}</h3>
                <div class="qa-meta">Ditanya oleh ${this.sanitizeInput(qa.askedBy)}</div>
                <p>${this.sanitizeInput(qa.questionBody)}</p>
                
                <div class="qa-answers">
                    ${answersHtml}
                    <form class="answer-form" data-act="answer-submit" data-id="${this.escapeAttr(qa.id)}">
                        <div class="hp-field" aria-hidden="true">
                            <input type="text" name="website" tabindex="-1" autocomplete="off" placeholder="Website">
                        </div>
                        <input type="text" class="answer-name" placeholder="Nama Anda" required maxlength="50">
                        <input type="text" class="answer-body" placeholder="Tulis jawapan..." required maxlength="200">
                        <button type="submit" class="btn-primary btn-answer">Jawab</button>
                    </form>
                </div>
            `;
            list.appendChild(div);
        });
    },

    handleAskQuestion: function(e) {
        e.preventDefault();
        const newQa = {
            id: this.generateId(),
            questionTitle: this.sanitizeInput(document.getElementById('qa-title').value),
            questionBody: this.sanitizeInput(document.getElementById('qa-body').value),
            askedBy: this.sanitizeInput(document.getElementById('qa-name').value),
            courseTag: document.getElementById('qa-tag').value,
            answers: [],
            createdAt: new Date().toISOString()
        };

        const form = e.target;
        const done = this.lockForm(form, 'Menghantar...');

        this.apiFetch('/api/qa/questions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
                questionTitle: newQa.questionTitle,
                questionBody: newQa.questionBody,
                askedBy: newQa.askedBy,
                courseTag: newQa.courseTag || null,
                website: this.honeypotValue(form)
            })
        }).then(res => {
            done();
            if (!res.ok) {
                this.showToast(this.writeErrorMessage(res));
                return;
            }
            if (res.body && typeof res.body.id === 'string') {
                newQa.id = res.body.id;
            }
            this.state.qaData.unshift(newQa);
            this.saveToStorage();
            form.reset();
            this.renderQAView();
            this.showToast('Soalan berjaya dipos!');
        }).catch(() => {
            done();
            this.showToast('Tiada sambungan. Soalan tidak dihantar, sila cuba lagi.');
        });
    },

    handleAnswerQuestion: function(e, questionId) {
        e.preventDefault();
        const qa = this.state.qaData.find(q => q.id === questionId);
        if (!qa) return;

        const form = e.target;
        // Selected by class, NOT by form.elements[0]/[1]. Index lookups silently
        // shift the moment a field is inserted -- adding the honeypot above these
        // inputs would have made every answer post the honeypot's empty value as
        // the author's name, with no error anywhere.
        const nameEl = form.querySelector('.answer-name');
        const bodyEl = form.querySelector('.answer-body');
        if (!nameEl || !bodyEl) return;

        const answeredBy = this.sanitizeInput(nameEl.value);
        const answerBody = this.sanitizeInput(bodyEl.value);
        const done = this.lockForm(form, 'Menghantar...');

        this.apiFetch(`/api/qa/${encodeURIComponent(questionId)}/answers`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
                answerBody: answerBody,
                answeredBy: answeredBy,
                website: this.honeypotValue(form)
            })
        }).then(res => {
            done();
            if (!res.ok) {
                // 404 here is meaningful: the question exists in this browser's
                // cached copy but not on the server. Say so rather than
                // pretending the answer was saved.
                this.showToast(res.status === 404
                    ? 'Soalan ini tiada lagi di pelayan. Muat semula halaman.'
                    : this.writeErrorMessage(res));
                return;
            }
            qa.answers.push({
                id: (res.body && res.body.id) || this.generateId(),
                answeredBy: answeredBy,
                answerBody: answerBody,
                createdAt: new Date().toISOString()
            });
            this.saveToStorage();
            this.renderQAView();
            this.showToast('Jawapan ditambah!');
        }).catch(() => {
            done();
            this.showToast('Tiada sambungan. Jawapan tidak dihantar, sila cuba lagi.');
        });
    },

    // Read the honeypot input's real value.
    //
    // This used to be a hardcoded '' in all three write paths while no honeypot
    // input existed in the markup at all -- so the server-side check could never
    // fire for a browser submission. Bait that nothing can take is not a defence.
    // Returns '' when the field is absent so a missing input degrades to "human"
    // rather than blocking every legitimate submission.
    honeypotValue: function(form) {
        const el = form && form.querySelector('[name="website"]');
        return el ? el.value : '';
    },

    // Disable a form while its request is in flight and restore it afterwards.
    // Without this, a double-click posts twice and burns the rate limit.
    lockForm: function(form, pendingLabel) {
        const btn = form.querySelector('button[type="submit"]');
        const label = btn ? btn.textContent : '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = pendingLabel;
        }
        return () => {
            if (btn) {
                btn.disabled = false;
                btn.textContent = label;
            }
        };
    }
};

// Start App
document.addEventListener('DOMContentLoaded', () => app.init());
