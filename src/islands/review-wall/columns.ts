/** Cards a column needs so that it never runs out of them on screen. */
export const MIN_ROWS = 6;

/** Deals items out over the columns in reading order: 1 2 3 / 4 5 6 … */
export function deal<T>(items: T[], columns: number): T[][] {
  return Array.from({ length: columns }, (_, c) => items.filter((_, i) => i % columns === c));
}

/** How often a column repeats its cards within one round. */
export const repeats = (rows: number): number => (rows > 0 ? Math.ceil(MIN_ROWS / rows) : 0);
