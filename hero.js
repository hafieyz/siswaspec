/*
 * Homepage hero and Komuniti nav menu (spec: docs/specs/hero-redesign.md).
 *
 * - The Ask box and its Example chips hand their text to advisor.ask(); the
 *   Answer appears under the box. The box is the only input there is.
 * - The Ask box is a textarea that grows to 3 lines. Enter sends, Shift+Enter
 *   starts a new line.
 * - Compact hero: once there is a question, the Headline, chips and Floaters
 *   go and the Ask box stays on top of the Answer. "Mula semula" brings the
 *   full hero back. After a live question the Floaters first gather into the
 *   box (the hero-floaters island), so the switch waits for that.
 * - Advisor down: the Headline stays and "Cuba Quick Match" replaces the box.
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

    MAX_LINES: 3,
    GATHER_MS: 650, // matches the Floaters' gather in the hero-floaters island

    // Grow the Ask box with its text, up to MAX_LINES; past that it scrolls.
    fit: function() {
        const input = document.getElementById('hero-input');
        if (!input || input.tagName !== 'TEXTAREA') return;
        const cs = getComputedStyle(input);
        const line = parseFloat(cs.lineHeight) || 24;
        const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        input.style.height = 'auto';
        const max = line * this.MAX_LINES + pad;
        input.style.height = Math.min(input.scrollHeight, max) + 'px';
        input.style.overflowY = input.scrollHeight > max + 1 ? 'auto' : 'hidden';
    },

    // Compact once the conversation has a question. advisor.renderLog calls
    // this after every change; a returning visitor gets it on load, at once.
    syncCompact: function() {
        const el = document.getElementById('hero');
        if (!el) return;
        const want = typeof advisor !== 'undefined' && advisor.enabled()
            && advisor.state.items.some(it => it.kind === 'user');
        clearTimeout(this._compactTimer);
        const wait = want && !el.classList.contains('is-compact') ? (this._gatherUntil || 0) - Date.now() : 0;
        if (wait > 0) { this._compactTimer = setTimeout(() => this.setCompact(true), wait); return; }
        this.setCompact(want);
    },

    setCompact: function(on) {
        const el = document.getElementById('hero');
        if (!el || el.classList.contains('is-compact') === on) return;
        el.classList.toggle('is-compact', on);
        document.dispatchEvent(new CustomEvent('siswaspec:hero-mode', { detail: { compact: on } }));
    },

    // The advisor is off or down before any question: show Quick Match.
    setDown: function(on) {
        const el = document.getElementById('hero');
        if (el) el.classList.toggle('is-ai-down', on);
        const fb = document.querySelector('.hero-fallback');
        if (fb) fb.classList.toggle('hidden', !on);
    },

    init: function() {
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
        // Typing clears the empty-box message and grows the box.
        document.addEventListener('input', (e) => { if (e.target.id === 'hero-input') { this.setEmpty(false); this.fit(); } });
        // Enter sends (not mid-IME composition); Shift+Enter is a new line.
        document.addEventListener('keydown', (e) => {
            if (e.target.id !== 'hero-input' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
            e.preventDefault();
            const form = document.getElementById('hero-ask');
            if (form) form.requestSubmit();
        });
        // A live question: the Floaters gather first (not with reduced motion,
        // and only when they are there to see), then the hero goes Compact.
        document.addEventListener('siswaspec:asking', () => {
            const fl = document.querySelector('.hero-floaters');
            const shown = fl && fl.dataset.islandState === 'mounted' && fl.getBoundingClientRect().height > 0;
            const reduced = typeof Motion !== 'undefined' && Motion.reduced();
            this._gatherUntil = shown && !reduced ? Date.now() + this.GATHER_MS : 0;
            setTimeout(() => this.fit(), 0); // the box was just cleared
        });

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

        this.initMotion();
        this.syncCompact();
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

    setGroup: function(open) {
        const toggle = document.getElementById('nav-komuniti-toggle');
        if (!toggle) return;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        document.getElementById('nav-komuniti').classList.toggle('open', open);
    }
};

document.addEventListener('DOMContentLoaded', () => hero.init());
