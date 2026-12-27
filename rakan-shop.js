/* A partner shop's own page, /rakan (design: docs/superpowers/specs/
   2026-12-24-rakan-accounts-design.md, Part B). Login, the page a new shop
   fills in, and later changes. Small changes go live at once; the rest waits
   for the owner. The API checks everything again and always works on the shop
   that is logged in; the checks here only save a trip. Text a shop typed is
   put on the page as text, never as HTML. */
(function () {
    'use strict';
    const { DAYS, week, hoursFrom, phone, phoneOk, codeFrom, today } = window.RakanCommon;
    const SERVICES = ['windows', 'ssd', 'ram', 'battery', 'screen', 'keyboard', 'cleaning', 'data', 'used-check', 'software'];
    const LABELS = ['front', 'counter', 'service', 'laptops', 'parts', 'other'];
    const PARTS = ['name', 'services', 'photos', 'offer']; // these wait for the owner
    const STEPS = ['name', 'hours', 'services', 'photos']; // needed before a page can be sent
    const EXTRA = 'offer'; // the shop's choice, last on the checklist
    const CLOSING_DAYS = 120;

    const WORDS = {
        ms: {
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
            card: 'Kad anda', cardLive: 'Pelajar boleh melihatnya sekarang.', trial: (d) => `Tempoh percuma hingga ${d}.`, paid: (d) => `Dibayar hingga ${d}.`, seeCard: 'Lihat kad seperti pelajar', shopsHref: '/#/explore/shops/',
            farShop: 'Tiada kampus dalam senarai kami berada dalam 10 km dari kedai anda. Pelajar melihat kad ini apabila mereka cari kawasan anda atau guna lokasi sendiri berdekatan kedai anda. Kedai anda tetap ada dalam senarai penuh.',
            goOn: 'Minta sambung', goOnAsked: 'Anda sudah minta sambung. Kami akan hubungi anda melalui WhatsApp.',
            over: 'Kerjasama telah tamat', overText: (d) => `Kad anda tidak lagi dipaparkan sejak ${d}. Kedai anda kekal dalam senarai biasa, percuma.`, stopped: 'Tempoh kad anda telah tamat', stoppedText: (d) => `Tarikh akhir ialah ${d}. Kad anda tidak dipaparkan sekarang.`, overKeep: 'Anda masih boleh melihat jumlah lama di sini.',
            month: 'Bulan ini', kinds: { open: 'kad dibuka', whatsapp: 'WhatsApp', directions: 'Arah', phone: 'Telefon', code: 'kod dilihat' },
            last: (t) => `Bulan lalu: ${t.open} kad dibuka, ${t.whatsapp} WhatsApp, ${t.directions} Arah, ${t.phone} Telefon, ${t.code} kod dilihat. Jumlah sahaja, kami tidak tahu siapa yang menekan.`,
            still: 'Harga masih betul?', stillText: (d) => `Kali terakhir disahkan ${d}.`, yes: 'Ya, masih betul', changePrice: 'Ubah harga', thanks: 'Terima kasih. Harga disahkan hari ini.',
            today: 'Hari ini', dayOff: 'Kedai anda tidak buka pada hari ini.', open: 'Buka', closed: 'Tutup', closeToday: 'Tutup hari ini', dates: 'Pilih tarikh tutup', closeNote: 'Pelajar terus nampak apabila anda tutup. Kad kembali biasa selepas tengah malam.',
            closedToday: 'Ditutup hari ini', closedTodayText: 'Pelajar nampak “Tutup hari ini” pada kad anda. Kad kembali biasa selepas tengah malam.', closedUntil: (d) => `Ditutup hingga ${d}`, closedUntilText: (d) => `Pelajar nampak “Tutup hingga ${d}” pada kad anda. Kad kembali biasa selepas hari itu.`, reopen: 'Buka semula', planned: (a, b) => `Tarikh tutup: ${a} hingga ${b}.`,
            web: 'Lencana untuk laman web anda', webText: 'Tunjuk kepada pelawat bahawa anda rakan SiswaSpecs. Bila ditekan, kedai anda dibuka di SiswaSpecs.', webSize: 'Saiz', webLang: 'Bahasa', webColour: 'Warna', webPick: { kad: 'Kad', kecil: 'Kecil', ms: 'Melayu', en: 'Inggeris', cerah: 'Cerah', gelap: 'Gelap' },
            webPeek: 'Pratonton', webCode: 'Kod', webCopy: 'Salin kod', webCopied: 'Kod disalin. Sekarang tampal di laman web anda.', webByHand: 'Kod sudah dipilih. Salin dengan tangan.', webHow: 'Cara letak', webSteps: ['Salin kod.', 'Dalam penyunting laman web anda, tambah blok “HTML” atau “Embed” di tempat yang anda mahu.', 'Tampal kod, kemudian simpan.'], webAfter: 'Tawaran dikemas kini sendiri. Lencana hilang sendiri bila kedai anda tidak lagi dipaparkan.',
            page: 'Halaman anda', now: 'Terus dipaparkan', check: 'Kami semak dahulu', ours: 'Kami ubah untuk anda', change: 'Minta ubah', requested: 'Diminta',
            part: { name: 'Nama kedai', hours: 'Waktu buka', phone: 'Nombor telefon', services: 'Servis dan harga', photos: 'Foto', offer: 'Tawaran pelajar', address: 'Alamat', number: 'Nombor WhatsApp' },
            none: 'Belum diisi', noOffer: 'Tiada tawaran', nServices: (n, c) => `${n} servis` + (c ? `, ${c} harga berubah` : ''), nPhotos: (n) => `${n} foto`, offerIs: (o) => `${o.ms}, kod ${o.code}`,
            undo: 'Batalkan perubahan', undoAsk: 'Batalkan semua perubahan yang belum diluluskan?', undoYes: 'Ya, batalkan', undoNo: 'Jangan', undone: 'Perubahan dibatalkan.',
            changes: 'Perubahan anda', rejectedNote: 'Kad anda masih dipaparkan seperti sebelum ini. Perubahan anda masih tersimpan.', rejectedNew: 'Apa yang anda isi masih tersimpan. Betulkan, kemudian hantar semula.', fix: (p) => `Betulkan ${p.toLowerCase()}`,
            unsent: 'Perubahan belum dihantar', unsentText: (l) => `${l}. Pelajar masih nampak kad lama.`, send: 'Hantar untuk semakan', sendNote: 'Kad lama kekal dipaparkan sehingga kami luluskan.', setupNote: 'Anda hantar semuanya sekali apabila halaman anda siap.', sent: 'Dihantar. Kami akan semak dan hubungi anda melalui WhatsApp.', saved: 'Disimpan.', savedLive: 'Disimpan. Pelajar nampak sekarang.', same: 'Tiada apa yang berubah.',
            setup: 'Lengkapkan halaman anda', setupCount: (n) => `${n} daripada 4 siap. Kad anda belum dilihat pelajar.`, step: { name: 'Nama yang pelajar nampak pada kad', hours: 'Hari dan waktu kedai dibuka', services: 'Pilih servis dan tulis harga bermula', photos: 'Sekurang-kurangnya foto depan kedai', offer: 'Tidak wajib. Satu tawaran dengan satu kod' }, fill: 'Isi', edit: 'Ubah', done: 'Siap', next: (p) => `Sambung: ${p}`, needOwner: 'Kami perlu melengkapkan kawasan kedai dahulu. Beritahu kami melalui WhatsApp.',
            review: 'Halaman anda sedang disemak', reviewText: 'Kami hubungi anda melalui WhatsApp selepas semakan. Tempoh percuma bermula apabila kad anda dipaparkan.', reviewSteps: ['Dihantar', 'Kami semak', 'Dipaparkan'], reviewEdit: 'Lihat atau ubah apa yang dihantar',
            home: 'Kembali ke halaman kedai', leave: 'Keluar tanpa menyimpan?', leaveYes: 'Keluar', leaveNo: 'Terus mengisi',
            nameHint: 'Tulis seperti pada papan tanda.', needName: 'Isi nama kedai.',
            hoursNote: 'Tandakan hari kedai dibuka.', days: ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'], from: (d) => `${d}, buka`, to: (d) => `${d}, tutup`, badHours: 'Waktu tutup mesti selepas waktu buka, pada hari yang sama.', needDay: 'Tandakan sekurang-kurangnya satu hari.', liveNote: 'Terus dipaparkan selepas disimpan.',
            phoneNote: 'Untuk butang Telefon pada kad. Kosongkan jika anda tidak mahu butang ini.',
            priceNote: 'Tulis harga upah paling rendah yang pelajar bayar, tanpa alat ganti. Pilih sehingga 6 servis.', priceOf: (s) => `Harga ${s}`, quote: 'Ikut sebut harga', needPrice: 'Isi harga atau tandakan “Ikut sebut harga”.', fullPrice: 'Tulis ringgit penuh sahaja, contohnya 50.', needService: 'Pilih sekurang-kurangnya satu servis.', addService: 'Tambah servis', remove: 'Buang', removeOf: (s) => `Buang ${s}`, max: 'Anda sudah pilih 6 servis.',
            services: ['Format dan pasang Windows', 'Pasang SSD', 'Tambah RAM', 'Tukar bateri', 'Tukar skrin', 'Tukar papan kekunci', 'Cuci dan tukar pes haba', 'Pulihkan data', 'Periksa laptop terpakai', 'Bantuan perisian'],
            photoTitle: 'Foto kedai', photoNote: 'Foto utama perlu menunjukkan papan tanda. Ia muncul pada kad sebelum dibuka.', labels: ['Depan kedai', 'Kaunter', 'Ruang servis', 'Laptop dijual', 'Alat ganti', 'Lain-lain'], ofFive: (n) => `${n} daripada 5 foto`, pickMain: 'Pilih foto utama', main: 'Foto utama', changeMain: 'Tukar foto utama', cancel: 'Batal', pick: 'Pilih', makeMain: (l) => `Jadikan ${l} foto utama`, dropPhoto: (l) => `Buang foto ${l}`, labelOf: (n) => `Label foto ${n}`, addPhoto: 'Tambah foto', adding: 'Menambah foto…', dropped: (l) => `Foto ${l} dibuang.`, putBack: 'Kembalikan', photoCare: 'Elakkan wajah pelanggan, skrin dengan data peribadi dan poster harga.', badPhoto: 'Foto ini tidak dapat dibaca. Pilih foto JPG, PNG atau WebP.', needPhoto: 'Tambah sekurang-kurangnya satu foto.', noPhotos: 'Foto tidak dapat ditambah sekarang. Cuba lagi nanti.', noPreview: 'Tiada pratonton',
            offerNote: 'Tidak wajib. Pelajar tunjuk kod ini di kedai. Jika tiada tawaran, kosongkan semua ruangan.', offerMs: 'Tawaran', offerEg: '10% diskaun upah servis', offerEn: 'Tawaran dalam bahasa Inggeris (tidak wajib)', offerEnEg: '10% off labour', code: 'Kod', codeHint: '3 hingga 12 huruf besar dan nombor sahaja.', needOffer: 'Isi tawaran.', needCode: 'Isi kod, 3 hingga 12 huruf dan nombor.',
            closing: 'Tarikh tutup', closingNote: 'Untuk cuti atau hari kedai tidak dibuka. Kad anda memberitahu pelajar, dan kembali biasa selepas hari terakhir.', firstDay: 'Hari pertama', lastDay: 'Hari terakhir', needDates: 'Pilih kedua-dua tarikh.', badDates: 'Hari terakhir mesti hari ini atau kemudian, dan tidak sebelum hari pertama.', farDates: 'Pilih hari terakhir dalam masa 120 hari dari sekarang.', clear: 'Buang tarikh tutup', cleared: 'Tarikh tutup dibuang.',
            askAddress: 'Minta ubah alamat', askAddressNote: 'Kami semak alamat baharu, kemudian ubah kad dan kedudukan pada peta.', current: 'Sekarang', newAddress: 'Alamat baharu', linkAddress: 'Tulis alamat penuh, bukan pautan. Tandakan lokasi pada peta di bawah.', needPin: 'Tandakan lokasi baharu di peta.', needAddress: 'Isi alamat baharu, tidak lebih 300 aksara.',
            askNumber: 'Minta ubah nombor WhatsApp', askNumberNote: 'Anda juga log masuk dengan nombor ini. Kami telefon nombor lama untuk pengesahan sebelum mengubahnya.', newNumber: 'Nombor baharu', askSend: 'Hantar permintaan', askSent: 'Permintaan dihantar. Kami akan hubungi anda melalui WhatsApp.'
        },
        en: {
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
            card: 'Your card', cardLive: 'Students can see it now.', trial: (d) => `Free until ${d}.`, paid: (d) => `Paid until ${d}.`, seeCard: 'See the card as a student', shopsHref: '/en/#/explore/shops/',
            farShop: 'No campus on our list is within 10 km of your shop. Students see this card when they search for your area or use their own location near your shop. Your shop is still in the full list.',
            goOn: 'Ask to continue', goOnAsked: 'You have asked to continue. We will contact you on WhatsApp.',
            over: 'The partnership has ended', overText: (d) => `Your card has not been shown since ${d}. Your shop stays in the ordinary list, for free.`, stopped: "Your card's time has ended", stoppedText: (d) => `The last day was ${d}. Your card is not shown now.`, overKeep: 'You can still see your old totals here.',
            month: 'This month', kinds: { open: 'card opened', whatsapp: 'WhatsApp', directions: 'Directions', phone: 'Calls', code: 'code shown' },
            last: (t) => `Last month: card opened ${t.open}, WhatsApp ${t.whatsapp}, Directions ${t.directions}, Calls ${t.phone}, code shown ${t.code}. Totals only, we don't know who tapped.`,
            still: 'Are the prices still right?', stillText: (d) => `Last confirmed on ${d}.`, yes: 'Yes, still right', changePrice: 'Change prices', thanks: 'Thank you. Prices confirmed today.',
            today: 'Today', dayOff: 'Your shop is not open on this day.', open: 'Open', closed: 'Closed', closeToday: 'Close today', dates: 'Choose closing dates', closeNote: 'Students see it as soon as you close. The card goes back to normal after midnight.',
            closedToday: 'Closed today', closedTodayText: 'Students see “Closed today” on your card. It goes back to normal after midnight.', closedUntil: (d) => `Closed until ${d}`, closedUntilText: (d) => `Students see “Closed until ${d}” on your card. It goes back to normal after that day.`, reopen: 'Open again', planned: (a, b) => `Closing dates: ${a} to ${b}.`,
            web: 'Badge for your website', webText: 'Show visitors that you are a SiswaSpecs partner. A tap opens your shop on SiswaSpecs.', webSize: 'Size', webLang: 'Language', webColour: 'Colour', webPick: { kad: 'Card', kecil: 'Small', ms: 'Malay', en: 'English', cerah: 'Light', gelap: 'Dark' },
            webPeek: 'Preview', webCode: 'Code', webCopy: 'Copy code', webCopied: 'Code copied. Now paste it into your website.', webByHand: 'The code is selected. Copy it by hand.', webHow: 'How to add it', webSteps: ['Copy the code.', 'In your website editor, add an “HTML” or “Embed” block where you want the badge.', 'Paste the code, then save.'], webAfter: 'The offer updates by itself. The badge disappears by itself when your shop is no longer shown.',
            page: 'Your page', now: 'Shown at once', check: 'We check first', ours: 'We change these for you', change: 'Ask to change', requested: 'Asked',
            part: { name: 'Shop name', hours: 'Opening hours', phone: 'Phone number', services: 'Services and prices', photos: 'Photos', offer: 'Student offer', address: 'Address', number: 'WhatsApp number' },
            none: 'Not filled in yet', noOffer: 'No offer', nServices: (n, c) => (n === 1 ? '1 service' : `${n} services`) + (c ? `, ${c} ${c === 1 ? 'price' : 'prices'} changed` : ''), nPhotos: (n) => (n === 1 ? '1 photo' : `${n} photos`), offerIs: (o) => `${o.en || o.ms}, code ${o.code}`,
            undo: 'Cancel the changes', undoAsk: 'Cancel every change that is not approved yet?', undoYes: 'Yes, cancel them', undoNo: 'Keep them', undone: 'Changes cancelled.',
            changes: 'Your changes', rejectedNote: 'Your card is still shown as before. Your changes are kept here.', rejectedNew: 'What you filled in is kept. Fix it, then send it again.', fix: (p) => `Fix ${p.toLowerCase()}`,
            unsent: 'Changes not sent yet', unsentText: (l) => `${l}. Students still see the old card.`, send: 'Send for checking', sendNote: 'The old card stays up until we approve.', setupNote: 'You send everything once, when your page is ready.', sent: 'Sent. We will check it and contact you on WhatsApp.', saved: 'Saved.', savedLive: 'Saved. Students see it now.', same: 'Nothing changed.',
            setup: 'Complete your page', setupCount: (n) => `${n} of 4 ready. Students can't see your card yet.`, step: { name: 'The name students see on the card', hours: 'The days and times you open', services: 'Choose services and write starting prices', photos: 'At least a photo of the shop front', offer: 'Optional. One offer with one code' }, fill: 'Fill in', edit: 'Change', done: 'Ready', next: (p) => `Continue: ${p}`, needOwner: "We need to add your shop's area first. Tell us on WhatsApp.",
            review: 'Your page is being checked', reviewText: 'We contact you on WhatsApp after checking. The free period starts when your card is shown.', reviewSteps: ['Sent', 'We check', 'Shown'], reviewEdit: 'See or change what you sent',
            home: 'Back to the shop page', leave: 'Leave without saving?', leaveYes: 'Leave', leaveNo: 'Keep filling in',
            nameHint: 'Write it as on the shop sign.', needName: 'Enter the shop name.',
            hoursNote: 'Tick the days the shop is open.', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], from: (d) => `${d}, opens`, to: (d) => `${d}, closes`, badHours: 'Closing time must be after opening time, on the same day.', needDay: 'Tick at least one day.', liveNote: 'Shown at once after saving.',
            phoneNote: "For the Call button on the card. Leave it empty if you don't want this button.",
            priceNote: 'Write the lowest labour price a student pays, without parts. Choose up to 6 services.', priceOf: (s) => `Price, ${s}`, quote: 'By quote', needPrice: 'Enter a price or tick “By quote”.', fullPrice: 'Whole ringgit only, for example 50.', needService: 'Choose at least one service.', addService: 'Add a service', remove: 'Remove', removeOf: (s) => `Remove ${s}`, max: 'You have chosen 6 services.',
            services: ['Format and install Windows', 'Install an SSD', 'Add RAM', 'Replace the battery', 'Replace the screen', 'Replace the keyboard', 'Clean and change thermal paste', 'Recover data', 'Check a used laptop', 'Software help'],
            photoTitle: 'Shop photos', photoNote: 'The main photo should show the shop sign. It appears on the card before it is opened.', labels: ['Shop front', 'Counter', 'Service area', 'Laptops for sale', 'Parts', 'Other'], ofFive: (n) => `${n} of 5 photos`, pickMain: 'Choose the main photo', main: 'Main photo', changeMain: 'Change main photo', cancel: 'Cancel', pick: 'Choose', makeMain: (l) => `Make ${l} the main photo`, dropPhoto: (l) => `Remove photo ${l}`, labelOf: (n) => `Label of photo ${n}`, addPhoto: 'Add a photo', adding: 'Adding the photo…', dropped: (l) => `Photo ${l} removed.`, putBack: 'Put it back', photoCare: "Avoid customers' faces, screens with personal data and price posters.", badPhoto: "This photo can't be read. Choose a JPG, PNG or WebP photo.", needPhoto: 'Add at least one photo.', noPhotos: "Photos can't be added right now. Try again later.", noPreview: 'No preview',
            offerNote: 'Optional. Students show this code in the shop. If you have no offer, leave every box empty.', offerMs: 'Offer in Malay', offerEg: '10% diskaun upah servis', offerEn: 'Offer in English (optional)', offerEnEg: '10% off labour', code: 'Code', codeHint: '3 to 12 capital letters and numbers only.', needOffer: 'Enter the offer.', needCode: 'Enter a code of 3 to 12 letters and numbers.',
            closing: 'Closing dates', closingNote: 'For holidays or days the shop is not open. Your card tells students, and goes back to normal after the last day.', firstDay: 'First day', lastDay: 'Last day', needDates: 'Choose both dates.', badDates: 'The last day must be today or later, and not before the first day.', farDates: 'Choose a last day within 120 days from now.', clear: 'Remove the closing dates', cleared: 'Closing dates removed.',
            askAddress: 'Ask to change the address', askAddressNote: 'We check the new address, then change the card and the position on the map.', current: 'Now', newAddress: 'New address', linkAddress: 'Write the full address, not a link. Mark the location on the map below.', needPin: 'Mark the new location on the map.', needAddress: 'Enter the new address, at most 300 characters.',
            askNumber: 'Ask to change the WhatsApp number', askNumberNote: 'You also log in with this number. We call the old number to confirm before we change it.', newNumber: 'New number', askSend: 'Send the request', askSent: 'Request sent. We will contact you on WhatsApp.'
        }
    };

    const box = document.getElementById('rs');
    const switcher = document.getElementById('rs-lang');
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
        close: '<path d="M6 6l12 12M18 6L6 18"/>'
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
    const refresh = async () => { me = await call('me'); };

    // One save at a time: every button waits, and comes back if it fails.
    async function run(node, busy, act) {
        const label = [...node.childNodes];
        const were = [...box.querySelectorAll('button')].map((b) => [b, b.disabled]);
        const says = box.querySelector('.rs-says');
        if (says) says.textContent = '';
        for (const [b] of were) b.disabled = true;
        if (busy) node.textContent = busy;
        try {
            await act();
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
        draw = again;
        switcher.hidden = !again;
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

    switcher.addEventListener('click', () => {
        lang = lang === 'en' ? 'ms' : 'en';
        store.set(LANG, lang);
        words();
        if (draw) draw();
        switcher.focus();
    });
    function words() {
        w = WORDS[lang];
        document.documentElement.lang = lang;
        switcher.textContent = w.other;
        switcher.lang = lang === 'en' ? 'ms' : 'en';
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

    // ----------------------------------------------------- the shop's home ---
    const shopName = () => (me.live || me.draft).name || w.noName;
    const changed = () => (me.live ? PARTS.filter((k) => !same(me.draft[k], me.live[k])) : []);
    const partList = (keys) => { const s = keys.map((k) => w.part[k]).join(', '); return s[0] + s.slice(1).toLowerCase(); };
    // "50", "RM50", "1,200" and "50.00" are prices; 50.50 is not, and is never
    // read as 5050. Nothing else gives a number.
    const ringgit = (text) => { const m = /^(?:RM)?\s*(\d{1,4}|\d,\d{3})(?:\.00?)?$/i.exec(text.trim()); return m ? Number(m[1].replace(',', '')) : 0; };
    // Services from the application form have no price yet: not ready until
    // the shop has been through them.
    const ready = (k) => (k === 'services' ? me.draft.services.length > 0 && (store.get(SEEN) || me.draft.services.some((s) => s.priceRm != null))
        : k === 'photos' ? me.draft.photos.length > 0 : !!me.draft[k]);

    function said(k) {
        const c = me.draft;
        if (k === 'hours') return window.ShopInfo.hoursText(c.hours, lang) || w.none;
        if (k === 'phone') return c.phone ? phone(c.phone) : w.none;
        if (k === 'services') {
            const old = new Map((me.live ? me.live.services : []).map((s) => [s.key, s.priceRm]));
            return c.services.length ? w.nServices(c.services.length, me.live ? c.services.filter((s) => old.has(s.key) && old.get(s.key) !== s.priceRm).length : 0) : w.none;
        }
        if (k === 'photos') return c.photos.length ? w.nPhotos(c.photos.length) : w.none;
        if (k === 'offer') return c.offer ? w.offerIs(c.offer) : w.noOffer;
        return c[k] || w.none;
    }

    // text: a line that says what was just done. fresh: the step just finished.
    function home(text = '', { fresh = null, celebrate = false, warn = '' } = {}) {
        editing = null;
        const again = () => home();
        const out = button(w.logout, 'btn-secondary', (e) => run(e.currentTarget, null, async () => { await call('logout', {}); me = null; login(); }));
        const head = h('div', { cls: 'rs-head' }, h('div', null, h('h1', null, shopName()), note(me.draft.place)), out);
        const top = [head, says(), text && h('section', { cls: 'rs-card' }, doneLine(text))];
        if (me.state === 'draft') {
            const sent = me.sentAt && !peek;
            show('is-home', [...top.slice(0, sent && celebrate ? 2 : 3), sent ? checking(celebrate) : [rejectedCard(), checklist(fresh)]], { again });
        } else if (me.canEdit) {
            const card = rejectedCard() || unsentCard();
            show('is-home', [top, card, liveCard(), totals(), me.askPrices && pricesCard(!card), todayCard(), pageCard(), me.card && webCard()], { again });
        } else {
            show('is-home', [top, overCard(), totals()], { again });
        }
        if (warn) say(warn);
    }

    function liveCard() {
        const card = h('section', { cls: 'rs-card is-live' }, h('div', { cls: 'rs-line' }, h('h2', null, w.card), badge(w.live, 'live', 'ok')),
            h('p', null, w.cardLive + (me.endsOn ? ' ' + (me.plan === 'paid' ? w.paid : w.trial)(day(me.endsOn)) : '')),
            h('div', { cls: 'rs-links' }, h('a', { href: w.shopsHref + (me.card ? encodeURIComponent(me.card.id) : ''), target: '_blank', rel: 'noopener' }, w.seeCard), !me.requests.includes('continue') && goOn('rs-link')),
            me.requests.includes('continue') && note(w.goOnAsked));
        const words = w.farShop;
        window.ShopPin.isFar(me).then((far) => { if (far) card.append(h('p', { cls: 'rs-n rs-far' }, words)); });
        return card;
    }
    const goOn = (cls) => button(w.goOn, cls, (e) => run(e.currentTarget, w.sending, async () => {
        await call('requests', { kind: 'continue' });
        await refresh();
        home(w.askSent);
    }));
    function overCard() {
        const ended = me.state === 'ended';
        return h('section', { cls: 'rs-card' }, h('div', { cls: 'rs-line' }, h('h2', null, ended ? w.over : w.stopped), badge(ended ? w.ended : w.notLive, 'plain', 'close')),
            h('p', null, ended ? w.overText(day(me.endedOn)) : w.stoppedText(day(me.endsOn))), note(w.overKeep),
            me.requests.includes('continue') ? h('p', null, w.goOnAsked) : goOn('btn-primary rs-big'));
    }

    function totals() {
        const icons = { open: 'eye', whatsapp: 'chat', directions: 'pin', phone: 'phone', code: 'tag' };
        const list = h('dl', { cls: 'rs-totals' }, Object.keys(icons).map((k) => {
            const n = me.taps.thisMonth[k];
            const value = h('dd', null, String(n));
            if (!still.matches && n > 1) countUp(value, n);
            return h('div', null, h('dt', null, icon(icons[k]), w.kinds[k]), value);
        }));
        return h('section', { cls: 'rs-card' }, h('h2', null, w.month), list, note(w.last(me.taps.lastMonth)));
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

    function pricesCard(gold) {
        const card = h('section', { cls: 'rs-card' }, h('h2', null, w.still), h('p', null, w.stillText(day(me.live.pricesOn))),
            h('div', { cls: 'rs-two' }, button(w.yes, gold ? 'btn-primary' : 'btn-secondary', (e) => run(e.currentTarget, w.saving, async () => {
                await call('prices-right', {});
                await refresh();
                home(w.thanks);
            })), button(w.changePrice, 'btn-secondary', () => edit('services'))));
        return card;
    }

    function sign(open) {
        const node = h('span', { cls: 'rs-sign' + (open ? ' is-open' : ''), 'aria-hidden': 'true' });
        node.innerHTML = '<svg viewBox="0 0 60 16"><path d="M8 16L30 3l22 13" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
        node.append(h('b', null, open ? w.open : w.closed));
        return node;
    }
    function todayCard() {
        const closed = me.closedUntil;
        const now = today();
        const i = (utc(now).getUTCDay() + 6) % 7;
        const d = week(me.draft.hours)[i];
        const act = (path, body, text, focus) => (e) => run(e.currentTarget, w.saving, async () => {
            await call(path, body);
            await refresh();
            home();
            const to = box.querySelector(focus);
            if (to) { to.focus({ preventScroll: true }); to.scrollIntoView({ block: 'center' }); }
            if (text) box.querySelector('.rs-today [role=status]').textContent = text;
        });
        const body = closed ? [
            h('div', { cls: 'rs-line' }, h('div', null, h('h2', null, closed === now ? w.closedToday : w.closedUntil(day(closed, true))), h('p', null, closed === now ? w.closedTodayText : w.closedUntilText(day(closed, true)))), sign(false)),
            h('div', { cls: 'rs-two' }, button(w.reopen, 'btn-secondary rs-today-act', act('closed-today', { closed: false }, '', '.rs-today-act')))
        ] : [
            h('div', { cls: 'rs-line' }, h('div', null, h('h2', null, w.today), h('p', null, d.open ? window.ShopInfo.hoursText(`${DAYS[i]} ${d.from}-${d.to}`, lang) : w.dayOff)), sign(d.open)),
            h('div', { cls: 'rs-two' }, d.open && button(w.closeToday, 'btn-secondary rs-today-act', act('closed-today', { closed: true }, w.closedToday, '.rs-today-act')),
                button(w.dates, 'btn-secondary', () => edit('closing'))),
            note(me.closedFrom ? w.planned(day(me.closedFrom, true), day(me.closedTo, true)) : d.open ? w.closeNote : '')
        ];
        return h('section', { cls: 'rs-card rs-today' }, body, h('p', { cls: 'sr-only', role: 'status' }));
    }

    function row(k, value, tail, to = k) {
        return h('button', { type: 'button', cls: 'rs-row', onclick: () => edit(to) }, h('span', null, h('b', null, w.part[k]), h('small', null, value)), tail, icon('next'));
    }
    function pageCard() {
        const diff = changed();
        const tail = (k) => diff.includes(k) && (me.sentAt ? badge(w.waiting, 'wait', 'clock') : me.rejectReason ? badge(w.rejected, 'no', 'no') : badge(w.notSent, 'plain', 'pen'));
        const ask = (k, value) => (me.requests.includes(k) ? h('div', { cls: 'rs-row' }, h('span', null, h('b', null, w.part[k]), h('small', null, value)), badge(w.requested, 'wait', 'clock')) : row(k, value, h('span', { cls: 'rs-go' }, w.change)));
        return h('section', { cls: 'rs-card' }, h('h2', null, w.page),
            h('h3', null, w.now), h('div', { cls: 'rs-rows' }, row('hours', said('hours')), row('phone', said('phone'))),
            h('h3', null, w.check), h('div', { cls: 'rs-rows' }, ['services', 'photos', 'offer', 'name'].map((k) => row(k, said(k), tail(k)))),
            me.sentAt && diff.length ? cancel(note(w.sendNote)) : null,
            h('h3', null, w.ours), h('div', { cls: 'rs-rows' }, ask('address', me.address), ask('number', phone(me.loginPhone))));
    }

    // The badge for the shop's own website: a frame of /lencana, which the API
    // answers (docs/specs/partner-badge.md). The preview is that same page.
    const BADGE_TITLE = { ms: 'Kedai rakan SiswaSpecs', en: 'SiswaSpecs partner shop' };
    const BADGE_STYLE = 'border:0;color-scheme:light;max-width:100%';
    let pick = null; // what the shop chose, kept while the page is open
    function webCard() {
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
        const copy = button(w.webCopy, 'btn-secondary rs-big', async () => {
            try {
                await navigator.clipboard.writeText(code.textContent);
                told.textContent = w.webCopied;
            } catch (e) {
                getSelection().selectAllChildren(code);
                told.textContent = w.webByHand;
            }
        });
        draw();
        return h('section', { cls: 'rs-card rs-web' }, h('h2', null, w.web), h('p', null, w.webText),
            h('div', { cls: 'rs-picks' }, groups, colour),
            h('h3', null, w.webPeek), peek, h('h3', null, w.webCode), code, copy, told,
            h('h3', null, w.webHow), h('ol', null, w.webSteps.map((s) => h('li', null, s))), note(w.webAfter));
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
    function rejectedCard() {
        if (!me.rejectReason) return null;
        const parts = changed();
        const to = parts[0];
        return h('section', { cls: 'rs-card is-no' }, h('div', { cls: 'rs-line' }, h('h2', null, parts.length === 1 ? w.part[to] : w.changes), badge(w.rejected, 'no', 'no')),
            h('p', null, `“${me.rejectReason}”`), note(me.live ? w.rejectedNote : w.rejectedNew),
            me.live && to ? cancel(null, button(w.fix(w.part[to]), 'btn-primary', () => edit(to))) : null);
    }
    function unsentCard() {
        const parts = changed();
        if (me.sentAt || !parts.length) return null;
        return h('section', { cls: 'rs-card' }, h('div', { cls: 'rs-line' }, h('h2', null, w.unsent), badge(w.notSent, 'plain', 'pen')),
            h('p', null, w.unsentText(partList(parts))), cancel(null, button(w.send, 'btn-primary', (e) => run(e.currentTarget, w.sending, () => save({}, true)))));
    }

    // --- a new shop ---
    function checklist(fresh) {
        const left = STEPS.filter((k) => !ready(k));
        const go = left.length ? button(w.next(w.part[left[0]]), 'btn-primary rs-big', () => edit(left[0]))
            : button(w.send, 'btn-primary rs-big', (e) => run(e.currentTarget, w.sending, () => save({}, true)));
        return h('section', { cls: 'rs-card' }, h('h2', null, w.setup), h('p', null, w.setupCount(STEPS.length - left.length)),
            h('ol', { cls: 'rs-steps' }, [...STEPS, EXTRA].map((k, i) => {
                const ok = ready(k);
                return h('li', { cls: (ok ? 'is-done' : '') + (k === fresh && ok ? ' is-new' : '') }, h('button', { type: 'button', onclick: () => edit(k) },
                    h('span', { cls: 'rs-nb', 'aria-hidden': 'true' }, h('i', null, k === EXTRA ? '+' : String(i + 1)), icon('tick')),
                    h('span', { cls: 'rs-tx' }, h('b', null, w.part[k]), h('small', null, ok ? said(k) : w.step[k]), ok && h('span', { cls: 'sr-only' }, w.done)),
                    h('span', { cls: 'rs-go' }, ok ? w.edit : w.fill)));
            })), go);
    }
    function checking(play) {
        const more = h('div', { cls: 'celebrate-acts' }, button(w.reviewEdit, 'btn-link', () => { peek = true; home(); }));
        const node = window.Celebrate({ tag: 'h2', title: w.review, text: w.reviewText, steps: w.reviewSteps, icon: 'eye', actions: more });
        if (!play) node.classList.add('is-still');
        return node;
    }

    // -------------------------------------------------------- one part ---
    // Saves some parts of the draft; send asks the owner to check all of it.
    async function save(changes, send, k) {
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
            const mine = missing.filter((m) => STEPS.includes(m));
            if (Object.keys(changes).length) { // keep what was typed; only the sending has to wait
                await call('draft', { rev: me.rev, changes, send: false });
            }
            await refresh();
            return leave('', { warn: mine.length ? w.next(partList(mine)) : w.needOwner });
        }
        const first = !me.live;
        await refresh();
        if (send) peek = false;
        leave(send ? (first ? '' : w.sent) : w.saved, { fresh: k, celebrate: send && first });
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

    function edit(k) {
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
            sendDraft: (check) => send(setup ? w.save : w.send, setup ? w.saving : w.sending, check, (v) => { mine.dirty = false; return save(v, !setup, k).catch((e) => { mine.dirty = true; throw e; }); }, setup ? w.setupNote : w.sendNote),
            sendNow: (path, check, text) => send(w.save, w.saving, check, async (v) => { await call(path, v); mine.dirty = false; await refresh(); leave(text || (me.live ? w.savedLive : w.saved), { fresh: k }); }, me.live && k !== 'closing' ? w.liveNote : ''),
            ask: (check) => send(w.askSend, w.sending, check, async (v) => { await call('requests', v); mine.dirty = false; await refresh(); leave(w.askSent); }) };
        const touch = () => { mine.dirty = true; };
        const page = EDITORS[k](parts, touch);
        show('is-edit', page);
    }

    const EDITORS = {
        name(p) {
            const name = field(w.part.name, { value: me.draft.name || '', maxlength: '80', hint: w.nameHint, autocomplete: 'organization' });
            return [p.back, h('h1', null, w.part.name), h('section', { cls: 'rs-card' }, name.node), p.sendDraft(() => {
                if (name.value) return { name: name.value };
                name.complain(w.needName); name.input.focus(); return null;
            })];
        },

        hours(p) {
            const days = week(me.draft.hours).map((d, i) => {
                const open = tick(w.days[i], { checked: d.open });
                const from = h('input', { type: 'time', 'aria-label': w.from(w.days[i]), disabled: !d.open });
                const to = h('input', { type: 'time', 'aria-label': w.to(w.days[i]), disabled: !d.open });
                from.value = d.from; to.value = d.to;
                open.input.addEventListener('change', () => { from.disabled = to.disabled = !open.input.checked; });
                return { node: h('div', { cls: 'rs-day' }, open.node, from, to), open: open.input, from, read: () => ({ open: open.input.checked, from: from.value, to: to.value }) };
            });
            const error = h('p', { cls: 'rs-error', role: 'alert' });
            return [p.back, h('h1', null, w.part.hours), note(w.hoursNote), h('section', { cls: 'rs-card' }, days.map((d) => d.node), error), p.sendNow('hours', () => {
                const all = days.map((d) => d.read());
                const wrong = days[all.findIndex((v) => v.open && !(v.from && v.to && v.to > v.from))];
                error.textContent = wrong ? w.badHours : all.some((v) => v.open) ? '' : w.needDay;
                if (!error.textContent) return { hours: hoursFrom(all) };
                (wrong ? wrong.from : days[0].open).focus();
                return null;
            })];
        },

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
            const full = note(w.max);
            const settle = () => {
                const left = SERVICES.filter((s) => !rows.some((r) => r.key === s));
                more.replaceChildren(...left.map((s) => button(serviceName(s), 'rs-chip', () => {
                    touch();
                    more.hidden = true;
                    add.setAttribute('aria-expanded', 'false');
                    error.textContent = '';
                    put(s, null, false).price.focus();
                })));
                add.hidden = rows.length >= 6;
                full.hidden = rows.length < 6;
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
            return [p.back, h('h1', null, w.part.services), note(w.priceNote), h('section', { cls: 'rs-card' }, list, error, add, more, full), p.sendDraft(() => {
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
                    const select = h('select', { 'aria-label': w.labelOf(i + 1), onchange: () => { x.label = select.value; touch(); paint(); grid.querySelectorAll('select')[i].focus(); } }, LABELS.map((l) => h('option', { value: l }, labelName(l))));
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
                    const label = LABELS.find((l) => !list.some((x) => x.label === l)) || 'other';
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
            return [p.back, h('h1', null, w.part.offer), note(w.offerNote), h('section', { cls: 'rs-card' }, ms.node, en.node, code.node), p.sendDraft(() => {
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

        address(p, touch) {
            const next = field(w.newAddress, { maxlength: '300', autocomplete: 'street-address' });
            const pin = window.ShopPin.field({ lang, id: 'rs-pin', errorClass: 'rs-error', start: { lat: me.lat, lon: me.lon }, changed: touch });
            return [p.back, h('h1', null, w.askAddress), note(w.askAddressNote), h('section', { cls: 'rs-card' }, h('p', null, h('strong', null, w.current + ': '), me.address), next.node, pin.node), p.ask(() => {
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
            const next = field(w.newNumber, { type: 'tel', maxlength: '30', placeholder: '012-345 6789', autocomplete: 'off' });
            return [p.back, h('h1', null, w.askNumber), note(w.askNumberNote), h('section', { cls: 'rs-card' }, h('p', null, h('strong', null, w.current + ': '), phone(me.loginPhone)), next.node), p.ask(() => {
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
