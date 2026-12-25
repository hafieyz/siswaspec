/* Jadi Rakan (jadi-rakan.html): the language, the dark button and the small
   examples in the cards. Loaded right after the header and not deferred, so the
   language is settled before the page under it is drawn. Which language shows
   is decided in CSS from the two radio buttons; this sets the first one and
   remembers the choice. The mascot is src/page-mascot.ts. */
(function () {
    const KEY = 'siswaSpecs_lang'; // the same choice as BM | EN on the main site (i18n.js)
    const PAGE = {
        ms: { title: document.title, home: '/', dark: 'Mod gelap' },
        en: { title: 'Become a SiswaSpecs partner | For computer shops', home: '/en/', dark: 'Dark mode' }
    };
    const root = document.documentElement;
    const radios = { ms: document.getElementById('lang-ms'), en: document.getElementById('lang-en') };
    const dark = document.querySelector('.theme-toggle');
    const now = () => (radios.en.checked ? 'en' : 'ms');

    // Storage can be off (private windows): the page then only forgets.
    function remembered() {
        try { return localStorage.getItem(KEY); } catch (e) { return null; }
    }
    function tell() {
        const page = PAGE[now()];
        root.lang = now();
        document.title = page.title;
        document.querySelector('.logo').setAttribute('href', page.home);
        dark.setAttribute('aria-label', page.dark);
    }
    // A link to one language wins over what was chosen before.
    const hash = location.hash.slice(1);
    const asked = ['english', 'apply', 'terms'].includes(hash) ? 'en' : ['mohon', 'syarat'].includes(hash) ? 'ms' : remembered();
    radios[asked === 'en' ? 'en' : 'ms'].checked = true;
    tell();
    Object.values(radios).forEach((r) => r.addEventListener('change', () => {
        try { localStorage.setItem(KEY, now()); } catch (e) { /* forgotten on reload */ }
        tell();
        if (window.RakanForm) window.RakanForm.carry(now());
    }));

    if (window.SiswaTheme) {
        const show = () => dark.setAttribute('aria-pressed', String(window.SiswaTheme.current() === 'dark'));
        dark.hidden = false;
        dark.addEventListener('click', () => { window.SiswaTheme.toggle(); show(); });
        document.addEventListener('siswatheme:change', show);
        show();
    }

    // Cards wait below the screen only when something will bring them in.
    const reveals = 'IntersectionObserver' in window;
    if (reveals) root.classList.add('rj-live');

    document.addEventListener('DOMContentLoaded', () => {
        const again = (node, name) => { node.classList.remove(name); void node.offsetWidth; node.classList.add(name); };
        document.querySelectorAll('.rj-main > section').forEach((page) => {
            page.querySelectorAll('.rj-tap').forEach((tap) => tap.addEventListener('click', () => {
                const row = page.querySelector(`[data-row="${tap.dataset.tap}"]`);
                const count = row.querySelector('dd');
                const n = Math.min(99, Number(count.textContent) + 1);
                count.textContent = n;
                row.querySelector('progress').value = n;
                page.querySelector('.rj-said').textContent = tap.dataset.said.replace('{n}', n);
                again(tap, 'is-on');
                again(row, 'is-hit');
            }));
            const pal = page.querySelector('.rj-pal');
            const says = pal.querySelector('.rj-say');
            const lines = JSON.parse(pal.dataset.lines);
            let at = 0;
            pal.addEventListener('click', () => {
                at = (at + 1) % lines.length;
                says.textContent = lines[at];
                again(says, 'is-new');
                again(pal, 'is-hop');
            });
        });
        if (!reveals) return;
        // The tall top margin counts cards above the screen as seen, so a jump
        // to the form leaves nothing hidden behind it.
        const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
            if (!e.isIntersecting) return;
            e.target.classList.add('is-in');
            seen.unobserve(e.target);
        }), { rootMargin: '100000px 0px -8% 0px' });
        document.querySelectorAll('.rj-cell').forEach((card) => seen.observe(card));
    });
})();
