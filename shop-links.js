/* A partner shop's own website and social accounts (docs/specs/shop-links.md):
   what a box takes, the form a link is kept in, and the line students see. For
   the card, the shop's page and admin. A link is kept as
     website    the whole address, https, without a query
     facebook   what comes after facebook.com/
     others     the account name
   The API (rakan_rules.py) refuses any other form: change both together. */
window.ShopLinks = (function () {
    'use strict';

    const KINDS = ['website', 'facebook', 'instagram', 'threads', 'tiktok'];
    const APPS = { facebook: 'Facebook', instagram: 'Instagram', threads: 'Threads', tiktok: 'TikTok' };
    const WORDS = {
        ms: {
            website: 'Laman web', http: 'Alamat mesti bermula dengan https://', address: 'Taip alamat penuh, contohnya kedaicontoh.com.my',
            market: 'Pautan Shopee dan Lazada tidak diterima di sini.', box: (n) => `Ini pautan ${n}. Letak di kotak ${n}.`,
            account: (n) => `Taip nama akaun ${n}, contohnya @kedaicontoh, atau tampal pautan ke halaman itu.`,
            site: (s) => `Laman web ${s}, dibuka dalam tab baharu`, app: (n, s) => `${n} ${s}, dibuka dalam tab baharu`
        },
        en: {
            website: 'Website', http: 'The address must start with https://', address: 'Type the full address, for example kedaicontoh.com.my',
            market: 'Shopee and Lazada links are not accepted here.', box: (n) => `This is ${n === 'Instagram' ? 'an' : 'a'} ${n} link. Put it in the ${n} box.`,
            account: (n) => `Type the ${n} account name, for example @kedaicontoh, or paste a link to that page.`,
            site: (s) => `Website of ${s}, opens in a new tab`, app: (n, s) => `${s} on ${n}, opens in a new tab`
        }
    };
    const names = (lang) => ({ website: WORDS[lang].website, ...APPS });

    // Icon shapes: Simple Icons (CC0), drawn here so no other site is contacted
    // until a tap. The globe is ours, in lines.
    const GLOBE = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.600 2.600 3.900 5.600 3.900 9s-1.300 6.400-3.900 9c-2.600-2.600-3.900-5.600-3.900-9S9.400 5.600 12 3z';
    const SHAPES = {
        facebook: 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z',
        instagram: 'M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077',
        threads: 'M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z',
        tiktok: 'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z'
    };
    function shape(kind) {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
        const how = kind === 'website' ? { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : { fill: 'currentColor' };
        for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', ...how })) svg.setAttribute(k, v);
        path.setAttribute('d', SHAPES[kind] || GLOBE);
        svg.append(path);
        return svg;
    }

    const HOSTS = { facebook: /(^|\.)(facebook|fb)\.com$/, instagram: /(^|\.)instagram\.com$/, threads: /(^|\.)threads\.(com|net)$/, tiktok: /(^|\.)tiktok\.com$/ };
    const MARKET = /(^|\.)(shopee|lazada|shp)\./;
    const WEBSITE = /^https:\/\/([a-z\d-]+\.)+[a-z][a-z\d-]+(\/[\w.~!$&'()*+,;=:@%/-]*)?$/;
    const FACEBOOK = /^([\w%][\w.%-]*|profile\.php\?id=\d+|(share|p)\/[\w.%-]{2,}|(people|pages)\/[\w.%-]+\/\d+)$/;
    const ACCOUNT = /^[\w.]{1,50}$/;
    const LONGEST = 208;
    const kept = (kind, v) => v.length <= LONGEST && (kind === 'facebook' ? FACEBOOK : ACCOUNT).test(v);
    // The first part of an address that is a post or a page of the app itself.
    const NOT_A_SHOP = /^(p|reel|reels|stories|explore|watch|groups|marketplace|events|share|people|pages|pg|profile\.php|login)$/i;

    const url = (text) => { try { return new URL(/^[a-z][a-z\d+.-]*:(?!\d)/i.test(text) ? text : 'https://' + text); } catch (e) { return null; } };

    // The account in a link to one of the apps, or ''.
    function account(kind, u) {
        const [first = '', second, third] = u.pathname.split('/').filter(Boolean);
        if (kind === 'facebook') {
            if (first === 'profile.php') return 'profile.php?id=' + u.searchParams.get('id');
            if (first === 'pg') return second || '';
            if (first === 'p') return second ? 'p/' + second : '';
            if (first === 'share') return second && !third ? 'share/' + second : ''; // with a third part it is a post
            if (/^(people|pages)$/.test(first)) return [first, second, third].join('/');
        }
        return NOT_A_SHOP.test(first) || /^(vt|vm)\./.test(u.hostname) ? '' : first.replace(/^@/, '');
    }

    // What a shop typed, tidied: { value }, null for an empty box, or { wrong }:
    // the sentence to show.
    function read(kind, typed, lang) {
        const text = typed.trim(), w = WORDS[lang], name = names(lang);
        if (!text) return { value: null };
        const u = url(text), host = u ? u.hostname : '';
        const app = Object.keys(HOSTS).find((k) => HOSTS[k].test(host));
        if (app && app !== kind) return { wrong: w.box(name[app]) };
        if (MARKET.test(host)) return { wrong: w.market };
        if (kind === 'website') {
            if (u && u.protocol === 'http:') return { wrong: w.http };
            const value = u && !u.username && !u.password && !u.port ? `${u.protocol}//${host}${u.pathname.replace(/\/+$/, '')}` : '';
            return value.length <= LONGEST && WEBSITE.test(value) ? { value } : { wrong: w.address };
        }
        // "kedaicontoh.com.my" is an address, "@kedai.my" a name.
        const value = app ? account(kind, u) : /^[^@].*\.(com|my|net)$/i.test(text) ? '' : text.replace(/^@/, '');
        return kept(kind, value) ? { value } : { wrong: w.account(name[kind]) };
    }

    const HOME = { facebook: 'https://www.facebook.com/', instagram: 'https://www.instagram.com/', threads: 'https://www.threads.com/@', tiktok: 'https://www.tiktok.com/@' };
    const href = (kind, v) => (kind === 'website' ? v : HOME[kind] + v);
    // As people read it: no https, no www.
    const short = (kind, v) => (kind === 'website' ? v.replace(/^https:\/\/(www\.)?/, '') : kind === 'facebook' ? 'facebook.com/' + v : '@' + v);
    // In its box: with the www., so that reading it back gives the same link.
    const typed = (kind, v) => (kind === 'website' ? v.slice(8) : short(kind, v));
    const kinds = (links) => KINDS.filter((k) => links && links[k]);

    // The line on a card, or null when the shop has no links. tap(kind) hears of
    // every tap.
    function line(links, { lang, shop, tap }) {
        const has = kinds(links), w = WORDS[lang];
        if (!has.length) return null;
        const make = (kind) => {
            const site = kind === 'website', says = short(kind, links[kind]);
            const a = document.createElement('a');
            Object.assign(a, { href: href(kind, links[kind]), target: '_blank', rel: 'noopener noreferrer nofollow', className: site ? 'sl-web' : 'sl-app' });
            a.append(shape(kind));
            if (site) a.append(Object.assign(document.createElement('span'), { textContent: says }));
            else a.title = `${APPS[kind]}: ${says}`;
            a.setAttribute('aria-label', site ? `${says}. ${w.site(shop)}` : w.app(APPS[kind], shop));
            if (tap) a.addEventListener('click', () => tap(kind));
            return a;
        };
        const node = Object.assign(document.createElement('div'), { className: 'sl' });
        if (links.website) node.append(make('website'));
        const apps = has.filter((k) => k !== 'website');
        if (apps.length) {
            const group = Object.assign(document.createElement('span'), { className: 'sl-apps' });
            group.append(...apps.map(make));
            node.append(group);
        }
        return node;
    }

    return { KINDS, names, read, href, short, typed, kinds, shape, line };
})();
