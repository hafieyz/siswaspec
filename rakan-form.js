/* The application form on Jadi Rakan, in Malay and in English. Each
   .rakan-form box holds an Instagram button, which stays if this script does
   not run. The API checks everything again (siswaspec-api, rakan_rules.py);
   the checks here only save a trip. A shop is never told that its number is
   already known: the API answers the same either way.

   A shop without premises says how and where it works instead of an address
   (rakan-reach.js, docs/specs/shops-without-premises.md). Both kinds' boxes
   stay on the page, one hidden, so a changed mind loses nothing.

   One language shows at a time. When it changes, rakan-join.js calls
   RakanForm.carry, and what was typed moves to the other form. */
(function () {
    // Same address as API_BASE in app.js, which this page does not load.
    const API = 'https://api-production-60dc.up.railway.app/api/partner-applications';
    const INSTAGRAM = 'https://www.instagram.com/siswaspecs/';
    const TIMEOUT_MS = 20000;
    const SERVICES = ['windows', 'ssd', 'ram', 'battery', 'screen', 'keyboard', 'cleaning', 'data', 'used-check', 'software'];

    const WORDS = {
        ms: {
            intro: 'Semua ruangan perlu diisi, kira-kira 3 minit.',
            shop: 'Kedai anda', person: 'Orang untuk dihubungi',
            shopName: ['Nama kedai', '', '', 'Isi nama kedai.'],
            address: ['Alamat kedai', 'Contoh: 12, Jalan Cheras, Kuala Lumpur', 'Ada banyak cawangan? Daftar cawangan utama dahulu, kemudian tambah yang lain.', 'Isi alamat kedai.'],
            linkAddress: 'Tulis alamat penuh, bukan pautan. Tandakan lokasi pada peta di bawah.',
            pin: ['Lokasi di peta', 'Tandakan lokasi kedai di peta.'],
            area: ['Kawasan', 'Contoh: Cheras', '', 'Isi kawasan kedai.'],
            state: ['Negeri', 'Pilih negeri', '', 'Pilih negeri kedai.'],
            ssm: ['Nombor SSM', 'Contoh: 202601012345', 'Untuk semakan kami sahaja. Tidak dipaparkan.', 'Isi nombor SSM. Contoh: 202601012345'],
            contactName: ['Nama', '', '', 'Isi nama orang untuk dihubungi.'],
            whatsapp: ['Nombor WhatsApp', 'Contoh: 012-345 6789', 'Kami hubungi anda di nombor ini.', 'Nombor WhatsApp tidak lengkap. Contoh: 012-345 6789'],
            services: ['Servis yang anda tawarkan', 'Pilih sekurang-kurangnya satu servis.'],
            names: ['Format dan pasang Windows', 'Pasang SSD', 'Tambah RAM', 'Tukar bateri', 'Tukar skrin', 'Tukar papan kekunci', 'Cuci dan tukar pes haba', 'Pulihkan data', 'Periksa laptop terpakai', 'Bantuan perisian'],
            agreeRules: ['Saya setuju dengan <a href="#syarat">syarat menjadi rakan</a>.', 'Tandakan kotak syarat untuk meneruskan.'],
            agreeStore: ['Saya setuju SiswaSpecs menyimpan butiran ini untuk menyemak permohonan. <a href="/privasi.html" target="_blank" rel="noopener">Dasar privasi</a>', 'Tandakan kotak simpan butiran untuk meneruskan.'],
            send: 'Hantar permohonan', sending: 'Menghantar…',
            never: 'Kami tidak meminta nombor kad pengenalan, dokumen atau butiran bank.',
            none: {
                shopName: ['Nama perniagaan', '', '', 'Isi nama perniagaan.'],
                area: ['Kawasan servis', '', '', 'Isi kawasan servis.'],
                state: ['Negeri', '', '', 'Pilih negeri.'],
                never: 'Kami tidak meminta nombor kad pengenalan atau butiran bank.'
            },
            fix: (n) => `${n} perkara perlu dibetulkan`,
            failed: 'Permohonan tidak dapat dihantar', failedText: 'Semua yang anda isi masih di sini. Cuba lagi sebentar, atau',
            busy: 'Terlalu banyak cubaan', busyText: 'Tunggu seminit, kemudian hantar semula, atau',
            instagram: 'mesej kami di Instagram',
            done: { title: 'Permohonan diterima', text: 'Kami akan semak dan hubungi anda melalui WhatsApp.', steps: ['Dihantar', 'Kami semak', 'WhatsApp'] }
        },
        en: {
            intro: 'Please fill in every box. It takes about 3 minutes.',
            shop: 'Your shop', person: 'Who we should contact',
            shopName: ['Shop name', '', '', 'Enter the shop name.'],
            address: ['Shop address', 'Example: 12, Jalan Cheras, Kuala Lumpur', 'More than one branch? Register the main one first, then add the others.', 'Enter the shop address.'],
            linkAddress: 'Write the full address, not a link. Mark the location on the map below.',
            pin: ['Location on the map', "Mark the shop's location on the map."],
            area: ['Area', 'Example: Cheras', '', "Enter the shop's area."],
            state: ['State', 'Choose the state', '', "Choose the shop's state."],
            ssm: ['SSM number', 'Example: 202601012345', 'Only for our checks. Never shown.', 'Enter the SSM number. Example: 202601012345'],
            contactName: ['Name', '', '', 'Enter the name of the person to contact.'],
            whatsapp: ['WhatsApp number', 'Example: 012-345 6789', 'We contact you on this number.', 'The WhatsApp number is not complete. Example: 012-345 6789'],
            services: ['Services you offer', 'Choose at least one service.'],
            names: ['Format and install Windows', 'Install an SSD', 'Add RAM', 'Replace the battery', 'Replace the screen', 'Replace the keyboard', 'Clean and change thermal paste', 'Recover data', 'Check a used laptop', 'Software help'],
            agreeRules: ['I agree to the <a href="#terms">partner conditions</a>.', 'Tick the conditions box to continue.'],
            agreeStore: ['I agree that SiswaSpecs keeps these details to check the application. <a href="/privasi.html#english" target="_blank" rel="noopener">Privacy notice</a>', 'Tick the box about keeping details to continue.'],
            send: 'Send application', sending: 'Sending…',
            never: 'We never ask for an IC number, documents or bank details.',
            none: {
                shopName: ['Business name', '', '', 'Enter the business name.'],
                area: ['Service area', '', '', 'Enter the service area.'],
                state: ['State', '', '', 'Choose the state.'],
                never: 'We never ask for an IC number or bank details.'
            },
            fix: (n) => (n === 1 ? '1 thing to fix' : `${n} things to fix`),
            failed: "The application couldn't be sent", failedText: 'Everything you filled in is still here. Try again in a moment, or',
            busy: 'Too many tries', busyText: 'Wait a minute and send again, or',
            instagram: 'message us on Instagram',
            done: { title: 'Application received', text: 'We will check it and contact you on WhatsApp.', steps: ['Sent', 'We check', 'WhatsApp'] }
        }
    };

    const phoneOk = (v) => /^60(1\d{8,9}|[3-9]\d{7,8})$/.test(v.replace(/[\s()+.-]/g, '').replace(/^0/, '60'));
    const ssmOk = (v) => (v.match(/[0-9]/g) || []).length >= 5;
    const TEXT = ['shopName', 'address', 'area', 'ssm', 'contactName', 'whatsapp'];
    const LONGEST = { shopName: 80, address: 300, area: 60, ssm: 40, contactName: 80, whatsapp: 30 };
    const ORDER = ['shopName', 'ways', 'address', 'pin', 'area', 'state', 'campuses', 'ssm', 'services', 'contactName', 'whatsapp', 'agreeRules', 'agreeStore'];
    const SHOP = ['address', 'pin']; // asked of a shop with premises
    const NONE = ['ways', 'campuses']; // asked of one without
    const FILL = { shopName: 'organization', address: 'street-address', contactName: 'name', whatsapp: 'tel' };

    const forms = {};
    let sending = false;

    // Every word below is ours; nothing a visitor typed is ever put in HTML.
    function markup(w, lang, h) {
        const id = (k) => `rf-${lang}-${k}`;
        const error = (k) => `<p class="rf-error" id="${id(k)}-error" hidden></p>`;
        const field = (k) => {
            const [label, example, hint] = w[k];
            const about = [hint && `${id(k)}-hint`, `${id(k)}-error`].filter(Boolean).join(' ');
            return `<div class="rf-field"><label for="${id(k)}">${label}</label>`
                + `<input id="${id(k)}" name="${k}" type="${k === 'whatsapp' ? 'tel' : 'text'}" maxlength="${LONGEST[k]}" placeholder="${example}" autocomplete="${FILL[k] || 'off'}" aria-describedby="${about}">`
                + (hint ? `<small id="${id(k)}-hint">${hint}</small>` : '') + error(k) + '</div>';
        };
        const states = `<div class="rf-field"><label for="${id('state')}">${w.state[0]}</label>`
            + `<select id="${id('state')}" name="state" aria-describedby="${id('state')}-error"><option value="">${w.state[1]}</option>`
            + window.ShopInfo.STATES.map((s) => `<option>${s}</option>`).join('') + `</select>${error('state')}</div>`;
        const tick = (k) => `<label class="rf-tick"><input id="${id(k)}" type="checkbox" name="${k}" aria-describedby="${id(k)}-error"><span>${w[k][0]}</span></label>${error(k)}`;
        return `<div class="rf-summary" tabindex="-1" role="alert" hidden></div>
            <p class="rf-note">${w.intro}</p>
            <${h}>${w.shop}</${h}><div class="rf-ask"></div>${field('shopName')}<div class="rf-ways"></div>${field('address')}<div class="rf-map"></div><div class="rf-pair">${field('area')}${states}</div><div class="rf-where"></div>${field('ssm')}<div class="rf-mind"></div>
            <fieldset id="${id('services')}" tabindex="-1" aria-describedby="${id('services')}-error"><legend>${w.services[0]}</legend><div class="rf-services">${SERVICES.map((s, i) =>
        `<label class="rf-tick"><input type="checkbox" name="services" value="${s}"><span>${w.names[i]}</span></label>`).join('')}</div>${error('services')}</fieldset>
            <${h}>${w.person}</${h}><div class="rf-pair">${field('contactName')}${field('whatsapp')}</div>
            ${tick('agreeRules')}${tick('agreeStore')}
            <div class="rf-website" aria-hidden="true"><label>Website <input name="website" tabindex="-1" autocomplete="off"></label></div>
            <button type="submit" class="btn-primary">${w.send}</button>
            <p class="rf-note rf-never">${w.never}</p>`;
    }

    function start(box) {
        const lang = box.closest('[lang]').lang === 'en' ? 'en' : 'ms';
        const w = WORDS[lang];
        const heading = 'h3';
        const form = document.createElement('form');
        form.className = 'rf';
        form.noValidate = true;
        form.method = 'post';
        form.innerHTML = markup(w, lang, heading);
        box.replaceChildren(form);

        const summary = form.querySelector('.rf-summary');
        const button = form.querySelector('button');
        const at = (k) => form.querySelector(`#rf-${lang}-${k}`);
        const pin = window.ShopPin.field({ lang, id: `rf-${lang}-pin`, errorClass: 'rf-error', warnFar: true, changed: () => { if (good('pin')) mark('pin', true); } });
        form.querySelector('.rf-map').replaceWith(pin.node);
        const reach = window.RakanReach;
        const kind = reach.kind({ lang, kit: 'rf', id: `rf-${lang}-kind`, changed: () => { settle(); if (none()) where.open(); } });
        const ways = reach.ways({ lang, kit: 'rf', id: `rf-${lang}-ways` });
        const where = reach.campuses({ lang, kit: 'rf', id: `rf-${lang}-campuses`, asks: true });
        const mind = reach.mind(lang);
        for (const [spot, node] of [['ask', kind.node], ['ways', ways.node], ['where', where.node], ['mind', mind]]) form.querySelector('.rf-' + spot).replaceWith(node);
        for (const node of [ways.node, where.node, mind]) node.classList.add('rr-in');
        const none = () => kind.value === 'none';
        const asked = (k) => !(none() ? SHOP : NONE).includes(k);
        const said = (k) => (none() && w.none[k]) || w[k];
        // The boxes and words of the chosen kind.
        function settle() {
            for (const node of [ways.node, where.node, mind]) node.hidden = !none();
            for (const node of [at('address').parentNode, pin.node]) node.hidden = none();
            for (const k of ['shopName', 'area']) form.querySelector(`label[for="${at(k).id}"]`).textContent = said(k)[0];
            form.querySelector('.rf-never').textContent = said('never');
            for (const k of ORDER) if (!at(k + '-error').hidden) mark(k, !asked(k) || good(k));
        }
        const services = () => [...form.querySelectorAll('[name="services"]:checked')].map((e) => e.value);
        const good = (k) => {
            if (k === 'services') return services().length > 0;
            if (k === 'agreeRules' || k === 'agreeStore') return at(k).checked;
            // A map that will not open must not stop an application.
            if (k === 'pin') return !!pin.value || pin.broken;
            if (k === 'ways') return !ways.wrong();
            if (k === 'campuses') return !where.wrong();
            const v = at(k).value.trim();
            if (k === 'address' && window.ShopPin.isLink(v)) return false;
            return k === 'whatsapp' ? phoneOk(v) : k === 'ssm' ? ssmOk(v) : v !== '';
        };
        const say = (k) => (k === 'ways' ? ways.wrong() : k === 'campuses' ? where.wrong()
            : k === 'address' && at(k).value.trim() ? w.linkAddress : said(k).length === 4 ? said(k)[3] : said(k)[1]);
        const mark = (k, ok) => {
            if (NONE.includes(k)) return (k === 'ways' ? ways : where).complain(ok ? '' : say(k));
            const error = at(k + '-error');
            error.textContent = ok ? '' : say(k);
            error.hidden = ok;
            if (k === 'services' || k === 'pin') return;
            if (ok) at(k).removeAttribute('aria-invalid');
            else at(k).setAttribute('aria-invalid', 'true');
        };
        const show = (title, rest) => {
            const strong = document.createElement('strong');
            strong.textContent = title;
            summary.replaceChildren(strong, rest);
            summary.hidden = false;
            summary.focus();
        };
        const failed = (title, text) => {
            const p = document.createElement('p');
            const a = document.createElement('a');
            a.href = INSTAGRAM;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.textContent = w.instagram;
            p.append(text + ' ', a, '.');
            show(title, p);
        };

        // An error goes the moment it is fixed; a new one waits for Send.
        form.addEventListener('input', (e) => {
            const k = e.target.name;
            if (ORDER.includes(k) && !at(k + '-error').hidden && good(k)) mark(k, true);
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (sending) return;
            const bad = ORDER.filter((k) => { const ok = !asked(k) || good(k); mark(k, ok); return !ok; });
            if (bad.length) {
                const list = document.createElement('ul');
                for (const k of bad) {
                    const a = document.createElement('a');
                    a.href = '#' + at(k).id;
                    a.textContent = say(k);
                    a.addEventListener('click', (ev) => { ev.preventDefault(); (k === 'ways' ? ways : k === 'campuses' ? where : at(k)).focus(); });
                    list.append(document.createElement('li'));
                    list.lastChild.append(a);
                }
                show(w.fix(bad.length), list);
                return;
            }
            // The same form in both languages: they wait, fail and finish together.
            const all = Object.values(forms);
            sending = true;
            all.forEach((f) => f.wait());
            const body = { website: form.elements.website.value, services: services(), agreeRules: true, agreeStore: true };
            for (const k of TEXT) if (asked(k)) body[k] = at(k).value.trim();
            body.area = window.ShopInfo.joinPlace(body.area, at('state').value);
            if (none()) body.reach = { ways: ways.value, ...where.value };
            else if (pin.value) Object.assign(body, pin.value);
            const stop = new AbortController();
            const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
            const status = await fetch(API, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal
            }).then((r) => r.status, () => 0);
            clearTimeout(timer);
            sending = false;
            all.forEach((f) => f.answer(status));
        });

        settle();
        forms[lang] = {
            form, pin, kind, ways, where,
            wait() {
                summary.hidden = true;
                button.disabled = true;
                button.textContent = w.sending;
            },
            answer(status) {
                if (status === 201) {
                    const done = window.Celebrate({ tag: heading, icon: 'chat', ...w.done });
                    delete forms[lang];
                    box.replaceChildren(done);
                    done.focus();
                    done.scrollIntoView({ block: 'center' });
                    return;
                }
                button.disabled = false;
                button.textContent = w.send;
                if (status === 429) failed(w.busy, w.busyText);
                else failed(w.failed, w.failedText);
            },
            copy(from) {
                const mine = form.querySelectorAll('[name]'); // the same boxes in the same order
                from.form.querySelectorAll('[name]').forEach((e, i) => {
                    if (e.type === 'checkbox') mine[i].checked = e.checked;
                    else mine[i].value = e.value;
                });
                for (const part of ['pin', 'kind', 'ways', 'where']) forms[lang][part].copy(from[part]);
                settle();
                if (none()) where.open();
                ORDER.forEach((k) => mark(k, true));
                summary.hidden = true;
            }
        };
    }

    document.querySelectorAll('.rakan-form').forEach(start);
    window.RakanForm = {
        carry(to) {
            const from = forms[to === 'en' ? 'ms' : 'en'];
            if (forms[to] && from) forms[to].copy(from);
        }
    };
})();
