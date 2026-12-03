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

        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape') return;
            const toggle = document.getElementById('nav-komuniti-toggle');
            if (toggle && toggle.getAttribute('aria-expanded') === 'true') {
                this.setGroup(false);
                toggle.focus();
            }
        });

        this.watchHero();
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
