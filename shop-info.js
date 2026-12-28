/* Kedai berdekatan: what app.js shows about a shop, worked out from the raw
   shop list. Pure functions, no page access. Tests: scripts/shop-info.test.mjs. */
(function () {
    const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
    const WORDS = {
        ms: {
            days: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'],
            every: 'Setiap hari', to: 'hingga', and: 'dan', closed: 'Tutup', holidays: 'cuti umum',
            around: 'Sekitar', or: 'atau', ways: { visit: 'datang ke tempat pelajar', campus: 'jumpa di kampus', post: 'terima laptop melalui pos' },
            part: (h) => (h < 12 ? 'pagi' : h === 12 ? 'tengah hari' : h < 19 ? 'petang' : 'malam')
        },
        en: {
            days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
            every: 'Every day', to: 'to', and: 'and', closed: 'Closed', holidays: 'public holidays',
            around: 'Around', or: 'or', ways: { visit: 'comes to you', campus: 'meets on campus', post: 'takes laptops by post' },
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

    const clock = (h, m, w) => `${(h + 11) % 12 + 1}:${m} ${w.part(h)}`;

    // OpenStreetMap's "Mo-Fr 09:00-18:00; Su off" in plain words. Anyone can
    // edit it, so a value we cannot fully read, or one that closes before it
    // opens, gives '' and the page says nothing about hours.
    const hoursText = (raw, lang) => {
        const w = WORDS[lang === 'en' ? 'en' : 'ms'];
        const open = [];
        const closed = [];
        for (const piece of String(raw || '').split(';').map((x) => x.trim())) {
            const m = RULE.exec(piece);
            if (!m) return '';
            if (m[2]) { closed.push(dayWords(m[1], w)); continue; }
            const [h1, m1, h2, m2] = m.slice(3).map(Number);
            if (h1 > 23 || h2 > 23 || m1 > 59 || m2 > 59 || h2 * 60 + m2 <= h1 * 60 + m1) return '';
            open.push(`${dayWords(m[1], w)}, ${clock(h1, m[4], w)} ${w.to} ${clock(h2, m[6], w)}`);
        }
        if (!open.length) return '';
        if (closed.length) open.push(`${w.closed} ${join(closed, w.and)}`);
        return open.length === 1 ? open[0] : open.join('. ') + '.';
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

    window.ShopInfo = { hoursText, telHref, directionsUrl, place, STATES, splitPlace, joinPlace, around, waysText };
})();
