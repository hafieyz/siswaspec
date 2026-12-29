# The bell on a partner shop's page

Status: waiting for the owner's approval. Agreed over 16 questions on 2026-12-29,
then a clickable mockup, approved the same day:
https://claude.ai/artifact/HSAc9SyFhKcUixn5MW33wa

## Why

Owner: "can we have notification icon with animation here, we can open and see
the notification from admin or any relevant notification". Today a shop is never
told that its changes were approved, that its card was changed, or that its
number request was refused. It has to look, or we have to write on WhatsApp.

**Goals.** A shop sees what happened since its last visit. The owner can write to
one shop, or to all live shops, without opening twelve chats.

**Not goals.** No message on the phone's lock screen, no replies from the shop, no
email, no pictures, no student numbers. WhatsApp messages stay as they are.

**It would be a failure if** the bell stopped the rest of the page, a shop saw
another shop's notice, or a message was sent twice.

**The bell says what happened. The "next step" card on the page still says what
to do.** That card and the certificate reminder do not change.

## The shop's page (BM and EN)

- The bell sits left of "Menu" on every page after login, also for a shop still
  being set up and one whose partnership has ended.
- **Something new:** the bell swings twice, a ring spreads out and the red number
  pops in. Then it is still. It moves again only when another notice arrives or
  the page is opened again. With reduced motion, only the number appears.
- **Opening the list** clears the number on all the shop's devices. New ones keep
  a red dot while the list is open. A small panel on a computer, full width on a
  phone. Empty: the mascot and "Belum ada notis".
- **Tapping a notice** opens that part of the page. Unsaved changes are asked about
  first, as everywhere on the page.
- **Looking for new ones:** every 2 minutes while the page is in view, and when the
  shop comes back to it.
- **If the bell can't load,** it is not shown and the page works as today. It tries
  again at the next look. If the login has ended, the bell stops looking and never
  sends the shop to the login page by itself.
- More than 9 new ones shows "9+". The list has the newest 100 at most.

## Automatic notices

All words are in the mockup under "Every kind".

| When the owner | The shop gets | Opens |
|---|---|---|
| publishes a card that was not live | card is live | card |
| publishes changes the shop sent | changes approved, with which parts | card |
| publishes other changes to a live card | we updated your card | card |
| changes the address, pin or campuses of a live shop | we updated your card | card |
| rejects changes | not approved yet, with the reason | that part |
| takes the card off the site | card is not showing | |
| accepts or dismisses an address request | new address approved, or not changed | card, if approved |
| accepts or dismisses a number request, or changes the login number | number changed, or not changed | |
| dismisses "wants to continue" | request closed | |
| sets another end date for a live card | period extended, with the date | |
| verifies a certificate, or ticks "I saw it" | certificate accepted, with the date | |
| rejects a certificate | not accepted, with the reason | upload page |
| asks for a new certificate | send your latest certificate | upload page |

Once each, for live cards, when 30 days or less are left: the partnership ends,
and the certificate ends (not while a new file waits for us).

**No notice** for a saved draft, "Forgot password", "Give 14 days", or marking
"wants to continue" as done: the new end date gives that notice.

**A button is left out** when it would lead nowhere, for example the card of a shop
that is not live, or a part this shop can't change now.

**Undo.** Taking back a rejection, or opening a dismissed request again, removes
its notice.

**No pile-up.** "We updated your card", "period extended" and "send your latest
certificate" replace an older one of the same kind that was not opened yet.

Words the mockup did not have:

| Case | BM | EN |
|---|---|---|
| Rejected, more than one part | Perubahan belum diluluskan | Changes not approved yet |
| Rejected, shop not live yet | Halaman anda belum diluluskan | Your page is not approved yet |
| Button for these two (opens the main page) | Betulkan | Fix it |
| Approved, no part to name | Pelajar kini nampak versi yang baharu. | Students now see the new version. |
| Shop without premises, accepted | Kawasan servis baharu diluluskan | New service area approved |
| Shop without premises, dismissed | Kawasan servis tidak ditukar | Service area not changed |
| Certificate without an end date | Sijil anda tiada tarikh tamat. | Your certificate has no end date. |
| End date moved earlier | Tarikh akhir tempoh rakan ditukar | Partnership end date changed |

A refused certificate uses the same reasons as the upload page.

## Messages from the owner (admin, English)

- **"Message all shops"** on the Shops page goes to every shop that is live at that
  moment. Later shops don't get old ones. The number is shown before sending
  ("Send to 12 shops"), and it asks once more. With no live shop, it can't be sent.
- **"Message"** on a shop's page goes to that shop in one tap, also while it is
  being set up. Not for a shop whose partnership has ended.
- Title up to 60 letters, text up to 300, Malay needed. English is optional: both
  title and text, or none. Without it, everyone sees the Malay.
- One optional button: closing dates, opening hours, photos, services and prices,
  student offer, or SSM certificate. No links to other places.
- The preview shows what the shop will see. The shop sees "Daripada SiswaSpecs".
- For one shop, "Also open in WhatsApp" appears after sending, with the same text.
- A sent message can't be changed. It can be deleted, and then disappears from
  every list at the shop's next look, also where it was read.
- Sent messages are listed below the form with "Read by 8 of 12 shops", or the time
  for one shop. "Read" means the shop opened its list.
- If sending fails, the text stays in the form: "Not sent. Check your internet,
  then try again." Trying again can't send it twice.

## What we keep

Notices, our messages, and when the shop opened them: 90 days, then deleted. Also
deleted with the shop. `privasi.html` gets one paragraph in the shops section:

> Halaman kedai rakan mempunyai loceng notis. Kami simpan notis dan mesej kami
> kepada kedai itu, serta masa kedai membukanya, selama 90 hari.

> A partner shop's page has a notice bell. We keep our notices and messages to
> that shop, and when the shop opened them, for 90 days.

## Approaches

**A. Save each notice when it happens (chosen).** It can show the past, "read" is
exact, and a rejection that was taken back can be removed. Cost: two small tables.

**B. Work it out from the shop's details each time.** No table, but a card that was
approved or changed leaves no trace, so most notices could not be shown.

**C. Messages on the phone's lock screen.** Reaches a shop that doesn't open its
page. It needs the shop's permission on each phone, and on an iPhone the page must
first be added to the home screen. Left for later; A is needed for it anyway.

## How it is built

**Database** (one SQL, safe to run twice, run by the owner before the API merge):
- `partner_messages`: `id`, `partner_id` (empty: all shops), the four texts, `go`,
  `sent_to` (how many shops), `created_at`.
- `partner_notices`: `id`, `partner_id`, `kind`, `facts`, `message_id`, `ref`,
  `seen_at`, `created_at`. One row per shop, also for a message to all shops.
  `ref` names what it is about (a request, an end date), and is unique per shop:
  this is what makes "once each" and "undo" safe.
- `admin_log` accepts two new actions: `message-send`, `message-delete`. The log
  says who it went to, not the text.

**API.** A new file, `rakan_notices.py`. It stores the kind and the facts, never
finished sentences; the page writes the words in the shop's language.

| Route | Does |
|---|---|
| `GET /rakan-api/notices` | the shop's own list |
| `POST /rakan-api/notices/seen` | marks the ones it was shown, by id |
| `GET`, `POST /admin-api/messages` | the sent list with who read it; send one |
| `POST /admin-api/messages/{id}/delete` | delete it everywhere |

- A notice is saved together with the owner's action: both, or neither.
- The form makes the message's id, so sending the same one again changes nothing.
- The two "30 days" notices and the 90-day deletion are part of the daily tidy-up.
  It starts with the first visit of the day to Kedai Berdekatan, so on a day
  without visits they come a day later.

**Site.** `rakan-notices.js` (words, one row), `rakan-bell.js` and `.css` (the bell),
`admin-messages.js` and `.css`. `rakan-shop.js` and `admin-rakan.js` only place
them. Message text is always shown as text, never as HTML. No new library, and the
security header does not change.

**Order.** SQL by the owner, the API PR, then one site PR right after it. To go
back, undo the site PR and the API PR; the tables do no harm. Every list starts
empty; nothing from before is filled in.

## Tests

- **API:** every line of the table above gives its notice once, and none where it
  says none; undo removes it; a failed action leaves no notice; one shop can't see
  or mark another's; a message to all skips shops not live; the same message sent
  twice; deleting; read counts; day 30 and 31, day 90 and 91; too long, empty,
  English half filled.
- **Site:** every kind in BM and EN, light and dark, phone and computer; the bell
  moves once and not with reduced motion; a new one arriving with the list open and
  closed; two devices; no bell when the API fails or is older; login ended; unsaved
  changes; keyboard and screen reader; tap sizes; the admin form, preview, sending,
  failing, deleting; `privacy.cjs`.
- **By the owner after going live:** send one message to the test shop and open it
  on a real phone.

## Decided while writing this

Not asked in the 16 questions; approved with this document.

1. "Read" is kept for each notice, not only the last time the bell was opened. The
   count stays right that way.
2. The owner's list of sent messages also goes back 90 days.
3. Marking "wants to continue" as done sends nothing; the new end date does.
4. Changing the login number, address or campuses yourself also tells the shop.
5. Three kinds replace an older unopened one, so ten small edits give one notice.
6. An end date moved earlier says "changed", not "extended".
7. A shop whose partnership has ended still has the bell, but can't be written to.
8. The shop's page and the admin come in one site PR instead of two.
