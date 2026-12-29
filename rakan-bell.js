/* The bell beside Menu on a partner shop's own page (design:
   docs/specs/shop-bell.md): what happened since the shop was last here.
   rakan-shop.js places it and opens what a notice leads to; the words of a
   notice are in rakan-notices.js. Without an answer from the API there is no
   bell, and nothing else on the page waits for it. */
(function () {
    'use strict';
    const EVERY = 120000; // between two looks, while the page is in view
    const WORDS = {
        ms: { title: 'Notis', some: (n) => `Notis, ${n} baharu`, fresh: 'Baharu', older: 'Sebelum ini', empty: 'Belum ada notis', emptyText: 'Kami beritahu anda di sini apabila perubahan disemak atau ada tarikh penting.', kept: 'Notis disimpan selama 90 hari.', came: 'Ada notis baharu.' },
        en: { title: 'Notices', some: (n) => `Notices, ${n} new`, fresh: 'New', older: 'Earlier', empty: 'No notices yet', emptyText: 'We tell you here when your changes are checked or a date is near.', kept: 'Notices are kept for 90 days.', came: 'You have a new notice.' }
    };
    const BELL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="rb-swing"><path d="M12 3.200v1.300M6.200 10.300a5.800 5.800 0 0 1 11.600 0c0 4.700 1.900 6.200 1.900 6.200H4.300s1.900-1.500 1.900-6.200z"/><path class="rb-clap" d="M10 19.800a2.200 2.200 0 0 0 4 0"/></g></svg>';

    // kit: the page's own parts (h, call, menu), what it knows now (lang(),
    // me(), reasons()), can(to, me) and open(to, me).
    window.RakanBell = ({ h, call, menu, lang, me, reasons, can, open }) => {
        const count = h('span', { cls: 'rb-count', 'aria-hidden': 'true', hidden: true });
        const bell = h('button', { type: 'button', cls: 'rb-bell', 'aria-expanded': 'false', 'aria-controls': 'rb-panel' });
        bell.innerHTML = BELL;
        bell.append(count);
        const panel = h('section', { id: 'rb-panel', cls: 'rb-panel', hidden: true, tabindex: '0' });
        const said = h('p', { cls: 'sr-only', role: 'status' });
        const holder = h('div', { cls: 'rb', hidden: true }, bell, panel, said);
        menu.before(holder);

        // One visit: from logging in to logging out. An answer that comes after
        // its visit is dropped, so a shop never sees another one's list.
        const visit = () => ({ list: null, met: new Set(), read: new Set(), news: [], now: null, looks: 0, busy: false, over: false });
        let on = null;    // the visit, or null when nobody is logged in
        let up = false;   // the page has its menu on screen
        let timer;
        const w = () => WORDS[lang()];
        const isOpen = () => !panel.hidden;
        // The shop as it was when the last notice came, if the page is older.
        const now = () => (on.now && on.now.page === me() ? on.now.shop : me());

        async function look() {
            clearTimeout(timer);
            if (!on || on.over || document.hidden) return;
            timer = setTimeout(look, EVERY);
            const mine = on;
            if (mine.busy) return;
            mine.busy = true;
            try {
                const next = (await call('notices')).notices.filter((n) => window.RakanNotices.KINDS[n.kind]);
                const came = next.filter((n) => !n.seen && !mine.met.has(n.id));
                if (came.length && mine.looks > 0 && mine === on) {
                    const page = me();
                    const shop = await call('me').catch(() => null);
                    if (shop) mine.now = { page, shop };
                }
                if (mine === on) take(next, came);
            } catch (e) {
                if (e.status === 401) mine.over = true; // the page says so itself when the shop does something
                else if (!('status' in e)) throw e;     // a mistake of ours
            } finally {
                mine.busy = false;
                mine.looks++;
            }
        }
        function take(next, came) {
            const lost = next.filter((n) => !n.seen && on.read.has(n.id)); // opened here, but the API did not hear it
            const changed = !on.list || String(next.map((n) => n.id)) !== String(on.list.map((n) => n.id));
            on.list = next;
            for (const n of came) on.met.add(n.id);
            if (isOpen() && came.length) on.news = [...came.map((n) => n.id), ...on.news];
            mark(isOpen() ? [...lost, ...came] : lost);
            place();
            if (isOpen() && changed) fill();
            if (!came.length) return;
            if (isOpen()) said.textContent = w().came;
            else { if (on.looks) said.textContent = w().some(unread()); ring(); }
        }
        const unread = () => on.list.filter((n) => !n.seen).length;
        function mark(some) {
            if (!some.length) return;
            for (const n of some) { n.seen = true; on.read.add(n.id); }
            call('notices/seen', { ids: some.map((n) => n.id) }).catch(() => {}); // told again at the next look
        }

        function place() {
            holder.hidden = !(up && on && on.list);
            if (holder.hidden) return toggle(false);
            const n = unread();
            bell.setAttribute('aria-label', n ? w().some(n) : w().title);
            bell.title = w().title;
            count.hidden = !n;
            count.textContent = n > 9 ? '9+' : n;
        }
        function ring() {
            for (const [node, cls] of [[bell, 'is-ringing'], [count, 'is-in']]) {
                node.classList.remove(cls);
                node.getBoundingClientRect(); // so the same movement can play again
                node.classList.add(cls);
            }
        }
        function fill(first) {
            const on1 = document.activeElement, held = panel.contains(on1) && on1.closest('li');
            const kit = { lang: lang(), goes: !!me().reach, reasons: reasons(), can: (to) => can(to, now()), open: (to) => { toggle(false); open(to, now()); } };
            const news = on.list.filter((n) => on.news.includes(n.id)), old = on.list.filter((n) => !on.news.includes(n.id));
            const part = (title, some, i) => (some.length ? [h('h3', null, title), h('ul', null, some.map((n, k) => h('li', { 'data-id': String(n.id), style: `--i:${Math.min(i + k, 6)}` }, window.RakanNotices.row({ ...n, seen: old.includes(n) }, kit))))] : []);
            panel.setAttribute('aria-label', w().title);
            panel.replaceChildren(h('h2', null, w().title), ...(on.list.length
                ? [...part(w().fresh, news, 0), ...part(w().older, old, news.length), h('p', { cls: 'rb-kept' }, w().kept)]
                : [h('div', { cls: 'rb-none' }, h('span', { cls: 'rs-mascot', 'aria-hidden': 'true', 'data-pal': 'talk' }, h('img', { src: '/assets/brand/mascot-talk.webp', alt: '' }), h('canvas')), h('h3', null, w().empty), h('p', null, w().emptyText))]));
            panel.classList.toggle('is-first', !!first);
            if (held) (panel.querySelector(`li[data-id="${held.dataset.id}"] button`) || panel).focus({ preventScroll: true });
        }
        function toggle(show) {
            if (show === isOpen()) return;
            panel.hidden = !show;
            bell.setAttribute('aria-expanded', String(show));
            bell.classList.remove('is-ringing');
            said.textContent = '';
            if (!show) return;
            menu.open = false;
            const some = on.list.filter((n) => !n.seen);
            on.news = some.map((n) => n.id);
            mark(some);
            place();
            fill(true);
            panel.scrollTop = 0;
            if (!on.list.length && window.Mascot) window.Mascot.watch(panel.querySelector('.rs-mascot'));
        }

        bell.addEventListener('click', () => toggle(!isOpen()));
        menu.addEventListener('toggle', () => { if (menu.open) toggle(false); });
        document.addEventListener('click', (e) => { if (e.target.isConnected && !holder.contains(e.target)) toggle(false); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isOpen()) { toggle(false); bell.focus(); } });
        holder.addEventListener('focusout', (e) => { if (e.relatedTarget && !holder.contains(e.relatedTarget)) toggle(false); });
        document.addEventListener('visibilitychange', look);

        return {
            // Every page of the shop calls this. menuShown: false while a page loads.
            page(loggedIn, menuShown) {
                up = menuShown;
                if (!loggedIn) on = null;
                else if (!on) { on = visit(); look(); }
                place();
            },
            words() {
                if (!holder.hidden) place();
                if (isOpen()) fill();
            }
        };
    };
    // Where a notice leads on the shop's home: brought into view, outlined once.
    window.RakanBell.point = (node) => {
        if (!node) return;
        node.tabIndex = -1;
        node.focus({ preventScroll: true });
        node.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        node.classList.add('rb-point');
        setTimeout(() => node.classList.remove('rb-point'), 1800);
    };
})();
