# Changing a partner shop's number

Status: approved 2026-12-29 ("Build this design"). Agreed over 14 questions that day,
then a clickable mockup:
https://claude.ai/artifact/Y667U71M3bgqBgLNPPkaTd

## Why

Owner: "if change whatsapp number did login to rakan page also will be changed?"

A shop has one contact number. It is where we write to the shop, and it is the
login on `/rakan`. The card has its own WhatsApp and Call numbers, which usually
are the same one. There are two ways to change the number: the shop asks and the
owner accepts, or the owner types it in the Private tab. The first changed the
card too. The second did not, so students kept writing to the old number.

**Goals.** Both ways do the same. Before pressing, the owner and the shop read what
will change. Afterwards the shop knows how to log in.

**Not goals.** No separate login number: one number is easier to remember, and the
owner can already give the card another one. No automatic WhatsApp message: the
owner presses send. No code sent by SMS: a call to the old number is the check.

**It would be a failure if** a shop could no longer log in without knowing why, or a
card showed a number that nobody answers.

## What goes along

| The card's number | After the change |
|---|---|
| the same as the old one (WhatsApp, Call, or both) | the new number, on the draft and the live card |
| another mobile, or a landline | stays |

Whoever is logged in stays logged in, and the password stays the same. A login
link sent to the old number stops working. A number that another current shop logs
in with is refused, and then nothing changes.

## Admin

**The request.** It says which numbers change ("Login and card change", "Login and
Call button change", or "Only the login changes") and which stay. The old number can
be tapped to call. Under "Call the old number to confirm before you change it" is
what to do when nobody answers there: ask for a photo of the SSM certificate, and
compare the name and the SSM number, which is shown.

A tick, "Phone lost or stolen: also log out everywhere", does both in one press.

**The Private tab.** The same line appears under the number while the owner types.
When it is the number the shop asked for, it adds that the request closes too: the
API answers it, so the shop is told once. A request for another number stays open.

When the card has another number than the login, a quiet line says so, with a
link to edit the card.

**Afterwards**, in both places, a WhatsApp message to the new number is ready:

> Hai, nombor WhatsApp untuk (nama kedai) di SiswaSpecs sudah ditukar. Mulai
> sekarang, log masuk di siswaspecs.com/rakan dengan nombor ini. Kata laluan anda
> tetap sama. Kad anda juga guna nombor ini.

The last sentence only when the card changed too. A shop that has no password yet
gets a new login link instead, because the one sent before no longer works.

## The shop's page (BM and EN)

- **Asking:** under the new number the page says what happens to the card: "Log masuk
  dan kad anda akan guna nombor baharu", or "Hanya log masuk akan guna nombor baharu",
  with the number that stays.
- **The bell:** "Nombor WhatsApp ditukar" adds "Kad anda juga guna nombor baharu" when
  that is so.

## How it is built

- **API (first):** `rakan_partners.changed_number` does everything for both ways. The
  `number` notice has `card: true` or `false`. `POST /admin-api/requests/{id}` takes
  `logout: true` together with `done`. No SQL.
- **Site (second):** `admin-rakan.js`, `rakan-shop.js` and `rakan-notices.js`. Admin works
  out the sentence from the shop it already has.
- The page that is live now keeps working with the new API. The new page needs it:
  with the old one, "log out everywhere" on a request would do nothing.
