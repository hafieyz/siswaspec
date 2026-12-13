/*
 * Homepage hero and Komuniti nav menu (spec: docs/specs/hero-redesign.md).
 *
 * - The Ask box and its Example chips hand their text to advisor.ask(); the
 *   Answer appears under the box. The box is the only input there is.
 * - The Ask box is a textarea that grows to 3 lines. Enter sends, Shift+Enter
 *   starts a new line.
 * - Compact hero: once there is a question, everything stays in the same box
 *   (owner's "unified hero to chat" prototype, 2026-12-05). The Headline,
 *   chips and Floaters fade out, then the Ask box slides down to the bottom
 *   and the Answer shows above it, inside the box (Answer screen: the Ask box
 *   sticks to the bottom of the screen, like an AI chat). "Mula semula" plays
 *   it in reverse.
 *   No motion on page load (a returning visitor) or with reduced motion.
 * - Changing hint (owner, 2026-12-05): every ROLL_MS the empty box's hint
 *   slides to the next of HINTS; after one round it rests on the first. It
 *   stops once the visitor types, pauses while the tab is hidden, and never
 *   runs with reduced motion or in the Compact hero.
 * - Advisor down: the Headline stays and "Cuba Quick Match" replaces the box.
 * - Desktop course + budget form (owner's Choice 2 mockup, 2026-12-12): from
 *   900px wide the full hero is two columns. Tanya AI (the Ask box and
 *   chips) comes first, as on phones (owner, 2026-12-12); "Pilih kursus"
 *   swaps in #hero-finder (#hero[data-entry]). "Cari laptop" sends
 *   "Kejuruteraan, bajet RM3,000" to the advisor, like a chip; "Tanya AI" and
 *   the "Lain-lain" course go back to the Ask box. Back to the full hero
 *   always starts on the Ask box. With the advisor down or out of messages
 *   the form shows instead, without the Tanya AI switches, and "Cari laptop"
 *   opens Quick Match with both filled in.
 *   The mascot hears about it through siswaspec:hero-finder (bridge.ts).
 * - The Komuniti menu is a disclosure: click/Enter/Space toggles it, Escape
 *   and an outside click close it.
 */
const hero = {
    setEmpty: function(on) {
        const hint = document.getElementById('hero-ask-hint');
        const input = document.getElementById('hero-input');
        const box = document.getElementById('hero-ask');
        if (!hint || !input || !box) return;
        hint.hidden = !on;
        box.classList.toggle('is-empty', on);
        if (on) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'hero-ask-hint'); }
        else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
    },

    HINTS: [tr('ai.placeholder'), tr('hero.hint-medicine'), tr('hero.hint-gpu'),
        tr('hero.hint-ram'), tr('hero.hint-light'), tr('hero.hint-multimedia')],
    ROLL_MS: 3000,

    initRoll: function() {
        const box = document.getElementById('hero-ask');
        const input = document.getElementById('hero-input');
        const roll = box && box.querySelector('.hero-hint-roll');
        if (!box || !input || !roll) return;
        const reduced = typeof Motion !== 'undefined' ? Motion.reduced() : matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced || input.value) return;
        this._rollIdx = 0;
        this._rolling = true;
        box.classList.add('is-rolling');
        input.addEventListener('input', () => { if (input.value) this.stopRoll(); });
        document.addEventListener('visibilitychange', () => {
            clearTimeout(this._rollTimer);
            if (!document.hidden && this._rolling) this.scheduleRoll();
        });
        this.scheduleRoll();
    },

    scheduleRoll: function() {
        clearTimeout(this._rollTimer);
        this._rollTimer = setTimeout(() => this.rollNext(), this.ROLL_MS);
    },

    rollNext: function() {
        if (!this._rolling || document.hidden) return;
        const box = document.getElementById('hero-ask');
        if (this._target) return this.stopRoll();
        if (!box || box.classList.contains('hidden')) return this.scheduleRoll();
        const roll = box.querySelector('.hero-hint-roll');
        const old = roll.querySelector('.hero-hint:not(.is-out)');
        this._rollIdx = (this._rollIdx + 1) % this.HINTS.length;
        const next = document.createElement('span');
        next.className = 'hero-hint is-in';
        next.textContent = this.HINTS[this._rollIdx];
        if (old) { old.classList.add('is-out'); old.addEventListener('animationend', () => old.remove(), { once: true }); }
        roll.appendChild(next);
        next.addEventListener('animationend', () => next.classList.remove('is-in'), { once: true });
        if (this._rollIdx === 0) {
            // One round done: rest on the first hint (the real placeholder).
            this._rolling = false;
            next.addEventListener('animationend', () => this.stopRoll(), { once: true });
        } else this.scheduleRoll();
    },

    stopRoll: function() {
        this._rolling = false;
        clearTimeout(this._rollTimer);
        const box = document.getElementById('hero-ask');
        if (!box) return;
        box.classList.remove('is-rolling');
        const roll = box.querySelector('.hero-hint-roll');
        if (roll) roll.innerHTML = '<span class="hero-hint"></span>', roll.firstChild.textContent = this.HINTS[0];
    },

    MAX_LINES: 3,
    FADE_MS: 200,  // the Headline, chips and Floaters (styles.css, .is-leaving)
    SLIDE_MS: 450, // the Ask box and the box's height; ~650ms in all
    TYPING_LINGER_MS: 300, // the bottom bar's return after the box loses focus

    // Grow the Ask box with its text, up to MAX_LINES; past that it scrolls.
    fit: function() {
        const input = document.getElementById('hero-input');
        if (!input || input.tagName !== 'TEXTAREA') return;
        const cs = getComputedStyle(input);
        const line = parseFloat(cs.lineHeight) || 24;
        const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        const max = line * this.MAX_LINES + pad;
        // Empty: one line. Chrome counts a wrapping placeholder in
        // scrollHeight, which opened the empty box two lines tall on narrow
        // phones with a wide font, and Utama scrolled (CI 2026-12-07).
        if (!input.value) {
            input.style.height = '';
            input.style.overflowY = 'hidden';
            return;
        }
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, max) + 'px';
        input.style.overflowY = input.scrollHeight > max + 1 ? 'auto' : 'hidden';
    },

    // Compact once the conversation has a question. advisor.renderLog calls
    // this after every change (each streamed word too), so it only acts on a
    // change of target. Only a student's own action moves it (a question, or
    // "Mula semula"); a conversation restored on load switches at once.
    syncCompact: function() {
        const el = document.getElementById('hero');
        if (!el) return;
        const want = typeof advisor !== 'undefined' && advisor.enabled()
            && advisor.state.items.some(it => it.kind === 'user');
        if (want === this._target) return;
        this._target = want;
        if (want) this.stopRoll();
        const animate = this._armed && Date.now() - this._armed < 3000 && !(typeof Motion !== 'undefined' && Motion.reduced())
            && el.getBoundingClientRect().height > 0;
        this._armed = 0;
        if (animate) this.animateTo(want); else this.finish(want);
    },

    // Cancels any switch under way and lands in the given state.
    finish: function(on) {
        const el = document.getElementById('hero');
        clearTimeout(this._fadeTimer);
        clearTimeout(this._enterTimer);
        (this._anims || []).forEach(a => a.cancel());
        this._anims = [];
        el.classList.remove('is-leaving', 'is-entering', 'is-moving');
        this.setCompact(on);
    },

    setCompact: function(on) {
        const el = document.getElementById('hero');
        if (!el || el.classList.contains('is-compact') === on) return;
        el.classList.toggle('is-compact', on);
        if (!on) this.setEntry(this.aiClosed(el) ? 'finder' : 'ask');
        document.dispatchEvent(new CustomEvent('siswaspec:hero-mode', { detail: { compact: on } }));
    },

    // To Compact: fade the Headline, chips and Floaters, then swap the layout
    // and slide. Back to full: swap and slide at once, then fade them in.
    animateTo: function(on) {
        const el = document.getElementById('hero');
        this.finish(!on);
        if (on) {
            el.classList.add('is-leaving');
            this._fadeTimer = setTimeout(() => {
                el.classList.remove('is-leaving');
                this.slide(() => this.setCompact(true));
            }, this.FADE_MS);
        } else {
            el.classList.add('is-entering');
            this.slide(() => this.setCompact(false));
            this._enterTimer = setTimeout(() => el.classList.remove('is-entering'), this.SLIDE_MS);
        }
    },

    // FLIP: measure the box and the Ask box, change the layout, then animate
    // from the old place and size to the new one.
    slide: function(change) {
        const el = document.getElementById('hero');
        const ask = document.getElementById('hero-ask');
        const before = { box: el.getBoundingClientRect(), ask: ask.getBoundingClientRect() };
        change();
        const after = { box: el.getBoundingClientRect(), ask: ask.getBoundingClientRect() };
        if (typeof el.animate !== 'function') return;
        // From the desktop form the Ask box was not on screen: nothing to
        // slide from, so it just appears in place while the box resizes.
        const fromNowhere = !before.ask.width || !after.ask.width;
        const timing = { duration: this.SLIDE_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };
        el.classList.add('is-moving');
        const dx = before.ask.left - after.ask.left;
        const dy = before.ask.top - after.ask.top;
        const height = el.animate([{ height: before.box.height + 'px' }, { height: after.box.height + 'px' }], timing);
        const move = fromNowhere
            ? ask.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, delay: 120, fill: 'backwards' })
            : ask.animate([
                { transform: `translate(${dx}px, ${dy}px)`, width: before.ask.width + 'px' },
                { transform: 'none', width: after.ask.width + 'px' }
            ], timing);
        const answer = document.getElementById('ai-answer');
        const anims = [height, move];
        if (answer && answer.offsetParent !== null) {
            anims.push(answer.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { ...timing, delay: 120, fill: 'backwards' }));
        }
        this._anims = anims;
        height.finished.then(() => el.classList.remove('is-moving'), () => {});
    },

    // The Compact hero's Ask box sticks above the compare bar while that is up
    // (styles.css, --shortlist-live-h). Its height varies with the window.
    watchShortlist: function() {
        const bar = document.getElementById('shortlist-bar');
        if (!bar || typeof ResizeObserver === 'undefined') return;
        const set = () => document.documentElement.style.setProperty('--shortlist-live-h',
            (bar.classList.contains('hidden') ? 0 : bar.getBoundingClientRect().height) + 'px');
        new ResizeObserver(set).observe(bar);
        new MutationObserver(set).observe(bar, { attributes: true, attributeFilter: ['class'] });
        set();
    },

    // The advisor is off or down before any question: show Quick Match.
    // note: one line under "Cuba Quick Match" saying why (out of messages).
    setDown: function(on, note) {
        const el = document.getElementById('hero');
        if (el) el.classList.toggle('is-ai-down', on);
        // Down: the form (it works without the advisor).
        if (on) this.setEntry('finder');
        const fb = document.querySelector('.hero-fallback');
        if (fb) fb.classList.toggle('hidden', !on);
        const line = document.querySelector('.hero-fallback-note');
        if (line) { line.textContent = on && note ? note : ''; line.hidden = !(on && note); }
    },

    // The Review invite (docs/specs/hero-redesign.md): hidden on a device
    // once a Review was sent from it. Storage that fails keeps it showing.
    SHARED_KEY: 'siswaSpecs_shared',
    hideInvite: function() {
        const a = document.getElementById('hero-invite');
        if (a) a.hidden = true;
    },
    markShared: function() {
        try { localStorage.setItem(this.SHARED_KEY, '1'); } catch (_) { /* still hide it for this visit */ }
        this.hideInvite();
    },

    // The advisor is up but cannot answer: out of messages (limited, capped)
    // or unavailable after a question (advisor.setStatus). The Ask box is
    // closed, so the Tanya AI switches go (styles.css) and the full hero shows
    // the form, which still works through Quick Match.
    setAiClosed: function(closed) {
        const el = document.getElementById('hero');
        if (!el) return;
        el.classList.toggle('is-ai-closed', closed);
        if (closed && !el.classList.contains('is-compact')) this.setEntry('finder');
    },

    aiClosed: function(el) {
        return el.classList.contains('is-ai-down') || el.classList.contains('is-ai-closed');
    },

    // ---- Desktop course + budget form (#hero-finder) ----
    BUDGET_MIN: 1000,
    BUDGET_MAX: 10000,

    // 'finder' (the course + budget form) or 'ask' (the Ask box and chips).
    // Only desktop's full hero shows the difference (styles.css).
    setEntry: function(mode, focus) {
        const el = document.getElementById('hero');
        if (!el) return;
        el.setAttribute('data-entry', mode === 'ask' ? 'ask' : 'finder');
        this.setFinderError(null);
        if (!focus) return;
        const target = document.getElementById(mode === 'ask' ? 'hero-input' : 'hero-course');
        if (target && !target.disabled) target.focus({ preventScroll: true });
    },

    // The budget as a whole number of ringgit, or NaN.
    budgetValue: function() {
        const input = document.getElementById('hero-budget');
        return input ? parseInt(input.value.replace(/[^0-9]/g, ''), 10) : NaN;
    },
    budgetOk: function(n) { return n >= this.BUDGET_MIN && n <= this.BUDGET_MAX; },
    formatBudget: function(n) { return n.toLocaleString('en-US'); },

    tellMascot: function(detail) {
        document.dispatchEvent(new CustomEvent('siswaspec:hero-finder', { detail: detail }));
    },

    // One message under the form for the first empty field (or none).
    setFinderError: function(field) {
        const err = document.getElementById('hero-finder-error');
        ['hero-course', 'hero-budget'].forEach((id) => {
            const n = document.getElementById(id);
            if (!n) return;
            n.removeAttribute('aria-invalid');
            n.removeAttribute('aria-describedby');
            n.closest('.hero-control').classList.remove('is-invalid');
        });
        if (!err) return;
        if (!field) { err.hidden = true; err.textContent = ''; return; }
        const n = document.getElementById(field === 'course' ? 'hero-course' : 'hero-budget');
        n.setAttribute('aria-invalid', 'true');
        n.setAttribute('aria-describedby', 'hero-finder-error');
        n.closest('.hero-control').classList.add('is-invalid');
        err.textContent = tr(field === 'course' ? 'hero.finder-need-course' : 'hero.finder-need-budget');
        err.hidden = false;
    },

    // The advisor can take a question right now.
    aiReady: function() {
        return typeof advisor !== 'undefined' && advisor.enabled()
            && !['unavailable', 'limited', 'capped'].includes(advisor.state.status);
    },

    submitFinder: function() {
        const course = document.getElementById('hero-course');
        const budget = document.getElementById('hero-budget');
        if (!course || !budget) return;
        const n = this.budgetValue();
        if (!course.value) {
            this.setFinderError('course');
            course.focus();
            this.tellMascot({ kind: 'missing', field: 'course' });
            return;
        }
        if (!this.budgetOk(n)) {
            this.setFinderError('budget');
            budget.focus();
            this.tellMascot({ kind: 'missing', field: 'budget' });
            return;
        }
        this.setFinderError(null);
        if (!this.aiReady()) {
            if (typeof app !== 'undefined') app.qmStartWith(course.value === 'other' ? '' : course.value, n);
            return;
        }
        const label = course.options[course.selectedIndex].textContent.trim();
        advisor.ask(tr('hero.finder-question', { course: label, amount: this.formatBudget(n) }), 'chip');
    },

    initFinder: function() {
        const form = document.getElementById('hero-finder');
        const course = document.getElementById('hero-course');
        const budget = document.getElementById('hero-budget');
        if (!form || !course || !budget) return;
        form.addEventListener('submit', (e) => { e.preventDefault(); this.submitFinder(); });
        course.addEventListener('change', () => {
            // "Lain-lain": the course is not on the list, so ask in words.
            if (course.value === 'other' && this.aiReady()) {
                course.value = '';
                this.setEntry('ask', true);
                return;
            }
            if (course.getAttribute('aria-invalid')) this.setFinderError(null);
            if (course.value) this.tellMascot({ kind: 'course', hasBudget: this.budgetOk(this.budgetValue()) });
        });
        // Digits only, with thousands commas; at most 5 digits (RM10,000).
        budget.addEventListener('input', () => {
            const digits = budget.value.replace(/[^0-9]/g, '').replace(/^0+/, '').slice(0, 5);
            budget.value = digits ? this.formatBudget(parseInt(digits, 10)) : '';
            if (budget.getAttribute('aria-invalid')) this.setFinderError(null);
        });
        budget.addEventListener('change', () => {
            const n = this.budgetValue();
            if (this.budgetOk(n)) this.tellMascot({ kind: 'budget', amount: this.formatBudget(n) });
        });
        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-act="hero-entry"]');
            if (btn) this.setEntry(btn.getAttribute('data-arg'), true);
        });
    },

    init: function() {
        try { if (localStorage.getItem(this.SHARED_KEY) === '1') this.hideInvite(); } catch (_) { /* keep it */ }
        document.addEventListener('click', (e) => {
            if (e.target.closest('#hero-invite') && typeof advisor !== 'undefined') advisor.track('hero_review_click');
        });
        document.addEventListener('submit', (e) => {
            if (e.target.getAttribute('data-act') !== 'hero-ask') return;
            e.preventDefault();
            const input = document.getElementById('hero-input');
            const text = input ? input.value.trim() : '';
            // An empty submit says what to write (design critique: the button
            // looked broken) and keeps the box focused. The box keeps focus
            // after sending, and advisor.ask clears it only once the question
            // is accepted (not while an answer is still coming).
            if (!text) { this.setEmpty(true); if (input) input.focus(); return; }
            this.setEmpty(false);
            advisor.ask(text, 'hero');
        });
        // Phones hide the bottom bar while the box has focus (styles.css,
        // is-typing). It comes back a moment after the box loses focus: a tap
        // on a chip right above the box moves focus on press, and the bar
        // coming back at once would shift the chip away before the release.
        document.addEventListener('focusin', (e) => {
            if (e.target.id !== 'hero-input') return;
            clearTimeout(this._typingTimer);
            document.body.classList.add('is-typing');
        });
        document.addEventListener('focusout', (e) => {
            if (e.target.id !== 'hero-input') return;
            clearTimeout(this._typingTimer);
            this._typingTimer = setTimeout(() => document.body.classList.remove('is-typing'), this.TYPING_LINGER_MS);
        });
        // Typing clears the empty-box message and grows the box.
        document.addEventListener('input', (e) => { if (e.target.id === 'hero-input') { this.setEmpty(false); this.fit(); } });
        // Enter sends (not mid-IME composition); Shift+Enter is a new line.
        document.addEventListener('keydown', (e) => {
            if (e.target.id !== 'hero-input' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
            e.preventDefault();
            const form = document.getElementById('hero-ask');
            if (form) form.requestSubmit();
        });
        // "Mula semula" is the student's own action: arm the motion before the
        // advisor's click handler resets the conversation (capture phase).
        document.addEventListener('click', (e) => { if (e.target.closest('[data-act="ai-new"]')) this._armed = Date.now(); }, true);
        // A live question clears the box: fit it back to one line.
        document.addEventListener('siswaspec:asking', () => { this._armed = Date.now(); setTimeout(() => this.fit(), 0); });

        document.addEventListener('click', (e) => {
            const el = e.target.closest('[data-act]');
            const act = el ? el.getAttribute('data-act') : null;
            // Skip link: focus the main content without touching the hash,
            // which the router reads as a page.
            if (act === 'skip') {
                e.preventDefault();
                const main = document.getElementById('main-content');
                if (main) main.focus();
                return;
            }
            if (act === 'hero-chip') {
                advisor.ask(el.getAttribute('data-prompt') || el.textContent, 'chip');
            }
            if (act === 'nav-group') { this.setGroup(el.getAttribute('aria-expanded') !== 'true'); return; }
            // Choosing a page, or clicking anywhere outside, closes the menu.
            if (!e.target.closest('#nav-komuniti') || (act === 'tab' && el.closest('#nav-komuniti'))) this.setGroup(false);
        });

        // The chip row's right-edge fade says "more this way"; drop it at the end.
        const chips = document.querySelector('.hero-chips');
        if (chips) {
            const edge = () => chips.classList.toggle('at-end', chips.scrollLeft + chips.clientWidth >= chips.scrollWidth - 2);
            chips.addEventListener('scroll', edge, { passive: true });
            // Also when the row first appears (it starts hidden until the advisor is on).
            new ResizeObserver(edge).observe(chips);
            edge();
        }

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            const toggle = document.getElementById('nav-komuniti-toggle');
            if (toggle && toggle.getAttribute('aria-expanded') === 'true') {
                this.setGroup(false);
                toggle.focus();
            }
        });

        this.initFinder();
        this.initMotion();
        this.initWave();
        this.initRoll();
        this.watchShortlist();
        this.syncCompact(); // on load: no motion
        this.fit();
    },

    // The hero box glows slowly while it waits for a question (motion round,
    // A3): empty, unfocused and on screen. Typing or focus stops it; leaving
    // the screen or the tab pauses it.
    initMotion: function() {
        const box = document.getElementById('hero-ask');
        const input = document.getElementById('hero-input');
        if (!box || !input || typeof Motion === 'undefined' || box.classList.contains('hidden')) return;
        box.classList.add('beam', 'motion-anim');
        const idle = () => box.classList.toggle('is-idle', !input.value && document.activeElement !== input);
        box.addEventListener('focusin', idle);
        box.addEventListener('focusout', () => setTimeout(idle, 0));
        input.addEventListener('input', idle);
        idle();
        Motion.onVisible(box, (visible) => box.classList.toggle('is-paused', !visible));
    },

    // "kursus anda." ripples once (styles.css "Headline wave"), about 3 s after
    // opening and only once the page and its fonts have loaded, so it never
    // runs while the layout settles or the font swaps. Reduced motion: never.
    initWave: function() {
        const accent = document.querySelector('#hero .hero-accent');
        if (!accent || !accent.querySelector('.wave-letter')) return;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const loaded = document.readyState === 'complete' ? Promise.resolve()
            : new Promise((resolve) => window.addEventListener('load', resolve, { once: true }));
        const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
        Promise.all([loaded, fonts]).then(() => {
            setTimeout(() => accent.classList.add('is-waving'), Math.max(0, 3000 - performance.now()));
        });
    },

    setGroup: function(open) {
        const toggle = document.getElementById('nav-komuniti-toggle');
        if (!toggle) return;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        document.getElementById('nav-komuniti').classList.toggle('open', open);
    }
};

document.addEventListener('DOMContentLoaded', () => hero.init());
