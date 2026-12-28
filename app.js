// Single place the API origin is declared. It must stay in sync with the
// connect-src directive in _headers: the CSP allows exactly this origin and
// nothing else, so pointing this elsewhere fails closed (browser blocks the
// fetch) rather than silently talking to an unexpected host.
const API_BASE = 'https://api-production-60dc.up.railway.app';
const API_TIMEOUT_MS = 12000;

// Page text in the page's language (i18n.js; Malay in i18n/ms.json, English
// in i18n/en.json, docs/specs/english-support.md). The dictionary script loads
// before this file, so tr() works even while the object below is built.
const tr = (key, vars) => I18n.t(key, vars);

const app = {
    state: {
        allSubmissions: [],
        qaData: [],
        survivalTips: [],
        courseRequirements: {},
        // Teroka sub-pane data (Shape B: repo-local JSON, daily cron).
        shops: [],
        models: [],
        // How many model cards the grid is currently allowed to draw. Declared
        // here rather than created on first use so the paging state is visible
        // in one place with the rest of the view state.
        modelsShown: 60,
        userPos: null,
        compareList: [],
        // Shopee listings added to Bandingkan from the AI advisor, keyed by
        // their compare id ('shopee:<listing id>'). Community submissions stay
        // in allSubmissions; this only holds the listings the advisor added.
        compareListings: {},
        activeTab: 'dashboard',
        activeSubtab: 'reviews',
        // Which question has its answer form open. Only one at a time; null = none.
        openAnswerFor: null,
        quickMatchStep: 1,
        qmData: { category: '', budget: 4000, priority: '' },
        helpfulVotes: new Set(),
        // 'loading' | 'ok' | 'error', per list. The API is the only source of
        // reviews and Q&A (docs/specs/real-data-only.md), so until it answers
        // the lists say so instead of showing an empty state or sample data.
        reviewsStatus: 'loading',
        qaStatus: 'loading'
    },

    // The 8 course categories, in display order, with their BM labels. The one
    // list behind the Teroka filter, the Kongsi and Q&A selects and course tag
    // labels (UI/UX spec, Phase 3b), so they can't drift apart. Keys match
    // course_requirements in siswaspec-api and SEED_DATA.courseRequirements.
    COURSE_CATEGORIES: [
        ['CS', tr('cat.cs')],
        ['Data-Science-AI', tr('cat.data-science-ai')],
        ['Engineering', tr('cat.engineering')],
        ['Architecture', tr('cat.architecture')],
        ['Art-Design', tr('cat.art-design')],
        ['Multimedia-Film', tr('cat.multimedia-film')],
        ['Health-Medicine', tr('cat.health-medicine')],
        ['Business-Humanities', tr('cat.business-humanities')]
    ],
    // "Lain-lain" (owner 2026-12-18): a course that fits none of the 8. It is
    // offered on Kongsi, the Teroka filter and the Q&A tag, but has no laptop
    // needs, so it is not a Quick Match card and not in COURSE_CATEGORIES.
    OTHER_CATEGORY: ['Other', tr('cat.other')],

    // Course names as students type them, cleaned so variants match
    // ("Science in Culinary Arts Management" = "Culinary Arts Management").
    // The same rules as the advisor's clean_course (advisor/peers.py); the
    // peer-strip browser test checks both give the same keys.
    COURSE_PREFIXES: ['ijazah sarjana muda', 'sarjana muda', 'bachelors of', 'bachelor of', 'bachelor',
        'degree in', 'diploma in', 'diploma', 'science in', 'sains', 'of', 'in'],

    cleanCourse: function(name) {
        let s = String(name || '').toLowerCase().replace(/\b(dengan kepujian|with honou?rs|hons)\b/g, ' ');
        s = s.replace(/[^\p{L}\p{N}_\s]/gu, ' ').split(/\s+/).filter(Boolean).join(' ');
        for (let changed = true; changed;) {
            changed = false;
            for (const p of this.COURSE_PREFIXES) {
                if (s === p) return s;
                if (s.startsWith(p + ' ')) { s = s.slice(p.length + 1); changed = true; break; }
            }
        }
        return s;
    },

    // The chat's peer strip: Teroka's reviews for that course (search plus
    // its category) or that category, with the other filters cleared.
    openPeerReviews: function(p) {
        if (!p || !p.category) return;
        const cat = document.getElementById('filter-category');
        cat.value = [...cat.options].some(o => o.value === p.category) ? p.category : 'all';
        document.getElementById('filter-brand').value = 'all';
        document.getElementById('filter-budget').value = String(this.BUDGET_MAX);
        document.getElementById('search-input').value = p.scope === 'course' && p.label ? p.label : '';
        this.switchTab('explore', 'reviews');
        this.switchSubtab('reviews', { silent: true });
        this.handleFilter();
    },

    categoryLabel: function(key) {
        const hit = this.COURSE_CATEGORIES.concat([this.OTHER_CATEGORY]).find(c => c[0] === key);
        return hit ? hit[1] : key;
    },

    // Each select keeps its first option ("Semua Kategori" / "Pilih
    // Kategori...") from the HTML; the categories come from the list above.
    // Quick Match step 1: one large card per category, with two typical
    // programs as a hint for students unsure which category they're in.
    // Premium cards (docs/specs/quickmatch-premium.md): a line icon, the name,
    // two programs, and a tick that draws when the card is pressed. The last
    // card opens the chat (it replaced the "Tak pasti? Tanya AI" link).
    QM_CAT_ICONS: {
        'CS': 'code', 'Data-Science-AI': 'chart', 'Engineering': 'wrench', 'Architecture': 'building',
        'Art-Design': 'pen', 'Multimedia-Film': 'film', 'Health-Medicine': 'stethoscope', 'Business-Humanities': 'briefcase'
    },
    qmOptionCard: function(cls, act, arg, icon, name, hint) {
        return this.el('button', { type: 'button', class: 'qm-card ' + cls, 'data-act': act, 'data-arg': arg, 'aria-pressed': 'false' }, [
            this.lineIcon(icon, 'qm-ico'),
            this.el('span', { class: 'qm-cat-name', text: name }),
            // An array of hints becomes separate .meta-part spans (no " · " joins,
            // Hallmark audit 2026-12-05).
            hint ? this.el('span', { class: 'qm-cat-hint' + (Array.isArray(hint) ? ' meta-row' : '') }, Array.isArray(hint) ? this.metaParts(hint) : hint) : null,
            this.el('span', { class: 'qm-tick', 'aria-hidden': 'true' }, [this.lineIcon('check')])
        ]);
    },
    renderQmCategoryCards: function() {
        const box = document.getElementById('qm-cat-cards');
        if (!box) return;
        const reqs = (typeof SEED_DATA !== 'undefined' && SEED_DATA.courseRequirements) || {};
        const cards = this.COURSE_CATEGORIES.map(([key, label]) => {
            const sw = (reqs[key] && Array.isArray(reqs[key].typicalSoftware)) ? reqs[key].typicalSoftware.slice(0, 2) : null;
            return this.qmOptionCard('qm-cat-card', 'qm-cat', key, this.QM_CAT_ICONS[key] || 'laptop', label, sw);
        });
        cards.push(this.el('button', { type: 'button', class: 'qm-card qm-ai-card ai-only', 'data-act': 'ai-open', 'data-source': 'quickmatch' }, [
            this.lineIcon('sparkles', 'qm-ico'),
            this.el('span', { class: 'qm-cat-name', text: 'SiswaSpecs AI' }),
            this.el('span', { class: 'qm-cat-hint', text: tr('qm.ai-card-hint') })
        ]));
        box.replaceChildren(...cards);
    },
    renderQmPriorityCards: function() {
        const box = document.getElementById('qm-prio-cards');
        if (!box) return;
        box.replaceChildren(
            this.qmOptionCard('qm-prio-card', 'qm-prio', 'performance', 'zap', tr('qm.prio-performance'), tr('qm.prio-performance-hint')),
            this.qmOptionCard('qm-prio-card', 'qm-prio', 'balanced', 'scale', tr('qm.prio-balanced'), tr('qm.prio-balanced-hint'))
        );
    },

    fillCategorySelects: function() {
        ['filter-category', 'share-category', 'qa-tag'].forEach(id => {
            const sel = document.getElementById(id);
            if (!sel) return;
            const keep = sel.options[0];
            sel.replaceChildren(keep);
            this.COURSE_CATEGORIES.concat([this.OTHER_CATEGORY]).forEach(([value, label]) => sel.appendChild(new Option(label, value)));
        });
    },

    init: function() {
        const year = document.getElementById('footer-year');
        if (year) year.textContent = String(new Date().getFullYear());
        // Logos written in index.html (the Teroka shop chips): drop any that fail.
        document.querySelectorAll('img.shop-icon').forEach(img => this.dropIfBroken(img));
        // Paint first from seed/localStorage, THEN reconcile with the API.
        //
        // Deviation from the plan's literal "API-first": fetching before the
        // first paint would mean a blank screen for as long as the network
        // takes, and a permanently blank one if the API is down. Painting from
        // the local copy first guarantees the site always renders something
        // real, and the API result upgrades it a moment later. Same end state,
        // no failure mode where the visitor stares at nothing.
        this.loadFromStorage();
        this.fillCategorySelects();
        this.renderQmCategoryCards();
        this.renderQmPriorityCards();
        this.qmInitBudget();
        this.renderAll();
        this.initShareForm();
        this.initDelegatedEvents();
        // Routing replaces the old unconditional switchTab('dashboard'): the URL
        // decides which view opens, so a refresh or a shared link lands where it
        // said it would instead of resetting to the dashboard.
        this.initRouting();
        this.renderCompareCounter();
        // theme.js already resolved and applied the theme before first paint.
        // This only brings the button's aria-pressed and glyph into agreement
        // with whatever it decided, and subscribes to later OS-level changes.
        this.initTheme();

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
                case 'reload-data': this.reloadData(); break;
                case 'subtab': this.switchSubtab(arg); break;
                case 'listing-compare': this.toggleListingCompare(el.getAttribute('data-id')); break;
                case 'shop-focus': this.focusShop(el.getAttribute('data-id')); break;
                case 'shop-locate': this.locateMe(); break;
                case 'shop-map': this.toggleShopMap(); break;
                case 'shop-tap': this.countShopTap(el.getAttribute('data-id'), el.getAttribute('data-kind')); break;
                case 'menu': this.toggleMenu(); break;
                case 'theme': this.toggleTheme(); break;
                case 'lang': if (window.I18n) I18n.setLang(el.getAttribute('data-lang')); break;
                case 'close-modal': this.closeModal(); break;
                case 'qm-cat': this.qmSelectCategory(arg); break;
                case 'qm-prio': this.qmSelectPriority(arg); break;
                case 'qm-next': this.qmNextStep(); break;
                case 'qm-prev': this.qmPrevStep(); break;
                case 'qm-reset': this.qmReset(); break;
                case 'qm-share':
                    this.loadQmShare().then(() => QmShare.share(arg)).catch(() => this.showToast(tr('qms.load-failed')));
                    break;
                case 'qm-budget-step': this.qmUpdateBudget(this.state.qmData.budget + parseInt(arg, 10)); break;
                case 'qm-budget-preset': this.qmUpdateBudget(parseInt(arg, 10)); break;
                case 'qm-compare': this.qmCompare(el.getAttribute('data-id')); break;
                case 'qm-why': if (typeof advisor !== 'undefined') advisor.toggleWhy(el); break;
                case 'review-open': ReviewWall.open(el.getAttribute('data-id')); break;
                case 'share-again': this.clearShareDone(); this.showShareStep(1, true); break;
                case 'share-uni': this.shareForUni(el.getAttribute('data-uni-name')); break;
                case 'almost-more': this.toggleAlmost(); break;
                case 'reviews-all': ReviewWall.toggleAll(); break;
                case 'vote': this.handleHelpfulVote(el.getAttribute('data-id')); break;
                case 'report-open': this.openReportConfirm(el); break;
                case 'report-no': this.closeReportConfirm(el.closest('.report-confirm'), true); break;
                case 'report-yes': {
                    const box = el.closest('.report-confirm');
                    if (box) this.reportPost(box.getAttribute('data-kind'), box.getAttribute('data-id'));
                    break;
                }
                case 'answer-vote':
                    this.handleAnswerVote(el.getAttribute('data-qid'), el.getAttribute('data-aid'));
                    break;
                case 'uncompare':
                    this.toggleCompare(el.getAttribute('data-id'), false);
                    this.renderCompareView();
                    this.renderExploreView();
                    break;
                case 'models-more': this.showMoreModels(); break;
                case 'shop-filter': this.setShopFilter(arg); break;
                case 'compare-clear': this.clearCompare(); break;
                case 'compare-share': this.shareShortlist(); break;
                case 'answer-open': this.openAnswerForm(el.getAttribute('data-id')); break;
                case 'qa-link': this.copyQuestionLink(el.getAttribute('data-id')); break;
                case 'share-next': this.shareGo(1); break;
                case 'share-back': this.shareGo(-1); break;
                case 'filter-open': this.openFilterSheet(); break;
                case 'filter-close': this.closeFilterSheet(); break;
                case 'more-open': this.openMoreSheet(); break;
                case 'read-more': this.toggleReadMore(el); break;
                case 'footer-info': this.toggleFooterInfo(el); break;
                case 'footer-info-close': this.closeFooterInfo(el); break;
                case 'sheet-close': this.closeSheet(); break;
                case 'filter-reset': this.resetFilters(); break;
                case 'filter-chip': this.removeFilter(el.getAttribute('data-arg')); break;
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
                case 'model-search': this.renderModelsFromInput(); break;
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
                case 'shop-campus': this.chooseCampus(); break;
                case 'model-search': this.renderModelsFromInput(); break;
                case 'compare': this.toggleCompare(el.getAttribute('data-id'), el.checked); break;
                default: break;
            }
        });

        // A modal that only closes via its × button is a trap: Escape is the
        // expected exit on every platform, and clicking the dimmed backdrop is
        // the second. Both were missing.
        document.addEventListener('keydown', (e) => {
            if (this._openSheet) {
                // stopImmediatePropagation: the chat's own Escape handler must
                // not also close the chat underneath on the same key press.
                if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.closeSheet(); return; }
                if (e.key === 'Tab') { this.trapSheetFocus(e); return; }
            }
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
        // Reviews and Q&A come only from the API. Older builds kept a copy of
        // them here (seeded with sample reviews); remove it so nothing stale or
        // made-up is ever shown again.
        this.dropOldCopies();

        // localStorage is attacker-writable: any XSS, any browser extension, or
        // the user themselves via devtools can put arbitrary JSON here. OWASP is
        // explicit that these contents must be treated as untrusted input, so
        // everything read back is schema-checked and coerced before it reaches
        // state.

        this.state.helpfulVotes = new Set(this.readStored(
            'siswaSpecs_helpful',
            raw => (Array.isArray(raw) ? raw.filter(v => typeof v === 'string').slice(0, 5000) : null),
            () => []
        ));

        // Posts this visitor reported ('submission:<id>', 'question:<id>',
        // 'answer:<id>'). They stay hidden in this browser.
        this.state.reportedPosts = new Set(this.readStored(
            'siswaSpecs_reported',
            raw => (Array.isArray(raw)
                ? raw.filter(v => typeof v === 'string' && /^(submission|question|answer):/.test(v)).slice(0, 2000)
                : null),
            () => []
        ));

        this.state.compareListings = this.readStored(
            'siswaSpecs_compareListings',
            raw => this.coerceCompareListings(raw),
            () => ({})
        );

        const stored = this.readStored(
            'siswaSpecs_compare',
            raw => (Array.isArray(raw) ? raw.filter(v => typeof v === 'string') : null),
            () => []
        ).slice(0, this.COMPARE_MAX);
        // Listings resolve now. Reviews only resolve once the API answers, so
        // their ids wait in _pendingCompare; refreshFromApi() keeps the ones the
        // API knows and drops the rest (e.g. the old sample ids).
        this.state.compareList = stored.filter(id => this.compareItem(id));
        this._pendingCompare = stored.filter(id => !id.startsWith(this.COMPARE_LISTING_PREFIX) && !this.compareItem(id));
    },

    OLD_COPY_KEYS: ['siswaSpecs_submissions', 'siswaSpecs_qa', 'siswaSpecs_schema'],

    dropOldCopies: function() {
        try {
            this.OLD_COPY_KEYS.forEach(k => localStorage.removeItem(k));
        } catch (e) {
            // Storage unavailable: there is nothing to remove either.
        }
    },

    // --- Shopee listings in Bandingkan (added by the AI advisor) ----------
    COMPARE_LISTING_PREFIX: 'shopee:',

    // Same rule as every other stored value: localStorage is untrusted, so
    // each listing is rebuilt field by field with types and lengths enforced.
    coerceCompareListing: function(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const id = this.cleanStr(raw.id, 120);
        const name = this.cleanStr(raw.name, 300);
        const price = Number(raw.priceRm);
        if (!id.startsWith(this.COMPARE_LISTING_PREFIX) || !name || !Number.isFinite(price) || price <= 0) return null;
        const num = (v, max) => (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= max ? Number(v) : null);
        // The id prefix stays "shopee:" for every advisor listing (saved
        // shortlists use it); shop says which shop it really is.
        const shop = this.shopOf(raw);
        return {
            id: id,
            shop: shop,
            name: name,
            priceRm: price,
            url: this.safeShopUrl(raw.url, shop),
            cpu: this.cleanStr(raw.cpu, 60) || null,
            gpu: this.cleanStr(raw.gpu, 60) || null,
            ramGb: num(raw.ramGb, 256),
            storageGb: num(raw.storageGb, 8192),
            image: this.compareImageUrl(raw, shop)
        };
    },

    // The photo saved with a picked listing (Bandingkan polish, 2026-12-07).
    // A saved one is checked again on load: only a Lazada image host or the
    // Shopee CDN, so a tampered localStorage cannot point a card anywhere else.
    compareImageUrl: function(raw, shop) {
        if (typeof raw.image === 'string') {
            try {
                const u = new URL(raw.image);
                const shopeeBase = this.state.modelImageBase || this.MODEL_IMAGE_HOST;
                return u.protocol === 'https:' && (this.LAZADA_IMAGE_HOSTS.includes(u.hostname)
                    || u.href.startsWith(this.MODEL_IMAGE_HOST) || u.href.startsWith(shopeeBase)) ? u.href : null;
            } catch (e) {
                return null;
            }
        }
        if (shop === 'lazada') return this.modelImageUrl({ shop: 'lazada', imageUrl: raw.imageUrl });
        if (typeof raw.imageHash === 'string') return this.modelImageUrl(raw.imageHash);
        if (typeof raw.imageUrl === 'string' && raw.imageUrl.startsWith(this.MODEL_IMAGE_HOST)) {
            return this.modelImageUrl(raw.imageUrl.slice(this.MODEL_IMAGE_HOST.length));
        }
        return null;
    },

    coerceCompareListings: function(raw) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        const out = {};
        Object.keys(raw).slice(0, this.COMPARE_MAX * 2).forEach(k => {
            const v = this.coerceCompareListing(raw[k]);
            if (v && v.id === k) out[k] = v;
        });
        return out;
    },

    // Resolves a compare id to a row the compare table can render, whether it
    // is a community submission or a Shopee listing from the advisor.
    compareItem: function(id) {
        if (typeof id !== 'string') return null;
        if (id.startsWith(this.COMPARE_LISTING_PREFIX)) {
            const l = this.state.compareListings[id];
            if (!l) return null;
            const tidy = this.tidyModelName(l.name) || l.name;
            return {
                id: l.id, laptopBrand: this.shopOf(l) === 'lazada' ? 'Lazada' : 'Shopee', laptopModel: tidy,
                cpu: l.cpu, gpu: l.gpu, ramGb: l.ramGb, storageGb: l.storageGb,
                priceRm: l.priceRm, rating: null, url: l.url, shop: this.shopOf(l), image: l.image || null
            };
        }
        return this.state.allSubmissions.find(s => s.id === id) || null;
    },

    // An advisor card as a Bandingkan row, its shop and photo included.
    advisorListing: function(listing) {
        const specs = listing.specs && typeof listing.specs === 'object' ? listing.specs : {};
        return this.coerceCompareListing({
            id: this.COMPARE_LISTING_PREFIX + String(listing.id || ''),
            name: listing.name, priceRm: listing.priceRm, url: listing.url, shop: listing.shop,
            imageUrl: listing.imageUrl,
            cpu: specs.cpu, gpu: specs.gpu, ramGb: specs.ramGb, storageGb: specs.storageGb
        });
    },

    // Called by the advisor's add_to_compare tool with card data from the
    // advisor service. Returns true when the listing is now in Bandingkan.
    addListingToCompare: function(listing) {
        if (!listing || typeof listing !== 'object') return false;
        const clean = this.advisorListing(listing);
        if (!clean) return false;
        if (this.state.compareList.includes(clean.id)) {
            this.showToast(tr('compare.already'));
            return false;
        }
        if (this.state.compareList.length >= this.COMPARE_MAX) {
            this.showToast(tr('compare.max', { COMPARE_MAX: this.COMPARE_MAX }));
            return false;
        }
        this.state.compareListings[clean.id] = clean;
        this.toggleCompare(clean.id, true);
        this.renderCompareView();
        return true;
    },

    // The chat comparison's "Buka di Bandingkan" (docs/specs/compare-in-chat.md):
    // Bandingkan shows exactly these laptops. If it held others,
    // a Batal button in the toast puts the previous list back as it was.
    replaceCompareWithListings: function(listings) {
        if (!Array.isArray(listings)) return false;
        const before = { list: this.state.compareList.slice(), listings: Object.assign({}, this.state.compareListings) };
        const next = [];
        const nextListings = {};
        listings.forEach(listing => {
            if (!listing || typeof listing !== 'object' || next.length >= this.COMPARE_MAX) return;
            const clean = this.advisorListing(listing);
            if (!clean || next.includes(clean.id)) return;
            next.push(clean.id);
            nextListings[clean.id] = clean;
        });
        if (!next.length) return false;
        const same = before.list.length === next.length && before.list.every((id, i) => id === next[i]);
        if (same) return false;
        this.state.compareListings = Object.assign({}, this.state.compareListings, nextListings);
        this.state.compareList = next;
        this.afterCompareChange();
        if (before.list.length) {
            this.showToast(tr('compare.now-showing', { length: next.length }), {
                label: tr('common.undo'),
                onClick: () => {
                    this.state.compareListings = before.listings;
                    this.state.compareList = before.list;
                    this.afterCompareChange();
                    this.showToast(tr('compare.restored'));
                }
            });
        }
        return true;
    },

    afterCompareChange: function() {
        this.saveToStorage();
        this.renderCompareCounter();
        this.renderExploreView();
        this.renderCompareView();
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

    // Caps length on the RAW text. This used to HTML-escape before slicing,
    // which was wrong twice over: the render layer escapes again (so "&" became
    // "&amp;amp;" and grew on every reload), and the cap counted entity
    // characters, so a 100-char name with apostrophes was silently truncated to
    // ~93. Escaping is not a storage concern; it belongs at the boundary where
    // text meets markup, and no render path here builds markup from strings.
    cleanStr: function(v, max) {
        if (typeof v !== 'string') return '';
        return v.slice(0, max).trim();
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
                createdAt: this.cleanStr(s.createdAt, 40),
                hasPhoto: s.hasPhoto === true
            };
        }).filter(Boolean);
        // An empty list is a real answer (no reviews yet). A non-empty list in
        // which no row survives is a broken response, not "no reviews".
        return raw.length && !out.length ? null : out;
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
                        // Coerced like every other stored number. Without this the
                        // field is dropped on read, so answer votes would appear to
                        // work and then silently reset on the next page load.
                        helpfulCount: this.cleanInt(a.helpfulCount, 0, 1000000, 0),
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
    // Listings removed from Bandingkan are dropped instead of piling up.
    compareListingsInUse: function() {
        const out = {};
        this.state.compareList.forEach(id => {
            if (this.state.compareListings[id]) out[id] = this.state.compareListings[id];
        });
        this.state.compareListings = out;
        return out;
    },

    saveToStorage: function() {
        // Review picks still waiting for the API are kept, so saving before it
        // answers does not lose them.
        const pending = (this._pendingCompare || []).filter(id => !this.state.compareList.includes(id));
        const writes = [
            ['siswaSpecs_helpful', Array.from(this.state.helpfulVotes)],
            ['siswaSpecs_reported', Array.from(this.reported())],
            ['siswaSpecs_compare', this.state.compareList.concat(pending).slice(0, this.COMPARE_MAX)],
            ['siswaSpecs_compareListings', this.compareListingsInUse()]
        ];
        try {
            writes.forEach(([key, value]) => {
                localStorage.setItem(key, JSON.stringify(value));
            });
            return true;
        } catch (e) {
            this.showToast(tr('common.storage-full'));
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
        const timer = setTimeout(() => controller.abort(), (options && options.timeoutMs) || API_TIMEOUT_MS);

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
        // apiFetch resolves for any HTTP response but REJECTS on network, CORS
        // or timeout failure. Without a per-call catch, one rejected endpoint
        // rejects Promise.all and discards the other endpoint's good response.
        const settle = p => p.catch(() => ({ ok: false, status: 0, body: null }));
        return Promise.all([
            settle(this.apiFetch('/api/submissions')),
            settle(this.apiFetch('/api/qa'))
        ]).then(([subsRes, qaRes]) => {
            // Each endpoint is applied independently: if submissions load and
            // Q&A fails, the visitor still gets the reviews. An empty list is a
            // real answer (no reviews yet), not a failure.
            const subsRaw = subsRes.ok && Array.isArray(subsRes.body) ? this.coerceSubmissions(subsRes.body) : null;
            const subs = subsRaw && this.withoutReportedSubmissions(subsRaw);
            if (subs) {
                this.state.allSubmissions = subs;
                this.state.reviewsStatus = 'ok';
            } else {
                this.state.reviewsStatus = 'error';
            }

            const qaRaw = qaRes.ok && Array.isArray(qaRes.body) ? this.coerceQa(qaRes.body) : null;
            const qa = qaRaw && this.withoutReportedQa(qaRaw);
            if (qa) {
                this.state.qaData = qa;
                this.state.qaStatus = 'ok';
            } else {
                this.state.qaStatus = 'error';
            }

            if (subs) {
                // Review picks from storage or an older visit: keep the ones the
                // API knows, drop the rest.
                const pending = this._pendingCompare || [];
                this._pendingCompare = [];
                this.state.compareList = this.state.compareList
                    .concat(pending.filter(id => !this.state.compareList.includes(id)))
                    .filter(id => this.compareItem(id))
                    .slice(0, this.COMPARE_MAX);
                this.saveToStorage();
            }
            this.renderAll();
            if (typeof QmShare !== 'undefined') QmShare.dataReady();
            this.applyDefaultSubtab();
            if (subs) {
                // A shared #/compare link may name reviews that only the API
                // knows. Now that the real data is in, resolve it.
                this.retryPendingShortlist();
                this.renderCompareCounter();
                this.renderCompareView();
            }
            // Re-apply the route: a deep link into a specific question needs
            // its anchor to exist, and renderAll() just rebuilt the list.
            const r = this.parseHash(window.location.hash);
            if (qa && r.tab === 'qa' && r.id) this.focusQuestion(r.id);
            return !!(subs || qa);
        }).catch(() => {
            // A render error must not leave the lists stuck on "Memuatkan".
            return false;
        });
    },

    // Cuba lagi: one more try at whichever list failed. Each press is one try,
    // never a loop.
    reloadData: function() {
        if (this.state.reviewsStatus === 'error') this.state.reviewsStatus = 'loading';
        if (this.state.qaStatus === 'error') this.state.qaStatus = 'loading';
        this.renderAll();
        return this.refreshFromApi();
    },

    // The loading / error block shown in place of a list whose data is not in.
    // kind: 'reviews' | 'qa'.
    dataStatusBlock: function(kind, tag) {
        const status = kind === 'qa' ? this.state.qaStatus : this.state.reviewsStatus;
        const isQa = kind === 'qa';
        if (status === 'loading') {
            return this.el(tag || 'p', { class: 'data-status full-width text-center', role: 'status', text: tr(isQa ? 'data.loading-qa' : 'data.loading-reviews') });
        }
        return this.el(tag || 'div', { class: 'data-status data-status-error full-width text-center', role: 'status' }, [
            this.el('p', { text: tr(isQa ? 'data.error-qa' : 'data.error-reviews') }),
            this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'reload-data', text: tr('common.retry') })
        ]);
    },

    // --- Teroka sub-panes: kedai + model ---------------------------------
    //
    // Both datasets are Shape B: plain JSON files in the repo, refreshed by a
    // daily cron outside the product. Reference data that changes once a day has
    // no business costing an API request, and this keeps the map working even if
    // the API is down.

    // `silent` is set when the call came FROM the router. Without it, writing the
    // hash here would fire hashchange, which re-enters applyRoute and calls this
    // again -- a loop that also stamps a duplicate history entry on every click.
    switchSubtab: function(name, opts) {
        const silent = !!(opts && opts.silent);
        // A click or a link that names a pane is the visitor's choice, and it
        // wins over the default below (site audit, D1). Only the default
        // itself passes auto.
        if (!(opts && opts.auto)) this._subtabChosen = true;
        const panes = { reviews: 'pane-reviews', shops: 'pane-shops', models: 'pane-models' };
        if (!panes[name]) name = 'reviews';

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

        this.state.activeSubtab = name;

        // Sub-pane belongs in the URL too: "look at this shop list" and "look at
        // this model list" are different destinations, and before this both were
        // just "#/explore".
        if (!silent) {
            const want = this.buildHash('explore', name);
            if (window.location.hash !== want) {
                history.replaceState(null, '', want);
            }
        }

        if (name === 'shops') this.loadShops();
        if (name === 'models') this.loadModels();
    },

    // Teroka's first pane (site audit, 2026-12-08, D1): Ulasan Graduan, unless
    // the API has answered with no reviews, when Cari Model opens instead so the
    // first view shows laptops, not an empty state. Only when the visitor hasn't
    // picked a pane (a click, or a link such as #/explore/reviews). With the API
    // down or still loading, Ulasan stays, with its error or loading message.
    applyDefaultSubtab: function() {
        if (this._subtabChosen || this.state.activeTab !== 'explore') return;
        const noReviews = this.state.reviewsStatus === 'ok' && this.state.allSubmissions.length === 0;
        if (noReviews && this.state.activeSubtab !== 'models') this.switchSubtab('models', { auto: true });
    },

    // Fetch a repo-local JSON file. Same defensive posture as the API layer: a
    // non-JSON body or a missing file must degrade to a readable message, never
    // an exception that halts rendering.
    loadJson: function(path) {
        return fetch(path, { headers: { 'Accept': 'application/json' } })
            .then(res => res.ok ? res.text() : Promise.reject(new Error('HTTP ' + res.status)))
            .then(text => JSON.parse(text));
    },

    // The shops, campuses and partners, for this page and for the chat's shop
    // card. Loaded once; a failure is tried again the next time.
    loadShopData: function() {
        if (this._shopData) return this._shopData;
        // The shops still show if the campus list fails, just not by distance.
        const campuses = this.loadJson('/data/campuses.json')
            .then(d => (Array.isArray(d && d.campuses) ? d.campuses : []), () => []);
        // Partners get a short head start so the list does not jump down when
        // they arrive; a slow or missing answer never holds up the list.
        const soon = Promise.race([this.loadPartners(), new Promise(done => setTimeout(done, 1200))]);
        this._shopData = Promise.all([this.loadJson('/data/shops.json'), campuses, soon]).then(([data, places]) => {
            this.fillCampuses(places);
            const rows = Array.isArray(data && data.shops) ? data.shops : [];
            // Coordinate sanity: a bad lat/lon silently throws the whole map to
            // the wrong continent, so reject anything outside Malaysia.
            this.state.shops = rows.filter(s =>
                typeof s.lat === 'number' && typeof s.lon === 'number' &&
                s.lat > 0.5 && s.lat < 7.6 && s.lon > 99.4 && s.lon < 119.6 &&
                typeof s.name === 'string' && s.name.length > 0);
            const attrib = document.getElementById('shop-attrib');
            if (attrib) attrib.textContent = (data && ((I18n.lang === 'en' && data.attribution_en) || data.attribution)) || '';
            this._shopsReady = true;
        });
        this._shopData.catch(() => { this._shopData = null; });
        return this._shopData;
    },

    loadShops: function() {
        if (this._shopsLoaded) { this.renderShops(); return; }
        this.loadPartners().then(() => { if (this._shopsLoaded) this.renderShops(); });
        this.loadShopData().then(() => {
            this._shopsLoaded = true;
            this.renderShops();
        }).catch(() => {
            const list = document.getElementById('shop-list');
            if (list) list.replaceChildren(this.el('li', { class: 'muted-note', text: tr('shops.load-error') }));
        });
    },

    // The chat's shop card (docs/specs/shops-in-chat.md): up to 3 shops within
    // 10 km of a campus, or the nearest within 50 km when there are none. One
    // partner at most: within 10 km it goes first (lead), and the card says why.
    shopsNear: function(from) {
        const all = this.allShops().map(s => ({ ...s, km: this.distanceKm(from.lat, from.lon, s.lat, s.lon) })).sort((a, b) => a.km - b.km);
        const near = all.filter(s => s.km <= 10);
        const pool = near.length ? near : all.filter(s => s.km <= 50);
        const partner = pool.find(s => s.rakan);
        const others = pool.filter(s => !s.rakan);
        const lead = !!partner && near.length > 0;
        const shops = lead ? [partner, ...others] : pool.filter(s => !s.rakan || s === partner);
        return { shops: shops.slice(0, 3), near: near.length, lead };
    },

    // What Kedai berdekatan can do with a place the student named: a state goes
    // in the state list, a town or shop name in the search. null: neither would
    // find anything, so the page opens as it is rather than on an empty list.
    shopPlace: function(town) {
        const t = String(town || '').trim().toLowerCase();
        if (!t) return null;
        const state = this.allShops().map(s => s.state).find(s => s && s.toLowerCase() === t);
        if (state) return { state };
        return this.allShops().some(s => s.name.toLowerCase().includes(t) || (s.city || '').toLowerCase().includes(t)) ? { search: String(town).trim() } : null;
    },

    // From the chat: Kedai berdekatan from this campus, or with this place
    // already searched, and the map open on phones too.
    openShops: function({ campus, town } = {}) {
        this.loadShopData().catch(() => {}).then(() => {
            const at = this._shopsReady ? this.shopPlace(town) : null;
            this._locating = null;
            this.state.userPos = null;
            this.setOriginNote('');
            this.fillStates();
            const set = (id, v) => { const n = document.getElementById(id); if (n) n.value = v; };
            set('shop-campus', campus || '');
            set('shop-search', (at && at.search) || '');
            set('shop-state', (at && at.state) || 'all');
            const more = document.querySelector('.shop-more');
            if (more && at) more.open = true;
            const toggle = document.getElementById('shop-map-toggle');
            if (toggle && toggle.getAttribute('aria-expanded') !== 'true') {
                toggle.setAttribute('aria-expanded', 'true');
                toggle.querySelector('span').textContent = tr('shops.map-hide');
            }
            this.switchTab('explore', 'shops');
            this.switchSubtab('shops', { silent: true });
        });
    },

    // Adds one of the site's own scripts or stylesheets, when it is needed.
    loadFile: function(tag, attrs) {
        return new Promise((resolve, reject) => {
            const node = this.el(tag, attrs);
            node.onload = resolve;
            node.onerror = reject;
            document.head.appendChild(node);
        });
    },

    // Partner shops from the API (rakan shops plan, step 2). Their card files
    // are downloaded only once there is a partner; any failure leaves the
    // plain list.
    loadPartners: function() {
        this._partnersAsked = this._partnersAsked || fetch(API_BASE + '/api/partners')
            .then(r => (r.ok ? r.json() : Promise.reject(new Error('partners'))))
            .then(data => {
                const rows = (Array.isArray(data.partners) ? data.partners : []).filter(p =>
                    p && typeof p.id === 'string' && typeof p.name === 'string' && p.name &&
                    typeof p.lat === 'number' && typeof p.lon === 'number' && Array.isArray(p.services) && Array.isArray(p.photos));
                if (!rows.length) return undefined;
                return Promise.all([
                    this.loadFile('link', { rel: 'stylesheet', href: '/rakan-cards.css' }),
                    this.loadFile('script', { src: '/rakan-cards.js' })
                ]).then(() => { this.state.partners = rows; this.state.partnersPay = data.feePaid === true; });
            })
            .catch(() => {});
        return this._partnersAsked;
    },

    // The full list with the partners in it, once each: a listed shop takes
    // the partner's confirmed details, a new one is added.
    allShops: function() {
        const partners = this.state.partners || [];
        if (!partners.length) return this.state.shops;
        const details = p => {
            const { area, state } = ShopInfo.splitPlace(p.place);
            return { name: p.name, lat: p.lat, lon: p.lon, phone: p.phone ? '+' + p.phone : null, hours: p.hours, rakan: true,
                ...(state ? { city: area, state } : {}) };
        };
        const listed = new Map(partners.filter(p => p.shopId).map(p => [p.shopId, p]));
        const known = new Set(this.state.shops.map(s => s.id));
        return this.state.shops.map(s => (listed.has(s.id) ? { ...s, ...details(listed.get(s.id)) } : s))
            .concat(partners.filter(p => !known.has(p.shopId)).map(p => ({ id: p.shopId || p.id, city: p.place, state: null, ...details(p) })));
    },

    // Only states that have a shop, partners' included, so none leads nowhere.
    fillStates: function() {
        const sel = document.getElementById('shop-state');
        if (!sel) return;
        const states = Array.from(new Set(this.allShops().map(s => s.state).filter(Boolean))).sort();
        if (states.join() === Array.from(sel.options).slice(1).map(o => o.value).join()) return;
        const chosen = sel.value;
        while (sel.options.length > 1) sel.remove(1);
        states.forEach(st => sel.appendChild(this.el('option', { value: st, text: st })));
        sel.value = states.includes(chosen) ? chosen : 'all';
    },

    // Within 10 km of the starting point, nearest first. A search looks
    // somewhere else: then the partners it found, at most 5, nearest first or,
    // with no starting point, in an order that changes each day.
    renderPartners: function(from, rows) {
        const box = document.getElementById('rakan-shops');
        if (!box || !window.RakanCards) return;
        const value = id => (document.getElementById(id) || {}).value || '';
        const searching = !!value('shop-search').trim() || (value('shop-state') || 'all') !== 'all';
        const day = Math.floor((Date.now() + 8 * 3600000) / 86400000);
        const turn = id => Array.from(id + day).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
        const found = new Set(rows.map(s => s.id));
        const cards = (this.state.partners || [])
            .map(p => (from ? { ...p, km: this.distanceKm(from.lat, from.lon, p.lat, p.lon) } : p))
            .filter(p => (searching ? found.has(p.shopId || p.id) : from && p.km <= 10))
            .sort((a, b) => (from ? a.km - b.km : turn(a.id) - turn(b.id)));
        window.RakanCards.render(box, searching ? cards.slice(0, 5) : cards, from, this.state.partnersPay, searching);
    },

    fillCampuses: function(places) {
        this.state.campuses = places;
        const sel = document.getElementById('shop-campus');
        if (!sel) return;
        const chosen = sel.value;
        while (sel.options.length > 1) sel.remove(1);
        places.forEach(c => sel.appendChild(this.el('option', { value: c.id, text: c.label })));
        sel.value = places.some(c => c.id === chosen) ? chosen : '';
        sel.disabled = !places.length;
        // Turning a phone or widening the window can bring the map into view.
        if (window.matchMedia) window.matchMedia('(max-width: 860px)').addEventListener('change', () => this.renderShops());
    },

    // Where distances are measured from: the visitor's position when they gave
    // it, otherwise the chosen campus. null: no distances.
    shopOrigin: function() {
        if (this.state.userPos) return { lat: this.state.userPos.lat, lon: this.state.userPos.lon, name: this.state.userPos.name || tr('shops.you') };
        const id = (document.getElementById('shop-campus') || {}).value;
        return (this.state.campuses || []).find(c => c.id === id) || null;
    },

    // The link on a partner's own page: students get a card within 10 km only,
    // so this starts from the shop itself. An unknown id changes nothing, and
    // a campus or location chosen while the answer is on its way wins.
    startFromPartner: function(id) {
        const run = this._locating = {};
        this.loadPartners().then(() => {
            const p = (this.state.partners || []).find(x => x.id === id);
            if (!p || this._locating !== run) return;
            this.state.userPos = { lat: p.lat, lon: p.lon, name: p.name };
            const sel = document.getElementById('shop-campus');
            if (sel) sel.value = '';
            this.setOriginNote(tr('shops.from-partner', { name: p.name }));
            if (this._shopsLoaded) this.renderShops();
        });
    },

    chooseCampus: function() {
        this._locating = null;
        this.state.userPos = null;
        this.setOriginNote('');
        this.renderShops();
    },

    setOriginNote: function(text) {
        const note = document.getElementById('shop-origin-note');
        if (note) note.textContent = text;
    },

    // One more tap on this shop's button, once per page view. The API keeps a
    // daily total per shop and nothing about the visitor. No body, no reply
    // read: counting never delays the link and may fail unseen.
    countShopTap: function(id, kind) {
        this._shopTaps = this._shopTaps || new Set();
        const key = id + '/tap/' + kind;
        if (this._shopTaps.has(key) || !navigator.sendBeacon) return;
        this._shopTaps.add(key);
        try { navigator.sendBeacon(`${API_BASE}/api/shops/${key}`); } catch (e) { /* the link still opens */ }
    },

    filteredShops: function() {
        const q = (document.getElementById('shop-search') || {}).value || '';
        const st = (document.getElementById('shop-state') || {}).value || 'all';
        const needle = q.trim().toLowerCase();
        let rows = this.allShops().slice();
        if (st !== 'all') rows = rows.filter(s => s.state === st);
        if (needle) {
            rows = rows.filter(s =>
                s.name.toLowerCase().includes(needle) ||
                (s.city || '').toLowerCase().includes(needle));
        }
        const from = this.shopOrigin();
        rows.forEach(s => { s._km = from ? this.distanceKm(from.lat, from.lon, s.lat, s.lon) : undefined; });
        if (from) rows.sort((a, b) => a._km - b._km);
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

    shopItem: function(s, from) {
        const place = ShopInfo.place(s);
        const where = from ? tr('shops.km-from', { km: s._km.toFixed(1), name: from.name }) : '';
        const note = (I18n.lang === 'en' && s.note_en) || s.note;
        const hours = ShopInfo.hoursText(s.hours, I18n.lang);
        const tel = ShopInfo.telHref(s.phone);
        const action = (kind, icon, href, text, label) => this.el('a', Object.assign({
            class: 'btn-secondary', href, 'aria-label': label, 'data-act': 'shop-tap', 'data-id': s.id, 'data-kind': kind
        }, kind === 'directions' ? { target: '_blank', rel: 'noopener noreferrer' } : {}), [this.lineIcon(icon), text]);
        return this.el('li', { class: 'shop-card', 'data-act': 'shop-focus', 'data-id': s.id }, [
            this.el('h3', { class: 'shop-name' }, [s.name, s.rakan ? window.RakanCards.mark() : null]),
            this.el('p', { class: 'shop-meta', text: [place, where].filter(Boolean).join(', ') }),
            note ? this.el('p', { class: 'shop-extra', text: note }) : null,
            hours ? this.el('p', { class: 'shop-extra', text: hours }) : null,
            s.source === 'curated' ? this.el('span', { class: 'badge badge-trusted', text: tr('shops.checked') }) : null,
            this.el('div', { class: 'shop-acts' }, [
                action('directions', 'pin', ShopInfo.directionsUrl(s), tr('shops.directions'), tr('shops.directions-to', { name: s.name })),
                tel ? action('phone', 'phone', tel, tr('shops.call'), tr('shops.call-name', { name: s.name }))
                    : this.el('span', { class: 'shop-extra', text: tr('shops.no-phone') })
            ])
        ]);
    },

    // Phones start with the list; the map is drawn only once opened.
    shopMapShown: function() {
        const toggle = document.getElementById('shop-map-toggle');
        return !window.matchMedia || !window.matchMedia('(max-width: 860px)').matches ||
            !!toggle && toggle.getAttribute('aria-expanded') === 'true';
    },

    toggleShopMap: function() {
        const toggle = document.getElementById('shop-map-toggle');
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        toggle.querySelector('span').textContent = tr(open ? 'shops.map-hide' : 'shops.map-show');
        this.renderShops();
    },

    renderShops: function() {
        this.fillStates();
        const rows = this.filteredShops();
        const list = document.getElementById('shop-list');
        if (!list) return;

        const from = this.shopOrigin();
        this.renderPartners(from, rows);
        const heading = document.getElementById('shop-heading');
        if (heading) heading.textContent = from ? tr('shops.heading-near', { name: from.name }) : tr('shops.heading-all');
        // Only for the whole list: a search can leave out the shops nearby.
        const far = document.getElementById('shop-far');
        if (far) {
            far.hidden = !(from && rows.length === this.allShops().length && rows.length && rows[0]._km > 5);
            far.textContent = far.hidden ? '' : tr('shops.none-near', { name: from.name });
        }

        if (!rows.length) {
            list.replaceChildren(this.el('li', { class: 'muted-note', text: tr('shops.none') }));
        } else {
            // Built with DOM methods, not innerHTML: shop names come from OSM,
            // which anyone can edit. textContent cannot execute markup.
            list.replaceChildren(...rows.slice(0, 60).map(s => this.shopItem(s, from)));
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
                    ? tr('shops.showing', { shown, total: rows.length })
                    : tr('shops.found', { total: rows.length }));
        }
        this.renderShopMap(rows);
    },

    // Leaflet (vendored, 144 KB + CSS) is only needed by Kedai berdekatan, so
    // it loads the first time the map is shown, not on every page (page
    // speed, tests/browser/page-speed.cjs). One promise, so it loads once.
    // The CSS goes before styles.css so the site's map overrides still win.
    loadLeaflet: function() {
        if (typeof L !== 'undefined') return Promise.resolve();
        if (this._leafletLoading) return this._leafletLoading;
        this._leafletLoading = new Promise((resolve, reject) => {
            const css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = '/vendor/leaflet.css';
            const site = document.querySelector('link[rel="stylesheet"][href$="styles.css"]');
            document.head.insertBefore(css, site || null);
            const js = document.createElement('script');
            js.src = '/vendor/leaflet.js';
            js.onload = () => resolve();
            js.onerror = () => { this._leafletLoading = null; reject(new Error('leaflet')); };
            document.head.appendChild(js);
        });
        return this._leafletLoading;
    },

    renderShopMap: function(rows) {
        const el = document.getElementById('shop-map');
        if (!el || !this.shopMapShown()) return;
        // Load Leaflet on first use, then draw with the latest rows. If it
        // fails to load, the text list must still work rather than throw.
        if (typeof L === 'undefined') {
            this._pendingShopRows = rows;
            this.loadLeaflet().then(
                () => this.renderShopMap(this._pendingShopRows),
                () => {}
            );
            return;
        }

        if (!this._map) {
            this._map = L.map(el, { scrollWheelZoom: false })
                .setView([4.6, 108.0], 6);
            // OpenStreetMap's tile servers refuse requests with no Referer,
            // and the site sends none (_headers: no-referrer). The tiles alone
            // send the site's origin, never the page path.
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 18,
                referrerPolicy: 'strict-origin',
                attribution: '&copy; OpenStreetMap contributors'
            }).addTo(this._map);
            this._markers = L.layerGroup().addTo(this._map);
        }

        this._markers.clearLayers();
        const pts = [];
        rows.slice(0, 200).forEach(s => {
            // Mouse and touch only: 84 pins would be 84 Tab stops for shops the
            // list beside the map already gives, with links.
            const m = L.marker([s.lat, s.lon], { alt: s.name, keyboard: false, ...(s.rakan ? { icon: L.divIcon({ className: 'rakan-pin', iconSize: [22, 22] }), zIndexOffset: 500 } : {}) }).addTo(this._markers);
            // bindPopup accepts an HTMLElement as well as a string. Passing a
            // built element keeps third-party OSM names out of the HTML parser
            // entirely, same rule as every other render path here.
            m.bindPopup(this.el('div', null, [
                this.el('strong', { text: s.name }),
                this.el('br'),
                [s.city, s.state].filter(Boolean).join(', ')
            ]));
            this._shopMarkers = this._shopMarkers || {};
            this._shopMarkers[s.id] = m;
            pts.push([s.lat, s.lon]);
        });

        const from = this.shopOrigin();
        if (from) {
            // The name goes in as text, not as an HTML string.
            const icon = L.divIcon({ className: 'shop-origin-pin', iconSize: null, html: this.el('span', { text: from.name }) });
            L.marker([from.lat, from.lon], { icon, interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(this._markers);
            // The nearest ten and the starting point. All 84 would show the
            // whole country; a search shows everything it found.
            const all = rows.length === this.allShops().length;
            if (pts.length) pts.splice(all ? 10 : pts.length, all ? pts.length : 0, [from.lat, from.lon]);
        }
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
        const s = this.allShops().find(x => x.id === id);
        if (!s || !this._map) return;
        this._map.setView([s.lat, s.lon], 15);
        const m = this._shopMarkers && this._shopMarkers[id];
        if (m) m.openPopup();
    },

    locateMe: function() {
        const refused = () => this.setOriginNote(tr(this.shopOrigin() ? 'shops.no-location' : 'shops.no-location-list'));
        if (!navigator.geolocation) { refused(); return; }
        this.setOriginNote(tr('shops.locating'));
        // Choosing a campus, or asking again, makes this answer out of date.
        const run = this._locating = {};
        navigator.geolocation.getCurrentPosition(pos => {
            if (this._locating !== run) return;
            this.state.userPos = { lat: pos.coords.latitude, lon: pos.coords.longitude };
            const sel = document.getElementById('shop-campus');
            if (sel) sel.value = '';
            this.setOriginNote(tr('shops.sorted-nearest'));
            this.renderShops();
        }, () => { if (this._locating === run) refused(); }, { timeout: 10000, maximumAge: 300000 });
    },

    // Clean names ("Lenovo Legion Y9000P") from spec extraction, fetched the
    // first time the Model tab opens (mobile round PR 5). Until they arrive,
    // or for listings without one, rows show the tidied Shopee title.
    MODEL_SPECS_WAIT_MS: 3000,

    loadModelSpecs: function() {
        if (this._modelSpecsLoading) return;
        this._modelSpecsLoading = true;
        // The first order needs the specs, so the list waits for them, but
        // only this long: a slow or failed file must not leave it empty.
        this._modelSpecsWaiting = true;
        const stopWaiting = () => {
            if (!this._modelSpecsWaiting) return;
            this._modelSpecsWaiting = false;
            if (this._modelsLoaded) this.renderModels();
        };
        setTimeout(stopWaiting, this.MODEL_SPECS_WAIT_MS);
        this.loadJson('/data/model-specs.json').then(data => {
            const specs = (data && data.specs && typeof data.specs === 'object') ? data.specs : {};
            const names = {};
            Object.keys(specs).forEach(id => {
                const dn = specs[id] && specs[id].displayName;
                if (typeof dn === 'string' && dn.trim()) names[id] = dn.trim().slice(0, 120);
            });
            this.state.modelDisplayNames = names;
            this.state.modelSpecs = specs; // the card's spec line, the order, and Bandingkan
            this._modelSpecsWaiting = false;
            if (this.state.activeSubtab === 'models') this.renderModels();
        }).catch(() => { this._modelSpecsLoading = false; stopWaiting(); /* keep the tidied titles; retry next open */ });
    },

    loadModels: function() {
        this.loadModelSpecs();
        if (this._modelsLoaded) { this.renderModels(); return; }

        this.loadJson('/data/models.json').then(data => {
            const rows = Array.isArray(data && data.models) ? data.models : [];
            // Each shop's own fetch date. Old files carry only generated_at,
            // which was Shopee's.
            const shopDate = {
                shopee: data && (typeof data.shopee_generated_at === 'string' ? data.shopee_generated_at : data.generated_at),
                lazada: data && typeof data.lazada_generated_at === 'string' ? data.lazada_generated_at : null,
            };
            // A shop whose prices are older than MODEL_MAX_AGE_DAYS is left out
            // entirely: a months-old price is a wrong price. It comes back by
            // itself once that shop's data is fetched again.
            const tooOld = (shop) => {
                const age = this.priceAge(shopDate[shop]);
                return !!age && age.days > this.MODEL_MAX_AGE_DAYS;
            };
            // Shopee is the whole Involve Asia feed (docs/specs/shopee-picks.md,
            // Whole feed): any Shopee row, pick or not, written daily by the
            // price job, with an invl.me link and a price checked within 48
            // hours. A row with a plain shopee.com.my link (the old July
            // import's kind) never shows.
            const pickRowOk = (m) => (this.shopOf(m) === 'lazada'
                || (!!this.safePickUrl(m.url) && this.pickPriceFresh(m.priceCheckedAt)));
            const named = rows.filter(m => m && typeof m.name === 'string' && m.name.length > 0 && pickRowOk(m));
            this.state.modelShopDate = shopDate; // WhatsApp share says "harga pada …"
            this.state.hiddenShops = ['shopee', 'lazada'].filter(shop =>
                tooOld(shop) && named.some(m => this.shopOf(m) === shop));
            this.state.models = named.filter(m => this.state.hiddenShops.indexOf(this.shopOf(m)) === -1);
            this.state.modelsAllStale = named.length > 0 && this.state.models.length === 0;
            this._modelsLoaded = true;
            // The image CDN host lives in the data envelope (and in the CSP), not
            // repeated on 300 rows. Only accept the known Shopee host: a hostile
            // models.json must not be able to point every card at an arbitrary
            // third-party origin.
            const base = data && typeof data.image_base === 'string' ? data.image_base : '';
            this.state.modelImageBase =
                base.indexOf(this.MODEL_IMAGE_HOST) === 0 ? base : this.MODEL_IMAGE_HOST;

            // Say where the data came from. Links now exist, so what needs
            // stating is that they are affiliate links and that the price is a
            // snapshot, not a promise.
            // Shopee and Lazada rows are fetched on different days. When both are
            // listed, each shop's prices get their own date.
            const hasShop = (shop) => this.state.models.some(m => this.shopOf(m) === shop);
            const listed = ['shopee', 'lazada'].filter(hasShop);
            const dates = data && typeof data.shopee_generated_at === 'string' && typeof data.lazada_generated_at === 'string'
                && listed.length === 2
                ? { shopee: data.shopee_generated_at, lazada: data.lazada_generated_at } : null;
            // With one shop left, its own date is the one that covers every price.
            const onlyDate = listed.length === 1 ? shopDate[listed[0]] : (data && data.generated_at);
            // The Semua / Shopee / Lazada chips only mean something with two shops.
            const filter = document.querySelector('.shop-filter');
            if (filter) filter.hidden = listed.length < 2;
            if (listed.length < 2) this.state.shopFilter = 'all';
            const attrib = document.getElementById('model-attrib');
            if (attrib) {
                const parts = [];
                if (dates) {
                    parts.push(tr('models.updated-both', { shopee: dates.shopee.slice(0, 10), lazada: dates.lazada.slice(0, 10) }));
                } else if (onlyDate) {
                    parts.push(tr('models.updated-one', { date: String(onlyDate).slice(0, 10) }));
                }
                if (data && data.has_product_links === false) {
                    parts.push(tr('models.no-links'));
                }
                attrib.textContent = parts.join(' ');
            }
            this.renderModelFreshness(onlyDate, dates);
            const fresh = document.getElementById('model-freshness');
            if (fresh && this.state.hiddenShops.length && !this.state.modelsAllStale) {
                const names = this.state.hiddenShops.map(s => (s === 'lazada' ? 'Lazada' : 'Shopee')).join(tr('common.and'));
                fresh.textContent += tr('models.hidden-shops', { names, MODEL_MAX_AGE_DAYS: this.MODEL_MAX_AGE_DAYS });
            }
            this.renderModels();
        }).catch(() => {
            const grid = document.getElementById('model-grid');
            if (grid) grid.textContent = tr('models.load-error');
        });
    },

    // States how old the prices are in plain words. A raw ISO date makes the
    // reader do the arithmetic; "3 hari lepas" tells them immediately whether
    // the number they are about to compare is worth trusting. Above ~7 days the
    // wording stops being neutral and says the prices are probably stale,
    // because a quietly outdated price is the same failure as a wrong one.
    MODEL_STALE_DAYS: 7,
    // Past this, a shop's listings are hidden rather than shown with a warning.
    // The advisor uses the same limit for Quick Match and the AI.
    MODEL_MAX_AGE_DAYS: 60,

    // How many cards are drawn per page. 60 was already the cap; it stays,
    // because 345 cards means 345 lazy-loaded thumbnails and a scroll the
    // visitor cannot get to the bottom of. The change is that the cap is now
    // stated and liftable rather than silent and final.
    MODEL_PAGE: 60,

    // dates: { shopee, lazada } when both shops are listed (each fetched on its
    // own day), else null and generatedAt covers every price.
    renderModelFreshness: function(generatedAt, dates) {
        const el = document.getElementById('model-freshness');
        if (!el) return;

        if (dates) {
            const sp = this.priceAge(dates.shopee);
            const lz = this.priceAge(dates.lazada);
            if (sp && lz) {
                const staleNote = (a) => (a.days >= this.MODEL_STALE_DAYS ? tr('models.may-have-changed') : '');
                el.textContent = tr('models.taken-both', { sp: sp.text, spNote: staleNote(sp), lz: lz.text, lzNote: staleNote(lz) })
                    + (sp.days >= this.MODEL_STALE_DAYS || lz.days >= this.MODEL_STALE_DAYS ? tr('models.check-shop') : '');
                return;
            }
        }
        const one = this.priceAge(generatedAt);
        if (!one) {
            el.textContent = tr('models.date-unknown');
            return;
        }
        el.textContent = one.days >= this.MODEL_STALE_DAYS
            ? tr('models.taken-stale', { when: one.text })
            : tr('models.taken', { when: one.text });
    },

    // "3 hari lepas (1 Dis 2026)" and the day count, or null for no date.
    priceAge: function(iso) {
        const ts = iso ? Date.parse(iso) : NaN;
        if (!Number.isFinite(ts)) return null;

        // CALENDAR days, not elapsed milliseconds. Elapsed-ms floor division
        // reported "hari ini (30 Jul 2026)" while the reader's own clock said 31
        // Jul: the fetch ran at 22:31 and the page was opened at 01:29, three
        // hours later but a day apart. The label contradicted the date printed
        // next to it in the same sentence, which is worse than either alone --
        // it tells the reader one of the two is wrong without saying which.
        const startOfDay = d => {
            const x = new Date(d);
            x.setHours(0, 0, 0, 0);
            return x.getTime();
        };
        const days = Math.round((startOfDay(Date.now()) - startOfDay(ts)) / 86400000);

        let age;
        if (days <= 0) age = tr('date.today');
        else if (days === 1) age = tr('date.yesterday');
        else age = tr('date.days-ago', { days });

        const stamp = new Date(ts).toLocaleDateString(this.locale(), {
            day: 'numeric', month: 'short', year: 'numeric'
        });

        return { days: days, text: `${age} (${stamp})` };
    },

    // Shopee listing titles are keyword soup written for their search engine,
    // not for reading: "Asus Laptop Intel Core i5 GAMING LAPTOP WITH NVIDIA
    // GRAPHICS, RAM 8GB# SSD 256GB# SCREEN SIZE 14 INCHES# WINDO" -- '#' used as
    // a separator, SHOUTING CASE, and truncated mid-word by the seller's own
    // character limit. Displaying that raw makes the catalogue look untrustworthy
    // even when the price is correct.
    //
    // This only tidies presentation. It never invents a spec and never changes
    // the price, so a shortened title cannot misrepresent the product.
    MODEL_NAME_MAX: 72,

    // Only this host may serve model thumbnails. Kept as a constant so the
    // allowed origin is stated once, matches the CSP img-src entry, and cannot
    // be widened by whatever data/models.json happens to contain.
    MODEL_IMAGE_HOST: 'https://down-my.img.susercontent.com/file/',

    // Lazada rows carry a full image URL. Only these hosts are accepted; they
    // match the CSP img-src entries and the fetch script's allow-list.
    LAZADA_IMAGE_HOSTS: ['my-live-01.slatic.net', 'filebroker-cdn.lazada.com.my', 'sg-test-11.slatic.net'],
    // Lazada tracking links (the getlink call answers on s.lazada.com.my).
    LAZADA_LINK_HOSTS: ['c.lazada.com.my', 's.lazada.com.my', 'www.lazada.com.my'],

    // A row without a shop field is a Shopee row: that is every row written
    // before Lazada arrived, and any cached copy of them.
    shopOf: function(m) {
        return m && m.shop === 'lazada' ? 'lazada' : 'shopee';
    },

    // Shopee rows: a bare image hash, where '_tn' is Shopee's thumbnail variant
    // (~40KB vs ~150KB for the full file). Lazada rows: imageUrl, only on an
    // allowed host, so a hostile models.json can't point a card anywhere else.
    // A bare string is still read as a Shopee hash (advisor cards pass one).
    modelImageUrl: function(m) {
        if (m && typeof m === 'object' && this.shopOf(m) === 'lazada') {
            if (typeof m.imageUrl !== 'string') return null;
            try {
                const u = new URL(m.imageUrl);
                return u.protocol === 'https:' && this.LAZADA_IMAGE_HOSTS.includes(u.hostname) ? u.href : null;
            } catch (e) {
                return null;
            }
        }
        const hash = m && typeof m === 'object' ? m.imageHash : m;
        if (typeof hash !== 'string' || !/^[A-Za-z0-9._-]{8,80}$/.test(hash)) return null;
        const base = this.state.modelImageBase || this.MODEL_IMAGE_HOST;
        return base + hash + '_tn';
    },

    // A url out of a JSON file becomes an href, so it is untrusted input. Parse
    // it and demand https + a real host of that shop (any *.shopee.com.my, or
    // exactly a Lazada tracking-link host): a string like "javascript:..." or a
    // lookalike host such as "shopee.com.my.evil.test" must never survive into
    // the DOM.
    safeShopUrl: function(raw, shop) {
        if (typeof raw !== 'string' || !raw) return null;
        let u;
        try {
            u = new URL(raw, window.location.origin);
        } catch (e) {
            return null;
        }
        if (u.protocol !== 'https:') return null;
        const host = u.hostname.toLowerCase();
        if (shop === 'lazada') return this.LAZADA_LINK_HOSTS.includes(host) ? u.href : null;
        // Shopee pick rows link through Involve Asia (docs/specs/shopee-picks.md).
        if (host === this.PICK_LINK_HOST) return u.href;
        if (host !== 'shopee.com.my' && !host.endsWith('.shopee.com.my')) return null;
        return u.href;
    },

    // Sellers decorate titles and shop names with emoji (🔥, 💻, 👩‍💻). The
    // site shows none (tests/browser/hallmark-fixes.cjs), so drop them, with the
    // joiners and variation selectors that glue them together.
    noEmoji: function(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\p{Emoji_Presentation}\u200D\uFE0F]/gu, ' ').replace(/\s+/g, ' ').trim();
    },

    tidyModelName: function(raw) {
        if (typeof raw !== 'string') return '';
        let s = this.noEmoji(raw)
            .replace(/#/g, ' ')          // seller's separator, not punctuation
            .replace(/\s*,\s*/g, ', ')
            .replace(/\s+/g, ' ')
            .trim();

        // De-shout token by token, not in runs. A run-based pass mangled real
        // model designators: "FX505D" became "Fx505D" and "MACBOOK AIR" came out
        // as the inconsistent "Macbook AIR", because whether a token got fixed
        // depended on how many caps happened to sit next to it.
        //
        // Two tokens are always left exactly as written:
        //   - anything containing a digit -- X360, G14, FX505D, i7-8500Y, 16GB
        //   - known acronyms and sub-brands
        // Everything else that is shouting gets title case.
        const KEEP = /^(RAM|SSD|HDD|SSHD|GPU|CPU|LED|LCD|USB|HD|FHD|UHD|QHD|IPS|OLED|NVME|EMMC|DDR|PC|TB|GB|MB|WIN|WIFI|BT|RTX|GTX|MX|AMD|HP|MSI|ROG|TUF|XPS|VGA|HDMI|SD|OS|2IN1|NEW)$/;
        s = s.split(' ').map(w => {
            const core = w.replace(/[^\w]/g, '');
            if (!core) return w;
            if (/\d/.test(core)) return w;               // model designator or spec
            if (!/^[A-Z]{2,}$/.test(core)) return w;      // not shouting
            if (KEEP.test(core)) return w;
            return w.charAt(0) + w.slice(1).toLowerCase();
        }).join(' ');

        // The seller's own character limit cuts titles mid-word ("... WINDO",
        // "... INCHE"). Dropping a dangling fragment is honest; keeping it makes
        // the listing look corrupted. Only applied to strings long enough to
        // actually have been truncated, and never to a token carrying a digit.
        const words = s.split(' ');
        if (s.length >= 60 && words.length > 4) {
            const last = words[words.length - 1];
            if (/^[A-Za-z]{3,}$/.test(last) &&
                !/^(pro|max|air|plus|lite|gen|inch|inches|black|white|grey|gray|silver|blue|red|new|used|ready|stock|laptop|notebook|warranty|sealed|official)$/i.test(last)) {
                words.pop();
            }
        }
        s = words.join(' ').replace(/[\s,;:\-]+$/, '');

        if (s.length > this.MODEL_NAME_MAX) {
            s = s.slice(0, this.MODEL_NAME_MAX).replace(/\s+\S*$/, '') + '…';
        }
        return s;
    },

    renderModels: function() {
        const grid = document.getElementById('model-grid');
        if (!grid) return;
        const q = ((document.getElementById('model-search') || {}).value || '').trim().toLowerCase();
        const sort = (document.getElementById('model-sort') || {}).value || 'clear';
        if (sort === 'clear' && this._modelSpecsWaiting && this.state.models.length) return; // still "Memuatkan…"
        const specs = this.state.modelSpecs; // unset until loaded, or if it failed

        const clean = this.state.modelDisplayNames || {};
        let rows = this.state.models.slice();
        // The raw Shopee title and the clean name both match.
        if (q) rows = rows.filter(m => m.name.toLowerCase().includes(q) || (clean[m.id] || '').toLowerCase().includes(q));
        const shopFilter = this.state.shopFilter || 'all';
        if (shopFilter !== 'all') rows = rows.filter(m => this.shopOf(m) === shopFilter);
        const shownName = (m) => clean[m.id] || this.tidyModelName(m.name) || m.name;
        rows.sort((a, b) => {
            if (sort === 'name') return shownName(a).localeCompare(shownName(b));
            if (sort === 'clear' && specs) {
                const byClear = SpecSuggest.clearFirst(b, specs[b.id]) - SpecSuggest.clearFirst(a, specs[a.id]);
                if (byClear) return byClear;
            }
            const pa = a.priceRm === null || a.priceRm === undefined ? Infinity : a.priceRm;
            const pb = b.priceRm === null || b.priceRm === undefined ? Infinity : b.priceRm;
            return sort === 'price-desc' ? pb - pa : pa - pb;
        });

        // The clean names arrive after the first render and rebuild the grid;
        // a keyboard user on a card stays on it instead of falling to <body>.
        const focused = document.activeElement && grid.contains(document.activeElement)
            ? document.activeElement.closest('.model-card') : null;
        const refocusId = focused ? focused.getAttribute('data-id') : null;
        // Which control on the card had focus (shop link, Kongsi, Bandingkan).
        const refocusPart = focused ? ['model-cta', 'model-share', 'model-compare', 'model-card-main']
            .find(c => document.activeElement.classList.contains(c)) : null;

        grid.textContent = '';
        if (!rows.length) {
            const p = document.createElement('p');
            p.className = 'muted-note';
            p.textContent = this.state.models.length
                ? tr('models.none-match')
                : this.state.modelsAllStale
                    ? tr('models.all-stale', { MODEL_MAX_AGE_DAYS: this.MODEL_MAX_AGE_DAYS })
                    : tr('models.none-yet');
            grid.appendChild(p);
            return;
        }

        const shown = Math.min(rows.length, this.state.modelsShown || this.MODEL_PAGE);
        rows.slice(0, shown).forEach(m => {
            // The whole card is the affiliate link when we have one: a shopper
            // aiming at the photo expects to land on the product, not to
            // discover only a small button underneath was clickable.
            const shop = this.shopOf(m);
            const shopLabel = shop === 'lazada' ? 'Lazada' : 'Shopee';
            const href = this.safeShopUrl(m.url, shop);
            // WhatsApp share spec: the card holds three controls (shop link,
            // Kongsi, Bandingkan), so it can't be one link any more (a link
            // can't contain buttons). The photo and name stay one shop link
            // for the mouse; "Lihat di …" is the named link for keyboards and
            // screen readers, so the photo link is skipped by both.
            const card = document.createElement('div');
            card.className = 'model-card' + (href ? ' model-card-link' : '');
            if (m.id !== undefined && m.id !== null) card.setAttribute('data-id', String(m.id));
            // noopener is required with target=_blank: without it the opened
            // page can reach back through window.opener. sponsored+nofollow
            // is the correct disclosure for a paid affiliate link.
            const shopLink = (cls) => {
                const a = document.createElement('a');
                a.className = cls;
                a.href = href;
                a.target = '_blank';
                a.rel = 'noopener noreferrer nofollow sponsored';
                // Counted for the mobile round (phone vs desktop listing clicks).
                // auxclick catches middle-click (new tab), like the chat cards.
                const counted = () => {
                    if (typeof advisor !== 'undefined' && advisor.track) advisor.track(m.pickId ? 'pick_shopee_click' : (shop === 'lazada' ? 'listing_lazada_click' : 'listing_shopee_click'), m.id == null ? undefined : String(m.id));
                };
                a.addEventListener('click', counted);
                a.addEventListener('auxclick', (e) => { if (e.button === 1) counted(); });
                return a;
            };
            let main = card;
            if (href) {
                main = shopLink('model-card-main');
                main.tabIndex = -1;
                main.setAttribute('aria-hidden', 'true');
                card.appendChild(main);
            }

            // The photo slot always exists, so rows stay aligned: a missing or
            // dead photo shows a neutral placeholder instead of collapsing.
            const thumbUrl = this.modelImageUrl(m);
            const fig = document.createElement('div');
            fig.className = 'model-thumb' + (thumbUrl ? '' : ' is-placeholder');
            main.appendChild(fig);
            if (thumbUrl) {
                const img = document.createElement('img');
                img.src = thumbUrl;
                // The photo is the seller's listing image and the name is right
                // beside it, so alt would only repeat the visible text. Empty alt
                // marks it decorative instead of making a screen reader read the
                // keyword-soup title twice.
                img.alt = '';
                img.loading = 'lazy';
                img.decoding = 'async';
                img.width = 300;
                img.height = 300;
                // A dead CDN hash must not leave a broken-image icon in the grid.
                img.addEventListener('error', () => { img.remove(); fig.classList.add('is-placeholder'); });
                fig.appendChild(img);
            }

            const h = document.createElement('h2');
            const displayName = clean[m.id];
            const tidy = displayName || this.tidyModelName(m.name);
            h.textContent = tidy || m.name;
            // Keep the seller's original wording reachable rather than throwing
            // it away: search still matches the raw string, and hovering shows
            // it, so tidying can never hide a spec the buyer was looking for.
            if (tidy && tidy !== m.name) h.title = m.name;
            main.appendChild(h);

            const price = document.createElement('p');
            price.className = 'model-price';
            price.textContent = (m.priceRm === null || m.priceRm === undefined)
                ? tr('models.no-price') : this.priceText(m.priceRm, m.priceFrom === true);
            // A used laptop says so by its price (the feed's seller title may
            // bury it).
            if (m.used === true) price.append(' ', this.el('span', { class: 'model-used', text: tr('models.used') }));
            main.appendChild(price);

            // RAM, storage, CPU (and a real GPU), or a plain "check at the
            // shop" when we don't know (docs/specs/cari-model.md).
            if (specs) {
                const spec = SpecSuggest.listingSpec(specs[m.id]);
                // An old row's own spec note, tidied, stands in when it has one.
                const parts = spec ? spec.parts : (m.specNote && !displayName ? this.tidySpecNote(m.specNote) : [tr('models.spec-unknown')]);
                main.appendChild(this.el('p', { class: 'model-spec', text: parts.join(', ') }));
                if (spec && spec.multi) main.appendChild(this.el('p', { class: 'model-variants', text: tr('models.several-options') }));
            }

            // Rating and sales count are the seller's own numbers, shown only
            // when Shopee actually reported them. A "0.0 ★" on a brand-new
            // listing reads as a bad product rather than as no data yet.
            const bits = [];
            // Clamped, not just checked for >0. A rating is on a 0-5 scale, so a
            // stored 99 is corrupt data, and rendering "★ 99.0" would present
            // that corruption to the reader as if it were a real score.
            // Lazada's feed has no rating or sales count to show.
            if (shop === 'shopee' && typeof m.ratingStar === 'number' && m.ratingStar > 0) {
                bits.push(`★ ${Math.min(5, m.ratingStar).toFixed(1)}`);
            }
            if (shop === 'shopee' && typeof m.sold === 'number' && m.sold > 0) {
                bits.push(tr('models.sold', { sold: this.formatSold(m.sold) }));
            }
            if (bits.length) {
                const meta = document.createElement('p');
                meta.className = 'model-meta meta-row is-one-line';
                this.append(meta, this.metaParts(bits));
                main.appendChild(meta);
            }

            if (m.shopName) {
                const shop = document.createElement('p');
                shop.className = 'model-shop';
                shop.textContent = this.noEmoji(m.shopName);
                main.appendChild(shop);
            }

            // "Lihat di …" (full width), then Kongsi and Bandingkan (WhatsApp
            // share spec). Phones put the three in one row.
            const name = tidy || m.name;
            const actions = document.createElement('div');
            actions.className = 'model-actions';
            if (href) {
                const cta = shopLink('btn-secondary model-cta');
                // Phones have room for the shop's name only; the label says the rest.
                cta.append(this.shopIcon(shop, 20), this.el('span', null, [this.el('span', { class: 'cta-long', text: tr('models.view-on') }), shopLabel]));
                cta.setAttribute('aria-label', tr('models.open-on-aria', { name, shopLabel }));
                actions.appendChild(cta);
                actions.appendChild(this.shareButton({
                    name: name, priceRm: m.priceRm, priceFrom: m.priceFrom, used: m.used, shop: shop, url: href,
                    date: this.state.modelShopDate && this.state.modelShopDate[shop],
                    specs: (this.state.modelSpecs || {})[m.id]
                }, 'btn-secondary model-share', 'listing_share'));
            }
            if (m.id !== undefined && m.id !== null) {
                const cid = this.COMPARE_LISTING_PREFIX + String(m.id);
                const on = this.state.compareList.includes(cid);
                const spec = (this.state.modelSpecs || {})[m.id] || {};
                const btn = this.el('button', {
                    type: 'button', class: 'btn-secondary model-compare', 'aria-pressed': on ? 'true' : 'false',
                    'data-act': 'listing-compare', 'data-id': String(m.id)
                });
                // Phones say just "Bandingkan"; pressed shows with a tick and colour.
                btn.append(this.lineIcon(on ? 'check' : 'compare', 'cta-icon'),
                    this.el('span', null, on ? [this.el('span', { class: 'cta-long', text: tr('models.in-compare-prefix') }), tr('nav.compare')] : tr('nav.compare')));
                btn.setAttribute('aria-label', on ? tr('models.compare-remove-aria', { name }) : tr('models.compare-add-aria', { name }));
                this._listingForCompare = this._listingForCompare || {};
                this._listingForCompare[m.id] = {
                    id: cid, name: name, priceRm: m.priceRm, url: href, shop: shop,
                    imageUrl: m.imageUrl, imageHash: m.imageHash,
                    cpu: spec.cpu, gpu: spec.gpu, ramGb: spec.ramGb, storageGb: spec.storageGb
                };
                actions.appendChild(btn);
            }
            if (actions.childNodes.length) card.appendChild(actions);
            grid.appendChild(card);
        });
        if (refocusId !== null) {
            const again = [...grid.querySelectorAll('.model-card')].find(c => c.getAttribute('data-id') === refocusId);
            const part = again && (again.querySelector('.' + (refocusPart || 'model-cta')) || again.querySelector('a, button'));
            if (part) part.focus();
        }

        this.renderModelMore(rows.length, shown);
        if (typeof Motion !== 'undefined') Motion.reveal(grid.querySelectorAll('.model-card'));
    },

    // States the cap and offers the way past it. Both halves matter: the count
    // makes the truncation honest, the button makes it not a dead end.
    renderModelMore: function(total, shown) {
        const box = document.getElementById('model-more');
        if (!box) return;
        box.textContent = '';
        if (shown >= total) return;

        box.appendChild(this.el('p', {
            class: 'muted-note',
            // aria-live so a keyboard user who presses the button hears the new
            // count instead of silently landing further down a longer list.
            'aria-live': 'polite',
            text: tr('models.showing', { shown, total })
        }));
        box.appendChild(this.el('button', {
            type: 'button',
            class: 'btn-secondary',
            'data-act': 'models-more',
            text: tr('models.show-more', { n: Math.min(this.MODEL_PAGE, total - shown) })
        }));
    },

    // Semua / Shopee / Lazada. A new filter is a new list, so paging resets.
    setShopFilter: function(shop) {
        this.state.shopFilter = shop === 'shopee' || shop === 'lazada' ? shop : 'all';
        document.querySelectorAll('[data-act="shop-filter"]').forEach(b =>
            b.setAttribute('aria-pressed', b.getAttribute('data-arg') === this.state.shopFilter ? 'true' : 'false'));
        this.renderModelsFromInput();
    },

    // --- Shopee picks (docs/specs/shopee-picks.md) ------------------------
    // Hand-chosen listings from data/shopee-picks.json, chosen on fit, never on
    // commission. Priced picks are ordinary rows in the model list, with no
    // tag or commission line. Links only on invl.me (Involve Asia).
    PICK_LINK_HOST: 'invl.me',
    // A pick's price is shown only within this many hours of its last check,
    // counted from the real check time (scheduled runs can start late).
    PICK_PRICE_MAX_AGE_HOURS: 48,

    pickPriceFresh: function(iso) {
        const ts = typeof iso === 'string' ? Date.parse(iso) : NaN;
        if (!Number.isFinite(ts)) return false;
        const hours = (Date.now() - ts) / 3600000;
        return hours >= -1 && hours <= this.PICK_PRICE_MAX_AGE_HOURS;
    },

    safePickUrl: function(raw) {
        if (typeof raw !== 'string' || !raw) return null;
        let u;
        try { u = new URL(raw); } catch (e) { return null; }
        return u.protocol === 'https:' && u.hostname.toLowerCase() === this.PICK_LINK_HOST ? u.href : null;
    },

    // "Dari RM X" when the price is the cheapest variant's (priceFrom), else
    // the plain price (docs/specs/shopee-picks.md, Whole feed).
    priceText: function(priceRm, from) {
        const p = this.formatPrice(priceRm);
        return from ? tr('models.from', { price: p }) : p;
    },

    showMoreModels: function() {
        this.state.modelsShown = (this.state.modelsShown || this.MODEL_PAGE) + this.MODEL_PAGE;
        this.renderModels();
    },

    // A new query or sort order is a new list, so the page count resets. Without
    // this, expanding to 180 and then searching shows 180 of the new results --
    // the visitor never asked for that, and the "Papar 60 lagi" affordance they
    // last used would appear to have applied itself to a search they had not run
    // yet.
    renderModelsFromInput: function() {
        this.state.modelsShown = this.MODEL_PAGE;
        this.renderModels();
    },

    // --- Navigation & routing ---
    //
    // Every view is addressable. Before this, all seven tabs lived at "/", so a
    // refresh dumped the visitor back on the dashboard, Back left the site
    // entirely, and a link to a comparison could not be sent to anyone -- which
    // is fatal for a page whose whole job is helping a student show a shortlist
    // to whoever is paying.
    //
    // Hash routing, not History pushState. The site is served as static files
    // from Netlify; a real path like /compare would 404 on refresh unless a
    // rewrite rule is added, and a rewrite that maps everything to index.html
    // also swallows genuine 404s. A hash never reaches the server, so refresh
    // and deep links work with no hosting config at all.
    ROUTES: {
        dashboard: 'dashboard',
        explore: 'explore',
        share: 'share',
        quickmatch: 'quickmatch',
        compare: 'compare',
        qa: 'qa',
        leaderboard: 'leaderboard'
    },

    DEFAULT_TAB: 'dashboard',

    // #/explore/models -> {tab:'explore', sub:'models', id:null}
    // #/explore/shops/rk-1 -> {tab:'explore', sub:'shops', id:'rk-1'}
    // #/qa/q-3         -> {tab:'qa', sub:null, id:'q-3'}
    parseHash: function(raw) {
        const h = String(raw || '').replace(/^#\/?/, '');
        if (!h) return { tab: this.DEFAULT_TAB, sub: null, id: null };
        // decodeURIComponent THROWS on a malformed escape -- "#/%%%" raised
        // URIError and took the whole router down with it, so the page was left
        // on whatever view it happened to be showing with no view change and an
        // uncaught exception in the console. A bad URL must degrade to the
        // default route, never throw.
        const parts = h.split('/').filter(Boolean).map(p => {
            try {
                return decodeURIComponent(p);
            } catch (e) {
                return p;
            }
        });
        // The Leaderboard page is back (2026-12-05): Utama is the hero only.
        // Old links with anything after #/leaderboard land on it too.
        if (parts[0] === 'leaderboard') return { tab: 'leaderboard', sub: null, id: null, alias: parts.length > 1 };
        const tab = this.ROUTES[parts[0]] ? parts[0] : this.DEFAULT_TAB;
        let sub = null;
        let id = null;
        if (tab === 'explore') {
            sub = ['reviews', 'shops', 'models'].includes(parts[1]) ? parts[1] : null;
            if (sub === 'shops' && parts[2]) id = parts[2];
        } else if (tab === 'qa' && parts[1]) {
            id = parts[1];
        } else if ((tab === 'compare' || tab === 'quickmatch') && parts[1]) {
            id = parts[1];
        }
        return { tab, sub, id };
    },

    buildHash: function(tab, extra) {
        let h = '#/' + tab;
        if (extra) h += '/' + encodeURIComponent(extra);
        return h;
    },

    // Called on load and on every back/forward. The URL is the single source of
    // truth for which view is showing, so there is no way for the address bar and
    // the screen to disagree.
    applyRoute: function() {
        const r = this.parseHash(window.location.hash);
        const apply = () => {
            this.showTab(r.tab);
            if (r.tab === 'explore' && r.sub) this.switchSubtab(r.sub, { silent: true });
            else if (r.tab === 'explore') this.applyDefaultSubtab();
            if (r.sub === 'shops' && r.id) this.startFromPartner(r.id);
            if (r.tab === 'compare' && r.id) this.applyShortlistFromToken(r.id);
            if (r.tab === 'qa' && r.id) this.focusQuestion(r.id);
            if (r.tab === 'quickmatch') this.routeQuickMatch(r.id);
        };
        // Rewrite the alias in place: no extra history entry, and no
        // hashchange (replaceState never fires one).
        if (r.alias) history.replaceState(null, '', this.buildHash(r.tab));
        // Changing tab cross-fades (motion round). Not on the first route,
        // where there is nothing to fade from, and not under reduced motion.
        // The whole route runs inside the transition so the sub-steps above
        // still happen after the view is shown.
        const fade = this._routedOnce && typeof document.startViewTransition === 'function'
            && !(typeof Motion !== 'undefined' && Motion.reduced())
            && r.tab !== this.state.activeTab;
        this._routedOnce = true;
        if (fade) {
            // A quicker tab change skips this fade: its `ready` then rejects
            // ("Transition was skipped"), which is expected. `finished` still
            // reports an error thrown inside apply().
            const vt = document.startViewTransition(apply);
            if (vt && vt.ready) vt.ready.catch(() => {});
        } else apply();
    },

    initRouting: function() {
        // The podium is an island: it makes the place, this fills it.
        document.addEventListener('siswaspec:podium-empty', e => e.detail.appendChild(this.emptyPal('idle', 'podium')));
        window.addEventListener('hashchange', () => this.applyRoute());
        if (!window.location.hash) {
            // Normalise "/" to "#/dashboard" with replaceState so the visitor's
            // first Back press leaves the site instead of landing on a bare "/"
            // that renders the same thing.
            history.replaceState(null, '', this.buildHash(this.DEFAULT_TAB));
        }
        this.applyRoute();
    },

    // Writes the URL, which triggers applyRoute via hashchange. Use this from UI
    // handlers; use showTab() only from applyRoute to avoid a navigation loop.
    switchTab: function(tabName, extra) {
        if (this._openSheet) this.closeSheet();
        const tab = this.ROUTES[tabName] ? tabName : this.DEFAULT_TAB;
        const next = this.buildHash(tab, extra);
        if (window.location.hash === next) {
            // Same URL: hashchange will not fire, so render directly. Clicking
            // the active tab still has to close the mobile menu.
            this.applyRoute();
            return;
        }
        window.location.hash = next;
    },

    showTab: function(tabName) {
        // Every route change closes an open sheet, Back included: a sheet left
        // open inside a hidden view would lock the page with no way out.
        if (this._openSheet) this.closeSheet();
        if (typeof ReviewPhoto !== 'undefined') ReviewPhoto.closeView();
        if (typeof ReviewWall !== 'undefined') ReviewWall.close();
        if (typeof ShareSheet !== 'undefined') ShareSheet.close();
        this.clearShareDone(); // Kongsi opened again starts with its form
        const tab = this.ROUTES[tabName] ? tabName : this.DEFAULT_TAB;
        const view = document.getElementById(`view-${tab}`);
        const btn = document.getElementById(`tab-${tab}`);
        if (!view) return;
        const bar = document.getElementById('shortlist-bar');
        if (bar) bar.classList.toggle('is-on-compare', tab === 'compare');
        // One hero_view per page load, the first time the Dashboard shows, so
        // the redesign can compare questions per view (hero redesign spec).
        if (tab === 'dashboard' && !this._heroViewCounted && typeof advisor !== 'undefined' && advisor.enabled()) {
            this._heroViewCounted = true;
            advisor.track('hero_view');
        }

        document.querySelectorAll('.view-section').forEach(el => el.classList.add('hidden'));
        document.querySelectorAll('.nav-tab').forEach(el => {
            el.classList.remove('active');
            // aria-current tells a screen reader which nav item is the current
            // page. 'active' is a CSS class and conveys nothing to assistive tech.
            el.removeAttribute('aria-current');
        });

        view.classList.remove('hidden');
        if (btn) {
            btn.classList.add('active');
            btn.setAttribute('aria-current', 'page');
        }

        // theme.js showed the linked page before this file arrived; from here
        // on the .hidden class decides.
        document.documentElement.removeAttribute('data-first');

        this.setBottomNavCurrent(tab);
        this.state.activeTab = tab;
        if (tab === 'compare' || tab === 'qa' || tab === 'leaderboard') this.loadMascot();
        // Back to Utama with a Chat thread: open on the latest question
        // (hero redesign spec, "Chat thread"); every other page starts at the top.
        const toThread = tab === 'dashboard' && typeof advisor !== 'undefined' && advisor.enabled() && advisor.scrollToLatest();
        if (!toThread) window.scrollTo({ top: 0, behavior: 'smooth' });

        this.closeMenu();

        // Specific tab renders
        if (tab === 'explore') this.renderExploreView();
        if (tab === 'compare') this.renderCompareView();
        if (tab === 'leaderboard') this.renderDashboard();
    },

    // The hamburger toggled a CSS class and nothing else, so assistive tech had
    // no way to know the menu had opened -- the button read the same collapsed or
    // expanded. aria-expanded is the state; the label says what the press does.
    setMenu: function(open) {
        const navTabs = document.getElementById('nav-tabs');
        const btn = document.querySelector('.menu-toggle');
        if (navTabs) navTabs.classList.toggle('show', open);
        if (btn) {
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
            btn.setAttribute('aria-label', open ? tr('nav.close-menu') : tr('nav.open-menu'));
        }
    },

    toggleMenu: function() {
        const navTabs = document.getElementById('nav-tabs');
        this.setMenu(!(navTabs && navTabs.classList.contains('show')));
    },

    closeMenu: function() {
        const navTabs = document.getElementById('nav-tabs');
        if (navTabs && navTabs.classList.contains('show')) this.setMenu(false);
    },

    // --- Theme ---
    // All storage, theme-color bookkeeping and matchMedia guards live in
    // theme.js, which must run before first paint. This file only drives the
    // button and mirrors the resulting state back into the markup. Duplicating
    // the localStorage try/catch here would give two places to keep in sync.
    initTheme: function() {
        this.syncThemeToggle();
        // theme.js cannot call into this file directly: app.js declares
        // `const app`, which never lands on window. It dispatches an event
        // instead, and this is the other half of that contract.
        document.addEventListener('siswatheme:change', () => this.syncThemeToggle());
    },

    // Page language for dates and sorting: 'ms-MY' or 'en-MY' (i18n.js).
    locale: function() {
        return (window.I18n && I18n.locale) || 'ms-MY';
    },

    toggleTheme: function() {
        if (!window.SiswaTheme) return;
        window.SiswaTheme.toggle();
        this.syncThemeToggle();
    },

    // Called after a toggle AND from theme.js when the OS scheme changes while
    // the visitor has expressed no preference, so the button never disagrees
    // with the page it controls.
    syncThemeToggle: function() {
        const btn = document.getElementById('theme-toggle');
        if (!btn || !window.SiswaTheme) return;

        const isDark = window.SiswaTheme.current() === 'dark';

        // aria-pressed carries the state; the accessible name stays fixed at
        // "Mod gelap" so it does not mutate under a screen reader mid-press.
        btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');

        const icon = document.getElementById('theme-toggle-icon');
        // Show the destination, not the current state: in dark mode the button
        // offers the sun, because that is what pressing it does.
        if (icon) icon.replaceChildren(this.lineIcon(isDark ? 'sun' : 'moon'));
    },

    // --- Utility ---
    // Form values are stored as the user typed them. There is deliberately no
    // HTML-escaping helper in this file: escaping on input meant the same text
    // got escaped again at render, and the entities accumulated on every save.
    // Safety comes from how the DOM is built (el/append, textContent,
    // setAttribute) -- user text is never handed to an HTML parser.
    // `max` is not optional decoration: maxlength on the input is a UI hint a
    // visitor can strip in devtools. Without a cap here an oversized value went
    // into state, into storage and into the POST body, and was only shortened
    // when read back -- so what the server stored and what the page showed
    // disagreed until the next reload. Cap at the same limit the read path uses.
    fieldValue: function(id, max) {
        const node = document.getElementById(id);
        const raw = node && typeof node.value === 'string' ? node.value : '';
        const capped = typeof max === 'number' ? raw.slice(0, max) : raw;
        return capped.trim();
    },

    // Ids come from stored/API data, so they can contain anything -- quotes,
    // backslashes, even newlines. Building a CSS attribute selector out of that
    // means getting the escaping exactly right (the previous code used HTML
    // entity escaping, which is simply the wrong grammar and silently failed to
    // match). Comparing attribute values directly sidesteps the question: there
    // is no selector string to malform.
    showVote: function(sub) {
        // The list and an open review can both show this button.
        document.querySelectorAll('.btn-helpful[data-id]').forEach(btn => {
            if (btn.getAttribute('data-id') !== String(sub.id)) return;
            btn.classList.toggle('voted', this.state.helpfulVotes.has(sub.id));
            btn.querySelector('.help-count').textContent = sub.helpfulCount;
        });
    },

    formatPrice: function(rm) {
        return 'RM ' + parseInt(rm).toLocaleString('en-MY');
    },

    // Shopee's own shorthand for sales volume. "4k+" on a card is easier to
    // scan than "4000", and it matches what the shopper sees when they land on
    // the product page, so the two numbers do not look like they disagree.
    formatSold: function(n) {
        const v = parseInt(n, 10);
        if (!Number.isFinite(v) || v <= 0) return '';
        if (v >= 1000000) return Math.floor(v / 1000000) + tr('models.sold-million');
        if (v >= 1000) return Math.floor(v / 1000) + 'k+';
        return String(v);
    },

    // Stars are decoration, not data, so they are built as elements rather than
    // an HTML string. Returns a fragment; callers append it.
    renderStars: function(rating) {
        const n = Math.min(5, Math.max(0, parseInt(rating, 10) || 0));
        const frag = document.createDocumentFragment();
        const full = document.createElement('span');
        full.style.color = 'var(--gold)';
        full.textContent = '★'.repeat(n);
        const empty = document.createElement('span');
        empty.style.color = 'var(--text-secondary)';
        empty.textContent = '☆'.repeat(5 - n);
        frag.appendChild(full);
        frag.appendChild(empty);
        return frag;
    },

    generateId: function() {
        return 'id-' + Math.random().toString(36).substr(2, 9);
    },

    // --- DOM construction helpers ----------------------------------------
    // Every render path builds elements and assigns user data through
    // textContent / setAttribute. Nothing interpolates data into an HTML
    // string, so there is no escaping step to forget and no way for stored
    // text to be parsed as markup. This is why the app stores raw text:
    // escaping at rest would show up as literal "&amp;" on screen here.

    // Line icons (24px grid, 2px stroke, the bottom bar's style) instead of
    // emoji, which look different on every phone (Hallmark audit 2026-12-05).
    // Decorative: aria-hidden, the text beside each one says what it is.
    LINE_ICONS: {
        laptop:    [['rect', { x: 4, y: 5, width: 16, height: 11, rx: 1 }], ['path', { d: 'M2 19h20' }]],
        // WhatsApp share: a chat bubble with a handset, drawn in the site's line style.
        whatsapp:  [['path', { d: 'M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z' }],
                    ['path', { d: 'M9 8.6c0 3 2.4 5.9 5.6 6.4l1.2-1.3-1.8-1-.9.8a4.6 4.6 0 0 1-2.4-2.4l.8-.9-1-1.8z' }]],
        eye:       [['path', { d: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z' }], ['circle', { cx: 12, cy: 12, r: 2.8 }]],
        check:     [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
        chevron:   [['path', { d: 'M6 9l6 6 6-6' }]],
        pin:       [['path', { d: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z' }], ['circle', { cx: 12, cy: 10, r: 2.5 }]],
        go:        [['path', { d: 'M21 3L3 10.5l7.5 3L13.5 21z' }]],
        map:       [['path', { d: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' }]],
        phone:     [['path', { d: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z' }]],
        compare:   [['path', { d: 'M8 3v18' }], ['path', { d: 'M16 3v18' }], ['path', { d: 'M3 8h5' }], ['path', { d: 'M16 16h5' }]],
        wrench:    [['path', { d: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z' }]],
        palette:   [['path', { d: 'M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 21 9.8C21 6 17 3 12 3z' }],
                    ['circle', { cx: 7.5, cy: 11, r: 1 }], ['circle', { cx: 10, cy: 7, r: 1 }], ['circle', { cx: 15, cy: 7, r: 1 }]],
        briefcase: [['rect', { x: 3, y: 7, width: 18, height: 13, rx: 2 }], ['path', { d: 'M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }], ['path', { d: 'M3 13h18' }]],
        cloud:     [['path', { d: 'M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.6 4.2 4.2 0 0 0 7 18z' }]],
        monitor:   [['rect', { x: 3, y: 4, width: 18, height: 12, rx: 1 }], ['path', { d: 'M8 20h8M12 16v4' }]],
        external:  [['path', { d: 'M14 4h6v6' }], ['path', { d: 'M20 4l-9 9' }], ['path', { d: 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }]],
        thumb:     [['path', { d: 'M7 10v11' }], ['path', { d: 'M7 10l4-8a3 3 0 0 1 3 3v4h5.5a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.1 21H7' }], ['path', { d: 'M3 10h4v11H3z' }]],
        star:      [['path', { d: 'M12 3l2.6 5.8 6.4.7-4.8 4.3 1.4 6.2L12 16.8 6.4 20l1.4-6.2L3 9.5l6.4-.7z' }]],
        swap:      [['path', { d: 'M7 7h11l-3-3M17 17H6l3 3' }]],
        moon:      [['path', { d: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z' }]],
        sun:       [['circle', { cx: 12, cy: 12, r: 4 }], ['path', { d: 'M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4' }]],
        // Quick Match course and priority icons (docs/specs/quickmatch-premium.md),
        // after Lucide (ISC), redrawn in this set's format. THIRD_PARTY.md.
        code:      [['path', { d: 'M16 18l6-6-6-6' }], ['path', { d: 'M8 6l-6 6 6 6' }]],
        chart:     [['path', { d: 'M3 3v18h18' }], ['path', { d: 'M18 17V9M13 17V5M8 17v-3' }]],
        building:  [['path', { d: 'M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18z' }], ['path', { d: 'M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2' }],
                    ['path', { d: 'M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2' }], ['path', { d: 'M10 6h4M10 10h4M10 14h4M10 18h4' }]],
        pen:       [['path', { d: 'M12 19l7-7 3 3-7 7-3-3z' }], ['path', { d: 'M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z' }], ['path', { d: 'M2 2l7.6 7.6' }], ['circle', { cx: 11, cy: 11, r: 2 }]],
        film:      [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 2 }], ['path', { d: 'M7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4' }]],
        stethoscope: [['path', { d: 'M5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 12 0V4a2 2 0 0 0-2-2h-1' }], ['path', { d: 'M8 15v1a6 6 0 0 0 12 0v-4' }], ['circle', { cx: 20, cy: 10, r: 2 }]],
        sparkles:  [['path', { d: 'M12 3l-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z' }]],
        zap:       [['path', { d: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z' }]],
        scale:     [['path', { d: 'M16 16l3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1z' }], ['path', { d: 'M2 16l3-8 3 8c-.9.7-1.9 1-3 1s-2.1-.3-3-1z' }],
                    ['path', { d: 'M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2' }]],
        // Peer summary strip and card badge; after Lucide "users" (ISC).
        users:     [['path', { d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }], ['circle', { cx: 9, cy: 7, r: 4 }],
                    ['path', { d: 'M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' }]],
        share:     [['path', { d: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7' }]],
        store:     [['path', { d: 'M4 10v10h16V10M3 10l1.5-6h15L21 10a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5' }]],
        minus:     [['path', { d: 'M5 12h14' }]],
        plus:      [['path', { d: 'M5 12h14M12 5v14' }]]
    },

    // Short facts as separate spans in a .meta-row (spaced by CSS), instead
    // of one string joined with " · " (Hallmark audit 2026-12-05).
    metaParts: function(parts) {
        return parts.filter(p => p !== null && p !== undefined && p !== '').map(t => this.el('span', { class: 'meta-part', text: t }));
    },

    // Shopee spec hints arrive in capitals ("I7-13620", "RYZEN9", "ULTRA7",
    // "RAM 16GB · SSD 1TB"). Split them and give chips their real names.
    tidySpecNote: function(note) {
        const chip = (t) => {
            let m;
            if ((m = /^(?:CORE ?)?I([3579])(-\w+)?$/i.exec(t))) return `Core i${m[1]}${m[2] || ''}`;
            if ((m = /^RYZEN ?(\d)(.*)$/i.exec(t))) return `Ryzen ${m[1]}${m[2]}`;
            if ((m = /^(?:CORE ?)?ULTRA ?(\d)(.*)$/i.exec(t))) return `Core Ultra ${m[1]}${m[2]}`;
            if ((m = /^M([1-4])(.*)$/i.exec(t))) return `Apple M${m[1]}${m[2]}`;
            return t;
        };
        return String(note || '').split(/\s*[·|,]\s*/).map(s => s.trim()).filter(Boolean).map(chip);
    },

    lineIcon: function(name, cls) {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        const base = { 'aria-hidden': 'true', focusable: 'false', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
            'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
        if (cls) base.class = cls;
        Object.keys(base).forEach(k => svg.setAttribute(k, String(base[k])));
        (this.LINE_ICONS[name] || []).forEach(([tag, attrs]) => {
            const n = document.createElementNS(NS, tag);
            Object.keys(attrs).forEach(k => n.setAttribute(k, String(attrs[k])));
            svg.appendChild(n);
        });
        return svg;
    },

    // ---- Shop and WhatsApp logos (docs/specs/shop-icons.md) ---------------
    // Icons8 PNGs from our own site, credited in the footer. Always next to the
    // shop name or "WhatsApp" in text, so alt is empty; a logo that fails to
    // load is removed and only the text shows.
    SHOP_ICONS: ['shopee', 'lazada', 'whatsapp'],
    shopIcon: function(name, size) {
        if (!this.SHOP_ICONS.includes(name)) return null;
        const px = size === 16 ? 16 : 20;
        const img = this.el('img', {
            class: 'shop-icon' + (px === 16 ? ' shop-icon-sm' : ''), src: '/assets/icons/' + name + '.png',
            alt: '', width: px, height: px, decoding: 'async'
        });
        this.dropIfBroken(img);
        return img;
    },
    dropIfBroken: function(img) {
        if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) { img.remove(); return; }
        img.addEventListener('error', () => img.remove(), { once: true });
    },

    // ---- Sharing one laptop (docs/specs/listing-share.md) ------------------
    // "Kongsi" on Cari Model and chat cards opens the Kongsi sheet: a friend's
    // side and a seller's side. `event` is the start of the counted name.
    SITE_URL: 'https://siswaspecs.com',
    shareButton: function(o, cls, event) {
        const name = String(o.name || '').replace(/\s+/g, ' ').trim();
        const btn = this.el('button', { type: 'button', class: cls, 'aria-haspopup': 'dialog', 'aria-label': tr('lst.share-aria', { name }) },
            [this.lineIcon('share', 'cta-icon'), tr('wa.share')]);
        btn.addEventListener('click', () => {
            this.loadShare('/listing-share.js').then(() => ListingShare.open(Object.assign({ event: event }, o)))
                .catch(() => this.showToast(tr('qms.load-failed')));
        });
        return btn;
    },

    // Bandingkan on a Teroka card: in, or out again.
    toggleListingCompare: function(modelId) {
        const l = this._listingForCompare && this._listingForCompare[modelId];
        if (!l) return;
        if (this.state.compareList.includes(l.id)) {
            this.toggleCompare(l.id, false);
            this.renderCompareView();
        } else {
            const before = this.state.compareList.length;
            const clean = this.coerceCompareListing(l);
            if (!clean) { this.showToast(tr('compare.no-price')); return; }
            if (before >= this.COMPARE_MAX) {
                this.showToast(tr('compare.max', { COMPARE_MAX: this.COMPARE_MAX }));
                return;
            }
            this.state.compareListings[clean.id] = clean;
            this.toggleCompare(clean.id, true);
            this.renderCompareView();
            if (typeof advisor !== 'undefined' && advisor.track) advisor.track('listing_compare_add');
        }
        this.renderModels();
    },

    // el('div', { class: 'card', 'data-id': id }, 'text' | node | [children])
    el: function(tag, attrs, children) {
        const node = document.createElement(tag);
        if (attrs) {
            Object.keys(attrs).forEach(k => {
                const v = attrs[k];
                if (v === null || v === undefined || v === false) return;
                if (k === 'text') { node.textContent = v; return; }
                if (k === 'style') { node.setAttribute('style', v); return; }
                node.setAttribute(k, v === true ? '' : String(v));
            });
        }
        this.append(node, children);
        return node;
    },

    // Accepts a string (becomes a text node, never parsed as HTML), a node,
    // or a nested array of either.
    //
    // null/undefined/false/''/true are skipped, so a guard that lands on one of
    // those contributes nothing.
    //
    // A numeric 0 is NOT skipped, because 0 is real data (a count, a price) and
    // silently dropping it would be worse than printing it. That means
    // `cond && node` is unsafe whenever cond can be 0: the expression yields 0
    // and this function renders "0" mid-output. Write `cond ? node : null` at
    // call sites instead; that is the actual guarantee, not this skip list.
    append: function(parent, children) {
        if (children === null || children === undefined ||
            children === false || children === true || children === '') return parent;
        if (Array.isArray(children)) {
            children.forEach(c => this.append(parent, c));
            return parent;
        }
        if (children instanceof Node) parent.appendChild(children);
        else parent.appendChild(document.createTextNode(String(children)));
        return parent;
    },

    // `action` ({label, onClick}) adds one button, e.g. Batal (undo), and keeps
    // the toast up longer so there's time to press it.
    // Toasts are Sonner (the toaster island) once it has mounted; until then,
    // or if it failed to load, the old #toast below (ADR 0007).
    toasterReady: function() {
        const host = document.querySelector('[data-island="toaster"]');
        return !!host && host.dataset.islandState === 'mounted';
    },

    showToast: function(message, action) {
        if (typeof ReviewWall !== 'undefined' && ReviewWall.say(message)) return;
        const withAction = !!(action && action.label && typeof action.onClick === 'function');
        if (this.toasterReady()) {
            document.dispatchEvent(new CustomEvent('siswaspec:toast', { detail: {
                message, duration: withAction ? 8000 : 3000, // a button: 8s (owner, 2026-12-08)
                action: withAction ? { label: action.label, onClick: action.onClick } : undefined,
            } }));
            return;
        }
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
        if (action && action.label && typeof action.onClick === 'function') {
            const btn = this.el('button', { type: 'button', class: 'toast-action', text: action.label });
            btn.addEventListener('click', () => {
                if (this._toastTimer) clearTimeout(this._toastTimer);
                toast.classList.remove('show');
                btn.remove();
                action.onClick();
            }, { once: true });
            toast.appendChild(document.createTextNode(' '));
            toast.appendChild(btn);
        }
        toast.classList.add('show');
        this._toastTimer = setTimeout(() => toast.classList.remove('show'), action ? 8000 : 3000);
    },

    _toastTimer: null,

    // Closes whatever toast is showing (a new question retires "Kembali ke perbualan").
    hideToast: function() {
        if (this.toasterReady()) document.dispatchEvent(new CustomEvent('siswaspec:toast-hide', { detail: {} }));
        const toast = document.getElementById('toast');
        if (!toast) return;
        if (this._toastTimer) clearTimeout(this._toastTimer);
        const btn = toast.querySelector('.toast-action');
        if (btn) btn.remove();
        toast.classList.remove('show');
    },

    // --- Dashboard ---
    renderDashboard: function() {
        // Real numbers only. "–" while the API has not answered or is down, and
        // for the average when there is nothing to average.
        const ready = this.state.reviewsStatus === 'ok';
        const subs = this.state.allSubmissions;
        const reviewsCount = ready ? subs.length : '–';
        const unis = ready ? new Set(subs.map(s => s.university)).size : '–';
        const avgRating = ready && subs.length
            ? (subs.reduce((acc, s) => acc + s.rating, 0) / subs.length).toFixed(1)
            : '–';

        // A re-render with the same value leaves a running count-up alone (the
        // Dashboard renders twice on load); a new value replaces it.
        const setStat = (id, value) => {
            const el = document.getElementById(id);
            const counting = el.querySelector('.sr-only');
            if (counting && counting.textContent === String(value)) return;
            el.textContent = value;
        };
        // No reviews yet: the row would read 0, 0, –. The podium and the
        // Leaderboard's empty-state card already say so, with the way to add
        // one (site audit, D4). Loading or down, it stays, showing "–".
        const statsRow = document.querySelector('#view-leaderboard .stats-row');
        if (statsRow) statsRow.classList.toggle('hidden', ready && subs.length === 0);
        setStat('stat-reviews', reviewsCount);
        this.renderStatsNote();
        setStat('stat-universities', unis);
        setStat('stat-rating', avgRating);
        if (typeof Motion !== 'undefined') {
            Motion.countUp(document.getElementById('stat-reviews'));
            Motion.countUp(document.getElementById('stat-universities'));
            Motion.countUp(document.getElementById('stat-rating'), { decimals: 1 });
        }

        this.renderLeaderboard();
        // The Review strip on Utama follows the same Reviews.
        if (typeof reviewStrip !== 'undefined') reviewStrip.render(this.state);
    },

    handleSearch: function() { this.renderExploreView(); },
    handleFilter: function() {
        // formatPrice for the same reason as the Quick Match slider: this was the
        // other place printing "RM10000" instead of "RM 10,000".
        const val = document.getElementById('filter-budget').value;
        document.getElementById('budget-display').textContent = this.formatPrice(val);
        this.renderExploreView();
    },
    handleSort: function() { this.renderExploreView(); },

    // ---- Teroka on phone (UI/UX spec, Phase 3c) -------------------------
    // Below this width the filters live in a bottom sheet behind "Tapis".
    SHEET_QUERY: '(max-width: 640px)',
    BUDGET_MAX: 10000,

    activeFilters: function() {
        const out = [];
        const cat = document.getElementById('filter-category').value;
        const brand = document.getElementById('filter-brand').value;
        const budget = parseInt(document.getElementById('filter-budget').value, 10);
        if (cat !== 'all') out.push({ key: 'category', text: this.categoryLabel(cat) });
        if (brand !== 'all') out.push({ key: 'brand', text: brand });
        if (budget < this.BUDGET_MAX) out.push({ key: 'budget', text: tr('filter.under', { price: this.formatPrice(budget) }) });
        return out;
    },

    // "Tapis (n)", the removable chips above the results, and the result count
    // on "Tunjuk hasil". The chips are hidden on desktop by CSS, where the
    // controls themselves are always in view.
    updateFilterUi: function(count) {
        const active = this.activeFilters();
        const btn = document.getElementById('filter-open');
        if (btn) {
            btn.textContent = active.length ? tr('filter.button-count', { n: active.length }) : tr('filter.button');
            btn.classList.toggle('has-active', active.length > 0);
        }
        const show = document.getElementById('filter-show');
        if (show) show.textContent = tr('filter.show-results', { count });
        const chips = document.getElementById('filter-chips');
        if (chips) {
            chips.replaceChildren(...active.map(f => this.el('button', {
                type: 'button', class: 'filter-chip', 'data-act': 'filter-chip', 'data-arg': f.key,
                'aria-label': tr('filter.remove-aria', { text: f.text })
            }, [f.text, this.el('span', { 'aria-hidden': 'true', text: ' ×' })])));
        }
    },

    removeFilter: function(key) {
        const chips = [...document.querySelectorAll('#filter-chips .filter-chip')];
        const idx = chips.findIndex(c => c.getAttribute('data-arg') === key);
        if (key === 'category') document.getElementById('filter-category').value = 'all';
        else if (key === 'brand') document.getElementById('filter-brand').value = 'all';
        else if (key === 'budget') document.getElementById('filter-budget').value = String(this.BUDGET_MAX);
        else return;
        this.handleFilter();
        // The chip that had focus is gone: move to the next one, or to "Tapis".
        const left = document.querySelectorAll('#filter-chips .filter-chip');
        const next = left[Math.min(Math.max(idx, 0), left.length - 1)] || document.getElementById('filter-open');
        if (next && next.offsetParent !== null) next.focus();
    },

    resetFilters: function() {
        document.getElementById('filter-category').value = 'all';
        document.getElementById('filter-brand').value = 'all';
        document.getElementById('filter-budget').value = String(this.BUDGET_MAX);
        this.handleFilter();
    },

    // ---- Bottom sheets (phone only) -------------------------------------
    // One helper for every sheet (filters, "Lagi"): dialog role while open,
    // focus moves in and back to the opener, Tab is trapped, Escape and the
    // backdrop close it, a swipe down on its head closes it, and widening past
    // 640px closes it. Each sheet has .filter-sheet-head as its swipe target.
    openSheet: function(sheet, opener, backdrop, firstFocus) {
        if (!window.matchMedia(this.SHEET_QUERY).matches || this._openSheet) return;
        this._openSheet = { sheet, opener, backdrop };
        sheet.classList.add('is-open');
        sheet.setAttribute('role', 'dialog');
        sheet.setAttribute('aria-modal', 'true');
        backdrop.classList.remove('hidden');
        if (opener) opener.setAttribute('aria-expanded', 'true');
        document.body.classList.add('sheet-open');
        this.bindSheetGestures(sheet);
        const first = firstFocus || sheet.querySelector('button, select, input, a[href]');
        if (first) first.focus();
    },

    closeSheet: function() {
        const open = this._openSheet;
        if (!open) return;
        this._openSheet = null;
        open.sheet.classList.remove('is-open');
        open.sheet.style.transform = '';
        open.sheet.removeAttribute('role');
        open.sheet.removeAttribute('aria-modal');
        open.backdrop.classList.add('hidden');
        document.body.classList.remove('sheet-open');
        if (open.opener) {
            open.opener.setAttribute('aria-expanded', 'false');
            if (open.opener.offsetParent !== null) open.opener.focus();
        }
    },

    // Pages reached from "Lagi" on phones; Lagi is marked while one is showing.
    MORE_TABS: ['compare', 'share', 'qa'],

    setBottomNavCurrent: function(tab) {
        // The dock island (phones) marks the current page itself: it reads
        // <body data-tab> and hears siswaspec:tab (bridge, ADR 0006). The old
        // bar below is its fallback.
        document.body.dataset.tab = tab;
        document.dispatchEvent(new CustomEvent('siswaspec:tab', { detail: { tab } }));
        document.querySelectorAll('#bottom-nav:not(.is-dock) [data-act="tab"]').forEach(b => {
            const on = b.getAttribute('data-arg') === tab;
            b.classList.toggle('active', on);
            if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
        });
        const more = document.querySelector('#bottom-nav:not(.is-dock) #bottom-nav-more');
        if (more) more.classList.toggle('active', this.MORE_TABS.includes(tab));
    },

    openMoreSheet: function() {
        this.openSheet(document.getElementById('more-sheet'), document.getElementById('bottom-nav-more'),
            document.getElementById('more-backdrop'));
    },

    openFilterSheet: function() {
        this.openSheet(document.getElementById('filter-sheet'), document.getElementById('filter-open'),
            document.getElementById('filter-backdrop'), document.getElementById('filter-category'));
    },
    closeFilterSheet: function() { this.closeSheet(); },

    trapSheetFocus: function(e) {
        const sheet = this._openSheet && this._openSheet.sheet;
        if (!sheet) return;
        const items = [...sheet.querySelectorAll('button, select, input, a[href], [tabindex]:not([tabindex="-1"])')]
            .filter(n => !n.disabled && n.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (!sheet.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    },

    // Swipe down on a sheet's top bar to close it. Bound once per sheet;
    // listeners are passive so scrolling the page is never delayed.
    bindSheetGestures: function(sheet) {
        if (!this._sheetQueryBound) {
            this._sheetQueryBound = true;
            // Rotating or resizing to a wide layout closes any open sheet.
            window.matchMedia(this.SHEET_QUERY).addEventListener('change', (m) => { if (!m.matches) this.closeSheet(); });
        }
        if (sheet.dataset.gestures) return;
        sheet.dataset.gestures = '1';
        const head = sheet.querySelector('.filter-sheet-head');
        let startY = null, dy = 0;
        head.addEventListener('touchstart', (e) => { startY = e.touches[0].clientY; dy = 0; sheet.classList.add('is-dragging'); }, { passive: true });
        head.addEventListener('touchmove', (e) => {
            if (startY === null) return;
            dy = Math.max(0, e.touches[0].clientY - startY);
            sheet.style.transform = `translateY(${dy}px)`;
        }, { passive: true });
        const end = () => {
            if (startY === null) return;
            sheet.classList.remove('is-dragging');
            startY = null;
            if (dy > 80) this.closeSheet();
            else sheet.style.transform = '';
        };
        head.addEventListener('touchend', end);
        head.addEventListener('touchcancel', end);
    },

    // The line under the stats: "Berdasarkan N ulasan graduan", or the
    // API-down message. Hidden while there are no reviews yet: the
    // Leaderboard's own card already invites the first one (owner, 2026-12-07).
    renderStatsNote: function() {
        const lead = document.getElementById('stats-note-lead');
        if (!lead) return;
        const status = this.state.reviewsStatus;
        const n = this.state.allSubmissions.length;
        const none = status === 'ok' && n === 0;
        const note = lead.closest('.stats-note');
        if (note) note.classList.toggle('hidden', none);
        lead.textContent = '';
        if (status === 'error') {
            lead.textContent = tr('stats.error');
        } else if (!none) {
            this.append(lead, [
                this.el('span', { class: 'stats-note-long', text: tr('stats.based-on') }),
                this.el('span', { id: 'stats-note-count', text: status === 'ok' ? String(n) : '–' }),
                tr('stats.graduate-reviews')
            ]);
        }
    },

    // One review as a whole card: the list in Teroka, and the open review
    // (review-wall.js) with full: true, which never shortens the text and
    // keeps its ids apart from the list's.
    reviewCard: function(s, { full = false } = {}) {
        const textId = 'review-text-' + s.id + (full ? '-full' : '');
        const isVoted = this.state.helpfulVotes.has(s.id);
        const isCompared = this.state.compareList.includes(s.id);

        const voteBtn = this.el('button', {
            class: 'btn-helpful' + (isVoted ? ' voted' : ''),
            type: 'button',
            'data-act': 'vote',
            'data-id': s.id
        }, [this.lineIcon('thumb', 'btn-icon'), 'Helpful ', this.el('span', { class: 'help-count', text: s.helpfulCount })]);

        const checkbox = this.el('input', {
            type: 'checkbox',
            'data-act': 'compare',
            'data-id': s.id
        });
        checkbox.checked = isCompared;

        const price = this.el('span', { class: 'card-price', text: this.formatPrice(s.priceRm) });
        const stars = this.el('div', { class: 'card-stars' }, this.renderStars(s.rating));

        return this.el('div', { class: 'laptop-card' }, [
            s.hasPhoto && typeof ReviewPhoto !== 'undefined' ? ReviewPhoto.cardButton(s) : null,
            // The open review names the laptop in one line, like the wall.
            full ? [
                this.el('div', { class: 'card-header' }, [this.el('h2', { class: 'laptop-model', text: ReviewPhoto.laptopName(s) }), price]),
                stars
            ] : [
                this.el('div', { class: 'card-header' }, [this.el('span', { class: 'brand-badge', text: s.laptopBrand }), price]),
                // One row on phones (stars right of the name), stacked as before wider.
                this.el('div', { class: 'card-title-row' }, [this.el('h2', { class: 'laptop-model', text: s.laptopModel }), stars])
            ],

            // Phones show this one line instead of the list below (mobile round PR 5).
            this.el('p', { class: 'specs-line meta-row is-one-line' }, this.metaParts(this.specsLine(s))),
            this.el('ul', { class: 'specs-list' }, [
                this.el('li', null, [this.el('strong', { text: 'CPU:' }), ' ' + this.cpuText(s)]),
                this.el('li', null, [this.el('strong', { text: 'GPU:' }), ' ' + this.gpuText(s)]),
                this.el('li', null, [this.el('strong', { text: 'RAM:' }), ' ' + s.ramGb + 'GB']),
                this.el('li', null, [this.el('strong', { text: tr('spec.storage-colon') }), ' ' + s.storageGb + 'GB'])
            ]),

            this.el('p', { class: 'card-review', id: textId, text: '“' + s.reviewText + '”' }),
            // Shown by updateReadMore only where the 2-line clamp cuts the quote.
            this.el('button', {
                type: 'button', class: 'btn-link read-more hidden', 'data-act': 'read-more',
                'aria-expanded': 'false', 'aria-controls': textId, text: tr('common.read-more')
            }),

            this.el('div', { class: 'card-user' }, [
                this.el('div', { class: 'avatar', text: (s.name || '').charAt(0) }),
                this.el('div', { class: 'user-info' }, [
                    this.el('p', { class: 'user-name' }, [s.name, ' ', this.getBadges(s.name)]),
                    // Phones show "UiTM" for the university, on one line with the name.
                    this.el('p', { class: 'user-meta' }, [
                        this.el('span', { class: 'uni-full', text: s.university }),
                        this.el('span', { class: 'uni-short', text: this.uniShort(s.university) }),
                        ', ', s.course
                    ])
                ])
            ]),

            this.el('div', { class: 'card-actions' }, [
                this.el('div', { class: 'card-act-group' }, [voteBtn, this.reportButton('submission', s.id)]),
                this.el('label', { class: 'compare-check' }, [checkbox, tr('reviews.compare-label')])
            ])
        ]);
    },

    renderExploreView: function() {
        const search = document.getElementById('search-input').value.toLowerCase();
        const category = document.getElementById('filter-category').value;
        const brand = document.getElementById('filter-brand').value;
        const budget = parseInt(document.getElementById('filter-budget').value);
        const sort = document.getElementById('sort-select').value;

        // A course search also matches other spellings of that course (the
        // chat's peer strip searches by the course's most common name).
        const course = search ? this.cleanCourse(search) : '';
        let filtered = this.state.allSubmissions.filter(s => {
            const matchSearch = s.laptopModel.toLowerCase().includes(search) || s.laptopBrand.toLowerCase().includes(search)
                || s.course.toLowerCase().includes(search) || (course && this.cleanCourse(s.course).includes(course));
            const matchCat = category === 'all' || s.courseCategory === category;
            const matchBrand = brand === 'all' || s.laptopBrand === brand;
            // The slider's top means no limit: dearer laptops exist.
            const matchBudget = budget >= this.BUDGET_MAX || s.priceRm <= budget;
            return matchSearch && matchCat && matchBrand && matchBudget;
        });
        this.updateFilterUi(filtered.length);
        if (typeof ReviewWall !== 'undefined') ReviewWall.render({ shown: filtered.length, narrowed: !!search.trim() || sort !== 'helpful' || this.activeFilters().length > 0 });

        if (sort === 'helpful') filtered.sort((a, b) => b.helpfulCount - a.helpfulCount);
        if (sort === 'newest') filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        if (sort === 'rating') filtered.sort((a, b) => b.rating - a.rating);
        if (sort === 'price-asc') filtered.sort((a, b) => a.priceRm - b.priceRm);
        if (sort === 'price-desc') filtered.sort((a, b) => b.priceRm - a.priceRm);

        const grid = document.getElementById('explore-grid');
        grid.innerHTML = '';

        if (this.state.reviewsStatus !== 'ok') {
            grid.appendChild(this.dataStatusBlock('reviews'));
            return;
        }

        // No reviews at all yet: invite the first one rather than suggesting
        // the filters went wrong.
        if (this.state.allSubmissions.length === 0) {
            grid.appendChild(this.el('div', { class: 'full-width text-center empty-cat' }, [
                this.el('p', { text: tr('reviews.none') }),
                this.el('p', { class: 'empty-cat-actions' }, [
                    this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'tab', 'data-arg': 'share', text: tr('reviews.share-yours') }),
                    typeof advisor !== 'undefined' && advisor.enabled()
                        ? this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'ai-open', text: tr('reviews.ask-ai') })
                        : null
                ])
            ]));
            return;
        }

        if (filtered.length === 0) {
            // A category with no reviews at all (the 4 added in Phase 3b start
            // empty) says so and points to Kongsi and the AI, instead of
            // looking like a filter that went wrong.
            const noneInCat = category !== 'all'
                && !this.state.allSubmissions.some(s => s.courseCategory === category);
            if (noneInCat) {
                const label = this.categoryLabel(category);
                grid.appendChild(this.el('div', { class: 'full-width text-center empty-cat' }, [
                    this.el('p', { text: tr('reviews.none-in-cat', { label }) }),
                    this.el('p', { class: 'empty-cat-actions' }, [
                        this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'tab', 'data-arg': 'share', text: tr('reviews.share-yours') }),
                        typeof advisor !== 'undefined' && advisor.enabled()
                            ? this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'ai-open', text: tr('reviews.ask-ai-cat', { label }) })
                            : null
                    ])
                ]));
                return;
            }
            grid.appendChild(this.el('p', {
                class: 'full-width text-center',
                text: tr('reviews.none-match')
            }));
            return;
        }

        filtered.forEach(s => grid.appendChild(this.reviewCard(s)));
        this.updateReadMore(grid);
        if (typeof Motion !== 'undefined') Motion.reveal(grid.querySelectorAll('.laptop-card'));
    },

    // Short name from the university list ("UiTM"); the name itself when the
    // list has none or has not loaded.
    uniShort: function(name) {
        const n = String(name || '');
        return this.uniIndex ? Universities.shortName(this.uniIndex, n) : n;
    },

    // About max characters, ending at a word where one is close, then "…".
    cutText: function(text, max) {
        const t = String(text || '').trim().replace(/\s+/g, ' ');
        if (t.length <= max) return t;
        let s = t.slice(0, max - 1);
        const sp = s.lastIndexOf(' ');
        if (sp > max - 20) s = s.slice(0, sp);
        return s.replace(/[\s.,;:!?]+$/, '') + '…';
    },

    // ["16GB", "1TB", "Ryzen 7 5800H", "RTX 4060"]: RAM and storage first so a
    // long chip name is what the ellipsis cuts, never the numbers students compare.
    specsLine: function(s) {
        const chip = (t) => String(t || '').replace(/\b(AMD|Intel|NVIDIA|GeForce|Core)\b\s*/gi, '').replace(/\s+/g, ' ').trim();
        const storage = s.storageGb >= 1024 && s.storageGb % 1024 === 0 ? (s.storageGb / 1024) + 'TB' : s.storageGb + 'GB';
        const cpu = this.isUnsureSpec(s.cpu) ? tr('spec.cpu-unknown') : chip(s.cpu);
        const gpu = this.isUnsureSpec(s.gpu) ? tr('spec.gpu-unknown') : (s.gpu ? chip(s.gpu) : 'Integrated');
        return [s.ramGb + 'GB', storage, cpu, gpu];
    },

    // ---- "Baca lagi" on clamped review quotes (mobile round spec, "Review cards") ----
    // The button shows only where the 2-line clamp (phones) actually cuts the
    // quote; an expanded quote keeps its button so it can be closed again.
    updateReadMore: function(root) {
        // Re-measured whenever the list changes size: a resize, the web font
        // swapping in, or the Ulasan pane being shown after rendering hidden.
        if (!this._readMoreBound && root && 'ResizeObserver' in window) {
            this._readMoreBound = true;
            let t = null;
            new ResizeObserver(() => {
                clearTimeout(t);
                t = setTimeout(() => this.updateReadMore(root), 100);
            }).observe(root);
        }
        if (!root) return;
        root.querySelectorAll('.read-more').forEach(btn => {
            const quote = document.getElementById(btn.getAttribute('aria-controls'));
            // A hidden pane has no box to measure; leave it for when it shows.
            if (!quote || !quote.clientHeight) return;
            const expanded = btn.getAttribute('aria-expanded') === 'true';
            const cut = quote.scrollHeight > quote.clientHeight + 1;
            btn.classList.toggle('hidden', !(expanded || cut));
        });
    },

    toggleReadMore: function(btn) {
        const quote = document.getElementById(btn.getAttribute('aria-controls'));
        if (!quote) return;
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? tr('common.close-text') : tr('common.read-more');
        quote.classList.toggle('is-expanded', open);
    },

    // Footer "Tentang" column: each button shows its text in a box below the
    // columns, one at a time; the same button or the x closes it.
    toggleFooterInfo: function(btn) {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        document.querySelectorAll('.footer-about button').forEach(b => {
            const on = open && b === btn;
            b.setAttribute('aria-expanded', on ? 'true' : 'false');
            const box = document.getElementById(b.getAttribute('aria-controls'));
            box.hidden = !on;
            // The box opens below the button, often past the end of the screen.
            if (on) box.scrollIntoView({ block: 'nearest' });
        });
    },

    closeFooterInfo: function(el) {
        const box = el.closest('.footer-info');
        const btn = document.querySelector(`.footer-about button[aria-controls="${box.id}"]`);
        this.toggleFooterInfo(btn);
        btn.focus();
    },

    // Returns a fragment of badge elements, not an HTML string: this used to be
    // the one render input that was interpolated unescaped.
    getBadges: function(name) {
        const userSubs = this.state.allSubmissions.filter(s => s.name === name);
        const totalHelpful = userSubs.reduce((acc, s) => acc + s.helpfulCount, 0);
        const frag = document.createDocumentFragment();
        if (userSubs.length >= 5) {
            frag.appendChild(this.el('span', { class: 'badge', text: 'Top Contributor' }));
        }
        if (totalHelpful >= 10) {
            frag.appendChild(this.el('span', { class: 'badge badge-trusted', text: 'Trusted' }));
        }
        return frag;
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

            this.showVote(sub);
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
                    this.showVote(sub);
                    this.saveToStorage();
                }
                return;
            }
            // Roll back.
            sub.helpfulCount = Math.max(0, sub.helpfulCount - 1);
            this.state.helpfulVotes.delete(id);
            this.saveToStorage();
            this.showVote(sub);
            if (res.status === 429) this.showToast(tr('reviews.too-many-votes'));
        }).catch(() => {
            // Offline: keep the local vote. It is harmless and the visitor's
            // intent is preserved for their own session.
        });
    },

    // --- Compare ---
    COMPARE_MAX: 3,

    toggleCompare: function(id, isChecked) {
        if (isChecked) {
            if (this.state.compareList.includes(id)) return;
            if (this.state.compareList.length >= this.COMPARE_MAX) {
                this.showToast(tr('compare.max', { COMPARE_MAX: this.COMPARE_MAX }));
                // uncheck
                setTimeout(() => this.renderExploreView(), 100);
                return;
            }
            this.state.compareList.push(id);
            this.showToast(tr('compare.added'));
        } else {
            this.state.compareList = this.state.compareList.filter(item => item !== id);
        }
        this.saveToStorage();
        this.renderCompareCounter();
    },

    clearCompare: function() {
        if (!this.state.compareList.length) return;
        this.state.compareList = [];
        this.saveToStorage();
        this.renderCompareCounter();
        this.renderExploreView();
        this.renderCompareView();
        this.showToast(tr('compare.cleared'));
    },

    // The selection was invisible until the visitor happened to open the compare
    // tab, so ticking a box produced a toast and then nothing -- no indication
    // that a shortlist existed at all, or how full it was.
    renderCompareCounter: function() {
        const n = this.state.compareList.length;

        const badge = document.getElementById('compare-count');
        if (badge) {
            badge.textContent = n ? String(n) : '';
            badge.classList.toggle('hidden', n === 0);
        }

        const tab = document.getElementById('tab-compare');
        if (tab) {
            // The count has to reach the accessible name too, otherwise a screen
            // reader user hears only "Bandingkan" and never learns 2 are queued.
            tab.setAttribute('aria-label', n
                ? tr('compare.tab-aria', { n, COMPARE_MAX: this.COMPARE_MAX })
                : tr('nav.compare'));
        }

        const moreCount = document.getElementById('more-compare-count');
        if (moreCount) {
            moreCount.textContent = n ? String(n) : '';
            moreCount.classList.toggle('hidden', n === 0);
            document.getElementById('more-compare').setAttribute('aria-label', n
                ? tr('compare.tab-aria', { n, COMPARE_MAX: this.COMPARE_MAX }) : tr('nav.compare'));
        }

        const bar = document.getElementById('shortlist-bar');
        if (bar) {
            // Hidden at zero: a permanently docked empty bar is chrome that eats
            // mobile screen height for no information.
            bar.classList.toggle('hidden', n === 0);
            const label = document.getElementById('shortlist-bar-label');
            if (label) {
                // "2 laptop dipilih" on desktop, "2 dipilih" on phones, "2" on
                // the narrowest (CSS hides the words; the last stays readable
                // to screen readers).
                label.replaceChildren(
                    this.el('span', { class: 'sb-n', text: String(n) }),
                    this.el('span', { class: 'sb-word', text: tr('compare.bar-laptops') }),
                    this.el('span', { class: 'sb-tail', text: tr('compare.bar-selected') }));
            }
        }
    },

    // Shortlist as a URL token, so a student can send the comparison to whoever
    // is paying for the laptop. Ids only -- the recipient's own copy of the data
    // resolves them, so no review content travels in the link.
    // Only community submissions travel in a shared link. A Shopee listing
    // added by the advisor lives in this browser's storage alone, so a
    // recipient couldn't resolve it.
    shortlistToken: function() {
        return this.state.compareList
            .filter(id => !id.startsWith(this.COMPARE_LISTING_PREFIX))
            .join('~');
    },

    applyShortlistFromToken: function(token) {
        const ids = String(token || '').split('~').map(s => s.trim()).filter(Boolean);
        if (!ids.length) return;

        // A link is untrusted input: keep only ids that resolve to a real
        // submission, and cap the count. Otherwise a crafted URL could stuff
        // hundreds of unresolvable ids into state and into localStorage.
        const known = new Set(this.state.allSubmissions.map(s => s.id));
        // Dedupe before capping. "#/compare/s1~s1~s1" resolved to three slots all
        // holding the same laptop -- a comparison of a thing against itself, with
        // the real alternatives pushed out by the cap. toggleCompare() guards
        // against this on the UI path; a hand-edited URL bypassed that entirely.
        const valid = [...new Set(ids.filter(id => known.has(id)))].slice(0, this.COMPARE_MAX);

        // Compare against the DEDUPED, CAPPED request, not the raw id list.
        // Against raw ids, "s1~s1~s1" looks like "2 of 3 missing" and a 6-id link
        // looks partly broken purely because of the cap -- both would arm the
        // retry below and eventually warn about laptops that were never missing.
        const requested = [...new Set(ids)].slice(0, this.COMPARE_MAX);
        const unresolved = requested.filter(id => !known.has(id)).length;

        // RACE: init() renders from seed/localStorage and only THEN reaches the
        // API, so a link whose ids exist solely server-side would resolve to
        // nothing here and be discarded before the real data landed -- the
        // recipient would open a shared comparison and see an empty state.
        // Remember the unresolved token so refreshFromApi() can retry once the
        // submissions it needs are actually present.
        this._pendingShortlist = unresolved ? String(token) : null;

        this.state.compareList = valid;
        this.saveToStorage();
        this.renderCompareCounter();
        this.renderCompareView();

        // Stay quiet on the first pass: the retry after the API response is the
        // one that knows whether an id is genuinely gone. Warning now would fire
        // on every shared link, including the ones about to resolve fine.
        if (unresolved && this.state.reviewsStatus === 'ok') {
            this.showToast(tr('compare.some-missing'));
        }
    },

    // Called after the API data replaces the seed data. Retries a shared shortlist
    // link that could not be fully resolved at page load.
    retryPendingShortlist: function() {
        const token = this._pendingShortlist;
        if (!token) return;
        this._pendingShortlist = null;
        this.applyShortlistFromToken(token);
    },

    // "Kongsi di WhatsApp" (owner, 2026-12-07): every laptop with its price,
    // shop and link, since a shared site link carries only graduate reviews,
    // not shop listings; then the site, or the comparison link when it has
    // review laptops in it.
    compareWhatsappText: function() {
        const items = this.state.compareList.map(id => this.compareItem(id)).filter(Boolean);
        const lines = [tr('wa.which-one'), ''];
        items.forEach((l, i) => {
            const isListing = String(l.id).startsWith(this.COMPARE_LISTING_PREFIX);
            const name = (isListing ? l.laptopModel : `${l.laptopBrand} ${l.laptopModel}`).replace(/\s+/g, ' ').trim();
            lines.push(`${i + 1}. ${name}`);
            const price = Number(l.priceRm);
            const where = isListing ? tr('wa.at-shop', { shop: l.shop === 'lazada' ? 'Lazada' : 'Shopee' }) : '';
            if (Number.isFinite(price) && price > 0) lines.push(this.formatPrice(price) + where);
            if (isListing && l.url) lines.push(l.url);
            lines.push('');
        });
        const token = this.shortlistToken();
        if (token) lines.push(tr('wa.compare-link'), this.SITE_URL + '/' + this.buildHash('compare', token));
        else lines.push(tr('wa.found-on'), this.SITE_URL);
        return lines.join('\n');
    },

    shareShortlist: function() {
        if (!this.state.compareList.length) {
            this.showToast(tr('compare.pick-first'));
            return;
        }
        window.open('https://wa.me/?text=' + encodeURIComponent(this.compareWhatsappText()), '_blank', 'noopener');
    },

    // A Bandingkan card's photo, or a laptop icon when there is none or it
    // fails to load, so the cards keep the same shape.
    compareThumb: function(src) {
        const ph = () => this.el('span', { class: 'compare-thumb compare-thumb-ph', 'aria-hidden': 'true' }, [this.lineIcon('laptop')]);
        if (!src) return ph();
        const img = this.el('img', { class: 'compare-thumb', src: src, alt: '', loading: 'lazy', decoding: 'async', width: 64, height: 64 });
        img.addEventListener('error', () => img.replaceWith(ph()));
        return img;
    },

    // The mascot where a page has nothing to show yet (owner, 2026-12-25). The
    // still picture is markup; mascot.js, downloaded with the pages that can
    // be empty (showTab), makes it move.
    emptyPal: function(mood, place) {
        const lines = [1, 2, 3].map(n => tr(`pal.${place}-${n}`));
        const pal = this.el('div', { class: 'empty-pal', 'data-pal': mood, 'data-lines': JSON.stringify(lines) }, [
            this.el('p', { class: 'empty-pal-say', role: 'status', text: lines[0] }),
            this.el('button', { type: 'button', class: 'empty-pal-tap', 'aria-label': tr('pal.tap') }, [
                this.el('span', {}, [
                    this.el('img', { loading: 'lazy', src: `/assets/brand/mascot-${mood}.webp`, alt: '', width: 320, height: 320 }),
                    this.el('canvas', { 'aria-hidden': 'true' })
                ])
            ])
        ]);
        this.watchPal(pal);
        return pal;
    },

    watchPal: function(pal) {
        if (window.Mascot) window.Mascot.watch(pal);
        else this._pals.push(pal);
    },

    _pals: [], // waiting for mascot.js

    loadMascot: function() {
        this._mascotAsked = this._mascotAsked || this.loadFile('script', { src: '/mascot.js' })
            .then(() => this._pals.splice(0).forEach(pal => window.Mascot.watch(pal)))
            .catch(() => { this._mascotAsked = null; }); // the still picture stays
    },

    renderCompareView: function() {
        const slots = document.getElementById('compare-slots');
        const table = document.getElementById('compare-table');
        const thead = document.getElementById('compare-thead');
        const tbody = document.getElementById('compare-tbody');
        
        slots.innerHTML = '';
        
        if (this.state.compareList.length === 0) {
            // An empty state that only describes the problem makes the visitor
            // hunt for the tab it just named. The way out belongs in the empty
            // state itself.
            const laptop = () => {
                const icon = this.el('span', { class: 'compare-ghost', 'aria-hidden': 'true' });
                icon.innerHTML = '<svg viewBox="0 0 112 76" focusable="false"><rect x="16" y="4" width="80" height="54" rx="5"/><path d="M4 68h104l-8-10H12z"/></svg>';
                return icon;
            };
            slots.appendChild(this.el('div', { class: 'empty-state full-width' }, [
                this.el('div', { class: 'compare-pick' }, [laptop(), this.emptyPal('look', 'compare'), laptop()]),
                this.el('p', {
                    text: tr('compare.empty', { max: this.COMPARE_MAX })
                }),
                this.el('button', {
                    class: 'btn-primary',
                    type: 'button',
                    'data-act': 'tab',
                    'data-arg': 'explore',
                    text: tr('compare.pick-in-explore')
                })
            ]));
            table.classList.add('hidden');
            return;
        }
        
        table.classList.remove('hidden');
        
        // Render slots
        const laptopsToCompare = this.state.compareList.map(id => this.compareItem(id)).filter(Boolean);
        
        // Note: #compare-thead is the <tr> itself (index.html:400), not a
        // <thead>, so <th> cells are appended straight into it.
        thead.innerHTML = '';
        thead.appendChild(this.el('th', { text: tr('compare.specs') }));

        laptopsToCompare.forEach(laptop => {
            slots.appendChild(this.el('div', { class: 'compare-slot' }, [
                // "×" alone is the entire accessible name on three buttons that
                // do three different things, so a screen reader user hears
                // "times, times, times" with no way to tell which laptop each
                // one drops. The name has to say which.
                this.el('button', {
                    class: 'btn-remove-compare',
                    type: 'button',
                    'data-act': 'uncompare',
                    'data-id': laptop.id,
                    'aria-label': tr('compare.remove-aria', { brand: laptop.laptopBrand, model: laptop.laptopModel }),
                    title: tr('compare.remove-title', { brand: laptop.laptopBrand, model: laptop.laptopModel }),
                    text: '×'
                }),
                this.compareThumb(laptop.image),
                this.el('div', { class: 'compare-slot-text' }, [
                    this.el('strong', { text: laptop.laptopBrand }),
                    this.el('span', { text: laptop.laptopModel }),
                    this.el('span', { class: 'card-price', text: this.formatPrice(laptop.priceRm) }),
                    laptop.url ? this.el('a', {
                        class: 'compare-shop', href: laptop.url, target: '_blank',
                        rel: 'noopener noreferrer nofollow sponsored'
                    }, [
                        this.shopIcon(laptop.shop === 'lazada' ? 'lazada' : 'shopee', 20),
                        tr('compare.view-on', { shop: laptop.shop === 'lazada' ? 'Lazada' : 'Shopee' })
                    ]) : null
                ])
            ]));
            thead.appendChild(this.el('th', { text: laptop.laptopModel }));
        });

        // Render Table Rows. `format` may return a node (stars) or a string;
        // append() handles both and never parses either as markup.
        //
        // Every formatter must tolerate a missing value. A row coming from
        // storage or the API can be missing any field, and the naive versions
        // rendered "undefined GB" and "RM NaN" into the table, which reads as
        // real data rather than absent data. An empty cell is no better: it
        // looks like a rendering fault. Missing values render as an em dash.
        const MISSING = '—';
        const has = v => v !== undefined && v !== null && v !== '';
        const rows = [
            { label: 'CPU', key: 'cpu' },
            { label: 'GPU', key: 'gpu', format: val => has(val) ? val : 'Integrated' },
            { label: 'RAM', key: 'ramGb', format: val => has(val) ? val + ' GB' : MISSING },
            { label: tr('spec.storage'), key: 'storageGb', format: val => has(val) ? val + ' GB' : MISSING },
            { label: tr('spec.price'), key: 'priceRm', format: val => Number.isFinite(Number(val)) ? this.formatPrice(val) : MISSING },
            { label: tr('spec.alumni-rating'), key: 'rating', format: val => has(val) ? this.renderStars(val) : MISSING }
        ];

        tbody.innerHTML = '';
        rows.forEach(row => {
            const tr = this.el('tr', null, [
                this.el('td', null, [this.el('strong', { text: row.label })])
            ]);
            laptopsToCompare.forEach(laptop => {
                const val = laptop[row.key];
                const out = row.format ? row.format(val) : val;
                // A node is always kept; a blank/absent scalar becomes the dash
                // rather than an empty cell that append() would skip silently.
                const cell = (out instanceof Node) || has(out) ? out : MISSING;
                this.append(tr, this.el('td', null, cell));
            });
            tbody.appendChild(tr);
        });
    },

    // --- Share Form ---
    // University search box (docs/specs/university-list.md). #share-university
    // is a WAI-ARIA combobox over data/universities.json; the picked official
    // name lives in its dataset.official. #share-university-custom is the
    // free-text field for a university not on the list ("Tak jumpa").
    uniIndex: null,
    _uniLoad: null,

    // Loads the list once. On failure the free-text field takes over, so a
    // student can always post.
    loadUniversities: function() {
        if (this._uniLoad) return this._uniLoad;
        this._uniLoad = this.loadJson('/data/universities.json').then(doc => {
            const index = typeof Universities !== 'undefined' ? Universities.buildIndex(doc) : null;
            if (!index || !index.list.length) throw new Error('no university list');
            return index;
        }).then(index => {
            this.uniIndex = index;
            this.uniResolveTyped();
            // Cards and the leaderboard painted before the list arrived get
            // their short names now.
            this.renderAll();
        }, () => { this.uniListFailed(); });
        return this._uniLoad;
    },

    uniListFailed: function() {
        const box = document.getElementById('share-university');
        const custom = document.getElementById('share-university-custom');
        const label = document.getElementById('share-university-label');
        if (!box || !custom) return;
        this._uniFailed = true;
        this.uniClose();
        if (!custom.value.trim() && box.value.trim() && box.value !== 'Lain-lain') custom.value = box.value.trim().slice(0, 100);
        box.value = '';
        delete box.dataset.official;
        box.closest('.uni-combo').classList.add('hidden');
        if (label) label.setAttribute('for', 'share-university-custom');
        this.uniShowCustom(true);
    },

    uniShowCustom: function(show) {
        const custom = document.getElementById('share-university-custom');
        custom.classList.toggle('hidden', !show);
        custom.required = show;
        if (!show) custom.value = '';
    },

    // Not-found mode: the free-text field is open (picked "Tak jumpa", an old
    // "Lain-lain" draft, or the list failed to load).
    uniCustomMode: function() {
        return !document.getElementById('share-university-custom').classList.contains('hidden');
    },

    // A name in the box that is on the list (any casing, a short name or an
    // alias) counts as picked, as the official name.
    uniResolveTyped: function() {
        const box = document.getElementById('share-university');
        if (!box || !this.uniIndex || box.dataset.official) return;
        const name = Universities.canonical(this.uniIndex, box.value);
        if (!name) return;
        box.value = name;
        box.dataset.official = name;
        // The box now names a university on the list, so it wins over an
        // earlier "Tak jumpa": what the box shows is what gets saved.
        this.uniShowCustom(false);
        this.clearFieldError('share-university');
        this.saveShareDraft();
    },

    initUniversityBox: function() {
        const box = document.getElementById('share-university');
        const list = document.getElementById('share-university-list');
        if (!box || !list) return;
        // Opens on a click, typing or ArrowDown, not on focus alone: a
        // "Seterusnya" error moves focus here, and the list would cover it.
        box.addEventListener('click', () => this.uniOpen());
        box.addEventListener('input', () => {
            delete box.dataset.official;
            this.uniOpen();
        });
        box.addEventListener('keydown', (e) => this.uniKeydown(e));
        box.addEventListener('blur', () => {
            // A click on a row keeps focus (mousedown is cancelled below), so
            // a real blur means the student left the box.
            this.uniClose();
            this.uniResolveTyped();
        });
        // Keep focus in the box while a row is clicked.
        list.addEventListener('mousedown', (e) => e.preventDefault());
        list.addEventListener('click', (e) => {
            const opt = e.target.closest('[role="option"]');
            if (opt) this.uniChoose(opt);
        });
        this.loadUniversities();
    },

    uniOptions: function() {
        return [...document.querySelectorAll('#share-university-list [role="option"]')];
    },

    uniOption: function(u, i) {
        const kids = [this.el('span', { class: 'uni-opt-name', text: u.name })];
        if (u.short) kids.push(this.el('span', { class: 'uni-opt-short', text: u.short }));
        return this.el('div', { role: 'option', id: 'uni-opt-' + i, class: 'uni-opt', 'aria-selected': 'false', 'data-name': u.name }, kids);
    },

    // Before typing (or with a name already picked): the two headed groups.
    // While typing: flat results. "Tak jumpa" is always the last row.
    uniRender: function() {
        const box = document.getElementById('share-university');
        const list = document.getElementById('share-university-list');
        list.textContent = '';
        let i = 0;
        const query = box.dataset.official ? '' : box.value;
        if (!query.trim()) {
            const g = Universities.grouped(this.uniIndex);
            [['awam', tr('share.uni-awam')], ['swasta', tr('share.uni-swasta')]].forEach(([key, label]) => {
                // Names the group (aria-labelledby) without being read as a row.
                const head = this.el('div', { class: 'uni-group-label', id: 'uni-group-' + key, role: 'presentation', 'aria-hidden': 'true', text: label });
                list.appendChild(this.el('div', { role: 'group', 'aria-labelledby': 'uni-group-' + key },
                    [head, g[key].map(u => this.uniOption(u, i++))]));
            });
        } else {
            Universities.search(this.uniIndex, query).forEach(u => list.appendChild(this.uniOption(u, i++)));
        }
        list.appendChild(this.el('div', { role: 'option', id: 'uni-opt-none', class: 'uni-opt uni-opt-none', 'aria-selected': 'false', 'data-none': '' },
            [tr('share.uni-not-found')]));
        // While typing, the best match is highlighted so Enter takes it; never
        // the "Tak jumpa" row, so Enter alone never opens the free-text field.
        // With a name already picked, that row is marked.
        const picked = box.dataset.official ? this.uniOptions().findIndex(o => o.dataset.name === box.dataset.official) : -1;
        this.uniSetActive(picked >= 0 ? picked : query.trim() && i > 0 ? 0 : -1);
    },

    uniOpen: function() {
        if (!this.uniIndex) return;
        const box = document.getElementById('share-university');
        const list = document.getElementById('share-university-list');
        this.uniRender();
        list.hidden = false;
        box.setAttribute('aria-expanded', 'true');
        this.uniFit();
    },

    // Keeps the open list above the phone keyboard: no taller than the
    // visible screen below the box (at most 22rem, CSS), at least ~3 rows.
    uniFit: function() {
        const list = document.getElementById('share-university-list');
        if (!list || list.hidden) return;
        const vv = window.visualViewport;
        const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
        const room = Math.floor(bottom - list.getBoundingClientRect().top - 8);
        list.style.maxHeight = Math.max(120, room) + 'px';
        if (!this._uniFitBound && vv) {
            this._uniFitBound = true;
            vv.addEventListener('resize', () => this.uniFit());
        }
    },

    uniClose: function() {
        const box = document.getElementById('share-university');
        const list = document.getElementById('share-university-list');
        if (!box || !list) return;
        list.hidden = true;
        box.setAttribute('aria-expanded', 'false');
        box.removeAttribute('aria-activedescendant');
    },

    uniSetActive: function(idx) {
        const box = document.getElementById('share-university');
        const opts = this.uniOptions();
        opts.forEach((o, n) => o.setAttribute('aria-selected', n === idx ? 'true' : 'false'));
        this._uniActive = idx;
        if (idx >= 0 && opts[idx]) {
            box.setAttribute('aria-activedescendant', opts[idx].id);
            opts[idx].scrollIntoView({ block: 'nearest' });
        } else {
            box.removeAttribute('aria-activedescendant');
        }
    },

    uniKeydown: function(e) {
        const list = document.getElementById('share-university-list');
        const open = !list.hidden;
        const opts = open ? this.uniOptions() : [];
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            if (!open) { this.uniOpen(); return; }
            const cur = this._uniActive == null ? -1 : this._uniActive;
            const next = e.key === 'ArrowDown' ? Math.min(cur + 1, opts.length - 1) : Math.max(cur - 1, 0);
            this.uniSetActive(next);
        } else if (e.key === 'Enter') {
            // Enter in the box never moves Kongsi to the next step: it picks
            // the highlighted row, or just closes the list.
            e.preventDefault();
            if (open && this._uniActive >= 0 && opts[this._uniActive]) this.uniChoose(opts[this._uniActive]);
            else { this.uniClose(); this.uniResolveTyped(); }
        } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            this.uniClose();
        }
    },

    uniChoose: function(opt) {
        const box = document.getElementById('share-university');
        if (opt.hasAttribute('data-none')) {
            const typed = box.dataset.official ? '' : box.value.trim();
            delete box.dataset.official;
            this.uniShowCustom(true);
            const custom = document.getElementById('share-university-custom');
            if (!custom.value && typed) custom.value = typed.slice(0, 100);
            this.uniClose();
            custom.focus();
        } else {
            box.value = opt.dataset.name;
            box.dataset.official = opt.dataset.name;
            this.uniShowCustom(false);
            this.uniClose();
        }
        this.clearFieldError('share-university');
        this.saveShareDraft();
    },

    // Back to an empty box after a post.
    resetUniversity: function() {
        const box = document.getElementById('share-university');
        box.value = '';
        delete box.dataset.official;
        this.uniClose();
        this.uniShowCustom(!!this._uniFailed);
    },

    // The university to save: the picked official name, else the free text
    // (as the official name when it is on the list). '' when neither.
    shareUniversity: function() {
        const box = document.getElementById('share-university');
        if (!this.uniCustomMode()) {
            this.uniResolveTyped();
            return box.dataset.official || '';
        }
        const typed = this.fieldValue('share-university-custom', 100);
        return (this.uniIndex && Universities.canonical(this.uniIndex, typed)) || typed;
    },

    initShareForm: function() {
        const ratingInput = document.getElementById('share-rating-input');
        const stars = ratingInput.querySelectorAll('.star');
        const hiddenRating = document.getElementById('share-rating');
        
        stars.forEach(star => {
            star.addEventListener('click', (e) => {
                this.setShareRating(parseInt(e.currentTarget.getAttribute('data-val'), 10));
                this.saveShareDraft();
            });
        });

        const form = document.getElementById('share-form');
        // Typing in a field clears its error and keeps the draft current.
        const onEdit = (e) => {
            if (!e.target.id || e.target.id === 'share-website') return;
            if (/^share-(cpu|gpu)-unsure$/.test(e.target.id)) this.syncSpecUnsure();
            if (e.isTrusted) this.clearAutofillNote(e.target.id);
            this.clearFieldError(e.target.id === 'share-university-custom' ? 'share-university' : e.target.id);
            this.saveShareDraft();
        };
        form.addEventListener('input', onEdit);
        form.addEventListener('change', onEdit);
        this.initUniversityBox();
        this.initModelSuggest();
        this.restoreShareDraft();
        this.showShareStep(1, false);
    },

    // ---- Model suggestions (docs/specs/kongsi-laptop-step.md, Phase 2) ----
    // Once a brand is picked and 2+ letters are typed, up to 6 rows from the
    // MacBook table (Apple) or the shop list (other brands). Picking one sets
    // the model and fills only the CPU, GPU, RAM and storage still empty.
    initModelSuggest: function() {
        const box = document.getElementById('share-model');
        const list = document.getElementById('share-model-list');
        const brandSel = document.getElementById('share-brand');
        if (!box || !list || !brandSel || typeof SpecSuggest === 'undefined') return;
        this._suggestMac = [];
        this._suggestShop = [];
        const load = () => {
            if (this._suggestLoading) return;
            this._suggestLoading = true;
            this.loadJson('/data/macbooks.json')
                .then(doc => { this._suggestMac = SpecSuggest.buildMacIndex(doc); })
                .catch(() => { /* no MacBook rows; typing still works */ });
            const shop = this.state.modelSpecs ? Promise.resolve({ specs: this.state.modelSpecs }) : this.loadJson('/data/model-specs.json');
            shop.then(doc => { this._suggestShop = SpecSuggest.buildShopIndex(doc); })
                .catch(() => { /* no shop rows */ });
        };
        box.addEventListener('focus', load);
        brandSel.addEventListener('change', () => { load(); if (document.activeElement === box) this.suggestOpen(); else this.suggestClose(); });
        box.addEventListener('input', () => this.suggestOpen());
        box.addEventListener('keydown', (e) => this.suggestKeydown(e));
        box.addEventListener('blur', () => this.suggestClose());
        list.addEventListener('mousedown', (e) => e.preventDefault());
        list.addEventListener('click', (e) => {
            const opt = e.target.closest('[role="option"]');
            if (opt) this.suggestChoose(parseInt(opt.dataset.i, 10));
        });
    },

    suggestOpen: function() {
        const box = document.getElementById('share-model');
        const list = document.getElementById('share-model-list');
        const brand = document.getElementById('share-brand').value;
        const pool = brand === 'Apple' ? this._suggestMac : this._suggestShop;
        this._suggestRows = brand && brand !== 'Lain-lain' ? SpecSuggest.search(pool || [], brand, box.value) : [];
        if (!this._suggestRows.length) { this.suggestClose(); return; }
        list.textContent = '';
        this._suggestRows.forEach((r, i) => {
            const side = r.src === 'mac' ? (r.year ? String(r.year) : '') : (r.cpu || '');
            const kids = [this.el('span', { class: 'uni-opt-name', text: r.model })];
            if (side) kids.push(this.el('span', { class: 'uni-opt-short', text: side }));
            list.appendChild(this.el('div', { role: 'option', id: 'model-opt-' + i, class: 'uni-opt', 'aria-selected': 'false', 'data-i': i, 'data-model': r.model }, kids));
        });
        list.hidden = false;
        box.setAttribute('aria-expanded', 'true');
        this.suggestSetActive(-1);
    },

    suggestClose: function() {
        const box = document.getElementById('share-model');
        const list = document.getElementById('share-model-list');
        if (!box || !list) return;
        list.hidden = true;
        box.setAttribute('aria-expanded', 'false');
        box.removeAttribute('aria-activedescendant');
        this._suggestActive = -1;
    },

    suggestSetActive: function(idx) {
        const box = document.getElementById('share-model');
        const opts = [...document.querySelectorAll('#share-model-list [role="option"]')];
        opts.forEach((o, n) => o.setAttribute('aria-selected', n === idx ? 'true' : 'false'));
        this._suggestActive = idx;
        if (idx >= 0 && opts[idx]) { box.setAttribute('aria-activedescendant', opts[idx].id); opts[idx].scrollIntoView({ block: 'nearest' }); }
        else box.removeAttribute('aria-activedescendant');
    },

    suggestKeydown: function(e) {
        const open = !document.getElementById('share-model-list').hidden;
        const n = open ? (this._suggestRows || []).length : 0;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!open) { if (e.key === 'ArrowDown') { this.suggestOpen(); e.preventDefault(); } return; }
            e.preventDefault();
            const cur = this._suggestActive == null ? -1 : this._suggestActive;
            this.suggestSetActive(e.key === 'ArrowDown' ? Math.min(cur + 1, n - 1) : Math.max(cur - 1, 0));
        } else if (e.key === 'Enter' && open) {
            // Enter picks the highlighted row, or just closes the list; it
            // never moves Kongsi to the next step while the list is open.
            e.preventDefault();
            if (this._suggestActive >= 0) this.suggestChoose(this._suggestActive);
            else this.suggestClose();
        } else if (e.key === 'Escape' && open) {
            e.preventDefault();
            e.stopPropagation();
            this.suggestClose();
        }
    },

    suggestChoose: function(i) {
        const r = (this._suggestRows || [])[i];
        if (!r) return;
        document.getElementById('share-model').value = r.model;
        this.clearFieldError('share-model');
        const fill = (id, v, kind) => {
            const field = document.getElementById(id);
            if (!field || v == null || field.value.trim() || (kind && this.specUnsure(kind))) return;
            const val = String(v);
            if (field.tagName === 'SELECT' && ![...field.options].some(o => o.value === val)) return;
            field.value = val;
            this.clearFieldError(id);
            this.showAutofillNote(id);
        };
        fill('share-cpu', r.cpu, 'cpu');
        fill('share-gpu', r.gpu, 'gpu');
        fill('share-ram', r.ramGb);
        fill('share-storage', r.storageGb);
        this.suggestClose();
        if (typeof advisor !== 'undefined' && advisor.track) advisor.track(r.src === 'mac' ? 'share_spec_suggest_mac' : 'share_spec_suggest_shop');
        this.saveShareDraft();
    },

    // "Diisi automatik, sila semak" under a field filled from a suggestion,
    // until the student changes that field.
    showAutofillNote: function(id) {
        const field = document.getElementById(id);
        if (!field) return;
        let note = document.querySelector(`.autofill-note[data-for="${id}"]`);
        if (!note) {
            note = this.el('p', { class: 'autofill-note', 'data-for': id, id: 'autofill-' + id });
            field.insertAdjacentElement('afterend', note);
        }
        note.textContent = tr('share.autofilled');
        note.hidden = false;
        const ids = new Set((field.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
        ids.add(note.id);
        field.setAttribute('aria-describedby', [...ids].join(' '));
    },

    // Phase 3 (Q13): specs rare enough to be a typo. The first Seterusnya
    // shows them and stays; a second press with the same values goes on, and
    // a changed value is checked again. Never an error, never a block.
    shareWarn: function() {
        const box = document.getElementById('share-warn');
        if (!box || typeof SpecSuggest === 'undefined') return false;
        const v = id => (document.getElementById(id).value || '').trim();
        const f = { brand: v('share-brand'), model: v('share-model'), ramGb: Number(v('share-ram')),
            gpu: this.specUnsure('gpu') ? '' : v('share-gpu'), priceRm: Number(v('share-price')) };
        const warns = SpecSuggest.softWarnings(f);
        const key = JSON.stringify(f);
        if (!warns.length || this._warnAck === key) { box.hidden = true; return false; }
        this._warnAck = key;
        box.textContent = '';
        box.appendChild(this.el('p', { class: 'share-warn-head', text: tr('share.warn-head') }));
        box.appendChild(this.el('ul', null, warns.map(w => this.el('li', { text: tr('share.warn-' + w.key, { gpu: w.gpu || '' }) }))));
        box.appendChild(this.el('p', { class: 'share-warn-again', text: tr('share.warn-again') }));
        box.hidden = false;
        box.focus();
        return true;
    },

    clearAutofillNote: function(id) {
        document.querySelectorAll(id ? `.autofill-note[data-for="${id}"]` : '.autofill-note').forEach(n => { n.hidden = true; });
    },

    setShareRating: function(val) {
        const v = Number.isInteger(val) && val >= 1 && val <= 5 ? val : 0;
        document.getElementById('share-rating').value = v;
        document.querySelectorAll('#share-rating-input .star').forEach(s => {
            const on = parseInt(s.getAttribute('data-val'), 10) <= v;
            s.classList.toggle('active', on);
            s.textContent = on ? '★' : '☆';
            s.setAttribute('aria-pressed', parseInt(s.getAttribute('data-val'), 10) === v ? 'true' : 'false');
        });
        if (v) this.clearFieldError('share-rating');
    },

    // ---- Kongsi in steps (UI/UX spec, Phase 3d) --------------------------
    SHARE_STEPS: [tr('share.step-about'), tr('share.step-laptop'), tr('share.step-experience')],
    SHARE_DRAFT_KEY: 'siswaSpecs_shareDraft',
    SHARE_DRAFT_FIELDS: ['share-name', 'share-university', 'share-university-custom', 'share-course', 'share-category',
        'share-brand', 'share-model', 'share-cpu', 'share-gpu', 'share-ram', 'share-storage', 'share-price', 'share-review'],

    // "Saya tak pasti" (docs/specs/kongsi-laptop-step.md): the CPU or GPU is
    // saved as this exact text, in both languages, and shown as "tidak
    // dinyatakan". It never counts as a graphics card.
    SPEC_UNSURE: 'Tak pasti',
    // Typed instead of ticking the box: "tak tahu", "tidak pasti", "x", "none"...
    UNSURE_WORDS: /^\s*(?:(?:tak|tidak|x)\s*(?:tahu|pasti)|not\s*sure|unknown|none|tiada|x|n\/?a)\s*[.!?]*\s*$/i,
    specUnsure: function(kind) {
        const box = document.getElementById('share-' + kind + '-unsure');
        return !!(box && box.checked);
    },
    isUnsureSpec: function(v) {
        return typeof v === 'string' && v.trim().toLowerCase() === 'tak pasti';
    },
    hasGpu: function(s) {
        return !!(s && s.gpu && !this.isUnsureSpec(s.gpu));
    },
    cpuText: function(s) {
        return this.isUnsureSpec(s.cpu) ? tr('spec.cpu-unknown') : (s.cpu || '—');
    },
    gpuText: function(s) {
        return this.isUnsureSpec(s.gpu) ? tr('spec.gpu-unknown') : (s.gpu || 'Integrated');
    },
    // Ticking "Saya tak pasti" greys out its box and clears its error.
    syncSpecUnsure: function() {
        ['cpu', 'gpu'].forEach(kind => {
            const input = document.getElementById('share-' + kind);
            if (!input) return;
            input.disabled = this.specUnsure(kind);
            if (input.disabled) this.clearFieldError('share-' + kind);
        });
    },

    // Returns [{id, msg}] for the given step; empty when it is complete.
    validateShareStep: function(step) {
        const v = id => (document.getElementById(id).value || '').trim();
        const errs = [];
        const need = (id, msg) => { if (!v(id)) errs.push({ id, msg }); };
        if (step === 1) {
            need('share-name', tr('share.err-name'));
            if (this.uniCustomMode()) {
                if (!v('share-university-custom')) {
                    errs.push({ id: 'share-university', focus: 'share-university-custom', msg: tr('share.err-uni-custom') });
                }
            } else if (!this.shareUniversity()) {
                errs.push({ id: 'share-university', msg: tr('share.err-uni') });
            }
            need('share-course', tr('share.err-course'));
            if (!v('share-category')) errs.push({ id: 'share-category', msg: tr('share.err-category') });
        } else if (step === 2) {
            if (!v('share-brand')) errs.push({ id: 'share-brand', msg: tr('share.err-brand') });
            // Model and CPU need 2+ letters or digits: "-" or "?" is not a
            // laptop, while real short names like "M1" still pass.
            const real = (t) => (t.match(/[\p{L}\p{N}]/gu) || []).length >= 2;
            if (!v('share-model')) errs.push({ id: 'share-model', msg: tr('share.err-model') });
            else if (!real(v('share-model'))) errs.push({ id: 'share-model', msg: tr('share.err-model-short') });
            if (!this.specUnsure('cpu')) {
                const cpu = v('share-cpu');
                if (!cpu) errs.push({ id: 'share-cpu', msg: tr('share.err-cpu') });
                else if (!real(cpu) || this.UNSURE_WORDS.test(cpu)) errs.push({ id: 'share-cpu', msg: tr('share.err-cpu-unsure') });
            }
            if (!v('share-ram')) errs.push({ id: 'share-ram', msg: tr('share.err-ram') });
            if (!v('share-storage')) errs.push({ id: 'share-storage', msg: tr('share.err-storage') });
            const price = Number(v('share-price'));
            if (!v('share-price')) errs.push({ id: 'share-price', msg: tr('share.err-price') });
            else if (!Number.isInteger(price) || price < 500 || price > 20000) {
                errs.push({ id: 'share-price', msg: tr('share.err-price-range') });
            }
        } else if (step === 3) {
            if (document.getElementById('share-rating').value === '0') {
                errs.push({ id: 'share-rating', focus: 'share-rating-input', msg: tr('share.err-rating') });
            }
            need('share-review', tr('share.err-review'));
        }
        return errs;
    },

    fieldForError: function(id) {
        return id === 'share-rating' ? document.querySelector('#share-rating-input .star') : document.getElementById(id);
    },

    showFieldErrors: function(errs) {
        errs.forEach(e => {
            const p = document.getElementById('err-' + e.id);
            if (p) { p.textContent = e.msg; p.hidden = false; }
            const field = e.id === 'share-rating' ? document.getElementById('share-rating-input') : document.getElementById(e.id);
            if (field) {
                field.setAttribute('aria-invalid', 'true');
                const ids = new Set((field.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
                ids.add('err-' + e.id);
                field.setAttribute('aria-describedby', [...ids].join(' '));
            }
        });
        const sum = document.getElementById('share-error-summary');
        sum.textContent = errs.length === 1 ? errs[0].msg : tr('share.err-summary', { n: errs.length });
        sum.hidden = false;
        const first = errs[0];
        const target = first.focus ? document.querySelector(first.focus === 'share-rating-input' ? '#share-rating-input .star' : '#' + first.focus)
            : this.fieldForError(first.id);
        if (target) target.focus();
    },

    clearFieldError: function(id) {
        const p = document.getElementById('err-' + id);
        if (!p || p.hidden) return;
        p.hidden = true; p.textContent = '';
        const field = id === 'share-rating' ? document.getElementById('share-rating-input') : document.getElementById(id);
        if (field) field.removeAttribute('aria-invalid');
        if (!document.querySelector('#share-form .field-error:not([hidden]):not(#err-share-photo)')) {
            document.getElementById('share-error-summary').hidden = true;
        }
    },

    clearAllShareErrors: function() {
        document.querySelectorAll('#share-form .field-error').forEach(p => { p.hidden = true; p.textContent = ''; });
        document.querySelectorAll('#share-form [aria-invalid]').forEach(n => n.removeAttribute('aria-invalid'));
        document.getElementById('share-error-summary').hidden = true;
    },

    // Forward checks the current step first; back never checks or clears.
    shareGo: function(dir) {
        const cur = this._shareStep || 1;
        // Step 1 with a name typed before the list arrived (slow network):
        // wait for the list, so "uptm" is not turned down meanwhile.
        const box = document.getElementById('share-university');
        if (dir > 0 && cur === 1 && !this.uniIndex && this._uniLoad && !this._uniFailed && !this.uniCustomMode() && box.value.trim()) {
            if (!this._uniWaiting) {
                this._uniWaiting = true;
                this._uniLoad.then(() => { this._uniWaiting = false; if ((this._shareStep || 1) === 1) this.shareGo(dir); });
            }
            return;
        }
        if (dir > 0) {
            const errs = this.validateShareStep(cur);
            if (errs.length) { this.showFieldErrors(errs); return; }
            if (cur === 2 && this.shareWarn()) return;
        }
        this.clearAllShareErrors();
        this.showShareStep(Math.min(3, Math.max(1, cur + dir)), true);
    },

    // The celebration's files, asked for at the last step so they are ready
    // when the review is sent. A failed load may be tried again.
    loadCelebrate: function() {
        this._celebrateAsked = this._celebrateAsked || Promise.all([
            this.loadFile('link', { rel: 'stylesheet', href: '/celebrate.css' }),
            this.loadFile('script', { src: '/celebrate.js' })
        ]).catch(err => { this._celebrateAsked = null; throw err; });
        return this._celebrateAsked;
    },

    // What they sent, whether its photo is on the way, and what to do next.
    // photo: undefined (none chosen), true (sent) or false (could not be sent).
    showShareDone: function(s, photo) {
        const laptop = ReviewPhoto.laptopName(s);
        const stars = this.el('div', { class: 'celebrate-stars', role: 'img', 'aria-label': tr('share.done-stars', { n: s.rating }) },
            [1, 2, 3, 4, 5].map(k => this.el('i', { class: k > s.rating ? 'is-off' : null, text: k > s.rating ? '☆' : '★' })));
        const card = this.el('div', { class: 'celebrate-card' }, [
            this.el('p', { class: 'celebrate-name', text: laptop }),
            this.el('p', { class: 'celebrate-who', text: [s.name, s.university, s.course].join(', ') }),
            stars,
            this.el('p', { class: 'celebrate-said', text: s.reviewText })
        ]);
        const link = this.SITE_URL + (document.documentElement.lang === 'en' ? '/en' : '') + '/#/share';
        const actions = this.el('div', { class: 'celebrate-acts' }, [
            this.el('button', { type: 'button', class: 'btn-primary', 'data-act': 'review-open', 'data-id': s.id }, [this.lineIcon('eye'), tr('share.done-see')]),
            this.el('a', {
                class: 'btn-secondary', target: '_blank', rel: 'noopener noreferrer',
                href: 'https://wa.me/?text=' + encodeURIComponent(tr('share.done-invite-text', { laptop }) + '\n' + link)
            }, [this.shopIcon('whatsapp', 20), tr('share.done-invite')]),
            this.el('button', { type: 'button', class: 'btn-link', 'data-act': 'share-again', text: tr('share.done-again') })
        ]);
        const done = window.Celebrate({
            tag: 'h1', title: tr('share.done-title', { name: s.name }), card, actions, icon: 'eye',
            text: tr(photo === undefined ? 'share.done-text' : photo ? 'share.done-photo' : 'share.done-no-photo'),
            steps: photo ? [tr('share.done-step1'), tr('share.done-step2'), tr('share.done-step3')] : null
        });
        const box = document.getElementById('share-done');
        box.replaceChildren(done);
        box.parentElement.classList.add('is-done');
        window.scrollTo({ top: 0, behavior: 'instant' });
        done.focus({ preventScroll: true });
    },

    clearShareDone: function() {
        const box = document.getElementById('share-done');
        box.replaceChildren();
        box.parentElement.classList.remove('is-done');
    },

    showShareStep: function(n, moveFocus) {
        this._shareStep = n;
        if (n === 3) this.loadCelebrate().catch(() => {});
        for (let i = 1; i <= 3; i++) document.getElementById('share-step-' + i).classList.toggle('hidden', i !== n);
        document.querySelectorAll('.share-progress-steps li').forEach(li => {
            const k = parseInt(li.getAttribute('data-step'), 10);
            li.classList.toggle('is-current', k === n);
            li.classList.toggle('is-done', k < n);
        });
        document.getElementById('share-progress-fill').style.transform = `scaleX(${n / 3})`;
        document.getElementById('share-step-status').textContent = tr('share.step-status', { n, name: this.SHARE_STEPS[n - 1] });
        document.getElementById('share-back').classList.toggle('hidden', n === 1);
        document.getElementById('share-next').classList.toggle('hidden', n === 3);
        document.getElementById('share-submit').classList.toggle('hidden', n !== 3);
        if (moveFocus) {
            const h = document.querySelector(`#share-step-${n} .share-step-title`);
            if (h) h.focus();
        }
    },

    // The draft lives in sessionStorage only: it survives a reload or a
    // visit to another tab, and is gone when the browser tab closes.
    saveShareDraft: function() {
        try {
            const d = { rating: parseInt(document.getElementById('share-rating').value, 10) || 0 };
            this.SHARE_DRAFT_FIELDS.forEach(id => { d[id] = document.getElementById(id).value; });
            // "Tak jumpa" picked, even with nothing typed yet.
            d.uniCustom = !this._uniFailed && this.uniCustomMode();
            d.cpuUnsure = this.specUnsure('cpu');
            d.gpuUnsure = this.specUnsure('gpu');
            sessionStorage.setItem(this.SHARE_DRAFT_KEY, JSON.stringify(d));
        } catch (e) { /* storage blocked: the form still works, just without a draft */ }
    },

    restoreShareDraft: function() {
        let d = null;
        try { d = JSON.parse(sessionStorage.getItem(this.SHARE_DRAFT_KEY) || 'null'); } catch (e) { d = null; }
        if (!d || typeof d !== 'object') return;
        this.SHARE_DRAFT_FIELDS.forEach(id => {
            const el = document.getElementById(id);
            if (!el || typeof d[id] !== 'string') return;
            if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === d[id])) return;
            el.value = d[id].slice(0, 500);
        });
        // Drafts from before the search box hold an old <select> value: an
        // official name (resolved once the list loads) or "Lain-lain" with
        // the free text.
        const uni = document.getElementById('share-university');
        const customText = typeof d['share-university-custom'] === 'string' ? d['share-university-custom'].slice(0, 100) : '';
        if (uni.value === 'Lain-lain' || customText || d.uniCustom === true) {
            if (uni.value === 'Lain-lain') uni.value = '';
            this.uniShowCustom(true);
            document.getElementById('share-university-custom').value = customText;
        }
        document.getElementById('share-cpu-unsure').checked = d.cpuUnsure === true;
        document.getElementById('share-gpu-unsure').checked = d.gpuUnsure === true;
        this.syncSpecUnsure();
        this.uniResolveTyped();
        this.setShareRating(d.rating);
        this.updateCharCount(document.getElementById('share-review'));
    },

    clearShareDraft: function() {
        try { sessionStorage.removeItem(this.SHARE_DRAFT_KEY); } catch (e) { /* ignore */ }
    },

    updateCharCount: function(textarea) {
        const count = textarea.value.length;
        document.getElementById('char-count').textContent = tr('share.chars', { count });
    },

    // A Review was sent from this device: the Hero stops inviting one.
    markShared: function() {
        if (typeof hero !== 'undefined') hero.markShared();
    },

    // Sends the photo of a review that is already saved. Resolves to whether
    // it arrived; never rejects, so a photo can't make a saved review look lost.
    sendReviewPhoto: function(photo, id, code) {
        // A phone can take very long to hand over a picture; don't wait forever.
        const late = new Promise(resolve => setTimeout(resolve, 20000, null));
        return Promise.race([photo, late]).then(blob => {
            if (!blob || !id || typeof code !== 'string' || !code) return false;
            return this.apiFetch(`/api/submissions/${encodeURIComponent(id)}/photo`, {
                method: 'POST',
                headers: { 'Content-Type': 'image/jpeg', 'X-Photo-Code': code, 'Accept': 'application/json' },
                body: blob,
                timeoutMs: 75000 // the API waits up to 60 s for a slow phone
            }).then(res => res.ok);
        }).catch(() => false);
    },

    handleFormSubmit: function(e) {
        e.preventDefault();
        // Enter in a field of step 1 or 2 means "Seterusnya", not submit.
        if ((this._shareStep || 1) < 3) { this.shareGo(1); return; }
        // Re-check every step: a draft restored from an older page could have
        // left an earlier step incomplete.
        for (let st = 1; st <= 3; st++) {
            const errs = this.validateShareStep(st);
            if (errs.length) {
                if (st !== 3) this.showShareStep(st, false);
                this.showFieldErrors(errs);
                return;
            }
        }
        const rating = document.getElementById('share-rating').value;

        const selectedUniversity = this.shareUniversity();

        // Caps mirror the coercion limits in coerceSubmissions exactly, so a
        // value cannot change length between being sent and being read back.
        const newSub = {
            id: this.generateId(),
            name: this.fieldValue('share-name', 50),
            university: selectedUniversity,
            course: this.fieldValue('share-course', 100),
            courseCategory: document.getElementById('share-category').value,
            laptopBrand: document.getElementById('share-brand').value,
            laptopModel: this.fieldValue('share-model', 100),
            cpu: this.specUnsure('cpu') ? this.SPEC_UNSURE : this.fieldValue('share-cpu', 100),
            gpu: this.specUnsure('gpu') ? this.SPEC_UNSURE : (this.fieldValue('share-gpu', 100) || null),
            ramGb: parseInt(document.getElementById('share-ram').value),
            storageGb: parseInt(document.getElementById('share-storage').value),
            priceRm: parseInt(document.getElementById('share-price').value),
            rating: parseInt(rating),
            reviewText: this.fieldValue('share-review', 500),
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
            submitBtn.textContent = tr('common.sending');
        }

        const photos = typeof ReviewPhoto !== 'undefined' ? ReviewPhoto : null;
        const photo = photos ? photos.take() : null; // null: no photo chosen
        if (photos) photos.lock(true);

        const steps = e.target.querySelectorAll('.share-step');
        const restoreButton = () => {
            if (photos) photos.lock(false);
            steps.forEach(f => { f.disabled = false; });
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
            if (!res.ok) {
                restoreButton();
                this.showToast(this.writeErrorMessage(res));
                return;
            }

            // Adopt the server's id so a later helpful-vote targets the real row.
            if (res.body && typeof res.body.id === 'string') {
                newSub.id = res.body.id;
            }
            this.state.allSubmissions.unshift(newSub);
            this.saveToStorage();
            this.markShared();
            this.clearShareDraft(); // saved: a reload during the upload must not offer it again

            if (!photo) { finish(); return; }
            // The review is safe: say so, and hold the form still until it is cleared.
            photos.uploading();
            steps.forEach(f => { f.disabled = true; });
            this.sendReviewPhoto(photo, res.body && res.body.id, res.body && res.body.photoCode)
                .then(sent => finish(sent));
        }, () => { // only the request itself: a later fault must not say the review was lost
            restoreButton();
            this.showToast(tr('share.offline'));
        });

        const finish = photoSent => {
            restoreButton();
            const shareOpen = () => !document.getElementById('view-share').classList.contains('hidden');
            const say = () => this.showToast(tr(photoSent === undefined ? 'share.done' : photoSent ? 'share.done-photo' : 'share.done-no-photo'));
            // An upload can take a while: whoever went elsewhere stays there.
            if (!shareOpen()) say();
            else {
                const late = new Promise((resolve, reject) => setTimeout(reject, 3000));
                Promise.race([this.loadCelebrate(), late]).then(() => {
                    if (shareOpen()) this.showShareDone(newSub, photoSent); else say();
                }).catch(() => { // its files did not come: the message, then Teroka
                    say();
                    setTimeout(() => { if (shareOpen()) this.switchTab('explore'); }, 1000);
                });
            }

            e.target.reset();
            if (photos) photos.clear();
            this.syncSpecUnsure();
            this.clearAutofillNote();
            this._warnAck = null;
            document.getElementById('share-warn').hidden = true;
            this.setShareRating(0);
            this.resetUniversity();
            document.getElementById('char-count').textContent = tr('share.chars', { count: 0 });
            this.clearShareDraft();
            this.clearAllShareErrors();
            this.showShareStep(1, false);

            this.renderAll();
        };
    },

    // One place that turns a failed write into something a human can act on.
    // A bare "error" toast tells the visitor nothing about whether to retry or
    // fix their input.
    writeErrorMessage: function(res) {
        if (res.status === 429) {
            return tr('write.too-many');
        }
        if (res.status === 422 || res.status === 400) {
            return tr('write.invalid');
        }
        if (res.status === 404) {
            return tr('write.gone');
        }
        if (res.status >= 500) {
            return tr('write.server');
        }
        return tr('write.failed');
    },

    // --- Leaderboard ---
    // Fewer contributions than this and the average rating carries no signal.
    // 3 is a judgement call, not a statistic; it is the point where one opinion
    // stops being the whole story for a university.
    LEADERBOARD_MIN_SAMPLE: 3,
    // Ranks shown on the Dashboard; the rest fold under "Lihat semua universiti".
    LEADERBOARD_TOP: 10,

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

        const all = Object.keys(uniStats).map(name => {
            const stats = uniStats[name];
            const avg = stats.ratingSum / stats.count;
            return {
                name,
                count: stats.count,
                helpful: stats.helpful,
                avg: avg.toFixed(1),
                score: (stats.count * 3) + (stats.helpful * 2) + (avg * 10)
            };
        });

        // Only universities with enough submissions are ranked at all. Below
        // the threshold the average rating is one person's opinion, so those
        // universities go under "Hampir masuk Leaderboard", not at the bottom
        // of the ranking where their position would still imply a comparison.
        const min = this.LEADERBOARD_MIN_SAMPLE;
        const ranking = all.filter(r => r.count >= min).sort((a, b) => b.score - a.score);
        const unranked = all.filter(r => r.count < min)
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, this.locale()));

        this.renderLeaderboardFormula(ranking.length, unranked.length);

        const uniLink = name => this.el('a', {
            class: 'uni-link', role: 'button', tabindex: '0', 'data-uni': name, text: name
        });

        // The podium island (owner, 2026-12-07) reads the top 3 from its
        // placeholder, so it gets it even if it mounts later; the event tells
        // a mounted island to re-read. Without a real top 3 the island shows
        // an empty podium. The vanilla podium below is the fallback (ADR
        // 0007): its #podium is gone once the island has mounted.
        const podiumData = ranking.length >= 3
            ? { state: 'ready', places: ranking.slice(0, 3).map(r => ({ name: r.name, score: Math.round(r.score) })) }
            : { state: 'empty', places: [] };
        const podiumHost = document.querySelector('[data-island="podium"]');
        if (podiumHost) {
            podiumHost.dataset.podium = JSON.stringify(podiumData);
            podiumHost.dataset.podiumState = podiumData.state;
        }
        document.dispatchEvent(new CustomEvent('siswaspec:podium', { detail: podiumData }));

        // Podium only when there is a real top 3; otherwise explain why not.
        const podium = document.getElementById('podium');
        if (podium) podium.innerHTML = '';
        if (podium) podium.classList.toggle('hidden', ranking.length < 3);
        if (podium && ranking.length >= 3) {
            // DOM order 1, 2, 3 so screen readers and the stacked phone layout
            // read the winner first; CSS places them 2-1-3 on wider screens.
            const places = [
                { data: ranking[0], class: 'gold', place: '1', label: tr('lb.first') },
                { data: ranking[1], class: 'silver', place: '2', label: tr('lb.second') },
                { data: ranking[2], class: 'bronze', place: '3', label: tr('lb.third') }
            ];
            places.forEach(p => {
                podium.appendChild(this.el('div', { class: 'podium-bar ' + p.class }, [
                    this.el('div', { class: 'trophy', role: 'img', 'aria-label': p.label, text: p.place }),
                    this.el('div', { class: 'podium-uni' }, [uniLink(p.data.name)]),
                    this.el('div', { class: 'podium-score', text: Math.round(p.data.score) })
                ]));
            });
        }

        const note = document.getElementById('leaderboard-insufficient');
        note.innerHTML = '';
        // Once any campus has a review, "Hampir masuk Leaderboard" says how
        // far the podium is, so this box is for no reviews and failed loads.
        const failed = this.state.reviewsStatus !== 'ok';
        note.classList.toggle('hidden', failed ? ranking.length >= 3 : all.length > 0);
        if (failed) {
            note.appendChild(this.dataStatusBlock('reviews'));
        } else if (all.length === 0) {
            note.appendChild(this.el('h3', { text: tr('lb.none') }));
            note.appendChild(this.el('p', {
                text: tr('lb.none-body', { min })
            }));
            note.appendChild(this.el('button', {
                type: 'button', class: 'btn-primary', 'data-act': 'tab', 'data-arg': 'share',
                text: tr('lb.share')
            }));
        }

        // Ranking table: ranked universities only.
        const tableWrap = document.getElementById('ranking-table-wrap');
        tableWrap.classList.toggle('hidden', ranking.length === 0);
        const tbody = document.getElementById('ranking-tbody');
        const moreBody = document.getElementById('ranking-more-tbody');
        tbody.innerHTML = '';
        moreBody.innerHTML = '';
        ranking.forEach((r, idx) => {
            (idx < this.LEADERBOARD_TOP ? tbody : moreBody).appendChild(this.el('tr', null, [
                this.el('td', { text: '#' + (idx + 1) }),
                this.el('td', null, [this.uniTwoNames(r.name)]),
                this.el('td', { text: r.count }),
                this.el('td', { text: r.helpful }),
                this.el('td', { text: r.avg }),
                this.el('td', null, [this.el('strong', { text: Math.round(r.score) })])
            ]));
        });

        document.getElementById('leaderboard-more').classList.toggle('hidden', ranking.length <= this.LEADERBOARD_TOP);
        this._almost = { ranked: ranking.length, list: unranked };
        this.renderAlmost();
        if (typeof Motion !== 'undefined') Motion.reveal([...tbody.querySelectorAll('tr'), ...document.querySelectorAll('#lb-almost-cards > li')]);
    },

    // Short name first, the full name small after it: one link to its reviews.
    uniTwoNames: function(name) {
        const short = this.uniShort(name);
        return this.el('a', { class: 'uni-link uni-two', role: 'button', tabindex: '0', 'data-uni': name }, short && short !== name
            ? [this.el('b', { text: short }), ' ', this.el('span', { text: name })]
            : [this.el('b', { text: name })]);
    },

    // Campuses with too few reviews to be ranked, closest first, and how to
    // help each one (docs/specs/leaderboard-almost.md).
    _almost: null,
    _almostAll: false,
    renderAlmost: function() {
        const { ranked, list } = this._almost;
        const min = this.LEADERBOARD_MIN_SAMPLE;
        const count = (key, n, vars) => n === 1 ? tr(key + '-1', vars) : tr(key, Object.assign({ n }, vars));
        document.getElementById('lb-almost').classList.toggle('hidden', list.length === 0);
        // The fewest reviews that fill the podium: the closest campuses first;
        // a place none of them can fill needs a new campus, so all of them.
        let left = 0;
        for (let i = 0; i < 3 - ranked; i++) left += min - (list[i] ? list[i].count : 0);
        document.getElementById('lb-almost-note').textContent = (left ? count('lb.almost-open', left) : '') + tr('lb.almost-note', { min });
        // Until the podium is full the mascot stands on it.
        document.getElementById('lb-almost-pal').classList.toggle('hidden', left > 0);

        if (!this._almostPhone) {
            this._almostPhone = matchMedia('(max-width: 640px)');
            this._almostPhone.addEventListener('change', () => this.renderAlmost());
        }
        const max = this._almostPhone.matches ? 3 : 6;
        const link = this.SITE_URL + (document.documentElement.lang === 'en' ? '/en' : '') + '/#/share';
        document.getElementById('lb-almost-cards').replaceChildren(...(this._almostAll ? list : list.slice(0, max)).map(r => {
            const need = min - r.count, uni = this.uniShort(r.name);
            return this.el('li', { class: 'almost-card glass-panel' }, [
                this.uniTwoNames(r.name),
                this.el('p', { class: 'almost-steps' }, [
                    ...Array.from({ length: min }, (_, i) => this.el('i', { class: i < r.count ? 'is-on' : null, 'aria-hidden': 'true' })),
                    this.el('span', { text: count('lb.almost-need', need) })
                ]),
                this.el('div', { class: 'almost-acts' }, [
                    this.el('button', { type: 'button', class: 'btn-link', 'data-act': 'share-uni', 'data-uni-name': r.name, 'aria-label': tr('lb.almost-share') + ', ' + uni, text: tr('lb.almost-share') }),
                    this.el('a', {
                        class: 'btn-link', target: '_blank', rel: 'noopener noreferrer', 'aria-label': tr('lb.almost-invite') + ', ' + uni,
                        href: 'https://wa.me/?text=' + encodeURIComponent(count('lb.almost-text', need, { uni }) + '\n' + link)
                    }, [tr('lb.almost-invite')])
                ])
            ]);
        }));
        const more = document.getElementById('lb-almost-more');
        more.classList.toggle('hidden', list.length <= max);
        more.setAttribute('aria-expanded', String(this._almostAll));
        more.textContent = this._almostAll ? tr('lb.almost-less') : count('lb.almost-more', list.length - max);
    },

    toggleAlmost: function() {
        this._almostAll = !this._almostAll;
        const shown = document.getElementById('lb-almost-cards').children.length;
        this.renderAlmost();
        // On to the first new card; closed again, the button stays in view.
        if (this._almostAll) document.getElementById('lb-almost-cards').children[shown].querySelector('.uni-link').focus({ preventScroll: true });
        else document.getElementById('lb-almost-more').scrollIntoView({ block: 'nearest' });
    },

    // Kongsi with the card's university filled in. What the student picked or
    // typed there stays; a name an earlier card filled in does not.
    _uniFromCard: '',
    shareForUni: function(name) {
        const box = document.getElementById('share-university');
        const custom = document.getElementById('share-university-custom');
        const now = custom.value.trim() || box.value.trim();
        this.switchTab('share');
        if (now && now !== this._uniFromCard) return;
        this._uniFromCard = name;
        delete box.dataset.official;
        custom.value = '';
        box.value = name;
        const settle = () => {
            this.uniResolveTyped();
            if (box.value !== name || box.dataset.official || !this.uniIndex) return;
            box.value = '';
            this.uniShowCustom(true);
            custom.value = name;
            this.saveShareDraft();
        };
        this.saveShareDraft();
        if (this._uniFailed) this.uniListFailed();
        else this.loadUniversities().then(settle);
    },

    // The leaderboard published a bare "Skor" column with no definition, which
    // reads as an authoritative ranking of universities. It is a ranking of
    // contribution activity on this site. State the formula and the limits.
    renderLeaderboardFormula: function(rankedCount, unrankedCount) {
        const el = document.getElementById('leaderboard-formula-body');
        if (!el) return;
        el.textContent = '';
        const min = this.LEADERBOARD_MIN_SAMPLE;
        const para = (text, cls) => el.appendChild(this.el('p', cls ? { class: cls, text } : { text }));

        para(tr('lb.formula'));
        para(tr('lb.formula-note'));
        para(tr('lb.formula-min', { min })
            + tr('lb.formula-now', { ranked: rankedCount, unranked: unrankedCount }), 'qm-caveat');
    },

    openUniModal: function(uniName) {
        document.getElementById('modal-uni-name').textContent = uniName;
        const body = document.getElementById('modal-body');
        
        const subs = this.state.allSubmissions.filter(s => s.university === uniName);

        body.innerHTML = '';
        body.appendChild(this.el('h3', { text: tr('lb.uni-list', { n: subs.length }) }));
        body.appendChild(this.el('ul', { class: 'modal-sub-list' }, subs.map(s =>
            this.el('li', { class: 'modal-sub-item' }, [
                this.el('strong', { text: s.laptopBrand + ' ' + s.laptopModel }),
                this.el('br'),
                this.el('small', { text: tr('lb.uni-item', { course: s.course, name: s.name }) })
            ])
        )));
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
    // Motion (docs/specs/quickmatch-premium.md) follows motion.js: transform
    // and opacity, off under reduced motion. One exception, agreed with the
    // owner: the panel height eases between steps (one element, 300ms).
    QM_EASE: 'cubic-bezier(0.22, 1, 0.36, 1)',
    QM_PICK_DELAY_MS: 280,
    qmReduced: function() {
        return typeof Motion !== 'undefined' ? Motion.reduced() : false;
    },
    qmPress: function(box, arg) {
        if (!box) return;
        box.querySelectorAll('[aria-pressed]').forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('data-arg') === arg)));
    },
    // The pick is shown (marigold edge, the tick draws) before the step moves
    // on; under reduced motion it moves on at once.
    qmAfterPick: function(fn) {
        clearTimeout(this._qmPickTimer);
        if (this.qmReduced()) { fn(); return; }
        this._qmPickTimer = setTimeout(fn, this.QM_PICK_DELAY_MS);
    },
    qmSelectCategory: function(cat) {
        if (this.state.quickMatchStep !== 1) return;
        this.state.qmData.category = cat;
        const linkNote = document.getElementById('qm-link-note');
        if (linkNote) linkNote.remove();
        this.qmPress(document.getElementById('qm-cat-cards'), cat);
        this.qmAfterPick(() => { if (this.state.quickMatchStep === 1) this.qmNextStep(); });
    },
    qmInitBudget: function() {
        const pm = document.querySelectorAll('#qm-step-2 .qm-pm');
        pm.forEach(b => { if (!b.firstChild) b.appendChild(this.lineIcon(parseInt(b.getAttribute('data-arg'), 10) < 0 ? 'minus' : 'plus')); });
        this.qmUpdateBudget(this.state.qmData.budget || this.QM_DEFAULT_BUDGET, { instant: true });
    },
    // One place for every budget control: the slider, -/+, the chips and
    // Mula Semula all land here, so the number, the slider, the rolling amount
    // and the pressed chip never disagree.
    qmUpdateBudget: function(val, opts) {
        const slider = document.getElementById('qm-budget-slider');
        const min = slider ? parseInt(slider.min, 10) : 1000;
        const max = slider ? parseInt(slider.max, 10) : 10000;
        let v = parseInt(val, 10);
        if (!isFinite(v)) v = this.QM_DEFAULT_BUDGET;
        v = Math.max(min, Math.min(max, v));
        this.state.qmData.budget = v;
        // formatPrice, not 'RM' + val: every other price on the page is
        // "RM 4,000" and the slider was the one place printing "RM4000".
        const text = this.formatPrice(v);
        const label = document.getElementById('qm-budget-val');
        if (label) label.textContent = text;
        if (slider) {
            if (slider.value !== String(v)) slider.value = String(v);
            slider.setAttribute('aria-valuetext', text);
            slider.style.setProperty('--qm-fill', ((v - min) / (max - min) * 100) + '%');
        }
        document.querySelectorAll('#qm-step-2 .qm-chip').forEach(c => c.setAttribute('aria-pressed', String(parseInt(c.getAttribute('data-arg'), 10) === v)));
        this.qmRenderOdometer(v, opts && opts.instant);
    },
    // "RM" then one column of 0-9 per digit, moved with translateY so the
    // digits roll. Rebuilt only when the number of digits changes.
    qmRenderOdometer: function(v, instant) {
        const box = document.getElementById('qm-odo');
        if (!box) return;
        const s = v.toLocaleString('en-MY');
        if (box.getAttribute('data-len') !== String(s.length)) {
            box.setAttribute('data-len', String(s.length));
            box.replaceChildren(this.el('span', { class: 'qm-odo-rm', text: 'RM' }), ...[...s].map(c => /\d/.test(c)
                ? this.el('span', { class: 'qm-odo-col' }, [this.el('span', { class: 'qm-odo-strip' }, [...'0123456789'].map(d => this.el('span', { text: d })))])
                : this.el('span', { class: 'qm-odo-sep', text: c })));
            instant = true;
        }
        const digits = [...s].filter(c => /\d/.test(c));
        box.classList.toggle('qm-odo-instant', !!instant);
        box.querySelectorAll('.qm-odo-strip').forEach((st, i) => { st.style.transform = `translateY(-${digits[i]}em)`; });
    },
    qmSelectPriority: function(prio) {
        if (this.state.quickMatchStep !== 3) return;
        this.state.qmData.priority = prio;
        this.qmPress(document.getElementById('qm-prio-cards'), prio);
        this.qmAfterPick(() => { if (this.state.quickMatchStep === 3) this.calculateQuickMatch(); });
    },
    // Advancing a step hides the control that was just activated, so the browser
    // drops focus to <body>. A keyboard user then has to Tab from the top of the
    // document to reach the step they were sent to. Move focus to the new step's
    // heading instead: it announces the step to a screen reader and puts the
    // next Tab right before that step's controls.
    focusQmStep: function(stepEl) {
        if (!stepEl) return;
        const target = stepEl.querySelector('h2') || stepEl;
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus();
    },
    // Swaps panes at once (callers and tests see the new pane immediately),
    // then slides the new one in from the side it came from and eases the
    // panel height. dir: 1 forward, -1 back.
    qmShowPane: function(fromEl, toEl, dir) {
        const stage = document.getElementById('qm-stage');
        const h0 = stage ? stage.offsetHeight : 0;
        if (fromEl && fromEl !== toEl) fromEl.classList.add('hidden');
        toEl.classList.remove('hidden');
        if (typeof toEl.animate !== 'function') return;
        if (this.qmReduced()) {
            toEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
            return;
        }
        const h1 = stage ? stage.offsetHeight : 0;
        if (stage && h0 && h0 !== h1 && stage.offsetParent) {
            stage.classList.add('qm-stage-moving');
            const a = stage.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 300, easing: this.QM_EASE });
            const done = () => stage.classList.remove('qm-stage-moving');
            a.onfinish = done; a.oncancel = done;
        }
        toEl.animate([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }],
            { duration: 300, easing: this.QM_EASE });
    },

    qmNextStep: function() {
        if (this.state.quickMatchStep < 3) {
            const cur = document.getElementById(`qm-step-${this.state.quickMatchStep}`);
            this.state.quickMatchStep++;
            const next = document.getElementById(`qm-step-${this.state.quickMatchStep}`);
            this.qmShowPane(cur, next, 1);
            this.updateQmIndicator();
            this.focusQmStep(next);
        }
    },
    qmPrevStep: function() {
        if (this.state.quickMatchStep > 1) {
            const cur = document.getElementById(`qm-step-${this.state.quickMatchStep}`);
            this.state.quickMatchStep--;
            const prev = document.getElementById(`qm-step-${this.state.quickMatchStep}`);
            this.qmShowPane(cur, prev, -1);
            this.updateQmIndicator();
            this.focusQmStep(prev);
        }
    },
    // Steps before the current one are done (full track, tick); the current one
    // is active (half track, aria-current). On the results all three are done.
    updateQmIndicator: function(allDone) {
        const step = this.state.quickMatchStep;
        for (let i = 1; i <= 3; i++) {
            const ind = document.getElementById(`step-${i}-ind`);
            if (!ind) continue;
            const done = allDone || i < step;
            ind.classList.toggle('done', done);
            ind.classList.toggle('active', done || i === step);
            if (!allDone && i === step) ind.setAttribute('aria-current', 'step');
            else ind.removeAttribute('aria-current');
            const dot = ind.querySelector('.qm-dot');
            if (dot && dot.getAttribute('data-done') !== String(done)) {
                dot.setAttribute('data-done', String(done));
                dot.replaceChildren(done ? this.lineIcon('check') : String(i));
            }
        }
    },
    // "Mula Semula" used to reset only the visible step, leaving qmData holding
    // the previous category/budget/priority. The next run then filtered on a
    // budget the slider no longer showed -- exactly the "recommends laptops you
    // cannot afford" failure this whole change set exists to remove. Reset the
    // data and the slider DOM together, or the three disagree.
    QM_DEFAULT_BUDGET: 4000,

    // ---- Sharing a result (docs/specs/quickmatch-share.md) ---------------
    // The sheet and what goes in it come in their own files, asked for once
    // they are needed. A failed load may be tried again.
    loadShare: function(file) {
        this._shareAsked = this._shareAsked || {};
        const once = (href, load) => {
            this._shareAsked[href] = this._shareAsked[href] || load().catch(err => { delete this._shareAsked[href]; throw err; });
            return this._shareAsked[href];
        };
        return Promise.all([
            once('/share-sheet.css', () => this.loadFile('link', { rel: 'stylesheet', href: '/share-sheet.css' })),
            ...['/share-sheet.js', file].map(src => once(src, () => this.loadFile('script', { src })))
        ]);
    },
    loadQmShare: function() { return this.loadShare('/quickmatch-share.js'); },

    // Every result pane ends here with what it shows: items is empty when
    // nothing fits the budget (a seller can still be asked).
    qmFound: function(found) {
        this._qmFound = Object.assign({ answers: Object.assign({}, this.state.qmData) }, found);
        this.clearQmShareBox();
        if (this._qmShared) {
            if (!found.items.length) return;
            document.getElementById('qm-results-heading').textContent = tr('qms.latest');
            document.getElementById('qm-budget-note').textContent = tr('qms.latest-note');
            return;
        }
        this.loadQmShare().catch(() => {}); // ready before the tap
        const some = found.items.length > 0;
        const btn = (side, icon) => this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'qm-share', 'data-arg': side, 'aria-haspopup': 'dialog' },
            [this.lineIcon(icon), tr('sheet.' + side)]);
        document.getElementById('qm-budget-note').after(this.el('div', { id: 'qm-share-box', class: 'qm-share-box' }, [
            this.el('img', { src: '/assets/brand/mascot-look.webp', alt: '', width: 64, height: 64, decoding: 'async' }),
            this.el('h3', { text: tr(some ? 'qms.box' : 'qms.box-seller') }),
            this.el('p', { text: tr(some ? 'qms.box-note' : 'qms.box-seller-note') }),
            this.el('div', { class: 'qm-share-btns' }, [some ? btn('friend', 'users') : null, btn('seller', 'store')])
        ]));
    },
    clearQmShareBox: function() {
        const box = document.getElementById('qm-share-box');
        if (box) box.remove();
    },

    // #/quickmatch/<id>: what someone shared. Without an id, the questions.
    routeQuickMatch: function(id) {
        const view = document.getElementById('view-quickmatch');
        const leave = () => {
            this._qmShared = null;
            view.classList.remove('is-shared');
            if (typeof QmShare !== 'undefined') QmShare.clearPage();
            this.qmReset();
        };
        if (!id) { if (this._qmShared) leave(); return; }
        if (this._qmShared === id) return;
        this._qmShared = id;
        this._qmRun = (this._qmRun || 0) + 1; // an answer on its way is not for this page
        clearTimeout(this._qmPickTimer);
        view.classList.add('is-shared');
        this.clearQmShareBox();
        for (let i = 1; i <= 3; i++) document.getElementById(`qm-step-${i}`).classList.add('hidden');
        document.getElementById('qm-results').classList.add('hidden');
        let line = 'qms.broken';
        this.loadQmShare().then(() => QmShare.openLink(id), () => { line = 'qms.load-failed'; return false; }).then(ok => {
            if (ok || this._qmShared !== id) return;
            history.replaceState(null, '', this.buildHash('quickmatch'));
            leave();
            const cards = document.getElementById('qm-cat-cards');
            cards.before(this.el('p', { id: 'qm-link-note', class: 'qm-note', role: 'status', text: tr(line) }));
        });
    },

    qmReset: function() {
        this._qmRun = (this._qmRun || 0) + 1; // a late spec answer must not land after a reset
        clearTimeout(this._qmPickTimer);
        const results = document.getElementById('qm-results');
        // Hide every step pane, not just the one quickMatchStep points at: the
        // pointer and the visible pane can disagree, and hiding the wrong one
        // leaves two panes on screen at once.
        for (let i = 1; i <= 3; i++) {
            const pane = document.getElementById(`qm-step-${i}`);
            if (pane) pane.classList.add('hidden');
        }
        this.state.quickMatchStep = 1;
        this.state.qmData = { category: '', budget: this.QM_DEFAULT_BUDGET, priority: '' };
        document.querySelectorAll('#view-quickmatch .qm-card[aria-pressed]').forEach(b => b.setAttribute('aria-pressed', 'false'));
        this.qmUpdateBudget(this.QM_DEFAULT_BUDGET, { instant: true });

        const first = document.getElementById('qm-step-1');
        this.qmShowPane(results, first, -1);
        this.updateQmIndicator();
        // "Mula Semula" lives inside the results pane it just hid, so focus would
        // otherwise be lost the same way.
        this.focusQmStep(first);
    },
    // Returns the score plus the components that actually fired, so the UI can
    // show its working instead of an unexplained percentage.
    qmScore: function(s, category, reqs, minStorage, priority) {
        const parts = [];
        let score = 50;
        parts.push({ label: tr('qm.part-base'), delta: 50 });

        if (s.courseCategory === category) {
            score += 20;
            parts.push({ label: tr('qm.part-same-cat'), delta: 20 });
        }

        if (s.ramGb >= reqs.minRamGb) {
            score += 10;
            parts.push({ label: tr('qm.part-ram-ok', { ram: s.ramGb, min: reqs.minRamGb }), delta: 10 });
        } else {
            score -= 20;
            parts.push({ label: tr('qm.part-ram-low', { ram: s.ramGb, min: reqs.minRamGb }), delta: -20 });
        }

        if (s.storageGb >= minStorage) {
            score += 10;
            parts.push({ label: tr('qm.part-storage-ok', { storage: s.storageGb, min: minStorage }), delta: 10 });
        } else {
            score -= 10;
            parts.push({ label: tr('qm.part-storage-low', { storage: s.storageGb, min: minStorage }), delta: -10 });
        }

        if (reqs.needsDiscreteGpu && this.hasGpu(s)) {
            score += 10;
            parts.push({ label: tr('qm.part-gpu'), delta: 10 });
        }

        if (priority === 'performance' && this.hasGpu(s)) {
            score += 10;
            parts.push({ label: tr('qm.part-perf'), delta: 10 });
        }

        return { score: Math.min(100, Math.max(0, score)), parts };
    },

    // How many results the grid shows. Referenced by both the slice and the
    // budget note, so the note can never claim a different number than the
    // grid renders.
    QM_RESULT_LIMIT: 3,

    // A 20% match wearing the same confident green pill as an 85% one tells the
    // student the wrong thing, especially under a heading that says "best
    // recommendation". Tier the pill so weak matches look weak. A laptop with
    // less RAM or storage than the course needs is never "Sesuai", whatever its
    // other points add up to (owner, 2026-12-26); score and order don't change.
    qmScoreTier: function(score, belowMin) {
        if (score >= 70 && !belowMin) return { cls: 'score-strong', word: tr('qm.tier-strong') };
        if (score >= 45) return { cls: 'score-partial', word: tr('qm.tier-partial') };
        return { cls: 'score-weak', word: tr('qm.tier-weak') };
    },

    // A category needs this many graduate reviews within budget before Quick
    // Match trusts reviews; below it, results come from laptops on sale
    // (UI/UX spec, Phase 3a).
    QM_REVIEW_MIN: 3,
    QM_MATCH_TIMEOUT_MS: 5000,

    calculateQuickMatch: function() {
        const { category, budget, priority } = this.state.qmData;
        const reqs = SEED_DATA.courseRequirements[category] || { minRamGb: 8, needsDiscreteGpu: false };
        const minStorage = reqs.minStorageGb || 256;

        // Budget is a hard constraint. It used to be a `+= 10` bonus, which
        // meant a laptop three times over budget could still be shown as
        // "100% Sesuai" as long as the specs matched — a buying guide
        // recommending things the student cannot buy. Filter first, score after.
        const affordable = this.state.allSubmissions.filter(s => s.priceRm <= budget);
        const scored = affordable.map(s => {
            const r = this.qmScore(s, category, reqs, minStorage, priority);
            return { ...s, compatibilityScore: r.score, scoreParts: r.parts, belowMin: !(s.ramGb >= reqs.minRamGb && s.storageGb >= minStorage) };
        });
        scored.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
        const best = scored.slice(0, this.QM_RESULT_LIMIT);
        const reviewsInCat = affordable.filter(s => s.courseCategory === category).length;

        const resultsEl = document.getElementById('qm-results');
        this.qmShowPane(document.getElementById('qm-step-3'), resultsEl, 1);
        this.updateQmIndicator(true);
        this.renderQmSummary(category, budget, priority);
        // advisor.js is a separate script; count only if it loaded.
        const shared = !!this._qmShared; // a friend's link, opened: not a match they did
        if (!shared && typeof advisor !== 'undefined') advisor.track('quickmatch_completed');

        const showReviews = (fallbackNote) => {
            this.renderQmResultsHeading(best);
            this.renderQmBudgetNote(budget, affordable.length, category);
            this.qmFound({ kind: 'reviews', items: best });
            if (fallbackNote) {
                const note = document.getElementById('qm-budget-note');
                note.textContent = fallbackNote + ' ' + note.textContent;
            }
            this.renderQmFormula(category, reqs, minStorage, priority, budget);
            const grid = document.getElementById('qm-results-grid');
            grid.textContent = '';
            best.forEach(s => grid.appendChild(this.buildQmCard(s)));
            if (typeof Motion !== 'undefined') Motion.stagger(grid);
            this.qmFillMeters(grid);
        };

        if (reviewsInCat >= this.QM_REVIEW_MIN) {
            showReviews();
            if (!shared) this.focusQmStep(resultsEl);
            return;
        }

        // Not enough graduate reviews for this course: ask the advisor for
        // laptops on sale, ranked the same way the AI ranks them.
        const run = this._qmRun = (this._qmRun || 0) + 1;
        this.renderQmLoading(category);
        if (!shared) this.focusQmStep(resultsEl);
        this.fetchQmMatch(category, budget, priority).then(body => {
            if (run !== this._qmRun) return;
            if (body && (body.listings.length || body.cheapestMeetingMinimum)) {
                this.renderQmSpecs(body, category, budget);
            } else if (best.length) {
                showReviews(tr('qm.listings-error'));
            } else {
                this.renderQmEmpty(category, budget);
            }
        });
    },

    // Resolves to the advisor's /match body, or null when it is unreachable,
    // slow (over QM_MATCH_TIMEOUT_MS) or malformed. Never rejects.
    // /match's pricesAsOfByShop, kept only as {shop: string}; null if not an object.
    qmShopDates: function(v) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
        const out = {};
        ['shopee', 'lazada'].forEach(k => { if (typeof v[k] === 'string') out[k] = v[k]; });
        return out;
    },

    fetchQmMatch: function(category, budget, priority) {
        if (typeof ADVISOR_BASE === 'undefined' || !ADVISOR_BASE || typeof fetch !== 'function') return Promise.resolve(null);
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, this.QM_MATCH_TIMEOUT_MS);
        const q = new URLSearchParams({ category: category, budget: String(budget), priority: priority || '' });
        const timeout = new Promise(resolve => setTimeout(() => resolve(null), this.QM_MATCH_TIMEOUT_MS + 50));
        const req = fetch(`${ADVISOR_BASE}/match?${q}`, { signal: ctrl ? ctrl.signal : undefined, credentials: 'omit' })
            .then(r => (r.ok ? r.json() : null))
            .then(b => {
                if (!b || typeof b !== 'object' || !Array.isArray(b.listings)) return null;
                const ok = l => l && typeof l === 'object' && typeof l.id === 'string';
                return {
                    listings: b.listings.filter(ok).slice(0, this.QM_RESULT_LIMIT),
                    cheapestMeetingMinimum: ok(b.cheapestMeetingMinimum) ? b.cheapestMeetingMinimum : null,
                    pricesAsOf: typeof b.pricesAsOf === 'string' ? b.pricesAsOf.slice(0, 10) : '',
                    pricesAsOfByShop: this.qmShopDates(b.pricesAsOfByShop)
                };
            })
            .catch(() => null)
            .finally(() => clearTimeout(timer));
        return Promise.race([req, timeout]);
    },

    renderQmLoading: function(category) {
        this.clearQmShareBox();
        document.getElementById('qm-results-heading').textContent = tr('qm.searching');
        const note = document.getElementById('qm-budget-note');
        note.className = 'qm-note';
        note.textContent = tr('qm.checking-shops', { label: this.categoryLabel(category) });
        const grid = document.getElementById('qm-results-grid');
        grid.textContent = '';
        grid.appendChild(this.el('p', { class: 'muted-note qm-loading', text: tr('common.loading') }));
        document.getElementById('qm-formula-body').textContent = '';
    },

    renderQmSpecs: function(body, category, budget) {
        const label = this.categoryLabel(category);
        const cards = body.listings.length ? body.listings : [body.cheapestMeetingMinimum];
        const over = !body.listings.length;
        this._qmListings = {};
        cards.forEach(l => { this._qmListings[l.id] = l; });

        document.getElementById('qm-results-heading').textContent = over
            ? tr('qm.listings-none-heading')
            : tr('qm.listings-heading');
        const note = document.getElementById('qm-budget-note');
        note.className = 'qm-note' + (over ? ' qm-note-empty' : '');
        note.textContent = over
            ? tr('qm.listings-over', { label, budget: this.formatPrice(budget) })
            : tr('qm.listings-note', { label, min: this.QM_REVIEW_MIN, budget: this.formatPrice(budget) });

        const grid = document.getElementById('qm-results-grid');
        grid.textContent = '';
        const wrap = this.el('div', { class: 'ai-cards qm-spec-cards' });
        cards.forEach(l => {
            const card = advisor.buildCard(l, { idPrefix: 'qm-why-', compareAct: 'qm-compare', whyAct: 'qm-why',
                clickSource: 'quickmatch' });
            card.insertBefore(this.el('p', { class: 'qm-source qm-source-specs', text: tr('qm.source-specs') }), card.firstChild);
            wrap.appendChild(card);
        });
        wrap.appendChild(this.el('p', { class: 'ai-cards-note', text: advisor.cardsNote(cards, body.pricesAsOf, body.pricesAsOfByShop) }));
        grid.appendChild(wrap);
        if (typeof Motion !== 'undefined') Motion.stagger(wrap);
        this.renderQmSpecFormula(category);
        this.qmFound({ kind: 'listings', items: body.listings, asOf: body.pricesAsOf, dates: body.pricesAsOfByShop });
    },

    // Neither source has anything: point to where the student can go next
    // instead of stopping at an error.
    renderQmEmpty: function(category, budget) {
        const label = this.categoryLabel(category);
        document.getElementById('qm-results-heading').textContent = tr('qm.no-match-heading');
        const note = document.getElementById('qm-budget-note');
        note.className = 'qm-note qm-note-empty';
        note.textContent = tr('qm.no-match', { label, budget: this.formatPrice(budget) });
        const grid = document.getElementById('qm-results-grid');
        grid.textContent = '';
        grid.appendChild(this.el('div', { class: 'full-width text-center empty-cat' }, [
            this.el('p', { class: 'empty-cat-actions' }, [
                this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'tab', 'data-arg': 'explore', text: tr('qm.see-all') }),
                typeof advisor !== 'undefined' && advisor.enabled()
                    ? this.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'ai-open', 'data-source': 'quickmatch', text: tr('reviews.ask-ai-cat', { label }) })
                    : null
            ])
        ]));
        document.getElementById('qm-formula-body').textContent = '';
        this.qmFound({ kind: 'reviews', items: [] });
    },

    renderQmSpecFormula: function(category) {
        const el = document.getElementById('qm-formula-body');
        el.textContent = '';
        el.appendChild(this.el('p', { text: tr('qm.listings-formula', { label: this.categoryLabel(category) }) }));
        el.appendChild(this.el('ul', null, [
            tr('qm.listings-f1'),
            tr('qm.listings-f2'),
            tr('qm.listings-f3'),
            tr('qm.listings-f4')
        ].map(t => this.el('li', { text: t }))));
        el.appendChild(this.el('p', { class: 'qm-caveat', text: tr('qm.listings-same') }));
    },

    qmCompare: function(id) {
        const l = this._qmListings && this._qmListings[id];
        if (l) this.addListingToCompare(l);
    },

    // "Cadangan Terbaik Untuk Anda" is a claim, and with budget now a hard
    // filter it is frequently a false one: the top survivor can score 20%.
    // The heading follows the best score instead of asserting quality.
    renderQmResultsHeading: function(best) {
        const h = document.getElementById('qm-results-heading');
        if (!h) return;

        if (!best.length) {
            h.textContent = tr('qm.none-in-budget-heading');
            return;
        }

        const top = best[0].compatibilityScore;
        // The heading claims "best" only when a card says "Sesuai".
        if (best.some(s => this.qmScoreTier(s.compatibilityScore, s.belowMin).cls === 'score-strong')) h.textContent = tr('qm.best-heading');
        else if (top >= 45) h.textContent = tr('qm.closest-heading');
        else h.textContent = tr('qm.weak-heading');
    },

    // Nothing in budget is a real answer, not an empty grid. Tell the user the
    // cheapest price that exists so the next move is obvious.
    renderQmBudgetNote: function(budget, matchCount, category) {
        const note = document.getElementById('qm-budget-note');
        if (!note) return;
        note.textContent = '';
        note.className = 'qm-note';

        const all = this.state.allSubmissions;
        if (matchCount > 0) {
            // Say how many are shown, not just how many qualified. Stating
            // "10 of 15 in budget" above 3 cards leaves the reader wondering
            // where the other 7 went.
            const shown = Math.min(matchCount, this.QM_RESULT_LIMIT);
            note.textContent = tr('qm.budget-note', { matchCount, total: all.length, budget: this.formatPrice(budget), shown });
            return;
        }

        note.classList.add('qm-note-empty');
        if (!all.length) {
            note.textContent = tr('qm.no-data');
            return;
        }

        const cheapest = all.reduce((a, b) => (b.priceRm < a.priceRm ? b : a));
        const inCat = all.filter(s => s.courseCategory === category);
        let msg = tr('qm.over-budget', { budget: this.formatPrice(budget), cheapest: this.formatPrice(cheapest.priceRm) });
        if (inCat.length) {
            const cheapestCat = inCat.reduce((a, b) => (b.priceRm < a.priceRm ? b : a));
            msg += tr('qm.over-budget-cat', { price: this.formatPrice(cheapestCat.priceRm) });
        }
        msg += tr('qm.over-budget-end');
        note.textContent = msg;
    },

    // The score was previously an opaque percentage. This states the rule set
    // and the course thresholds it was run against.
    renderQmFormula: function(category, reqs, minStorage, priority, budget) {
        const el = document.getElementById('qm-formula-body');
        if (!el) return;
        el.textContent = '';

        const intro = document.createElement('p');
        intro.textContent = tr('qm.formula-intro', { budget: this.formatPrice(budget) });
        el.appendChild(intro);

        const ul = document.createElement('ul');
        const rules = [
            tr('qm.formula-cat'),
            tr('qm.formula-ram', { min: reqs.minRamGb }),
            tr('qm.formula-storage', { min: minStorage }),
            reqs.needsDiscreteGpu
                ? tr('qm.formula-gpu')
                : tr('qm.formula-gpu-none'),
            priority === 'performance'
                ? tr('qm.formula-perf')
                : tr('qm.formula-balanced'),
            tr('qm.formula-below-min')
        ];
        rules.forEach(r => {
            const li = document.createElement('li');
            li.textContent = r;
            ul.appendChild(li);
        });
        el.appendChild(ul);

        const caveat = document.createElement('p');
        caveat.className = 'qm-caveat';
        caveat.textContent = tr('qm.formula-caveat');
        el.appendChild(caveat);
    },

    // Built with createElement/textContent, same as the shop cards. The Quick
    // Match card used innerHTML with escaped strings; one pattern is easier to
    // keep right than two.
    // The three answers as chips over the results.
    renderQmSummary: function(category, budget, priority) {
        const box = document.getElementById('qm-summary');
        if (!box) return;
        const prio = { performance: tr('qm.prio-performance'), balanced: tr('qm.prio-balanced') }[priority] || '';
        box.replaceChildren(...[this.categoryLabel(category), tr('filter.under', { price: this.formatPrice(budget) }), prio]
            .filter(Boolean).map(t => this.el('li', { class: 'qm-summary-chip', text: t })));
    },
    // Each meter fills from 0 to its score after its card staggers in.
    qmFillMeters: function(grid) {
        if (!grid || this.qmReduced()) return;
        grid.querySelectorAll('.qm-meter-fill').forEach((f, i) => {
            if (typeof f.animate !== 'function') return;
            const to = f.style.getPropertyValue('--qm-score') || '1';
            f.animate([{ transform: 'scaleX(0)' }, { transform: `scaleX(${to})` }],
                { duration: 600, delay: 200 + i * 80, easing: this.QM_EASE, fill: 'backwards' });
        });
    },
    buildQmCard: function(s) {
        const div = document.createElement('div');
        div.className = 'laptop-card';

        div.appendChild(this.el('p', { class: 'qm-source qm-source-reviews', text: tr('qm.source-reviews') }));

        // A meter, not a pill (docs/specs/quickmatch-premium.md): the tier word
        // and N/100 over a bar filled to the score, coloured by the same tiers.
        const tier = this.qmScoreTier(s.compatibilityScore, s.belowMin);
        const score = Math.max(0, Math.min(100, Number(s.compatibilityScore) || 0));
        const fill = this.el('span', { class: 'qm-meter-fill' });
        fill.style.setProperty('--qm-score', String(score / 100));
        const meter = this.el('div', { class: 'qm-meter qm-meter-' + tier.cls.replace('score-', '') }, [
            this.el('p', { class: 'qm-meter-label' }, [this.el('strong', { text: tier.word }), this.el('span', { text: `${score}/100` })]),
            this.el('span', { class: 'qm-meter-track', role: 'img', 'aria-label': tr('qm.meter-aria', { score, word: tier.word }) }, [fill])
        ]);

        const header = document.createElement('div');
        header.className = 'card-header';
        const brand = document.createElement('span');
        brand.className = 'brand-badge';
        brand.textContent = s.laptopBrand || '';
        const price = document.createElement('span');
        price.className = 'card-price';
        price.textContent = this.formatPrice(s.priceRm);
        header.appendChild(brand);
        header.appendChild(price);
        div.appendChild(header);

        const model = document.createElement('h2');
        model.className = 'laptop-model';
        model.textContent = s.laptopModel || '';
        div.appendChild(model);

        const specs = document.createElement('ul');
        specs.className = 'specs-list';
        [
            ['CPU', this.cpuText(s)],
            ['GPU', this.gpuText(s)],
            ['RAM', `${s.ramGb}GB`],
            [tr('spec.storage'), `${s.storageGb}GB`]
        ].forEach(([k, v]) => {
            const li = document.createElement('li');
            const strong = document.createElement('strong');
            strong.textContent = k + ': ';
            li.appendChild(strong);
            li.appendChild(document.createTextNode(v));
            specs.appendChild(li);
        });
        div.appendChild(specs);
        div.appendChild(meter);

        if (s.scoreParts && s.scoreParts.length) {
            const det = document.createElement('details');
            det.className = 'score-breakdown';
            const sum = document.createElement('summary');
            sum.textContent = tr('qm.why-score');
            det.appendChild(sum);
            const ul = document.createElement('ul');
            s.scoreParts.forEach(p => {
                const li = document.createElement('li');
                const sign = p.delta >= 0 ? '+' : '−';
                li.textContent = `${sign}${Math.abs(p.delta)}: ${p.label}`;
                if (p.delta < 0) li.className = 'part-negative';
                ul.appendChild(li);
            });
            det.appendChild(ul);
            div.appendChild(det);
        }

        return div;
    },

    // --- Q&A ---
    // Course tags are stored as machine keys ('CS', 'Art-Design'). Everything
    // else on the page is Malay, so they're shown with the BM label from
    // COURSE_CATEGORIES; an unknown tag shows as is.
    courseTagLabel: function(tag) {
        if (!tag) return tr('qa.general');
        return this.categoryLabel(tag);
    },

    // Answers longer than this get collapsed behind "Baca lagi". Long answers
    // pushed the reply form off-screen and made the thread hard to scan.
    ANSWER_CLAMP_CHARS: 180,

    renderQAView: function() {
        const list = document.getElementById('qa-list');
        list.innerHTML = '';

        // Sort a copy: .sort() mutates, so the original code reordered
        // state.qaData on every render.
        const questions = [...this.state.qaData]
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (this.state.qaStatus !== 'ok') {
            list.appendChild(this.dataStatusBlock('qa'));
            return;
        }

        if (!questions.length) {
            list.appendChild(this.el('div', { class: 'qa-empty' }, [
                this.el('h2', { text: tr('qa.none') }),
                this.el('p', { text: tr('qa.none-body') })
            ]));
            return;
        }

        questions.forEach(qa => list.appendChild(this.buildQaItem(qa)));
    },

    // Rebuilt with createElement/textContent. This was innerHTML with escaped
    // interpolation, which is the weakest pattern in the file and sat on the one
    // surface that accepts text from the general public.
    buildQaItem: function(qa) {
        const item = document.createElement('article');
        item.className = 'qa-item';

        const tag = document.createElement('span');
        tag.className = 'qa-tag';
        tag.textContent = this.courseTagLabel(qa.courseTag);
        item.appendChild(tag);

        const title = document.createElement('h2');
        title.className = 'qa-title';
        title.textContent = qa.questionTitle || '';
        item.appendChild(title);

        // Anchor so a question can be linked to directly, and so focusQuestion()
        // has something to scroll to after a deep link.
        item.id = 'q-' + String(qa.id);

        const meta = document.createElement('div');
        meta.className = 'qa-meta';
        meta.textContent = tr('qa.asked-by', { name: qa.askedBy || tr('qa.anonymous') });

        // The date was stored on every question and never shown, so a two-year-old
        // answer about a discontinued laptop read exactly like today's.
        const when = this.formatDateMs(qa.createdAt);
        if (when) {
            const time = document.createElement('time');
            time.className = 'qa-date';
            time.setAttribute('datetime', String(qa.createdAt));
            time.textContent = when;
            meta.appendChild(time);
        }
        item.appendChild(meta);

        const body = document.createElement('p');
        body.textContent = qa.questionBody || '';
        item.appendChild(body);

        const answers = document.createElement('div');
        answers.className = 'qa-answers';

        const count = document.createElement('h3');
        count.className = 'qa-answer-count';
        count.textContent = qa.answers.length
            ? tr('qa.answers', { n: qa.answers.length })
            : tr('qa.no-answers');
        answers.appendChild(count);

        qa.answers.forEach(ans => answers.appendChild(this.buildAnswerItem(qa, ans)));

        // The answer form used to be rendered for EVERY question at once: six
        // questions meant six live forms, ~30 extra focusable fields in the tab
        // order, and a wall of inputs nobody asked for. Now it is a button that
        // reveals one form on demand.
        const actions = document.createElement('div');
        actions.className = 'qa-actions';

        const isOpen = this.state.openAnswerFor === qa.id;
        if (isOpen) {
            answers.appendChild(this.buildAnswerForm(qa));
        } else {
            const ansBtn = document.createElement('button');
            ansBtn.type = 'button';
            ansBtn.className = 'btn-secondary';
            ansBtn.setAttribute('data-act', 'answer-open');
            ansBtn.setAttribute('data-id', qa.id);
            ansBtn.setAttribute('aria-expanded', 'false');
            ansBtn.textContent = tr('qa.answer-this');
            actions.appendChild(ansBtn);
        }

        const linkBtn = document.createElement('button');
        linkBtn.type = 'button';
        linkBtn.className = 'btn-link';
        linkBtn.setAttribute('data-act', 'qa-link');
        linkBtn.setAttribute('data-id', qa.id);
        linkBtn.textContent = tr('qa.copy-link');
        actions.appendChild(linkBtn);
        actions.appendChild(this.reportButton('question', qa.id));

        answers.appendChild(actions);
        item.appendChild(answers);

        return item;
    },

    // Absolute date, not "3 hari lepas". A relative label has to be recomputed to
    // stay true and reads as fresher than it is once the page has been open a
    // while; for a buying decision the actual date is what matters.
    formatDateMs: function(raw) {
        const ts = raw ? Date.parse(raw) : NaN;
        if (!Number.isFinite(ts)) return '';
        return new Date(ts).toLocaleDateString(this.locale(), {
            day: 'numeric', month: 'short', year: 'numeric'
        });
    },

    openAnswerForm: function(id) {
        // One open form at a time: two half-filled forms invite submitting the
        // wrong one, and it keeps the tab order short.
        this.state.openAnswerFor = this.state.openAnswerFor === id ? null : id;
        this.renderQAView();

        if (this.state.openAnswerFor) {
            // Move focus INTO the revealed form. Without this the keyboard user
            // presses the button and focus is destroyed by the re-render, landing
            // them back at the top of the document.
            const field = document.getElementById(`ans-answer-name-${id}`)
                || document.querySelector(`#q-${id} .answer-form input`);
            if (field) field.focus();
        }
    },

    // Deep link target: #/qa/<id>. Scrolls the question into view and marks it,
    // so a shared link lands on the question rather than the top of the list.
    focusQuestion: function(id) {
        const node = document.getElementById('q-' + String(id));
        if (!node) {
            this.showToast(tr('qa.not-found'));
            return;
        }
        document.querySelectorAll('.qa-item.qa-focused')
            .forEach(el => el.classList.remove('qa-focused'));
        node.classList.add('qa-focused');
        node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },

    copyQuestionLink: function(id) {
        const url = window.location.origin + window.location.pathname
            + this.buildHash('qa', id);
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(url).then(
                () => this.showToast(tr('qa.link-copied')),
                () => this.showToast(tr('qa.copy-failed'))
            );
        } else {
            this.showToast(tr('qa.copy-failed'));
        }
        this.switchTab('qa', id);
    },

    buildAnswerItem: function(qa, ans) {
        const wrap = document.createElement('div');
        wrap.className = 'answer-item';

        const text = String(ans.answerBody || '');
        if (text.length > this.ANSWER_CLAMP_CHARS) {
            // <details> gives the collapse for free: keyboard accessible, no JS
            // state to track, and the full text is always in the DOM for search.
            const det = document.createElement('details');
            det.className = 'answer-collapse';
            const sum = document.createElement('summary');
            sum.textContent = text.slice(0, this.ANSWER_CLAMP_CHARS).trimEnd() + tr('qa.read-more');
            det.appendChild(sum);
            const full = document.createElement('div');
            full.className = 'answer-full';
            full.textContent = text;
            det.appendChild(full);
            wrap.appendChild(det);
        } else {
            const bodyEl = document.createElement('div');
            bodyEl.textContent = text;
            wrap.appendChild(bodyEl);
        }

        const footer = document.createElement('div');
        footer.className = 'answer-footer';

        const who = document.createElement('span');
        who.className = 'answer-meta';
        who.textContent = tr('qa.by', { name: ans.answeredBy || tr('qa.anonymous') });
        footer.appendChild(who);

        footer.appendChild(this.buildAnswerVote(qa, ans));
        footer.appendChild(this.reportButton('answer', ans.id));
        wrap.appendChild(footer);
        return wrap;
    },

    // --- Laporkan (report a post) ---
    // A small text button, then a one-tap confirm, no reason form. The post is
    // hidden in this browser at once; the API hides it for everyone after 3
    // reports from different visitors (siswaspec-api README, "Reported posts").
    REPORT_PATHS: {
        submission: id => `/api/submissions/${encodeURIComponent(id)}/report`,
        question: id => `/api/qa/${encodeURIComponent(id)}/report`,
        answer: id => `/api/qa/answers/${encodeURIComponent(id)}/report`
    },

    reported: function() {
        if (!(this.state.reportedPosts instanceof Set)) this.state.reportedPosts = new Set();
        return this.state.reportedPosts;
    },

    withoutReportedSubmissions: function(subs) {
        const r = this.reported();
        return subs.filter(s => !r.has('submission:' + s.id));
    },

    withoutReportedQa: function(qa) {
        const r = this.reported();
        return qa
            .filter(q => !r.has('question:' + q.id))
            .map(q => Object.assign({}, q, { answers: (q.answers || []).filter(a => !r.has('answer:' + a.id)) }));
    },

    reportButton: function(kind, id) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-report';
        btn.setAttribute('data-act', 'report-open');
        btn.setAttribute('data-kind', kind);
        btn.setAttribute('data-id', String(id));
        btn.textContent = tr('report.button');
        return btn;
    },

    openReportConfirm: function(btn) {
        // One confirm open at a time.
        document.querySelectorAll('.report-confirm').forEach(box => this.closeReportConfirm(box, false));
        const kind = btn.getAttribute('data-kind');
        const id = btn.getAttribute('data-id');
        if (!this.REPORT_PATHS[kind] || !id) return;

        const box = document.createElement('span');
        box.className = 'report-confirm';
        box.setAttribute('role', 'group');
        box.setAttribute('data-kind', kind);
        box.setAttribute('data-id', id);

        const q = document.createElement('span');
        q.className = 'report-question';
        q.textContent = tr('report.confirm-' + kind);
        q.id = 'report-q-' + kind + '-' + id;
        box.setAttribute('aria-labelledby', q.id);

        const yes = document.createElement('button');
        yes.type = 'button';
        yes.className = 'report-yes';
        yes.setAttribute('data-act', 'report-yes');
        yes.textContent = tr('report.yes');

        const no = document.createElement('button');
        no.type = 'button';
        no.className = 'report-no';
        no.setAttribute('data-act', 'report-no');
        no.textContent = tr('report.no');

        box.append(q, yes, no);
        btn.replaceWith(box);
        yes.focus();
    },

    closeReportConfirm: function(box, refocus) {
        if (!box) return;
        const btn = this.reportButton(box.getAttribute('data-kind'), box.getAttribute('data-id'));
        box.replaceWith(btn);
        if (refocus) btn.focus();
    },

    reportPost: function(kind, id) {
        const path = this.REPORT_PATHS[kind];
        if (!path || !id) return;
        this.reported().add(kind + ':' + id);

        if (kind === 'submission') {
            this.state.allSubmissions = this.state.allSubmissions.filter(s => String(s.id) !== id);
            this.state.compareList = this.state.compareList.filter(c => c !== id);
            this.renderCompareCounter();
        } else {
            this.state.qaData = this.withoutReportedQa(this.state.qaData);
        }
        this.saveToStorage();
        this.renderAll();
        this.showToast(tr('report.thanks'));

        // Fire and forget: the post is already hidden for this visitor, and a
        // failed report (offline, rate limit) changes nothing they can see.
        this.apiFetch(path(id), { method: 'POST', headers: { 'Accept': 'application/json' } }).catch(() => {});
    },

    // Helpful votes on answers, using the same per-browser ledger as submission
    // votes. Deliberately a toggle, matching handleHelpfulVote: two buttons that
    // look alike must not behave differently. Not authentication — it stops the
    // same visitor double-counting in their own browser, nothing more.
    buildAnswerVote: function(qa, ans) {
        const voteKey = 'answer:' + ans.id;
        const voted = this.state.helpfulVotes.has(voteKey);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'answer-vote' + (voted ? ' voted' : '');
        btn.setAttribute('data-act', 'answer-vote');
        btn.setAttribute('data-qid', qa.id);
        btn.setAttribute('data-aid', ans.id);
        btn.setAttribute('aria-pressed', voted ? 'true' : 'false');

        // Always print the count, including 0. Hiding it at zero made the pill
        // look like a static tag rather than a control with a tally.
        const n = Number(ans.helpfulCount) || 0;
        btn.textContent = tr('qa.helpful', { n });
        btn.setAttribute('aria-label',
            voted ? tr('qa.unvote-aria', { n })
                  : tr('qa.vote-aria', { n }));
        return btn;
    },

    // Real <label>s. The inputs were placeholder-only, so the field name vanished
    // the moment the user typed and a screen reader had nothing stable to read.
    // Labels are visually hidden, not absent — the form stays compact.
    buildAnswerForm: function(qa) {
        const form = document.createElement('form');
        form.className = 'answer-form';
        form.setAttribute('data-act', 'answer-submit');
        form.setAttribute('data-id', qa.id);

        const hp = document.createElement('div');
        hp.className = 'hp-field';
        hp.setAttribute('aria-hidden', 'true');
        const hpInput = document.createElement('input');
        hpInput.type = 'text';
        hpInput.name = 'website';
        hpInput.tabIndex = -1;
        hpInput.autocomplete = 'off';
        hp.appendChild(hpInput);
        form.appendChild(hp);

        const mkField = (cls, labelText, maxLength) => {
            const id = `ans-${cls}-${qa.id}`;
            const label = document.createElement('label');
            label.className = 'sr-only';
            label.setAttribute('for', id);
            label.textContent = labelText;
            const input = document.createElement('input');
            input.type = 'text';
            input.id = id;
            input.className = cls;
            input.required = true;
            input.maxLength = maxLength;
            input.placeholder = labelText;
            input.autocomplete = 'off';
            form.appendChild(label);
            form.appendChild(input);
        };

        mkField('answer-name', tr('qa.your-name'), 50);
        mkField('answer-body', tr('qa.write-answer'), 200);

        const btn = document.createElement('button');
        btn.type = 'submit';
        btn.className = 'btn-primary btn-answer';
        btn.textContent = tr('qa.answer');
        form.appendChild(btn);

        // Last, on its own line, so the fields and button stay on one row.
        const note = document.createElement('p');
        note.className = 'field-hint';
        note.id = `ans-name-hint-${qa.id}`;
        note.textContent = tr('qa.name-public');
        form.appendChild(note);
        form.querySelector('.answer-name').setAttribute('aria-describedby', note.id);

        return form;
    },

    // Toggle, same contract as handleHelpfulVote. There is no answer-vote API
    // endpoint, so this is local-only: the visitor's own count is honoured in
    // their browser and nothing is sent to the server. Said plainly because it
    // means these counts are per-browser, not community totals.
    handleAnswerVote: function(questionId, answerId) {
        const qa = this.state.qaData.find(q => q.id === questionId);
        if (!qa) return;
        const ans = qa.answers.find(a => a.id === answerId);
        if (!ans) return;

        const voteKey = 'answer:' + answerId;
        const current = Number(ans.helpfulCount) || 0;

        if (this.state.helpfulVotes.has(voteKey)) {
            ans.helpfulCount = Math.max(0, current - 1);
            this.state.helpfulVotes.delete(voteKey);
        } else {
            ans.helpfulCount = current + 1;
            this.state.helpfulVotes.add(voteKey);
        }

        this.saveToStorage();
        // renderQAView rebuilds the whole list, so the button that was just
        // activated is destroyed and focus falls to <body>. A keyboard user would
        // vote and lose their place in the thread entirely. Re-focus the
        // equivalent button in the fresh DOM.
        this.renderQAView();
        const again = document.querySelector(`.answer-vote[data-aid="${CSS.escape(answerId)}"]`);
        if (again) again.focus();
    },

    handleAskQuestion: function(e) {
        e.preventDefault();
        const newQa = {
            id: this.generateId(),
            questionTitle: this.fieldValue('qa-title', 100),
            questionBody: this.fieldValue('qa-body', 500),
            askedBy: this.fieldValue('qa-name', 50),
            courseTag: document.getElementById('qa-tag').value,
            answers: [],
            createdAt: new Date().toISOString()
        };

        const form = e.target;
        const done = this.lockForm(form, tr('common.sending'));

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
            this.showToast(tr('qa.posted'));
        }).catch(() => {
            done();
            this.showToast(tr('qa.offline-q'));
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

        // Capped at the coerceQa limits (50 / 200) for the same reason as the
        // other two forms: maxlength on the input is strippable.
        const answeredBy = nameEl.value.slice(0, 50).trim();
        const answerBody = bodyEl.value.slice(0, 200).trim();
        const done = this.lockForm(form, tr('common.sending'));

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
                    ? tr('qa.gone')
                    : this.writeErrorMessage(res));
                return;
            }
            qa.answers.push({
                id: (res.body && res.body.id) || this.generateId(),
                answeredBy: answeredBy,
                answerBody: answerBody,
                helpfulCount: 0,
                createdAt: new Date().toISOString()
            });
            this.saveToStorage();
            this.renderQAView();
            this.showToast(tr('qa.answer-added'));
        }).catch(() => {
            done();
            this.showToast(tr('qa.offline-a'));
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
// Phones have no hover: primary buttons shimmer once when first seen (motion round, C1).
document.addEventListener('DOMContentLoaded', () => { if (typeof Motion !== 'undefined') Motion.shimmerOnce(document.querySelectorAll('.btn-primary')); });
