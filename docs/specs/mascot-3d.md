# The mascot's 3D look

Status: asked for by the owner on 2026-12-28 ("Utama mascot and all mascot in all page followed
this mockup"). Mockup: https://claude.ai/artifact/DkVf3xEaS56reUoms5gVoo

## What the visitor sees

Every mascot on the site is the one from the mockup: the same orange ball with its cap, now with
clean fur, a rounder body, a silver laptop with the SiswaSpecs star, and brighter eyes.

| Where | What it shows |
|---|---|
| Utama | moves, follows the pointer, wears the festive outfits |
| Chat header | moves with the answer: listens, types, talks |
| Jadi Rakan, the Admin page | moves |
| Tanya Komuniti tips, Bandingkan, empty podium, 404, the Rakan page | plays for 12 seconds, again on a tap |
| Teroka, no review matches | searches with a magnifying glass while on screen (review-filter.md) |
| The thank-you after Kongsi or an application | a still picture |

Its moods, places, sizes, words and festive outfits are the same as before. The link preview card
(`assets/og-card-mascot.jpg`) is the owner's own artwork and did not change.

## Pictures, not live 3D

The site ships pictures taken of a 3D model. It never loads three.js.

- **Live three.js on the site.** Turns freely, and new moves are easy. Rejected: 160 KB more
  script than the 120 KB the islands may use (ADR 0010), and fur that is too slow on cheap phones.
- **Pictures of the model (chosen).** The players, the pages and the festive outfits stay as they
  are, and the site stays as fast as it was. Cost: a new move means taking the pictures again.

## How it is made

- `scripts/mascot/model.js`: the model. `moves.js`: how it stands in each of the 60 frames of
  each mood. `camera.js`: takes the pictures.
- `scripts/make-mascot.mjs` runs them in a browser and writes every picture in `assets/brand/`,
  the fur mask for the festive outfits, and the eye positions in `src/lib/siswa-motion.ts` and
  `mascot.js`. The top of that file says how to run it. Do not edit those lists by hand.
- The pictures have no eyes: the players draw them, so that they can follow the pointer.
  `drawEye` in `siswa-motion.ts` draws them, also on the still pictures.
- A mood is played there and back, so its last frame does not have to match its first.

## What changed besides the pictures

- The face sits slightly higher than in the mockup, and the festive scarves closer under the
  mouth (`wear.ts`): this laptop's lid stands higher than the old one and hid them.
- Utama's speech bubble is a little higher on desktop, clear of the taller cap.
- The Rakan page played the moving pictures without drawing the eyes, so its mascot had none
  while it moved. It now uses the same player as the other pages (`mascot.js`).

| | Before | Now |
|---|---|---|
| Phones and the chat header (`siswa-mascot.webp`) | 615 KB | 610 KB |
| Desktop Utama (`siswa-mascot-hd.webp`) | 2,445 KB | 1,750 KB |
| Each mood on the other pages (`mascot-move-*.webp`) | 280 KB | 205 KB |
| Fur that changes from one frame to the next, small and large sheet | 1.46 and 1.85 | 0.80 and 0.87 |

## Limits

- The sheets keep their shape and stay under the sizes in `scripts/mascot-sheets.test.mjs`.
- Neighbouring frames are blended, so a move must be slow enough that two of them on top of
  each other still look like one mascot.
