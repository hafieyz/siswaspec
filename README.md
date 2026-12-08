# SiswaSpecs

Portal spesifikasi laptop untuk pelajar dan graduan universiti Malaysia.

Static site, vanilla HTML/CSS/JS, tiada build step. Frontend bercakap dengan
API Railway (`API_BASE` dalam `app.js`) untuk submission dan Q&A, dengan
`localStorage` sebagai cache dan `seedData.js` sebagai fallback bila API tak
dapat dihubungi. Data Teroka (kedai dan model) datang dari JSON dalam repo
di bawah `data/`.

## Live

- Netlify (frontend): https://siswaspecs.com (primary domain; https://siswaspec.netlify.app redirects there)
- Railway (API): https://api-production-60dc.up.railway.app — nilai `API_BASE`,
  mesti kekal selari dengan `connect-src` dalam `_headers` atau CSP akan blok fetch

## Struktur

| Fail | Guna |
|------|------|
| `index.html` | Semua 7 view dalam satu halaman |
| `theme.js` | Resolusi tema (light/dark) sebelum paint pertama. Mesti dimuat sinkron dalam `<head>` |
| `app.js` | Objek `app` global: state, render, handler |
| `advisor.js` | Panel sembang "Tanya SiswaSpecs" (AI). Dimuat selepas `app.js` |
| `seedData.js` | 15 submission, 5 Q&A, 6 tips, 4 `courseRequirements` |
| `styles.css` | Minimalis flat: kertas putih hangat, garis 1px, aksen marigold |
| `data/shops.json` | 84 kedai (5 kurasi + 79 OSM), dijana oleh `siswaspec-orchestra/shops/fetch_shops.py` — dijalankan manual, tiada cron |
| `data/models.json` | Model Teroka, direfresh cron `siswaspec-models-refresh` (22:30 UTC harian) |
| `data/model-specs.json` | Spesifikasi (RAM, storan, CPU, GPU, OS) yang diekstrak AI daripada tajuk `models.json`, untuk AI advisor. Dijana workflow `.github/workflows/extract-specs.yml`; jangan sunting dengan tangan |
| `assets/brand/` | Logo rasmi: fail asal pemilik (`siswaspecs-logo-original.jpg`) dan lukisan semula SVG (`logo-mark.svg`) |
| `assets/og-image.png` | Kad kongsi 1200x630 (og:image), dijana `node scripts/make-brand-images.mjs` |
| `assets/favicon.svg` | Favicon SVG: logo atas bulatan arang |
| `assets/apple-touch-icon.png` | Ikon 180x180 opaque (iOS abai SVG dan isi hitam pada transparency), dijana `node scripts/make-brand-images.mjs` |

## Tab

1. **Dashboard** — statistik, Leaderboard universiti, survival tips. Leaderboard: skor `(count x 3) + (helpful x 2) + (avgRating x 10)`, formula didedah pada UI, ambang sampel minimum 3 sumbangan; kedudukan 1–10 dipapar, selebihnya di bawah "Lihat semua universiti". Pautan lama `#/leaderboard` dibawa ke bahagian ini
2. **Teroka** — grid card, carian, tapis kategori/jenama/bajet, 5 mod sort
3. **Kongsi** — borang submit spesifikasi, star rating
4. **Quick Match** — wizard 3 langkah, keluar top 3 dengan skor kesesuaian. Bajet ialah **tapisan keras**, bukan pemberat: apa-apa di atas bajet dikeluarkan sebelum pemarkahan
5. **Bandingkan** — sehingga 3 laptop side-by-side
6. **Q&A** — soal jawab komuniti per kategori

## Tanya SiswaSpecs (AI)

Panel sembang yang mencadangkan 3 laptop di Shopee ikut kursus dan bajet.
Spesifikasi: `docs/specs/ai-advisor.md`. Servis: repo `siswaspec-advisor`.

- **Terbuka kepada semua.** `AI_PUBLIC` di atas `advisor.js`: tukar kepada `false` untuk kembali ke soft launch, di mana panel hanya muncul bila laman dibuka dengan `?ai=1`. Had per IP (30 mesej sehari) dan had belanja harian (`DAILY_CAP_USD`) dikawal oleh servis advisor.
- **Sambungan:** `ADVISOR_BASE` di atas `advisor.js`. Kosong = panel tunjuk "AI sedang berehat". Bila servis Railway wujud, isi URLnya di situ **dan** tambah origin yang sama pada `connect-src` dalam `_headers`, kalau tidak CSP sekat fetch.
- **Protokol:** AG-UI. `POST /agent` dengan perbualan (teks pengguna dan AI sahaja), balasan SSE. `GET /health` hanya bila panel dibuka, bukan semasa laman dimuat.
- **Keselamatan:** semua teks AI dipapar dengan `textContent`. Kad dibina daripada data listing melalui `safeShopeeUrl` dan `modelImageUrl` yang sama dengan Teroka. Perbualan disimpan dalam `sessionStorage` sahaja.
- **Bandingkan:** "+ Bandingkan" pada kad menambah listing Shopee ke tab Bandingkan (id `shopee:<itemid>`). Pautan kongsi shortlist hanya bawa submission komuniti.

## Deploy

Push ke `main` mencetuskan deploy automatik di Netlify. Netlify menjalankan
`npm run build` dan menerbitkan `dist/` (`netlify.toml`): Vite membina pulau
React ke `dist/islands/`, dan `scripts/copy-static.mjs` menyalin laman lama
(`index.html`, fail `.js`/`.css`, `data/`, `assets/`, `vendor/`, `_headers`,
`_redirects`) tanpa diubah.

Deploy manual (fallback):

```bash
npm ci && npm run build
(cd dist && zip -qr ../siswaspec.zip .)
curl -X POST -H "Authorization: Bearer $NETLIFY_TOKEN" \
  -H "Content-Type: application/zip" \
  --data-binary @siswaspec.zip \
  "https://api.netlify.com/api/v1/sites/$SITE_ID/deploys"
```

## Pembangunan (React + Tailwind)

Pelan dan pagar: `docs/specs/react-tailwind.md`, keputusan: `docs/adr/`.
Node 22 (`.nvmrc`).

```bash
npm ci
npm run build          # tsc + Vite + salin laman lama ke dist/
npm run test:unit      # Vitest (src/lib)
npm run test:scripts   # node --test (.github/scripts, scripts)
npm run test:browser   # semua tests/browser/*.cjs terhadap dist/
npm run check:budget   # JS pulau ≤ 120 KB gzip
npm run lighthouse     # median 3 larian mudah alih vs garis dasar
```

Kod baharu: `src/islands/<nama>/` (pulau), `src/components/ui/` (komponen
21st.dev/shadcn), `src/lib/` (bridge, hook, `cn()`). Lesen: `THIRD_PARTY.md`.
CI (`.github/workflows/ci.yml`) menjalankan semuanya sekali bagi setiap PR yang sedia untuk semakan (bukan draf; ADR 0018).

## Ekstrak spesifikasi (AI advisor)

Workflow `Extract laptop specs` berjalan bila `data/models.json` berubah di
`main`, setiap hari 23:17 UTC, atau secara manual (Actions → Run workflow).
Kontrak format `models.json` dan cara job refresh mencetuskan ekstrak: lihat
`data/README.md`.
Hanya tajuk baru atau berubah dihantar ke model. Penyenaraian berbilang varian
dilaporkan pada konfigurasi paling rendah.

Langkah: ujian unit → eval sebenar (`eval-specs.mjs`, gerbang kualiti: gagal =
tiada spesifikasi baru ditulis) → ekstrak → commit `data/model-specs.json`.

| Tetapan | Jenis | Guna |
|---|---|---|
| `SPEC_LLM_API_KEY` | secret (wajib) | Kunci API DeepSeek |
| `SPEC_LLM_BASE_URL` | variable (pilihan) | Lalai `https://api.deepseek.com` |
| `SPEC_LLM_MODEL` | variable (pilihan) | Lalai `deepseek-v4-flash` |

Ujian unit tempatan: `npm run test:scripts`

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

**2. Isi `localStorage` dan respons API dilayan sebagai input tidak dipercayai.**
Setiap kunci dibaca melalui `readStored()` lalu ditapis oleh skema; respons API
melalui skema yang sama (`coerceSubmissions`, `coerceQa`): string dihadkan
panjang, nombor dikepit ke julat munasabah, baris rosak dibuang. Ulasan dan
soal jawab datang dari API sahaja, tiada data contoh
([docs/specs/real-data-only.md](docs/specs/real-data-only.md)); bila API gagal,
laman menunjukkan mesej dengan butang Cuba lagi.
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
- Kad kategori/keutamaan Quick Match ialah `<button>` sebenar, bukan `<div data-act>`. Selepas setiap peralihan langkah, fokus dialihkan ke heading langkah baru (`focusQmStep`) kerana butang yang ditekan menjadi tersembunyi dan fokus akan jatuh ke `<body>`. `handleAnswerVote` buat perkara sama selepas `renderQAView` membina semula senarai.
- `og:url` dan `canonical` menuding ke origin kosong, bukan route hash: semua view duduk di `index.html` di belakang `#/`, dan crawler buang fragment.
- `theme-color` ikut tema: `#fbf6ef` (light) dan `#1a1712` (dark), ditukar oleh `theme.js`. Kedua-duanya resolusi sRGB bagi token `--paper` oklch masing-masing. Kalau paletnya berubah hue, nilai ini kena dikira semula melalui matriks Oklab, bukan diteka.

## Tema gelap

- Dark mode override **lapisan token sahaja** — satu blok `:root[data-theme="dark"]`. Setiap rule lain dalam `styles.css` sudah guna `var(--token)`, jadi tiada rule kedua perlu ditulis. Itu sebabnya palet ditokenkan dari awal.
- **Tiada `@media (prefers-color-scheme: dark)`.** `theme.js` selesaikan pilihan sistem dan tulis `data-theme` sebelum paint, jadi atribut itu sentiasa ada. Blok media hanya jadi salinan kedua nilai yang sama untuk diselaraskan.
- `theme.js` **mesti** sinkron dalam `<head>`, bukan `defer` dan bukan di hujung `<body>`. CSP `script-src 'self'` (tanpa `unsafe-inline`) bermakna snippet inline biasa akan diblok, jadi fail berasingan adalah satu-satunya versi yang berfungsi di sini. Kalau ia dipindah ke bawah, pelawat dark mode nampak kilat putih pada setiap navigasi.
- `--on-accent` ialah **satu-satunya token yang tidak terbalik**. Marigold kekal isian cerah dalam kedua-dua tema, jadi teks di atasnya kena kekal gelap. Kalau ia alias `--ink`, dark mode akan letak teks hampir-putih atas isian cerah.
- Pelawat tanpa JS dapat tema light, iaitu default reka bentuk laman dan berfungsi penuh.
- Tema hanya ikut OS **selagi** pelawat belum pilih sendiri. Selepas mereka tekan toggle, perubahan OS tidak boleh menimpa pilihan itu.
- `theme.js` tidak boleh panggil `app.js` terus: `app.js` guna `const app` yang tidak pernah masuk ke `window`. Ia hantar event `siswatheme:change`, dan `app.initTheme()` yang langgan.
- Tile OSM ialah raster pihak ketiga — token tak boleh warnakannya. `--tile-filter` invert `.leaflet-tile-pane` **sahaja**, bukan `.leaflet-container`, kerana container akan terbalikkan 84 marker pin juga.
- Chrome Leaflet sendiri hardcode light dalam 13 tempat dalam `vendor/leaflet.css`. Ia ditimpa dalam `styles.css` berskop `[data-theme="dark"]`, bukan diedit dalam fail vendor: fail itu vendored verbatim supaya boleh diganti bila Leaflet naik versi.
