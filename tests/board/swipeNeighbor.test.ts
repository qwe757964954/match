import { describe, expect, it } from 'vitest';
import { neighborFromSwipe } from '../../assets/scripts/battle/board/swipeNeighbor';

describe('neighborFromSwipe', () => {
  const start = { row: 2, col: 3 };

  it('returns null under threshold', () => {
    expect(neighborFromSwipe(start, 10, 5)).toBeNull();
  });

  it('maps horizontal swipe to left/right neighbor', () => {
    expect(neighborFromSwipe(start, 40, 5)).toEqual({ row: 2, col: 4 });
    expect(neighborFromSwipe(start, -40, 5)).toEqual({ row: 2, col: 2 });
  });

  it('maps vertical swipe with UI y-up (up = smaller row)', () => {
    expect(neighborFromSwipe(start, 5, 40)).toEqual({ row: 1, col: 3 });
    expect(neighborFromSwipe(start, 5, -40)).toEqual({ row: 3, col: 3 });
  });
});
