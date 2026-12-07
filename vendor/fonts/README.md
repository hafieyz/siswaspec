# Fonts

Served by the site itself (ADR 0016). Vendored verbatim; replace the files
whole to update, never edit them.

| File | Font | Source | Licence |
|---|---|---|---|
| `bricolage-grotesque-latin-opsz-normal.woff2` | Bricolage Grotesque, variable (opsz 12–96, wght 200–800), Latin | `@fontsource-variable/bricolage-grotesque` 5.3.1, `files/` | SIL OFL 1.1, `OFL-bricolage-grotesque.txt` |
| `geist-latin-wght-normal.woff2` | Geist, variable (wght 100–900), Latin | `@fontsource-variable/geist` 5.3.1, `files/` | SIL OFL 1.1, `OFL-geist.txt` |

Both are byte-identical to the Latin files Google Fonts served the site before
(checked by checksum against saved copies when they were added, #98). The Latin
range covers Malay and English, RM, ©, and curly quotes; anything outside it
shows in the fallback face.
