/*
 * Homepage hero and Komuniti nav menu (spec: docs/specs/ui-ux-redesign.md,
 * Phase 2).
 *
 * - The hero prompt and its example chips hand their text to advisor.ask();
 *   the answer appears under the box (Dashboard AI spec). The box is the only
 *   input there is.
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
        // Typing clears the empty-box message.
        document.addEventListener('input', (e) => { if (e.target.id === 'hero-input') this.setEmpty(false); });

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
    },

    // Example questions that cycle in the empty hero box (motion round, A4).
    EXAMPLES: [
        'Cth: Senibina, bajet RM3500',
        'Cth: Kejuruteraan, bajet RM3000',
        'Cth: Sains Komputer, bawah RM2500',
        'Cth: Perakaunan, laptop ringan',
        'Cth: Multimedia, edit video, RM4500',
        'Cth: Perubatan, bajet RM2000'
    ],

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
        // Examples rotate only while there is no conversation; with one, the
        // box reads "Tanya susulan…" (advisor.renderLog).
        const talking = typeof advisor !== 'undefined' && advisor.state.items.some(it => it.kind === 'user');
        if (!talking) this._rotator = Motion.rotatePlaceholder(input, this.EXAMPLES);
    },

    setGroup: function(open) {
        const toggle = document.getElementById('nav-komuniti-toggle');
        if (!toggle) return;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        document.getElementById('nav-komuniti').classList.toggle('open', open);
    }
};

document.addEventListener('DOMContentLoaded', () => hero.init());

// The live 3D laptop only runs at desktop width (hero3d.js checks again, with
// motion and WebGL), so phones never download it (mobile round, PR 4).
// Decided once at load, like hero3d.js itself.
if (window.matchMedia && (matchMedia('(min-width: 900px)').matches || new URLSearchParams(location.search).has('hero-snapshot'))) {
    const s = document.createElement('script');
    s.type = 'module';
    s.src = 'hero3d.js';
    document.head.appendChild(s);
}
