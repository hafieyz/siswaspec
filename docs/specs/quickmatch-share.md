# Share a Quick Match result

Status: approved 2026-12-26 (grill-me, three rounds, and a clickable mock:
private artifact "Kongsi padanan dan laptop"). Terms in `GLOSSARY.md`.

## Why

A student with a result wants to ask someone: a friend ("which of these?") or
the person behind the counter ("do you have this, and how much?"). The result
used to end on the student's own screen.

## What the student sees

Under the budget note on the results: "Tunjuk padanan ini", with **Kawan** and
**Penjual**. No match in budget, or only one over budget: **Penjual** alone.

Either opens one sheet (`share-sheet.js`), from the bottom on phones and a
window on computers. The two sides swap inside it.

| | Kawan | Penjual |
|---|---|---|
| Picture | every match: name, price, label and score, budget, date | needs (RAM, storage, priority) and up to 3 example names |
| Laptop prices | yes | never |
| Budget | yes | only with "Tunjuk bajet saya", off each time the sheet opens |
| Examples | all matches | only those with enough RAM and storage |
| Link opens | the matches, worked out again that day | the needs, and a Jadi Rakan box |

- Laptops from Shopee and Lazada say "Cukup RAM & storan" in place of the
  score (the best often scores under 40), only when both checks pass, else
  "Sebahagian sesuai". Prices keep "Dari", with the day they were read.
- The picture is 1080 x 1350, drawn in the browser on a canvas; the preview is
  that same canvas. Nothing is uploaded or stored.
- **Gold button**: "Kongsi gambar" on phones and tablets that can share a
  picture. It sends picture and message together and also copies the message,
  because some apps drop the text. Computers, and phones that can't, get
  "Simpan gambar".
- **Teks WhatsApp** (message and link), **Salin pautan**, and "Simpan gambar"
  (friend) or "Tunjuk skrin" (seller, for the counter).
- "Mesej yang dihantar" shows the exact message.

## The link

`/#/quickmatch/cs-4000-performance`, or `/#/quickmatch/seller-cs-performance`
(with `-4000` when the budget is shown). It holds the answers and nothing else.

- It opens in the sharer's language, unless the receiver chose one before
  (`i18n.js`, these links only).
- A broken link opens the first question with one line saying so.
- WhatsApp's link preview stays the site's usual one.

## Counts

Totals only: `quickmatch_share_friend|seller` (once per side per opening, at
the first share, save, copy, WhatsApp or show) and
`quickmatch_open_friend|seller`. Opening a link is not a `quickmatch_completed`.

## See also

One laptop, from Cari Model or a chat card: `listing-share.md`.
