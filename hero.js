/*
 * Homepage hero and Komuniti nav menu (spec: docs/specs/ui-ux-redesign.md,
 * Phase 2).
 *
 * - The hero prompt and its example chips hand their text to the chat panel
 *   through advisor.ask(); there is no second chat implementation.
 * - The floating chat button hides while the hero prompt is on screen, so the
 *   homepage never shows two ways into the same chat at once.
 * - The Komuniti menu is a disclosure: click/Enter/Space toggles it, Escape
 *   and an outside click close it.
 */
const hero = {
    init: function() {
        document.addEventListener('submit', (e) => {
            if (e.target.getAttribute('data-act') !== 'hero-ask') return;
            e.preventDefault();
            const input = document.getElementById('hero-input');
            const text = input ? input.value.trim() : '';
            // An empty submit focuses the box instead of opening an empty chat.
            if (!text) { if (input) input.focus(); return; }
            input.value = '';
            advisor.track('hero_prompt');
            advisor.ask(text, input);
        });

        document.addEventListener('click', (e) => {
            const el = e.target.closest('[data-act]');
            const act = el ? el.getAttribute('data-act') : null;
            if (act === 'hero-chip') {
                advisor.track('hero_prompt');
                advisor.ask(el.getAttribute('data-prompt') || el.textContent, el);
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

        this.watchHero();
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
        Motion.rotatePlaceholder(input, this.EXAMPLES);
    },

    setGroup: function(open) {
        const toggle = document.getElementById('nav-komuniti-toggle');
        if (!toggle) return;
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        document.getElementById('nav-komuniti').classList.toggle('open', open);
    },

    // A hidden view has no box, so leaving the Dashboard reads as "not
    // intersecting" and the button comes back on every other tab.
    watchHero: function() {
        const target = document.getElementById('hero-ask');
        if (!target || !('IntersectionObserver' in window)) return;
        new IntersectionObserver((entries) => {
            const visible = entries.some(en => en.isIntersecting);
            document.body.classList.toggle('hero-in-view', visible);
        }).observe(target);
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
