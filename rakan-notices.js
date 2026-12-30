/* The notices a partner shop gets (design: docs/specs/shop-bell.md): their
   words in Malay and English, and how one looks. The bell (rakan-bell.js) and
   the preview in admin (admin-messages.js) both use it. The API sends a kind
   and its facts. Only a message from us brings its own text, and that goes on
   the page as text, never as HTML. */
(function () {
    'use strict';
    const PARTS = {
        ms: { photos: 'Foto', services: 'Harga servis', offer: 'Tawaran', name: 'Nama kedai', links: 'Laman web dan media sosial', business: 'Nama perniagaan' },
        en: { photos: 'Photos', services: 'Service prices', offer: 'Student offer', name: 'Shop name', links: 'Website and social media', business: 'Business name' }
    };
    // What a button opens. The first six are the ones our own messages can have.
    const GO = {
        closing: ['Pilih tarikh tutup', 'Choose closing dates'], hours: ['Ubah waktu buka', 'Change the opening hours'], photos: ['Tukar foto', 'Change photos'],
        services: ['Kemas kini harga', 'Update prices'], offer: ['Ubah tawaran', 'Change the offer'], certificate: ['Muat naik sijil', 'Upload the certificate'],
        name: ['Tukar nama', 'Change the name'], links: ['Ubah pautan', 'Change the links'], card: ['Lihat kad', 'See the card'], branches: ['Lihat cawangan', 'See the branches'], next: ['Sambung tempoh', 'Continue'], fix: ['Betulkan', 'Fix it']
    };
    const date = (iso, lang) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ms-MY', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
    const part = (key, c) => PARTS[c.lang][key === 'name' && c.goes ? 'business' : key];
    const parts = (keys, c) => new Intl.ListFormat(c.lang === 'en' ? 'en-GB' : 'ms-MY').format(keys.map((k, i) => (i ? part(k, c).toLowerCase() : part(k, c))));
    const area = (n) => window.ShopInfo.splitPlace(n.place).area; // a branch goes by its area
    const alone = (n) => !n.first && n.parts.length === 1;

    // [title, text] from the facts (n) and the page (c: lang, goes, reasons).
    const KINDS = {
        live: { tone: 'ok', shape: 'shop', go: 'card', ms: () => ['Kad anda kini dipaparkan', 'Pelajar boleh melihatnya di Kedai Berdekatan.'], en: () => ['Your card is live', 'Students can see it in Nearby Shops.'] },
        approved: { tone: 'ok', shape: 'tick', go: 'card', ms: (n, c) => ['Perubahan anda diluluskan', `${parts(n.parts, c)} yang baharu kini dipaparkan kepada pelajar.`], en: (n, c) => ['Your changes are approved', `${parts(n.parts, c)}: students now see the new version.`] },
        changed: { tone: 'plain', shape: 'pen', go: 'card', ms: () => ['Kami kemas kini kad anda', 'Semak kad anda. Hubungi kami di WhatsApp jika ada yang salah.'], en: () => ['We updated your card', 'Check your card. WhatsApp us if anything is wrong.'] },
        rejected: {
            tone: 'no', shape: 'no', go: (n) => (alone(n) ? n.parts[0] : 'fix'),
            ms: (n, c) => [n.first ? 'Halaman anda belum diluluskan' : `${alone(n) ? part(n.parts[0], c) : 'Perubahan'} belum diluluskan`, `“${n.reason}” Betulkan, kemudian hantar semula.`],
            en: (n, c) => [n.first ? 'Your page is not approved yet' : `${alone(n) ? part(n.parts[0], c) : 'Changes'} not approved yet`, `“${n.reason}” Fix it, then send it again.`]
        },
        // A branch (docs/specs/shop-branches.md). branchEdited: what we did to it.
        branch: { tone: 'ok', shape: 'pin', go: 'branches', ms: (n) => [`Cawangan ${area(n)} kini dipaparkan`, 'Pelajar berdekatan nampak cawangan itu dahulu.'], en: (n) => [`The ${area(n)} branch is live`, 'Students nearby see that branch first.'] },
        branchChanged: { tone: 'ok', shape: 'tick', go: 'branches', ms: (n) => [`Perubahan cawangan ${area(n)} diluluskan`, 'Butiran baharu kini dipaparkan kepada pelajar.'], en: (n) => [`Your ${area(n)} changes are approved`, 'Students now see the new details.'] },
        branchNo: {
            tone: 'no', shape: 'pin', go: 'branches', ms: (n) => [`${n.first ? 'Cawangan' : 'Perubahan cawangan'} ${area(n)} belum diluluskan`, `“${n.reason}” Betulkan, kemudian hantar semula.`],
            en: (n) => [n.first ? `The ${area(n)} branch is not approved yet` : `Your ${area(n)} changes are not approved yet`, `“${n.reason}” Fix it, then send it again.`]
        },
        branchEdited: {
            tone: 'plain', shape: 'pen', go: 'branches', ms: (n) => [`Kami ${{ added: 'tambah', changed: 'kemas kini', removed: 'buang' }[n.how]} cawangan ${area(n)}`, 'Semak senarai cawangan anda. Hubungi kami di WhatsApp jika ada yang salah.'],
            en: (n) => [`We ${n.how === 'changed' ? 'updated' : n.how} the ${area(n)} branch`, 'Check your list of branches. WhatsApp us if anything is wrong.']
        },
        hidden: { tone: 'no', shape: 'hide', ms: () => ['Kad anda tidak dipaparkan sekarang', 'Pelajar tidak nampak kad anda buat masa ini. Tanya kami di WhatsApp.'], en: () => ['Your card is not showing now', "Students can't see your card for now. Ask us on WhatsApp."] },
        address: { tone: 'ok', shape: 'pin', go: 'card', ms: (n) => [`${n.reach ? 'Kawasan servis' : 'Alamat'} baharu diluluskan`, n.value], en: (n) => [`New ${n.reach ? 'service area' : 'address'} approved`, n.value] },
        addressNo: {
            tone: 'no', shape: 'pin', ms: (n) => [`${n.reach ? 'Kawasan servis' : 'Alamat'} tidak ditukar`, `${n.reach ? 'Kawasan' : 'Alamat'} lama kekal pada kad anda. Tanya kami di WhatsApp.`],
            en: (n) => [`${n.reach ? 'Service area' : 'Address'} not changed`, `Your card keeps the old ${n.reach ? 'area' : 'address'}. Ask us on WhatsApp.`]
        },
        number: {
            tone: 'ok', shape: 'chat', ms: (n) => ['Nombor WhatsApp ditukar', `Log masuk dengan nombor baharu mulai sekarang.${n.card ? ' Kad anda juga guna nombor baharu.' : ''}`],
            en: (n) => ['WhatsApp number changed', `Log in with the new number from now on.${n.card ? ' Your card uses the new number too.' : ''}`]
        },
        numberNo: { tone: 'no', shape: 'chat', ms: () => ['Nombor WhatsApp tidak ditukar', 'Nombor lama kekal. Tanya kami di WhatsApp.'], en: () => ['WhatsApp number not changed', 'The old number stays. Ask us on WhatsApp.'] },
        continueNo: { tone: 'plain', shape: 'clock', ms: () => ['Permintaan sambung tempoh ditutup', 'Tanya kami di WhatsApp jika anda masih mahu teruskan.'], en: () => ['Request to continue closed', 'Ask us on WhatsApp if you still want to continue.'] },
        term: {
            tone: 'ok', shape: 'clock', ms: (n) => [n.earlier ? 'Tarikh akhir tempoh rakan ditukar' : 'Tempoh rakan disambung', `Kad anda dipaparkan sehingga ${date(n.on, 'ms')}.`],
            en: (n) => [n.earlier ? 'Partnership end date changed' : 'Partnership extended', `Your card stays up until ${date(n.on, 'en')}.`]
        },
        ending: { tone: 'warn', shape: 'clock', go: 'next', ms: (n) => ['Tempoh rakan tamat dalam 30 hari', `Hari terakhir ialah ${date(n.on, 'ms')}. Beritahu kami jika anda mahu teruskan.`], en: (n) => ['Partnership ends within 30 days', `The last day is ${date(n.on, 'en')}. Tell us if you want to continue.`] },
        cert: { tone: 'ok', shape: 'doc', ms: (n) => ['Sijil SSM diterima', n.on ? `Sah sehingga ${date(n.on, 'ms')}.` : 'Sijil anda tiada tarikh tamat.'], en: (n) => ['SSM certificate accepted', n.on ? `Valid until ${date(n.on, 'en')}.` : 'Your certificate has no end date.'] },
        certNo: { tone: 'no', shape: 'doc', go: 'certificate', ms: (n, c) => ['Sijil SSM belum diterima', why(n, c)], en: (n, c) => ['SSM certificate not accepted yet', why(n, c)] },
        certAsk: { tone: 'warn', shape: 'doc', go: 'certificate', ms: () => ['Hantar sijil SSM terkini', 'Kami perlu semak semula sijil anda. Kad anda kekal dipaparkan.'], en: () => ['Send your latest SSM certificate', 'We need to check it again. Your card stays up.'] },
        certSoon: { tone: 'warn', shape: 'doc', go: 'certificate', ms: (n) => ['Sijil SSM tamat dalam 30 hari', `Tarikh tamat ${date(n.on, 'ms')}. Muat naik sijil baharu apabila sudah diperbaharui.`], en: (n) => ['SSM certificate ends within 30 days', `It ends on ${date(n.on, 'en')}. Upload the new one once you have renewed it.`] },
        message: { tone: 'us', go: (n) => n.go, ms: (n) => [n.ms.title, n.ms.text], en: (n) => [(n.en || n.ms).title, (n.en || n.ms).text] }
    };
    const why = (n, c) => c.reasons[n.reason] || c.reasons.other; // the upload page's own words

    function words(n, c) {
        const kind = KINDS[n.kind];
        const [title, text] = kind[c.lang](n, c);
        const go = typeof kind.go === 'function' ? kind.go(n) : kind.go;
        return { title, text, go: GO[go] ? go : null };
    }

    const SHAPES = {
        tick: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', no: '<path d="M6 6l12 12M18 6L6 18"/>', pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
        shop: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>', hide: '<path d="M4 4l16 16M9.500 5.800A10 10 0 0 1 12 5.500c6.400 0 10 6.500 10 6.500a18 18 0 0 1-3 3.600M6 7.500A17 17 0 0 0 2 12s3.600 6.500 10 6.500a10 10 0 0 0 4-.800"/>',
        pin: '<path d="M12 21s-7-6.200-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11z"/><circle cx="12" cy="10" r="2.500"/>', chat: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h4"/>', next: '<path d="M9 6l6 6-6 6"/>'
    };
    function make(tag, cls, ...children) {
        const node = document.createElement(tag);
        node.className = cls;
        node.append(...children.filter((c) => c != null && c !== false));
        return node;
    }
    function icon(shape) { // none: a message from us, with the mascot
        const node = make('span', 'nt-icon');
        node.setAttribute('aria-hidden', 'true');
        if (shape) node.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SHAPES[shape]}</svg>`;
        else node.append(Object.assign(new Image(), { src: '/assets/brand/siswa-mascot-still.webp', alt: '' }));
        return node;
    }

    const HOUR = 3600000, DAY = 24 * HOUR;
    const night = (t) => Math.floor((t + 8 * HOUR) / DAY); // days in Malaysia
    function ago(at, lang, now = Date.now()) {
        const en = lang === 'en', then = Date.parse(at), mins = Math.floor((now - then) / 60000);
        if (mins < 1) return en ? 'Just now' : 'Baru sahaja';
        if (mins < 60) return en ? `${mins} min ago` : `${mins} minit lalu`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return en ? `${hours} ${hours === 1 ? 'hour' : 'hours'} ago` : `${hours} jam lalu`;
        const days = night(now) - night(then);
        if (days === 1) return en ? 'Yesterday' : 'Semalam';
        if (days < 7) return en ? `${days} days ago` : `${days} hari lalu`;
        return new Intl.DateTimeFormat(en ? 'en-GB' : 'ms-MY', { day: 'numeric', month: 'short', timeZone: 'Asia/Kuala_Lumpur' }).format(then);
    }

    // One notice. c.open is called with what its button opens, if c.can says
    // that this shop can open it now. Without c.open it is only a picture.
    function row(n, c) {
        const { tone, shape } = KINDS[n.kind];
        const { title, text, go } = words(n, c);
        const en = c.lang === 'en';
        const to = go && (!c.can || c.can(go)) ? go : null;
        const name = make('strong', '', title), body = make('span', 'nt-body', text);
        if (n.kind === 'message') name.lang = body.lang = en && n.en ? 'en' : 'ms';
        const lines = make('span', 'nt-text', !n.seen && make('span', 'sr-only', en ? 'New. ' : 'Baharu. '),
            n.kind === 'message' && make('span', 'nt-from', en ? 'From SiswaSpecs' : 'Daripada SiswaSpecs'), name, body,
            make('span', 'nt-foot', to && make('span', 'nt-go', GO[to][en ? 1 : 0], icon('next')), make('span', 'nt-when', ago(n.at, c.lang))));
        const node = make(to && c.open ? 'button' : 'div', `nt is-${tone}${n.seen ? '' : ' is-new'}`, icon(shape), lines, !n.seen && make('i', 'nt-dot'));
        if (to && c.open) { node.type = 'button'; node.addEventListener('click', () => c.open(to)); }
        return node;
    }
    window.RakanNotices = { KINDS, GO, words, ago, row };
})();
