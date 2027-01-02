# SiswaSpecs

Portal spesifikasi laptop untuk pelajar dan graduan universiti Malaysia.

Laman statik: HTML, CSS dan JS biasa, ditambah beberapa pulau React kecil
yang dibina oleh Vite (`npm run build`, lihat Deploy). Ulasan graduan dan Q&A
datang dari API Railway sahaja (`API_BASE` dalam `app.js`); tiada data contoh
([docs/specs/real-data-only.md](docs/specs/real-data-only.md)). `seedData.js`
hanya menyimpan tips dan keperluan kursus. Data Teroka (kedai dan model
Shopee/Lazada) datang dari JSON dalam repo di bawah `data/`.

## Live

- Netlify (frontend): https://siswaspecs.com (primary domain; https://siswaspec.netlify.app redirects there)
- Railway (API): https://api-production-60dc.up.railway.app (repo `siswaspec-api`), nilai `API_BASE`
- Railway (AI advisor): https://advisor-production-097c33e1.up.railway.app (repo `siswaspec-advisor`), nilai `ADVISOR_BASE`
- Kedua-dua origin Railway mesti kekal selari dengan `connect-src` dalam `_headers`, atau CSP akan blok fetch

## Struktur

| Fail | Guna |
|------|------|
| `index.html` | Semua 7 view dalam satu halaman |
| `theme.js` | Resolusi tema (light/dark) sebelum paint pertama. Mesti dimuat sinkron dalam `<head>` |
| `i18n.js` | Bahasa laman (BM atau EN) sebelum paint pertama: hantar ke `/en/` bila pelawat pilih English, `I18n.t()` untuk teks yang dibina dalam pelayar. Juga sinkron dalam `<head>` |
| `i18n/` | Kamus `ms.json` dan `en.json`, dan `config.json` (`englishLive`). Lihat Bahasa Inggeris di bawah |
| `app.js` | Objek `app` global: state, routing, render, handler |
| `advisor.js` | AI advisor: kotak Tanya, jawapan dan kad laptop. Dimuat selepas `app.js` |
| `hero.js` | Hero Utama: kotak Tanya, chip contoh, borang kursus + bajet (desktop), hero padat, menu Komuniti |
| `review-wall.js` | Dinding ulasan bergerak di Teroka: bila ia dipapar, dan ulasan penuh dalam dialog |
| `review-filter.js` | Carian, penapis dan susunan ulasan di Teroka: menu dengan bilangan, tag, helaian di telefon, dan maskot bila tiada hasil |
| `review-strip.js` | Jalur ulasan bergerak di bawah hero, bila cukup ulasan sebenar |
| `tips-strip.js` | Soalan biasa pelajar baharu di Tanya Komuniti: baris bergerak, maskot menjawab |
| `aid.js`, `aid-map.js`, `aid-shapes.js`, `aid-icons.js`, `aid.css` | Halaman Bantuan Laptop: kad dan tarikh, peta negeri dengan maskot, bentuk negeri, gambar setiap negeri. Dimuat hanya bila halaman itu dibuka |
| `motion.js` | Pembantu animasi kongsi (`Motion`): ikut `prefers-reduced-motion`, berhenti bila di luar skrin |
| `privasi.html`, `404.html` | Dasar privasi, dan halaman "tidak dijumpai" |
| `seedData.js` | 6 tips pelajar baharu dan 8 `courseRequirements` (fallback bila API tak dapat dihubungi) |
| `styles.css` | Minimalis flat: kertas putih hangat, garis 1px, aksen marigold |
| `src/islands/` | Pulau React: `podium` (Leaderboard), `toaster` (notifikasi), `dock` (aktiviti langsung di telefon), `hero-floaters`, `hero-mascot` (maskot hero dan gelembung kata), `avatar` (maskot kecil di kepala jawapan "SiswaSpecs AI"), `tips` (kad bercahaya Tip Pelajar Baharu), `review-wall` (dinding ulasan bergerak di Teroka), `probe` (ujian pemasangan) |
| `data/shops.json` | 84 kedai (5 kurasi + 79 OSM), dijana oleh `siswaspec-orchestra/shops/fetch_shops.py` — dijalankan manual, tiada cron |
| `data/models.json` | Listing Teroka dari Shopee dan Lazada. Baris Shopee ditulis workflow `.github/workflows/shopee-prices.yml` (00:17 UTC harian) dan baris Lazada (`shop: "lazada"`) oleh `.github/workflows/lazada-fetch.yml` (22:43 UTC harian). Kontrak format: `data/README.md` |
| `data/shopee-picks.json`, `.github/data/shopee-links.json` | Senarai foto Shopee yang diluluskan (tangan, melalui PR sahaja) dan pautan `invl.me` setiap laptop Shopee (ditulis job harga Shopee) |
| `data/model-specs.json` | Spesifikasi (RAM, storan, CPU, GPU, OS) yang diekstrak AI daripada tajuk `models.json`, untuk AI advisor. Dijana workflow `.github/workflows/extract-specs.yml`; jangan sunting dengan tangan |
| `assets/brand/` | Logo rasmi: fail asal pemilik (`siswaspecs-logo-original.jpg`) dan lukisan semula SVG (`logo-mark.svg`). Maskot: `siswa-mascot-still.webp` (imej pegun dalam HTML), `siswa-mascot.webp` (helaian animasi kecil, telefon dan jawapan) dan `siswa-mascot-hd.webp` (helaian penuh 384px, bingkai pemilik dibesarkan dengan AI, desktop sahaja) |
| `assets/og-card-mascot.jpg` | Kad kongsi 1200x630 (og:image), karya pemilik (2026-12-26); latar atas dan bawah dipanjangkan supaya muat. Kad baharu perlu nama fail baharu, dan nama lama dihala dalam `_redirects` |
| `assets/favicon.svg` | Favicon SVG: logo atas bulatan arang |
| `GLOSSARY.md` | Istilah domain (Senior, Review, Listing, Hero, Ask box, Compact hero…) yang dipakai dalam kod, ujian dan spec |
| `assets/apple-touch-icon.png` | Ikon 180x180 opaque (iOS abai SVG dan isi hitam pada transparency), dijana `node scripts/make-brand-images.mjs` |

## View

Routing guna hash (`#/explore/models`, `#/qa/<id>`); URL ialah sumber kebenaran
untuk view yang dipapar (`applyRoute`).

1. **Utama** (`#/dashboard`): hero dengan maskot, kotak Tanya (AI advisor), chip contoh dan jalur ulasan. Di desktop (900px ke atas) dua lajur: tajuk dan kotak Tanya di kiri, maskot di kanan. Maskot bertindak balas dengan gelembung kata (salam, tanya bajet, "Saya dengar…"); di telefon gelembung duduk di atas topi graduan maskot. Bila advisor tak tersedia atau had harian AI dicapai, butang "Cuba Quick Match" ganti kotak itu, di desktop dan telefon, dengan satu baris sebab
2. **Ulasan Graduan** (`#/explore`): grid kad, carian, tapis kategori/jenama/bajet, 5 mod sort. Di telefon, penapis dalam bottom sheet "Tapis"; di desktop (1100px ke atas) dua baris tiga lajur
   - **Kedai Berdekatan** (`#/explore/shops`): peta Leaflet (tile OSM) dan senarai 84 kedai
   - **Cari Model** (`#/explore/models`, menu Cari Laptop): listing Shopee dan Lazada, tapis ikut kedai, harga dan umur harga dipapar
   - Tiga halaman ini dahulu tab di bawah "Teroka" dan masih berkongsi `#view-explore`. Susunan menu: `docs/specs/menu.md`
3. **Quick Match** (`#/quickmatch`): wizard 3 langkah, keluar top 3 dengan skor kesesuaian. Bajet ialah **tapisan keras**, bukan pemberat: apa-apa di atas bajet dikeluarkan sebelum pemarkahan
4. **Bandingkan** (`#/compare`): sehingga 3 laptop side-by-side, boleh dikongsi melalui pautan
5. **Leaderboard** (`#/leaderboard`): podium top 3, statistik, Leaderboard universiti. Skor `(count x 3) + (helpful x 2) + (avgRating x 10)`, formula didedah pada UI, ambang sampel minimum 3 sumbangan (`LEADERBOARD_MIN_SAMPLE`); kedudukan 1–10 dipapar, selebihnya di bawah "Lihat semua universiti". Bila belum ada ulasan, baris statistik (0, 0, –) disembunyikan dan kad "Belum ada ulasan graduan" yang ajak berkongsi
6. **Kongsi** (`#/share`, menu Komuniti): borang 3 langkah untuk ulasan laptop, star rating. Selepas dihantar: ucapan terima kasih dengan kad ulasan (`celebrate.js`)
7. **Q&A** (`#/qa`, menu Komuniti): soal jawab komuniti per kategori, dengan 6 tip pelajar baharu yang bergerak di atas senarai soalan
8. **Bantuan Laptop** (`#/bantuan`): bantuan laptop untuk pelajar IPT, seluruh Malaysia dan setiap negeri, yang dibuka sekarang di atas. Pelajar pilih negeri asal pada peta; pilihan itu kekal dalam pelayar. OpenBot menghantar cadangan, dan hanya yang diluluskan di `/admin` dipaparkan. Spesifikasi: `docs/specs/laptop-aid.md`

Halaman kedai rakan (`/rakan`: `rakan.html`, `rakan-shop.js`, `rakan-common.js`) berasingan daripada portal pelajar: kedai log masuk, isi halaman mereka, dan minta perubahan. Tiada dalam menu pelajar atau Google. API di bawah `/rakan-api/`, dihantar melalui `netlify.toml`. Kelulusan dan permintaan diurus di `/admin`: yang menunggu di Today, semuanya di Shops.

## Tanya SiswaSpecs (AI)

AI advisor yang mencadangkan laptop di Shopee dan Lazada ikut kursus dan bajet.
Spesifikasi: `docs/specs/ai-advisor.md`. Servis: repo `siswaspec-advisor`.

- **Terbuka kepada semua.** `AI_PUBLIC` di atas `advisor.js`: tukar kepada `false` untuk kembali ke soft launch, di mana AI hanya muncul bila laman dibuka dengan `?ai=1`. Had per IP (30 mesej sehari), had belanja harian (`DAILY_CAP_USD`) dan had saiz permintaan (1 MiB) dikawal oleh servis advisor.
- **Sambungan:** `ADVISOR_BASE` di atas `advisor.js`. Kosong = "AI sedang berehat". Kalau URL servis berubah, tukar di situ **dan** pada `connect-src` dalam `_headers`, kalau tidak CSP sekat fetch.
- **Protokol:** AG-UI. `POST /agent` dengan perbualan (teks pengguna dan AI sahaja, paling banyak 80 item), balasan SSE.
- **Keselamatan:** semua teks AI dipapar dengan `textContent`. Kad dibina daripada data listing melalui `safeShopeeUrl` dan `modelImageUrl` yang sama dengan Teroka. Perbualan disimpan dalam `sessionStorage` sahaja.
- **Bandingkan:** "+ Bandingkan" pada kad menambah listing ke tab Bandingkan (id `shopee:<itemid>`). Pautan kongsi shortlist hanya bawa submission komuniti.

## Bahasa Inggeris

`index.html` ialah sumber Bahasa Melayu. Teks statiknya bertanda
`data-i18n="kunci"`; `scripts/build-i18n.mjs` (sebahagian `npm run build`)
menulis `dist/en/index.html` dengan `i18n/en.json`, dan kamus pelayar
`dist/i18n/ms.js` / `en.js`. Build gagal bila kunci English tiada.
Spec: `docs/specs/english-support.md`.

- Bahasa Melayu lalai dan tidak pernah diteka: hanya pilihan suis **BM | EN** diingat (`siswaSpecs_lang`).
- `i18n/config.json` `englishLive`: `true` sekarang (suis kelihatan, `/en/` diindeks). `false` sembunyikan suis, tiada lencongan, dan `/en/` dapat `noindex`; `?lang-preview=1` hidupkan untuk pelayar itu sahaja.
- Teks baharu dalam JS: guna `tr('kunci')` dan tambah kunci ke kedua-dua `ms.json` dan `en.json` (`tests/browser/i18n.cjs` menyemaknya).

## Deploy

Push ke `main` mencetuskan deploy automatik di Netlify. Netlify menjalankan
`npm run build` dan menerbitkan `dist/` (`netlify.toml`):

- Vite membina pulau React ke `dist/islands/`: `loader.js` (tanpa hash) dan bahagian berhash di bawah `dist/islands/c/`.
- `scripts/copy-static.mjs` menyalin laman lama (`index.html`, fail `.js`/`.css`, `data/`, `assets/`, `vendor/`, `_headers`, `_redirects`) dan memampatkan fail `.js`/`.css` di root dengan Rolldown dan Lightning CSS (`scripts/minify-static.mjs`). Fail sumber dalam repo kekal dengan komen.
- `_headers`: fail di bawah `/islands/c/` dicache setahun (`immutable`, nama berhash); fon di `/vendor/fonts/` 30 hari; selebihnya disemak semula setiap lawatan.

Pull request dapat pratonton sendiri (`netlify.toml`, `npm run build:preview`):
laman yang sama dengan data contoh, tanpa jalan ke API sebenar. Cuba dahulu
sebelum merge. Lihat `docs/specs/preview-links.md`.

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
npm run check:csp      # tiada skrip inline atau on* yang memecahkan CSP
npm run lighthouse     # median 3 larian mudah alih vs garis dasar
```

Untuk jalankan apa yang CI jalankan, secara tempatan (hentikan dahulu apa-apa
pelayan pada port 8765):

```bash
npm run check:csp && npm run build && npm run test:unit && npm run test:scripts && npm run check:budget && npm run test:browser
```

Kod baharu: `src/islands/<nama>/` (pulau), `src/components/ui/` (komponen
21st.dev/shadcn), `src/lib/` (bridge, hook, `cn()`). Lesen: `THIRD_PARTY.md`.
CI (`.github/workflows/ci.yml`) menjalankan semuanya sekali bagi setiap PR yang sedia untuk semakan (bukan draf; ADR 0018).

## Listing Shopee

Workflow `Shopee prices` (`.github/workflows/shopee-prices.yml`) berjalan setiap
hari 00:17 UTC (08:17 MYT) atau secara manual. Ia membaca seluruh feed Shopee
Involve Asia (tidak disimpan), menyenaraikan setiap laptop yang lulus peraturan
feed, membuat pautan `invl.me` untuk yang baharu (`.github/data/shopee-links.json`, paling banyak 30 sehari dan 950 dalam 30 hari,
sehingga 600 satu larian) dan menggantikan baris Shopee dalam `data/models.json`
(baris Lazada dikekalkan), lalu mencetuskan ekstrak spesifikasi. Ia berhenti
tanpa mengubah `models.json` bila feed kosong atau tak boleh dibaca, bila
senarai mengecil bawah separuh larian lepas, atau bila hasil gagal kontrak.
Harga yang tidak disemak 48 jam disembunyikan sendiri. Perlukan secret
`INVOLVE_SHOPEE_FEED_URL` (tidak pernah dicetak), `INVOLVE_API_KEY` dan
`INVOLVE_API_SECRET`. Spec: `docs/specs/shopee-picks.md`.

`Shopee deeplinks` (manual) membuat pautan untuk foto pilihan yang belum ada
pautan, ke cawangan `bot/shopee-deeplinks-<run id>` untuk dibuka sebagai PR.
`Shopee probe` dan `Lazada API probe` (manual) hanya untuk menyemak API.

## Listing Lazada

Workflow `Lazada fetch` (`.github/workflows/lazada-fetch.yml`) berjalan setiap
hari 22:43 UTC atau secara manual. Ia menggantikan baris Lazada dalam
`data/models.json` melalui Lazada Affiliate API, mengekalkan baris Shopee, lalu
mencetuskan ekstrak spesifikasi. Ia berhenti tanpa commit bila feed gagal atau
memulangkan kurang separuh daripada listing Lazada sebelumnya. Perlukan secret
`LAZADA_APP_KEY`, `LAZADA_APP_SECRET` dan `LAZADA_USER_TOKEN`.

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

Ulasan dan Q&A ditulis ke dan dibaca dari API Railway sahaja. `localStorage`
hanya menyimpan pilihan pelawat sendiri (Bandingkan, undi helpful, tema); salinan
lama ulasan dalam `localStorage` dibuang dan tidak pernah dipapar. OWASP jelas
menyatakan storan sisi klien tiada jaminan kerahsiaan dan satu XSS boleh membaca
atau menulis segala isinya, jadi apa-apa yang dibaca balik dari `localStorage`
dianggap input tidak dipercayai dan disemak skema sebelum sampai ke state. Dua garis pertahanan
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
`script-src 'self'` (ditambah Cloudflare Web Analytics, ADR 0015), HSTS
`max-age=31536000; includeSubDomains`, ditambah `X-Content-Type-Options`,
`Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, dan dua header
Cross-Origin. `style-src-attr 'unsafe-inline'` dikekalkan kerana animasi, peta
Leaflet dan pulau React menetapkan atribut `style` semasa runtime (ADR 0008).
Fon dihoskan sendiri di `vendor/fonts/` (ADR 0016).

Had penulisan, undi dan bacaan dikuatkuasakan oleh API (`siswaspec-api`
README): had per pelawat, had global yang tidak membaca header, dan satu undi
helpful yang dikira per pelawat per ulasan sehari.

## Nota teknikal

- Pilihan **Bandingkan** disimpan dalam `siswaSpecs_compare`. Id yang sudah tiada dalam set submission ditapis semasa muat.
- Nama universiti dihantar melalui atribut `data-uni` dengan `escapeAttr()`, bukan `onclick` inline. Klik dikendalikan oleh satu listener terwakil (`initDelegatedEvents`).
- Quick Match mengambil kira `minStorageGb` (+10 jika cukup, -10 jika tidak). Skor dihadkan pada 100, jadi beberapa laptop yang layak boleh sama-sama mencapai 100.
- Bajet Quick Match ditapis sebelum pemarkahan (`QM_RESULT_LIMIT` mengawal berapa kad keluar). Nota bajet dan bilangan kad kongsi pemalar yang sama supaya teks tak boleh bercanggah dengan grid.
- Pill skor bertingkat: ≥70 hijau, ≥45 amber, bawah itu kelabu. Tajuk keputusan ikut skor tertinggi, jadi "Cadangan Terbaik" tak muncul untuk padanan lemah.
- Pilihan keutamaan "ringan & bateri" **dibuang**, bukan dibaiki: data submission tiada medan berat atau bateri, jadi tapisan itu tak boleh disokong.
- Undi helpful adalah toggle, untuk submission dan jawapan Q&A. Klik kedua menarik balik undi secara tempatan sahaja (API tiada endpoint tarik balik) dan kiraan tidak boleh jatuh bawah 0. Ledger disimpan per-pelayar dalam `siswaSpecs_helpful` (kunci jawapan berawalan `answer:`). API pula mengira satu undi per pelawat per ulasan sehari, jadi klik berulang tidak menaikkan kiraan komuniti.
- Undi jawapan **local-only**: tiada endpoint API untuknya, jadi kiraan itu per-pelayar dan bukan jumlah komuniti.
- Kad Quick Match dan senarai Q&A dibina dengan `createElement`/`textContent`, bukan `innerHTML`. Q&A menerima teks orang awam, jadi ia guna corak paling selamat yang ada dalam fail ini.
- Tag kursus disimpan sebagai kunci mesin (`CS`, `Art-Design`) dan diterjemah pada masa render melalui `courseTagLabel()`, yang guna label BM dari `COURSE_CATEGORIES`. Kunci tak dikenali dipapar seperti asal, bukan kosong.
- Jawapan melebihi `ANSWER_CLAMP_CHARS` (180) dikuncup dalam `<details>`.
- Kad kategori/keutamaan Quick Match ialah `<button>` sebenar, bukan `<div data-act>`. Selepas setiap peralihan langkah, fokus dialihkan ke heading langkah baru (`focusQmStep`) kerana butang yang ditekan menjadi tersembunyi dan fokus akan jatuh ke `<body>`. `handleAnswerVote` buat perkara sama selepas `renderQAView` membina semula senarai.
- `og:url` dan `canonical` menuding ke origin kosong, bukan route hash: semua view duduk di `index.html` di belakang `#/`, dan crawler buang fragment.
- Pautan `/jadi-rakan` guna pratonton yang sama dengan halaman utama. `/rakan` guna gambar yang sama dengan tajuk sendiri. Dijaga oleh `scripts/link-previews.test.mjs`.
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
