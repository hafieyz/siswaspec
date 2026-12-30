/* A partner shop's other branches, on its own page (docs/specs/shop-branches.md):
   the list, one form for a new branch and for changes, and the taps of each.
   rakan-shop.js gives the small parts it draws with. The API checks everything
   again. What a shop typed is put on the page as text, never as HTML. */
window.RakanBranches = (kit) => {
    'use strict';
    const { h, icon, button, badge, note, field, tick, confirm, call, run, say } = kit;
    const { week, phone, phoneOk, digits, apart, today } = window.RakanCommon;
    const MOST = 5, PHOTOS = 3; // the same as the API
    const WORDS = {
        ms: {
            title: 'Cawangan', note: 'Nama, servis, harga, tawaran dan pautan sama untuk semua cawangan.', main: 'Cawangan utama', add: 'Tambah cawangan', left: (n) => `Boleh tambah ${n} lagi`, full: 'Anda sudah ada 5 cawangan tambahan. Tanya kami di WhatsApp jika perlu lebih.',
            none: 'Kedai anda ada di tempat lain juga? Tambah cawangan itu, supaya pelajar yang berdekatan nampak cawangan yang paling dekat dengan mereka.',
            state: { live: 'Dipaparkan', waiting: 'Menunggu', rejected: 'Perlu dibetulkan', changing: 'Perubahan menunggu' }, dayOff: 'Tutup hari ini', closedUntil: (d) => `Tutup hingga ${d}`, checking: 'Kami sedang semak', fix: 'Belum diluluskan. Lihat sebabnya', fixChange: 'Perubahan belum diluluskan. Lihat sebabnya', mainOnly: (a) => `Cawangan utama, ${a}`,
            tiles: 'Harga dan tawaran untuk semua cawangan. Foto dan waktu di sini untuk cawangan utama.', newNote: 'Kami semak alamat dan foto dahulu. Kemudian cawangan ini keluar pada kad anda.',
            where: 'Lokasi', area: 'Kawasan', areaHint: 'Pelajar kenal cawangan ini melalui kawasannya.', state1: 'Negeri', pick: 'Pilih negeri', address: 'Alamat penuh', needArea: 'Isi kawasan.', needState: 'Pilih negeri.', twice: (a) => `Anda sudah ada cawangan di ${a}. Tulis kawasan yang lebih kecil, contohnya nama taman.`, needAddress: 'Isi alamat, tidak lebih 300 aksara.', needPin: 'Tandakan lokasi di peta.',
            hours: 'Waktu buka', hoursNote: 'Diisi ikut cawangan utama. Ubah jika berbeza.', contact: 'Hubungi', same: (n) => `Guna WhatsApp cawangan utama, ${n}`, chat: 'Nombor WhatsApp cawangan ini', call: 'Nombor telefon', callHint: 'Tidak wajib. Isi jika mahu butang Telefon pada cawangan ini.',
            photos: 'Foto', photosNote: 'Sekurang-kurangnya satu foto dari luar yang menunjukkan papan tanda. Paling banyak tiga.', addPhoto: 'Tambah foto', cover: 'Utama', drop: (n) => `Buang foto ${n}`, needPhoto: 'Tambah satu foto dari luar kedai.', photo: (n) => `Foto ${n}`,
            own: 'Cawangan ini milik perniagaan yang sama, dengan nombor SSM yang sama', ownHint: 'Francais di bawah syarikat lain perlu mohon sendiri di Jadi Rakan.', needOwn: 'Tandakan kotak ini jika betul.',
            send: 'Hantar untuk semakan', save: 'Simpan', sent: (a) => `Cawangan ${a} dihantar. Kami akan semak dan beritahu anda di sini.`, sentAgain: (a) => `Perubahan ${a} dihantar. Yang lama kekal sehingga kami luluskan.`, saved: 'Disimpan. Pelajar nampak sekarang.', nothing: 'Tiada apa yang berubah.',
            underNew: 'Kad anda kekal seperti sekarang sementara kami semak.', underNow: 'Waktu dan nombor telefon terus dipaparkan selepas disimpan.', underSend: 'Alamat, WhatsApp dan foto kami semak dahulu. Yang lama kekal sehingga lulus.',
            why: 'Betulkan, kemudian hantar semula. Yang lain masih tersimpan.', whyChange: 'Pelajar masih nampak yang lama. Betulkan dan hantar semula, atau batalkan perubahan.', wait: 'Kami sedang semak cawangan ini. Anda masih boleh ubah dan hantar semula.', waitChange: 'Perubahan anda sedang disemak. Pelajar masih nampak yang lama.', undoAsk: (a) => `Batalkan perubahan pada cawangan ${a}? Yang pelajar nampak sekarang kekal.`,
            openToday: 'Cawangan dibuka hari ini', shutToday: 'Cawangan ditutup hari ini', keepDates: 'Simpan tarikh', datesFirst: 'Tarikh ini belum disimpan. Tekan Simpan tarikh, atau kosongkan.',
            remove: 'Buang cawangan ini', sure: (a) => `Buang cawangan ${a}? Ia terus hilang daripada kad anda, bersama foto dan alamatnya.`, yes: 'Ya, buang', no: 'Jangan', removed: (a) => `Cawangan ${a} sudah dibuang.`,
            by: 'Ikut cawangan, bulan ini', branch: 'Cawangan', kinds: { whatsapp: 'WhatsApp', directions: 'Arah', phone: 'Panggilan' }, places: 'Lokasi'
        },
        en: {
            title: 'Branches', note: 'The name, services, prices, offer and links are the same for every branch.', main: 'Main branch', add: 'Add a branch', left: (n) => `You can add ${n} more`, full: 'You already have 5 more branches. Ask us on WhatsApp if you need more.',
            none: 'Is your shop in other places too? Add those branches, so students nearby see the one closest to them.',
            state: { live: 'Live', waiting: 'Waiting', rejected: 'Needs fixing', changing: 'Change waiting' }, dayOff: 'Closed today', closedUntil: (d) => `Closed until ${d}`, checking: 'We are checking it', fix: 'Not approved yet. See why', fixChange: 'Change not approved yet. See why', mainOnly: (a) => `Main branch, ${a}`,
            tiles: 'Prices and the offer are for every branch. Photos and hours here are for the main branch.', newNote: 'We check the address and the photo first. Then this branch shows on your card.',
            where: 'Location', area: 'Area', areaHint: 'Students know this branch by its area.', state1: 'State', pick: 'Choose the state', address: 'Full address', needArea: 'Enter the area.', needState: 'Choose the state.', twice: (a) => `You already have a branch in ${a}. Write a smaller area, for example the name of the taman.`, needAddress: 'Enter the address, at most 300 characters.', needPin: 'Mark the location on the map.',
            hours: 'Opening hours', hoursNote: 'Filled in from the main branch. Change them if they differ.', contact: 'Contact', same: (n) => `Use the main branch's WhatsApp, ${n}`, chat: "This branch's WhatsApp number", call: 'Phone number', callHint: 'Optional. Fill it in to have a Call button for this branch.',
            photos: 'Photos', photosNote: 'At least one photo from outside that shows the shop sign. Three at most.', addPhoto: 'Add a photo', cover: 'Main', drop: (n) => `Remove photo ${n}`, needPhoto: 'Add one photo from outside the shop.', photo: (n) => `Photo ${n}`,
            own: 'This branch belongs to the same business, with the same SSM number', ownHint: 'A franchise under another company applies on its own at Jadi Rakan.', needOwn: 'Tick this box if it is right.',
            send: 'Send for checking', save: 'Save', sent: (a) => `The ${a} branch is sent. We will check it and tell you here.`, sentAgain: (a) => `Your ${a} changes are sent. The old details stay until we approve.`, saved: 'Saved. Students see it now.', nothing: 'Nothing changed.',
            underNew: 'Your card stays as it is while we check.', underNow: 'Hours and the phone number show at once after saving.', underSend: 'We check the address, WhatsApp and photos first. The old ones stay until we approve.',
            why: 'Fix it, then send it again. Everything else is still saved.', whyChange: 'Students still see the old details. Fix it and send it again, or cancel the changes.', wait: 'We are checking this branch. You can still change it and send it again.', waitChange: 'We are checking your change. Students still see the old details.', undoAsk: (a) => `Cancel the changes to the ${a} branch? What students see now stays.`,
            openToday: 'This branch is open today', shutToday: 'This branch is closed today', keepDates: 'Save the dates', datesFirst: 'These dates are not saved yet. Press Save the dates, or clear them.',
            remove: 'Remove this branch', sure: (a) => `Remove the ${a} branch? It leaves your card at once, with its photos and address.`, yes: 'Yes, remove', no: 'Keep it', removed: (a) => `The ${a} branch is removed.`,
            by: 'By branch, this month', branch: 'Branch', kinds: { whatsapp: 'WhatsApp', directions: 'Directions', phone: 'Calls' }, places: 'Places'
        }
    };
    const t = () => WORDS[kit.lang()];
    const me = () => kit.me();
    const list = () => me().branches || [];
    const areaOf = (place) => window.ShopInfo.splitPlace(place).area;
    const shown = (b) => b.live || b.draft; // what its name and picture come from
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const fresh = new Map(); // photos sent here that no branch has yet: the API gives no link for those
    const picture = (id, alt) => (fresh.has(id) ? h('img', { src: fresh.get(id), alt }) : kit.picture(id, alt));
    const todayText = (hours) => { const d = kit.dayOf(week(hours)); return d.open ? kit.w().todayHours(kit.hoursToday(d).replace(/^[^\d]*/, '')) : t().dayOff; };
    const shut = (b) => (!b.closedUntil ? '' : b.closedUntil === today() ? t().dayOff : t().closedUntil(kit.day(b.closedUntil, true)));
    const tone = (b) => {
        const w = t().state;
        return b.reason ? badge(w.rejected, 'no', 'no') : b.sentAt ? badge(b.live ? w.changing : w.waiting, 'wait', 'clock') : badge(w.live, 'live', 'ok');
    };
    // Gone, because the owner removed it meanwhile: the page is out of date.
    const send = (path, body) => call('branches' + path, body).catch((e) => { throw e.status === 404 ? Object.assign(e, { status: 409, detail: 'stale' }) : e; });

    // --- on the shop's home ---
    function panel() {
        const w = t(), all = list(), m = me();
        if (!m.branches || m.reach) return null;
        const node = h('section', { cls: 'rs-box rs-wide br-panel' }, h('div', { cls: 'rs-titles' }, h('h2', null, w.title), all.length > 0 && note(w.note)));
        const add = button([icon('plus'), w.add], 'btn-secondary', () => kit.edit());
        if (!all.length) {
            node.append(h('p', { cls: 'br-none' }, w.none), h('div', { cls: 'br-add is-first' }, add));
            return node;
        }
        const names = (title, text) => h('span', { cls: 'br-names' }, h('b', null, title), h('small', null, text));
        const front = (v) => (v.photos[0] ? picture(v.photos[0].id) : h('span', { cls: 'rs-nophoto' }));
        const says = (b) => (b.reason ? (b.live ? w.fixChange : w.fix) : b.live ? shut(b) || todayText(b.live.hours) : w.checking);
        node.append(h('ul', { cls: 'br-list' },
            h('li', null, h('div', { cls: 'br-row' }, front(m.live), names(areaOf(m.live.place), w.main), badge(w.state.live, 'live', 'ok'))),
            all.map((b) => h('li', null, h('button', { type: 'button', cls: 'br-row', onclick: () => kit.edit(b.id) }, front(shown(b)), names(areaOf(shown(b).place), says(b)), tone(b), icon('next'))))),
        all.length < MOST ? h('div', { cls: 'br-add' }, add, note(w.left(MOST - all.length))) : note(w.full));
        return node;
    }
    const mainLine = () => list().length > 0 && me().live && h('p', { cls: 'br-main' }, t().mainOnly(areaOf(me().live.place)));
    const live = () => list().filter((b) => b.live);
    const places = () => live().length > 0 && `${t().places}: ${[me(), ...live()].map((x) => areaOf(x.live.place)).join(', ')}`;

    // --- this month's taps, for each ---
    function totals() {
        if (!live().length || !me().live) return null;
        const w = t(), kinds = Object.keys(w.kinds), rows = [[me().live, me().mainTaps], ...live().map((b) => [b.live, b.taps])];
        return h('table', { cls: 'br-by' }, h('caption', null, w.by), h('thead', null, h('tr', null, h('th', { scope: 'col' }, w.branch), kinds.map((k) => h('th', { scope: 'col' }, w.kinds[k])))),
            h('tbody', null, rows.map(([v, taps]) => h('tr', null, h('th', { scope: 'row' }, areaOf(v.place)), kinds.map((k) => h('td', null, String(taps.thisMonth[k])))))));
    }

    // --- open or closed: this branch only, at once, apart from the form ---
    // typed(): is there something in the form that was not sent?
    function todayPart(id, typed) {
        const node = h('section', { cls: 'rs-card br-today' });
        let first, last, dates;
        const go = (b, busy, path, body, focus) => run(b, busy, async () => {
            await send(`/${id}/${path}`, body);
            await kit.refresh();
            if (!list().some((x) => x.id === id)) return kit.start();
            draw();
            kit.idle(typed());
            node.querySelector(focus).focus({ preventScroll: true });
            node.querySelector('[role=status]').textContent = node.querySelector('h2').textContent;
        });
        const unsaved = () => {
            const b = list().find((x) => x.id === id);
            return !dates.hidden && (first.value !== (b.closedFrom || '') || last.value !== (b.closedTo || ''));
        };
        function draw() {
            const w = t(), s = kit.w(), b = list().find((x) => x.id === id), now = today(), most = kit.plus(now, kit.closingDays);
            const usual = kit.dayOf(week(b.live.hours)), open = !b.closedUntil && usual.open;
            const flip = h('button', { type: 'button', cls: 'rs-switch', role: 'switch', 'aria-checked': String(open), onclick: () => go(flip, null, 'closed-today', { closed: open }, '[role=switch], .rs-link') }, h('span', null, s.openSwitch), h('i', { 'aria-hidden': 'true' }));
            first = field(s.firstDay, { type: 'date', value: b.closedFrom || '', min: b.closedFrom && b.closedFrom < now ? b.closedFrom : now, max: most });
            last = field(s.lastDay, { type: 'date', value: b.closedTo || '', min: now, max: most });
            const keep = button(w.keepDates, 'btn-secondary', () => {
                const [a, z] = [first.value, last.value];
                const text = !a || !z ? s.needDates : z < now || z < a ? s.badDates : z > most ? s.farDates : '';
                if (!text) return go(keep, s.saving, 'closing', { first: a, last: z }, '[aria-expanded]');
                (a ? last : first).complain(text);
                (a ? last : first).input.focus();
            });
            const clear = b.closedFrom && button(s.clear, 'rs-link', () => go(clear, s.saving, 'closing', { first: null, last: null }, '[aria-expanded]'));
            dates = h('div', { hidden: !b.closedFrom }, h('div', { cls: 'rs-pair' }, first.node, last.node), h('div', { cls: 'br-dates' }, keep, clear));
            const more = button(s.away, 'rs-link', () => { dates.hidden = !dates.hidden; more.setAttribute('aria-expanded', String(!dates.hidden)); }, { 'aria-expanded': String(!dates.hidden) });
            node.replaceChildren(...[h('h2', null, open ? w.openToday : w.shutToday), note(shut(b) || todayText(b.live.hours)), (usual.open || b.closedUntil) && flip,
                !b.closedUntil && b.closedFrom && note(s.planned(kit.day(b.closedFrom, true), kit.day(b.closedTo, true))), more, dates, h('p', { cls: 'sr-only', role: 'status' })].filter(Boolean));
        }
        draw();
        return { node, wrong() { if (!unsaved()) return null; last.complain(t().datesFirst); return last.input; } };
    }

    // --- its photos, up to three: the first from outside ---
    function photoPart(start, needed, touch) {
        const w = t(), s = kit.w();
        let all = start.map((f) => f.id);
        const grid = h('ul', { cls: 'rs-photos br-photos' }), error = h('p', { cls: 'rs-error', role: 'alert' });
        const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', cls: 'sr-only', tabindex: '-1', 'aria-label': w.addPhoto });
        const add = button([icon('plus'), w.addPhoto], 'rs-add', () => file.click());
        file.addEventListener('change', () => {
            const chosen = file.files[0];
            file.value = '';
            if (!chosen) return;
            error.textContent = '';
            run(add, s.adding, async () => {
                const made = await window.ReviewPhoto.shrink(chosen).catch(() => null);
                let id;
                try {
                    if (!made) throw Object.assign(new Error('unreadable'), { status: 422 });
                    ({ id } = await call('branch-photos', made.out));
                } catch (e) { throw e.status === 422 ? Object.assign(e, { text: s.badPhoto }) : e; }
                fresh.set(id, made.canvas.toDataURL('image/jpeg', 0.7)); // the page may show data: pictures, not blob: ones
                all.push(id);
                add.replaceChildren(icon('plus'), w.addPhoto);
                touch();
                paint(id);
                kit.idle(true);
                (add.isConnected ? add : grid.lastElementChild.querySelector('button')).focus();
            });
        });
        function paint(now) {
            grid.replaceChildren(...all.map((id, i) => h('li', { cls: id === now ? 'is-new' : null }, h('div', { cls: 'rs-photo' }, picture(id, w.photo(i + 1)), i === 0 && h('span', { cls: 'rs-cover' }, w.cover),
                h('button', { type: 'button', cls: 'rs-drop', 'aria-label': w.drop(i + 1), onclick: () => { all = all.filter((x) => x !== id); touch(); paint(); add.focus(); } }, h('span', null, icon('close')))))),
            ...(all.length < PHOTOS ? [h('li', null, add)] : []));
        }
        paint();
        return { node: h('section', { cls: 'rs-card' }, h('h2', null, w.photos), note(w.photosNote), grid, file, error),
            get value() { return all.map((id, i) => ({ id, label: i ? 'other' : 'front' })); },
            wrong() { error.textContent = all.length || !needed ? '' : w.needPhoto; return error.textContent ? add : null; } };
    }

    // --- one form, for a new branch and for a change ---
    const CHECKED = ['place', 'address', 'lat', 'lon', 'whatsapp', 'photos'], NOW = ['hours', 'phone'];
    function editor(p, touched, id) {
        const w = t(), s = kit.w(), m = me(), old = list().find((b) => b.id === id), now = old && old.draft, was = window.ShopInfo.splitPlace(now ? now.place : '');
        const onCard = old && old.live, name = old && areaOf(shown(old).place);
        let typed = false;
        const touch = () => { typed = true; touched(); draw(); };

        const area = field(w.area, { value: was.area, maxlength: '60', autocomplete: 'off', placeholder: 'Kajang', hint: w.areaHint });
        const state = h('select', { id: 'br-state', 'aria-describedby': 'br-state-e' }, h('option', { value: '' }, w.pick), window.ShopInfo.STATES.map((x) => h('option', null, x)));
        state.value = was.state;
        const stateError = h('p', { id: 'br-state-e', cls: 'rs-error', hidden: true });
        const badState = (text) => { stateError.textContent = text; stateError.hidden = !text; if (text) state.setAttribute('aria-invalid', 'true'); else state.removeAttribute('aria-invalid'); };
        state.addEventListener('change', () => { badState(''); touch(); });
        const address = field(w.address, { value: now ? now.address : '', maxlength: '300', autocomplete: 'street-address', placeholder: '12, Jalan Contoh 1, 43000 Kajang' });
        const pin = window.ShopPin.field({ lang: kit.lang(), id: 'br-pin', errorClass: 'rs-error', needed: true, start: { lat: m.lat, lon: m.lon }, changed: touch });
        if (now) pin.copy({ broken: false, value: { lat: now.lat, lon: now.lon } });
        const hours = kit.hours(now ? now.hours : m.live.hours, touch);
        const alike = tick(apart(w.same(phone(m.live.whatsapp))).map((part, i) => (i % 2 ? h('span', { cls: 'rs-whole' }, part) : part)), { checked: !now || !now.whatsapp });
        const chat = field(w.chat, { type: 'tel', value: now && now.whatsapp ? phone(now.whatsapp) : '', maxlength: '30', placeholder: '012-345 6789', autocomplete: 'off' });
        chat.node.hidden = alike.input.checked;
        alike.input.addEventListener('change', () => { chat.node.hidden = alike.input.checked; touch(); if (!alike.input.checked) chat.input.focus(); });
        const ring = field(w.call, { type: 'tel', value: now && now.phone ? phone(now.phone) : '', maxlength: '30', placeholder: '03-8765 0000', autocomplete: 'off', hint: w.callHint });
        const photos = photoPart(now ? now.photos : [], !onCard || onCard.photos.length > 0, touch); // the owner may have added it without one
        const own = tick(w.own), ownError = h('p', { cls: 'rs-error', role: 'alert' });
        own.input.addEventListener('change', () => { ownError.textContent = ''; touch(); });
        for (const f of [area, address, chat, ring]) f.input.addEventListener('input', touch);

        const number = (f) => (f.value ? digits(f.value) : null);
        const read = () => ({ place: window.ShopInfo.joinPlace(area.value, state.value), address: address.value, lat: pin.value && pin.value.lat, lon: pin.value && pin.value.lon, hours: hours.value, phone: number(ring), whatsapp: alike.input.checked || number(chat) === m.live.whatsapp ? null : number(chat), photos: photos.value });
        const differs = (v, from, keys) => keys.some((k) => !same(k === 'photos' ? v[k].map((f) => f.id) : v[k], k === 'photos' ? from[k].map((f) => f.id) : from[k]));
        const waits = (v) => !onCard || differs(v, onCard, CHECKED);
        const todays = onCard && todayPart(old.id, () => typed);

        // The first of what is wrong, or null. Every one says so.
        function wrong() {
            const taken = [m.live, ...list().filter((b) => b.id !== id).flatMap((b) => [b.draft, b.live])].filter(Boolean).map((v) => areaOf(v.place)).find((x) => x.toLowerCase() === area.value.toLowerCase());
            const said = [
                [area, !area.value ? w.needArea : taken ? w.twice(taken) : ''], [{ input: state, complain: badState }, state.value ? '' : w.needState],
                [address, !address.value ? w.needAddress : window.ShopPin.isLink(address.value) ? s.linkAddress : ''], [pin, pin.value ? '' : w.needPin]];
            const numbers = [[chat, !alike.input.checked && !phoneOk(chat.value) ? s.badPhone : ''], [ring, ring.value && !phoneOk(ring.value) ? s.badPhone : '']];
            for (const [f, text] of [...said, ...numbers]) f.complain(text);
            const firstOf = (rows) => rows.filter(([, text]) => text).map(([f]) => f.input || f);
            const found = [...firstOf(said), hours.wrong(), photos.wrong(), ...firstOf(numbers)];
            if (!old) { ownError.textContent = own.input.checked ? '' : w.needOwn; found.push(own.input.checked ? null : own.input); }
            return found.find(Boolean) || null;
        }
        const [told, go, under] = p.send(w.send, s.sending, () => {
            const bad = wrong() || (todays && todays.wrong());
            if (bad) { bad.focus(); return null; }
            const v = read();
            if (!old || old.reason || differs(v, now, [...CHECKED, ...NOW])) return v;
            say(w.nothing);
            return null;
        }, async (v) => {
            try { await send(old ? '/' + old.id : '', old ? { rev: old.rev, branch: v } : { same: true, branch: v }); } catch (e) {
                throw Object.assign(e, e.detail === 'same area' ? { text: w.twice(area.value) } : e.detail === 'too many branches' ? { text: w.full } : {});
            }
            await p.done(!waits(v) ? w.saved : onCard ? w.sentAgain(areaOf(v.place)) : w.sent(areaOf(v.place)));
        }, ' ');
        function draw() {
            const later = waits(read());
            go.textContent = later ? w.send : w.save;
            under.textContent = !onCard ? w.underNew : later ? w.underSend : w.underNow;
        }
        draw();

        const act = (path, body, text) => (e) => run(e.currentTarget, s.saving, async () => { await send(`/${old.id}/${path}`, body); await p.done(text); });
        const asks = (text, sure) => { const b = button(text, 'rs-link', () => { sure.open(b); sure.node.scrollIntoView({ block: 'nearest' }); }); return [b, sure.node]; };
        const undo = onCard && (old.sentAt || old.reason) ? asks(s.undo, confirm(w.undoAsk(name), s.undoYes, s.undoNo, act('discard', { rev: old.rev }, s.undone))) : [];
        const top = !old ? note(w.newNote) : old.reason ? h('section', { cls: 'rs-card br-why' }, tone(old), h('p', null, `“${old.reason}”`), note(onCard ? w.whyChange : w.why), undo)
            : old.sentAt ? h('div', { cls: 'br-wait' }, note(onCard ? w.waitChange : w.wait), undo) : null;
        return [p.back, h('div', { cls: 'br-head' }, h('h1', null, name || w.add), old && !old.reason && tone(old)), top, todays && todays.node,
            h('div', { cls: 'br-form' },
                h('section', { cls: 'rs-card' }, h('h2', null, w.where), h('div', { cls: 'rs-pair' }, area.node, h('div', { cls: 'rs-field' }, h('label', { for: state.id }, w.state1), state, stateError)), address.node, pin.node),
                h('section', { cls: 'rs-card' }, h('h2', null, w.hours), !old && note(w.hoursNote), hours.nodes),
                photos.node,
                h('section', { cls: 'rs-card' }, h('h2', null, w.contact), alike.node, chat.node, ring.node),
                !old && h('section', { cls: 'rs-card br-own' }, own.node, note(w.ownHint), ownError)),
            told, go, under, old && h('div', { cls: 'br-out' }, asks(w.remove, confirm(w.sure(name), w.yes, w.no, act('remove', {}, w.removed(name)))))].flat();
    }
    return { panel, mainLine, totals, editor, places, tiles: () => list().length > 0 && t().tiles };
};
