// Where the Floaters sit (spec: docs/specs/hero-redesign.md). Positions are
// the Floater's centre, as a share of the hero box. Desktop keeps them in the
// side margins (the content column is at most 58% wide, centred); phones put
// five in the band above the Headline. tests/browser/dash-hero.cjs checks
// that none covers the Headline, the Ask box or the chips.

export type Kind =
  | 'laptop' | 'ram' | 'gpu' | 'cpu'                 // drawn in 3D on desktop
  | 'tag-shopee' | 'tag-lazada'                      // price tags, no amounts
  | 'icon-gear' | 'icon-code' | 'icon-ruler' | 'icon-cap'; // course icons

export const SOLID: ReadonlySet<Kind> = new Set<Kind>(['laptop', 'ram', 'gpu', 'cpu']);

export interface Floater {
  id: string;
  kind: Kind;
  x: number;     // % of the hero's width
  y: number;     // % of the hero's height (desktop) or px from its top (phone)
  size: number;  // px, the Floater's width
  depth: number; // 0..1: how far it leans toward the pointer
  dur: number;   // s, one drift loop
}

export const DESKTOP: Floater[] = [
  { id: 'laptop-a', kind: 'laptop', x: 9, y: 16, size: 64, depth: 0.9, dur: 13 },
  { id: 'ram', kind: 'ram', x: 16, y: 40, size: 60, depth: 0.6, dur: 11 },
  { id: 'gear', kind: 'icon-gear', x: 5, y: 54, size: 40, depth: 0.4, dur: 15 },
  { id: 'shopee', kind: 'tag-shopee', x: 12, y: 72, size: 62, depth: 0.7, dur: 12 },
  { id: 'cap', kind: 'icon-cap', x: 5, y: 90, size: 42, depth: 0.5, dur: 14 },
  { id: 'gpu', kind: 'gpu', x: 90, y: 16, size: 64, depth: 0.8, dur: 12 },
  { id: 'ruler', kind: 'icon-ruler', x: 96, y: 36, size: 38, depth: 0.4, dur: 16 },
  { id: 'lazada', kind: 'tag-lazada', x: 86, y: 50, size: 62, depth: 0.7, dur: 13 },
  { id: 'cpu', kind: 'cpu', x: 94, y: 68, size: 46, depth: 0.6, dur: 11 },
  { id: 'laptop-b', kind: 'laptop', x: 86, y: 87, size: 56, depth: 0.9, dur: 14 },
];

export const PHONE: Floater[] = [
  { id: 'laptop-a', kind: 'laptop', x: 9, y: 26, size: 34, depth: 0, dur: 13 },
  { id: 'shopee', kind: 'tag-shopee', x: 30, y: 16, size: 50, depth: 0, dur: 12 },
  { id: 'code', kind: 'icon-code', x: 51, y: 28, size: 26, depth: 0, dur: 15 },
  { id: 'lazada', kind: 'tag-lazada', x: 72, y: 16, size: 50, depth: 0, dur: 13 },
  { id: 'cpu', kind: 'cpu', x: 91, y: 26, size: 28, depth: 0, dur: 11 },
];
