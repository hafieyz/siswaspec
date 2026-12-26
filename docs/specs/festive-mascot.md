# Festive mascot on Utama

Status: approved 2026-12-26, approach A (grilling Q1–Q15). Mockup: https://claude.ai/artifact/F7W1un97gQa2sviTYuBVLa

## Why

Malaysia has many festivals. A mascot that joins in makes the site feel alive
and local, and gives students a small reason to smile when they come back. It
is atmosphere only: no sale, no promotion, no explanation of a festival.

## What the visitor sees

During a theme, on Utama only:

1. The mascot keeps its graduation cap and laptop and gets **one** accessory.
2. The four Floaters become the theme's pictures.
3. The first greeting changes. The budget, course, listening and checking
   lines do not, and tapping the mascot works as usual.
4. The sparks take the theme's colour. Page colours and the gold button do not.

The usual first paint stays: still mascot, usual greeting. The decorations
arrive softly, once, when the animation is ready. With reduced motion they are
simply there, and nothing moves. No sound.

| Theme | Accessory | Floaters | Greeting (BM / EN) |
|---|---|---|---|
| New Year | midnight blue sash, stars | popper, balloon, star, confetti | Selamat Tahun Baru! / Happy New Year! |
| Chinese New Year | red scarf, gold coins | lantern, red envelope, mandarin, firecracker | Selamat Tahun Baru Cina! / Happy Chinese New Year! |
| Ramadan | soft green scarf, crescents | crescent, sparkles, oil lamp, star | Salam Ramadan! / Ramadan greetings! |
| Aidilfitri | emerald songket | ketupat, crescent, oil lamp, sparkles | Selamat Hari Raya! (both) |
| Aidiladha | white scarf | mosque, crescent, star, sparkles | Salam Aidiladha! (both) |
| Kaamatan and Gawai | black sash, generic pattern | rice, sunflower, rice, hibiscus | Selamat Pesta Kaamatan! / Happy Kaamatan!; from 1 June Selamat Hari Gawai! / Happy Gawai! |
| Merdeka and Malaysia Day | none; a small flag beside the mascot | wau, star, hibiscus (three, the flag takes the fourth place) | Selamat Hari Merdeka! / Happy Merdeka Day!; from 1 September Selamat Hari Malaysia! / Happy Malaysia Day! |
| Convocation | navy graduation stole | bouquet, trophy, star, scroll | Tahniah, graduan! / Congratulations, graduates! |
| Deepavali | flower garland | oil lamp, blossom, sparkles, sunflower | Selamat Hari Deepavali! / Happy Deepavali! |
| Christmas | red knitted scarf | tree, snowflake, gift, bell | Selamat Hari Krismas! / Merry Christmas! |

Thaipusam and Wesak change the greeting only, on the day itself (my call: the
owner agreed to greeting only, not to its length): Selamat Hari Thaipusam! /
Thaipusam greetings! and Selamat Hari Wesak! / Wesak greetings! On phones the
usual pictures move a little lower on those days, clear of the wider greeting.

## When a theme shows

- Default: 7 days before the day until 2 days after it.
- Aidilfitri: 1 Syawal, for 14 days. Ramadan: the whole month.
- Fixed: Merdeka 25 August to 16 September, Convocation 1 to 20 October,
  Christmas until 27 December, New Year 28 December to 3 January.
- One theme at a time. Where two overlap, the shorter one wins.
- Days are Malaysian days (UTC+8), whatever the visitor's clock zone says.
  Start and end days are both included.
- The theme is chosen when the page loads. A page left open past midnight
  changes on its next load.

All dates are written out, year by year, in one list. Nothing is calculated
from the moon. No date for today means the usual mascot, so a list nobody has
updated is harmless.

**Confirming dates.** The mockup's 2027 dates come from general calendar
sites, not the government's schedule. No theme goes live on a date the owner
has not confirmed against the official schedule. The owner checked
all 2027 dates on 26 December 2026. Ramadan, Aidilfitri and Aidiladha are
corrected once more after the official announcement. The list is extended
every November.

## The off switch

One value, `on: false`, at the top of the date list turns every theme off, for
days of mourning. The owner asks, Claude changes it and the owner approves the
merge. It is live after the usual checks (about 20 minutes). An Admin button is
a possible later step.

## Approaches

**A. Draw the accessory on the mascot's canvas (chosen, used in the mockup).**
The accessory is drawn after each frame, follows the face, and is cut by one
mask of the fur so that it sits behind the laptop. One 148 KB mask serves
every cloth theme, and a new theme is a few lines. Cost: more drawing per
frame on the visitor's device, and accessories must be simple shapes.

**B. A new set of animation frames for each theme.** The most natural look,
and no extra drawing. Rejected: 0.6 MB on phones and 2.4 MB on desktop to make,
check and store for each theme, and all of it again if the mascot changes.

**C. A flat picture laid over the mascot.** The lightest. Rejected: it cannot
go behind the laptop or follow the face, so it looks stuck on.

## How it is built

- **Date list and choice** (`src/islands/festive/`): the list, the switch, and
  a function from a moment in time to a theme or nothing. No drawing in it, so
  it can be tested with plain dates.
- **Mascot player** (`src/lib/siswa-motion.ts`): one optional hook between the
  fur and the eyes. Without it the player does exactly what it does today. The
  chat header does not pass it, so that mascot stays as it is.
- **Accessories**: a separate file, loaded only while a cloth theme shows,
  together with the mask. If either fails to load, the usual mascot shows.
- **Floaters**: a theme supplies its pictures; the places come from the
  mockup. Phones use new places, because the greetings are wider than today's.
  The usual Floaters keep their places.
- **Greetings**: in `i18n/ms.json` and `i18n/en.json` as `mascot.fest.*`.
- **Pictures**: Microsoft Fluent Emoji 3D (MIT), with their licence in
  `assets/festive/LICENSE.txt`.
  The ketupat, the wau and the flag are our own drawings.

## Limits

- Outside a theme the page downloads no theme picture, mask or accessory code.
- Islands JS stays under its 120 KB budget (112.3 KB today). No CSP change.
- The accessory never covers the mouth, the eyes or the laptop.
- No sideways scroll and no cut-off greeting from 320px up, in both languages
  and both colour schemes.

## Checks

- Unit: first and last day of each theme, the day before and after, the
  Malaysian midnight boundary, overlaps, an unlisted year, the switch, and the
  greeting changes on 1 June and 1 September.
- Browser, with the clock set to a date: accessory, Floaters, greeting and
  sparks for each built theme; a plain day looks and downloads as today; the
  chat header mascot is unchanged; reduced motion holds still; a missing mask
  leaves the usual mascot.
- Drawing time per frame with and without the accessory, on a slowed-down
  phone profile. The animation must keep its present speed.
- The existing Hero, mascot and chat avatar tests still pass.

## Order of work

1. The system with New Year, Chinese New Year, Ramadan and Aidilfitri (live
   since 26 December 2026).
2. The other six themes and the two greetings (built 26 December 2026).

## Not included

Other pages, the chat header mascot, page colours, sound, sales or partner
messages, an Admin button, and state holidays other than those listed.

## Left to the builder

The accessories' exact shading, and how the date list is laid out in code.
`GLOSSARY.md` gains **Festive theme**, and **Floater** says that it can carry
the theme's pictures.
