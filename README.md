# SiswaSpecs

Portal spesifikasi laptop untuk pelajar dan graduan universiti Malaysia.

Static site, vanilla HTML/CSS/JS. Tiada backend, tiada build step. Semua data disimpan dalam `localStorage` pelayar, dengan seed data awal dalam `seedData.js`.

## Live

- Netlify: https://siswaspec.netlify.app
- Railway: projek `Siswaspec` (service domain belum digenerate)

## Struktur

| Fail | Guna |
|------|------|
| `index.html` | Semua 7 view dalam satu halaman |
| `app.js` | Objek `app` global: state, render, handler |
| `seedData.js` | 15 submission, 5 Q&A, 6 tips, 4 `courseRequirements` |
| `styles.css` | Dark glassmorphism, gradient cyan/violet |

## Tab

1. **Dashboard** — statistik, carta RAM, survival tips
2. **Teroka** — grid card, carian, tapis kategori/jenama/bajet, 5 mod sort
3. **Kongsi** — borang submit spesifikasi, star rating
4. **Quick Match** — wizard 3 langkah, keluar top 3 dengan skor kesesuaian
5. **Bandingkan** — sehingga 3 laptop side-by-side
6. **Q&A** — soal jawab komuniti per kategori
7. **Leaderboard** — ranking universiti, skor `(count x 3) + (helpful x 2) + (avgRating x 10)`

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

Tiada backend, tiada pangkalan data. Semua data duduk dalam `localStorage`
pelayar. OWASP jelas menyatakan storan sisi klien tiada jaminan kerahsiaan dan
satu XSS boleh membaca atau menulis segala isinya, jadi dua garis pertahanan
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
- Undi helpful adalah toggle. Klik kedua menarik balik undi dan kiraan tidak boleh jatuh bawah 0.
