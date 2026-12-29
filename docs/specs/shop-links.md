# A partner shop's website and social media

Status: approved 2026-12-30 ("Lulus dan mula bina"; Threads added right after).
Agreed over 15 questions, then a clickable mockup:
https://claude.ai/artifact/EoxBqGpbwWi7BC4YnZ28kp

## Why

Owner: "sediakan laman web untuk kedai rakan, sesetengah kedai ada laman web mereka
sendiri. paparkan pada card kedai rakan", then "laman web dan media sosial pun bagus,
media sosial kita guna icon".

**Goals.** A student can look at a shop's own work before going there. The shop fills
the links in by itself, and the owner has seen every link before students do.

**Not goals.** No Shopee or Lazada shops. No links in the chat's shop cards. No box on the
Jadi Rakan form. No automatic check that a site still works.

**It would be a failure if** a card led to a site the owner never saw, or a shop could not
take a wrong link down at once.

## What a shop can fill in

Website, Facebook, Instagram, Threads and TikTok. All optional.

| Box | Takes | Kept as |
|---|---|---|
| Website | an address with `https`, or without the `https://` | the whole address, with its `www.` and without tracking parts |
| Facebook | a page name, or a link to the page | what comes after `facebook.com/` |
| Instagram, Threads, TikTok | `@name`, or a link to the account | the name |

A link in the wrong box is refused with the box it belongs in. So are `http://`, Shopee
and Lazada, and a link to one post. The page shows the line as students will see it
while the shop types.

## What happens then

- **New or changed:** waits for the owner, like the name and the photos. Until then the
  card keeps the old link. The owner approves, or rejects with a reason; the bell tells
  the shop.
- **Emptied:** leaves the card at once. If nothing else is waiting, nothing goes to the
  owner.
- **Setting up a new shop:** saved with the rest of the page. It is not on the list of
  things to do.

## Where it shows

- **The card on Kedai Berdekatan**, in the open part under the hours: a globe with the
  short address, then one icon for each account, in one colour. A long address ends in
  dots. Nothing shows for a shop without links.
- **The shop's page:** the last row of "Maklumat lain", "Laman web dan media sosial". The
  mascot suggests it once to a live shop that has none. "Bulan ini" gets two totals,
  "laman web dibuka" and "media sosial dibuka", when the card has links.
- **Admin:** new links are listed to open one by one before approving. The card form has the
  five boxes. A request to continue shows the links again, to check. The two totals are
  in Summary and in the monthly report.

## Approaches

- **Part of the card (picked).** The links are one more part of the draft and the live
  card. Sending, approving, rejecting, taking back and the bell work as they do for
  photos and prices.
- **A request, like a new WhatsApp number.** Clear for one value, but five links would be
  five requests, and the shop would have two ways of being checked.
- **Shown at once, checked later.** Fastest for shops. But students could open a site
  nobody has seen.

## How it is built

- **API (first).** `links` in `rakan_rules.ShopPart`: `{website, facebook, instagram,
  threads, tiktok}`, only the filled ones. The API accepts only the kept form, so a
  browser cannot store another kind of address. `rakan_shop.save` takes emptied links off
  the live card. A card from before has none, and counts as unchanged.
  One SQL file lets `shop_taps` count `website` and `social`; it runs before the merge.
- **Site (second).** `shop-links.js` and `shop-links.css`: what a box takes, the tidying,
  the icons and the line, for the card, the shop's page and admin. Icons: Simple Icons
  (CC0), drawn in the page, so no other site is contacted until a tap.
- Links open in a new tab with `noopener noreferrer nofollow`.
- The pages that are live now keep working with the new API.
