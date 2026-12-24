import { describe, expect, it } from 'vitest';
import { deal, MIN_ROWS, repeats } from './columns';

describe('deal', () => {
  it('fills the columns in reading order and keeps every item once', () => {
    expect(deal([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 4, 7], [2, 5], [3, 6]]);
  });
});
describe('repeats', () => {
  it('gives a short column enough cards, and a long one no extra', () => {
    expect(repeats(2) * 2).toBeGreaterThanOrEqual(MIN_ROWS);
    expect(repeats(MIN_ROWS)).toBe(1);
    expect(repeats(20)).toBe(1);
    expect(repeats(0)).toBe(0);
  });
});
