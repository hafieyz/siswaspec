# Rakan shops: application, approval and shop login

Status: the owner answered all 23 questions on 2026-12-24. The document and
mockup were approved on 2026-12-24. Part A is being built.
Mockup: `2026-12-24-rakan-accounts-mockup-21st.html`, chosen by the owner on
2026-12-24 (all shops in it are made up). `2026-12-24-rakan-accounts-mockup.html`
is the earlier look, kept for reference.
Builds on `2026-12-24-rakan-shops-design.md`. The student card, badge, prices
and trust rules there stay as they are.

## Why

Shops should be able to ask to join without the owner finding each one, and
keep their own prices and hours current. The owner decides who gets the label
and sees everything that could mislead a student before it is public.

**Success:** a shop goes from form to live card with the owner typing no
service, price or hour. A shop can fix its hours at night without the owner.

**A failure even if it works:** a wrong price or a fake shop appears under the
SiswaSpecs badge, or one shop can see or change another's page.

## What this replaces in the earlier plan

- "Shop logins at about 10 paying shops": brought forward.
- "Step 2 starts when the first shop says yes": Part A starts once this
  document is approved.
- "Copy report for WhatsApp": the shop sees its own totals (from Part B; in
  Part A the owner still copies them).

## The journey

1. The shop sends the form on Jadi Rakan. A short message says it arrived and
   that we will reply on WhatsApp. Nothing more is asked of the shop.
2. The owner sees it under **Permohonan** in admin, checks SSM and the address,
   and picks Approve, Reject, Need more information or Waiting list.
3. The admin opens WhatsApp with the message written. The owner presses send.
4. The shop opens the one-time link in it, sets a password and fills its page.
5. The shop sends the page for checking. The owner previews and publishes.
   The free period starts that day.
6. Later: small changes go live at once, the rest wait for the owner.

## Part A: form, approval and the partner card

### The form (Jadi Rakan page, Malay with an English version)

Shop name; address or Google Maps link; area; contact person's name; WhatsApp
number; SSM number; services (ticks, the fixed ten); two ticks: agrees to the
joining rules, agrees that we keep these details. Nothing else: no IC,
documents or bank details, and it says so.

- Shops anywhere may apply. The form has no note about Cheras (removed by the
  owner on 2026-12-24); a shop outside the area is told by WhatsApp.
- After sending, the form is replaced by "Permohonan diterima. Kami akan semak
  dan hubungi anda melalui WhatsApp." The Instagram step was removed by the
  owner.
  The owner wanted this moment livelier: the mascot (the existing 10 KB still)
  pops up with a tick, one burst of confetti plays, and three steps show
  "Dihantar", "Kami semak", "WhatsApp". It plays once, in CSS only, in under 4
  seconds. With reduced motion the finished picture shows at once, no confetti.
- A limit per connection and for everyone, plus a hidden field for bots.
- A repeated phone or SSM number is marked for the owner. The sender is not
  told, so the form can't be used to find out who has applied.
- A failed send keeps what was typed.

### Permohonan in admin

- The count waiting is on the overview. The site sends no alerts, so the owner
  only learns of an application by opening admin.
- Reasons for Reject: outside the area, SSM not confirmed, address not
  confirmed, details missing. The shop may apply again at any time.
- Approve needs SSM and the address both ticked as checked by the owner.
- Approve suggests shops from our list that are close by with a similar name.
  The owner links one or says it is new. A linked shop appears once and keeps
  its tap totals.
- When a campus already has 5 partners within 10 km, Approve is unavailable
  and says why. "Senarai menunggu" is offered.
- Approved is not published: it only opens the shop's page for filling in.

### The Rakan tab

As in the earlier plan. The owner can fill in and publish a shop alone, so a
first shop needs no login, and can edit, hide or end any page at any time.

## Part B: the shop's own page

At `/rakan`, Malay with an English switch, made for a phone at the counter. Out
of Google and the student menus; Jadi Rakan has a small "Log masuk rakan" link.

### Logging in

- The link works once and lasts 3 days. The shop sets a password of at least
  10 characters, then logs in with its phone number and password.
- Stays logged in for 30 days. One login per shop, one shop per branch.
- 5 wrong passwords pause that login for 15 minutes. A wrong number and a wrong
  password give the same answer.
- "Log out everywhere" in admin ends every open login, for example when a
  worker leaves.

### Forgotten password

1. The shop taps "Lupa kata laluan?" and enters its phone number.
2. It always sees the same answer, "Jika nombor ini berdaftar, kami akan hantar
   pautan baharu melalui WhatsApp", so nobody can find out who is a partner.
3. A known number appears under **Requests** in admin. An unknown one is
   dropped.
4. "Send new link in WhatsApp" makes a one-time link (3 days) and opens
   WhatsApp to the number the owner confirmed, never to one typed in the
   request.
5. The old password works until the new one is set. Setting it ends every other
   open login. So a stranger's request can't lock a shop out.

### Requests in admin (owner asked for this on 2026-12-24)

One list for everything a shop asks the owner to do: a new password link, a
change of address or WhatsApp number, and continuing after the end date. The
last three are sent from inside the shop's page.

- The count is on the overview beside applications.
- One open request of each kind per shop; asking again changes nothing. Password
  requests are limited per connection and per number.
- "Change number" shows old and new, and reminds the owner to call the old
  number first, because the number is the login.
- Dismiss changes nothing for the shop. Done and dismissed requests are deleted
  after 90 days.

### What a shop can change

| Goes live at once | Waits for the owner | Owner only |
|---|---|---|
| Opening hours | Shop name | Badge, map position, address |
| Phone number for calls | Services and prices | Free period, payment dates |
| "Tutup hari ini", closing dates | Photos | SSM check, notes |
| "Harga masih betul" | Student offer and code | WhatsApp number, publish, end |

- The WhatsApp number is owner only because it is also the login.
- "Tutup hari ini" clears at midnight Malaysian time. Closing dates clear after
  the last day. The card says "Tutup hari ini" or "Tutup hingga 5 April".
- Waiting changes are one set. The live version stays. The owner sees old and
  new side by side and approves or rejects all of it. A rejection has a short
  reason; the shop keeps its draft. Sending again replaces the waiting set.
- After 3 months the page asks "Harga masih betul?", but not while a price
  change is waiting. Confirming needs no approval. After 4 months students see "Tanya kedai".

### What a shop sees

Whether its card is live, what is waiting or rejected and why, its end date
with a "Minta sambung" button, and this month's and last month's totals:
card opened, code shown, WhatsApp, Arah, Telefon. Never another shop's figures,
never the owner's notes. No online payment.

### States every screen needs

Drawn in the mockup after the Hallmark audit (2026-12-24):

- Form: errors listed at the top and beside each field; nothing typed is lost.
- Login: wrong details, too many tries, first password, dead link, forgotten.
- Shop page: a new shop's checklist (5 parts), its page being checked, the
  3-month price question, closed today, a rejected change with its reason, editing prices, editing photos.
- Admin: one list per tab, and an empty state that says what to expect.

Not drawn, but needed: loading (grey rows in the shape of the content) and
"could not load, try again" on the shop page and in admin.

Rules from the audit:

- One gold button on a screen at most. Requests has none, because each request
  matters equally.
- Yellow only means "waiting". Live is green with a tick, rejected is red, and a
  changed price says "Changed". Never colour alone.
- Links in text are underlined. Password boxes have an eye icon (owner's choice,
  2026-12-24): a slash is drawn over it while the password shows, and its spoken
  label changes between "Lihat" and "Sorok".
- Reject opens a reason and a second button. Reject and Dismiss can be undone
  until the owner leaves the list. A rejected shop is told only when the owner
  sends the WhatsApp message.
- Button words stay on one line at 320 pixels.

Rules from the design critique (2026-12-24):

- The totals come straight after the card's status, above anything to edit.
- The checklist's one gold button names the next unfinished part ("Sambung:
  Foto") and becomes "Hantar untuk semakan" when all five are done. During
  setup each part has "Simpan"; everything is sent once. After that, each
  change has its own "Hantar untuk semakan".
- "Tutup hari ini" shows "Ditutup hari ini" and "Buka semula" at once.
- WhatsApp, Arah and Telefon use the student card's icons everywhere. Menu rows
  have none.
- Approved but not live is grey ("Not published"), never green.
- One "Tukar foto utama" button, then a tap on a photo.
- Admin shows only the prices that changed, with "See all" for the rest.
- Shop pages are at most 640 pixels wide; admin 860.
- Login screens open with the SiswaSpecs logo: the laptop is drawn, the cap
  drops on, the tassel swings. Once, CSS only. Wrong details shake the logo
  instead. With reduced motion it simply stands still.
- The shop page moves too (owner asked, 2026-12-24), each time to show something
  changed: cards rise in, the totals count up, the live tick draws. A hanging
  sign flips between "Buka" and "Tutup". A finished checklist part pops and its
  line fills. "Ya, masih betul" becomes a tick and a thank you. Photos pop in and
  shrink out. Sending the page for checking uses the mascot celebration.
  The page can be used while it moves; nothing loops. Reduced motion: none.
- Admin moves as well (owner asked, 2026-12-24), shorter because it is a work
  screen: the tab marker slides, counts drop as work is done, the new price
  slides in, Approve wakes when both checks are ticked, and each finished action
  shows a tick with what changed. The empty list shows the mascot. Same rules.

### When a partnership ends

The card leaves the student page. For 12 months the shop can log in, see its
old totals and ask to continue, but not edit. Then the login, photos and offer
are deleted. The free listing stays.

## Privacy and safety

- Kept privately: contact name, contact WhatsApp number, SSM number, check dates,
  payment dates. Never sent to the student page. The card's WhatsApp button needs
  a number too, so the card has its own; it starts as a copy of the contact one
  and the shop may give another (found while building, 2026-12-24).
- Rejected applications are deleted after 90 days; those outside the area or on
  the waiting list after 12 months; sooner if asked. The privacy page says so.
- A shop login and the admin login share nothing. Every shop request is tied to
  the logged-in shop on the server, never to an id the browser sends.
- Passwords are stored scrambled the way the admin one is. Link codes are
  stored scrambled too and kept out of server logs.
- Shop text is shown as text, never as page code. Photos are cleaned and
  resized like review photos.
- The admin log records approvals, links made, publishes and endings.

## Approaches considered

| | Trade-off |
|---|---|
| **Form and card first, login second (picked)** | First shop can be live early; the login only adds a second way to edit the same details |
| Everything at once | One launch, but no shop is live until all of it is done |
| Form only, the owner keeps typing | Least to build, but prices go stale and the owner is the bottleneck |

For logging in, a password set through a WhatsApp link was picked over codes by
email or SMS (needs a paid or new service) and over a permanent private link
(anyone it is forwarded to could edit the page).

## Pieces of work

| | What | Owner's step |
|---|---|---|
| A1 | API: applications, partners, admin routes, photos, card counts | one SQL file |
| A2 | Site: form, Permohonan and Rakan in admin, partner card, privacy text | none |
| B1 | API: shop login, own page, waiting changes, requests, closing dates | one SQL file |
| B2 | Site: `/rakan`, side by side check and Requests in admin | none |

Each is its own draft PR. Until its SQL has run, new API parts answer
"unavailable" and students see the page as it is today.

## Tests that matter most

- Shop A can't read or change shop B, by any route.
- Nothing in the "waits" column is public before approval, photos included.
- An old, used or replaced link does nothing. Setting a new password ends other
  logins. A password request alone changes nothing.
- A known and an unknown number get the same answer to a password request.
- No private field appears in any public answer.
- A sixth partner near a campus can't be published, even with two at once.
- "Tutup hari ini" clears at Malaysian midnight.
- Every screen at 320 and 390 pixels, light and dark, with the keyboard.

## Not now

Online payment, several logins or branches per shop, alerts, email, shop
reviews, website widget.

## Calls made while writing, for the owner to check

1. The WhatsApp number can only be changed by the owner.
2. An address or map position can only be changed by the owner.
3. An ended shop can look but not edit.
4. A shop's totals show this month and last month only.

## Needed from the owner

- One SQL file for each part, run on Railway.
- A WhatsApp Business number. Until then the owner sends links from their own
  WhatsApp.

## Do next, after Part A

- **Same celebration on Kongsi Laptop** (owner asked on 2026-12-24): when a
  senior's laptop is shared successfully, show the mascot, tick and confetti
  there too. Part A's site work builds it as one shared piece, not tied to the
  form, so Kongsi can reuse it. Remind the owner when Part A is live.

## Calls made while building the API (B1, 2026-12-24)

- The number on the student card stays the owner's to change, like the login number. When the owner changes the login number from a request, the card's number changes too if it was the same one.
- "Tutup hari ini" and closing dates are separate. "Buka semula" clears today's sign and a closing that has already begun, but keeps one that has not started. Closing dates can end at most 120 days ahead.
- Two current shops can't log in with the same number. Making a second link is refused with a reason.
- One number can make at most 3 password requests a day.
- A shop past its end date, and an ended shop, can look and ask to continue, nothing else.
- A shop's totals count only the days when the listing was its own.
- A dismissed request can be put back. A finished one can't, because the number may already have changed.
- Changing the login number stops a link that was already sent.

## Added 25 December: the shop marks itself on the map

The owner checks a position instead of looking it up.

- The form asks for a pin. If the map cannot load, the application still goes without one and the owner adds the position by hand.
- The pin is placed with "Guna lokasi saya" or by moving the map under a fixed pin. There is no address search service. The map starts at UPTM Cheras.
- "Guna lokasi ini" needs a map that was moved and is at street level.
- The address box takes a written address only, never a link.
- More than 10 km from every campus is still accepted, with a line about the waiting list.
- The admin sees the pin, can move it, and still ticks "Address confirmed" by hand. A pin never approves anything.
- An address request uses the same map. One press changes address, position and area, on the live card too.
- Only the confirmed pin is sent, never the phone's location.

## Added 25 December: state, search and the card link

- The form and the admin ask for the state from a list of 16, saved as "Padang Serai, Kedah". It is never guessed from the pin.
- A shop without a state keeps its live card; its card cannot be saved in admin until a state is chosen.
- The state filter lists states that have a shop, partners included.
- A search shows the cards of the partners it found, at most five, nearest first; with no starting point the order changes each day. This replaces "a search hides the partner section". Without a search, 10 km still decides.
- The link on a partner's own page opens the list from the shop's position. A shop with no campus within 10 km is told so, and so is the owner before publishing.

- The student offer is optional. The checklist counts 4 parts: name, hours, services, photos.
