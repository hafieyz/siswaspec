# Partner badge for a shop's own website

Owner, 2026-12-27: an HTML widget partner shops can use on their website.
Picked from a clickable mockup: a live badge, in card and small size. Approved
the same day.

**Why.** Our reading, not yet confirmed by the owner: one more reason for a
shop to join and pay, and a way for its visitors to reach SiswaSpecs. No
partner shop is live today, so for now it helps the offer more than any shop.

**A failure even if it works:** the badge stays up after a shop leaves, or
visitors take it for a recommendation.

## What visitors see

- **Card:** the gold "Kedai rakan SiswaSpecs" badge, the student offer when
  there is one, and "Lihat kami di SiswaSpecs".
- **Small:** the gold badge alone.
- A tap opens that shop on Kedai Berdekatan in a new tab. The note there says
  what a partner is, and whether partners pay.
- One shine on load and under the mouse. None under reduced motion.
- **Shop not live** (ended, expired, draft, unknown): an empty, see-through
  page with nothing to tap. A change shows within about five minutes.
- SiswaSpecs unreachable: also nothing, as far as we control it.

## What the shop sees

Its own page, opened from "Lencana laman web" on the Rakan page, only while the
shop is live: size, language, colour, a preview, the code, "Salin kod" and three
steps. The preview is the real badge. If copying fails, the code is selected
so the shop can copy it by hand. "Salin kod" is that page's one gold button.

## How it is served

- The code is an `<iframe>` to `siswaspecs.com/lencana` with the shop's id,
  size, language and colour. It cannot read or change the shop's website.
- The rest of SiswaSpecs keeps its block against being shown inside other
  websites. `/lencana` is forwarded to the API, like `/rakan-api`, and
  forwarded answers do not carry the site's headers (checked on the live
  site). The API sends this one page with its own strict rules: no scripts, no
  forms, no cookies.
- It uses only what the public partner list already shows. Shop text is always
  escaped. No database change.

## Approaches

- **Live badge (chosen).** Current offer, and it goes away by itself. Some free
  website builders refuse this kind of code.
- **Picture and link.** Works almost anywhere, but the link stays after a shop
  leaves. Add it only when a real shop cannot use the live badge.
- **Our script in the shop's page.** It could change or break their website.

## Calls made while writing, for the owner to check

1. **Colour is the shop's choice, light at first.** The mockup followed light
   or dark by itself. On a real website it would follow the visitor's phone, so
   a dark card could land on a white page.
2. **No counting of badge taps.** It would show how many visitors a shop sends
   us; it can be added later.
3. An offer longer than two lines is cut with "…"; the full one is on the card.

## Not included

A laptop finder, the picture version, a poster, a mention on Jadi Rakan.

## Pieces of work

1. API: the badge page. Tests: live, ended, expired and unknown shops, no
   offer, both languages, escaped text, headers, no private field.
2. Site: the forward and the Rakan page card. Tests: the card only while live,
   code matches the choices, copying and its fallback, 320 and 390 pixels, and
   that every other page still refuses to be shown inside another website.
3. After both are live: the badge inside a test page on another address.

Each is its own draft PR; the API goes first.
