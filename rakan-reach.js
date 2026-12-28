/* A shop without premises (docs/specs/shops-without-premises.md): the question
   that tells the two kinds apart, how it takes a laptop, and the campuses it
   goes to. Used by the Jadi Rakan form (rakan-form.js), a partner's own page
   (rakan-shop.js) and the admin (admin-rakan.js), each with its own classes:
   kit is "rf", "rs" or "rk". The API checks everything again. */
(function () {
    'use strict';
    const MOST = 5; // campuses, the same as the API
    const WAYS = ['visit', 'campus', 'post'];

    const WORDS = {
        ms: {
            ask: 'Ada kedai fizikal?', shop: ['Ada kedai', 'Pelajar boleh datang ke kedai.'], none: ['Tiada kedai fizikal', 'Servis di tempat pelajar, di kampus atau melalui pos.'],
            how: 'Cara anda beri servis', ways: { visit: 'Datang ke tempat pelajar', campus: 'Jumpa di kampus', post: 'Terima laptop melalui pos' },
            needWay: 'Pilih sekurang-kurangnya satu cara.', postOnly: 'Pos sahaja belum cukup. Pilih juga datang ke tempat pelajar atau jumpa di kampus.',
            campuses: 'Kampus yang anda boleh sampai', add: 'Tambah kampus', full: 'Sudah 5 kampus', hint: 'Pilih sehingga 5. Kad anda dipaparkan kepada pelajar di kampus ini.',
            loading: 'Memuatkan senarai kampus…', broken: 'Senarai tidak dapat dimuatkan', drop: (c) => `Buang ${c}`, added: (c) => `${c} ditambah.`, dropped: (c) => `${c} dibuang.`, needCampus: 'Pilih sekurang-kurangnya satu kampus.',
            missing: 'Kampus saya tiada dalam senarai', name: 'Nama kampus', nameHint: 'Kami simpan permohonan anda dalam senarai menunggu sehingga kampus itu ada di SiswaSpecs.', partnerHint: 'Kami beritahu anda apabila kampus itu ada di SiswaSpecs.', needName: 'Isi nama kampus.',
            mind: 'Jangan tulis alamat rumah di sini. Selepas permohonan diluluskan, kami semak alamat SSM pada sijil anda dan tidak menyimpannya.',
            partnerMind: 'Jangan tulis alamat rumah di sini. Kami semak alamat SSM pada sijil anda dan tidak menyimpannya.'
        },
        en: {
            ask: 'Do you have a physical shop?', shop: ['Yes, a shop', 'Students can come to the shop.'], none: ['No physical shop', "Service at the student's place, on campus or by post."],
            how: 'How you give your service', ways: { visit: "Go to the student's place", campus: 'Meet on campus', post: 'Receive laptops by post' },
            needWay: 'Choose at least one way.', postOnly: "Post alone is not enough. Also choose going to the student's place or meeting on campus.",
            campuses: 'Campuses you can reach', add: 'Add a campus', full: '5 campuses chosen', hint: 'Choose up to 5. Your card is shown to students at these campuses.',
            loading: 'Loading the campuses…', broken: "The list couldn't load", drop: (c) => `Remove ${c}`, added: (c) => `${c} added.`, dropped: (c) => `${c} removed.`, needCampus: 'Choose at least one campus.',
            missing: 'My campus is not on the list', name: 'Name of the campus', nameHint: 'We keep your application on the waiting list until that campus is on SiswaSpecs.', partnerHint: 'We tell you when that campus is on SiswaSpecs.', needName: 'Enter the name of the campus.',
            mind: 'Do not write a home address here. After your application is approved, we check the SSM address on your certificate and do not store it.',
            partnerMind: 'Do not write a home address here. We check the SSM address on your certificate and do not store it.'
        }
    };
    const OWNER = {
        ask: 'Does it have a physical shop?', shop: ['Yes, a shop', 'Students can go to it.'], how: 'How it gives its service',
        campuses: 'Campuses it can reach', hint: 'Up to 5. Its card is shown to students at these campuses.'
    };
    const words = (lang, owner) => (owner ? { ...WORDS.en, ...OWNER } : WORDS[lang]);

    const SHAPES = {
        lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
        close: '<path d="M6 6l12 12M18 6L6 18"/>'
    };
    function icon(shape) {
        const node = make('span', { className: 'rr-i' });
        node.setAttribute('aria-hidden', 'true');
        node.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SHAPES[shape]}</svg>`; // ours
        return node;
    }
    function make(tag, props, ...children) {
        const node = Object.assign(document.createElement(tag), props);
        node.append(...children.filter(Boolean));
        return node;
    }

    // The campuses students can choose, once per page.
    let list = null;
    function load() {
        list = list || fetch('/data/campuses.json').then((r) => r.json()).then((d) => d.campuses);
        return list.catch((e) => { list = null; throw e; });
    }

    // "Ada kedai fizikal?" value is "shop" or "none".
    function kind({ lang, kit, id, value = 'shop', owner, changed = () => {} }) {
        const w = words(lang, owner);
        const inputs = ['shop', 'none'].map((v) => make('input', { type: 'radio', name: id, value: v, checked: v === value }));
        const node = make('fieldset', { id, className: `rr-kind ${kit}-kind` }, make('legend', { textContent: w.ask }),
            make('div', { className: 'rr-two' }, ...inputs.map((input) => make('label', { className: 'rr-pick' }, input, make('b', { textContent: w[input.value][0] }), make('small', { textContent: w[input.value][1] })))));
        node.addEventListener('change', () => changed());
        return {
            node, inputs,
            get value() { return inputs.find((i) => i.checked).value; },
            copy(from) { inputs.forEach((i) => { i.checked = i.value === from.value; }); }
        };
    }

    function complainer(id, kit) {
        const error = make('p', { id: id + '-error', className: kit + '-error', hidden: true });
        return { error, complain(text) { error.textContent = text || ''; error.hidden = !text; } };
    }

    // How it takes a laptop. Post is only an extra. wrong(): what to say, or "".
    function ways({ lang, kit, id, value = [], owner, changed = () => {} }) {
        const w = words(lang, owner);
        const { error, complain } = complainer(id, kit);
        const inputs = WAYS.map((k) => make('input', { type: 'checkbox', value: k, checked: value.includes(k) }));
        const node = make('fieldset', { id, tabIndex: -1, className: 'rr-ways' }, make('legend', { textContent: w.how }),
            ...inputs.map((input) => make('label', { className: kit + '-tick' }, input, make('span', { textContent: w.ways[input.value] }))), error);
        node.setAttribute('aria-describedby', error.id);
        const self = {
            node, complain, input: inputs[0],
            get value() { return inputs.filter((i) => i.checked).map((i) => i.value); },
            wrong() { const v = self.value; return !v.length ? w.needWay : v.join() === 'post' ? w.postOnly : ''; },
            focus() { inputs[0].focus(); },
            copy(from) { const v = from.value; inputs.forEach((i) => { i.checked = v.includes(i.value); }); complain(''); }
        };
        node.addEventListener('change', () => { if (!error.hidden) complain(self.wrong()); changed(); });
        return self;
    }

    // Up to 5 campuses. known: the list, for a page that has it; otherwise
    // open() loads it. asks: a campus we do not have can be typed; partner: it
    // is a partner already, so nothing goes on a waiting list. value is
    // { campuses, other }.
    function campuses({ lang, kit, id, value = [], known = null, asks = false, partner = false, owner, changed = () => {} }) {
        const w = words(lang, owner);
        const { error, complain } = complainer(id, kit);
        let all = known;
        let broken = false;
        let picked = [...value];
        const select = make('select', { id });
        select.setAttribute('aria-describedby', `${id}-hint ${error.id}`);
        const tags = make('ul', { className: 'rr-camp' });
        const said = make('p', { className: 'sr-only' });
        said.setAttribute('role', 'status');
        const box = make('div', { className: `${kit}-field rr-campuses` }, make('label', { htmlFor: id, textContent: w.campuses }), select, make('small', { id: id + '-hint', textContent: w.hint }), tags);
        const miss = make('input', { type: 'checkbox', id: id + '-missing' });
        const name = make('input', { type: 'text', id: id + '-name', maxLength: 80, autocomplete: 'off' });
        name.setAttribute('aria-describedby', `${id}-name-hint ${error.id}`);
        const typed = make('div', { className: `${kit}-field rr-in` }, make('label', { htmlFor: name.id, textContent: w.name }), name, make('small', { id: id + '-name-hint', textContent: partner ? w.partnerHint : w.nameHint }));
        const node = make('div', { className: 'rr-where' }, box, asks && make('label', { className: kit + '-tick' }, miss, make('span', { textContent: w.missing })), asks && typed, error, said);

        const names = new Map();
        function draw() {
            for (const c of all || []) names.set(c.id, c.label);
            if (all) picked = picked.filter((c) => names.has(c));
            const full = picked.length >= MOST;
            select.replaceChildren(new Option(broken ? w.broken : !all ? w.loading : full ? w.full : w.add, ''),
                ...(all || []).filter((c) => !picked.includes(c.id)).map((c) => new Option(c.label, c.id)));
            select.disabled = !all || full;
            tags.replaceChildren(...(all ? picked : []).map((c, i) => {
                const drop = make('button', { type: 'button' }, names.get(c), icon('close'));
                drop.setAttribute('aria-label', w.drop(names.get(c)));
                drop.addEventListener('click', () => {
                    picked = picked.filter((x) => x !== c);
                    said.textContent = w.dropped(names.get(c));
                    touch();
                    (tags.children[Math.min(i, picked.length - 1)]?.firstChild || select).focus();
                });
                return make('li', null, drop);
            }));
            typed.hidden = !miss.checked;
        }
        function touch() {
            draw();
            if (!error.hidden) self.complain(self.wrong());
            changed();
        }
        // A closed list changes at every arrow key: then the campus is added
        // with Enter or when leaving the box, not at each key.
        let keys = false;
        function add() {
            const c = select.value;
            keys = false;
            if (!c) return;
            picked.push(c);
            said.textContent = w.added(names.get(c));
            touch();
        }
        select.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && select.value) { e.preventDefault(); add(); } else keys = !e.altKey && (e.key.startsWith('Arrow') || /^(Home|End|PageUp|PageDown|\S)$/.test(e.key));
        });
        select.addEventListener('pointerdown', () => { keys = false; });
        select.addEventListener('change', (e) => { e.stopPropagation(); if (!keys) add(); });
        select.addEventListener('blur', add);
        miss.addEventListener('change', () => { touch(); if (miss.checked) name.focus(); });
        name.addEventListener('input', touch);

        const self = {
            node, input: select,
            complain(text) {
                complain(text);
                const at = miss.checked ? name : select;
                for (const x of [name, select]) { if (text && x === at) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid'); }
            },
            get value() { return { campuses: [...picked], other: (miss.checked && name.value.trim()) || null }; },
            wrong() { return miss.checked ? (name.value.trim() ? '' : w.needName) : picked.length ? '' : w.needCampus; },
            focus() { (miss.checked ? name : select.disabled ? tags.querySelector('button') || miss : select).focus(); },
            copy(from) {
                const v = from.value;
                picked = v.campuses;
                miss.checked = from.missing;
                name.value = v.other || '';
                self.complain('');
                draw();
            },
            get missing() { return miss.checked; },
            open() {
                if (all) return Promise.resolve();
                broken = false;
                draw();
                return load().then((got) => { all = got; draw(); }, () => { broken = true; miss.checked = asks; draw(); });
            }
        };
        draw();
        return self;
    }

    // "No home address here", with a lock.
    const mind = (lang, key = 'mind') => make('p', { className: 'rr-mind' }, icon('lock'), make('span', { textContent: WORDS[lang][key] }));

    window.RakanReach = { kind, ways, campuses, mind, load };
})();
