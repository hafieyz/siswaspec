# Laptop aid ("Bantuan Laptop")

Status: approved 2026-12-30 ("Lulus dan mula bina").
Agreed over 29 questions, then a clickable mockup ("Lulus, tulis dokumen", 2026-12-30):
https://claude.ai/artifact/88MaZzCAopr71WS4jtWmQz

## Why

Owner: "under comunity page ada tunjuk bantuan laptop di malaysia dan setiap negeri. bot akan
fill in database."

**Goals.** A student who cannot afford a laptop finds the aid they can apply for before they
buy, and does not miss a closing date. OpenBot does the searching. The owner has approved
everything a student reads.

**Not goals.** No applications on our site. No general study money, no loans, no aid for school
pupils. Not in the first version: answers about aid in the chat, reminders before a closing
date, aid suggested by students, and a page of its own for Google (every view is a `#/` route,
which search engines read as the home page).

**It would be a failure if** a card showed a wrong closing date, a link led to a false
application page, or a student thought SiswaSpecs gives the aid.

## What counts

- A laptop, a laptop voucher, or money meant for a laptop. For students at a university,
  polytechnic or college.
- Given by a government, a state foundation, a zakat body or a university. A company or an NGO
  only with an official page of its own.
- **Every aid has a link to the giver's official page.** Blogs, aid portals and Telegram
  channels are never a source.

## The student's page

"Bantuan Laptop" ("Laptop aid"), under Q&A in the Komuniti menu and in "Lagi" on phones, at
`#/bantuan`. The first lines say who gives the aid, that one applies on the official page only,
and that we never ask for an IC number.

- **The map.** A real map of Malaysia with every state as a button: gold is open, outlined opens
  soon, plain is closed or none found. The mascot waits in a boat, jumps to the state one
  presses, and says what is there. An open aid with 7 days or less left shows the days on the map.
- **Home state, not campus state.** Kept in the browser only, never sent. "Semua negeri" clears it.
- **Which aid shows.** Before choosing: everything. After: that state's first, then aid for all
  of Malaysia and for one university, which says so on its card.
- **Order.** Open first, the one that closes soonest on top. Then what opens soon. Then a short
  list of closed ones with their last dates, gone two years after they closed.
- **The card.** Name, giver, what is given, conditions, dates, days left, one button to the
  official page with its address under it, "Kongsi" to WhatsApp, the day we last checked, and
  "Maklumat salah?" (one press, no form).
- **None found:** "Kami belum jumpa bantuan laptop untuk pelajar IPT di Perlis". Never "tiada
  bantuan": we cannot know that.
- **Open, closed or soon** comes from the dates and the day in Malaysia, not from the bot.
- **Not checked for more than 14 days** and still open: the card asks to confirm the dates on
  the official page.
- **Broken link:** "Pautan sedang disemak", and the button is off.

### A picture for each state, not its flag

Each state has a small picture we drew (Kelantan a wau, Sarawak a hornbill). It comes up beside
the mascot, flies into the bubble, and is on the state's cards. State flags were considered and
left out: Sabah's enactment on emblems lists its flag, other states have similar laws, and we
have partners who pay. A flag would also look official, and its colours would hide the gold.
We read about these laws in search results, not in the full texts.

## OpenBot

- **Every week** it looks for new aid in all 16 states and for the whole country. **Every day** it
  opens the pages of aid that is open or opens soon.
- It has **a second key** that can do three things: read our list, send a proposal, and say
  how a daily check went. It cannot approve, change or delete. The key for notices stays
  read-only.
- A proposal has the aid's details, the official link, and **the sentence with the dates copied
  from the page**. Conditions come from a fixed list, plus one short note in both languages.
- A rejected proposal is refused if sent again, unless its dates or address changed.
- The owner hears about waiting proposals, broken links and aid not checked for 14 days through
  the notices OpenBot already sends. The last one also shows that the bot has stopped.

**Still open: OpenBot's test.** The owner has a message for it that asks for three states. If it
cannot open official pages, or invents dates, only this part waits. Adding aid by hand in admin
and the student's page work without it.

## Admin

- **Today** has a card for each proposal: the details, the copied sentence, and the address. A
  change shows old and new side by side; the old details stay live until the owner approves.
  "Approve", "Edit first" or "Reject".
- An address that ends in `.gov.my` or `.edu.my` says so. Any other says "Check this address",
  and "Approve" waits until the owner ticks that they opened it.
- Students' reports and broken links come to Today too.
- **A page "Aid"**: the list with its state, taps and shares, the states with nothing yet, and
  when OpenBot last looked. The owner adds, edits and hides aid here, with no bot needed.
- **Numbers** has a card for the second key, next to the first.

## Settled while writing

These were not in the questions. Say so if one is wrong.

1. **A daily check needs no approval.** "Nothing changed" moves the "Disemak" day, and "gone"
   turns the button off. Anything else the bot sees is a proposal.
2. **"Gone" means** the page answers that it no longer exists, or did not open in two tries
   some hours apart. A site that refuses OpenBot is not gone: the button stays, and the 14-day
   rule takes over.
3. **The opening day may be empty.** Many pages only say "dibuka sehingga". It then counts as open
   now. (The mockup's form asked for it.) Aid that is announced without any date is not listed.
4. **No closing date:** "Tarikh tutup belum diumumkan". It never closes by itself, so the
   owner closes it, or the bot sends the date.
5. **Limits for the bot's key:** 50 proposals a day and 60 waiting, so that a leaked key cannot
   flood Today.
6. **Links must start with `https://`.** Our API never opens them.
7. **If the list cannot load,** the page says so, with a button to try again.
8. **One aid for each page and place.** The bot cannot send a second aid for the same state from
   the same address, because that is how we know one again. The owner can add it by hand.
9. **After a rejection,** nothing with the same dates and address is taken for that aid again, also
   when the amount or a condition is different. The owner can still change it by hand.
10. **Hiding an aid** also clears its reports and the change that waits, and the bot can't send
    changes to it.

## Approaches

- **OpenBot proposes, our API keeps, the owner approves (picked).** Uses what is there: the
  bot, its key, Today. Works by hand too.
- **A job of ours that reads official pages.** No bot needed. But each site is built in its own
  way and changes, dates often sit in a PDF or a picture, and we would have to read them.
- **A file in the site's repo, changed by hand.** The simplest. But each date needs a change to
  the site, and nobody would keep 16 states up to date.

## How it is built

**1. API**, with one SQL file that runs before the merge:

- `laptop_aids` (what students see, hidden or not, day checked, link broken, `rev`),
  `aid_proposals` (new or a change to one, the copied sentence, waiting, approved or rejected),
  `aid_reports`, `aid_taps`, `admin_aid_key` (only its SHA-256), and new kinds of lines in the
  admin log.
- `aid_rules.py` checks every field, for the bot and for the form: fixed lists for place, kind and
  conditions, lengths, dates in order, the address. One set of rules, so the bot can send
  nothing the owner could not type.
- `GET /api/aid`, public fields only: no copied sentence, taps or reports. `POST` for a tap and
  for a report. Taps count like the shops' buttons: one total per aid, button and day. A report
  counts once per visitor, with the scrambled code we use for posts.
- `/bot-api/aid` for the second key, `/admin-api/aid` for the owner. Approving names the version
  the owner looked at, so a newer one is never approved unseen. A new change to the same aid
  takes the place of the one that waits.
- `bot/aid.py`, a small script OpenBot runs to read the list, send a proposal and report a
  check, and the text to give OpenBot in `bot/README.md`.

**2. Site, admin only:** `admin-aid.js` and `.css`, the page, the cards on Today and the second
key. After this the owner makes the key, OpenBot starts, and the owner approves.

**3. Site, the student's page**, when the owner says there is enough to show:

- `aid.js` (page and cards), `aid-map.js`, `aid-shapes.js`, `aid-icons.js`, `aid.css`. Loaded when
  the page opens, so that Utama gets no heavier. About 23 KB compressed.
- `mascot.js` lets the map start the mascot's movement (`play`).
- The state shapes come from Natural Earth (public domain), simplified. The pictures are ours.
- Words in both languages, and lines on the Privacy page about the home state, taps and reports.

Text from the bot, and from the pages it read, is shown as plain text everywhere. The pages that
are live now are not affected by steps 1 and 2.

## Checked by tests

- Nothing the bot sends reaches students before the owner approves, and its key opens nothing
  else: not admin, not the notices.
- A rejected proposal is refused again, and accepted with a new date.
- An older version cannot be approved after a newer one came.
- Closed, open and soon change at midnight in Malaysia, also on a device in another time zone.
- No copied sentence, report or tap count in the public answer.
- A script or an instruction inside a name or a note shows as plain text.
- The home state is never in a request.
- The map with a keyboard and a screen reader, names that never overlap from 320 to 1600 px, and
  nothing that moves for people who asked for less motion.
