// Where the Floaters sit (spec: docs/specs/hero-redesign.md). Positions are
// the Floater's centre, as a share of the hero box. Desktop keeps them in the
// side margins (the content column is at most 62% wide, centred); phones put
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
  { id: 'laptop', kind: 'laptop', x: 8, y: 16, size: 84, depth: 0.9, dur: 13 },
  { id: 'keyboard', kind: 'keyboard', x: 12, y: 40, size: 70, depth: 0.6, dur: 11 },
  { id: 'gear', kind: 'gear', x: 5, y: 54, size: 52, depth: 0.4, dur: 15 },
  { id: 'label', kind: 'label', x: 12, y: 72, size: 64, depth: 0.7, dur: 12 },
  { id: 'cap', kind: 'graduation-cap', x: 5, y: 89, size: 62, depth: 0.5, dur: 14 },
  { id: 'desktop', kind: 'desktop-computer', x: 90, y: 16, size: 76, depth: 0.8, dur: 12 },
  { id: 'ruler', kind: 'triangular-ruler', x: 96, y: 36, size: 54, depth: 0.4, dur: 16 },
  { id: 'bags', kind: 'shopping-bags', x: 89, y: 50, size: 66, depth: 0.7, dur: 13 },
  { id: 'mouse', kind: 'computer-mouse', x: 94, y: 68, size: 52, depth: 0.6, dur: 11 },
  { id: 'microscope', kind: 'microscope', x: 86, y: 87, size: 62, depth: 0.9, dur: 14 },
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
