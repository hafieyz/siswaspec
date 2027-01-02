// What a preview shows instead of the live API's answers (docs/specs/
// preview-links.md). Everything here is made up: people, universities, shops,
// numbers and aid. Keep it that way, and keep "contoh" in every link, which is
// how preview.js knows not to open it. Only previews get this file.
(() => {
  'use strict';
  const DAY = 86400000;
  const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
  // A day in Malaysia, `days` from today: aid is always open, soon or closed.
  const day = (days) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date(Date.now() + days * DAY));

  const review = (id, name, university, course, courseCategory, laptop, specs, priceRm, rating, helpfulCount, days, reviewText, photo) => ({
    id, name, university, course, courseCategory, laptopBrand: laptop[0], laptopModel: laptop[1],
    cpu: specs[0], gpu: specs[1], ramGb: specs[2], storageGb: specs[3], priceRm, rating, reviewText, helpfulCount, createdAt: ago(days), hasPhoto: !!photo, photo,
  });
  const submissions = [
    review('contoh-1', 'Aina Contoh', 'Universiti Contoh Utara', 'Sains Komputer', 'CS', ['ASUS', 'Vivobook 15'], ['Intel Core i5-1235U', null, 16, 512], 2599, 5, 14, 3, 'Ringan dan laju untuk coding. Bateri cukup untuk satu hari kuliah.', 'laptop-1'),
    review('contoh-2', 'Hakim Contoh', 'Universiti Contoh Selatan', 'Kejuruteraan Mekanikal', 'Engineering', ['Lenovo', 'LOQ 15'], ['AMD Ryzen 5 7235HS', 'NVIDIA RTX 3050', 16, 512], 3299, 4, 11, 6, 'SolidWorks jalan lancar. Kipas agak bising bila buat simulasi.', 'laptop-2'),
    review('contoh-3', 'Mei Contoh', 'Kolej Contoh', 'Reka Bentuk Grafik', 'Art-Design', ['Apple', 'MacBook Air M2'], ['Apple M2', null, 8, 256], 4299, 5, 9, 9, 'Warna skrin cantik untuk kerja reka bentuk. Storan 256GB cepat penuh.', 'laptop-3'),
    review('contoh-4', 'Priya Contoh', 'Universiti Contoh Timur', 'Perubatan', 'Health-Medicine', ['Acer', 'Swift Go 14'], ['Intel Core i5-13500H', null, 16, 512], 3199, 5, 8, 12, 'Senang dibawa ke hospital dan kuliah. Skrin jelas untuk baca nota.'),
    review('contoh-5', 'Danial Contoh', 'Politeknik Contoh', 'Diploma Seni Bina', 'Architecture', ['MSI', 'Thin 15'], ['Intel Core i5-12450H', 'NVIDIA RTX 4050', 16, 512], 3699, 4, 7, 16, 'Revit dan SketchUp okay. Pengecas besar, kena bawa beg yang sesuai.'),
    review('contoh-6', 'Sofea Contoh', 'Universiti Contoh Barat', 'Pentadbiran Perniagaan', 'Business-Humanities', ['HP', '14s'], ['AMD Ryzen 5 5500U', null, 8, 512], 1899, 4, 6, 20, 'Cukup untuk Word, Excel dan kelas online. Harga pun berpatutan.'),
    review('contoh-7', 'Jason Contoh', 'Universiti Contoh Selatan', 'Sains Data', 'Data-Science-AI', ['Lenovo', 'IdeaPad Slim 5'], ['AMD Ryzen 7 7730U', null, 16, 512], 2999, 5, 6, 25, 'Python dan Jupyter laju. Model besar saya latih di Google Colab.'),
    review('contoh-8', 'Balqis Contoh', 'Universiti Contoh Utara', 'Komunikasi Massa', 'Multimedia-Film', ['ASUS', 'TUF Gaming A15'], ['AMD Ryzen 7 7435HS', 'NVIDIA RTX 4060', 16, 1024], 4599, 5, 5, 31, 'Edit video 4K tanpa masalah. Agak berat kalau bawa setiap hari.', 'laptop-1'),
    review('contoh-9', 'Irfan Contoh', 'Kolej Contoh', 'Teknologi Maklumat', 'CS', ['Dell', 'Inspiron 14'], ['Intel Core i3-1215U', null, 8, 256], 1799, 3, 4, 38, 'Boleh guna untuk asas programming. Perlahan bila buka banyak tab.'),
    review('contoh-10', 'Grace Contoh', 'Universiti Contoh Timur', 'Perakaunan', 'Business-Humanities', ['Acer', 'Aspire 5'], ['Intel Core i5-1235U', null, 8, 512], 2199, 4, 3, 45, 'Papan kekunci ada nombor, senang untuk kerja akaun.'),
    review('contoh-11', 'Zaid Contoh', 'Politeknik Contoh', 'Diploma Kejuruteraan Elektrik', 'Engineering', ['HP', 'Victus 15 dengan nama model yang panjang'], ['AMD Ryzen 5 8645HS', 'NVIDIA RTX 3050', 16, 512], 3099, 4, 2, 52, 'MATLAB dan Proteus laju. Skrin okay untuk kelas malam.'),
    review('contoh-12', 'Nadia Contoh', 'Universiti Contoh Barat', 'Pendidikan Awal Kanak-kanak', 'Business-Humanities', ['Apple', 'MacBook Air M1'], ['Apple M1', null, 8, 256], 3299, 5, 1, 60, 'Bateri tahan dua hari untuk tulis tugasan.', 'laptop-3'),
  ];

  const answer = (id, answeredBy, answerBody, days) => ({ id, answeredBy, answerBody, helpfulCount: 0, createdAt: ago(days) });
  const qa = [
    { id: 'contoh-q1', questionTitle: 'RAM 8GB cukup untuk kursus Sains Komputer?', questionBody: 'Saya akan masuk semester depan. Bajet RM2,500 sahaja.', askedBy: 'Farah Contoh', courseTag: 'CS', createdAt: ago(2),
      answers: [answer('contoh-a1', 'Hakim Contoh', 'Cari yang RAM boleh ditambah. Mula 8GB dahulu, naik ke 16GB kemudian.', 1), answer('contoh-a2', 'Aina Contoh', '16GB lebih selesa kalau guna Android Studio.', 1)] },
    { id: 'contoh-q2', questionTitle: 'MacBook sesuai untuk pelajar kejuruteraan?', questionBody: 'Ramai kawan guna Mac. Perisian kursus saya perlukan Windows?', askedBy: 'Wei Contoh', courseTag: 'Engineering', createdAt: ago(8),
      answers: [answer('contoh-a3', 'Zaid Contoh', 'Tanya fakulti dahulu. SolidWorks hanya untuk Windows.', 7)] },
    { id: 'contoh-q3', questionTitle: 'Berat laptop yang selesa dibawa setiap hari?', questionBody: 'Saya naik bas dan berjalan kaki ke kelas.', askedBy: 'Lina Contoh', courseTag: 'Business-Humanities', createdAt: ago(15), answers: [] },
  ];

  const photos = (...labels) => labels.map((label) => ({ id: 'contoh-' + label, label }));
  const partners = {
    feePaid: false,
    partners: [
      { id: 'rk-contoh-1', shopId: null, lat: 3.13, lon: 101.74, reach: null, name: 'Kedai Komputer Contoh', place: 'Cheras, Kuala Lumpur', hours: 'Mo-Sa 10:00-19:00', phone: '60123456789', whatsapp: '60123456789',
        offer: { ms: '10% diskaun upah servis', en: '10% off labour', code: 'CONTOH10' }, photos: photos('front', 'counter', 'service'),
        links: { website: 'https://www.kedaicontoh.com.my', instagram: 'kedai.contoh' }, services: [{ key: 'windows', priceRm: 50 }, { key: 'ssd', priceRm: 40 }, { key: 'screen', priceRm: null }], pricesOn: day(-10), askPrice: false, closedUntil: null,
        branches: [{ id: 'br-contoh-1', shopId: null, lat: 2.9935, lon: 101.7874, place: 'Kajang, Selangor', hours: 'Mo-Su 09:00-21:00', phone: null, whatsapp: '60123456789', photos: photos('front'), closedUntil: null }] },
      { id: 'rk-contoh-2', shopId: null, lat: 3.075, lon: 101.51, reach: null, name: 'Laptop Contoh', place: 'Shah Alam, Selangor', hours: 'Mo-Fr 09:00-18:00', phone: null, whatsapp: '60123456789',
        offer: null, photos: photos('counter'), links: null, services: [{ key: 'battery', priceRm: 120 }, { key: 'cleaning', priceRm: 60 }], pricesOn: day(-20), askPrice: false, closedUntil: null, branches: [] },
      { id: 'rk-contoh-3', shopId: null, lat: null, lon: null, reach: { ways: ['visit', 'campus'], campuses: ['uptm', 'ukm'] }, name: 'Servis Laptop Contoh', place: 'Bangi, Selangor', hours: 'Mo-Su 10:00-22:00', phone: null, whatsapp: '60123456789',
        offer: { ms: 'Pemeriksaan percuma', en: 'Free check', code: 'CONTOH' }, photos: photos('service'), links: null, services: [{ key: 'software', priceRm: 30 }, { key: 'data', priceRm: null }], pricesOn: day(-5), askPrice: false, closedUntil: null, branches: [] },
    ],
  };

  const aid = [
    ['Johor', { closes: day(5), gives: 'laptop', amount: 2000, who: ['native', 'b40'] }], ['Kedah', { closes: day(30), who: ['native', 'b40m40'] }], ['all', { closes: null, gives: 'money', amount: 1500, who: ['b40', 'degree'] }],
    ['Selangor', { opens: day(12), closes: day(45), who: ['native', 'year1'] }], ['Sarawak', { opens: day(-200), closes: day(-170) }],
  ].map(([place, more], i) => ({
    id: 'aid-' + String(i + 1).padStart(12, '0'), place, uni: '', name: place === 'all' ? { ms: 'Bantuan Laptop Contoh', en: 'Sample Laptop Aid' } : { ms: 'Bantuan Laptop Contoh ' + place, en: 'Sample Laptop Aid ' + place },
    giver: 'Yayasan Contoh', gives: 'voucher', amount: 1000, who: ['b40'], note: { ms: '', en: '' }, opens: day(-20), closes: day(20), url: 'https://www.contoh.gov.my/laptop', checked: day(-1), linkBad: false, ...more,
  }));

  globalThis.PREVIEW_DATA = { submissions, qa, partners, aid };
})();
