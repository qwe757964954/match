import { describe, expect, it } from 'vitest';
import { BoardModel } from '../../assets/scripts/battle/board/BoardModel';
import { TileElement, type BoardCell } from '../../assets/scripts/battle/board/BoardTypes';
import { cascadePitch, floatScoresForSteps } from '../../assets/scripts/battle/matchFeel';

function cell(element: TileElement | null, extra: Partial<BoardCell> = {}): BoardCell {
  return { element, ...extra };
}

describe('matchFeel pitch', () => {
  it('step 1 is unison and step 2 is one semitone up', () => {
    expect(cascadePitch(1)).toBeCloseTo(1, 8);
    expect(cascadePitch(2)).toBeCloseTo(2 ** (1 / 12), 8);
    expect(cascadePitch(13)).toBeCloseTo(2, 8);
  });
});

describe('trySwap cascade steps', () => {
  it('returns boardAfterSwap and stepped clears before final board', () => {
    // Row0: F F W ; swap W with F below to make F F F
    const seed: BoardCell[][] = [
      [cell(TileElement.Fire), cell(TileElement.Fire), cell(TileElement.Wind)],
      [cell(TileElement.Ice), cell(TileElement.Light), cell(TileElement.Fire)],
      [cell(TileElement.Dark), cell(TileElement.Wind), cell(TileElement.Ice)],
      [cell(TileElement.Light), cell(TileElement.Dark), cell(TileElement.Wind)],
    ];
    const model = new BoardModel({ rows: 4, cols: 3, seedBoard: seed, random: () => 0.1 });
    const result = model.trySwap({ row: 0, col: 2 }, { row: 1, col: 2 });
    expect(result.ok).toBe(true);
    expect(result.boardAfterSwap).toBeTruthy();
    expect(result.steps?.length).toBeGreaterThan(0);
    expect(result.steps?.[0]?.cleared.length).toBeGreaterThanOrEqual(3);
    expect(result.steps?.[0]?.boardAfter).toBeTruthy();
    expect(result.removed?.length).toBeGreaterThanOrEqual(3);
  });
});

describe('floatScoresForSteps', () => {
  it('counts removed gems when no boss', () => {
    const scores = floatScoresForSteps(
      [{ cleared: [], fell: [], spawned: [], removed: [TileElement.Fire, TileElement.Fire, TileElement.Fire] }],
      {},
    );
    expect(scores).toEqual([3]);
  });

  it('uses boss damage for recommended color', () => {
    const scores = floatScoresForSteps(
      [{ cleared: [], fell: [], spawned: [], removed: [TileElement.Fire, TileElement.Wind] }],
      { recommended: 'fire', perGem: 5, bossHp: 20 },
    );
    expect(scores).toEqual([5]);
  });
});
