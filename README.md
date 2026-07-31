# SiswaSpecs

Portal spesifikasi laptop untuk pelajar dan graduan universiti Malaysia.

Static site, vanilla HTML/CSS/JS, tiada build step. Frontend bercakap dengan
API Railway (`API_BASE` dalam `app.js`) untuk submission dan Q&A, dengan
`localStorage` sebagai cache dan `seedData.js` sebagai fallback bila API tak
dapat dihubungi. Data Teroka (kedai dan model) datang dari JSON dalam repo
di bawah `data/`.

## Live

- Netlify (frontend): https://siswaspec.netlify.app
- Railway (API): https://api-production-60dc.up.railway.app — nilai `API_BASE`,
  mesti kekal selari dengan `connect-src` dalam `_headers` atau CSP akan blok fetch

## Struktur

| Fail | Guna |
|------|------|
| `index.html` | Semua 7 view dalam satu halaman |
| `app.js` | Objek `app` global: state, render, handler |
| `seedData.js` | 15 submission, 5 Q&A, 6 tips, 4 `courseRequirements` |
| `styles.css` | Minimalis flat: kertas putih hangat, garis 1px, aksen marigold |
| `data/shops.json` | 84 kedai (5 kurasi + 79 OSM), dijana oleh `siswaspec-orchestra/shops/fetch_shops.py` — dijalankan manual, tiada cron |
| `data/models.json` | Model Teroka, direfresh cron `siswaspec-models-refresh` (22:30 UTC harian) |
| `assets/og-image.png` | Kad kongsi 1200x630 (og:image), dijana `siswaspec-deploy/make_og_image.py` |
| `assets/favicon.svg` | Favicon SVG, motif sama dengan kad kongsi |
| `assets/apple-touch-icon.png` | Ikon 180x180 opaque (iOS abai SVG dan isi hitam pada transparency) |

## Tab

1. **Dashboard** — statistik, carta RAM, survival tips
2. **Teroka** — grid card, carian, tapis kategori/jenama/bajet, 5 mod sort
3. **Kongsi** — borang submit spesifikasi, star rating
4. **Quick Match** — wizard 3 langkah, keluar top 3 dengan skor kesesuaian. Bajet ialah **tapisan keras**, bukan pemberat: apa-apa di atas bajet dikeluarkan sebelum pemarkahan
5. **Bandingkan** — sehingga 3 laptop side-by-side
6. **Q&A** — soal jawab komuniti per kategori
7. **Leaderboard** — ranking universiti, skor `(count x 3) + (helpful x 2) + (avgRating x 10)`. Formula didedah pada UI, dengan ambang sampel minimum 3 sumbangan

## Deploy

Push ke `main` mencetuskan deploy automatik di Netlify.

Deploy manual (fallback):

```bash
python3 mkzip.py
curl -X POST -H "Authorization: Bearer $NETLIFY_TOKEN" \
  -H "Content-Type: application/zip" \
  --data-binary @siswaspec.zip \
  "https://api.netlify.com/api/v1/sites/$SITE_ID/deploys"
```

## Keselamatan

Submission dan Q&A ditulis ke API Railway; `localStorage` hanyalah cache sisi
klien. OWASP jelas menyatakan storan sisi klien tiada jaminan kerahsiaan dan
satu XSS boleh membaca atau menulis segala isinya, jadi apa-apa yang dibaca
balik dari `localStorage` dianggap input tidak dipercayai dan disemak skema
(`coerceSubmissions`, `coerceQa`) sebelum sampai ke state. Dua garis pertahanan
dipakai.

**1. Tiada `on*` inline sama sekali.** Semua interaksi melalui atribut
`data-act` dan satu listener terwakil (`initDelegatedEvents`). Ini yang
membolehkan CSP tidak memerlukan `'unsafe-inline'` pada `script-src`. Menambah
satu handler inline akan memecahkan jaminan itu secara senyap.

**2. Isi `localStorage` dilayan sebagai input tidak dipercayai.** Setiap kunci
dibaca melalui `readStored()` lalu ditapis oleh skema (`coerceSubmissions`,
`coerceQa`): string di-escape dan dihadkan panjang, nombor dikepit ke julat
munasabah, baris rosak dibuang. Payload bermasalah jatuh balik ke seed data.
`saveToStorage()` juga dilindungi cuba-tangkap kerana `setItem` membaling bila
kuota penuh atau dalam mod peribadi Safari.

Header dihidangkan dari `_headers` (Netlify): CSP `default-src 'none'` dengan
`script-src 'self'`, ditambah `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`, `X-Frame-Options`, dan dua header Cross-Origin.
`style-src-attr 'unsafe-inline'` dikekalkan kerana lebar bar carta ditetapkan
melalui atribut `style` semasa runtime.

## Nota teknikal

- Pilihan **Bandingkan** disimpan dalam `siswaSpecs_compare`. Id yang sudah tiada dalam set submission ditapis semasa muat.
- Nama universiti dihantar melalui atribut `data-uni` dengan `escapeAttr()`, bukan `onclick` inline. Klik dikendalikan oleh satu listener terwakil (`initDelegatedEvents`).
- `renderAnalytics()` menjana 4 carta melalui `renderBarChart()`: RAM, julat harga, jenama, penggunaan GPU diskrit.
- Quick Match mengambil kira `minStorageGb` (+10 jika cukup, -10 jika tidak). Skor dihadkan pada 100, jadi beberapa laptop yang layak boleh sama-sama mencapai 100.
- Bajet Quick Match ditapis sebelum pemarkahan (`QM_RESULT_LIMIT` mengawal berapa kad keluar). Nota bajet dan bilangan kad kongsi pemalar yang sama supaya teks tak boleh bercanggah dengan grid.
- Pill skor bertingkat: ≥70 hijau, ≥45 amber, bawah itu kelabu. Tajuk keputusan ikut skor tertinggi, jadi "Cadangan Terbaik" tak muncul untuk padanan lemah.
- Pilihan keutamaan "ringan & bateri" **dibuang**, bukan dibaiki: data submission tiada medan berat atau bateri, jadi tapisan itu tak boleh disokong.
- Undi helpful adalah toggle, untuk submission dan jawapan Q&A. Klik kedua menarik balik undi dan kiraan tidak boleh jatuh bawah 0. Ledger disimpan per-pelayar dalam `siswaSpecs_helpful` (kunci jawapan berawalan `answer:`) — ini penghadang klik berganda, bukan pengesahan identiti.
- Undi jawapan **local-only**: tiada endpoint API untuknya, jadi kiraan itu per-pelayar dan bukan jumlah komuniti.
- Kad Quick Match dan senarai Q&A dibina dengan `createElement`/`textContent`, bukan `innerHTML`. Q&A menerima teks orang awam, jadi ia guna corak paling selamat yang ada dalam fail ini.
- Tag kursus disimpan sebagai kunci mesin (`CS`, `Art-Design`) dan diterjemah pada masa render melalui `COURSE_TAG_LABELS`. Kunci tak dikenali jatuh balik kepada dirinya sendiri, bukan kosong.
- Jawapan melebihi `ANSWER_CLAMP_CHARS` (180) dikuncup dalam `<details>`.
- Carta dashboard menunjukkan `n=` mentah di bawah setiap peratus, dan satu baris asas sampel di atas grid. Ambangnya `ANALYTICS_MIN_SAMPLE` (30), sengaja lebih tinggi daripada `LEADERBOARD_MIN_SAMPLE` (3): meranking satu universiti perlukan bukti lebih sedikit daripada mendakwa apa graduan biasanya beli.
- Lajur nilai carta ialah `2.5rem` walaupun ia memuat "67%" atas "n=10" — kiraan itu **bertindan**, jadi lajur perlu `max()` kedua-duanya (33px kes terburuk), bukan jumlahnya. Jangan saiz lajur ini dari `.chart-val.scrollWidth`: pada flex column ia jenuh ke lebar bekas dan akan lapor mana-mana lajur sebagai penuh tepat.
- `og:url` dan `canonical` menuding ke origin kosong, bukan route hash: semua view duduk di `index.html` di belakang `#/`, dan crawler buang fragment.
- `theme-color` (`#fbf6ef`) ialah resolusi sRGB bagi token `--paper` oklch. Kalau paletnya berubah hue, nilai ini kena dikira semula, bukan diteka.
- Kad kategori/keutamaan Quick Match ialah `<button>` sebenar, bukan `<div data-act>`. Selepas setiap peralihan langkah, fokus dialihkan ke heading langkah baru (`focusQmStep`) kerana butang yang ditekan menjadi tersembunyi dan fokus akan jatuh ke `<body>`. `handleAnswerVote` buat perkara sama selepas `renderQAView` membina semula senarai.
