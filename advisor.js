// "Tanya SiswaSpecs": the AI laptop advisor, answering on the Dashboard
// under the hero box (Dashboard AI spec, PR B; there is no chat panel).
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
//   - Until the first question, the only request is a GET /health on load
//     (no body, nothing about the student), so an unreachable advisor can
//     hide itself.

// Single place the advisor origin is declared. Like API_BASE in app.js, it
// must stay in sync with connect-src in _headers, or the CSP blocks the fetch.
// The siswaspec-advisor service on Railway (project Siswaspec, service advisor).
const ADVISOR_BASE = 'https://advisor-production-097c33e1.up.railway.app';

// true: every visitor sees Tanya SiswaSpecs. false: back to the soft launch,
// where it only appears for visitors who open the site with ?ai=1.
const AI_PUBLIC = true; // index.html ships the .ai-only parts visible to match; see the note there.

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
        items: [],       // {kind:'user'|'assistant'|'cards'|'peers'|'stopped'|'notice', ...}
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
        if (!this.enabled()) { if (typeof hero !== 'undefined') hero.setDown(true); return; }
        document.querySelectorAll('.ai-only').forEach(n => n.classList.remove('hidden'));
        this.load();
        this.bindEvents();
        this.renderLog();
        const box = document.getElementById('hero');
        if (box && typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.placeAvatar()).observe(box);
        const view = document.getElementById('view-dashboard');
        if (view && !view.classList.contains('hidden')) this.scrollToLatest();
        this.checkHealth();
    },

    // The hero box's own placeholder, put back by "Chat baharu".
    PLACEHOLDER_START: tr('ai.placeholder'),
    PLACEHOLDER_FOLLOWUP: tr('ai.placeholder-followup'),

    load: function() {
        let raw = null;
        try { raw = JSON.parse(sessionStorage.getItem(this.STORE_KEY) || 'null'); } catch (e) { raw = null; }
        const ok = raw && typeof raw === 'object' && Array.isArray(raw.items);
        this.state.threadId = ok && typeof raw.threadId === 'string' ? raw.threadId.slice(0, 64) : this.uuid();
        // Stored items are untrusted like any storage: keep known shapes only.
        this.state.items = ok ? raw.items.filter(it => it && (
            ((it.kind === 'user' || it.kind === 'assistant') && typeof it.text === 'string')
            || (it.kind === 'cards' && it.payload && Array.isArray(it.payload.listings))
            || (it.kind === 'compare' && this.comparePayload(it.payload))
            || (it.kind === 'shops' && this.shopsPayload(it.payload))
            || (it.kind === 'peers' && this.peersPayload(it.payload))
            || it.kind === 'stopped'
        )).slice(-this.MAX_ITEMS).map(it => (it.kind === 'peers' ? { kind: 'peers', payload: this.peersPayload(it.payload) }
            : it.kind === 'compare' ? { kind: 'compare', payload: this.comparePayload(it.payload) }
            : it.kind === 'shops' ? { kind: 'shops', payload: this.shopsPayload(it.payload) }
            : it.kind === 'cards' ? { kind: 'cards', payload: it.payload } // never still held after a reload
            : it.kind === 'stopped' ? { kind: 'stopped' }
            : it.text ? { ...it, text: it.text.slice(0, 4000) } : it)) : [];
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
                case 'ai-open': this.focusAsk(el.getAttribute('data-source') === 'quickmatch' ? 'quickmatch' : 'nav'); break;
                case 'ai-retry': this.retry(); break;
                // The button is "Tanya" again before the click ends: without this
                // the browser would send the empty box with it.
                case 'ai-stop': e.preventDefault(); this.stop(); break;
                case 'ai-new': this.newChat(); break;
                case 'ai-why': this.toggleWhy(el); break;
                case 'ai-compare': this.compare(el.getAttribute('data-id')); break;
                case 'ai-quickmatch': app.switchTab('quickmatch'); break;
                case 'ai-followup': this.useFollowup(parseInt(el.getAttribute('data-i'), 10)); break;
                case 'ai-peers': app.openPeerReviews({ scope: el.getAttribute('data-scope'),
                    category: el.getAttribute('data-category'), label: el.getAttribute('data-label') }); break;
                default: break;
            }
        });
    },

    // Every "Tanya AI" button: go to the Dashboard and put the student in
    // the ask box. source says which button, for counting (see ask).
    focusAsk: function(source) {
        this._source = source || null;
        if (typeof app !== 'undefined' && app._openSheet) app.closeSheet();
        if (typeof app !== 'undefined' && app.state.activeTab !== 'dashboard') app.switchTab('dashboard');
        const go = () => {
            const box = document.getElementById('hero-ask');
            const input = document.getElementById('hero-input');
            if (box) box.scrollIntoView({ block: 'center', behavior: (typeof Motion !== 'undefined' && Motion.reduced()) ? 'auto' : 'smooth' });
            if (input && !input.disabled) input.focus({ preventScroll: true });
        };
        // The tab change lands after the hashchange and inside a view
        // transition: wait (up to ~1s) until the Dashboard is showing, since
        // focusing an input in a hidden view does nothing.
        let tries = 0;
        const wait = () => {
            const view = document.getElementById('view-dashboard');
            if ((view && view.classList.contains('hidden')) && ++tries < 60) return requestAnimationFrame(wait);
            go();
        };
        requestAnimationFrame(wait);
    },

    // "Chat baharu": one tap, then a toast with "Kembali ke perbualan" for 8s
    // (Chat thread spec). An answer still arriving is dropped either way.
    newChat: function() {
        this._runId = (this._runId || 0) + 1; // an answer still arriving writes nothing
        const had = this.state.items.some(it => it.kind === 'user');
        const snap = had ? {
            threadId: this.state.threadId,
            items: this.state.items.filter(it => it.kind !== 'notice' && !it.partial),
            followups: this.state.followups
        } : null;
        this.state.threadId = this.uuid();
        this.state.items = [];
        this.clearFollowups();
        this.setStatus('ready');
        this.save();
        this.renderLog();
        // "Chat baharu" itself goes with the Compact hero: the cursor goes to
        // the Ask box (desktop), not lost on the page.
        this.refocusAsk();
        this._undo = snap;
        if (snap && typeof app !== 'undefined') {
            app.showToast(this.UNDO_TEXT, { label: this.UNDO_LABEL, onClick: () => this.undoNewChat(snap) });
        }
    },

    // Owner, 2026-12-08: says what the student can do now and where the
    // button takes them (was "Perbualan dipadam" / "Buat asal").
    UNDO_TEXT: tr('ai.undo-text'),
    UNDO_LABEL: tr('ai.undo-label'),

    // Puts the cleared thread back as it was, at once (no hero motion: only
    // a "Chat baharu" click arms that). Retired as soon as a new question is
    // asked, so it never overwrites a newer chat.
    undoNewChat: function(snap) {
        if (!snap || this._undo !== snap || this.state.items.some(it => it.kind === 'user')) return;
        this._undo = null;
        this.state.threadId = snap.threadId;
        this.state.items = snap.items;
        this.setStatus('ready');
        this.save();
        this.renderLog();
        if (snap.followups && snap.followups.length) {
            this.state.followups = snap.followups;
            this.renderLog();
        }
        this.scrollToLatest();
    },

    // A new question retires "Kembali ke perbualan" and hides its toast.
    retireUndo: function() {
        if (!this._undo) return;
        this._undo = null;
        if (typeof app !== 'undefined') app.hideToast();
    },

    // Health is checked once per page view, on load, so a down or capped
    // advisor says so before the student types.
    checkHealth: function() {
        if (this.state.healthChecked) return;
        this.state.healthChecked = true;
        if (!ADVISOR_BASE) { this.setStatus('unavailable'); return; }
        fetch(ADVISOR_BASE + '/health', { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))))
            .then(h => {
                if (h && h.capped) this.cappedOnLoad();
                else if (!h || !h.ok) this.unavailableOnLoad();
            })
            .catch(() => this.unavailableOnLoad());
    },

    // Down before the student has asked anything: hide every AI entry point
    // (box, chips, Tanya AI) rather than show a box that cannot answer. With a
    // conversation on screen, say so in the answer area instead.
    unavailableOnLoad: function() {
        if (this.state.items.some(it => it.kind === 'user')) { this.setStatus('unavailable'); return; }
        this.state.status = 'unavailable';
        document.querySelectorAll('.ai-only').forEach(el => el.classList.add('hidden'));
        if (typeof hero !== 'undefined') hero.setDown(true);
    },

    // Out of messages before the student has asked anything (owner,
    // 2026-12-12): like down, the AI entry points go and Quick Match takes
    // the Ask box's place, with one line saying why. With a conversation on
    // screen, say so in the answer area instead.
    cappedOnLoad: function() {
        if (this.state.items.some(it => it.kind === 'user')) { this.setStatus('capped'); return; }
        this.state.status = 'capped';
        document.querySelectorAll('.ai-only').forEach(el => el.classList.add('hidden'));
        if (typeof hero !== 'undefined') hero.setDown(true, tr('hero.capped-note'));
    },

    // -------------------------------------------------------------- send --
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
    // laptop (optional) is the listing id of a shop tap, so the advisor can count
    // taps per laptop per day; it is sent only as a 1 to 60 character string.
    track: function(name, laptop) {
        if (!ADVISOR_BASE || !navigator.sendBeacon) return;
        try {
            const body = { name: name, phone: this.isPhone() };
            if (typeof laptop === 'string' && laptop.length >= 1 && laptop.length <= 60) body.laptop = laptop;
            navigator.sendBeacon(ADVISOR_BASE + '/event', JSON.stringify(body));
        } catch (e) { /* ignore */ }
    },

    // The one way a question is sent. origin: 'hero' (typed in the hero box,
    // which is cleared once the question is accepted), 'chip' (a hero example
    // chip), or nothing (a follow-up chip, which counts itself). While an
    // answer is streaming nothing is sent and the box keeps its text.
    ask: function(text, origin) {
        if (typeof text !== 'string' || !text.trim()) return;
        if (this.state.status === 'streaming') return;
        if (['unavailable', 'limited', 'capped'].includes(this.state.status)) return;
        text = text.trim();
        if (text.length > this.MAX_CHARS) {
            this.notice(tr('ai.too-long-n', { MAX_CHARS: this.MAX_CHARS }));
            return;
        }
        // Counting: a question from the box or a hero chip counts once, as
        // where the student came from if a "Tanya AI" button sent them
        // (ask_from_nav / ask_from_quickmatch), else hero_prompt. Follow-up
        // chips count themselves (followup_chip_click).
        if (origin === 'hero' || origin === 'chip') {
            this.track(this._source ? 'ask_from_' + this._source : 'hero_prompt');
            this._source = null;
        }
        this.clearFollowups();
        this.retireUndo();
        const input = document.getElementById('hero-input');
        if (origin === 'hero' && input) {
            input.value = '';
            if (typeof hero !== 'undefined') hero.fit(); // back to one line before anything is measured
        }
        const followup = this.state.items.some(it => it.kind === 'user');
        this.state.items.push({ kind: 'user', text: text });
        // Arms the hero's motion into the Compact hero (hero.js). Bridge
        // event, src/lib/bridge.ts.
        document.dispatchEvent(new CustomEvent('siswaspec:asking', { detail: { text: text.slice(0, 120) } }));
        this.save();
        this.renderLog();
        if (followup) {
            this.scrollToQuestion();
            const qs = document.querySelectorAll('#ai-log .ai-question');
            this.play(qs[qs.length - 1], [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], 260);
        }
        this.run();
    },

    // A small movement, once, never with reduced motion.
    play: function(el, frames, ms) {
        if (!el || typeof el.animate !== 'function' || typeof Motion === 'undefined' || Motion.reduced()) return;
        el.animate(frames, { duration: ms, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    },

    // A follow-up: one scroll, so the new question's bubble is near the top
    // of the screen (under the sticky header). The streaming text is not
    // followed.
    scrollToQuestion: function() {
        const qs = document.querySelectorAll('#ai-log .ai-turn .ai-question');
        const head = qs.length ? qs[qs.length - 1] : null;
        if (!head || head.offsetParent === null) return;
        const nav = document.querySelector('.navbar');
        // The chat header sticks under the site bar (owner's mockup,
        // 2026-12-12): the question lands below both.
        const bar = document.querySelector('.hero.is-compact .ai-answer-head');
        const below = (nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0) + (bar ? bar.offsetHeight : 0);
        this.makeRoom(head, below);
        const top = window.scrollY + head.getBoundingClientRect().top - below - 8;
        // Instant: a smooth scroll is cut short when the answer starts to
        // render while it runs (seen on a slow CI runner).
        window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    },

    // The answer area is given enough height that the latest question can
    // reach the top of the screen even while its answer is short (like an AI
    // chat). The spare room is below everything (thread, chips, disclaimer,
    // status), so what belongs to the question stays right under it.
    makeRoom: function(question, below) {
        const box = document.getElementById('ai-answer');
        if (!box) return;
        box.style.minHeight = '';
        const top = window.scrollY + question.getBoundingClientRect().top - below - 8;
        const short = Math.ceil(top + window.innerHeight - document.documentElement.scrollHeight);
        if (short > 0) box.style.minHeight = Math.ceil(box.getBoundingClientRect().height) + short + 'px';
    },

    // Coming back to a conversation (reload, back to Utama, "Kembali ke perbualan"):
    // open on the latest question. With one turn the top of the page already
    // shows it. Two frames: the Compact hero and the thread lay out first.
    hasThread: function() {
        return this.turns().all.length >= 2;
    },

    scrollToLatest: function() {
        if (!this.hasThread()) return false;
        requestAnimationFrame(() => requestAnimationFrame(() => this.scrollToQuestion()));
        return true;
    },

    // After an answer the cursor goes back to the Ask box, on desktop only (on
    // a phone it would open the keyboard over the answer). Never taken from
    // another field or link the student moved to meanwhile.
    refocusAsk: function() {
        if (this.isPhone()) return;
        const input = document.getElementById('hero-input');
        if (!input || input.disabled || input.offsetParent === null) return;
        const active = document.activeElement;
        // The chip that sent the question goes when the hero
        // turns Compact: focus on it (or on anything hidden) is not a place
        // the student chose, and would leave a keyboard user nowhere.
        const sender = active && active.closest && (active.closest('.hero-chips') || active.closest('#hero-ask') || active.offsetParent === null);
        if (active && active !== document.body && active !== input && !sender && !(active.closest && active.closest('#ai-answer'))) return;
        // Quiet: the mascot keeps its line (bridge.ts onHeroAsk).
        input.dataset.quietFocus = '1';
        input.focus({ preventScroll: true });
        delete input.dataset.quietFocus;
    },

    retry: function() {
        // Re-run the conversation as it stands; the last user message is still there.
        const last = this.state.items[this.state.items.length - 1];
        if (!last || this.state.status === 'streaming') return;
        if (last.kind === 'stopped') this.state.items.length = this.state.items.map(it => it.kind).lastIndexOf('user') + 1;
        else if (last.kind === 'assistant' && last.cut) this.state.items.pop();
        // fail() put the question back in the box; retrying sends it, so
        // take it out again (text the student changed stays).
        const input = document.getElementById('hero-input');
        const users = this.state.items.filter(it => it.kind === 'user');
        if (input && users.length && input.value === users[users.length - 1].text) input.value = '';
        this.state.items = this.state.items.filter(it => it.kind !== 'notice');
        this.clearFollowups();
        this.setStatus('ready');
        this.renderLog();
        this.run();
    },

    // "Berhenti" (the send button while an answer is coming): ends the request,
    // keeps the words already written and says so, with "Cuba lagi". Laptops
    // still waiting for the reply never show. The words are "cut", so they are
    // never sent back to the model as a whole answer.
    STOP_AFTER_MS: 400, // the second tap of a double tap on "Tanya" is not a stop

    stop: function() {
        const live = this._live;
        if (this.state.status !== 'streaming' || !live || Date.now() - live.at < this.STOP_AFTER_MS) return;
        this._runId += 1; // what still arrives writes nothing
        this._live = null;
        live.controller.abort();
        const text = live.ctx.text;
        if (text) { delete text.partial; text.cut = true; }
        const held = this.state.items.some(it => it.held);
        const from = this.state.items.map(it => it.kind).lastIndexOf('user');
        this.state.items = this.state.items.filter((it, i) => i <= from || !(it.held || (held && it.kind === 'peers')
            || (it === text && !it.text.trim())));
        this.state.items.push({ kind: 'stopped' });
        this.state.status = 'stopped'; // not "done" for the phone dock
        this.setStatus('ready');
        this.save();
        this.renderLog();
        const say = document.getElementById('ai-live');
        if (say) say.textContent = tr('ai.stopped');
        this.refocusAsk();
    },

    // What the service receives: user and assistant text only. The service
    // ignores anything else anyway; sending less keeps requests small.
    messages: function() {
        return this.state.items
            .filter(it => (it.kind === 'user' || (it.kind === 'assistant' && !it.greeting && !it.cut)) && it.text)
            .map((it, i) => ({ id: 'm' + i, role: it.kind, content: it.text }));
    },

    // The laptops on the latest cards or comparison, so "bandingkan 3 laptop
    // ini" means those (docs/specs/compare-in-chat.md). Ids only.
    shownIds: function() {
        const last = this.state.items.filter(it => it.kind === 'cards' || it.kind === 'compare').pop();
        const ids = last ? last.payload.listings.map(l => l && l.id).filter(id => typeof id === 'string' && id).slice(0, 3) : [];
        return ids.length ? { shownIds: ids } : {};
    },

    run: function() {
        if (!ADVISOR_BASE) { this.setStatus('unavailable'); return; }
        this._runId = (this._runId || 0) + 1;
        this.setStatus('streaming');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.RUN_TIMEOUT_MS);
        const body = {
            threadId: this.state.threadId, runId: this.uuid(), state: {},
            messages: this.messages(), tools: [], context: [], forwardedProps: { phone: this.isPhone(), lang: I18n.lang, ...this.shownIds() }
        };
        // need/cards: what this run asked for (ask_for) or showed (show_laptops),
        // used to pick the follow-up chips once it finishes.
        const ctx = { text: null, reply: null, args: {}, names: {}, finished: false, need: undefined, cards: undefined, runId: this._runId };
        const current = () => ctx.runId === this._runId;
        this._live = { controller, ctx, at: Date.now() };

        fetch(ADVISOR_BASE + '/agent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream' },
            body: JSON.stringify(body),
            signal: controller.signal
        }).then(res => {
            if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
            return this.readStream(res.body.getReader(), ctx);
        }).then(() => {
            if (current() && !ctx.finished && this.state.status === 'streaming') this.fail('interrupted');
        }).catch(() => {
            if (current()) this.fail(ctx.text ? 'interrupted' : 'unavailable');
        }).finally(() => {
            clearTimeout(timer);
            if (!current()) return;
            // A reply still open here never got TEXT_MESSAGE_END: keep it on
            // screen, but mark it so retry replaces it and it is never sent
            // back to the model as if it were a complete answer.
            if (ctx.text) { delete ctx.text.partial; ctx.text.cut = true; }
            this.releaseCards(ctx);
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
        if (ctx.runId !== this._runId) return; // "Chat baharu", "Berhenti" or a newer run
        switch (evt.type) {
            case 'STEP_STARTED':
                if (typeof evt.stepName === 'string') this.setStep(evt.stepName);
                break;
            case 'TEXT_MESSAGE_START':
                this.showThinking(false);
                this.tellAvatar('replying');
                ctx.text = { kind: 'assistant', text: '', partial: true };
                ctx.reply = ctx.text;
                // A reply that starts after the cards is the one they wait for.
                if (ctx.held && ctx.held.length) ctx.replyAfterCards = true;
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
                if (ctx.replyAfterCards) this.releaseCards(ctx);
                if (this.state.status === 'streaming') { this.showThinking(true); this.tellAvatar('thinking'); }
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
                this.releaseCards(ctx);
                this.clearFollowups();
                this.fail(typeof evt.code === 'string' ? evt.code : 'error');
                break;
            case 'RUN_FINISHED':
                ctx.finished = true;
                this.releaseCards(ctx);
                this.state.followups = this.followupsFor(ctx);
                this.setStatus('ready');
                if (this.state.followups.length) this.renderLog();
                this.announce(ctx);
                this.refocusAsk();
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
            const item = { kind: 'cards', payload: payload };
            if (ctx) {
                ctx.cards = payload.listings; ctx.budgetRm = Number(payload.budgetRm);
                // Reply first (owner, 2026-12-12): the cards wait, unseen,
                // until the reply that follows them has finished, or the run
                // ends without one (releaseCards).
                item.held = true;
                (ctx.held = ctx.held || []).push(item);
            }
            this.state.items.push(item);
            this.save();
            this.renderLog();
        } else if (name === 'show_comparison') {
            const p = this.comparePayload(payload);
            if (!p) return;
            const item = { kind: 'compare', payload: p, held: true, fresh: true }; // reply first, like the cards
            if (ctx) { ctx.compared = p; (ctx.held = ctx.held || []).push(item); } else delete item.held;
            this.state.items.push(item);
            this.save();
            this.renderLog();
        } else if (name === 'show_shops') {
            const p = this.shopsPayload(payload);
            if (!p) return;
            app.loadShopData().catch(() => {}); // on its way while the reply streams
            const item = { kind: 'shops', payload: p, held: true, fresh: true };
            if (ctx) { ctx.shops = p; (ctx.held = ctx.held || []).push(item); } else delete item.held;
            this.state.items.push(item);
            this.save();
            this.renderLog();
        } else if (name === 'show_peers') {
            // Peer summary (docs/specs/peer-summary.md): once per chat, from
            // the advisor's counts, never from the AI's text.
            const p = this.peersPayload(payload);
            if (!p || this.state.items.some(it => it.kind === 'peers')) return;
            this.state.items.push({ kind: 'peers', payload: p });
            this.save();
            this.renderLog();
        } else if (name === 'add_to_compare' && payload && payload.listing) {
            app.addListingToCompare(payload.listing); // app.js shows the toast
        }
    },

    // Shows the cards this run was holding back (reply first).
    releaseCards: function(ctx) {
        if (!ctx || !ctx.held || !ctx.held.length) return;
        ctx.held.forEach(it => { delete it.held; });
        ctx.held = [];
        ctx.replyAfterCards = false;
        this.save();
        this.renderLog();
    },

    // The show_comparison payload (docs/specs/compare-in-chat.md): 2 or 3
    // different laptops with a name and a price, or nothing at all. A pick
    // counts only when the course is known.
    comparePayload: function(p) {
        if (!p || typeof p !== 'object' || !Array.isArray(p.listings)) return null;
        const seen = new Set();
        const listings = p.listings.filter(l => l && typeof l === 'object' && typeof l.id === 'string' && l.id
            && typeof l.name === 'string' && l.name && Number(l.priceRm) > 0 && !seen.has(l.id) && seen.add(l.id)).slice(0, 3);
        if (listings.length < 2) return null;
        const category = typeof p.category === 'string' && p.category ? p.category.slice(0, 40) : null;
        return { listings, category, pick: category && listings.some(l => l.id === p.pick) ? p.pick : null,
            pricesAsOf: p.pricesAsOf, pricesAsOfByShop: p.pricesAsOfByShop };
    },

    // The show_shops payload (docs/specs/shops-in-chat.md): a campus id, a
    // place that is not one of our campuses, or neither (choose a campus).
    shopsPayload: function(p) {
        if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
        if (typeof p.campus === 'string' && /^[a-z0-9-]{1,20}$/.test(p.campus)) return { campus: p.campus };
        const town = typeof p.town === 'string' ? p.town.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
        return town ? { town } : {};
    },

    // Answered by the site itself: it uses no message and needs no advisor.
    shopTurn: function(question, reply, payload) {
        if (this.state.status === 'streaming') return;
        this.clearFollowups();
        this.retireUndo();
        this.state.items.push({ kind: 'user', text: question }, { kind: 'assistant', text: reply }, { kind: 'shops', payload, fresh: true });
        this.state.followups = this.followupsFor({ shops: payload });
        this.save();
        this.renderLog();
        this.scrollToQuestion();
        this.announce({ reply: { text: reply }, shops: payload });
    },

    // A campus chosen on the card: that card has done its job, so it goes.
    pickCampus: function(campus, payload) {
        if (this.state.status === 'streaming') return;
        this.state.items = this.state.items.filter(it => it.payload !== payload);
        this.shopTurn(campus.label, tr('ai.shops-reply', { campus: campus.label }), { campus: campus.id });
        const card = Array.from(document.querySelectorAll('#ai-log .ai-shops-title')).pop();
        if (card) card.focus({ preventScroll: true }); // the button that had focus is gone
    },

    // The show_peers payload, checked like anything from the network.
    // scope 'none': nobody in the category has shared yet (the invite).
    peersPayload: function(p) {
        if (!p || typeof p !== 'object') return null;
        const category = typeof p.category === 'string' ? p.category.slice(0, 40) : '';
        if (!category) return null;
        // Any `picks` from an older advisor are ignored: Tanya's chat shows no
        // Shopee picks (docs/specs/shopee-picks.md).
        if (p.scope === 'none') return { scope: 'none', category };
        if (p.scope !== 'course' && p.scope !== 'category') return null;
        const students = Math.floor(Number(p.students));
        const label = typeof p.label === 'string' ? p.label.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
        if (!(students >= 1) || !label) return null;
        // studentCourse from the advisor is no longer shown: the Review prompt
        // is a plain count, and Tanya's reply says whose laptops these are.
        return { scope: p.scope, category, label, students: Math.min(students, 99999) };
    },

    // A category group is named the way the site names categories.
    peerLabel: function(scope, label) {
        return scope === 'category' ? app.categoryLabel(label) : label;
    },

    // "Lihat 1 ulasan pelajar kategori Sains Komputer": a plain count that
    // opens those Reviews (tanya-decision-flow spec, 2026-12-12).
    peersText: function(p) {
        const key = (p.scope === 'category' ? 'ai.peers-see-cat-' : 'ai.peers-see-') + (p.students === 1 ? 'one' : 'many');
        return tr(key, { n: p.students, label: this.peerLabel(p.scope, p.label) });
    },

    // The Review prompt (tanya-decision-flow spec), below the cards: who in
    // the course has written a Review, or that nobody has yet, and a button
    // to write one. Always visible.
    buildPeers: function(p) {
        const write = app.el('button', { type: 'button', class: 'btn-secondary ai-peers-invite', 'data-act': 'tab', 'data-arg': 'share' },
            [app.lineIcon('pen'), tr('ai.peers-invite')]);
        const box = app.el('section', { class: 'ai-review-prompt', 'data-scope': p.scope });
        if (p.scope === 'none') {
            const cat = app.categoryLabel(p.category);
            box.append(app.el('h3', { class: 'ai-review-prompt-title', text: tr('ai.peers-none-title', { category: cat }) }),
                app.el('p', { class: 'ai-review-prompt-text', text: tr('ai.peers-none', { category: cat }) }), write);
            return box;
        }
        const text = this.peersText(p);
        box.append(app.el('button', {
            type: 'button', class: 'ai-peers', 'data-act': 'ai-peers',
            'data-scope': p.scope, 'data-category': p.category, 'data-label': p.label
        }, [app.lineIcon('users', 'ai-peers-icon'), app.el('span', { text }), app.lineIcon('chevron', 'ai-peers-go')]), write);
        return box;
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
            { compare: true },
            { label: tr('ai.chip-cheaper'), prompt: tr('ai.chip-cheaper-prompt'), hideWhenOverBudget: true },
            { label: tr('ai.chip-lighter'), prompt: tr('ai.chip-lighter-prompt') }
        ],
        course: [
            { label: tr('cat.engineering'), prompt: tr('ai.chip-engineering-prompt') },
            { label: tr('cat.cs'), prompt: tr('ai.chip-cs-prompt') },
            { label: tr('cat.architecture'), prompt: tr('ai.chip-architecture-prompt') }
        ],
        budget: [
            { label: tr('ai.chip-under-2500'), prompt: tr('ai.chip-under-2500-prompt') },
            { label: 'RM3500', prompt: tr('ai.chip-3500-prompt') },
            { label: 'RM5000', prompt: tr('ai.chip-5000-prompt') }
        ]
    },

    followupsFor: function(ctx) {
        const compared = ctx && ctx.compared;
        if (compared) {
            if (!compared.category) return this.FOLLOWUPS.course.slice(0, 3);
            const over = compared.listings.some(l => l.overBudget === true);
            return this.FOLLOWUPS.cards.filter(c => !c.compare && !(c.hideWhenOverBudget && over));
        }
        const cards = ctx && Array.isArray(ctx.cards) ? ctx.cards.filter(l => l && typeof l === 'object') : null;
        if (cards && cards.length) {
            // Nothing fit (tanya-decision-flow spec): keep the budget, or raise
            // it to the cheapest card's price. Amounts from the payload only.
            const budget = Number(ctx.budgetRm);
            const prices = cards.map(l => Number(l.priceRm)).filter(n => Number.isFinite(n) && n > 0);
            if (budget > 0 && prices.length === cards.length && cards.every(l => l.overBudget === true)) {
                const b = app.formatPrice(budget), p = app.formatPrice(Math.min(...prices));
                return [
                    { label: tr('ai.chip-keep-budget', { budget: b }), prompt: tr('ai.chip-keep-budget-prompt', { budget: b }) },
                    { label: tr('ai.chip-raise-budget', { price: p }), prompt: tr('ai.chip-raise-budget-prompt', { price: p }) }
                ];
            }
            const over = cards.some(l => l.overBudget === true);
            return this.FOLLOWUPS.cards.filter(c => {
                if (c.compare) return cards.length >= 2;
                return !(c.hideWhenOverBudget && over);
            }).map(c => c.compare
                ? { label: tr('ai.compare-these', { n: cards.length }), prompt: tr('ai.compare-these-prompt', { n: cards.length }) }
                : { label: c.label, prompt: c.prompt }).slice(0, 3);
        }
        if (ctx && ctx.shops && ctx.shops.campus) {
            return [{ label: tr('ai.shops-chip-campus'), campus: true }, { label: tr('ai.shops-chip-compare'), prompt: tr('ai.shops-chip-compare-prompt') }];
        }
        const need = ctx && ctx.need;
        if (need === 'course' || need === 'both') return this.FOLLOWUPS.course.slice(0, 3);
        if (need === 'budget') return this.FOLLOWUPS.budget.slice(0, 3);
        return [];
    },

    clearFollowups: function() {
        const had = !!(this.state.followups && this.state.followups.length);
        this.state.followups = null;
        const box = document.querySelector('#ai-log .ai-followups');
        if (box) box.remove();
        return had;
    },

    useFollowup: function(i) {
        const chips = this.state.followups || [];
        const chip = chips[i];
        if (!chip) return;
        this.track('followup_chip_click');
        this.clearFollowups();
        if (chip.campus) { this.shopTurn(chip.label, tr('ai.shops-ask'), {}); return; }
        this.ask(chip.prompt);
    },

    buildFollowups: function(chips) {
        return app.el('div', { class: 'ai-followups', role: 'group', 'aria-label': tr('ai.next-suggestions') },
            chips.map((c, i) => app.el('button', {
                type: 'button', class: 'ai-chip motion-anim', 'data-act': 'ai-followup', 'data-i': String(i),
                style: `--i:${i}`, text: c.label
            })));
    },

    // ------------------------------------------------------------ status --
    ERRORS: {
        limited: { text: tr('ai.err-limited'), quickmatch: true },
        capped: { text: tr('ai.err-capped'), quickmatch: true },
        unavailable: { text: tr('ai.err-unavailable'), quickmatch: true, retry: true },
        too_long: { text: tr('ai.err-too-long') },
        interrupted: { text: tr('ai.err-interrupted'), retry: true },
        bad_request: { text: tr('ai.err-bad-request'), retry: true },
        error: { text: tr('ai.err-error'), retry: true }
    },

    // One screen-reader announcement per answer, once it is complete (the
    // streamed text itself is not a live region, so it is never read twice).
    announce: function(ctx) {
        const live = document.getElementById('ai-live');
        if (!live) return;
        let text = ctx.reply && ctx.reply.text ? ctx.reply.text.slice(0, 300) : '';
        if (ctx.cards && ctx.cards.length) text += (text ? ' ' : '') + ctx.cards.length + tr('ai.cards-announce');
        if (ctx.compared) text += (text ? ' ' : '') + tr('ai.cmp-announce', { n: ctx.compared.listings.length });
        live.textContent = text;
        const id = ctx.shops && ctx.shops.campus;
        if (id) app.loadShopData().then(() => {
            const c = (app.state.campuses || []).find(x => x.id === id);
            const n = c ? app.shopsNear(c).shops.length : 0;
            if (n && live.textContent === text) live.textContent = text + ' ' + tr('ai.shops-announce', { n, campus: c.label });
        }).catch(() => {});
    },

    fail: function(code) {
        // The question goes back into an empty box, ready to send again.
        const input = document.getElementById('hero-input');
        const users = this.state.items.filter(it => it.kind === 'user');
        if (input && !input.value && users.length) input.value = users[users.length - 1].text;
        if (typeof hero !== 'undefined') hero.fit();
        const known = this.ERRORS[code] ? code : 'error';
        this._lastCode = known;
        const status = ['limited', 'capped', 'unavailable'].includes(known) ? known : 'error';
        this.setStatus(status);
    },

    setStatus: function(status) {
        // A new run starts from the generic label; a step from an earlier
        // run must never show as if it were this one's.
        if (status === 'streaming' && this.state.status !== 'streaming') this._stepLabel = this.STEP_DEFAULT;
        const was = this.state.status;
        this.state.status = status;
        this.tellDock(was, status);
        if (status !== 'streaming') this.tellAvatar('idle');
        else if (was !== 'streaming') this.tellAvatar('thinking');
        const ask = document.getElementById('hero-ask');
        if (ask) ask.classList.toggle('is-working', status === 'streaming');
        const input = document.getElementById('hero-input');
        const sendBtn = document.querySelector('#hero-ask .hero-ask-send');
        // While streaming the student can keep typing; only sending waits
        // (ask ignores it). Out of messages or unavailable: the box closes.
        const closed = ['limited', 'capped', 'unavailable'].includes(status);
        if (input) input.disabled = closed;
        if (sendBtn) sendBtn.disabled = closed;
        this.syncSend(sendBtn, status === 'streaming');
        const box = document.getElementById('ai-answer');
        if (box) box.setAttribute('aria-busy', status === 'streaming' ? 'true' : 'false');
        this.renderStatus();
        this.syncAnswer();
        this.syncDisclaimer();
    },

    // "Tanya" is "Berhenti" while an answer is coming. As a plain button it is
    // not what Enter presses, so typing on never stops an answer by mistake.
    syncSend: function(btn, busy) {
        if (!btn || btn.classList.contains('is-stop') === busy) return;
        btn.classList.toggle('is-stop', busy);
        btn.type = busy ? 'button' : 'submit';
        if (busy) btn.setAttribute('data-act', 'ai-stop'); else btn.removeAttribute('data-act');
        if (busy) this._sendText = btn.textContent;
        btn.textContent = busy ? tr('ai.stop') : this._sendText;
        if (busy) btn.prepend(app.el('span', { class: 'hero-ask-stop', 'aria-hidden': 'true' }));
    },

    // Tanya's state for the phone dock (bridge, ADR 0006): kept on
    // <body data-advisor> for an island that mounts later, and announced as
    // siswaspec:advisor. "done" only when an answer was actually coming.
    tellDock: function(was, status) {
        let state = 'idle', message = '', retry = false;
        if (status === 'streaming') state = 'working';
        else if (status === 'ready') state = was === 'streaming' ? 'done' : 'idle';
        else {
            const info = (status !== 'error' && this.ERRORS[status]) || this.ERRORS[this._lastCode] || this.ERRORS.error;
            state = 'failed'; message = info.text; retry = !!info.retry;
        }
        const detail = { state, message, retry };
        const json = JSON.stringify(detail);
        if (document.body.dataset.advisor === json) return;
        document.body.dataset.advisor = json;
        document.dispatchEvent(new CustomEvent('siswaspec:advisor', { detail }));
    },

    // The chat header mascot's mood (bridge, ADR 0006): "thinking" while an
    // answer is worked out, "replying" while its words stream in, else
    // "idle". Kept on <body data-avatar-mood> for an island that mounts later.
    tellAvatar: function(mood) {
        if (document.body.dataset.avatarMood === mood) return;
        document.body.dataset.avatarMood = mood;
        document.dispatchEvent(new CustomEvent('siswaspec:avatar-mood', { detail: { mood } }));
    },

    // The thinking orb's label follows the advisor's real step (motion round
    // spec, A2). An advisor without step signals leaves the generic label.
    STEP_DEFAULT: tr('ai.step-thinking'),
    STEP_LABELS: {
        course_requirements: tr('ai.step-course'),
        search_laptops: tr('ai.step-search'),
        compose: tr('ai.step-compose')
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
        if (info.retry && ADVISOR_BASE) actions.push(app.el('button', { type: 'button', class: 'btn-secondary', 'data-act': 'ai-retry', text: tr('common.retry') }));
        if (info.quickmatch) actions.push(app.el('button', { type: 'button', class: 'btn-primary', 'data-act': 'ai-quickmatch', text: tr('ai.open-quickmatch') }));
        if (actions.length) box.appendChild(app.el('div', { class: 'ai-status-actions' }, actions));
    },

    notice: function(text) {
        app.showToast(text);
    },

    // ------------------------------------------------------------ render --
    // The conversation as turns: each starts at a student message. The old
    // panel's greeting (still in conversations saved before this change) is
    // not a turn and never shows.
    turns: function() {
        const groups = [];
        this.state.items.forEach(it => {
            if (it.greeting || it.kind === 'notice') return;
            if (it.kind === 'user' || !groups.length) groups.push([it]);
            else groups[groups.length - 1].push(it);
        });
        return { all: groups, latest: groups.length ? groups[groups.length - 1] : [] };
    },

    // The disclaimer belongs to an answer: shown once the latest turn has one
    // (not while it is coming, not for one the student stopped). The cards'
    // own note already says to check the shop; the bottom line then only says
    // the AI can be wrong.
    syncDisclaimer: function() {
        const line = document.querySelector('#ai-answer .ai-disclaimer');
        if (!line) return;
        const latest = this.turns().latest;
        line.hidden = this.state.status === 'streaming' || latest.some(it => it.kind === 'stopped')
            || !latest.some(it => it.kind !== 'user' && (it.kind !== 'assistant' || it.text));
        line.textContent = latest.some(it => it.kind === 'cards' || it.kind === 'compare') ? this.DISCLAIMER_SHORT : this.DISCLAIMER;
    },

    // One mascot (the "avatar" island): beside the newest answer when the box
    // has room left of the column (styles.css, the same 880px), else in the
    // chat header. The island itself moves, so there is one player.
    PAL_FROM_PX: 880,

    placeAvatar: function() {
        const pal = this._pal || (this._pal = document.querySelector('.ai-answer-head .ai-avatar'));
        const box = document.getElementById('hero');
        const title = document.querySelector('.ai-answer-title');
        if (!pal || !box || !title) return;
        const width = box.clientWidth; // 0 while another page shows: keep its place
        if (width) this._palWide = width >= this.PAL_FROM_PX;
        const turns = document.querySelectorAll('#ai-log > .ai-turn');
        const turn = this._palWide ? turns[turns.length - 1] : null;
        if (!turn) {
            if (pal.parentNode !== title) title.prepend(pal);
            this._palTurn = null;
            return;
        }
        if (turn.contains(pal)) return;
        const slot = app.el('span', { class: 'ai-avatar-slot', 'aria-hidden': 'true' }, [pal]);
        const q = turn.querySelector(':scope > .ai-question');
        if (q) q.after(slot); else turn.prepend(slot);
        document.querySelectorAll('#ai-log .ai-avatar-slot').forEach(n => { if (n !== slot) n.remove(); });
        const at = turn.getAttribute('data-turn');
        if (this._palTurn !== at) this.play(pal, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.6 }, { opacity: 1, transform: 'none' }], 420);
        this._palTurn = at;
    },

    // The answer area shows while there is a turn, or to say the student is
    // out of messages (limited/capped) before they have asked anything.
    syncAnswer: function(latest) {
        const box = document.getElementById('ai-answer');
        if (!box) return;
        const turn = (latest || this.turns().latest).length > 0;
        box.classList.toggle('hidden', !turn && !['limited', 'capped'].includes(this.state.status));
    },

    // "RM 3,000" stays on one line. Only on the page: what is saved and sent
    // back is the advisor's own text.
    tidy: function(text) {
        return text.replace(/\bRM (?=\d)/g, 'RM\u00a0');
    },

    // What a turn holds, as a short key: a turn whose key is unchanged is
    // left in the page as it is (an open "Kenapa ini?" stays open, photos
    // are not fetched again).
    turnKey: function(turn) {
        return turn.map(it => {
            if (it.kind === 'cards') return 'c' + (it.held ? 'h' : '') + it.payload.listings.map(l => (l && l.id) || '').join(',');
            if (it.kind === 'compare') return 'm' + (it.held ? 'h' : '') + it.payload.listings.map(l => l.id).join(',');
            if (it.kind === 'shops') return 's' + (it.held ? 'h' : '') + (it.payload.campus || it.payload.town || '');
            if (it.kind === 'peers') return 'g' + it.payload.scope + (it.payload.students || 0);
            return it.kind[0] + (it.text || '').length + (it.partial ? 'p' : '') + (it.cut ? 'x' : '');
        }).join('|');
    },

    // One turn: the student's question as a bubble on the right (screen
    // readers hear "Anda:"), then Tanya's reply, then the cards, then the
    // Review prompt, whatever order they streamed in (reply first, owner
    // 2026-12-12). Cards still held back, and the Review prompt with them,
    // are left out until the reply has finished.
    buildTurn: function(turn, index) {
        const q = turn[0] && turn[0].kind === 'user' ? turn[0] : null;
        const node = app.el('div', { class: 'ai-turn', 'data-turn': String(index) });
        if (q) node.appendChild(app.el('p', { class: 'ai-question' }, [app.el('span', { class: 'sr-only', text: tr('ai.you') }),
            // Beside the bubble where there is room (styles.css); "Anda:" says it to screen readers.
            app.el('span', { class: 'ai-you', 'aria-hidden': 'true' }, [app.lineIcon('user')]), q.text]));
        const waiting = turn.some(it => it.held);
        turn.forEach(it => { if (it !== q && it.kind === 'assistant') node.appendChild(app.el('p', { class: 'ai-reply', text: this.tidy(it.text) })); });
        if (turn.some(it => it.kind === 'stopped')) node.appendChild(app.el('p', { class: 'ai-stopped', text: tr('ai.stopped') }));
        if (waiting) return node;
        turn.forEach(it => { if (it.kind === 'cards') node.appendChild(this.buildCards(it.payload, 'ai-why-t' + index + '-')); });
        turn.forEach(it => { if (it.kind === 'compare') { node.appendChild(this.buildCompare(it.payload, it.fresh)); delete it.fresh; } });
        turn.forEach(it => { if (it.kind === 'shops') { node.appendChild(this.buildShops(it.payload, it.fresh)); delete it.fresh; } });
        turn.forEach(it => { if (it.kind === 'peers') node.appendChild(this.buildPeers(it.payload)); });
        return node;
    },

    // The Chat thread: every turn, oldest first, inside the hero box. Only
    // turns that changed are rebuilt.
    renderLog: function() {
        const box = document.getElementById('ai-answer');
        const log = document.getElementById('ai-log');
        if (!box || !log) return;
        const { all, latest } = this.turns();
        this.syncAnswer(latest);
        const old = log.querySelector(':scope > .ai-followups');
        if (old) old.remove();
        const kids = Array.from(log.querySelectorAll(':scope > .ai-turn'));
        all.forEach((turn, i) => {
            const key = this.turnKey(turn);
            const have = kids[i];
            if (have && have.getAttribute('data-key') === key) return;
            const node = this.buildTurn(turn, i);
            node.setAttribute('data-key', key);
            if (have) have.replaceWith(node); else log.appendChild(node);
        });
        kids.slice(all.length).forEach(n => n.remove());
        if (!all.length) box.style.minHeight = '';
        if (latest.some(it => it.kind === 'stopped')) log.appendChild(app.el('div', { class: 'ai-followups' }, [
            app.el('button', { type: 'button', class: 'ai-chip motion-anim', 'data-act': 'ai-retry', text: tr('common.retry') })]));
        else if (this.state.followups && this.state.followups.length) log.appendChild(this.buildFollowups(this.state.followups));
        this.syncDisclaimer();
        this.placeAvatar();
        if (typeof hero !== 'undefined') hero.syncCompact();
        const input = document.getElementById('hero-input');
        const asked = latest[0] && latest[0].kind === 'user';
        if (input) input.setAttribute('placeholder', asked ? this.PLACEHOLDER_FOLLOWUP : this.PLACEHOLDER_START);
    },

    updateLastText: function(text) {
        // Patch the streaming reply in place instead of rebuilding the turn
        // on every token.
        // The streaming reply is the turn's last reply (replies come first,
        // in order), even when cards or the Review prompt sit below it.
        const turns = document.querySelectorAll('#ai-log > .ai-turn');
        const last = turns.length ? turns[turns.length - 1] : null;
        const replies = last ? last.querySelectorAll(':scope > .ai-reply') : [];
        const tail = replies.length ? replies[replies.length - 1] : null;
        if (tail) {
            tail.textContent = this.tidy(text);
            last.setAttribute('data-key', this.turnKey(this.turns().latest));
        } else this.renderLog();
    },

    OS_LABELS: { windows: 'Windows', macos: 'macOS', chromeos: 'ChromeOS', linux: 'Linux' },

    SCORE_LABELS: {
        headroom: tr('ai.score-headroom'),
        value: tr('ai.score-value'),
        shopee: tr('ai.score-shopee'),
        reviews: tr('ai.score-reviews')
    },

    SCORE_MAX: { headroom: 40, value: 30, shopee: 15, reviews: 15 },
    // Lazada has no rating or sales count; the advisor gives its listings the
    // average popularity of the Shopee candidates, and says so.
    LAZADA_POPULARITY_LABEL: tr('ai.score-lazada'),

    // One note under a set of cards: whose prices, from when, and where to
    // verify. Shops in the order they appear.
    // byShop: the advisor's pricesAsOfByShop ({shopee, lazada} ISO dates). The
    // two shops are fetched on different days, so each shop on the cards gets
    // its own date; without a valid date for every shop, asOf is used.
    cardsNote: function(listings, asOf, byShop) {
        const shops = [];
        (listings || []).forEach(l => {
            if (!l || typeof l !== 'object') return;
            const shop = app.shopOf(l);
            if (!shops.includes(shop)) shops.push(shop);
        });
        const label = shop => (shop === 'lazada' ? 'Lazada' : 'Shopee');
        const day = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : '');
        const dates = byShop && typeof byShop === 'object' ? shops.map(s => day(byShop[s])) : [];
        // No affiliate wording on the site (owner, 2026-12-08): the note
        // says whose prices and from when, nothing about the links.
        const names = (shops.length ? shops : ['shopee']).map(label).join(tr('common.and'));
        let lead = asOf ? tr('ai.prices-on', { names, asOf }) : tr('ai.prices-from', { names });
        if (shops.length && dates.length === shops.length && dates.every(Boolean)) {
            lead = new Set(dates).size === 1 ? tr('ai.prices-on-date', { names, date: dates[0] })
                : tr('ai.prices-by-shop', { list: shops.map((s, i) => `${label(s)} ${dates[i]}`).join(', ') });
        }
        return lead + tr('ai.verify');
    },

    DISCLAIMER: tr('ai.disclaimer'),
    DISCLAIMER_SHORT: tr('ai.disclaimer-short'),

    // idPrefix: each turn gets its own, so the same laptop in two turns never
    // repeats an element id.
    buildCards: function(payload, idPrefix) {
        // One card spans the column (tanya-decision-flow spec). The old "none
        // in budget" note is gone: each over-budget card says it, with the gap.
        const shown = payload.listings.filter(l => l && typeof l === 'object');
        const wrap = app.el('div', { class: 'ai-cards' + (shown.length === 1 ? ' is-single' : '') });
        const budget = Number(payload.budgetRm);
        const category = typeof payload.category === 'string' ? payload.category.slice(0, 40) : '';
        // The label only when nothing fit: every card is the over-budget pick.
        const nothingFit = shown.length > 0 && shown.every(l => l.overBudget === true);
        const asOf = typeof payload.pricesAsOf === 'string' ? payload.pricesAsOf.slice(0, 10) : '';
        // WhatsApp share: each card's message says its own shop's price date.
        const byShop = payload.pricesAsOfByShop && typeof payload.pricesAsOfByShop === 'object' ? payload.pricesAsOfByShop : {};
        payload.listings.forEach(l => {
            if (!l || typeof l !== 'object') return;
            const d = byShop[app.shopOf(l)];
            wrap.appendChild(this.buildCard(l, { priceDate: typeof d === 'string' ? d : asOf, idPrefix: idPrefix || 'ai-why-', budget, category, nothingFit }));
        });
        wrap.appendChild(app.el('p', { class: 'ai-cards-note', text: this.cardsNote(payload.listings, asOf, payload.pricesAsOfByShop) }));
        return wrap;
    },

    // Computer shops near a campus (docs/specs/shops-in-chat.md). Names, places
    // and distances come from the site's own list, never from the AI's text.
    buildShops: function(p, fresh) {
        const box = app.el('section', { class: 'ai-shops' });
        const draw = () => {
            const campuses = app.state.campuses || [];
            const campus = campuses.find(c => c.id === p.campus);
            const parts = p.town ? this.shopsElsewhere(p.town) : campus ? this.shopsList(campus) : campuses.length ? this.shopsChoose(p, campuses) : null;
            box.classList.toggle('is-plain', !!p.town || !parts);
            box.replaceChildren(...(parts || [app.el('p', { class: 'ai-shops-wait', text: tr('shops.load-error') })]));
            if (fresh && parts) {
                box.classList.add('is-new');
                setTimeout(() => box.classList.remove('is-new'), 2200);
            }
        };
        if (app._shopsReady) draw();
        else {
            box.classList.add('is-plain');
            box.append(app.el('p', { class: 'ai-shops-wait', text: tr('ai.shops-loading') }));
            app.loadShopData().catch(() => {}).then(draw);
        }
        return box;
    },

    shopsOpen: function(label, where) {
        const b = app.el('button', { type: 'button', class: 'btn-secondary ai-shops-open' }, [app.lineIcon('map'), label]);
        b.addEventListener('click', () => app.openShops(where));
        return b;
    },

    shopsElsewhere: function(town) {
        return [this.shopsOpen(app.shopPlace(town) ? tr('ai.shops-search', { town }) : tr('ai.shops-page'), { town })];
    },

    shopsChoose: function(p, campuses) {
        const select = app.el('select', { 'aria-label': tr('ai.shops-choose-aria') }, [app.el('option', { value: '', text: tr('ai.shops-choose') }),
            ...campuses.map(c => app.el('option', { value: c.id, text: c.label }))]);
        const form = app.el('form', { class: 'ai-shops-choose' }, [select,
            app.el('button', { type: 'submit', class: 'btn-secondary' }, [app.lineIcon('pin'), tr('ai.shops-find')])]);
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const c = campuses.find(x => x.id === select.value);
            if (c) this.pickCampus(c, p); else select.focus();
        });
        return [form];
    },

    shopsList: function(campus) {
        const { shops, near, lead } = app.shopsNear(campus);
        const says = !shops.length ? tr('ai.shops-far') : near ? tr(near === 1 ? 'ai.shops-near-one' : 'ai.shops-near', { n: near }) : tr('ai.shops-none');
        const act = (s, kind, icon, href, text, label) => app.el('a', Object.assign({ class: 'btn-secondary', href, 'aria-label': label,
            'data-act': 'shop-tap', 'data-id': s.id, 'data-kind': kind }, kind === 'directions' ? { target: '_blank', rel: 'noopener noreferrer' } : {}), [app.lineIcon(icon), text]);
        const row = (s, i) => {
            const tel = ShopInfo.telHref(s.phone), hours = ShopInfo.hoursText(s.hours, I18n.lang), first = lead && i === 0;
            return app.el('li', { class: (first ? 'is-rakan' : '') + (tel ? '' : ' is-short') || null, style: `--i:${i}` }, [
                app.el('p', { class: 'ai-shops-km' }, [s.km.toFixed(1) + ' ', app.el('small', { text: 'km' })]),
                app.el('div', { class: 'ai-shops-info' }, [
                    app.el('h4', null, [s.name, s.rakan ? window.RakanCards.mark() : null]),
                    app.el('p', { text: ShopInfo.place(s) }),
                    hours ? app.el('p', { text: hours }) : null,
                    tel ? null : app.el('p', { text: tr('shops.no-phone') })]),
                app.el('div', { class: 'ai-shops-acts' }, [
                    act(s, 'directions', 'go', ShopInfo.directionsUrl(s), tr('shops.directions'), tr('shops.directions-to', { name: s.name })),
                    tel ? act(s, 'phone', 'phone', tel, tr('shops.call'), tr('shops.call-name', { name: s.name })) : null])]);
        };
        const why = lead ? tr(app.state.partnersPay ? 'ai.shops-paid' : 'ai.shops-trial') + ' ' : '';
        return [
            app.el('div', { class: 'ai-shops-head' }, [app.lineIcon('pin'), app.el('div', null, [
                app.el('h3', { class: 'ai-shops-title', tabindex: '-1', text: tr('ai.shops-title', { campus: campus.label }) }), app.el('p', { text: says })])]),
            shops.length ? app.el('ol', null, shops.map(row)) : null,
            app.el('div', { class: 'ai-shops-foot' }, [shops.length ? app.el('p', { text: why + tr('ai.shops-straight') }) : null,
                this.shopsOpen(tr('ai.shops-all'), { campus: campus.id })])
        ].filter(Boolean);
    },

    // The best value in a comparison row, per laptop: none when a value is
    // unknown or all are the same; a tie marks each of them.
    bestOf: function(values, lowest) {
        if (values.some(v => !Number.isFinite(v)) || values.every(v => v === values[0])) return values.map(() => false);
        const best = lowest ? Math.min(...values) : Math.max(...values);
        return values.map(v => v === best);
    },

    // Two or three laptops side by side (docs/specs/compare-in-chat.md). Values
    // and marks come from the payload, never the AI's text. The roles keep it a
    // table for screen readers when phones lay the rows out as a grid.
    buildCompare: function(p, fresh) {
        const ls = p.listings, n = ls.length, at = ls.findIndex(l => l.id === p.pick);
        const spec = l => (l.specs && typeof l.specs === 'object' ? l.specs : {});
        const level = (l, k) => (l.levels && typeof l.levels === 'object' && typeof l.levels[k] === 'number' ? l.levels[k] : NaN);
        const gb = v => (typeof v === 'number' && v > 0 ? v : NaN);
        const text = v => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 60) : '');
        const unknown = tr('ai.cmp-unknown');
        const pick = i => (i === at ? ' is-pick' : '');
        const rows = [
            ['price', tr('spec.price'), l => app.priceText(Number(l.priceRm), l.priceFrom === true), l => Number(l.priceRm), tr('ai.cmp-cheapest')],
            ['ram', 'RAM', l => (gb(spec(l).ramGb) ? this.formatGb(spec(l).ramGb) : unknown), l => gb(spec(l).ramGb), tr('ai.cmp-largest')],
            ['storage', tr('spec.storage'), l => (gb(spec(l).storageGb) ? this.formatGb(spec(l).storageGb) : unknown), l => gb(spec(l).storageGb), tr('ai.cmp-largest')],
            ['cpu', 'CPU', l => text(spec(l).cpu) || unknown, l => level(l, 'cpu'), tr('ai.cmp-faster')],
            ['gpu', 'GPU', l => text(spec(l).gpu) || tr('ai.cmp-built-in'), l => level(l, 'gpu'), tr('ai.cmp-stronger')]
        ];
        const tagged = at >= 0 || ls.some(l => l.substituteFor);
        const head = ls.map((l, i) => {
            const shop = app.shopOf(l), shopLabel = shop === 'lazada' ? 'Lazada' : 'Shopee', href = app.safeShopUrl(l.url, shop);
            const name = this.cardTitle(l.displayName, l.name.slice(0, 300));
            const thumb = app.compareImageUrl({ imageUrl: l.imageUrl }, shop);
            let photo = this.thumbPlaceholder();
            if (thumb) {
                photo = app.el('img', { class: 'ai-cmp-photo', src: thumb, alt: '', loading: 'lazy', decoding: 'async', width: 72, height: 60 });
                photo.addEventListener('error', () => photo.replaceWith(this.thumbPlaceholder()));
            }
            const link = href ? app.el('a', { class: 'ai-cmp-shop', href, target: '_blank', rel: 'noopener noreferrer nofollow sponsored',
                'aria-label': tr('models.open-on-aria', { name, shopLabel }) }, [app.shopIcon(shop, 20),
                    n === 3 ? null : app.el('span', { class: 'ai-cmp-long', text: tr('ai.view-on', { shopLabel }) }), app.el('span', { class: 'ai-cmp-short', text: shopLabel })])
                : app.el('span', { class: 'ai-cmp-shop' }, [app.shopIcon(shop, 20), shopLabel]);
            if (href) {
                const counted = () => this.track(`card_${shop}_click`, l.id.slice(0, 120));
                link.addEventListener('click', counted);
                link.addEventListener('auxclick', (e) => { if (e.button === 1) counted(); });
            }
            return app.el('th', { scope: 'col', role: 'columnheader', class: 'ai-cmp-col' + pick(i) }, app.el('div', { class: 'ai-cmp-top', style: `--c:${i}` }, [
                tagged ? app.el('div', { class: 'ai-cmp-tags' }, [
                    i === at ? app.el('p', { class: 'ai-cmp-tag' }, [app.lineIcon('star'), tr('ai.cmp-pick')]) : null,
                    l.substituteFor ? app.el('p', { class: 'ai-cmp-tag is-sub' }, [app.lineIcon('swap'), tr('ai.cmp-substitute')]) : null]) : null,
                photo, app.el('span', { class: 'ai-cmp-name', text: name }), link]));
        });
        const body = rows.map(([key, label, show, value, word], r) => {
            const best = this.bestOf(ls.map(value), key === 'price');
            return app.el('tr', { role: 'row', class: 'ai-cmp-' + key, style: `--r:${r}` }, [app.el('th', { scope: 'row', role: 'rowheader', text: label }),
                ls.map((l, i) => app.el('td', { role: 'cell', class: pick(i).trim() || null }, [app.el('span', { class: 'ai-cmp-value', text: show(l) }),
                    best[i] ? app.el('span', { class: 'ai-cmp-best' }, [app.lineIcon('check'), word]) : null,
                    key === 'price' && l.overBudget === true ? app.el('span', { class: 'ai-cmp-over', text: tr('ai.over-budget') }) : null]))]);
        });
        const asOf = typeof p.pricesAsOf === 'string' ? p.pricesAsOf.slice(0, 10) : '';
        const open = app.el('button', { type: 'button', class: 'btn-secondary ai-cmp-open' }, [app.lineIcon('compare'), tr('ai.cmp-open')]);
        open.addEventListener('click', () => { app.replaceCompareWithListings(ls); app.switchTab('compare'); });
        const card = app.el('div', { class: 'ai-cmp' + (n === 3 ? ' is-three' : '') + (at >= 0 ? ' has-pick' : '') + (fresh ? ' is-new' : ''), style: `--n:${n};--at:${at}` }, [
            app.el('table', { role: 'table', 'aria-label': tr('ai.cmp-aria', { n }) }, [
                app.el('thead', { role: 'rowgroup' }, app.el('tr', { role: 'row' }, [app.el('th', { scope: 'col', role: 'columnheader' }, app.el('span', { class: 'sr-only', text: tr('compare.specs') })), head])),
                app.el('tbody', { role: 'rowgroup' }, body)]),
            app.el('div', { class: 'ai-cmp-foot' }, [app.el('p', { text: this.cardsNote(ls, asOf, p.pricesAsOfByShop) }), open])]);
        // The entrance is over: coming back to this page never plays it again.
        if (fresh) setTimeout(() => card.classList.remove('is-new'), 2000);
        return card;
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
        const thumb = app.compareImageUrl({ imageUrl: l.imageUrl }, shop);
        const href = app.safeShopUrl(l.url, shop);
        const head = app.el(href ? 'a' : 'div', {
            class: 'ai-card-head',
            href: href, target: href ? '_blank' : null,
            rel: href ? 'noopener noreferrer nofollow sponsored' : null
        });
        if (href) {
            // click covers left click and keyboard; auxclick covers middle click.
            const counted = () => this.track(`${o.clickSource}_${shop}_click`, id);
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
        if (href) head.setAttribute('aria-label', tr('models.open-on-aria', { name: title, shopLabel }));
        // Tanya cards over budget: what the pick is, and by how much
        // (tanya-decision-flow spec). Both from the payload, never the AI's text.
        const chat = o.clickSource === 'card';
        const price = Number(l.priceRm);
        const gap = chat && l.overBudget === true && o.budget > 0 && Number.isFinite(price) && price > o.budget ? price - o.budget : 0;
        head.appendChild(app.el('div', { class: 'ai-card-title' }, [
            chat && o.nothingFit === true && o.category
                ? app.el('p', { class: 'ai-card-kicker', text: tr('ai.cheapest-meeting-min', { category: app.categoryLabel(o.category) }) }) : null,
            app.el('h2', { text: title, title: title !== name ? name : null }),
            // The header is the link; this line says so where people look for it.
            app.el('p', { class: 'ai-card-shop' }, href ? [app.shopIcon(shop, 20), tr('ai.view-on', { shopLabel })] : shopLabel),
            app.el('p', { class: 'ai-card-price' }, [
                Number.isFinite(Number(l.priceRm)) ? app.priceText(Number(l.priceRm), l.priceFrom === true) : tr('models.no-price'),
                l.overBudget === true ? app.el('span', { class: 'ai-badge-over', text: gap ? tr('ai.over-budget-by', { gap: app.formatPrice(gap) }) : tr('ai.over-budget') }) : null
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
        if (bits.length) card.appendChild(app.el('p', { class: 'ai-card-specs meta-row' }, app.metaParts(bits)));
        if (specs.multiVariant === true) {
            card.appendChild(app.el('p', { class: 'ai-card-hint', text: tr('ai.multi-variant') }));
        }
        // Students in the course (or category) who reviewed this laptop; the
        // chat only, Quick Match is unchanged (peer-summary spec).
        const peer = o.clickSource === 'card' ? this.peersPayload({ ...(l.peers || {}), category: 'x' }) : null;
        if (peer && peer.scope !== 'none') {
            card.appendChild(app.el('p', { class: 'ai-card-peers' }, [app.lineIcon('users', 'ai-peers-icon'),
                tr(peer.students === 1 ? 'ai.peer-badge-one' : 'ai.peer-badge-many', { n: peer.students, label: this.peerLabel(peer.scope, peer.label) })]));
        }
        // Tanya cards show no score number (tanya-decision-flow spec): it ranks
        // laptops against each other and says nothing about the course.
        const summary = this.scoreSummary(chat ? { ...l, score: null } : l, specs);
        if (summary) card.appendChild(summary);
        const reason = typeof l.reason === 'string' && l.reason.trim() ? l.reason.slice(0, 200) : '';
        if (reason && !chat) card.appendChild(app.el('p', { class: 'ai-card-reason', text: reason }));
        const reviews = Array.isArray(l.reviews) ? l.reviews.slice(0, 1) : [];
        reviews.forEach(r => {
            if (!r || typeof r.text !== 'string') return;
            const who = typeof r.university === 'string' && r.university ? r.university.slice(0, 80) : tr('ai.student');
            const stars = Number.isFinite(Number(r.rating)) ? `${'★'.repeat(Math.max(0, Math.min(5, Number(r.rating))))} ` : '';
            card.appendChild(app.el('blockquote', { class: 'ai-card-review', text: `${stars}${who}: “${r.text.slice(0, 200)}”` }));
        });

        // "Kenapa ini?": in the chat, the course minimums the laptop meets and
        // the advisor's reason; in Quick Match, the score breakdown.
        const why = app.el('div', { class: 'ai-why hidden', id: o.idPrefix + id.replace(/[^A-Za-z0-9_-]/g, '_') });
        const mins = chat ? this.minimumsList(l.checks, specs, o.category) : null;
        if (mins) why.appendChild(mins);
        if (chat && reason) why.appendChild(app.el('p', { class: 'ai-card-reason', text: reason }));
        const parts = !chat && l.scoreParts && typeof l.scoreParts === 'object' ? l.scoreParts : null;
        if (parts) {
            const ul = app.el('ul');
            Object.keys(this.SCORE_LABELS).forEach(k => {
                if (!Number.isFinite(Number(parts[k]))) return;
                const label = k === 'shopee' && shop === 'lazada' ? this.LAZADA_POPULARITY_LABEL : this.SCORE_LABELS[k];
                ul.appendChild(app.el('li', { text: `${label}: ${Number(parts[k]).toFixed(1)} / ${this.SCORE_MAX[k]}` }));
            });
            why.appendChild(app.el('p', { text: tr('ai.why-intro') }));
            why.appendChild(ul);
            if (Number.isFinite(Number(l.score))) why.appendChild(app.el('p', { text: tr('ai.why-total', { total: Number(l.score).toFixed(1) }) }));
        }
        // Three equal outlined buttons (Chat thread spec, "Answer card").
        // Phones drop " ini" (.cta-long): "Kenapa?".
        const actions = app.el('div', { class: 'ai-card-actions' }, [
            parts || why.childNodes.length ? app.el('button', {
                type: 'button', class: 'btn-secondary ai-why-btn', 'data-act': o.whyAct,
                'aria-expanded': 'false', 'aria-controls': why.id
            }, [app.el('span', {}, [tr('ai.why'), app.el('span', { class: 'cta-long', text: tr('ai.why-this') }), '?']), app.lineIcon('chevron', 'ai-why-chevron')]) : null,
            id ? app.el('button', { type: 'button', class: 'btn-secondary ai-compare-btn', 'data-act': o.compareAct, 'data-id': id },
                [app.lineIcon('compare'), tr('nav.compare')]) : null,
            // Kongsi (docs/specs/listing-share.md): Answer cards only,
            // not Quick Match's copy of the card.
            href && o.clickSource === 'card' ? app.shareButton({ name: title, priceRm: l.priceRm, priceFrom: l.priceFrom, used: l.used, shop: shop, url: href, date: o.priceDate, specs: specs },
                'btn-secondary ai-card-share', 'answer_card_share') : null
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
                app.el('span', { class: 'ai-score-label', text: tr('ai.match-score') }),
                app.el('span', { class: 'ai-score-bar', 'aria-hidden': 'true' }, [fill]),
                app.el('span', { class: 'ai-score-num', text: `${Math.round(pct)}/100` })
            ]));
        }
        if (chips.length) {
            box.appendChild(app.el('ul', { class: 'ai-checks', 'aria-label': tr('ai.checks-aria') },
                chips.map(c => app.el('li', { class: 'ai-check ' + (c.ok ? 'is-ok' : 'is-miss') }, [
                    c.text + ' ',
                    app.el('span', { 'aria-hidden': 'true', text: c.ok ? '✓' : '✗' }),
                    app.el('span', { class: 'sr-only', text: c.ok ? tr('ai.check-ok') : tr('ai.check-miss') })
                ]))));
        }
        return box;
    },

    // "Kenapa ini?" in the chat: each course minimum, met or not, from the
    // advisor's checks. Unknown parts are left out, never ticked.
    minimumsList: function(checks, specs, category) {
        if (!checks || typeof checks !== 'object') return null;
        const rows = [];
        const ram = Number(specs.ramGb), minRam = Number(checks.minRamGb);
        if (typeof checks.ramOk === 'boolean' && Number.isFinite(ram) && minRam > 0) {
            rows.push({ ok: checks.ramOk, text: tr('ai.min-ram', { ram, min: minRam }) });
        }
        const st = Number(specs.storageGb), minSt = Number(checks.minStorageGb);
        if (typeof checks.storageOk === 'boolean' && Number.isFinite(st) && minSt > 0) {
            rows.push({ ok: checks.storageOk, text: tr('ai.min-storage', { size: this.formatGb(st), min: this.formatGb(minSt) }) });
        }
        if (checks.needsDiscreteGpu === true && typeof checks.gpuOk === 'boolean') {
            rows.push({ ok: checks.gpuOk, text: checks.gpuOk ? tr('ai.check-gpu') : tr('ai.check-no-gpu') });
        }
        if (typeof checks.cpuOk === 'boolean') rows.push({ ok: checks.cpuOk, text: tr('ai.min-cpu') });
        if (typeof checks.osOk === 'boolean' && this.OS_LABELS[specs.os]) {
            rows.push({ ok: checks.osOk, text: tr('ai.min-os', { os: this.OS_LABELS[specs.os] }) });
        }
        if (!rows.length) return null;
        const cat = category ? app.categoryLabel(category) : '';
        return app.el('div', { class: 'ai-why-mins' }, [
            app.el('p', { text: cat ? tr('ai.why-mins-intro', { category: cat }) : tr('ai.why-mins-intro-plain') }),
            app.el('ul', { class: 'ai-checks' }, rows.map(c => app.el('li', { class: 'ai-check ' + (c.ok ? 'is-ok' : 'is-miss') }, [
                c.text + ' ',
                app.el('span', { 'aria-hidden': 'true', text: c.ok ? '✓' : '✗' }),
                app.el('span', { class: 'sr-only', text: c.ok ? tr('ai.check-ok') : tr('ai.check-miss') })
            ])))
        ]);
    },

    checkChips: function(checks, specs, overBudget) {
        if (!checks || typeof checks !== 'object') return [];
        const all = [];
        const ram = Number(specs.ramGb);
        if (typeof checks.ramOk === 'boolean' && Number.isFinite(ram)) {
            all.push({ ok: checks.ramOk, text: `RAM ${ram}GB` });
        }
        if (checks.needsDiscreteGpu === true && typeof checks.gpuOk === 'boolean') {
            all.push({ ok: checks.gpuOk, text: checks.gpuOk ? tr('ai.check-gpu') : tr('ai.check-no-gpu') });
        } else if (typeof checks.storageOk === 'boolean' && Number.isFinite(Number(specs.storageGb))) {
            all.push({ ok: checks.storageOk, text: tr('ai.check-storage', { size: this.formatGb(Number(specs.storageGb)) }) });
        }
        if (checks.osOk === false) {
            all.push({ ok: false, text: this.OS_LABELS[specs.os] || tr('ai.check-os') });
        }
        // Over budget is already a badge beside the price; don't say it twice.
        if (checks.withinBudget === true && !overBudget) all.push({ ok: true, text: tr('ai.check-budget') });
        return all.filter(c => !c.ok).concat(all.filter(c => c.ok)).slice(0, 3);
    },

    toggleWhy: function(btn) {
        const box = document.getElementById(btn.getAttribute('aria-controls'));
        if (!box) return;
        const open = box.classList.toggle('hidden') === false;
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.classList.toggle('is-open', open);
    }
};

document.addEventListener('DOMContentLoaded', () => advisor.init());
