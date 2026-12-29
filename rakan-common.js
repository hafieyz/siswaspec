/* Rules the partner shop's page (rakan-shop.js) and the admin page
   (admin-rakan.js) share: the week form behind opening hours, and Malaysian
   phone numbers. No page access. Tests: scripts/admin-rakan.test.mjs. */
(function () {
    'use strict';
    const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

    // "Mo-Sa 10:00-19:00; Su off" as seven days, Monday first.
    function week(raw) {
        const days = DAYS.map(() => ({ open: false, from: '10:00', to: '19:00' }));
        for (const piece of String(raw || '').split('; ')) {
            const m = /^(\S+) (\d\d:\d\d)-(\d\d:\d\d)$/.exec(piece);
            if (!m) continue;
            for (const part of m[1].split(',')) {
                const [first, last = first] = part.split('-').map((code) => DAYS.indexOf(code));
                if (first < 0 || last < 0) continue; // PH: the form has no holidays
                for (let i = first; ; i = (i + 1) % 7) {
                    days[i] = { open: true, from: m[2], to: m[3] };
                    if (i === last) break;
                }
            }
        }
        return days;
    }

    function hoursFrom(days) {
        if (!days.some((day) => day.open)) return null;
        const said = days.map((day) => (day.open ? `${day.from}-${day.to}` : 'off'));
        const out = [];
        for (let i = 0; i < 7;) {
            let end = i;
            while (end < 6 && said[end + 1] === said[i]) end++;
            out.push(`${DAYS[i]}${end > i ? '-' + DAYS[end] : ''} ${said[i]}`);
            i = end + 1;
        }
        return out.join('; ');
    }

    // 60123456789 as 012-345 6789.
    function phone(number) {
        const n = '0' + String(number || '').replace(/^60/, '');
        const code = n.startsWith('01') ? 3 : n.startsWith('08') ? 3 : 2;
        const rest = n.slice(code);
        return `${n.slice(0, code)}-${rest.slice(0, -4)} ${rest.slice(-4)}`;
    }
    const phoneOk = (value) => /^60(1\d{8,9}|[3-9]\d{7,8})$/.test(value.replace(/[\s()+.-]/g, '').replace(/^0/, '60'));

    // The login link. The code sits after the #, which browsers never send to
    // a server. ".k" ends it, because WhatsApp leaves a last "-" or "_" out of
    // a link.
    const loginLink = (code) => `https://siswaspecs.com/rakan#${code}.k`;
    const codeFrom = (hash) => (/^#([\w-]{20,100})(?:\.k)?$/.exec(hash) || [])[1] || null;

    // Today in Malaysia, as 2026-12-24.
    const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());

    const digits = (value) => value.replace(/\D/g, '').replace(/^0/, '60'); // as the API keeps them
    // A sentence in parts, every second one a phone number: those never break at the hyphen.
    const apart = (text) => text.split(/(0\d+-\d+ \d{4})/);

    window.RakanCommon = { DAYS, week, hoursFrom, phone, phoneOk, digits, apart, loginLink, codeFrom, today };
})();
