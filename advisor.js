// "Tanya SiswaSpecs": the AI laptop advisor chat panel.
//
// Talks to the siswaspec-advisor service over AG-UI: POST the conversation,
// read back a stream of events (text, laptop cards, errors). Kept in its own
// file and its own object so the rest of the site works exactly as before when
// the advisor is off, down or not yet deployed.
//
// Security rules this file must keep:
//   - Every model-written string is rendered with textContent, never as HTML.
//   - Cards are built from listing data the service sends, through the same
//     URL and image allowlists the Teroka grid uses (app.safeShopUrl,
//     app.modelImageUrl).
//   - The conversation lives in sessionStorage only: it survives switching
//     tabs and reloading, and is gone when the browser tab closes.
//   - The panel makes no request until the student opens it.

// Single place the advisor origin is declared. Like API_BASE in app.js, it
// must stay in sync with connect-src in _headers, or the CSP blocks the fetch.
// The siswaspec-advisor service on Railway (project Siswaspec, service advisor).
const ADVISOR_BASE = 'https://advisor-production-097c33e1.up.railway.app';

// true: every visitor sees Tanya SiswaSpecs. false: back to the soft launch,
// where it only appears for visitors who open the site with ?ai=1.
const AI_PUBLIC = true;

const advisor = {
    MAX_CHARS: 500,
    STORE_KEY: 'siswaSpecs_aiChat',
    FLAG_KEY: 'siswaSpecs_ai',
    RUN_TIMEOUT_MS: 90000,
    MAX_ITEMS: 80,

    state: {
        open: false,
        status: 'ready', // ready | streaming | error | unavailable | limited | capped
        threadId: null,
        items: [],       // {kind:'user'|'assistant'|'cards'|'notice', ...}
        followups: null, // chips under the latest reply; memory only, never saved
        healthChecked: false
    },

    // ------------------------------------------------------------ gating --
    // Public unless AI_PUBLIC is switched off. Then it is the soft launch again
    // (spec Q30): only visitors who came in with ?ai=1 see it, remembered for
    // the rest of that browser-tab session.
    enabled: function() {
        if (AI_PUBLIC) return true;
        try {
            if (new URLSearchParams(window.location.search).get('ai') === '1') {
                sessionStorage.setItem(this.FLAG_KEY, '1');
            }
            return sessionStorage.getItem(this.FLAG_KEY) === '1';
        } catch (e) {
            return new URLSearchParams(window.location.search).get('ai') === '1';
        }
    },

    init: function() {
        if (!this.enabled()) return;
        document.querySelectorAll('.ai-only').forEach(n => n.classList.remove('hidden'));
        this.load();
        this.bindEvents();
        this.renderLog();
        this.updateCount();
        // Example questions cycle in the empty chat input until the first
        // message (motion round, A4).
        if (typeof Motion !== 'undefined' && !this.state.items.some(it => it.kind === 'user')) {
            this._rotator = Motion.rotatePlaceholder(document.getElementById('ai-input'), this.CHAT_EXAMPLES, { stopOnFocus: false });
        }
    },

    CHAT_EXAMPLES: [
        'Cth: Saya pelajar senibina, bajet RM3500',
        'Cth: Saya pelajar kejuruteraan, bajet RM3000',
        'Cth: Saya pelajar sains komputer, bawah RM2500',
        'Cth: Saya pelajar perakaunan, nak laptop ringan',
        'Cth: Saya pelajar multimedia, edit video, RM4500',
        'Cth: Saya pelajar perubatan, bajet RM2000'
    ],

    // ----------------------------------------------------------- storage --
    load: function() {
        let raw = null;
        try { raw = JSON.parse(sessionStorage.getItem(this.STORE_KEY) || 'null'); } catch (e) { raw = null; }
        const ok = raw && typeof raw === 'object' && Array.isArray(raw.items);
        this.state.threadId = ok && typeof raw.threadId === 'string' ? raw.threadId.slice(0, 64) : this.uuid();
        // Stored items are untrusted like any storage: keep known shapes only.
        this.state.items = ok ? raw.items.filter(it => it && (
            ((it.kind === 'user' || it.kind === 'assistant') && typeof it.text === 'string')
            || (it.kind === 'cards' && it.payload && Array.isArray(it.payload.listings))
        )).slice(-this.MAX_ITEMS).map(it => (it.text ? { ...it, text: it.text.slice(0, 4000) } : it)) : [];
    },

    save: function() {
        try {
            sessionStorage.setItem(this.STORE_KEY, JSON.stringify({
                threadId: this.state.threadId,
                items: this.state.items.filter(it => it.kind !== 'notice').slice(-this.MAX_ITEMS)
            }));
        } catch (e) { /* private mode or full: the chat still works, it just won't survive a reload */ }
    },

    uuid: function() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    },

    // ------------------------------------------------------------ events --
    bindEvents: function() {
        document.addEventListener('click', (e) => {
            const el = e.target.closest('[data-act]');
            if (!el) return;
            switch (el.getAttribute('data-act')) {
                case 'ai-open': this.openPanel(el); break;
                case 'ai-close': this.closePanel(); break;
                case 'ai-retry': this.retry(); break;
                case 'ai-new': this.newChat(); break;
                case 'ai-why': this.toggleWhy(el); break;
                case 'ai-compare': this.compare(el.getAttribute('data-id')); break;
                case 'ai-quickmatch': this.closePanel(); app.switchTab('quickmatch'); break;
                case 'ai-followup': this.useFollowup(parseInt(el.getAttribute('data-i'), 10)); break;
                default: break;
            }
        });
        document.addEventListener('submit', (e) => {
            if (e.target.getAttribute('data-act') !== 'ai-send') return;
            e.preventDefault();
            this.send();
        });
        document.addEventListener('input', (e) => {
            if (e.target.id === 'ai-input') { this.updateCount(); this.autosize(); }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.state.open) this.closePanel();
            // Enter sends, Shift+Enter adds a line, as in every chat app.
            if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'ai-input') {
                e.preventDefault();
                this.send();
            }
        });
    },

    // Every control that opens the chat (the round button, the phone bar's
    // Tanya AI, the Tanya AI nav tab).
    TOGGLES: '#ai-fab, #bottom-nav-ai, .nav-ai',

    // opener: the element focus returns to on close (the button or chip that
    // opened the chat). On phones the round button is hidden, so it can't be
    // the default (mobile round spec, Review Focus 3).
    openPanel: function(opener) {
        const panel = document.getElementById('ai-panel');
        if (!panel) return;
        // The chat never opens under a sheet ("Lagi", filters).
        if (typeof app !== 'undefined' && app._openSheet) app.closeSheet();
        this.state.open = true;
        this._opener = opener || null;
        panel.classList.remove('hidden');
        document.body.classList.add('ai-open');
        document.querySelectorAll(this.TOGGLES).forEach(b => b.setAttribute('aria-expanded', 'true'));
        if (!this.state.items.length) this.greet();
        this.renderLog();
        this.checkHealth();
        const input = document.getElementById('ai-input');
        if (input && !input.disabled) input.focus();
    },

    closePanel: function() {
        const panel = document.getElementById('ai-panel');
        if (!panel) return;
        this.state.open = false;
        panel.classList.add('hidden');
        document.body.classList.remove('ai-open');
        document.querySelectorAll(this.TOGGLES).forEach(b => b.setAttribute('aria-expanded', 'false'));
        // Back to whatever opened the chat if it's still on screen, else to
        // whichever chat button is (the round one on desktop, the bar's on phones).
        // getClientRects, not offsetParent: the round button is position:fixed,
        // whose offsetParent is always null.
        const visible = (n) => n && n.isConnected && n.getClientRects().length > 0;
        const target = [this._opener, document.getElementById('ai-fab'), document.getElementById('bottom-nav-ai')].find(visible);
        this._opener = null;
        if (target) target.focus();
    },

    greet: function() {
        this.state.items.push({
            kind: 'assistant', greeting: true,
            text: 'Hai! Beritahu saya kursus anda dan bajet (RM), saya cadangkan laptop yang sesuai.'
        });
    },

    newChat: function() {
        this.state.threadId = this.uuid();
        this.state.items = [];
        this.clearFollowups();
        this.greet();
        this.setStatus('ready');
        this.save();
        this.renderLog();
    },

    // Health is checked when the panel opens (never on page load), once per
    // page view, so a down or capped advisor says so before the student types.
    checkHealth: function() {
        if (this.state.healthChecked) return;
        this.state.healthChecked = true;
        if (!ADVISOR_BASE) { this.setStatus('unavailable'); return; }
        fetch(ADVISOR_BASE + '/health', { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
            .then(h => {
                if (h && h.capped) this.setStatus('capped');
                else if (!h || !h.ok) this.setStatus('unavailable');
            })
            .catch(() => this.setStatus('unavailable'));
    },

    // -------------------------------------------------------------- send --
    updateCount: function() {
        const input = document.getElementById('ai-input');
        const out = document.getElementById('ai-count');
        if (!input || !out) return;
        const n = input.value.length;
        out.textContent = `${n}/${this.MAX_CHARS}`;
        out.classList.toggle('ai-count-over', n > this.MAX_CHARS);
    },

    // The box starts at one line and grows with the text up to the CSS
    // max-height (about five lines), then scrolls.
    autosize: function() {
        const input = document.getElementById('ai-input');
        if (!input) return;
        input.style.height = 'auto';
        input.style.height = input.scrollHeight + 'px';
    },

    send: function() {
        const input = document.getElementById('ai-input');
        if (!input || this.state.status === 'streaming') return;
        const text = input.value.trim();
        if (!text) return;
        if (text.length > this.MAX_CHARS) {
            this.notice(`Mesej terlalu panjang. Hadkan kepada ${this.MAX_CHARS} aksara.`);
            return;
        }
        if (['unavailable', 'limited', 'capped'].includes(this.state.status)) return;
        this.clearFollowups();
        if (this._rotator) { this._rotator.stop(); this._rotator = null; }
        input.value = '';
        this.updateCount();
        this.autosize();
        this.state.items.push({ kind: 'user', text: text });
        // Lets the hero laptop show the question on its screen while the
        // answer is being prepared (see announceTopPick for the answer).
        document.dispatchEvent(new CustomEvent('siswaspecs:asking', { detail: { text: text.slice(0, 120) } }));
        this.save();
        this.renderLog();
        this.run();
    },

    // True when the window is phone-width (the site's 640px phone layout).
    // It's the viewport, not the device: a narrowed desktop window counts as
    // phone, on purpose (mobile round spec, Measuring).
    isPhone: function() {
        try { return !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches); } catch (e) { return false; }
    },

    // Cookieless usage count (UI/UX spec, Measurement): one allowlisted event
    // name plus a true/false phone flag, sent with sendBeacon so it never
    // delays the page and survives navigation to Shopee. The advisor keeps only
    // a daily total per name and device. Failures are ignored: counting must
    // never affect the student.
    track: function(name) {
        if (!ADVISOR_BASE || !navigator.sendBeacon) return;
        try { navigator.sendBeacon(ADVISOR_BASE + '/event', JSON.stringify({ name: name, phone: this.isPhone() })); } catch (e) { /* ignore */ }
    },

    // Entry point for the homepage hero prompt and its example chips: open the
    // panel and send the text as if the student had typed it there. One chat,
    // one code path (spec: Phase 2, hero prompt).
    ask: function(text, opener) {
        if (typeof text !== 'string' || !text.trim()) return;
        this.openPanel(opener);
        const input = document.getElementById('ai-input');
        if (!input || input.disabled) return;
        input.value = text.trim().slice(0, this.MAX_CHARS);
        this.updateCount();
        this.send();
    },

    retry: function() {
        // Re-run the conversation as it stands; the last user message is still there.
        const last = this.state.items[this.state.items.length - 1];
        if (!last) return;
        if (last.kind === 'assistant' && last.cut) this.state.items.pop();
        this.state.items = this.state.items.filter(it => it.kind !== 'notice');
        this.clearFollowups();
        this.setStatus('ready');
        this.renderLog();
        this.run();
    },

    // What the service receives: user and assistant text only. The service
    // ignores anything else anyway; sending less keeps requests small.
    messages: function() {
        return this.state.items
            .filter(it => (it.kind === 'user' || (it.kind === 'assistant' && !it.greeting && !it.cut)) && it.text)
            .map((it, i) => ({ id: 'm' + i, role: it.kind, content: it.text }));
    },

    run: function() {
        if (!ADVISOR_BASE) { this.setStatus('unavailable'); return; }
        this.setStatus('streaming');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.RUN_TIMEOUT_MS);
        const body = {
            threadId: this.state.threadId, runId: this.uuid(), state: {},
            messages: this.messages(), tools: [], context: [], forwardedProps: { phone: this.isPhone() }
        };
        // need/cards: what this run asked for (ask_for) or showed (show_laptops),
        // used to pick the follow-up chips once it finishes.
        const ctx = { text: null, args: {}, names: {}, finished: false, need: undefined, cards: undefined };

        fetch(ADVISOR_BASE + '/agent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream' },
            body: JSON.stringify(body),
            signal: controller.signal
        }).then(res => {
            if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
            return this.readStream(res.body.getReader(), ctx);
        }).then(() => {
            if (!ctx.finished && this.state.status === 'streaming') this.fail('interrupted');
        }).catch(() => {
            this.fail(ctx.text ? 'interrupted' : 'unavailable');
        }).finally(() => {
            clearTimeout(timer);
            // A reply still open here never got TEXT_MESSAGE_END: keep it on
            // screen, but mark it so retry replaces it and it is never sent
            // back to the model as if it were a complete answer.
            if (ctx.text) { delete ctx.text.partial; ctx.text.cut = true; }
            this.save();
        });
    },

    // Server-sent events arrive as "data: {json}\n\n" blocks, possibly split
    // across network chunks, so whole blocks are cut out of a rolling buffer.
    readStream: function(reader, ctx) {
        const decoder = new TextDecoder();
        let buf = '';
        const pump = () => reader.read().then(({ done, value }) => {
            if (value) buf += decoder.decode(value, { stream: true });
            let cut;
            while ((cut = buf.indexOf('\n\n')) !== -1) {
                const block = buf.slice(0, cut);
                buf = buf.slice(cut + 2);
                block.split('\n').forEach(line => {
                    if (!line.startsWith('data:')) return;
                    let evt;
                    try { evt = JSON.parse(line.slice(5).trim()); } catch (e) { return; }
                    this.handleEvent(evt, ctx);
                });
            }
            if (!done) return pump();
            return undefined;
        });
        return pump();
    },

    handleEvent: function(evt, ctx) {
        if (!evt || typeof evt.type !== 'string') return;
        switch (evt.type) {
            case 'STEP_STARTED':
                if (typeof evt.stepName === 'string') this.setStep(evt.stepName);
                break;
            case 'TEXT_MESSAGE_START':
                this.showThinking(false);
                ctx.text = { kind: 'assistant', text: '', partial: true };
                this.state.items.push(ctx.text);
                this.renderLog();
                break;
            case 'TEXT_MESSAGE_CONTENT':
                if (ctx.text && typeof evt.delta === 'string') {
                    ctx.text.text = (ctx.text.text + evt.delta).slice(0, 4000);
                    this.updateLastText(ctx.text.text);
                }
                break;
            case 'TEXT_MESSAGE_END':
                if (ctx.text) delete ctx.text.partial;
                ctx.text = null;
                if (this.state.status === 'streaming') this.showThinking(true);
                break;
            case 'TOOL_CALL_START':
                ctx.names[evt.toolCallId] = evt.toolCallName;
                ctx.args[evt.toolCallId] = '';
                break;
            case 'TOOL_CALL_ARGS':
                if (typeof evt.delta === 'string' && evt.toolCallId in ctx.args) {
                    ctx.args[evt.toolCallId] += evt.delta;
                }
                break;
            case 'TOOL_CALL_END':
                this.handleTool(ctx.names[evt.toolCallId], ctx.args[evt.toolCallId], ctx);
                break;
            case 'RUN_ERROR':
                ctx.finished = true;
                this.clearFollowups();
                this.fail(typeof evt.code === 'string' ? evt.code : 'error');
                break;
            case 'RUN_FINISHED':
                ctx.finished = true;
                this.state.followups = this.followupsFor(ctx);
                this._followupCards = ctx.cards || null;
                this.setStatus('ready');
                if (this.state.followups.length) this.renderLog();
                break;
            default: break;
        }
    },

    handleTool: function(name, rawArgs, ctx) {
        let payload;
        try { payload = JSON.parse(rawArgs || '{}'); } catch (e) { return; }
        if (name === 'ask_for' && payload && ctx && ['course', 'budget', 'both'].includes(payload.need)) {
            ctx.need = payload.need;
        } else if (name === 'show_laptops' && payload && Array.isArray(payload.listings)) {
            payload.listings = payload.listings.slice(0, 3);
            if (ctx) ctx.cards = payload.listings;
            this.state.items.push({ kind: 'cards', payload: payload });
            this.save();
            this.renderLog();
            this.announceTopPick(payload.listings[0]);
        } else if (name === 'add_to_compare' && payload && payload.listing) {
            app.addListingToCompare(payload.listing); // app.js shows the toast
        }
    },

    // Tell anything listening (the hero's 3D laptop) what the top pick is. A
    // DOM event keeps this module free of any dependency on the 3D scene.
    announceTopPick: function(l) {
        if (!l || typeof l !== 'object' || typeof l.name !== 'string') return;
        const price = Number(l.priceRm);
        document.dispatchEvent(new CustomEvent('siswaspecs:recommendation', {
            detail: {
                name: (app.tidyModelName(l.name) || l.name).slice(0, 80),
                priceRm: Number.isFinite(price) ? price : null
            }
        }));
    },

    compare: function(id) {
        const listing = this.findListing(id);
        if (listing) app.addListingToCompare(listing); // app.js shows the toast
    },

    findListing: function(id) {
        for (let i = this.state.items.length - 1; i >= 0; i--) {
            const it = this.state.items[i];
            if (it.kind !== 'cards') continue;
            const hit = it.payload.listings.find(l => l && l.id === id);
            if (hit) return hit;
        }
        return null;
    },

    // --------------------------------------------------------- follow-ups --
    // Quick next steps under the latest reply (motion round spec, A1). The
    // site owns the text; the advisor only says what it asked for (ask_for) or
    // showed (show_laptops). Kept in memory only: a restored chat has none.
    FOLLOWUPS: {
        cards: [
            { action: 'compare-all' },
            { label: 'Ada lebih murah?', prompt: 'Ada pilihan yang lebih murah?', hideWhenOverBudget: true },
            { label: 'Yang lebih ringan?', prompt: 'Ada yang lebih ringan dan mudah dibawa?' }
        ],
        course: [
            { label: 'Kejuruteraan', prompt: 'Saya pelajar Kejuruteraan.' },
            { label: 'Sains Komputer', prompt: 'Saya pelajar Sains Komputer.' },
            { label: 'Senibina', prompt: 'Saya pelajar Senibina.' }
        ],
        budget: [
            { label: 'Bawah RM2500', prompt: 'Bajet saya bawah RM2500.' },
            { label: 'RM3500', prompt: 'Bajet saya RM3500.' },
            { label: 'RM5000', prompt: 'Bajet saya RM5000.' }
        ]
    },

    followupsFor: function(ctx) {
        const cards = ctx && Array.isArray(ctx.cards) ? ctx.cards.filter(l => l && typeof l === 'object') : null;
        if (cards && cards.length) {
            const over = cards.some(l => l.overBudget === true);
            return this.FOLLOWUPS.cards.filter(c => {
                if (c.action === 'compare-all') return cards.length >= 2;
                return !(c.hideWhenOverBudget && over);
            }).map(c => c.action === 'compare-all'
                ? { action: c.action, label: `Bandingkan ${cards.length} ini` }
                : { label: c.label, prompt: c.prompt }).slice(0, 3);
        }
        const need = ctx && ctx.need;
        if (need === 'course' || need === 'both') return this.FOLLOWUPS.course.slice(0, 3);
        if (need === 'budget') return this.FOLLOWUPS.budget.slice(0, 3);
        return [];
    },

    clearFollowups: function() {
        const had = !!(this.state.followups && this.state.followups.length);
        this.state.followups = null;
        this._followupCards = null;
        const box = document.querySelector('#ai-log .ai-followups');
        if (box) box.remove();
        return had;
    },

    useFollowup: function(i) {
        const chips = this.state.followups || [];
        const chip = chips[i];
        if (!chip) return;
        const cards = this._followupCards;
        this.track('followup_chip_click');
        this.clearFollowups();
        if (chip.action === 'compare-all') {
            if (cards && cards.length) {
                app.replaceCompareWithListings(cards);
                this.closePanel();
                app.switchTab('compare');
            }
            return;
        }
        this.ask(chip.prompt);
    },

    buildFollowups: function(chips) {
        return app.el('div', { class: 'ai-followups', role: 'group', 'aria-label': 'Cadangan seterusnya' },
            chips.map((c, i) => app.el('button', {
                type: 'button', class: 'ai-chip motion-anim', 'data-act': 'ai-followup', 'data-i': String(i),
                style: `--i:${i}`, text: c.label
            })));
    },

    // ------------------------------------------------------------ status --
    ERRORS: {
        limited: { text: 'Anda telah guna semua mesej untuk hari ini. Cuba lagi esok, atau guna Quick Match.', quickmatch: true },
        capped: { text: 'Had harian AI telah dicapai. Cuba lagi esok, atau guna Quick Match.', quickmatch: true },
        unavailable: { text: 'AI sedang berehat. Cuba Quick Match dahulu.', quickmatch: true, retry: true },
        too_long: { text: 'Mesej terlalu panjang. Hadkan kepada 500 aksara.' },
        interrupted: { text: 'Jawapan terputus.', retry: true },
        bad_request: { text: 'Mesej tidak dapat dihantar.', retry: true },
        error: { text: 'Ada masalah teknikal.', retry: true }
    },

    fail: function(code) {
        const known = this.ERRORS[code] ? code : 'error';
        this._lastCode = known;
        const status = ['limited', 'capped', 'unavailable'].includes(known) ? known : 'error';
        this.setStatus(status);
    },

    setStatus: function(status) {
        // A new run starts from the generic label; a step from an earlier
        // run must never show as if it were this one's.
        if (status === 'streaming' && this.state.status !== 'streaming') this._stepLabel = this.STEP_DEFAULT;
        this.state.status = status;
        const form = document.querySelector('.ai-form');
        if (form) form.classList.toggle('is-working', status === 'streaming');
        const input = document.getElementById('ai-input');
        const sendBtn = document.getElementById('ai-send');
        const blocked = ['streaming', 'limited', 'capped', 'unavailable'].includes(status);
        // While streaming the student can keep typing; only sending waits.
        if (input) input.disabled = blocked && status !== 'streaming';
        if (sendBtn) sendBtn.disabled = blocked;
        const log = document.getElementById('ai-log');
        if (log) log.setAttribute('aria-busy', status === 'streaming' ? 'true' : 'false');
        this.renderStatus();
    },

    // The thinking orb's label follows the advisor's real step (motion round
    // spec, A2). An advisor without step signals leaves the generic label.
    STEP_DEFAULT: 'Sedang berfikir…',
    STEP_LABELS: {
        course_requirements: 'Menyemak keperluan kursus…',
        search_laptops: 'Mencari laptop dalam bajet…',
        compose: 'Menyusun cadangan…'
    },

    // Changes only the label's text, in place: #ai-status is a polite live
    // region, so a screen reader hears each step once, not a rebuilt box.
    setStep: function(name) {
        const label = Object.prototype.hasOwnProperty.call(this.STEP_LABELS, name) ? this.STEP_LABELS[name] : null;
        if (!label || this.state.status !== 'streaming' || label === this._stepLabel) return;
        this._stepLabel = label;
        const el = document.querySelector('#ai-status .ai-thinking-label');
        if (el) el.textContent = label;
    },

    // While reply text streams the orb steps aside so it never covers it.
    showThinking: function(show) {
        const box = document.querySelector('#ai-status .ai-thinking');
        if (box) box.classList.toggle('hidden', !show);
    },

    renderStatus: function() {
        const box = document.getElementById('ai-status');
        if (!box) return;
        box.textContent = '';
        const s = this.state.status;
        if (s === 'ready') { box.classList.add('hidden'); return; }
        box.classList.remove('hidden');
        if (s === 'streaming') {
            box.appendChild(app.el('div', { class: 'ai-thinking' }, [
                app.el('span', { class: 'ai-orb motion-anim', 'aria-hidden': 'true' }),
                app.el('span', { class: 'ai-thinking-label', text: this._stepLabel || this.STEP_DEFAULT })
            ]));
            return;
        }
        const code = s === 'error' ? (this._lastCode || 'error') : s;
        const info = this.ERRORS[code] || this.ERRORS.error;
        box.appendChild(app.el('p', { text: info.text }));
        const actions = [];
        if (info.retry && ADVISOR_BASE) actions.push(app.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'ai-retry', text: 'Cuba lagi' }));
        if (info.quickmatch) actions.push(app.el('button', { type: 'button', class: 'btn-primary', 'data-act': 'ai-quickmatch', text: 'Buka Quick Match' }));
        if (actions.length) box.appendChild(app.el('div', { class: 'ai-status-actions' }, actions));
    },

    notice: function(text) {
        app.showToast(text);
    },

    // ------------------------------------------------------------ render --
    renderLog: function() {
        const log = document.getElementById('ai-log');
        if (!log) return;
        log.textContent = '';
        this.state.items.forEach(it => {
            if (it.kind === 'user' || it.kind === 'assistant') {
                log.appendChild(app.el('div', { class: 'ai-msg ai-msg-' + it.kind }, [
                    app.el('p', { text: it.text })
                ]));
            } else if (it.kind === 'cards') {
                log.appendChild(this.buildCards(it.payload));
            }
        });
        if (this.state.followups && this.state.followups.length) log.appendChild(this.buildFollowups(this.state.followups));
        log.scrollTop = log.scrollHeight;
    },

    updateLastText: function(text) {
        // Patch the streaming bubble in place instead of rebuilding the log
        // on every token.
        const log = document.getElementById('ai-log');
        const tail = log ? log.lastElementChild : null;
        if (tail && tail.classList.contains('ai-msg-assistant')) {
            tail.querySelector('p').textContent = text;
            log.scrollTop = log.scrollHeight;
        } else {
            this.renderLog();
        }
    },

    OS_LABELS: { windows: 'Windows', macos: 'macOS', chromeos: 'ChromeOS', linux: 'Linux' },

    SCORE_LABELS: {
        headroom: 'Lebihan spesifikasi berbanding minimum kursus',
        value: 'Nilai (spesifikasi setiap ringgit)',
        shopee: 'Rating dan jualan Shopee',
        reviews: 'Ulasan pelajar untuk model ini'
    },

    SCORE_MAX: { headroom: 40, value: 30, shopee: 15, reviews: 15 },
    // Lazada has no rating or sales count; the advisor gives its listings the
    // average popularity of the Shopee candidates, and says so.
    LAZADA_POPULARITY_LABEL: 'Populariti (purata, Lazada tiada rating)',

    // One note under a set of cards: which shops' affiliate links, the price
    // date, and where to verify. Shops in the order they appear.
    cardsNote: function(listings, asOf) {
        const shops = [];
        (listings || []).forEach(l => {
            if (!l || typeof l !== 'object') return;
            const label = app.shopOf(l) === 'lazada' ? 'Lazada' : 'Shopee';
            if (!shops.includes(label)) shops.push(label);
        });
        return `Pautan afiliat ${shops.length ? shops.join(' dan ') : 'Shopee'}.` + (asOf ? ` Harga pada ${asOf}.` : '')
            + ' Sahkan spesifikasi dan harga di kedai sebelum beli.';
    },

    buildCards: function(payload) {
        const wrap = app.el('div', { class: 'ai-cards' });
        payload.listings.forEach(l => { if (l && typeof l === 'object') wrap.appendChild(this.buildCard(l)); });
        const asOf = typeof payload.pricesAsOf === 'string' ? payload.pricesAsOf.slice(0, 10) : '';
        wrap.appendChild(app.el('p', { class: 'ai-cards-note', text: this.cardsNote(payload.listings, asOf) }));
        return wrap;
    },

    // opts lets Quick Match reuse the card (UI/UX spec, Phase 3a) without
    // clashing with the chat: its own element ids, its own button actions
    // (the chat's handlers only exist when the AI is on) and its own count
    // (clickSource 'card' or 'quickmatch', counted as <source>_<shop>_click).
    buildCard: function(l, opts) {
        const o = Object.assign({ idPrefix: 'ai-why-', compareAct: 'ai-compare', whyAct: 'ai-why',
            clickSource: 'card' }, opts || {});
        const shop = app.shopOf(l);
        const shopLabel = shop === 'lazada' ? 'Lazada' : 'Shopee';
        const id = typeof l.id === 'string' ? l.id.slice(0, 120) : '';
        const name = typeof l.name === 'string' ? l.name.slice(0, 300) : '';
        const specs = l.specs && typeof l.specs === 'object' ? l.specs : {};
        const card = app.el('article', { class: 'ai-card' });

        // Image and link go through the Teroka grid's own allowlists: a Shopee
        // CDN hash, or a Lazada image on an allowed host; a link on that shop.
        let thumb = null;
        if (shop === 'lazada') {
            thumb = app.modelImageUrl({ shop: 'lazada', imageUrl: l.imageUrl });
        } else if (typeof l.imageUrl === 'string' && l.imageUrl.startsWith(app.MODEL_IMAGE_HOST)) {
            thumb = app.modelImageUrl(l.imageUrl.slice(app.MODEL_IMAGE_HOST.length));
        }
        const href = app.safeShopUrl(l.url, shop);
        const head = app.el(href ? 'a' : 'div', {
            class: 'ai-card-head',
            href: href, target: href ? '_blank' : null,
            rel: href ? 'noopener noreferrer nofollow sponsored' : null
        });
        if (href) {
            // click covers left click and keyboard; auxclick covers middle click.
            const counted = () => this.track(`${o.clickSource}_${shop}_click`);
            head.addEventListener('click', counted);
            head.addEventListener('auxclick', (e) => { if (e.button === 1) counted(); });
        }
        // A missing or broken photo keeps its 72px slot with a neutral laptop
        // glyph, so the cards stay aligned (UI/UX spec, Phase 4).
        if (thumb) {
            const img = app.el('img', { src: thumb, alt: '', loading: 'lazy', decoding: 'async', width: 72, height: 72 });
            img.addEventListener('error', () => img.replaceWith(this.thumbPlaceholder()));
            head.appendChild(img);
        } else {
            head.appendChild(this.thumbPlaceholder());
        }
        const title = this.cardTitle(l.displayName, name);
        if (href) head.setAttribute('aria-label', `${title} — buka di ${shopLabel} (pautan afiliat)`);
        head.appendChild(app.el('div', { class: 'ai-card-title' }, [
            app.el('h3', { text: title, title: title !== name ? name : null }),
            app.el('p', { class: 'ai-card-shop', text: shopLabel }),
            app.el('p', { class: 'ai-card-price' }, [
                Number.isFinite(Number(l.priceRm)) ? app.formatPrice(Number(l.priceRm)) : 'Harga tidak tersedia',
                l.overBudget === true ? app.el('span', { class: 'ai-badge-over', text: 'Melebihi bajet' }) : null
            ])
        ]));
        card.appendChild(head);

        const bits = [];
        if (Number.isFinite(Number(specs.ramGb))) bits.push(`${Number(specs.ramGb)}GB RAM`);
        if (Number.isFinite(Number(specs.storageGb))) {
            bits.push(this.formatGb(Number(specs.storageGb)));
        }
        if (typeof specs.cpu === 'string') bits.push(specs.cpu.slice(0, 60));
        if (typeof specs.gpu === 'string') bits.push(specs.gpu.slice(0, 60));
        if (this.OS_LABELS[specs.os]) bits.push(this.OS_LABELS[specs.os]);
        if (bits.length) card.appendChild(app.el('p', { class: 'ai-card-specs', text: bits.join(' · ') }));
        if (specs.multiVariant === true) {
            card.appendChild(app.el('p', { class: 'ai-card-hint', text: 'Harga untuk varian termurah; spesifikasi di atas ialah varian itu.' }));
        }
        const summary = this.scoreSummary(l, specs);
        if (summary) card.appendChild(summary);
        if (typeof l.reason === 'string' && l.reason.trim()) {
            card.appendChild(app.el('p', { class: 'ai-card-reason', text: l.reason.slice(0, 200) }));
        }
        const reviews = Array.isArray(l.reviews) ? l.reviews.slice(0, 1) : [];
        reviews.forEach(r => {
            if (!r || typeof r.text !== 'string') return;
            const who = typeof r.university === 'string' && r.university ? r.university.slice(0, 80) : 'Pelajar';
            const stars = Number.isFinite(Number(r.rating)) ? `${'★'.repeat(Math.max(0, Math.min(5, Number(r.rating))))} ` : '';
            card.appendChild(app.el('blockquote', { class: 'ai-card-review', text: `${stars}${who}: “${r.text.slice(0, 200)}”` }));
        });

        // "Kenapa ini?": the score breakdown, same idea as the Leaderboard formula.
        const parts = l.scoreParts && typeof l.scoreParts === 'object' ? l.scoreParts : null;
        const why = app.el('div', { class: 'ai-why hidden', id: o.idPrefix + id.replace(/[^A-Za-z0-9_-]/g, '_') });
        if (parts) {
            const ul = app.el('ul');
            Object.keys(this.SCORE_LABELS).forEach(k => {
                if (!Number.isFinite(Number(parts[k]))) return;
                const label = k === 'shopee' && shop === 'lazada' ? this.LAZADA_POPULARITY_LABEL : this.SCORE_LABELS[k];
                ul.appendChild(app.el('li', { text: `${label}: ${Number(parts[k]).toFixed(1)} / ${this.SCORE_MAX[k]}` }));
            });
            why.appendChild(app.el('p', { text: 'Disaring dahulu: dalam bajet, cukup spesifikasi minimum kursus, dan sistem operasi yang boleh jalankan perisian kursus. Kemudian diberi markah:' }));
            why.appendChild(ul);
            if (Number.isFinite(Number(l.score))) why.appendChild(app.el('p', { text: `Jumlah: ${Number(l.score).toFixed(1)} / 100. Kadar komisen afiliat tidak digunakan.` }));
        }
        const actions = app.el('div', { class: 'ai-card-actions' }, [
            parts ? app.el('button', {
                type: 'button', class: 'btn-link', 'data-act': o.whyAct,
                'aria-expanded': 'false', 'aria-controls': why.id, text: 'Kenapa ini?'
            }) : null,
            id ? app.el('button', { type: 'button', class: 'btn-secondary', 'data-act': o.compareAct, 'data-id': id, text: '+ Bandingkan' }) : null
        ]);
        card.appendChild(actions);
        card.appendChild(why);
        return card;
    },

    // Card heading: the clean model name from spec extraction when there is
    // one, else the Shopee title tidied and cut at a word boundary. The full
    // title stays in the tooltip and on the Shopee link.
    TITLE_MAX: 50,

    cardTitle: function(displayName, name) {
        if (typeof displayName === 'string') {
            const d = displayName.replace(/\s+/g, ' ').trim();
            if (d && d.length <= 80) return d;
        }
        const tidy = (app.tidyModelName(name) || name).replace(/\s+/g, ' ').trim();
        if (tidy.length <= this.TITLE_MAX) return tidy;
        const cut = tidy.slice(0, this.TITLE_MAX + 1);
        const space = cut.lastIndexOf(' ');
        return (space > 20 ? cut.slice(0, space) : cut.slice(0, this.TITLE_MAX)).replace(/[\s,;:|/-]+$/, '') + '…';
    },

    thumbPlaceholder: function() {
        const ph = app.el('span', { class: 'ai-card-ph', 'aria-hidden': 'true' });
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        const attrs = { viewBox: '0 0 24 24', width: '32', height: '32', fill: 'none', stroke: 'currentColor',
            'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
        Object.keys(attrs).forEach(k => svg.setAttribute(k, attrs[k]));
        const screen = document.createElementNS(NS, 'rect');
        [['x', '4'], ['y', '5'], ['width', '16'], ['height', '11'], ['rx', '1.5']].forEach(([k, v]) => screen.setAttribute(k, v));
        const base = document.createElementNS(NS, 'path');
        base.setAttribute('d', 'M2 19h20');
        svg.appendChild(screen);
        svg.appendChild(base);
        ph.appendChild(svg);
        return ph;
    },

    formatGb: function(gb) {
        return gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024}TB` : `${gb}GB`;
    },

    // One score bar and up to three course checks. Failed checks come first
    // so a compromise is never hidden; the full breakdown stays behind
    // "Kenapa ini?".
    scoreSummary: function(l, specs) {
        const score = Number(l.score);
        const hasScore = l.score !== null && l.score !== undefined && Number.isFinite(score);
        const chips = this.checkChips(l.checks, specs, l.overBudget === true);
        if (!hasScore && !chips.length) return null;
        const box = app.el('div', { class: 'ai-score' });
        if (hasScore) {
            const pct = Math.max(0, Math.min(100, score));
            const fill = app.el('span', { class: 'ai-score-fill' });
            fill.style.width = pct + '%';
            box.appendChild(app.el('div', { class: 'ai-score-row' }, [
                app.el('span', { class: 'ai-score-label', text: 'Skor padanan' }),
                app.el('span', { class: 'ai-score-bar', 'aria-hidden': 'true' }, [fill]),
                app.el('span', { class: 'ai-score-num', text: `${Math.round(pct)}/100` })
            ]));
        }
        if (chips.length) {
            box.appendChild(app.el('ul', { class: 'ai-checks', 'aria-label': 'Semakan keperluan kursus' },
                chips.map(c => app.el('li', { class: 'ai-check ' + (c.ok ? 'is-ok' : 'is-miss') }, [
                    c.text + ' ',
                    app.el('span', { 'aria-hidden': 'true', text: c.ok ? '✓' : '✗' }),
                    app.el('span', { class: 'sr-only', text: c.ok ? ' (cukup)' : ' (tidak cukup)' })
                ]))));
        }
        return box;
    },

    checkChips: function(checks, specs, overBudget) {
        if (!checks || typeof checks !== 'object') return [];
        const all = [];
        const ram = Number(specs.ramGb);
        if (typeof checks.ramOk === 'boolean' && Number.isFinite(ram)) {
            all.push({ ok: checks.ramOk, text: `RAM ${ram}GB` });
        }
        if (checks.needsDiscreteGpu === true && typeof checks.gpuOk === 'boolean') {
            all.push({ ok: checks.gpuOk, text: checks.gpuOk ? 'GPU diskrit' : 'Tiada GPU diskrit' });
        } else if (typeof checks.storageOk === 'boolean' && Number.isFinite(Number(specs.storageGb))) {
            all.push({ ok: checks.storageOk, text: `Storan ${this.formatGb(Number(specs.storageGb))}` });
        }
        if (checks.osOk === false) {
            all.push({ ok: false, text: this.OS_LABELS[specs.os] || 'Sistem operasi' });
        }
        // Over budget is already a badge beside the price; don't say it twice.
        if (checks.withinBudget === true && !overBudget) all.push({ ok: true, text: 'Dalam bajet' });
        return all.filter(c => !c.ok).concat(all.filter(c => c.ok)).slice(0, 3);
    },

    toggleWhy: function(btn) {
        const box = document.getElementById(btn.getAttribute('aria-controls'));
        if (!box) return;
        const open = box.classList.toggle('hidden') === false;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
};

document.addEventListener('DOMContentLoaded', () => advisor.init());
