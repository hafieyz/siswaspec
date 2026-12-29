/* The SSM certificate of a partner shop, on its own page /rakan (design:
   docs/specs/ssm-certificate.md): the upload page, and what the shop's home
   says about it. rakan-shop.js draws the page and hands in its small parts.
   A picture or a PDF leaves this browser as one JPEG. The API never sends the
   file back, only the state and the dates. */
(function () {
    'use strict';
    const MAX_FILE = 10 * 1024 * 1024;
    const MAX_PAGES = 2; // Business Information, with an IC number, is longer
    const SIDES = [2000, 1400]; // pixels on the long side of a page: small print stays readable
    const PDFJS = '/vendor/pdfjs/';
    const PATIENCE = 60000; // for a PDF: a slow phone also has to download its reader

    const WORDS = {
        ms: {
            title: 'Sijil SSM', why: 'Kami semak sijil setiap kedai rakan sebelum kadnya dipaparkan. Pelajar tidak nampak sijil ini.', whyLive: 'Kami semak sijil setiap kedai rakan. Kad anda kekal dipaparkan sementara kami semak.',
            step: 'Gambar atau PDF. Pelajar tidak nampak sijil ini.', sentStep: 'Dihantar, sedang disemak', okStep: (d) => (d ? `Disahkan, sah hingga ${d}` : 'Disahkan'), backStep: 'Perlu dihantar semula',
            need: 'Apa yang kami perlu nampak', example: 'Contoh sijil dengan empat bahagian bertanda',
            marks: [['Nama perniagaan', 'Sama seperti dalam permohonan anda'], ['Nombor pendaftaran', 'Selepas “Registration No.”'], ['Tarikh luput', 'Selepas “registered until”'], ['Alamat perniagaan', 'Selepas “place of business at”']],
            company: 'Sdn. Bhd. atau PLT? Sijil anda tiada tarikh luput dan alamat. Hantar sahaja seperti biasa.', only: 'Jangan hantar “Maklumat Perniagaan” (Business Information). Dokumen itu ada nombor IC dan alamat rumah pemilik.',
            yours: 'Sijil anda', pick: 'Pilih gambar atau PDF', kinds: 'JPG, PNG, WebP atau PDF, paling besar 10 MB dan 2 halaman', making: 'Menyediakan fail…', change: 'Tukar', pdf: 'Fail PDF', image: 'Gambar',
            look: 'Pastikan seluruh sijil kelihatan dan tulisannya jelas.', keep: 'Fail dipadam sebaik sahaja kami selesai semak. Yang disimpan hanya nombor SSM, tarikh luput dan tarikh semakan.', send: 'Hantar sijil', sending: 'Menghantar…',
            sent: 'Sijil dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.', waiting: 'Sedang disemak', got: 'Sijil anda sudah kami terima', gotText: 'Kami hubungi anda melalui WhatsApp selepas semakan. Sebelum itu, anda masih boleh tukar fail ini.', swap: 'Tukar fail',
            badKind: 'Pilih fail JPG, PNG, WebP atau PDF.', tooBig: 'Fail ini lebih besar daripada 10 MB. Ambil gambar biasa atau pilih PDF yang lebih kecil.', tooLong: 'PDF ini ada lebih 2 halaman. Hantar sijil sahaja, bukan Maklumat Perniagaan.', badPdf: 'PDF ini tidak dapat dibuka. Ambil gambar sijil itu dan hantar gambarnya.', badImage: 'Gambar ini tidak dapat dibaca. Ambil semula gambar sijil itu.',
            notSent: 'Sijil belum dihantar. Semak internet anda, kemudian cuba lagi.', down: 'Sijil tidak dapat dihantar sekarang. Cuba lagi nanti.',
            refused: 'Sijil SSM perlu dihantar semula', refusedTag: 'Belum lulus', gone: 'Fail tadi sudah kami padam.', again: 'Muat naik semula',
            reasons: { blurry: 'Gambar kabur. Ambil semula di tempat terang, dengan seluruh sijil dalam gambar.', expired: 'Sijil itu sudah luput. Perbaharui di SSM, kemudian hantar sijil baharu.', mismatch: 'Nama atau nombor tidak sama dengan maklumat kedai anda.', ic: 'Fail itu menunjukkan nombor IC. Hantar helaian sijil sahaja.', other: 'Fail itu bukan sijil pendaftaran SSM. Lihat contoh di halaman muat naik.', unchecked: 'Fail tadi sudah dipadam kerana belum disemak dalam 30 hari. Sila hantar semula.' },
            todo: 'Perlu dibuat', left: (n) => `Tinggal ${n} hari`, lapsed: 'Sudah luput', upload: 'Muat naik sijil', uploadNew: 'Muat naik sijil baharu',
            first: 'Muat naik sijil SSM anda', firstText: 'Kami kini semak sijil setiap kedai rakan. Kad anda kekal dipaparkan.', latest: 'Hantar sijil SSM terkini', latestText: 'Kami perlu semak semula sijil anda. Kad anda kekal dipaparkan.',
            endsOn: (d) => `Sijil SSM luput pada ${d}`, renew: 'Perbaharui di SSM, kemudian muat naik sijil baharu di sini.', endedOn: (d) => `Sijil SSM luput pada ${d}`, stillUp: 'Kad anda masih dipaparkan. Kami mungkin turunkannya jika sijil baharu belum diterima.',
            row: { none: 'Belum disemak', asked: 'Perlu disemak semula', until: (d) => `Sah hingga ${d}`, checked: (d) => `Disahkan pada ${d}`, expired: (d) => `Luput pada ${d}` }, go: 'Muat naik', update: 'Kemas kini', see: 'Lihat',
            both: 'Halaman dan sijil anda sedang disemak'
        },
        en: {
            title: 'SSM certificate', why: 'We check the certificate of every partner shop before its card is shown. Students never see it.', whyLive: 'We check the certificate of every partner shop. Your card stays up while we check.',
            step: 'A picture or PDF. Students never see it.', sentStep: 'Sent, being checked', okStep: (d) => (d ? `Checked, valid until ${d}` : 'Checked'), backStep: 'Needs to be sent again',
            need: 'What we need to see', example: 'Example certificate with four parts marked',
            marks: [['Business name', 'The same as in your application'], ['Registration number', 'After “Registration No.”'], ['Expiry date', 'After “registered until”'], ['Business address', 'After “place of business at”']],
            company: 'Sdn. Bhd. or PLT? Your certificate has no expiry date or address. Send it as it is.', only: "Don't send the “Business Information” document. It shows the owner's IC number and home address.",
            yours: 'Your certificate', pick: 'Choose a picture or PDF', kinds: 'JPG, PNG, WebP or PDF, up to 10 MB and 2 pages', making: 'Preparing the file…', change: 'Change', pdf: 'PDF file', image: 'Picture',
            look: 'Make sure the whole certificate shows and the words are clear.', keep: 'We delete the file as soon as we finish checking. We keep only the SSM number, the expiry date and the date we checked.', send: 'Send certificate', sending: 'Sending…',
            sent: 'Certificate sent. We will check it and contact you on WhatsApp.', waiting: 'Being checked', got: 'We have your certificate', gotText: 'We contact you on WhatsApp after checking. Until then you can still change this file.', swap: 'Change the file',
            badKind: 'Choose a JPG, PNG, WebP or PDF file.', tooBig: 'This file is larger than 10 MB. Take a normal picture or choose a smaller PDF.', tooLong: 'This PDF has more than 2 pages. Send only the certificate, not Business Information.', badPdf: "This PDF can't be opened. Take a picture of the certificate and send that.", badImage: "This picture can't be read. Take the picture of the certificate again.",
            notSent: 'Not sent. Check your internet, then try again.', down: 'The certificate can not be sent right now. Try again later.',
            refused: 'Please send your SSM certificate again', refusedTag: 'Not approved', gone: 'We have deleted the last file.', again: 'Upload again',
            reasons: { blurry: 'The picture is blurry. Take it again in good light, with the whole certificate in the picture.', expired: 'That certificate has expired. Renew it with SSM, then send the new one.', mismatch: "The name or number does not match your shop's details.", ic: 'The file shows an IC number. Send only the certificate page.', other: 'That file is not an SSM registration certificate. See the example on the upload page.', unchecked: 'We deleted the file because we had not checked it in 30 days. Please send it again.' },
            todo: 'To do', left: (n) => `${n} day${n === 1 ? '' : 's'} left`, lapsed: 'Expired', upload: 'Upload certificate', uploadNew: 'Upload new certificate',
            first: 'Upload your SSM certificate', firstText: 'We now check the certificate of every partner shop. Your card stays up.', latest: 'Send your latest SSM certificate', latestText: 'We need to check it again. Your card stays up.',
            endsOn: (d) => `Your SSM certificate expires on ${d}`, renew: 'Renew it with SSM, then upload the new certificate here.', endedOn: (d) => `Your SSM certificate expired on ${d}`, stillUp: 'Your card is still up. We may take it down if we do not get a new certificate.',
            row: { none: 'Not checked yet', asked: 'Needs another check', until: (d) => `Valid until ${d}`, checked: (d) => `Checked on ${d}`, expired: (d) => `Expired on ${d}` }, go: 'Upload', update: 'Update', see: 'See',
            both: 'Your page and certificate are being checked'
        }
    };

    // The example, after the order and wording of a real Form D: a made-up
    // shop, marked CONTOH. Grey shapes stand where SSM's logo, stamp, QR code
    // and signature are; we never show those.
    function example() {
        const INK = '#1d1a17', GREY = '#8d867b', BLUE = '#4a5a86', RUST = '#a34d08', PAPER = '#fffdf6';
        const serif = 'font-family="Georgia, \'Times New Roman\', serif"';
        const wide = (n) => (n ? ` textLength="${n}" lengthAdjust="spacingAndGlyphs"` : '');
        const mid = (y, text, size, weight = 400, n = 0) => `<text x="170" y="${y}" ${serif} font-size="${size}" font-weight="${weight}" fill="${INK}" text-anchor="middle"${wide(n)}>${text}</text>`;
        const line = (y, text, x = 30) => `<text x="${x}" y="${y}" ${serif} font-size="11.5" fill="${INK}">${text}</text>`;
        const bold = (y, text, n) => `<text x="30" y="${y}" ${serif} font-size="12.5" font-weight="700" fill="${INK}"${wide(n)}>${text}</text>`;
        const corner = (x, y) => `<rect x="${x}" y="${y}" width="12" height="12" fill="${PAPER}" stroke="${BLUE}" stroke-width="1.5"/><rect x="${x + 3.5}" y="${y + 3.5}" width="5" height="5" fill="${BLUE}"/>`;
        const grey = `fill="#f0ebe0" stroke="${GREY}" stroke-dasharray="3 3"`;
        const stand = (shape, x, y, text) => `${shape}<text x="${x}" y="${y}" font-size="9.5" fill="${GREY}" text-anchor="middle">${text}</text>`;
        const mark = (n, x, y, w, h) => `<g class="sm-mark" style="--i:${n}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${RUST}" fill-opacity=".07" stroke="${RUST}" stroke-width="2"/><circle cx="${x + w}" cy="${y + h / 2}" r="12" fill="${RUST}" stroke="${PAPER}" stroke-width="2.5"/><text x="${x + w}" y="${y + h / 2 + 4.7}" font-size="13.5" font-weight="700" fill="${PAPER}" text-anchor="middle">${n}</text></g>`;
        return `<svg viewBox="0 0 340 390" class="sm-cert" font-family="Geist, system-ui, sans-serif" aria-hidden="true">
<rect width="340" height="390" rx="4" fill="${PAPER}"/><rect x="14" y="14" width="312" height="362" fill="none" stroke="${BLUE}" stroke-width="2"/>${corner(8, 8)}${corner(320, 8)}${corner(8, 370)}${corner(320, 370)}
<text x="170" y="225" transform="rotate(-50 170 200)" font-size="82" font-weight="700" fill="#6b6459" fill-opacity=".14" text-anchor="middle" letter-spacing="3">CONTOH</text>
${stand(`<rect x="130" y="28" width="80" height="30" rx="4" ${grey}/>`, 170, 46.5, 'Logo SSM')}
<text x="170" y="74" font-size="9.5" font-weight="700" fill="${INK}" text-anchor="middle">FORM D (RULE 13)</text>
${mid(95, 'CERTIFICATE OF REGISTRATION', 13.5, 700)}${mid(111, 'THE REGISTRATION OF BUSINESSES ACT 1956', 10.5, 700)}
${mid(134, 'This is to certify that the Business carried on under the name', 10)}
${mid(158, 'KEDAI KOMPUTER CONTOH', 14, 700, 200)}${mid(184, 'REGISTRATION NO. : 202601012345', 12.5, 700, 226)}
${line(213, 'has this day been registered until')}${bold(234, '31 DECEMBER 2027', 122)}${line(234, 'in accordance with the', 188)}
${line(255, 'provisions of the Act, with its principal place of')}${line(271, 'business at')}${bold(291, '12, JALAN CONTOH, 56100 CHERAS', 232)}
${line(312, 'Dated at CONTOH this 1 JANUARY 2026.')}
${stand(`<circle cx="58" cy="344" r="20" ${grey}/>`, 58, 347.5, 'Cop')}${stand(`<rect x="94" y="324" width="40" height="40" rx="3" ${grey}/>`, 114, 347.5, 'Kod QR')}${stand(`<path d="M202 350h104" stroke="${GREY}" stroke-dasharray="3 3"/>`, 254, 363, 'Tandatangan')}
${mark(1, 62, 142, 230, 23)}${mark(2, 49, 169, 256, 22)}${mark(3, 24, 219, 148, 21)}${mark(4, 24, 276, 258, 21)}</svg>`;
    }

    // ------------------------------------------- one picture from a file ---
    const refuse = (word) => Object.assign(new Error(word), { word });
    const within = (promise, ms) => new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('too slow')), ms);
        promise.finally(() => clearTimeout(timer)).then(resolve, reject);
    });

    // Each page as large as asked, one under the other.
    async function drawPages(doc, side) {
        const pages = [];
        for (let n = 1; n <= doc.numPages; n++) {
            const page = await doc.getPage(n);
            const { width, height } = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({ scale: side / Math.max(width, height) });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(viewport.width);
            canvas.height = Math.round(viewport.height);
            await page.render({ canvas, viewport }).promise;
            pages.push(canvas);
        }
        const all = document.createElement('canvas');
        all.width = Math.max(...pages.map((c) => c.width));
        all.height = pages.reduce((sum, c) => sum + c.height, 0);
        const g = all.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, all.width, all.height);
        let y = 0;
        for (const c of pages) { g.drawImage(c, 0, y); y += c.height; }
        return all;
    }

    // One colour all over: the reader leaves out what it can't draw, and says
    // nothing.
    function empty(canvas) {
        const small = document.createElement('canvas');
        small.width = small.height = 64;
        const g = small.getContext('2d', { willReadFrequently: true });
        g.drawImage(canvas, 0, 0, 64, 64);
        const { data } = g.getImageData(0, 0, 64, 64);
        for (let i = 4; i < data.length; i += 4) if (Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 12) return false;
        return true;
    }

    // Mozilla's pdf.js, downloaded only when a PDF is chosen. No eval and no
    // WebAssembly: the site's security header allows neither.
    async function fromPdf(file) {
        const reader = await import(PDFJS + 'pdf.min.js');
        reader.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
        const job = reader.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWasm: false, wasmUrl: PDFJS, isEvalSupported: false, enableXfa: false, verbosity: 0 });
        try {
            const doc = await job.promise;
            if (doc.numPages > MAX_PAGES) throw refuse('tooLong');
            for (const side of SIDES) {
                const canvas = await drawPages(doc, side);
                if (empty(canvas)) break;
                const out = await window.ReviewPhoto.jpeg(canvas);
                if (out) return { canvas, out };
            }
            throw refuse('badPdf');
        } finally {
            job.destroy();
        }
    }

    // { out: the JPEG to send, thumb, kind } or an error with the word to show.
    async function prepare(file) {
        if (file.size > MAX_FILE) throw refuse('tooBig');
        const start = new Uint8Array(await file.slice(0, 5).arrayBuffer()); // a phone may give no type
        const pdf = String.fromCharCode(...start) === '%PDF-' || file.type === 'application/pdf';
        if (!pdf && file.type && !/^image\/(jpe?g|pjpeg|png|webp)$/.test(file.type)) throw refuse('badKind');
        let made;
        try {
            made = await (pdf ? within(fromPdf(file), PATIENCE) : window.ReviewPhoto.shrink(file, SIDES));
        } catch (e) {
            throw e.word ? e : refuse(pdf ? 'badPdf' : 'badImage');
        }
        const small = document.createElement('canvas');
        const scale = 252 / made.canvas.width; // the box is 84 pixels wide
        small.width = 252;
        small.height = Math.max(1, Math.min(600, Math.round(made.canvas.height * scale)));
        small.getContext('2d').drawImage(made.canvas, 0, 0, 252, Math.round(made.canvas.height * scale));
        return { out: made.out, thumb: small.toDataURL('image/jpeg', 0.7), kind: pdf ? 'pdf' : 'image', name: file.name };
    }

    // kit: the page's own parts (h, icon, button, badge, call), and what it
    // knows now: lang(), me(), day(date), daysTo(date), open().
    window.RakanSsm = (kit) => {
        const { h, icon, button, badge } = kit;
        let last = null; // the file sent on this visit, for its name
        const words = () => WORDS[kit.lang()];
        const cert = () => kit.me().certificate; // null: the API does not ask for one yet
        const waiting = () => cert().state === 'waiting';
        const refused = () => cert().state === 'rejected';
        const done = () => waiting() || ['valid', 'soon'].includes(cert().due); // enough for a new shop
        const until = () => cert().expiresOn && kit.day(cert().expiresOn);

        const fileBox = (file, ...more) => h('div', { cls: 'sm-file' }, h('span', { cls: 'sm-thumb' }, h('img', { src: file.thumb, alt: '' })),
            h('span', { cls: 'sm-fn' }, h('b', null, file.name), h('small', null, words()[file.kind])), ...more);

        // What went wrong last time, with a way back to the upload if asked.
        function refusedCard(acts) {
            const w = words();
            const { reason } = cert();
            return h('section', { cls: 'rs-card is-no' }, h('div', { cls: 'rs-line' }, h('h2', null, w.refused), badge(w.refusedTag, 'no', 'warn')),
                h('p', null, w.reasons[reason] || w.reasons.other), reason !== 'unchecked' && h('p', { cls: 'rs-n' }, w.gone), acts);
        }

        // [tag, tone, icon, title, text, button] for a shop that must act.
        function need() {
            const w = words();
            const { due } = cert();
            if (due === 'soon') return [w.left(kit.daysTo(cert().expiresOn)), 'wait', 'clock', w.endsOn(until()), w.renew, w.uploadNew];
            if (due === 'expired') return [w.lapsed, 'no', 'warn', w.endedOn(until()), w.stillUp, w.uploadNew];
            return due === 'asked' ? [w.todo, 'wait', 'doc', w.latest, w.latestText, w.upload] : [w.todo, 'wait', 'doc', w.first, w.firstText, w.upload];
        }

        return {
            on: () => !!cert(),
            done,
            refused,
            step: () => (done() ? (waiting() ? words().sentStep : words().okStep(until())) : refused() ? words().backStep : words().step),
            again: () => words().again,
            see: () => (waiting() ? words().see : null),
            reviewTitle: () => (cert() && waiting() ? words().both : null),

            // Above the checklist, or above "being checked" when the page was
            // sent: what is in the way, or null.
            held(sent) {
                if (!cert() || done()) return null;
                const w = words();
                const go = (text) => button(text, 'btn-primary rs-big', kit.open);
                if (refused()) return refusedCard(sent && go(w.again));
                if (!sent) return null;
                const [tag, tone, shape, title, , act] = need();
                return h('section', { cls: 'rs-card' }, h('div', { cls: 'rs-line' }, h('h2', null, title), badge(tag, tone, shape)), h('p', null, w.why), go(act));
            },

            // At the top of a live shop's page, or null. Never put off.
            reminder() {
                if (!cert() || waiting() || cert().due === 'valid') return null;
                const w = words();
                const back = refused();
                const [tag, tone, shape, title, text, act] = back ? [w.refusedTag, 'no', 'warn', w.refused, w.reasons[cert().reason] || w.reasons.other, w.again] : need();
                return h('section', { cls: 'rs-box rs-ssm' + (tone === 'no' ? ' is-no' : ''), 'aria-label': w.title },
                    h('div', { cls: 'rs-ssm-t' }, badge(tag, tone, shape), h('h2', null, title), h('p', null, text), back && cert().reason !== 'unchecked' && h('p', { cls: 'rs-n' }, w.gone), button(act, 'btn-primary', kit.open)),
                    h('span', { cls: 'rs-mascot', 'aria-hidden': 'true', 'data-pal': 'talk' }, h('img', { src: '/assets/brand/mascot-talk.webp', alt: '' }), h('canvas')));
            },

            // The row under "Maklumat lain": [text, is it a problem, button].
            row() {
                const w = words();
                const { due, checkedOn, reason } = cert();
                if (waiting()) return [w.waiting, false, w.see];
                if (refused()) return [w.reasons[reason] || w.reasons.other, true, w.go];
                if (due === 'expired') return [w.row.expired(until()), true, w.go];
                if (due === 'none' || due === 'asked') return [w.row[due], false, w.go];
                return [until() ? w.row.until(until()) : w.row.checked(kit.day(checkedOn)), false, due === 'soon' ? w.go : w.update];
            },

            // The upload page. swap: change a file that still waits.
            page(p, touch, swap) {
                const w = words();
                const top = [...p.back, h('h1', null, w.title)];
                const keep = h('p', { cls: 'rs-n sm-keep' }, icon('lock'), h('span', null, w.keep));
                if (waiting() && !swap) {
                    return [...top, h('section', { cls: 'rs-card' }, h('div', { cls: 'rs-line' }, h('h2', null, w.got), badge(w.waiting, 'wait', 'clock')), h('p', null, w.gotText),
                        last && fileBox(last), button(w.swap, 'btn-secondary', () => kit.open(true))), keep];
                }
                const picture = h('div', { cls: 'sm-pic', role: 'img', 'aria-label': w.example });
                picture.innerHTML = example();

                let file = null; // ready to send
                const input = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,application/pdf', cls: 'sr-only', tabindex: '-1', 'aria-label': w.pick });
                const pick = () => input.click();
                const drop = button([icon('up'), h('b', null, w.pick)], 'sm-drop', pick, { 'aria-describedby': 'sm-kinds sm-error' });
                const kinds = h('p', { id: 'sm-kinds', cls: 'rs-n' }, w.kinds);
                const error = h('p', { id: 'sm-error', cls: 'rs-error', role: 'alert' });
                const change = button(w.change, 'rs-link', pick, { 'aria-describedby': 'sm-error' });
                const ready = h('div', { hidden: true });
                const [line, go] = p.send(w.send, w.sending, () => file.out, async (out) => {
                    try {
                        await kit.call('certificate', out);
                    } catch (e) {
                        const text = { 0: w.notSent, 413: w.badImage, 422: w.badImage, 503: w.down }[e.status];
                        throw text ? Object.assign(e, { text }) : e;
                    }
                    last = file;
                    await p.done(w.sent);
                });
                go.hidden = true;

                input.addEventListener('change', async () => {
                    const chosen = input.files[0];
                    input.value = '';
                    if (!chosen) return;
                    error.textContent = '';
                    const from = file ? change : drop;
                    const label = [...from.childNodes];
                    drop.disabled = change.disabled = go.disabled = true;
                    from.textContent = w.making;
                    try {
                        file = await prepare(chosen);
                        ready.replaceChildren(fileBox(file, change), h('p', { cls: 'sm-look' }, w.look));
                        ready.hidden = go.hidden = false;
                        drop.hidden = kinds.hidden = true;
                        touch();
                    } catch (e) {
                        if (!e.word) throw e; // a mistake of ours
                        error.textContent = w[e.word]; // what was ready before stays
                    } finally {
                        from.replaceChildren(...label);
                        drop.disabled = change.disabled = go.disabled = false;
                    }
                    if (ready.isConnected) (file ? change : drop).focus({ preventScroll: true });
                    if (file && !error.textContent) go.scrollIntoView({ block: 'nearest' });
                });

                return [...top, refused() ? refusedCard() : h('p', { cls: 'rs-n' }, kit.me().state === 'draft' ? w.why : w.whyLive),
                    h('section', { cls: 'rs-card' }, h('h2', null, w.need), h('div', { cls: 'sm-eg' }, picture, h('ol', null, w.marks.map(([a, b], i) => h('li', { 'data-n': String(i + 1) }, h('b', null, a), h('small', null, b))))),
                        h('p', { cls: 'sm-co' }, w.company), h('p', { cls: 'sm-only' }, icon('warn'), h('span', null, w.only))),
                    h('section', { cls: 'rs-card sm-yours' }, h('h2', null, w.yours), input, drop, kinds, ready, error), line, go, keep];
            }
        };
    };
    window.RakanSsm.reasons = (lang) => WORDS[lang].reasons; // the bell gives the same ones
})();
