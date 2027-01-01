/* Laptop aid, "Bantuan Laptop" at #/bantuan (docs/specs/laptop-aid.md): the map
   of home states and the aid that is open, opens soon or has closed. The page
   and its files are loaded when it is opened (app.openAid).

   - Whether aid is open comes from its dates and the day in Malaysia.
   - Names and notes came from OpenBot and from other sites: always text here,
     never HTML.
   - The home state stays in this browser: it is never in a request. */
(() => {
    'use strict';

    const WORDS = {
        ms: {
            from: 'Negeri asal anda', hint: 'Bukan negeri kampus', every: 'Semua negeri', key: { open: 'Dibuka', soon: 'Akan dibuka', shut: 'Tutup atau belum jumpa' },
            open: 'Sedang dibuka', soon: 'Akan dibuka', shut: 'Sudah tutup', shutNote: 'Banyak bantuan dibuka semula setiap tahun.',
            none: 'Tiada yang sedang dibuka untuk pilihan ini.', noneHere: 'Kami belum jumpa bantuan laptop untuk pelajar IPT di {s}. Bantuan ini untuk pelajar dari semua negeri.',
            noneAtAll: 'Kami belum jumpa bantuan laptop untuk pelajar IPT di {s}.',
            all: 'Seluruh Malaysia', uni: 'Pelajar {u} sahaja',
            closes: 'Tutup {d}', closesToday: 'Tutup hari ini', closesTomorrow: 'Tutup esok', noEnd: 'Tarikh tutup belum diumumkan',
            opens: 'Dibuka {d}', opensIn: 'Dibuka dalam {n} hari', opensTomorrow: 'Dibuka esok', left: '{n} hari lagi', today: 'Hari ini', tomorrow: 'Esok',
            last: 'Kali terakhir dibuka {a} hingga {b}', closed: 'Tutup {d}',
            gives: { laptop: 'Laptop', voucher: 'Baucar', money: 'Wang untuk laptop' }, givesWorth: { laptop: 'Laptop bernilai {a}', voucher: 'Baucar {a}', money: '{a} untuk laptop' },
            who: {
                native: 'Anak negeri {s}', b40: 'Keluarga B40', b40m40: 'Keluarga B40 atau M40', muslim: 'Pelajar Islam', year1: 'Tahun pertama',
                left3: 'Baki sekurang-kurangnya 3 semester', degree: 'Diploma atau ijazah', once: 'Belum pernah terima laptop daripada kerajaan'
            },
            apply: 'Mohon di laman rasmi', see: 'Lihat laman rasmi', bad: 'Pautan sedang disemak', link: 'Laman rasmi', newTab: ' (tab baharu)',
            share: 'Kongsi', shareName: 'Kongsi {n} di WhatsApp', checked: 'Disemak {d}', stale: 'Sahkan tarikh di laman rasmi. Kali terakhir kami semak: {d}.',
            wrong: 'Maklumat salah?', thanks: 'Terima kasih, kami akan semak', notSent: 'Tak dapat dihantar. Cuba lagi',
            say: 'Anda dari negeri mana? {n} bantuan sedang dibuka.', sayOne: 'Anda dari negeri mana? 1 bantuan sedang dibuka.', sayZero: 'Anda dari negeri mana? Belum ada yang dibuka sekarang.',
            sayOpen: '{s} ada {n} bantuan sekarang.', sayLeft: 'Tinggal {n} hari!', sayToday: 'Hari terakhir!', sayTomorrow: 'Esok hari terakhir!',
            saySoon: 'Bantuan {s} dibuka dalam {n} hari.', saySoonTomorrow: 'Bantuan {s} dibuka esok.', sayShut: 'Bantuan {s} sudah tutup. Kali terakhir dibuka {m}.',
            sayNone: 'Belum jumpa bantuan di {s}. Cuba bantuan seluruh Malaysia.', sayNothing: 'Belum jumpa bantuan di {s}. Cuba lagi nanti.',
            state: { open: 'sedang dibuka', soon: 'akan dibuka', shut: 'sudah tutup', none: 'belum jumpa bantuan' },
            wa: '{n} ({p}): {g}. {c}.', waApply: 'Mohon di laman rasmi: {u}', waSee: 'Laman rasmi: {u}', waMore: 'Lagi bantuan laptop: https://siswaspecs.com/#/bantuan'
        },
        en: {
            from: 'Your home state', hint: 'Not where your campus is', every: 'All states', key: { open: 'Open', soon: 'Opening soon', shut: 'Closed or none found' },
            open: 'Open now', soon: 'Opening soon', shut: 'Closed', shutNote: 'Many of these open again every year.',
            none: 'Nothing is open for this choice right now.', noneHere: "We haven't found laptop aid for students in {s} yet. These are for students from every state.",
            noneAtAll: "We haven't found laptop aid for students in {s} yet.",
            all: 'All of Malaysia', uni: '{u} students only',
            closes: 'Closes {d}', closesToday: 'Closes today', closesTomorrow: 'Closes tomorrow', noEnd: 'Closing date not announced',
            opens: 'Opens {d}', opensIn: 'Opens in {n} days', opensTomorrow: 'Opens tomorrow', left: '{n} days left', today: 'Today', tomorrow: 'Tomorrow',
            last: 'Last open {a} to {b}', closed: 'Closed {d}',
            gives: { laptop: 'A laptop', voucher: 'Voucher', money: 'Money for a laptop' }, givesWorth: { laptop: 'A laptop worth {a}', voucher: 'Voucher {a}', money: '{a} for a laptop' },
            who: {
                native: 'From {s}', b40: 'B40 family', b40m40: 'B40 or M40 family', muslim: 'Muslim students', year1: 'First year',
                left3: 'At least 3 semesters left', degree: 'Diploma or degree', once: 'Never had a laptop from the government'
            },
            apply: 'Apply on official page', see: 'See the official page', bad: 'We are checking this link', link: 'Official page', newTab: ' (new tab)',
            share: 'Share', shareName: 'Share {n} on WhatsApp', checked: 'Checked {d}', stale: 'Confirm the dates on the official page. We last checked on {d}.',
            wrong: 'Something wrong?', thanks: 'Thank you, we will check', notSent: "Couldn't send. Try again",
            say: 'Where are you from? {n} are open now.', sayOne: 'Where are you from? 1 is open now.', sayZero: 'Where are you from? Nothing is open right now.',
            sayOpen: '{n} open now in {s}.', sayLeft: '{n} days left!', sayToday: 'Last day!', sayTomorrow: 'Last day is tomorrow!',
            saySoon: 'Aid in {s} opens in {n} days.', saySoonTomorrow: 'Aid in {s} opens tomorrow.', sayShut: 'Aid in {s} has closed. It was last open in {m}.',
            sayNone: 'None found in {s} yet. Try the ones for all of Malaysia.', sayNothing: 'None found in {s} yet. Try again later.',
            state: { open: 'open now', soon: 'opening soon', shut: 'closed', none: 'no aid found yet' },
            wa: '{n} ({p}): {g}. {c}.', waApply: 'Apply on the official page: {u}', waSee: 'Official page: {u}', waMore: 'More laptop aid: https://siswaspecs.com/en/#/bantuan'
        }
    };
    const WEEK = 7; // days: from here the map counts down
    const STALE = 14; // days since somebody last looked at the official page
    const FRESH = 10 * 60 * 1000; // ms before the page asks for the list again
    const KEY = 'siswaSpecs_homeState';

    const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (hole, name) => vars[name]);
    const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(now);
    const isState = (name) => Object.hasOwn(window.AidShapes, name);

    // The answer of the API, without anything this page cannot show safely.
    const isDay = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v));
    const isText = (v) => typeof v === 'string' && v.trim() !== '';
    function isPage(v) {
        try { return new URL(v).protocol === 'https:'; } catch { return false; }
    }
    const usable = (list) => (Array.isArray(list) ? list : []).filter((a) => a && /^aid-[0-9a-f]{12}$/.test(a.id) &&
        (a.place === 'all' || (a.place === 'uni' ? isText(a.uni) : isText(a.place) && isState(a.place))) &&
        isText(a.name?.ms) && isText(a.giver) && Object.hasOwn(WORDS.ms.gives, a.gives) && Array.isArray(a.who) && isPage(a.url) && isDay(a.checked) &&
        (a.opens || a.closes) && [a.opens, a.closes].every((d) => d === null || isDay(d)));

    // Everything the page says about the list, on one day and in one language.
    function facts(list, { lang, day = today() }) {
        const w = WORDS[lang], locale = lang === 'en' ? 'en-MY' : 'ms-MY';
        const t = (key, vars) => fill(w[key], vars);
        const write = (shape) => { const f = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...shape }); return (d) => f.format(new Date(d)); };
        const long = write({ day: 'numeric', month: 'long', year: 'numeric' }), short = write({ day: 'numeric', month: 'short' }), month = write({ month: 'long', year: 'numeric' });
        const days = (d) => Math.round((Date.parse(d) - Date.parse(day)) / 86400000);
        const state = (a) => (a.closes && days(a.closes) < 0 ? 'shut' : a.opens && days(a.opens) > 0 ? 'soon' : 'open');
        const words = (pair) => pair?.[lang] || pair?.ms || '';
        const where = (a) => (a.place === 'all' ? w.all : a.place === 'uni' ? t('uni', { u: a.uni }) : a.place);
        const gives = (a) => (a.amount ? fill(w.givesWorth[a.gives], { a: 'RM' + Number(a.amount).toLocaleString('en-MY') }) : w.gives[a.gives]);
        const who = (a) => a.who.filter((k) => Object.hasOwn(w.who, k)).map((k) => fill(w.who[k], { s: a.place }));

        const end = (a) => {
            const n = a.closes && days(a.closes);
            return !a.closes ? w.noEnd : n === 0 ? w.closesToday : n === 1 ? w.closesTomorrow : t('closes', { d: long(a.closes) });
        };
        const left = (a) => {
            const s = state(a);
            if (s === 'soon') return days(a.opens) === 1 ? w.opensTomorrow : t('opensIn', { n: days(a.opens) });
            return s === 'open' && a.closes && days(a.closes) > 1 ? t('left', { n: days(a.closes) }) : '';
        };
        const last = (a) => (a.opens ? t('last', { a: long(a.opens), b: long(a.closes) }) : t('closed', { d: long(a.closes) }));
        // How far along, from 0 to 1. Without both days there is nothing to draw.
        const passed = (a) => {
            if (!a.opens || !a.closes) return null;
            const all = days(a.closes) - days(a.opens);
            return all ? Math.min(1, -days(a.opens) / all) : 1;
        };

        // Within one group: what ends, opens or ended nearest to today.
        const near = (a) => (state(a) === 'open' ? (a.closes ? days(a.closes) : Infinity) : state(a) === 'soon' ? days(a.opens) : -days(a.closes));
        const sorted = (some) => [...some].sort((a, b) => (near(a) === near(b) ? 0 : near(a) - near(b)));
        const inPlace = (name, s) => sorted(list.filter((a) => a.place === name && state(a) === s));
        const best = (name) => ['open', 'soon', 'shut'].find((s) => inPlace(name, s).length) || 'none';
        function parts(home) {
            const wide = (a) => a.place === 'all' || a.place === 'uni';
            const of = (s) => (home ? [...inPlace(home, s), ...sorted(list.filter((a) => wide(a) && state(a) === s))] : sorted(list.filter((a) => state(a) === s)));
            return { open: of('open'), soon: of('soon'), shut: of('shut') };
        }
        function soonest(name) {
            const a = inPlace(name, 'open')[0], n = a?.closes ? days(a.closes) : Infinity;
            return n > WEEK ? '' : n === 0 ? w.today : n === 1 ? w.tomorrow : t('left', { n });
        }

        function say(home) {
            if (!home) {
                const n = list.filter((a) => state(a) === 'open').length;
                return n > 1 ? t('say', { n }) : n ? w.sayOne : w.sayZero;
            }
            const s = best(home), here = inPlace(home, s), a = here[0];
            if (s === 'open') {
                const n = a.closes ? days(a.closes) : null, hurry = n === null ? '' : n === 0 ? w.sayToday : n === 1 ? w.sayTomorrow : t('sayLeft', { n });
                return [t('sayOpen', { s: home, n: here.length }), hurry].filter(Boolean).join(' ');
            }
            if (s === 'soon') return days(a.opens) === 1 ? t('saySoonTomorrow', { s: home }) : t('saySoon', { s: home, n: days(a.opens) });
            if (s === 'shut') return t('sayShut', { s: home, m: month(a.opens || a.closes) });
            return t(parts(home).open.length ? 'sayNone' : 'sayNothing', { s: home });
        }

        // For WhatsApp: read later than it is sent, so always the date itself.
        function share(a) {
            const s = state(a), c = s === 'soon' ? t('opens', { d: long(a.opens) }) : a.closes ? t('closes', { d: long(a.closes) }) : w.noEnd;
            return [t('wa', { n: words(a.name), p: where(a), g: gives(a), c }), a.linkBad ? '' : t(s === 'open' ? 'waApply' : 'waSee', { u: a.url }), w.waMore].filter(Boolean).join('\n');
        }
        return {
            w, t, long, short, words, where, gives, who, state, end, left, last, passed, parts, best, soonest, say, share,
            stale: (a) => state(a) === 'open' && days(a.checked) < -STALE,
            tell: (name) => `${name}, ${w.state[best(name)]}`
        };
    }

    // --- the page ---
    const OUT = 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5', TICK = 'M5 12.5l4.500 4.500L19 7.500', WARN = 'M12 3 2 20h20zM12 10v4m0 3h.01';
    const WA = 'M12 2a10 10 0 0 0-8.600 15.100L2 22l5-1.300A10 10 0 1 0 12 2zm0 18.200c-1.500 0-3-.4-4.300-1.200l-.3-.2-3 .8.8-2.900-.2-.3A8.200 8.200 0 1 1 12 20.200zm4.500-6.100c-.2-.1-1.500-.7-1.700-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-1.500-.7-2.400-1.300-3.400-3-.3-.4.2-.4.7-1.300.1-.2 0-.3 0-.4l-.8-1.900c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.8.9-1 1.600-1 2.300.1 1.500 1 2.900 1.200 3.100.1.2 2 3.200 5 4.400 1.900.8 2.600.9 3.500.7.6-.1 1.700-.7 2-1.400.2-.7.2-1.200.1-1.300z';
    const MOOD = { open: 'talk', soon: 'look', shut: 'think', none: 'search' }; // mascot.js

    // body: the place for the map and the list. pal: the mascot (app.emptyPal).
    function start(body, pal) {
        const { lang } = window.I18n, WORD = WORDS[lang];
        const el = (...args) => app.el(...args);
        let raw = '', list = null, got = 0, asked = null, f = null, drawn = '', map = null, home = remembered();
        const tapped = new Set(), thanked = new Set(); // on this page view

        const icon = (d, solid) => {
            const box = el('span', { class: 'aid-i', 'aria-hidden': 'true' });
            box.innerHTML = `<svg viewBox="0 0 24 24" fill="${solid ? 'currentColor' : 'none'}" stroke="${solid ? 'none' : 'currentColor'}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
            return box;
        };

        // --- the home state: in this browser only ---
        function remembered() {
            try { const name = localStorage.getItem(KEY); return name && isState(name) ? name : ''; } catch { return ''; }
        }
        function choose(name) {
            home = name;
            try { if (name) localStorage.setItem(KEY, name); else localStorage.removeItem(KEY); } catch { /* not remembered, that is all */ }
            draw();
        }

        // --- what we count: a total for each aid and button, nothing about the visitor ---
        function tap(a, kind) {
            const key = `${a.id}/tap/${kind}`;
            if (tapped.has(key) || !navigator.sendBeacon) return;
            tapped.add(key);
            try { navigator.sendBeacon(`${API_BASE}/api/aid/${key}`); } catch { /* the link still opens */ }
        }
        function report(a, button) {
            if (button.getAttribute('aria-disabled')) return;
            button.setAttribute('aria-disabled', 'true');
            app.apiFetch(`/api/aid/${a.id}/report`, { method: 'POST' }).catch(() => ({ ok: false })).then(({ ok }) => {
                if (ok) thanked.add(a.id); else button.removeAttribute('aria-disabled');
                button.textContent = ok ? WORD.thanks : WORD.notSent;
            });
        }

        // --- the list ---
        function official(a, cls, label, more) {
            const go = el('a', { class: cls, href: a.url, target: '_blank', rel: 'noopener' }, [el('span', { text: label }), icon(OUT), el('span', { class: 'sr-only', text: more + WORD.newTab })]);
            go.addEventListener('click', () => tap(a, 'page'));
            return go;
        }
        function card(a, i) {
            const s = f.state(a), name = f.words(a.name), who = f.who(a), note = f.words(a.note), left = f.left(a), passed = f.passed(a), stale = f.stale(a);
            const share = el('a', { class: 'btn-secondary aid-share', href: 'https://wa.me/?text=' + encodeURIComponent(f.share(a)), target: '_blank', rel: 'noopener', 'aria-label': f.t('shareName', { n: name }) }, [icon(WA, true), el('span', { text: WORD.share })]);
            share.addEventListener('click', () => tap(a, 'whatsapp'));
            const wrong = el('button', { type: 'button', class: 'aid-wrong', 'aria-disabled': thanked.has(a.id) ? 'true' : null, text: thanked.has(a.id) ? WORD.thanks : WORD.wrong });
            wrong.addEventListener('click', () => report(a, wrong));
            const near = s === 'open' && left && left === f.soonest(a.place);
            return el('article', { class: 'aid', style: `--i:${i}` }, [
                el('p', { class: 'aid-top' }, [window.AidIcon(a.place), el('b', { text: f.where(a) }), left ? el('span', { class: near ? 'aid-left is-near' : 'aid-left', text: left }) : null]),
                el('div', { class: 'aid-main' }, [el('h3', { text: name }), el('p', { class: 'aid-from', text: a.giver }), el('p', { class: 'aid-gives', text: f.gives(a) })]),
                who.length ? el('ul', { class: 'aid-who' }, who.map((text) => el('li', {}, [icon(TICK), el('span', { text })]))) : null,
                note ? el('p', { class: 'aid-note', text: note }) : null,
                el('div', { class: 'aid-time' }, [
                    s === 'open' && passed !== null ? el('div', { class: 'aid-bar', 'aria-hidden': 'true', style: `--p:${Math.max(0.04, passed)}` }, el('i')) : null,
                    el('p', { text: s === 'soon' ? `${f.t('opens', { d: f.long(a.opens) })}. ${f.end(a)}` : f.end(a) })
                ]),
                stale ? el('p', { class: 'aid-old' }, [icon(WARN), el('span', { text: f.t('stale', { d: f.long(a.checked) }) })]) : null,
                el('div', { class: 'aid-acts' }, [
                    a.linkBad ? el('button', { type: 'button', class: 'btn-secondary aid-go', disabled: true, text: WORD.bad }) : official(a, 'btn-secondary aid-go', s === 'open' ? WORD.apply : WORD.see, ''),
                    share
                ]),
                el('p', { class: 'aid-foot' }, [
                    a.linkBad ? null : el('span', { text: new URL(a.url).hostname.replace(/^www\./, '') }),
                    stale ? null : el('span', { text: f.t('checked', { d: f.short(a.checked) }) }),
                    el('span', { class: 'aid-tell', role: 'status' }, wrong)
                ])
            ]);
        }
        const row = (a) => el('li', {}, [
            el('div', {}, [el('b', { text: f.words(a.name) }), el('span', { text: `${f.where(a)}, ${a.giver}` })]),
            el('span', { class: 'aid-last', text: f.last(a) }),
            a.linkBad ? el('span', { text: WORD.bad }) : official(a, 'aid-link', WORD.link, ', ' + f.words(a.name))
        ]);

        // --- the page ---
        const every = el('button', { type: 'button', id: 'aid-every', text: WORD.every, hidden: true });
        every.addEventListener('click', () => {
            const was = home;
            choose('');
            box.querySelector(`button[data-s="${was}"]`).focus({ preventScroll: true });
        });
        pal.prepend(el('p', { class: 'empty-pal-say', role: 'status' }));
        const box = el('div', { id: 'aid-map', role: 'group', 'aria-labelledby': 'aid-from' }, pal);
        const where = el('div', { class: 'aid-where' }, [
            el('div', { class: 'aid-where-top' }, [el('p', {}, [el('b', { id: 'aid-from', text: WORD.from }), el('small', { text: WORD.hint })]), every]),
            box,
            el('p', { class: 'aid-key' }, ['open', 'soon', 'shut'].map((s) => el('span', { class: 'is-' + s }, [el('i'), el('span', { text: WORD.key[s] })])))
        ]);
        const all = el('div', { id: 'aid-list', class: 'aid-list' });

        function draw() {
            f = facts(list, { lang });
            drawn = today();
            if (!where.isConnected) body.replaceChildren(where, all);
            map = map || window.AidMap.start({ box, pal, choose, stateOf: (name) => f.best(name), soonest: (name) => f.soonest(name), tell: (name) => f.tell(name) });
            every.hidden = !home;
            const best = home && f.best(home), { open, soon, shut } = f.parts(home);
            map.draw({ to: home, line: f.say(home), mood: home ? MOOD[best] : 'talk' });
            const section = (title, ...inside) => el('section', {}, [el('h2', { text: title }), ...inside]);
            const cards = (some) => el('div', { class: 'aid-grid' }, some.map(card));
            const nothing = best === 'none' ? el('p', { class: 'aid-sub', text: f.t(open.length ? 'noneHere' : 'noneAtAll', { s: home }) }) : null;
            all.replaceChildren(
                section(WORD.open, nothing, open.length ? cards(open) : nothing ? null : el('p', { class: 'aid-nil', text: WORD.none })),
                ...(soon.length ? [section(WORD.soon, cards(soon))] : []),
                ...(shut.length ? [section(WORD.shut, el('p', { class: 'aid-sub', text: WORD.shutNote }), el('ul', { class: 'aid-shut' }, shut.map(row)))] : [])
            );
        }

        async function load() {
            const { ok, body: answer } = await app.apiFetch('/api/aid');
            if (!ok || !Array.isArray(answer)) throw new Error('laptop aid: no list');
            got = Date.now();
            const now = JSON.stringify(answer);
            if (now === raw) return;
            raw = now;
            list = usable(answer);
            drawn = '';
        }
        // Each time the page is opened, or one comes back to it. Rejects when there is
        // nothing to show (app.openAid then says so); an older list stays.
        async function open() {
            if (list && drawn !== today()) draw();
            if (list && Date.now() - got < FRESH) return;
            asked = asked || load().finally(() => { asked = null; });
            await asked.catch((e) => { if (!list) throw e; });
            if (drawn !== today()) draw();
        }
        document.addEventListener('visibilitychange', () => { if (!document.hidden && list && body.offsetParent) open(); });
        return { open };
    }

    window.LaptopAid = { WORDS, today, usable, facts, start };
})();
