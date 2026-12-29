/* Kedai berdekatan: what app.js shows about a shop, worked out from the raw
   shop list. Pure functions, no page access. Tests: scripts/shop-info.test.mjs. */
(function () {
    const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const WORDS = {
        ms: {
            days: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'],
            every: 'Setiap hari', to: 'hingga', and: 'dan', closed: 'Tutup', holidays: 'cuti umum',
            around: 'Sekitar', or: 'atau', ways: { visit: 'datang ke tempat pelajar', campus: 'jumpa di kampus', post: 'terima laptop melalui pos' },
            now: ['Buka sekarang', 'tutup'], shut: ['Tutup sekarang', 'buka'], tomorrow: 'esok',
            nowNoShop: ['Ada servis sekarang', 'hingga'], shutNoShop: ['Tiada servis sekarang', 'mula'],
            part: (h) => (h < 12 ? 'pagi' : h === 12 ? 'tengah hari' : h < 19 ? 'petang' : 'malam')
        },
        en: {
            days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
            every: 'Every day', to: 'to', and: 'and', closed: 'Closed', holidays: 'public holidays',
            around: 'Around', or: 'or', ways: { visit: 'comes to you', campus: 'meets on campus', post: 'takes laptops by post' },
            now: ['Open now', 'closes'], shut: ['Closed now', 'opens'], tomorrow: 'tomorrow',
            nowNoShop: ['Available now', 'until'], shutNoShop: ['Not available now', 'back'],
            part: (h) => (h < 12 ? 'am' : 'pm')
        }
    };
    const CODE = '(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)';
    const RULE = new RegExp(`^(${CODE}(?:[-,]${CODE})*) (?:(off)|(\\d\\d):(\\d\\d)-(\\d\\d):(\\d\\d))$`);

    const join = (list, and) => (list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' ' + and + ' ' + list[list.length - 1]);

    const dayWords = (codes, w) => {
        if (codes === 'Mo-Su') return w.every;
        const names = codes.split(',').map((part) => part.split('-')
            .map((c) => (c === 'PH' ? w.holidays : w.days[DAYS.indexOf(c)])).join(' ' + w.to + ' '));
        return join(names, w.and);
    };

    const clock = (at, w) => { const h = Math.floor(at / 60); return `${(h + 11) % 12 + 1}:${String(at % 60).padStart(2, '0')} ${w.part(h)}`; };

    // OpenStreetMap's "Mo-Fr 09:00-18:00; Su off" as [{ codes, from, to }], in
    // minutes, with from null for "off". Anyone can edit it, so a value we
    // cannot fully read, one that closes before it opens, or one that is never
    // open gives null and the page says nothing about hours.
    const rules = (raw) => {
        const out = [];
        for (const piece of String(raw || '').split(';').map((x) => x.trim())) {
            const m = RULE.exec(piece);
            if (!m) return null;
            if (m[2]) { out.push({ codes: m[1], from: null }); continue; }
            const [h1, m1, h2, m2] = m.slice(3).map(Number);
            const from = h1 * 60 + m1, to = h2 * 60 + m2;
            if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59 || to <= from) return null;
            out.push({ codes: m[1], from, to });
        }
        return out.some((r) => r.from !== null) ? out : null;
    };

    const hoursText = (raw, lang) => {
        const w = WORDS[lang === 'en' ? 'en' : 'ms'];
        const all = rules(raw);
        if (!all) return '';
        const open = all.filter((r) => r.from !== null).map((r) => `${dayWords(r.codes, w)}, ${clock(r.from, w)} ${w.to} ${clock(r.to, w)}`);
        const closed = all.filter((r) => r.from === null).map((r) => dayWords(r.codes, w));
        if (closed.length) open.push(`${w.closed} ${join(closed, w.and)}`);
        return open.length === 1 ? open[0] : open.join('. ') + '.';
    };

    // "Mo-Fr" covers Wednesday, "We-Mo" does not cover Tuesday. Days are 0 to 6
    // from Monday. Public holidays (PH) are not known here.
    const covers = (codes, day) => codes.split(',').some((part) => {
        const [a, b = a] = part.split('-').map((c) => DAYS.indexOf(c));
        return a >= 0 && b >= 0 && (a <= b ? day >= a && day <= b : day >= a || day <= b);
    });

    // Open or closed at `when` in Malaysian time, and what comes next:
    // { open, lead: 'Buka sekarang', rest: 'tutup 9:30 malam' }. null when the
    // hours cannot be read (docs/specs/partner-card.md).
    const nowText = (raw, lang, when, noShop) => {
        const w = WORDS[lang === 'en' ? 'en' : 'ms'];
        const all = rules(raw);
        if (!all) return null;
        const t = new Date(when + 8 * 3600000);
        const today = (t.getUTCDay() + 6) % 7, at = t.getUTCHours() * 60 + t.getUTCMinutes();
        const spans = (day) => {
            const on = all.filter((r) => covers(r.codes, day));
            return on.some((r) => r.from === null) ? [] : on.sort((a, b) => a.from - b.from);
        };
        const here = spans(today).find((r) => at >= r.from && at < r.to);
        if (here) {
            const [lead, verb] = noShop ? w.nowNoShop : w.now;
            return { open: true, lead, rest: `${verb} ${clock(here.to, w)}` };
        }
        const [lead, verb] = noShop ? w.shutNoShop : w.shut;
        for (let n = 0; n < 8; n += 1) {
            const next = spans((today + n) % 7).find((r) => n || r.from > at);
            if (next) return { open: false, lead, rest: [verb, n === 1 ? w.tomorrow : n ? w.days[(today + n) % 7] : '', clock(next.from, w)].filter(Boolean).join(' ') };
        }
        return null;
    };

    const telHref = (phone) => {
        const n = String(phone || '').replace(/[\s()-]/g, '');
        return /^\+?\d{8,13}$/.test(n) ? 'tel:' + n : null;
    };

    // Only the shop's position: Google Maps asks the visitor for theirs.
    const directionsUrl = (s) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`;

    const place = (s) => Array.from(new Set([s.city, s.state].filter(Boolean))).join(', ');

    // Spelled as in data/shops.json, so the state filter finds every shop.
    const STATES = ['Johor', 'Kedah', 'Kelantan', 'Kuala Lumpur', 'Labuan', 'Melaka', 'Negeri Sembilan', 'Pahang', 'Perak', 'Perlis',
        'Pulau Pinang', 'Putrajaya', 'Sabah', 'Sarawak', 'Selangor', 'Terengganu'];

    // A partner's place is one line, "Padang Serai, Kedah". state is '' when
    // the line does not end in one; "Kuala Lumpur" alone is both.
    const splitPlace = (text) => {
        const parts = String(text || '').split(',').map((x) => x.trim()).filter(Boolean);
        const state = STATES.find((s) => s.toLowerCase() === (parts[parts.length - 1] || '').toLowerCase()) || '';
        if (state && parts.length > 1) parts.pop();
        return { area: parts.join(', '), state };
    };
    // An area that already ends in a state gets the chosen one instead.
    const joinPlace = (area, state) => place({ city: splitPlace(area).area, state });

    // A partner without premises (docs/specs/shops-without-premises.md): the
    // area it works in, never an address, and how it takes a laptop.
    const around = (area, lang) => `${WORDS[lang === 'en' ? 'en' : 'ms'].around} ${area}`;
    const waysText = (ways, lang) => {
        const w = WORDS[lang === 'en' ? 'en' : 'ms'];
        const text = join(Object.keys(w.ways).filter((k) => ways.includes(k)).map((k) => w.ways[k]), w.or);
        return text.charAt(0).toUpperCase() + text.slice(1);
    };

    window.ShopInfo = { hoursText, nowText, telHref, directionsUrl, place, STATES, splitPlace, joinPlace, around, waysText };
})();
