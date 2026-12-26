// Where the Floaters sit (spec: docs/specs/hero-redesign.md). Positions are
// the Floater's centre, as a share of the hero box. Desktop puts four around
// the mascot in the right column; phones put
// four beside the mascot, as in the owner's hero mockup (2026-12-12; the
// bands above the Headline and below the chips are gone). tests/browser/dash-hero.cjs checks
// that none covers the Headline, the Ask box or the chips.
//
// The pictures are Microsoft Fluent Emoji 3D (MIT, assets/floaters/LICENSE.txt).

export type Kind =
  | 'laptop' | 'desktop-computer' | 'keyboard' | 'computer-mouse' // computers
  | 'label' | 'shopping-bags'                                     // prices, shops
  | 'graduation-cap' | 'gear' | 'triangular-ruler' | 'microscope'; // courses

export const src = (kind: Kind) => `/assets/floaters/${kind}.webp`;

export interface Floater {
  id: string;
  kind: Kind;
  x: number;     // % of the hero's width
  y: number;     // % of the hero's height (desktop) or px from its top (phone)
  fromBottom?: boolean; // phone only: y counts from the hero's bottom instead
  size: number;  // px, the Floater's width (the pictures are square)
  depth: number; // 0..1: how far it leans toward the pointer
  dur: number;   // s, one drift loop
}

export const DESKTOP: Floater[] = [
  // Two columns from 900px (owner's Choice 2 mockup, 2026-12-12): the text
  // and the form fill the left 52%, so the four Floaters sit around the
  // mascot in the right column, clear of the left one and of the mascot.
  { id: 'laptop', kind: 'laptop', x: 59, y: 36, size: 64, depth: 0.9, dur: 13 },
  { id: 'ruler', kind: 'triangular-ruler', x: 92, y: 42, size: 46, depth: 0.5, dur: 15 },
  { id: 'gear', kind: 'gear', x: 90, y: 70, size: 50, depth: 0.6, dur: 14 },
  { id: 'label', kind: 'label', x: 60, y: 75, size: 54, depth: 0.7, dur: 12 },
];

export const PHONE: Floater[] = [
  // Kept at least 20px inside the hero's border, drift included (owner,
  // 2026-12-05: "give the image some space"). Shorter loops than desktop so
  // the movement is visible on a small screen.
  // Beside the mascot (hero mockup, 2026-12-12): the scene is the top 200px,
  // the mascot in its middle third, so these keep to the outer sixths. The
  // graduation cap is left out on phones: the mascot already wears one.
  { id: 'laptop', kind: 'laptop', x: 15, y: 62, size: 40, depth: 0, dur: 7 },
  { id: 'label', kind: 'label', x: 85, y: 58, size: 34, depth: 0, dur: 6 },
  { id: 'bags', kind: 'shopping-bags', x: 85, y: 160, size: 34, depth: 0, dur: 7 },
  { id: 'mouse', kind: 'computer-mouse', x: 15, y: 164, size: 30, depth: 0, dur: 6 },
];

// Festive themes (docs/specs/festive-mascot.md): the same four places, a little
// bigger on desktop; on phones a little lower and further out, clear of the
// festive greetings, which are wider than the usual one. The order is the
// theme's: top left, top right, lower right, lower left.
const at = (f: Floater, place: Partial<Floater>): Floater => ({ ...f, ...place });
export const FESTIVE_DESKTOP: Floater[] = [
  at(DESKTOP[0], { size: 68 }), at(DESKTOP[1], { size: 54, y: 46 }), at(DESKTOP[2], { size: 56 }), at(DESKTOP[3], { size: 58 }),
];
export const FESTIVE_PHONE: Floater[] = [
  at(PHONE[0], { x: 14, y: 98 }), at(PHONE[1], { x: 86, y: 96 }), at(PHONE[2], { x: 86, y: 180 }), at(PHONE[3], { x: 14, y: 180, size: 34 }),
];
