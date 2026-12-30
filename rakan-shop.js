/* A partner shop's own page, /rakan (design: docs/superpowers/specs/
   2026-12-24-rakan-accounts-design.md, Part B). Login, the page a new shop
   fills in, and later changes. Small changes go live at once; the rest waits
   for the owner. The API checks everything again and always works on the shop
   that is logged in; the checks here only save a trip. Text a shop typed is
   put on the page as text, never as HTML. */
(function () {
    'use strict';
    const { DAYS, week, hoursFrom, phone, phoneOk, apart, codeFrom, today } = window.RakanCommon;
    const SERVICES = ['windows', 'ssd', 'ram', 'battery', 'screen', 'keyboard', 'cleaning', 'data', 'used-check', 'software'];
    const LABELS = ['front', 'counter', 'service', 'laptops', 'parts', 'other'];
    const PARTS = ['name', 'services', 'photos', 'offer', 'links']; // these wait for the owner
    const STEPS = ['name', 'hours', 'services', 'photos']; // needed before a page can be sent, with the certificate (rakan-ssm.js)
    const EXTRA = 'offer'; // the shop's choice, last on the checklist
    const CLOSING_DAYS = 120;

    const WORDS = {
        ms: {
            daysLeft: (n) => (n > 0 ? `, ${n} hari lagi` : n === 0 ? ', hari terakhir' : ''), freeTo: (d) => `Percuma hingga ${d}`, paidTo: (d) => `Dibayar hingga ${d}`,
            peek: 'Beginilah pelajar nampak kad anda', fullCard: 'Buka kad penuh', shopSays: (c) => (c ? `Kod ${c}` : ''), close: 'Tutup', byQuote: 'Ikut sebut harga', shutToday: 'Tutup hari ini', shutUntil: (d) => `Tutup hingga ${d}`, mark: 'Kedai rakan',
            openToday: 'Kedai dibuka hari ini', shutNow: 'Kedai ditutup hari ini', openSwitch: 'Buka hari ini', away: 'Cuti lebih lama? Pilih tarikh',
            later: 'Nanti', allGood: 'Semuanya kemas', allGoodText: 'Tiada apa yang perlu dibuat hari ini.',
            soon: (n) => (n > 0 ? `Tinggal ${n} hari lagi` : n === 0 ? 'Hari terakhir kad anda' : 'Tempoh kad anda telah tamat'), soonText: (d) => `Tarikh akhir ialah ${d}. Mahu terus dipaparkan?`,
            tipOffer: 'Tambah tawaran pelajar', tipOfferText: 'Tawaran nampak terus pada kad, sebelum pelajar membukanya.', tipOfferGo: 'Tambah tawaran',
            tipPhotos: 'Tambah foto kedai', tipPhotosText: 'Tunjukkan kaunter dan ruang servis, supaya pelajar kenal kedai anda.', tipPhotosGo: 'Tambah foto',
            tipLinks: 'Ada laman web atau media sosial?', tipLinksText: 'Letak di kad anda, supaya pelajar boleh tengok kerja anda sebelum datang.', tipLinksGo: 'Tambah pautan',
            linksNote: 'Semua kotak tidak wajib. Kami semak pautan baharu dahulu, kemudian ia keluar pada kad anda.', linksFb: 'Nama halaman, atau pautan ke halaman itu.', linksLook: 'Beginilah pada kad anda. Tekan untuk cuba.', linksNone: 'Belum ada pautan.',
            linksOff: 'Pautan yang dibuang hilang dari kad serta-merta.', linksBoth: 'Pautan yang dibuang hilang serta-merta. Yang baharu kami semak dahulu.', linksGone: 'Pautan sudah dibuang dari kad anda.',
            tipWeb: 'Ada laman web?', tipWebText: 'Letak lencana SiswaSpecs di situ. Bila ditekan, kad anda dibuka.', tipWebGo: 'Ambil lencana',
            private: 'Jumlah sahaja, kami tidak tahu siapa yang menekan', quiet: 'Belum ada yang menekan kad anda. Nombor WhatsApp, arah dan panggilan akan muncul di sini.', big: { whatsapp: 'WhatsApp', directions: 'Arah ke kedai', phone: 'Panggilan' }, more: (n) => `${n} lebih daripada bulan lalu`, before: (n) => `Bulan lalu ${n}`, lastMonth: 'Bulan lalu',
            changeCard: 'Ubah kad anda', changeNote: 'Foto, harga, tawaran, nama dan pautan kami semak dahulu. Kad lama kekal sehingga lulus.', tile: { photos: 'Foto', services: 'Harga', offer: 'Tawaran', hours: 'Waktu' }, ask: 'Tanya', showCode: 'Pelajar tunjuk kod di kedai', todayHours: (h) => `Hari ini ${h}`, others: 'Maklumat lain', webRow: 'Lencana laman web', webRowText: 'Untuk laman web anda', term: 'Sambung tempoh', termText: 'Kami ingatkan 30 hari sebelum tamat', termNow: 'Minta sekarang',
            openDays: 'Hari buka', opens: 'Buka', closes: 'Tutup', differ: 'Hari yang berbeza', addDay: 'Tambah hari…', sameAgain: (d) => `Buang waktu ${d}`, webSee: 'Lihat kod',
            title: 'Halaman rakan', other: 'English', loading: 'Memuatkan…', retry: 'Cuba lagi', save: 'Simpan', saving: 'Menyimpan…', sending: 'Menghantar…',
            noload: 'Halaman tidak dapat dimuatkan', noloadText: 'Semak sambungan internet anda, kemudian cuba lagi.',
            off: 'Halaman ini belum tersedia. Cuba lagi nanti.', nosave: 'Tidak dapat disimpan. Apa yang anda isi masih di sini. Cuba lagi.', noanswer: 'Tidak dapat dihantar. Semak sambungan internet anda, kemudian cuba lagi.', busy: 'Terlalu banyak cubaan. Tunggu seminit, kemudian cuba lagi.',
            stale: 'Halaman ini telah berubah di tempat lain, jadi kami muatkan semula. Semak dan cuba lagi.', expired: 'Sila log masuk semula.',
            login: 'Log masuk rakan', number: 'Nombor telefon', password: 'Kata laluan', enter: 'Log masuk', entering: 'Log masuk…', forgot: 'Lupa kata laluan?',
            wrong: 'Nombor atau kata laluan tidak betul. Cuba lagi.', paused: 'Terlalu banyak cubaan. Cuba lagi dalam 15 minit.',
            notyet: 'Belum jadi rakan?', apply: 'Mohon di sini', applyHref: '/jadi-rakan.html', privacy: 'Dasar privasi', privacyHref: '/privasi.html', show: 'Lihat', hide: 'Sorok',
            first: 'Tetapkan kata laluan', firstFor: (n, p) => `Untuk ${n}. Selepas ini anda log masuk dengan ${p}.`, yourShop: 'kedai anda', newPassword: 'Kata laluan baharu', atLeast: 'Sekurang-kurangnya 10 aksara.', keep: 'Simpan dan teruskan',
            dead: 'Pautan ini tidak sah lagi', deadText: 'Pautan hanya boleh digunakan sekali, dalam masa 3 hari.', newLink: 'Minta pautan baharu', back: 'Kembali ke log masuk',
            lost: 'Lupa kata laluan', lostText: 'Masukkan nombor yang anda guna untuk log masuk. Admin akan semak dan hantar pautan baharu melalui WhatsApp.',
            asked: 'Permintaan dihantar', askedText: 'Jika nombor ini berdaftar, admin akan hantar pautan baharu melalui WhatsApp. Ini tidak automatik, jadi biasanya ambil masa sehingga 1 hari.', askedOld: 'Kata laluan lama masih boleh digunakan sehingga anda tetapkan yang baharu.',
            badPhone: 'Nombor ini tidak lengkap. Contoh: 012-345 6789',
            logout: 'Log keluar', noName: 'Kedai anda',
            waiting: 'Menunggu', live: 'Dipaparkan', rejected: 'Ditolak', notSent: 'Belum dihantar', notLive: 'Belum dipaparkan', ended: 'Tamat',
            seeCard: 'Lihat kad seperti pelajar', shopsHref: '/#/explore/shops/',
            farShop: 'Tiada kampus dalam senarai kami berada dalam 10 km dari kedai anda. Pelajar melihat kad ini apabila mereka cari kawasan anda atau guna lokasi sendiri berdekatan kedai anda. Kedai anda tetap ada dalam senarai penuh.',
            goOn: 'Minta sambung', goOnAsked: 'Anda sudah minta sambung. Kami akan hubungi anda melalui WhatsApp.',
            over: 'Kerjasama telah tamat', overText: (d) => `Kad anda tidak lagi dipaparkan sejak ${d}. Kedai anda kekal dalam senarai biasa, percuma.`, stopped: 'Tempoh kad anda telah tamat', stoppedText: (d) => `Tarikh akhir ialah ${d}. Kad anda tidak dipaparkan sekarang.`, overKeep: 'Anda masih boleh melihat jumlah lama di sini.',
            month: 'Bulan ini', kinds: { open: 'kad dibuka', whatsapp: 'WhatsApp', directions: 'Arah', phone: 'Telefon', code: 'kod dilihat', website: 'laman web dibuka', social: 'media sosial dibuka' },
            still: 'Harga masih betul?', stillText: (d) => `Kali terakhir disahkan ${d}.`, yes: 'Ya, masih betul', changePrice: 'Ubah harga', thanks: 'Terima kasih. Harga disahkan hari ini.',
            now: 'Terus dipaparkan', dayOff: 'Kedai anda tidak buka pada hari ini.', open: 'Buka', closed: 'Tutup',
            closedTodayText: 'Pelajar nampak “Tutup hari ini” pada kad anda. Kad kembali biasa selepas tengah malam.', closedUntil: (d) => `Ditutup hingga ${d}`, closedUntilText: (d) => `Pelajar nampak “Tutup hingga ${d}” pada kad anda. Kad kembali biasa selepas hari itu.`, planned: (a, b) => `Tarikh tutup: ${a} hingga ${b}.`,
            web: 'Lencana untuk laman web anda', webText: 'Tunjuk kepada pelawat bahawa anda rakan SiswaSpecs. Bila ditekan, kedai anda dibuka di SiswaSpecs.', webSize: 'Saiz', webLang: 'Bahasa', webColour: 'Warna', webPick: { kad: 'Kad', kecil: 'Kecil', ms: 'Melayu', en: 'Inggeris', cerah: 'Cerah', gelap: 'Gelap' },
            webPeek: 'Pratonton', webCopy: 'Salin kod', webCopied: 'Kod disalin. Sekarang tampal di laman web anda.', webByHand: 'Kod sudah dipilih. Salin dengan tangan.', webHow: 'Cara letak', webSteps: ['Salin kod.', 'Dalam penyunting laman web anda, tambah blok “HTML” atau “Embed” di tempat yang anda mahu.', 'Tampal kod, kemudian simpan.'], webAfter: 'Tawaran dikemas kini sendiri. Lencana hilang sendiri bila kedai anda tidak lagi dipaparkan.',
            change: 'Minta ubah', requested: 'Diminta',
            part: { name: 'Nama kedai', hours: 'Waktu buka', phone: 'Nombor telefon', services: 'Servis dan harga', photos: 'Foto', offer: 'Tawaran pelajar', address: 'Alamat', number: 'Nombor WhatsApp', certificate: 'Sijil SSM', links: 'Laman web dan media sosial' },
            none: 'Belum diisi', noOffer: 'Tiada tawaran', nServices: (n, c) => `${n} servis` + (c ? `, ${c} harga berubah` : ''), nPhotos: (n) => `${n} foto`, offerIs: (o) => `${o.ms}, kod ${o.code}`,
            undo: 'Batalkan perubahan', undoAsk: 'Batalkan semua perubahan yang belum diluluskan?', undoYes: 'Ya, batalkan', undoNo: 'Jangan', undone: 'Perubahan dibatalkan.',
            changes: 'Perubahan anda', rejectedNote: 'Kad anda masih dipaparkan seperti sebelum ini. Perubahan anda masih tersimpan.', rejectedNew: 'Apa yang anda isi masih tersimpan. Betulkan, kemudian hantar semula.', fix: (p) => `Betulkan ${p.toLowerCase()}`,
            unsent: 'Perubahan belum dihantar', unsentText: (l) => `${l}. Pelajar masih nampak kad lama.`, send: 'Hantar untuk semakan', sendNote: 'Kad lama kekal dipaparkan sehingga kami luluskan.', setupNote: 'Anda hantar semuanya sekali apabila halaman anda siap.', sent: 'Dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.', saved: 'Disimpan.', savedLive: 'Disimpan. Pelajar nampak sekarang.', same: 'Tiada apa yang berubah.',
            setup: 'Lengkapkan halaman anda', setupCount: (n, all) => `${n} daripada ${all} siap. Kad anda belum dilihat pelajar.`, step: { name: 'Nama yang pelajar nampak pada kad', hours: 'Hari dan waktu kedai dibuka', services: 'Pilih servis dan tulis harga bermula', photos: 'Sekurang-kurangnya foto depan kedai', offer: 'Tidak wajib. Satu tawaran dengan satu kod' }, fill: 'Isi', edit: 'Ubah', done: 'Siap', next: (p) => `Sambung: ${p}`, needOwner: 'Kami perlu melengkapkan kawasan kedai dahulu. Beritahu kami melalui WhatsApp.',
            review: 'Halaman anda sedang disemak', reviewText: 'Kami hubungi anda melalui WhatsApp selepas semakan. Tempoh percuma bermula apabila kad anda dipaparkan.', reviewSteps: ['Dihantar', 'Kami semak', 'Dipaparkan'], reviewEdit: 'Lihat atau ubah apa yang dihantar',
            home: 'Kembali ke halaman kedai', leave: 'Keluar tanpa menyimpan?', leaveYes: 'Keluar', leaveNo: 'Terus mengisi',
            nameHint: 'Tulis seperti pada papan tanda.', needName: 'Isi nama kedai.',
            hoursNote: 'Tetapkan sekali untuk semua hari, kemudian ubah hari yang berbeza sahaja.', days: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'], from: (d) => `${d}, buka`, to: (d) => `${d}, tutup`, badHours: 'Waktu tutup mesti selepas waktu buka, pada hari yang sama.', needDay: 'Pilih sekurang-kurangnya satu hari.', liveNote: 'Terus dipaparkan selepas disimpan.',
            phoneNote: 'Untuk butang Telefon pada kad. Kosongkan jika anda tidak mahu butang ini.',
            priceNote: 'Tulis harga upah paling rendah yang pelajar bayar, tanpa alat ganti.', priceOf: (s) => `Harga ${s}`, quote: 'Ikut sebut harga', needPrice: 'Isi harga atau tandakan “Ikut sebut harga”.', fullPrice: 'Tulis ringgit penuh sahaja, contohnya 50.', needService: 'Pilih sekurang-kurangnya satu servis.', addService: 'Tambah servis', remove: 'Buang', removeOf: (s) => `Buang ${s}`,
            services: ['Format dan pasang Windows', 'Pasang SSD', 'Tambah RAM', 'Tukar bateri', 'Tukar skrin', 'Tukar papan kekunci', 'Cuci dan tukar pes haba', 'Pulihkan data', 'Periksa laptop terpakai', 'Bantuan perisian'],
            photoTitle: 'Foto kedai', photoNote: 'Foto utama perlu menunjukkan papan tanda. Ia muncul pada kad sebelum dibuka.', labels: ['Depan kedai', 'Kaunter', 'Ruang servis', 'Laptop dijual', 'Alat ganti', 'Lain-lain'], ofFive: (n) => `${n} daripada 5 foto`, pickMain: 'Pilih foto utama', main: 'Foto utama', changeMain: 'Tukar foto utama', cancel: 'Batal', pick: 'Pilih', makeMain: (l) => `Jadikan ${l} foto utama`, dropPhoto: (l) => `Buang foto ${l}`, labelOf: (n) => `Label foto ${n}`, addPhoto: 'Tambah foto', adding: 'Menambah foto…', dropped: (l) => `Foto ${l} dibuang.`, putBack: 'Kembalikan', photoCare: 'Elakkan wajah pelanggan, skrin dengan data peribadi dan poster harga.', badPhoto: 'Foto ini tidak dapat dibaca. Pilih foto JPG, PNG atau WebP.', needPhoto: 'Tambah sekurang-kurangnya satu foto.', noPhotos: 'Foto tidak dapat ditambah sekarang. Cuba lagi nanti.', noPreview: 'Tiada pratonton',
            offerNote: 'Tidak wajib. Pelajar tunjuk kod ini di kedai. Jika tiada tawaran, kosongkan semua ruangan.', offerMs: 'Tawaran', offerEg: '10% diskaun upah servis', offerEn: 'Tawaran dalam bahasa Inggeris (tidak wajib)', offerEnEg: '10% off labour', code: 'Kod', codeHint: '3 hingga 12 huruf besar dan nombor sahaja.', needOffer: 'Isi tawaran.', needCode: 'Isi kod, 3 hingga 12 huruf dan nombor.',
            closing: 'Tarikh tutup', closingNote: 'Untuk cuti atau hari kedai tidak dibuka. Kad anda memberitahu pelajar, dan kembali biasa selepas hari terakhir.', firstDay: 'Hari pertama', lastDay: 'Hari terakhir', needDates: 'Pilih kedua-dua tarikh.', badDates: 'Hari terakhir mesti hari ini atau kemudian, dan tidak sebelum hari pertama.', farDates: 'Pilih hari terakhir dalam masa 120 hari dari sekarang.', clear: 'Buang tarikh tutup', cleared: 'Tarikh tutup dibuang.',
            askAddress: 'Minta ubah alamat', askAddressNote: 'Kami semak alamat baharu, kemudian ubah kad dan kedudukan pada peta.', current: 'Sekarang', newAddress: 'Alamat baharu', linkAddress: 'Tulis alamat penuh, bukan pautan. Tandakan lokasi pada peta di bawah.', needPin: 'Tandakan lokasi baharu di peta.', needAddress: 'Isi alamat baharu, tidak lebih 300 aksara.',
            noShop: 'Tiada kedai fizikal', area: 'Kawasan servis', state: 'Negeri', pickState: 'Pilih negeri', needArea: 'Isi kawasan servis.', needState: 'Pilih negeri.',
            // A partner without premises: these words instead.
            goes: {
                shutToday: 'Tiada servis hari ini', shutUntil: (d) => `Tiada servis hingga ${d}`,
                openToday: 'Anda beri servis hari ini', shutNow: 'Tiada servis hari ini', openSwitch: 'Ada servis hari ini', open: 'Servis', closed: 'Cuti', dayOff: 'Anda tidak beri servis pada hari ini.', noName: 'Perniagaan anda',
                closedTodayText: 'Pelajar nampak “Tiada servis hari ini” pada kad anda. Kad kembali biasa selepas tengah malam.', closedUntil: (d) => `Tiada servis hingga ${d}`, closedUntilText: (d) => `Pelajar nampak “Tiada servis hingga ${d}” pada kad anda. Kad kembali biasa selepas hari itu.`, planned: (a, b) => `Tarikh tiada servis: ${a} hingga ${b}.`,
                tipPhotos: 'Tambah foto kerja anda', tipPhotosText: 'Tunjukkan kerja dan alat anda, supaya pelajar lebih yakin.', quiet: 'Belum ada yang menekan kad anda. Nombor WhatsApp dan panggilan akan muncul di sini.', showCode: 'Pelajar tunjuk kod semasa berjumpa',
                overText: (d) => `Kad anda tidak lagi dipaparkan sejak ${d}.`, needOwner: 'Kami perlu melengkapkan kawasan servis dahulu. Beritahu kami melalui WhatsApp.',
                part: { name: 'Nama perniagaan', hours: 'Waktu servis', address: 'Kampus dan kawasan' }, step: { hours: 'Hari dan waktu anda beri servis', photos: 'Sekurang-kurangnya satu foto kerja anda' }, places: (area, n) => `${area}, ${n} kampus`,
                nameHint: 'Tulis seperti pada sijil SSM.', needName: 'Isi nama perniagaan.', openDays: 'Hari servis', opens: 'Mula', closes: 'Tamat', from: (d) => `${d}, mula`, to: (d) => `${d}, tamat`, badHours: 'Waktu tamat mesti selepas waktu mula, pada hari yang sama.',
                photoTitle: 'Foto kerja anda', photoNote: 'Foto utama muncul pada kad sebelum dibuka.', offerNote: 'Tidak wajib. Pelajar tunjuk kod ini semasa berjumpa. Jika tiada tawaran, kosongkan semua ruangan.',
                closing: 'Tarikh tiada servis', closingNote: 'Untuk cuti atau hari anda tidak beri servis. Kad anda memberitahu pelajar, dan kembali biasa selepas hari terakhir.', clear: 'Buang tarikh ini', cleared: 'Tarikh dibuang.',
                askAddress: 'Minta ubah kampus atau kawasan', askAddressNote: 'Kami semak dahulu. Kad anda kekal seperti sekarang sehingga kami luluskan.'
            },
            askNumber: 'Minta ubah nombor WhatsApp', askNumberNote: 'Kami telefon nombor lama untuk pengesahan sebelum mengubahnya. Kata laluan anda tetap sama.',
            numberBoth: 'Log masuk dan kad anda akan guna nombor baharu.', numberCall: 'Log masuk dan butang telefon pada kad akan guna nombor baharu.', numberLogin: 'Hanya log masuk akan guna nombor baharu.', callKeeps: (n) => `Nombor telefon pada kad kekal ${n}.`, chatKeeps: (n) => `WhatsApp pada kad kekal ${n}.`, cardKeeps: (n) => `Kad anda kekal ${n}.`,
            newNumber: 'Nombor baharu', askSend: 'Hantar permintaan', askSent: 'Permintaan dihantar. Kami akan hubungi anda melalui WhatsApp.'
        },
        en: {
            daysLeft: (n) => (n > 1 ? `, ${n} days left` : n === 1 ? ', 1 day left' : n === 0 ? ', last day' : ''), freeTo: (d) => `Free until ${d}`, paidTo: (d) => `Paid until ${d}`,
            peek: 'This is what students see', fullCard: 'Open the full card', shopSays: (c) => (c ? `Code ${c}` : ''), close: 'Close', byQuote: 'By quote', shutToday: 'Closed today', shutUntil: (d) => `Closed until ${d}`, mark: 'Partner shop',
            openToday: 'Your shop is open today', shutNow: 'Your shop is closed today', openSwitch: 'Open today', away: 'Away for longer? Choose dates',
            later: 'Later', allGood: 'All in order', allGoodText: 'Nothing to do today.',
            soon: (n) => (n > 1 ? `${n} days left` : n === 1 ? '1 day left' : n === 0 ? "Your card's last day" : "Your card's time has ended"), soonText: (d) => `The last day is ${d}. Want to stay on the site?`,
            tipOffer: 'Add a student offer', tipOfferText: 'It shows on the card, before a student opens it.', tipOfferGo: 'Add an offer',
            tipPhotos: 'Add shop photos', tipPhotosText: 'Show the counter and the service area, so students know your shop.', tipPhotosGo: 'Add photos',
            tipLinks: 'Have a website or social media?', tipLinksText: 'Put it on your card, so students can see your work before they come.', tipLinksGo: 'Add links',
            linksNote: 'Every box is optional. We check new links first, then they show on your card.', linksFb: 'The page name, or a link to that page.', linksLook: 'This is how it looks on your card. Tap to try.', linksNone: 'No links yet.',
            linksOff: 'A link you remove leaves the card at once.', linksBoth: 'A link you remove leaves the card at once. We check the new ones first.', linksGone: 'The link is off your card.',
            tipWeb: 'Have a website?', tipWebText: 'Put the SiswaSpecs badge on it. A tap opens your card.', tipWebGo: 'Get the badge',
            private: "Totals only, we don't know who tapped", quiet: 'Nobody has tapped your card yet. WhatsApp, directions and calls will show here.', big: { whatsapp: 'WhatsApp', directions: 'Directions', phone: 'Calls' }, more: (n) => `${n} more than last month`, before: (n) => `Last month ${n}`, lastMonth: 'Last month',
            changeCard: 'Change your card', changeNote: 'We check photos, prices, offers, the name and links first. The old card stays until then.', tile: { photos: 'Photos', services: 'Prices', offer: 'Offer', hours: 'Hours' }, ask: 'Ask', showCode: 'Students show the code', todayHours: (h) => `Today ${h}`, others: 'Other details', webRow: 'Website badge', webRowText: 'For your own website', term: 'Continue', termText: 'We remind you 30 days before it ends', termNow: 'Ask now',
            openDays: 'Opening days', opens: 'Opens', closes: 'Closes', differ: 'Days that differ', addDay: 'Add a day…', sameAgain: (d) => `Remove the hours of ${d}`, webSee: 'See the code',
            title: 'Partner page', other: 'Bahasa Melayu', loading: 'Loading…', retry: 'Try again', save: 'Save', saving: 'Saving…', sending: 'Sending…',
            noload: "The page couldn't be loaded", noloadText: 'Check your internet connection, then try again.',
            off: "This page isn't available yet. Try again later.", nosave: "Couldn't save. What you filled in is still here. Try again.", noanswer: "Couldn't send. Check your internet connection, then try again.", busy: 'Too many tries. Wait a minute, then try again.',
            stale: 'This page was changed somewhere else, so we loaded it again. Check it and try again.', expired: 'Please log in again.',
            login: 'Partner login', number: 'Phone number', password: 'Password', enter: 'Log in', entering: 'Logging in…', forgot: 'Forgot your password?',
            wrong: 'Wrong number or password. Try again.', paused: 'Too many tries. Try again in 15 minutes.',
            notyet: 'Not a partner yet?', apply: 'Apply here', applyHref: '/jadi-rakan.html#english', privacy: 'Privacy notice', privacyHref: '/privasi.html#english', show: 'Show', hide: 'Hide',
            first: 'Set a password', firstFor: (n, p) => `For ${n}. After this you log in with ${p}.`, yourShop: 'your shop', newPassword: 'New password', atLeast: 'At least 10 characters.', keep: 'Save and continue',
            dead: 'This link no longer works', deadText: 'A link can be used once, within 3 days.', newLink: 'Ask for a new link', back: 'Back to login',
            lost: 'Forgot password', lostText: 'Enter the number you log in with. Our admin will check it and send a new link on WhatsApp.',
            asked: 'Request sent', askedText: 'If this number is registered, our admin will send a new link on WhatsApp. This is not automatic, so it usually takes up to 1 day.', askedOld: 'Your old password still works until you set a new one.',
            badPhone: 'This number is not complete. Example: 012-345 6789',
            logout: 'Log out', noName: 'Your shop',
            waiting: 'Waiting', live: 'Live', rejected: 'Rejected', notSent: 'Not sent', notLive: 'Not live', ended: 'Ended',
            seeCard: 'See the card as a student', shopsHref: '/en/#/explore/shops/',
            farShop: 'No campus on our list is within 10 km of your shop. Students see this card when they search for your area or use their own location near your shop. Your shop is still in the full list.',
            goOn: 'Ask to continue', goOnAsked: 'You have asked to continue. We will contact you on WhatsApp.',
            over: 'The partnership has ended', overText: (d) => `Your card has not been shown since ${d}. Your shop stays in the ordinary list, for free.`, stopped: "Your card's time has ended", stoppedText: (d) => `The last day was ${d}. Your card is not shown now.`, overKeep: 'You can still see your old totals here.',
            month: 'This month', kinds: { open: 'card opened', whatsapp: 'WhatsApp', directions: 'Directions', phone: 'Calls', code: 'code shown', website: 'website opened', social: 'social media opened' },
            still: 'Are the prices still right?', stillText: (d) => `Last confirmed on ${d}.`, yes: 'Yes, still right', changePrice: 'Change prices', thanks: 'Thank you. Prices confirmed today.',
            now: 'Shown at once', dayOff: 'Your shop is not open on this day.', open: 'Open', closed: 'Closed',
            closedTodayText: 'Students see “Closed today” on your card. It goes back to normal after midnight.', closedUntil: (d) => `Closed until ${d}`, closedUntilText: (d) => `Students see “Closed until ${d}” on your card. It goes back to normal after that day.`, planned: (a, b) => `Closing dates: ${a} to ${b}.`,
            web: 'Badge for your website', webText: 'Show visitors that you are a SiswaSpecs partner. A tap opens your shop on SiswaSpecs.', webSize: 'Size', webLang: 'Language', webColour: 'Colour', webPick: { kad: 'Card', kecil: 'Small', ms: 'Malay', en: 'English', cerah: 'Light', gelap: 'Dark' },
            webPeek: 'Preview', webCopy: 'Copy code', webCopied: 'Code copied. Now paste it into your website.', webByHand: 'The code is selected. Copy it by hand.', webHow: 'How to add it', webSteps: ['Copy the code.', 'In your website editor, add an “HTML” or “Embed” block where you want the badge.', 'Paste the code, then save.'], webAfter: 'The offer updates by itself. The badge disappears by itself when your shop is no longer shown.',
            change: 'Ask to change', requested: 'Asked',
            part: { name: 'Shop name', hours: 'Opening hours', phone: 'Phone number', services: 'Services and prices', photos: 'Photos', offer: 'Student offer', address: 'Address', number: 'WhatsApp number', certificate: 'SSM certificate', links: 'Website and social media' },
            none: 'Not filled in yet', noOffer: 'No offer', nServices: (n, c) => (n === 1 ? '1 service' : `${n} services`) + (c ? `, ${c} ${c === 1 ? 'price' : 'prices'} changed` : ''), nPhotos: (n) => (n === 1 ? '1 photo' : `${n} photos`), offerIs: (o) => `${o.en || o.ms}, code ${o.code}`,
            undo: 'Cancel the changes', undoAsk: 'Cancel every change that is not approved yet?', undoYes: 'Yes, cancel them', undoNo: 'Keep them', undone: 'Changes cancelled.',
            changes: 'Your changes', rejectedNote: 'Your card is still shown as before. Your changes are kept here.', rejectedNew: 'What you filled in is kept. Fix it, then send it again.', fix: (p) => `Fix ${p.toLowerCase()}`,
            unsent: 'Changes not sent yet', unsentText: (l) => `${l}. Students still see the old card.`, send: 'Send for checking', sendNote: 'The old card stays up until we approve.', setupNote: 'You send everything once, when your page is ready.', sent: 'Sent. We will check it and contact you on WhatsApp.', saved: 'Saved.', savedLive: 'Saved. Students see it now.', same: 'Nothing changed.',
            setup: 'Complete your page', setupCount: (n, all) => `${n} of ${all} ready. Students can't see your card yet.`, step: { name: 'The name students see on the card', hours: 'The days and times you open', services: 'Choose services and write starting prices', photos: 'At least a photo of the shop front', offer: 'Optional. One offer with one code' }, fill: 'Fill in', edit: 'Change', done: 'Ready', next: (p) => `Continue: ${p}`, needOwner: "We need to add your shop's area first. Tell us on WhatsApp.",
            review: 'Your page is being checked', reviewText: 'We contact you on WhatsApp after checking. The free period starts when your card is shown.', reviewSteps: ['Sent', 'We check', 'Shown'], reviewEdit: 'See or change what you sent',
            home: 'Back to the shop page', leave: 'Leave without saving?', leaveYes: 'Leave', leaveNo: 'Keep filling in',
            nameHint: 'Write it as on the shop sign.', needName: 'Enter the shop name.',
            hoursNote: 'Set it once for every day, then change only the days that differ.', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], from: (d) => `${d}, opens`, to: (d) => `${d}, closes`, badHours: 'Closing time must be after opening time, on the same day.', needDay: 'Tick at least one day.', liveNote: 'Shown at once after saving.',
            phoneNote: "For the Call button on the card. Leave it empty if you don't want this button.",
            priceNote: 'Write the lowest labour price a student pays, without parts.', priceOf: (s) => `Price, ${s}`, quote: 'By quote', needPrice: 'Enter a price or tick “By quote”.', fullPrice: 'Whole ringgit only, for example 50.', needService: 'Choose at least one service.', addService: 'Add a service', remove: 'Remove', removeOf: (s) => `Remove ${s}`,
            services: ['Format and install Windows', 'Install an SSD', 'Add RAM', 'Replace the battery', 'Replace the screen', 'Replace the keyboard', 'Clean and change thermal paste', 'Recover data', 'Check a used laptop', 'Software help'],
            photoTitle: 'Shop photos', photoNote: 'The main photo should show the shop sign. It appears on the card before it is opened.', labels: ['Shop front', 'Counter', 'Service area', 'Laptops for sale', 'Parts', 'Other'], ofFive: (n) => `${n} of 5 photos`, pickMain: 'Choose the main photo', main: 'Main photo', changeMain: 'Change main photo', cancel: 'Cancel', pick: 'Choose', makeMain: (l) => `Make ${l} the main photo`, dropPhoto: (l) => `Remove photo ${l}`, labelOf: (n) => `Label of photo ${n}`, addPhoto: 'Add a photo', adding: 'Adding the photo…', dropped: (l) => `Photo ${l} removed.`, putBack: 'Put it back', photoCare: "Avoid customers' faces, screens with personal data and price posters.", badPhoto: "This photo can't be read. Choose a JPG, PNG or WebP photo.", needPhoto: 'Add at least one photo.', noPhotos: "Photos can't be added right now. Try again later.", noPreview: 'No preview',
            offerNote: 'Optional. Students show this code in the shop. If you have no offer, leave every box empty.', offerMs: 'Offer in Malay', offerEg: '10% diskaun upah servis', offerEn: 'Offer in English (optional)', offerEnEg: '10% off labour', code: 'Code', codeHint: '3 to 12 capital letters and numbers only.', needOffer: 'Enter the offer.', needCode: 'Enter a code of 3 to 12 letters and numbers.',
            closing: 'Closing dates', closingNote: 'For holidays or days the shop is not open. Your card tells students, and goes back to normal after the last day.', firstDay: 'First day', lastDay: 'Last day', needDates: 'Choose both dates.', badDates: 'The last day must be today or later, and not before the first day.', farDates: 'Choose a last day within 120 days from now.', clear: 'Remove the closing dates', cleared: 'Closing dates removed.',
            askAddress: 'Ask to change the address', askAddressNote: 'We check the new address, then change the card and the position on the map.', current: 'Now', newAddress: 'New address', linkAddress: 'Write the full address, not a link. Mark the location on the map below.', needPin: 'Mark the new location on the map.', needAddress: 'Enter the new address, at most 300 characters.',
            noShop: 'No physical shop', area: 'Service area', state: 'State', pickState: 'Choose the state', needArea: 'Enter the service area.', needState: 'Choose the state.',
            goes: {
                shutToday: 'No service today', shutUntil: (d) => `No service until ${d}`,
                openToday: 'You give service today', shutNow: 'No service today', openSwitch: 'Service today', open: 'Working', closed: 'Day off', dayOff: 'You give no service on this day.', noName: 'Your business',
                closedTodayText: 'Students see “No service today” on your card. It goes back to normal after midnight.', closedUntil: (d) => `No service until ${d}`, closedUntilText: (d) => `Students see “No service until ${d}” on your card. It goes back to normal after that day.`, planned: (a, b) => `No service: ${a} to ${b}.`,
                tipPhotos: 'Add photos of your work', tipPhotosText: 'Show your work and your tools, so students can trust you.', quiet: 'Nobody has tapped your card yet. WhatsApp and calls will show here.', showCode: 'Students show the code when you meet',
                overText: (d) => `Your card has not been shown since ${d}.`, needOwner: 'We need to add your service area first. Tell us on WhatsApp.',
                part: { name: 'Business name', hours: 'Service hours', address: 'Campuses and area' }, step: { hours: 'The days and times you give service', photos: 'At least one photo of your work' }, places: (area, n) => `${area}, ${n === 1 ? '1 campus' : `${n} campuses`}`,
                nameHint: 'Write it as on the SSM certificate.', needName: 'Enter the business name.', openDays: 'Service days', opens: 'Starts', closes: 'Ends', from: (d) => `${d}, starts`, to: (d) => `${d}, ends`, badHours: 'The end must be after the start, on the same day.',
                photoTitle: 'Photos of your work', photoNote: 'The main photo appears on the card before it is opened.', offerNote: 'Optional. Students show this code when you meet. If you have no offer, leave every box empty.',
                closing: 'Dates without service', closingNote: 'For holidays or days you give no service. Your card tells students, and goes back to normal after the last day.', clear: 'Remove these dates', cleared: 'Dates removed.',
                askAddress: 'Ask to change campuses or area', askAddressNote: 'We check it first. Your card stays as it is until we approve.'
            },
            askNumber: 'Ask to change the WhatsApp number', askNumberNote: 'We call the old number to confirm before we change it. Your password stays the same.',
            numberBoth: 'Your login and your card will use the new number.', numberCall: 'Your login and the call button on your card will use the new number.', numberLogin: 'Only your login will use the new number.', callKeeps: (n) => `The phone number on your card stays ${n}.`, chatKeeps: (n) => `WhatsApp on your card stays ${n}.`, cardKeeps: (n) => `Your card keeps ${n}.`,
            newNumber: 'New number', askSend: 'Send the request', askSent: 'Request sent. We will contact you on WhatsApp.'
        }
    };

    const box = document.getElementById('rs');
    const switcher = document.getElementById('rs-lang');
    const menu = document.getElementById('rs-menu');
    const [menuLang, menuOut] = menu.querySelectorAll('button');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const store = {
        get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* remembered for this visit only */ } }
    };
    const LANG = 'siswaSpecs_rakanLang';
    let lang = store.get(LANG) === 'en' ? 'en' : 'ms';
    let w = WORDS[lang];
    let me = null;          // what /rakan-api/me said last
    let draw = null;        // draws the page on screen again, in the other language
    let editing = null;     // the part being changed: { dirty, leave }
    const SEEN = 'siswaSpecs_rakanServis'; // set once the shop has been through its services
    let peek = false;       // a new shop is looking at what it sent

    // ------------------------------------------------------- small parts ---
    const SHAPES = {
        eye: '<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800"/>',
        reveal: '<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800"/><path class="rs-slash" pathLength="1" d="M4 4l16 16"/>',
        chat: '<path d="M4 20l1.300-4A8 8 0 1 1 8.500 19z"/>',
        swap: '<path d="M4 8.500h15M15 4.500l4 4-4 4M20 15.500H5M9 11.500l-4 4 4 4"/>',
        pin: '<path d="M12 21s-7-6.200-7-11a7 7 0 0 1 14 0c0 4.800-7 11-7 11z"/><circle cx="12" cy="10" r="2.500"/>',
        phone: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
        tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.500" cy="8.500" r="1.200"/>',
        back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
        next: '<path d="M9 6l6 6-6 6"/>',
        tick: '<path pathLength="1" d="M5 12.500l4.500 4.500L19 7.500"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        ok: '<circle cx="12" cy="12" r="9"/><path pathLength="1" d="M8 12.500l2.800 2.800L16 9.500"/>',
        no: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
        pen: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        close: '<path d="M6 6l12 12M18 6L6 18"/>',
        shop: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6"/>',
        toolbox: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M8 8V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13.500h18M10.500 12v3h3v-3"/>',
        web: '<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>',
        globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.600 2.600 3.900 5.600 3.900 9s-1.300 6.400-3.900 9c-2.600-2.600-3.900-5.600-3.900-9S9.400 5.600 12 3z"/>',
        now: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
        doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h4"/>',
        up: '<path d="M12 16V5M7 9l5-5 5 5M4 20h16"/>',
        lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
        warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.01"/>'
    };
    function icon(shape) {
        const node = document.createElement('span');
        node.className = 'rs-i';
        node.setAttribute('aria-hidden', 'true');
        node.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SHAPES[shape]}</svg>`;
        return node;
    }
    // Strings go in as text. onclick and other on* props are listeners.
    function h(tag, props, ...children) {
        const node = document.createElement(tag);
        for (const [k, v] of Object.entries(props || {})) {
            if (v == null || v === false) continue;
            if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
            else if (k in node && k !== 'list' && typeof v !== 'string') node[k] = v;
            else node.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : v);
        }
        node.append(...children.flat().filter((c) => c != null && c !== false));
        return node;
    }
    const button = (text, cls, onclick, props) => h('button', { type: 'button', cls, onclick, ...props }, text);
    const badge = (text, tone, shape) => h('span', { cls: 'rs-badge is-' + tone }, icon(shape), text);
    const note = (text) => text && h('p', { cls: 'rs-n' }, text);
    let serial = 0;

    function field(label, { value = '', hint, type = 'text', extra, ...rest } = {}) {
        const id = 'rs-' + ++serial;
        const error = h('p', { id: id + '-e', cls: 'rs-error', hidden: true });
        const input = h('input', { id, type, 'aria-describedby': (hint ? id + '-h ' : '') + id + '-e', ...rest });
        input.value = value;
        const complain = (text) => {
            error.textContent = text || '';
            error.hidden = !text;
            if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
        };
        input.addEventListener('input', () => complain(''));
        const node = h('div', { cls: 'rs-field' }, h('label', { for: id }, label), extra ? extra(input) : input,
            hint && h('small', { id: id + '-h' }, hint), error);
        return { node, input, complain, get value() { return input.value.trim(); } };
    }
    function password(label, props) {
        return field(label, {
            type: 'password', maxlength: '200', ...props,
            extra: (input) => {
                const eye = button(icon('reveal'), 'rs-eye', () => {
                    const on = input.type === 'password';
                    input.type = on ? 'text' : 'password';
                    eye.classList.toggle('is-on', on);
                    eye.setAttribute('aria-label', `${on ? w.hide : w.show} ${label.toLowerCase()}`);
                }, { 'aria-label': `${w.show} ${label.toLowerCase()}` });
                return h('span', { cls: 'rs-pw' }, input, eye);
            }
        });
    }
    const tick = (label, props) => {
        const input = h('input', { type: 'checkbox', ...props });
        return { node: h('label', { cls: 'rs-tick' }, input, h('span', null, label)), input };
    };
    // A question under a button, for something that throws work away.
    function confirm(text, yes, no, act) {
        const node = h('div', { cls: 'rs-ask', hidden: true });
        let from = null;
        const go = button(yes, 'btn-secondary rs-danger', act);
        node.append(h('p', null, h('strong', null, text)), h('div', { cls: 'rs-two' }, go,
            button(no, 'btn-secondary', () => { node.hidden = true; if (from) from.focus(); })));
        return { node, open(b) { from = b; node.hidden = false; go.focus(); } };
    }
    const doneLine = (text) => h('p', { cls: 'rs-done', role: 'status', tabindex: '-1' }, h('span', { cls: 'rs-ok' }, icon('tick')), h('strong', null, text));

    const utc = (iso) => new Date(iso + 'T00:00:00Z');
    const day = (iso, short) => utc(iso).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ms-MY', { timeZone: 'UTC', day: 'numeric', month: 'long', ...(short ? {} : { year: 'numeric' }) });
    const plus = (iso, n) => new Date(utc(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const serviceName = (key) => w.services[SERVICES.indexOf(key)] || key;
    const labelName = (key) => w.labels[LABELS.indexOf(key)] || w.labels[5];

    // ----------------------------------------------------------- requests ---
    async function call(path, body) {
        const file = body instanceof Blob;
        const stop = new AbortController();
        const timer = setTimeout(() => stop.abort(), file ? 60000 : 20000);
        try {
            const r = await fetch('/rakan-api/' + path, body === undefined
                ? { credentials: 'same-origin', cache: 'no-store', signal: stop.signal }
                : { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: stop.signal,
                    headers: { 'X-Rakan': '1', 'Content-Type': file ? body.type : 'application/json' }, body: file ? body : JSON.stringify(body) });
            if (r.status === 204) return null;
            const data = await r.json().catch(() => ({}));
            if (!r.ok) throw Object.assign(new Error('refused'), { status: r.status, detail: data.detail });
            return data;
        } catch (e) {
            throw e.status ? e : Object.assign(new Error('no answer'), { status: 0 });
        } finally {
            clearTimeout(timer);
        }
    }
    const refresh = async () => { me = await call('me'); words(); };

    // One save at a time: every button waits, and comes back if it fails.
    async function run(node, busy, act) {
        const label = [...node.childNodes];
        const were = [...box.querySelectorAll('button'), menuOut].map((b) => [b, b.disabled]);
        const says = box.querySelector('.rs-says');
        if (says) says.textContent = '';
        for (const [b] of were) b.disabled = true;
        if (busy) node.textContent = busy;
        try {
            await act();
            menuOut.disabled = false;
        } catch (e) {
            for (const [b, off] of were) b.disabled = off;
            if (busy) node.replaceChildren(...label);
            trouble(e, node);
        }
    }
    function trouble(e, node) {
        if (!e.status && e.message !== 'no answer') throw e; // a mistake of ours, not the network's
        if (e.status === 401 && me) { me = null; return login(w.expired); }
        if (e.status === 409 && (e.detail === 'stale' || e.detail === 'ended')) return start(e.detail === 'stale' ? w.stale : '');
        const text = e.text || (e.detail === 'paused' ? w.paused : e.status === 429 ? w.busy : e.detail === 'photos not available' ? w.noPhotos : e.status === 503 ? w.off : me ? w.nosave : w.noanswer);
        say(text);
        if (node && node.isConnected) node.focus({ preventScroll: true });
    }
    function say(text) {
        const says = box.querySelector('.rs-says');
        if (!says) return;
        says.textContent = text;
        says.scrollIntoView({ block: 'nearest' });
    }

    // -------------------------------------------------------------- pages ---
    // again: draws this page in the other language; none, and there is no
    // switch, because something typed would be lost.
    function show(cls, children, { focus = true, again = null } = {}) {
        const inside = me && cls !== 'is-gate';
        draw = again;
        switcher.hidden = !again || !!inside;
        menu.hidden = !again || !inside;
        menu.open = false;
        bell.page(!!inside, !menu.hidden);
        box.className = 'rs ' + cls;
        box.replaceChildren(...children.flat().filter(Boolean));
        document.title = `${w.title} | SiswaSpecs`;
        if (!focus) return;
        window.scrollTo(0, 0);
        const target = box.querySelector('.rs-done, .celebrate') || box.querySelector('h1');
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
    }
    const says = () => h('p', { cls: 'rs-says', role: 'alert' });

    function turn(focus) {
        lang = lang === 'en' ? 'ms' : 'en';
        store.set(LANG, lang);
        words();
        if (draw) draw();
        focus.focus();
    }
    switcher.addEventListener('click', () => turn(switcher));
    menuLang.addEventListener('click', () => turn(menu.firstElementChild));
    menuOut.addEventListener('click', () => {
        if (editing && editing.dirty) { menu.open = false; return editing.ask(); }
        run(menuOut, null, async () => {
            await call('logout', {});
            me = editing = null;
            login();
        });
    });
    // Something typed would be lost in the other language.
    menu.addEventListener('toggle', () => { menuLang.hidden = !!(editing && editing.dirty); });
    document.addEventListener('click', (e) => { if (!menu.contains(e.target)) menu.open = false; });
    menu.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.firstElementChild.focus(); } });
    function words() {
        w = WORDS[lang];
        if (me && me.reach) w = { ...w, ...w.goes, part: { ...w.part, ...w.goes.part }, step: { ...w.step, ...w.goes.step } };
        document.documentElement.lang = lang;
        for (const b of [switcher, menuLang]) {
            b.textContent = w.other;
            b.lang = lang === 'en' ? 'ms' : 'en';
        }
        menuOut.textContent = w.logout;
        bell.words();
    }

    // --- logging in ---
    const LOGO = '<svg class="rs-logo" viewBox="280 205 470 407" aria-hidden="true"><g class="rs-laptop" fill="none" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M349 346V522q0 8 8 8H669q8 0 8-8V446"/><path pathLength="1" d="M296 556H452q6 0 9 6l4 7q3 6 9 6H551q6 0 9-6l4-7q3-6 9-6H729q4 0 3 5q-8 33-40 33H333q-32 0-40-33q-1-5 3-5Z"/></g><g class="rs-cap"><path d="M304 293 506 233q5-2 10 0L719 294q6 6 0 12L516 371q-5 2-10 0L304 306q-7-6 0-13Z"/><path d="M401 352 511 389 623 352V397q0 16-15 22L520 455q-9 4-18 0L416 419q-15-6-15-22Z"/><path class="rs-tassel" d="M686 304H698V378q14 20 14 34a20 20 0 0 1-40 0q0-14 14-34Z"/></g></svg>';
    function gate(again, title, ...children) {
        const form = h('form', { cls: 'rs-card rs-gate', novalidate: true, method: 'post' });
        form.innerHTML = LOGO;
        form.append(h('h1', null, title), ...children.filter(Boolean));
        form.addEventListener('submit', (e) => e.preventDefault());
        show('is-gate', [form], { again });
        return form;
    }
    function shake(form) {
        const logo = form.querySelector('.rs-logo');
        logo.classList.remove('is-wrong');
        logo.getBoundingClientRect(); // so the same shake can play again
        logo.classList.add('is-wrong');
    }

    function login(text = '') {
        const number = field(w.number, { type: 'tel', placeholder: '012-345 6789', autocomplete: 'username', maxlength: '30' });
        const pass = password(w.password, { autocomplete: 'current-password' });
        const go = h('button', { cls: 'btn-primary rs-big' }, w.enter);
        const line = says();
        const form = gate(() => login(), w.login, line, number.node, pass.node, go,
            button(w.forgot, 'rs-link', () => forgot()),
            h('p', { cls: 'rs-n' }, w.notyet + ' ', h('a', { href: w.applyHref }, w.apply)));
        if (text) line.textContent = text;
        form.addEventListener('submit', () => {
            if (go.disabled) return;
            const bad = !phoneOk(number.value) ? number : !pass.input.value ? pass : null;
            if (!phoneOk(number.value)) number.complain(w.badPhone);
            if (bad) return bad.input.focus();
            run(go, w.entering, async () => {
                try {
                    await call('login', { phone: number.value, password: pass.input.value });
                } catch (e) {
                    if (e.status !== 401) throw e;
                    shake(form);
                    throw Object.assign(e, { status: 400, text: w.wrong });
                }
                await start();
            });
        });
    }

    function forgot() {
        const number = field(w.number, { type: 'tel', placeholder: '012-345 6789', autocomplete: 'username', maxlength: '30' });
        const go = h('button', { cls: 'btn-primary rs-big' }, w.newLink);
        const form = gate(forgot, w.lost, h('p', null, w.lostText), says(), number.node, go, button(w.back, 'rs-link', () => login()));
        form.addEventListener('submit', () => {
            if (go.disabled) return;
            if (!phoneOk(number.value)) { number.complain(w.badPhone); return number.input.focus(); }
            run(go, w.sending, async () => { await call('forgot', { phone: number.value }); asked(); });
        });
    }
    const asked = () => gate(asked, w.asked, h('p', null, w.askedText), note(w.askedOld), button(w.back, 'rs-link', () => login()));
    const dead = () => gate(dead, w.dead, h('p', null, w.deadText), button(w.newLink, 'btn-primary rs-big', () => forgot()), button(w.back, 'rs-link', () => login()));

    const forget = () => history.replaceState(null, '', location.pathname); // the used code goes from the address
    async function first(code) {
        wait();
        let who;
        try { who = await call('link', { code }); } catch (e) {
            if (e.status === 410 || e.status === 422) { forget(); return dead(); }
            return failed(e, () => first(code));
        }
        const drawFirst = () => {
            const pass = password(w.newPassword, { autocomplete: 'new-password', hint: w.atLeast });
            const go = h('button', { cls: 'btn-primary rs-big' }, w.keep);
            // For the phone's password keeper: which login this password is for.
            const user = h('input', { type: 'text', autocomplete: 'username', cls: 'sr-only', tabindex: '-1', 'aria-hidden': 'true', readonly: true });
            user.value = phone(who.phone);
            const form = gate(drawFirst, w.first, h('p', null, w.firstFor(who.shopName || w.yourShop, phone(who.phone))), says(), user, pass.node, go,
                h('p', { cls: 'rs-n' }, h('a', { href: w.privacyHref, target: '_blank', rel: 'noopener' }, w.privacy)));
            form.addEventListener('submit', () => {
                if (go.disabled) return;
                if (pass.input.value.length < 10) { pass.complain(w.atLeast); return pass.input.focus(); }
                run(go, w.saving, async () => {
                    try { await call('password', { code, password: pass.input.value }); } catch (e) {
                        if (e.status === 410) { forget(); return dead(); }
                        throw e;
                    }
                    forget();
                    await start();
                });
            });
        };
        drawFirst();
    }

    // --- loading ---
    function wait() {
        show('is-waiting', [h('p', { cls: 'sr-only', role: 'status' }, w.loading), h('i'), h('i'), h('i')], { focus: false });
    }
    function failed(e, again) {
        const redraw = () => failed(e, again);
        show('', [h('section', { cls: 'rs-card' }, h('h1', null, w.noload), h('p', null, e.status === 503 ? w.off : e.status === 429 ? w.busy : w.noloadText), button(w.retry, 'btn-secondary', again))], { again: redraw });
    }
    async function start(text = '') {
        editing = null;
        peek = false;
        wait();
        try { await refresh(); } catch (e) {
            me = null;
            return e.status === 401 ? login() : failed(e, () => start());
        }
        home(text);
        if (text) say(text);
    }

    const Links = window.ShopLinks; // the shop's website and social accounts

    // The SSM certificate: its page, its step, its reminder (rakan-ssm.js).
    const ssm = window.RakanSsm({ h, icon, button, badge, call, lang: () => lang, me: () => me, day: (iso) => day(iso),
        daysTo: (iso) => Math.round((utc(iso) - utc(today())) / 86400000), open: (swap) => edit('certificate', swap === true) });
    const steps = () => (ssm.on() ? [...STEPS, 'certificate'] : STEPS);

    // The shop's other branches (rakan-branches.js).
    const branches = window.RakanBranches({ h, icon, button, badge, note, field, tick, confirm, call, run, say, refresh, picture, day, plus, hoursToday: (d) => hoursToday(d),
        w: () => w, lang: () => lang, me: () => me, dayOf: (days) => days[weekday()], closingDays: CLOSING_DAYS, hours: (raw, touch) => hoursForm(raw, touch),
        edit: (id) => edit('branch', id), start: () => start(),
        // After a save that stays on the page: the buttons work again.
        idle(dirty) { editing.dirty = dirty; for (const b of box.querySelectorAll('button')) b.disabled = false; } });

    // The bell (rakan-bell.js). What a notice leads to: a part to change, or a
    // place on the shop's home. m: the shop, which may be newer than the page.
    const SPOTS = { branches: '.br-panel', card: '.is-face', next: '.rs-next.is-soon', fix: '.rs-next.is-no, .rs-card.is-no' };
    const onSite = (m) => m.state !== 'draft' && m.canEdit;
    function canOpen(to, m) {
        if (to === 'card' || to === 'closing') return onSite(m);
        if (to === 'branches') return onSite(m) && !!m.branches && !m.reach;
        if (to === 'next') return onSite(m) && endsSoon(m);
        if (to === 'fix') return m.canEdit && !!m.rejectReason;
        return m.canEdit && (to !== 'certificate' || !!m.certificate);
    }
    const bell = window.RakanBell({ h, call, menu, lang: () => lang, me: () => me, reasons: () => window.RakanSsm.reasons(lang), can: canOpen,
        open(to, m) {
            if (menuOut.disabled) return; // something is being saved
            if (editing && editing.dirty) return editing.ask();
            if (m !== me) { me = m; words(); }
            if (EDITORS[to]) return edit(to);
            const see = { see: SPOTS[to] };
            if (editing) leave('', see); else home('', { calm: true, ...see });
        } });

    // ----------------------------------------------------- the shop's home ---
    const shopName = () => (me.live || me.draft).name || w.noName;
    const changed = (m = me) => (m.live ? PARTS.filter((k) => !same(m.draft[k], m.live[k])) : []);
    const daysLeft = (m) => (m.endsOn ? Math.round((utc(m.endsOn) - utc(today())) / 86400000) : null);
    // The next step is to say whether to go on: nothing refused or unsent comes first.
    const endsSoon = (m) => m.endsOn && daysLeft(m) <= 30 && !m.requests.includes('continue') && !m.rejectReason && !(!m.sentAt && changed(m).length);
    const partList = (keys) => keys.map((k, i) => (i ? w.part[k][0].toLowerCase() + w.part[k].slice(1) : w.part[k])).join(', ');
    // "50", "RM50", "1,200" and "50.00" are prices; 50.50 is not, and is never
    // read as 5050. Nothing else gives a number.
    const ringgit = (text) => { const m = /^(?:RM)?\s*(\d{1,4}|\d,\d{3})(?:\.00?)?$/i.exec(text.trim()); return m ? Number(m[1].replace(',', '')) : 0; };
    // Services from the application form have no price yet: not ready until
    // the shop has been through them.
    const ready = (k) => (k === 'certificate' ? ssm.done() : k === 'services' ? me.draft.services.length > 0 && (store.get(SEEN) || me.draft.services.some((s) => s.priceRm != null))
        : k === 'photos' ? me.draft.photos.length > 0 : !!me.draft[k]);

    function said(k) {
        const c = me.draft;
        if (k === 'hours') return window.ShopInfo.hoursText(c.hours, lang) || w.none;
        if (k === 'phone') return c.phone ? phone(c.phone) : w.none;
        if (k === 'certificate') return ssm.step();
        if (k === 'services') {
            const old = new Map((me.live ? me.live.services : []).map((s) => [s.key, s.priceRm]));
            return c.services.length ? w.nServices(c.services.length, me.live ? c.services.filter((s) => old.has(s.key) && old.get(s.key) !== s.priceRm).length : 0) : w.none;
        }
        if (k === 'photos') return c.photos.length ? w.nPhotos(c.photos.length) : w.none;
        if (k === 'offer') return c.offer ? w.offerIs(c.offer) : w.noOffer;
        if (k === 'links') return Links.kinds(c.links).map((x) => Links.names(lang)[x]).join(', ') || w.none;
        return c[k] || w.none;
    }

    // text: a line that says what was just done. fresh: the step just finished.
    // calm: drawn again after a small change, so nothing comes in or scrolls.
    // see: a part of it to point at.
    function home(text = '', { fresh = null, celebrate = false, warn = '', calm = false, see = null } = {}) {
        editing = null;
        const again = () => home();
        const live = onSite(me);
        const left = daysLeft(me);
        const until = live && me.endsOn && (me.plan === 'paid' ? w.paidTo : w.freeTo)(day(me.endsOn)) + w.daysLeft(left);
        const head = h('div', { cls: 'rs-head' }, h('h1', null, shopName()), live && badge(w.live, 'live', 'ok'), h('p', { cls: 'rs-n' }, until || me.draft.place));
        const top = [head, says(), text && h('section', { cls: 'rs-card' }, doneLine(text))];
        if (me.state === 'draft') {
            const sent = me.sentAt && !peek;
            show('is-home', [...top.slice(0, sent && celebrate ? 2 : 3), ssm.held(sent), sent ? checking(celebrate) : [rejectedCard(), checklist(fresh)]], { again });
        } else if (live) {
            const remind = ssm.reminder();
            const next = nextBox(left, !!remind);
            show('is-home is-shop' + (calm ? ' is-calm' : ''), [top, h('div', { cls: 'rs-grid' + (next ? '' : ' is-short') }, remind, faceBox(), todayBox(), next, totals(calm), changes(), branches.panel(), others(left))], { again, focus: !calm });
            if (!calm && window.Mascot) Mascot.watch((remind || next).querySelector('.rs-mascot')); // mascot.js: it moves for a while, then rests
        } else {
            show('is-home', [top, overCard(), totals()], { again });
        }
        if (warn) say(warn);
        if (see) window.RakanBell.point(box.querySelector(see));
    }
    const panel = (cls, ...children) => h('section', { cls: 'rs-box ' + cls }, ...children);

    // --- the card, as students see it ---
    const shutText = () => (!me.closedUntil ? '' : me.closedUntil === today() ? w.shutToday : w.shutUntil(day(me.closedUntil, true)));
    const offerText = (o) => o && ((lang === 'en' && o.en) || o.ms);
    function picture(id, alt = '') {
        const urls = me.photoUrls[id];
        if (!urls) return h('span', { cls: 'rs-nophoto' });
        const img = h('img', { src: urls.card, alt, decoding: 'async' });
        img.addEventListener('error', () => img.replaceWith(h('span', { cls: 'rs-nophoto' })));
        return img;
    }
    function face() {
        const c = me.live;
        const offer = offerText(c.offer);
        return [c.photos[0] ? picture(c.photos[0].id) : h('span', { cls: 'rs-nophoto' }),
            h('span', { cls: 'rs-gold' }, h('img', { src: '/assets/brand/logo-mark-rakan.svg', alt: '', width: 26, height: 22 }), h('span', null, w.mark, h('b', null, 'SiswaSpecs'))),
            h('span', { cls: 'rs-front' }, h('strong', null, c.name), me.reach && h('span', { cls: 'rs-noshop' }, icon('toolbox'), w.noShop),
                h('span', null, me.reach ? window.ShopInfo.around(c.place, lang) : c.place), shutText() && h('b', { cls: 'rs-shut' }, shutText()), offer && h('b', { cls: 'rs-offer' }, offer))];
    }
    function faceBox() {
        const open = () => fullCard();
        const node = panel('is-face', h('button', { type: 'button', cls: 'rs-face', onclick: open }, h('span', { cls: 'sr-only' }, w.fullCard + ': '), face()),
            h('div', { cls: 'rs-foot' }, h('span', { cls: 'rs-n' }, w.peek), button(w.fullCard, 'rs-link', open)));
        const words = w.farShop;
        if (!me.reach) window.ShopPin.isFar(me).then((far) => { if (far) node.append(h('p', { cls: 'rs-n rs-far' }, words)); });
        return node;
    }
    function fullCard() {
        const c = me.live;
        const from = document.activeElement;
        const node = h('dialog', { cls: 'rs-full', 'aria-label': shopName() }, h('div', { cls: 'rs-face' }, face()),
            h('div', { cls: 'rs-in' }, me.reach && h('p', null, window.ShopInfo.waysText(me.reach.ways, lang) + '.'), h('dl', null, c.services.map((s) => h('div', null, h('dt', null, serviceName(s.key)), h('dd', null, s.priceRm ? 'RM' + s.priceRm : w.byQuote)))),
                c.offer && note(`${offerText(c.offer)}. ${w.shopSays(c.offer.code)}`), note(window.ShopInfo.hoursText(c.hours, lang)), note(branches.places()), Links.line(c.links, { lang, shop: shopName() }),
                h('div', { cls: 'rs-links' }, button(w.close, 'btn-secondary', () => node.close()),
                    me.card && h('a', { href: w.shopsHref + encodeURIComponent(me.card.id), target: '_blank', rel: 'noopener' }, w.seeCard))));
        node.addEventListener('click', (e) => { if (e.target === node) node.close(); });
        node.addEventListener('close', () => { node.remove(); from.focus({ preventScroll: true }); });
        box.append(node);
        node.showModal();
    }

    // --- open or closed today ---
    function sign(open) {
        const node = h('span', { cls: 'rs-sign' + (open ? ' is-open' : ''), 'aria-hidden': 'true' });
        node.innerHTML = '<svg viewBox="0 0 60 16"><path d="M8 16L30 3l22 13" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
        node.append(h('b', null, open ? w.open : w.closed));
        return node;
    }
    const weekday = () => (utc(today()).getUTCDay() + 6) % 7;
    const hoursToday = (d) => window.ShopInfo.hoursText(`${DAYS[weekday()]} ${d.from}-${d.to}`, lang);
    function todayBox() {
        const until = me.closedUntil;
        const d = week(me.draft.hours)[weekday()];
        const open = !until && d.open;
        const title = open ? w.openToday : until && until !== today() ? w.closedUntil(day(until, true)) : w.shutNow;
        const text = open ? hoursToday(d) : !until ? w.dayOff : until === today() ? w.closedTodayText : w.closedUntilText(day(until, true));
        const flip = h('button', { type: 'button', cls: 'rs-switch', role: 'switch', 'aria-checked': String(open), onclick: () => run(flip, null, async () => {
            await call('closed-today', { closed: open });
            await refresh();
            home('', { calm: true });
            box.querySelector('.rs-switch, .rs-today button').focus({ preventScroll: true });
            box.querySelector('.rs-today [role=status]').textContent = box.querySelector('.rs-today h2').textContent;
        }) }, h('span', null, w.openSwitch), h('i', { 'aria-hidden': 'true' }));
        return panel('rs-today', branches.mainLine(), h('div', { cls: 'rs-line' }, h('div', null, h('h2', null, title), h('p', { cls: 'rs-n' }, text)), sign(open)),
            (d.open || until) && flip, button(w.away, 'rs-link', () => edit('closing')),
            !until && me.closedFrom && note(w.planned(day(me.closedFrom, true), day(me.closedTo, true))), h('p', { cls: 'sr-only', role: 'status' }));
    }

    // --- one next step, from the mascot. The only gold button here, unless
    // the certificate has to be sent: then what must be done stays, with a
    // plain button (second), and tips wait. ---
    const LATER = 'siswaSpecs_rakanNanti'; // tips put off, and until when
    const putOff = () => { try { return JSON.parse(store.get(LATER)) || {}; } catch (e) { return {}; } };
    const later = (k, until) => store.set(LATER, JSON.stringify({ ...putOff(), [k]: until }));
    function nextBox(left, second) {
        const gold = second ? 'btn-secondary' : 'btn-primary';
        const pal = () => h('span', { cls: 'rs-mascot', 'aria-hidden': 'true', 'data-pal': 'talk' }, h('img', { src: '/assets/brand/mascot-talk.webp', alt: '' }), h('canvas'));
        const make = (title, text, acts, cls = '') => panel('rs-next ' + cls, h('div', { cls: second ? '' : 'rs-says-it' }, h('div', null, h('h2', null, title), text), !second && pal()), acts);
        const say1 = (text) => h('p', null, text);
        const parts = changed();
        if (me.rejectReason) {
            return make(parts.length === 1 ? w.part[parts[0]] : w.changes, [badge(w.rejected, 'no', 'no'), say1(`“${me.rejectReason}”`), note(w.rejectedNote)],
                parts[0] && cancel(null, button(w.fix(w.part[parts[0]]), gold, () => edit(parts[0]))), 'is-no');
        }
        if (!me.sentAt && parts.length) {
            return make(w.unsent, say1(w.unsentText(partList(parts))), cancel(null, button(w.send, gold, (e) => run(e.currentTarget, w.sending, () => save({}, true)))));
        }
        if (endsSoon(me)) {
            return make(w.soon(left), say1(w.soonText(day(me.endsOn))), h('div', { cls: 'rs-acts' }, goOn(gold)), 'is-soon');
        }
        if (me.askPrices) {
            return make(w.still, say1(w.stillText(day(me.live.pricesOn))), h('div', { cls: 'rs-acts' }, button(w.yes, gold, (e) => run(e.currentTarget, w.saving, async () => {
                await call('prices-right', {});
                await refresh();
                home(w.thanks);
            })), button(w.changePrice, 'rs-link', () => edit('services'))));
        }
        if (second) return null;
        const off = putOff();
        const tip = [['offer', !me.draft.offer, w.tipOffer, w.tipOfferText, w.tipOfferGo], ['photos', me.draft.photos.length < 3, w.tipPhotos, w.tipPhotosText, w.tipPhotosGo],
            ['links', !Links.kinds(me.draft.links).length, w.tipLinks, w.tipLinksText, w.tipLinksGo], ['web', !!me.card, w.tipWeb, w.tipWebText, w.tipWebGo]].find(([k, wanted]) => wanted && !(off[k] >= today()));
        if (!tip) return make(w.allGood, say1(w.allGoodText));
        return make(tip[2], say1(tip[3]), h('div', { cls: 'rs-acts' }, button(tip[4], 'btn-primary', () => edit(tip[0])), button(w.later, 'rs-link', () => {
            later(tip[0], plus(today(), 30));
            home('', { calm: true });
            const title = box.querySelector('.rs-next h2');
            title.tabIndex = -1;
            title.focus({ preventScroll: true });
        })));
    }
    const goOn = (cls, ...text) => h('button', { type: 'button', cls, onclick: (e) => run(e.currentTarget, text.length ? null : w.sending, async () => {
        await call('requests', { kind: 'continue' });
        await refresh();
        home(w.askSent);
    }) }, ...(text.length ? text : [w.goOn]));
    function overCard() {
        const ended = me.state === 'ended';
        return h('section', { cls: 'rs-card' }, h('div', { cls: 'rs-line' }, h('h2', null, ended ? w.over : w.stopped), badge(ended ? w.ended : w.notLive, 'plain', 'close')),
            h('p', null, ended ? w.overText(day(me.endedOn)) : w.stoppedText(day(me.endsOn))), note(w.overKeep),
            me.requests.includes('continue') ? h('p', null, w.goOnAsked) : goOn('btn-primary rs-big'));
    }

    // --- this month, beside last month ---
    function totals(calm) {
        const now = me.taps.thisMonth;
        const last = me.taps.lastMonth;
        const node = panel('rs-month', h('div', { cls: 'rs-titles' }, h('h2', null, w.month), note(w.private)));
        if (me.canEdit && ![...Object.values(now), ...Object.values(last)].some(Boolean)) {
            node.append(h('p', null, w.quiet));
            return node;
        }
        const bar = (label, n, most) => {
            const i = h('i');
            i.style.width = `${n / most * 100}%`;
            return h('div', { cls: 'rs-bar1', 'aria-hidden': 'true' }, h('span', null, label), h('span', null, i), h('span', null, String(n)));
        };
        const icons = { whatsapp: 'chat', ...(me.reach ? {} : { directions: 'pin' }), phone: 'phone' };
        node.append(h('dl', { cls: 'rs-totals' + (me.reach ? ' is-two' : '') }, Object.keys(icons).map((k) => {
            const value = h('b', null, String(now[k]));
            if (!still.matches && now[k] > 1 && !calm) countUp(value, now[k]);
            const most = Math.max(now[k], last[k], 1);
            return h('div', null, h('dt', null, icon(icons[k]), w.big[k]), h('dd', null, value,
                now[k] > last[k] ? h('span', { cls: 'is-up' }, w.more(now[k] - last[k])) : h('span', null, w.before(last[k])), bar(w.month, now[k], most), bar(w.lastMonth, last[k], most)));
        })), h('p', { cls: 'rs-small' }, ['open', 'code', ...(me.live && Links.kinds(me.live.links).length ? ['website', 'social'] : [])].map((k) => h('span', null, h('b', null, String(now[k])), ' ' + w.kinds[k]))), branches.totals() || '');
        return node;
    }
    function countUp(node, n) {
        const began = performance.now();
        const step = (now) => {
            const part = Math.min(1, Math.max(0, (now - began) / 700));
            node.textContent = Math.round(n * (1 - (1 - part) ** 3));
            if (part < 1 && node.isConnected) requestAnimationFrame(step);
            else node.textContent = n;
        };
        requestAnimationFrame(step);
    }

    // --- what the shop can change ---
    const stateOf = (k) => (!changed().includes(k) ? null : me.sentAt ? badge(w.waiting, 'wait', 'clock') : me.rejectReason ? badge(w.rejected, 'no', 'no') : badge(w.notSent, 'plain', 'pen'));
    function changes() {
        const c = me.draft;
        const pictures = {
            photos: () => h('span', { cls: 'rs-three' }, c.photos.slice(0, 3).map((x) => picture(x.id)), c.photos.length < 3 && h('span', { cls: 'rs-plus' }, icon('plus'))),
            services: () => h('span', { cls: 'rs-list' }, c.services.slice(0, 3).map((s) => h('span', null, h('span', null, serviceName(s.key)), h('b', null, s.priceRm ? 'RM' + s.priceRm : w.ask)))),
            offer: () => (c.offer ? h('span', { cls: 'rs-ticket' }, offerText(c.offer), h('b', null, c.offer.code)) : h('span', { cls: 'rs-ticket is-none' }, w.tipOfferGo)),
            hours: () => h('span', { cls: 'rs-week' }, week(c.hours).map((d, i) => {
                const long = d.open ? (Number(d.to.slice(0, 2)) - Number(d.from.slice(0, 2))) * 7.5 : 0;
                const bar = h('i');
                bar.style.height = `${d.open ? Math.max(12, Math.min(72, long)) : 5}px`;
                return h('span', { cls: (d.open ? '' : 'is-off') + (i === weekday() ? ' is-now' : '') }, bar, w.days[i][0]);
            }))
        };
        const d = week(c.hours)[weekday()];
        const under = { photos: w.ofFive(c.photos.length), services: said('services'), offer: c.offer ? w.showCode : w.noOffer, hours: d.open ? w.todayHours(hoursToday(d).replace(/^[^\d]*/, '')) : w.dayOff };
        return [h('div', { cls: 'rs-titles rs-wide' }, h('h2', null, w.changeCard), note(w.changeNote), note(branches.tiles())),
            ...['photos', 'services', 'offer', 'hours'].map((k) => h('button', { type: 'button', cls: 'rs-box rs-tile', onclick: () => edit(k) },
                h('span', { cls: 'rs-view', 'aria-hidden': 'true' }, pictures[k]()),
                h('span', { cls: 'rs-under' }, h('span', { cls: 'rs-name' }, h('b', null, w.tile[k]), icon('next')), h('small', null, under[k]), k === 'hours' ? badge(w.now, 'wait', 'now') : stateOf(k)))),
            me.sentAt && changed().length ? h('div', { cls: 'rs-wide rs-waiting' }, cancel(note(w.sendNote))) : null].filter(Boolean);
    }
    function row(k, shape, title, value, tail) {
        return h('button', { type: 'button', cls: 'rs-row', onclick: () => edit(k) }, h('span', { cls: 'rs-ic' }, icon(shape)), h('span', null, h('b', null, title), h('small', null, value)), tail, icon('next'));
    }
    function certificateRow() {
        const [text, problem, act] = ssm.row();
        return row('certificate', 'doc', w.part.certificate, problem ? h('span', { cls: 'sm-no' }, text) : text, h('span', { cls: 'rs-go' }, act));
    }
    const waits = (shape, title, value) => h('div', { cls: 'rs-row' }, h('span', { cls: 'rs-ic' }, icon(shape)), h('span', null, h('b', null, title), h('small', null, value)), badge(w.requested, 'wait', 'clock'));
    function others(left) {
        const ask = (k, shape, value) => (me.requests.includes(k) ? waits(shape, w.part[k], value) : row(k, shape, w.part[k], value, h('span', { cls: 'rs-go' }, w.change)));
        const asked = me.requests.includes('continue');
        return panel('rs-wide', h('h2', null, w.others), h('div', { cls: 'rs-rows' }, row('name', 'shop', w.part.name, said('name'), stateOf('name')), row('phone', 'phone', w.part.phone, said('phone')),
            ask('address', 'pin', me.reach ? w.places(me.draft.place, me.reach.campuses.length) : me.address), ask('number', 'chat', phone(me.loginPhone)), me.card && row('web', 'web', w.webRow, w.webRowText), ssm.on() && certificateRow(),
            asked ? waits('clock', w.term, w.goOnAsked) : left !== null && left > 30 && goOn('rs-row', h('span', { cls: 'rs-ic' }, icon('clock')), h('span', null, h('b', null, w.term), h('small', null, w.termText)), h('span', { cls: 'rs-go' }, w.termNow)),
            row('links', 'globe', w.part.links, said('links'), stateOf('links'))));
    }

    // The badge for the shop's own website: a frame of /lencana, which the API
    // answers (docs/specs/partner-badge.md). The preview is that same page.
    const BADGE_TITLE = { ms: 'Kedai rakan SiswaSpecs', en: 'SiswaSpecs partner shop' };
    const BADGE_STYLE = 'border:0;color-scheme:light;max-width:100%';
    let pick = null; // what the shop chose, kept while the page is open
    function webPart(back) {
        pick = pick || { saiz: 'kad', bahasa: lang, warna: 'cerah' };
        const peek = h('div', { cls: 'rs-peek' });
        const code = h('pre', { cls: 'rs-code' });
        const told = h('p', { cls: 'rs-n', role: 'status' });
        const group = (key, label, values) => h('div', null, h('h3', null, label), h('div', { cls: 'rs-seg', role: 'group', 'aria-label': label },
            values.map((v) => button(w.webPick[v], '', () => { pick[key] = v; draw(); }, { 'data-v': v }))));
        const groups = [group('saiz', w.webSize, ['kad', 'kecil']), group('bahasa', w.webLang, ['ms', 'en'])];
        const colour = group('warna', w.webColour, ['cerah', 'gelap']);
        function draw() {
            const small = pick.saiz === 'kecil';
            const on = { ...pick, warna: small ? 'cerah' : pick.warna }; // the small one is gold only
            const src = '/lencana?' + new URLSearchParams({ kedai: me.card.id, ...on });
            const [width, height] = small ? ['180', '52'] : ['300', '185'];
            const title = BADGE_TITLE[on.bahasa];
            code.textContent = `<iframe src="https://siswaspecs.com${src.replace(/&/g, '&amp;')}" title="${title}" width="${width}" height="${height}" style="${BADGE_STYLE}" loading="lazy"></iframe>`;
            // A new frame each time: changing the address of one fills up the Back button.
            peek.replaceChildren(h('iframe', { src, title, width, height, style: BADGE_STYLE }));
            colour.hidden = small;
            for (const g of [...groups, colour]) for (const b of g.querySelectorAll('button')) b.setAttribute('aria-pressed', String(Object.values(on).includes(b.dataset.v)));
            told.textContent = '';
        }
        const see = h('details', null, h('summary', { cls: 'rs-link' }, w.webSee), code);
        const copy = button(w.webCopy, 'btn-primary rs-big', async () => {
            later('web', '9999'); // it has the badge: no need to offer it again
            try {
                await navigator.clipboard.writeText(code.textContent);
                told.textContent = w.webCopied;
            } catch (e) {
                see.open = true;
                getSelection().selectAllChildren(code);
                told.textContent = w.webByHand;
            }
        });
        draw();
        return [back, h('h1', null, w.web), note(w.webText), h('section', { cls: 'rs-card rs-web' }, h('div', { cls: 'rs-picks' }, groups, colour),
            h('h3', null, w.webPeek), peek, copy, told, h('h3', null, w.webHow), h('ol', null, w.webSteps.map((s) => h('li', null, s))), note(w.webAfter), see)];
    }

    // "Batalkan perubahan": back to what students see now.
    function cancel(before, beside) {
        const sure = confirm(w.undoAsk, w.undoYes, w.undoNo, (e) => run(e.currentTarget, w.saving, async () => {
            await call('discard', { rev: me.rev });
            await refresh();
            home(w.undone);
        }));
        const b = button(w.undo, beside ? 'btn-secondary' : 'rs-link', () => sure.open(b));
        return [before, beside ? h('div', { cls: 'rs-two' }, beside, b) : b, sure.node];
    }
    function rejectedCard() { // while a new shop fills in its page
        if (!me.rejectReason) return null;
        return h('section', { cls: 'rs-card is-no' }, h('div', { cls: 'rs-line' }, h('h2', null, w.changes), badge(w.rejected, 'no', 'no')),
            h('p', null, `“${me.rejectReason}”`), note(w.rejectedNew));
    }

    // --- a new shop ---
    function checklist(fresh) {
        const all = steps();
        const left = all.filter((k) => !ready(k));
        const back = (k) => k === 'certificate' && !ready(k) && ssm.refused();
        const go = left.length ? button(back(left[0]) ? ssm.again() : w.next(w.part[left[0]]), 'btn-primary rs-big', () => edit(left[0]))
            : button(w.send, 'btn-primary rs-big', (e) => run(e.currentTarget, w.sending, () => save({}, true)));
        return h('section', { cls: 'rs-card' }, h('h2', null, w.setup), h('p', null, w.setupCount(all.length - left.length, all.length)),
            h('ol', { cls: 'rs-steps' }, [...all, EXTRA].map((k, i) => {
                const ok = ready(k);
                return h('li', { cls: (ok ? 'is-done' : back(k) ? 'is-back' : '') + (k === fresh && ok ? ' is-new' : '') }, h('button', { type: 'button', onclick: () => edit(k) },
                    h('span', { cls: 'rs-nb', 'aria-hidden': 'true' }, h('i', null, k === EXTRA ? '+' : String(i + 1)), icon('tick')),
                    h('span', { cls: 'rs-tx' }, h('b', null, w.part[k]), h('small', null, ok || k === 'certificate' ? said(k) : w.step[k]), ok && h('span', { cls: 'sr-only' }, w.done)),
                    h('span', { cls: 'rs-go' }, back(k) ? ssm.again() : k === 'certificate' && ssm.see() ? ssm.see() : ok ? w.edit : w.fill)));
            })), go);
    }
    function checking(play) {
        const more = h('div', { cls: 'celebrate-acts' }, button(w.reviewEdit, 'btn-link', () => { peek = true; home(); }));
        const node = window.Celebrate({ tag: 'h2', title: ssm.reviewTitle() || w.review, text: w.reviewText, steps: w.reviewSteps, icon: 'eye', actions: more });
        if (!play) node.classList.add('is-still');
        return node;
    }

    // -------------------------------------------------------- one part ---
    // Saves some parts of the draft; send asks the owner to check all of it.
    // text: what to say when nothing was sent.
    async function save(changes, send, k, text) {
        try {
            await call('draft', { rev: me.rev, changes, send });
        } catch (e) {
            if (e.detail === 'nothing new') { // back to what is live: nothing left to wait for
                await call('discard', { rev: me.rev });
                await refresh();
                return leave(w.same);
            }
            const missing = e.detail && e.detail.missing;
            if (!missing) throw e;
            const mine = missing.filter((m) => steps().includes(m));
            if (Object.keys(changes).length) { // keep what was typed; only the sending has to wait
                await call('draft', { rev: me.rev, changes, send: false });
            }
            await refresh();
            return leave('', { warn: mine.length ? w.next(partList(mine)) : w.needOwner });
        }
        const first = !me.live;
        await refresh();
        if (send) peek = false;
        leave(send ? (first ? '' : w.sent) : text || w.saved, { fresh: k, celebrate: send && first });
    }

    let after = null; // what home says once the browser has gone back to it
    function leave(text, more) {
        if (!editing) return home(text, more);
        editing = null;
        after = [text, more];
        history.back();
    }
    // The phone's own Back button leaves a part too, and asks when something
    // would be lost.
    window.addEventListener('popstate', () => {
        if (editing && editing.dirty) {
            history.pushState({ rakan: 1 }, '');
            return editing.ask();
        }
        if (me && (editing || after)) { const a = after || []; after = null; home(...a); }
    });
    box.addEventListener('input', () => { if (editing) editing.dirty = true; });
    window.addEventListener('beforeunload', (e) => { if (editing && editing.dirty) e.preventDefault(); });
    window.addEventListener('hashchange', () => { const code = codeFrom(location.hash); if (code) first(code); });

    function edit(k, more) {
        if (!editing) history.pushState({ rakan: 1 }, '');
        const mine = editing = { dirty: false, ask: null };
        const sure = confirm(w.leave, w.leaveYes, w.leaveNo, () => { mine.dirty = false; leave(); });
        const back = button([icon('back'), w.home], 'rs-link rs-back', () => (mine.dirty ? mine.ask() : leave()));
        mine.ask = () => { sure.open(back); sure.node.scrollIntoView({ block: 'center' }); };
        const setup = !me.live;
        // The one button of a page. check() gives the values, or null when
        // something still has to be fixed.
        const send = (text, busy, check, act, under) => {
            const go = button(text, 'btn-primary rs-big', () => { const v = check(); if (v !== null) run(go, busy, async () => { await act(v); }); });
            return [says(), go, note(under)];
        };
        const parts = { back: [back, sure.node], setup, send,
            done: async (text) => { mine.dirty = false; await refresh(); leave(text, { fresh: k }); },
            save: (v, now, text) => { mine.dirty = false; return save(v, now, k, text).catch((e) => { mine.dirty = true; throw e; }); },
            sendDraft: (check) => send(setup ? w.save : w.send, setup ? w.saving : w.sending, check, (v) => parts.save(v, !setup), setup ? w.setupNote : w.sendNote),
            sendNow: (path, check, text) => send(w.save, w.saving, check, async (v) => { await call(path, v); mine.dirty = false; await refresh(); leave(text || (me.live ? w.savedLive : w.saved), { fresh: k }); }, me.live && k !== 'closing' ? w.liveNote : ''),
            ask: (check) => send(w.askSend, w.sending, check, async (v) => { await call('requests', v); mine.dirty = false; await refresh(); leave(w.askSent); }) };
        const touch = () => { mine.dirty = true; };
        show('is-edit', EDITORS[k](parts, touch, more), { again: () => edit(k, more) });
    }

    // One time for every day, and the days that differ from it. Opening hours
    // of the shop, or of a branch.
    function hoursForm(raw, touch) {
        const days = week(raw);
        const key = (d) => `${d.from}-${d.to}`;
        const times = days.filter((d) => d.open).map(key);
        const often = (x) => times.filter((y) => y === x).length;
        const usual = [...times].sort((a, b) => often(b) - often(a))[0] || key(days[0]);
        const time = (value, label) => { const i = h('input', { type: 'time', 'aria-label': label }); i.value = value; i.addEventListener('input', tell); return i; };
        const from = field(w.opens, { type: 'time', value: usual.slice(0, 5) });
        const to = field(w.closes, { type: 'time', value: usual.slice(6) });
        const own = new Map(); // the days that differ: their two times
        const differs = (i, d) => own.set(i, { from: time(d.from, w.from(w.days[i])), to: time(d.to, w.to(w.days[i])) });
        const read = () => days.map((d, i) => { const o = own.get(i); return { open: d.open, from: (o ? o.from : from.input).value, to: (o ? o.to : to.input).value }; });
        const fits = (v) => !v.open || (v.from && v.to && v.to > v.from);
        const chips = h('div', { cls: 'rs-days', role: 'group', 'aria-label': w.openDays }, days.map((d, i) => button(w.days[i], 'rs-daychip', (e) => {
            d.open = !d.open;
            e.currentTarget.setAttribute('aria-pressed', String(d.open));
            touch(); paint();
        }, { 'aria-pressed': String(d.open) })));
        const list = h('div');
        const more = h('select', { 'aria-label': w.differ, onchange: () => {
            const i = Number(more.value);
            differs(i, { from: from.input.value, to: to.input.value });
            touch(); paint();
            own.get(i).from.focus();
        } });
        const error = h('p', { cls: 'rs-error', role: 'alert' });
        const sum = h('p', { cls: 'rs-sum' });
        function tell() {
            const all = read();
            sum.textContent = all.every(fits) ? window.ShopInfo.hoursText(hoursFrom(all), lang) || '' : '';
            error.textContent = '';
        }
        function paint() {
            list.replaceChildren(...[...own.keys()].sort().filter((i) => days[i].open).map((i) => h('div', { cls: 'rs-day' }, h('b', null, w.days[i]), own.get(i).from, own.get(i).to,
                h('button', { type: 'button', cls: 'rs-x', 'aria-label': w.sameAgain(w.days[i]), onclick: () => { own.delete(i); touch(); paint(); more.focus(); } }, icon('close')))));
            more.replaceChildren(h('option', { value: '' }, w.addDay), ...days.map((d, i) => (d.open && !own.has(i) ? h('option', { value: String(i) }, w.days[i]) : null)).filter(Boolean));
            tell();
        }
        days.forEach((d, i) => { if (d.open && key(d) !== usual) differs(i, d); });
        for (const f of [from, to]) f.input.addEventListener('input', tell);
        paint();
        return {
            nodes: [h('h3', null, w.openDays), chips, h('div', { cls: 'rs-pair' }, from.node, to.node), h('h3', null, w.differ), list, more, sum, error],
            get value() { return hoursFrom(read()); },
            // Says what is wrong; gives the box to go to, or null.
            wrong() {
                const all = read();
                const bad = all.findIndex((v) => !fits(v));
                error.textContent = bad >= 0 ? w.badHours : all.some((v) => v.open) ? '' : w.needDay;
                if (!error.textContent) return null;
                return bad < 0 ? chips.firstElementChild : own.has(bad) ? own.get(bad).from : from.input;
            }
        };
    }

    const EDITORS = {
        branch: (p, touch, id) => branches.editor(p, touch, id),

        name(p) {
            const name = field(w.part.name, { value: me.draft.name || '', maxlength: '80', hint: w.nameHint, autocomplete: 'organization' });
            return [p.back, h('h1', null, w.part.name), h('section', { cls: 'rs-card' }, name.node), p.sendDraft(() => {
                if (name.value) return { name: name.value };
                name.complain(w.needName); name.input.focus(); return null;
            })];
        },

        hours(p, touch) {
            const form = hoursForm(me.draft.hours, touch);
            return [p.back, h('h1', null, w.part.hours), note(w.hoursNote), h('section', { cls: 'rs-card' }, form.nodes), p.sendNow('hours', () => {
                const wrong = form.wrong();
                if (!wrong) return { hours: form.value };
                wrong.focus();
                return null;
            })];
        },

        // New and changed links wait for the owner; one taken out goes at once.
        links(p) {
            const now = me.draft.links || {}, live = (me.live && me.live.links) || {};
            const sample = (k) => (k === 'website' ? 'kedaicontoh.com.my' : Links.short(k, 'kedaicontoh'));
            const boxes = Links.KINDS.map((k) => {
                const site = k === 'website';
                const f = field(Links.names(lang)[k], { value: now[k] ? Links.typed(k, now[k]) : '', placeholder: sample(k), hint: k === 'facebook' ? w.linksFb : '',
                    inputmode: site ? 'url' : 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false' });
                f.node.querySelector('label').prepend(Links.shape(k));
                const read = () => Links.read(k, f.value, lang);
                f.input.addEventListener('input', draw);
                // Not on the way to the button: a new line would move it from under the finger.
                f.input.addEventListener('blur', (e) => { if (e.relatedTarget !== go) f.complain(read().wrong); });
                return { k, f, read };
            });
            const values = () => Object.fromEntries(boxes.map((b) => [b.k, b.read().value]).filter(([, v]) => v));
            // What saving v would do.
            const plan = (v) => {
                const isNew = Links.KINDS.some((k) => v[k] && v[k] !== live[k]), gone = Links.KINDS.some((k) => live[k] && !v[k]);
                const alike = Links.KINDS.every((k) => v[k] === now[k]);
                return { send: !p.setup && isNew, gone, text: p.setup ? w.saved : gone ? w.linksGone : alike ? w.same : w.undone, quiet: !p.setup && !isNew && (gone || !alike) };
            };
            const look = h('div', { cls: 'rs-look' });
            const [told, go, under] = p.send(w.send, w.sending, () => {
                const bad = boxes.filter((b) => { const { wrong } = b.read(); b.f.complain(wrong); return wrong; });
                if (!bad.length) return values();
                bad[0].f.input.focus();
                return null;
            }, (v) => { const { send, text } = plan(v); return p.save({ links: v }, send, text); }, w.sendNote);
            function draw() {
                const v = values(), { send, gone, quiet } = plan(v);
                look.replaceChildren(h('p', null, w.linksLook), Links.line(v, { lang, shop: shopName() }) || h('p', { cls: 'rs-look-none' }, w.linksNone));
                go.textContent = p.setup || quiet ? w.save : w.send;
                under.textContent = p.setup ? w.setupNote : !gone ? (quiet ? '' : w.sendNote) : send ? w.linksBoth : w.linksOff;
            }
            draw();
            return [p.back, h('h1', null, w.part.links), note(w.linksNote), h('section', { cls: 'rs-card rs-links-form' }, boxes.map((b) => b.f.node), look), told, go, under];
        },

        web: (p) => webPart(p.back),
        certificate: (p, touch, swap) => ssm.page(p, touch, swap),

        phone(p) {
            const number = field(w.part.phone, { value: me.draft.phone ? phone(me.draft.phone) : '', type: 'tel', maxlength: '30', placeholder: '03-9100 0000', autocomplete: 'tel', hint: w.phoneNote });
            return [p.back, h('h1', null, w.part.phone), h('section', { cls: 'rs-card' }, number.node), p.sendNow('phone', () => {
                if (!number.value || phoneOk(number.value)) return { phone: number.value || null };
                number.complain(w.badPhone); number.input.focus(); return null;
            })];
        },

        services(p, touch) {
            const undecided = p.setup && !ready('services'); // only from the application form
            const list = h('div', { cls: 'rs-prices' });
            const error = h('p', { cls: 'rs-error', role: 'alert' });
            const more = h('div', { cls: 'rs-chips', hidden: true });
            let rows = [];
            const add = button([icon('plus'), w.addService], 'btn-secondary', () => {
                more.hidden = !more.hidden;
                add.setAttribute('aria-expanded', !more.hidden);
                if (!more.hidden) more.querySelector('button').focus();
            }, { 'aria-expanded': 'false' });
            const settle = () => {
                const left = SERVICES.filter((s) => !rows.some((r) => r.key === s));
                more.replaceChildren(...left.map((s) => button(serviceName(s), 'rs-chip', () => {
                    touch();
                    more.hidden = true;
                    add.setAttribute('aria-expanded', 'false');
                    error.textContent = '';
                    put(s, null, false).price.focus();
                })));
                add.hidden = !left.length;
            };
            function put(key, priceRm, byQuote) {
                const name = serviceName(key);
                const id = 'rs-' + ++serial;
                const wrong = h('p', { cls: 'rs-error', id, hidden: true });
                const price = h('input', { type: 'text', inputmode: 'numeric', maxlength: '12', 'aria-label': w.priceOf(name), 'aria-describedby': id, disabled: byQuote });
                price.value = priceRm == null ? '' : priceRm;
                const quote = tick(w.quote, { checked: byQuote });
                quote.input.setAttribute('aria-label', `${w.quote}, ${name}`);
                const complain = (on) => { wrong.textContent = on ? (price.value.trim() ? w.fullPrice : w.needPrice) : ''; wrong.hidden = !on; if (on) price.setAttribute('aria-invalid', 'true'); else price.removeAttribute('aria-invalid'); };
                price.addEventListener('input', () => complain(false));
                quote.input.addEventListener('change', () => { price.disabled = quote.input.checked; if (quote.input.checked) price.value = ''; complain(false); });
                const r = { key, price, quote: quote.input, complain };
                r.node = h('div', { cls: 'rs-price', role: 'group', 'aria-label': name }, h('b', null, name), h('label', { cls: 'rs-rm' }, h('span', null, 'RM'), price), quote.node,
                    button(w.remove, 'rs-link', () => { touch(); rows = rows.filter((x) => x !== r); r.node.remove(); settle(); (add.hidden ? list : add).focus(); }, { 'aria-label': w.removeOf(name) }), wrong);
                rows.push(r);
                list.append(r.node);
                settle();
                return r;
            }
            settle();
            for (const s of me.draft.services) put(s.key, s.priceRm, s.priceRm == null && !undecided);
            return [p.back, h('h1', null, w.part.services), note(w.priceNote), h('section', { cls: 'rs-card' }, list, error, add, more), p.sendDraft(() => {
                const bad = rows.filter((r) => { const no = !r.quote.checked && !ringgit(r.price.value); r.complain(no); return no; });
                error.textContent = rows.length ? '' : w.needService;
                if (!rows.length) { add.focus(); return null; }
                if (bad.length) { bad[0].price.focus(); return null; }
                store.set(SEEN, '1');
                return { services: rows.map((r) => ({ key: r.key, priceRm: r.quote.checked ? null : ringgit(r.price.value) })) };
            })];
        },

        photos(p, touch) {
            let list = me.draft.photos.map((x) => ({ ...x }));
            let kept = JSON.stringify(list); // as saved
            const labels = me.reach ? LABELS.slice(2) : LABELS; // no shop front or counter without premises
            let picking = false;
            let last = null;
            const count = h('h2', { role: 'status' });
            const grid = h('ul', { cls: 'rs-photos' });
            const swap = button('', 'btn-secondary', () => { picking = !picking; undo.hidden = true; paint(); });
            const back = button(w.putBack, 'rs-link', () => { if (list.length < 5) list.splice(last[0], 0, last[1]); undo.hidden = true; touch(); paint(last[1].id); swap.focus(); });
            const undoText = h('span');
            const undo = h('p', { cls: 'rs-undo', role: 'status', hidden: true }, undoText, back);
            const error = h('p', { cls: 'rs-error', role: 'alert' });
            const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', cls: 'sr-only', tabindex: '-1', 'aria-label': w.addPhoto });
            const add = button([icon('plus'), w.addPhoto], 'rs-add', () => file.click());
            const addItem = h('li', null, add);

            function paint(fresh) {
                count.textContent = picking ? w.pickMain : w.ofFive(list.length);
                swap.hidden = list.length < 2;
                swap.textContent = picking ? w.cancel : w.changeMain;
                grid.replaceChildren(...list.map((x, i) => {
                    const label = labelName(x.label);
                    const urls = me.photoUrls[x.id];
                    const select = h('select', { 'aria-label': w.labelOf(i + 1), onchange: () => { x.label = select.value; touch(); paint(); grid.querySelectorAll('select')[i].focus(); } }, (labels.includes(x.label) ? labels : [x.label, ...labels]).map((l) => h('option', { value: l }, labelName(l))));
                    select.value = x.label;
                    const item = h('li', { cls: x.id === fresh ? 'is-new' : null }, h('div', { cls: 'rs-photo' },
                        urls ? h('img', { src: urls.card, alt: label, width: 240, height: 180 }) : h('span', null, w.noPreview),
                        i === 0 && h('span', { cls: 'rs-cover' }, w.main),
                        picking ? i > 0 && h('button', { type: 'button', cls: 'rs-pick', 'aria-label': w.makeMain(label), onclick: () => { list = [x, ...list.filter((y) => y !== x)]; picking = false; touch(); paint(x.id); swap.focus(); } }, h('span', null, w.pick))
                            : h('button', { type: 'button', cls: 'rs-drop', 'aria-label': w.dropPhoto(label), onclick: () => drop(item, i) }, h('span', null, icon('close')))), select);
                    return item;
                }), ...(list.length < 5 && !picking ? [addItem] : []));
            }
            function drop(item, i) {
                if (item.classList.contains('is-out')) return;
                item.classList.add('is-out');
                setTimeout(() => {
                    if (!grid.isConnected) return;
                    last = [i, list[i]];
                    list = list.filter((x) => x !== last[1]);
                    undoText.textContent = w.dropped(labelName(last[1].label));
                    undo.hidden = false;
                    error.textContent = '';
                    touch();
                    paint();
                    back.focus();
                }, still.matches ? 0 : 170);
            }
            file.addEventListener('change', () => {
                const chosen = file.files[0];
                file.value = '';
                if (!chosen) return;
                error.textContent = '';
                run(add, w.adding, async () => {
                    let out;
                    try { ({ out } = await window.ReviewPhoto.shrink(chosen)); } catch (e) { out = null; }
                    const label = labels.find((l) => !list.some((x) => x.label === l)) || 'other';
                    try {
                        if (!out) throw Object.assign(new Error(), { status: 422 });
                        // The API adds to what it has, so it needs the changes made here first.
                        if (JSON.stringify(list) !== kept) me.rev = (await call('draft', { rev: me.rev, changes: { photos: list }, send: false })).rev;
                        kept = JSON.stringify(list);
                        await call('photos?label=' + label, out);
                    } catch (e) {
                        throw e.status === 422 ? Object.assign(e, { text: w.badPhoto }) : e;
                    }
                    await refresh();
                    list = me.draft.photos.map((x) => ({ ...x }));
                    kept = JSON.stringify(list);
                    undo.hidden = true;
                    add.replaceChildren(icon('plus'), w.addPhoto);
                    for (const b of box.querySelectorAll('button')) b.disabled = false;
                    paint(list[list.length - 1].id);
                    if (add.isConnected) add.focus();
                });
            });
            paint();
            return [p.back, h('h1', null, w.photoTitle), note(w.photoNote), h('section', { cls: 'rs-card' }, count, grid, file, swap, undo, error, note(w.photoCare)), p.sendDraft(() => {
                if (list.length) return { photos: list.map(({ id, label }) => ({ id, label })) };
                error.textContent = w.needPhoto; add.focus(); return null;
            })];
        },

        offer(p) {
            const o = me.draft.offer || { ms: '', en: '', code: '' };
            const ms = field(w.offerMs, { value: o.ms, maxlength: '80', placeholder: w.offerEg, lang: 'ms' });
            const en = field(w.offerEn, { value: o.en || '', maxlength: '80', placeholder: w.offerEnEg, lang: 'en' });
            const code = field(w.code, { value: o.code || '', maxlength: '12', placeholder: 'UPTM10', hint: w.codeHint, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' });
            code.input.addEventListener('input', () => { code.input.value = code.input.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
            const ticket = h('span', { cls: 'rs-ticket' });
            const draw = () => {
                const text = (lang === 'en' && en.value) || ms.value;
                ticket.classList.toggle('is-none', !text && !code.value);
                ticket.replaceChildren(text || (code.value ? '' : w.noOffer), code.value ? h('b', null, code.value) : '');
            };
            for (const f of [ms, en, code]) f.input.addEventListener('input', draw);
            draw();
            return [p.back, h('h1', null, w.part.offer), note(w.offerNote), h('section', { cls: 'rs-card' }, h('div', { cls: 'rs-view', 'aria-hidden': 'true' }, ticket), ms.node, en.node, code.node), p.sendDraft(() => {
                if (!ms.value && !en.value && !code.value) return { offer: null };
                const okCode = /^[A-Z0-9]{3,12}$/.test(code.value);
                if (!ms.value) ms.complain(w.needOffer);
                if (!okCode) code.complain(w.needCode);
                if (ms.value && okCode) return { offer: { ms: ms.value, en: en.value || null, code: code.value } };
                (ms.value ? code : ms).input.focus();
                return null;
            })];
        },

        closing(p) {
            const now = today();
            const a = field(w.firstDay, { type: 'date', value: me.closedFrom || '', min: me.closedFrom && me.closedFrom < now ? me.closedFrom : now, max: plus(now, CLOSING_DAYS) });
            const b = field(w.lastDay, { type: 'date', value: me.closedTo || '', min: now, max: plus(now, CLOSING_DAYS) });
            const clear = me.closedFrom && button(w.clear, 'rs-link', () => run(clear, w.saving, async () => {
                await call('closing', { first: null, last: null });
                editing.dirty = false;
                await refresh();
                leave(w.cleared);
            }));
            return [p.back, h('h1', null, w.closing), note(w.closingNote), h('section', { cls: 'rs-card' }, h('div', { cls: 'rs-pair' }, a.node, b.node), clear), p.sendNow('closing', () => {
                const text = !a.value || !b.value ? w.needDates : b.value < now || b.value < a.value ? w.badDates : b.value > plus(now, CLOSING_DAYS) ? w.farDates : '';
                if (!text) return { first: a.value, last: b.value };
                const at = a.value ? b : a;
                at.complain(text); at.input.focus();
                return null;
            }, w.saved)];
        },

        // Where it is: an address, or how and where it goes without premises
        // (rakan-reach.js). Both kinds' boxes stay, one hidden.
        address(p, touch) {
            const reach = window.RakanReach;
            const now = me.reach || { ways: [], campuses: [] };
            const old = window.ShopInfo.splitPlace(me.draft.place || '');
            const kind = reach.kind({ lang, kit: 'rs', id: 'rs-kind', value: me.reach ? 'none' : 'shop', changed: settle });
            const next = field(w.newAddress, { maxlength: '300', autocomplete: 'street-address' });
            const pin = window.ShopPin.field({ lang, id: 'rs-pin', errorClass: 'rs-error', start: me.lat == null ? null : { lat: me.lat, lon: me.lon }, changed: touch });
            const ways = reach.ways({ lang, kit: 'rs', id: 'rs-ways', value: now.ways, changed: touch });
            const area = field(w.area, { value: old.area, maxlength: '60', autocomplete: 'off' });
            const state = h('select', { id: 'rs-state', 'aria-describedby': 'rs-state-e' }, h('option', { value: '' }, w.pickState), window.ShopInfo.STATES.map((x) => h('option', null, x)));
            state.value = old.state || '';
            const stateError = h('p', { id: 'rs-state-e', cls: 'rs-error', hidden: true });
            const badState = (text) => { stateError.textContent = text; stateError.hidden = !text; if (text) state.setAttribute('aria-invalid', 'true'); else state.removeAttribute('aria-invalid'); };
            state.addEventListener('change', () => { badState(''); touch(); });
            const where = reach.campuses({ lang, kit: 'rs', id: 'rs-campuses', value: now.campuses, asks: true, partner: true, changed: touch });
            const shop = h('div', null, next.node, pin.node);
            const none = h('div', null, ways.node, h('div', { cls: 'rs-pair' }, area.node, h('div', { cls: 'rs-field' }, h('label', { for: state.id }, w.state), state, stateError)), where.node, !me.reach && reach.mind(lang, 'partnerMind'));
            function settle() {
                const gone = kind.value === 'none';
                shop.hidden = gone;
                none.hidden = !gone;
                if (gone) where.open();
            }
            settle();
            const goesBody = () => {
                const place = window.ShopInfo.joinPlace(area.value, state.value);
                const wrong = [[ways, ways.wrong()], [area, area.value ? '' : w.needArea], [{ complain: badState, input: state }, state.value ? '' : w.needState], [where, where.wrong()]];
                for (const [part, text] of wrong) part.complain(text);
                const first = wrong.find(([, text]) => text);
                if (first) { (first[0].focus ? first[0] : first[0].input).focus(); return null; }
                const body = { kind: 'address', reach: { ways: ways.value, ...where.value }, area: place };
                const flat = (x) => [[...x.ways].sort(), [...x.campuses].sort(), x.other || null];
                if (me.reach && same(flat(body.reach), flat(me.reach)) && place === me.draft.place) { say(w.same); return null; }
                return body;
            };
            return [p.back, h('h1', null, w.askAddress), note(w.askAddressNote), h('section', { cls: 'rs-card' }, me.address && h('p', null, h('strong', null, w.current + ': '), me.address), kind.node, shop, none), p.ask(() => {
                if (kind.value === 'none') return goesBody();
                const wrong = !next.value ? w.needAddress : window.ShopPin.isLink(next.value) ? w.linkAddress : '';
                const unmarked = !pin.value && !pin.broken;
                next.complain(wrong);
                pin.complain(unmarked ? w.needPin : '');
                if (!wrong && !unmarked) return { kind: 'address', address: next.value, ...pin.value };
                (wrong ? next.input : pin).focus();
                return null;
            })];
        },

        number(p) {
            // The numbers on the card that are the same as the login go along.
            const { whatsapp: chat, phone: ring } = me.live || me.draft, was = me.loginPhone;
            const [first, rest] = chat === was ? [w.numberBoth, ring && ring !== was ? w.callKeeps(phone(ring)) : '']
                : ring === was ? [w.numberCall, chat ? w.chatKeeps(phone(chat)) : ''] : [w.numberLogin, chat ? w.cardKeeps(phone(chat)) : ''];
            const goes = h('p', { cls: 'rs-goes' }, icon('swap'), h('span', null, h('b', null, first), rest && ' ', apart(rest).map((part, i) => (i % 2 ? h('span', { cls: 'rs-whole' }, part) : part))));
            const next = field(w.newNumber, { type: 'tel', maxlength: '30', placeholder: '012-345 6789', autocomplete: 'off' });
            return [p.back, h('h1', null, w.askNumber), note(w.askNumberNote), h('section', { cls: 'rs-card' }, h('p', null, h('strong', null, w.current + ': '), phone(me.loginPhone)), next.node, goes), p.ask(() => {
                if (phoneOk(next.value)) return { kind: 'number', phone: next.value };
                next.complain(w.badPhone); next.input.focus(); return null;
            })];
        }
    };

    // -------------------------------------------------------------- start ---
    words();
    const code = codeFrom(location.hash);
    if (code) first(code); else start();
})();
