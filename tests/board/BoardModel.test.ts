import { describe, expect, it } from 'vitest';
import { BoardModel, createTestBoard } from '../../assets/scripts/battle/board/BoardModel';
import { TileElement } from '../../assets/scripts/battle/board/BoardTypes';

describe('BoardModel', () => {
  it('rejects non-adjacent swap', () => {
    const model = new BoardModel({
      rows: 3,
      cols: 3,
      seedBoard: createTestBoard(3, 3, TileElement.Fire),
    });
    const result = model.trySwap({ row: 0, col: 0 }, { row: 0, col: 2 });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('not_adjacent');
  });

  it('accepts swap that creates horizontal match', () => {
    const seed: import('../../assets/scripts/battle/board/BoardTypes').BoardCell[][] = [
      [
        { element: TileElement.Ice },
        { element: TileElement.Ice },
        { element: TileElement.Ice },
        { element: TileElement.Ice },
        { element: TileElement.Ice },
      ],
      [
        { element: TileElement.Fire },
        { element: TileElement.Fire },
        { element: TileElement.Wind },
        { element: TileElement.Fire },
        { element: TileElement.Ice },
      ],
      [
        { element: TileElement.Ice },
        { element: TileElement.Ice },
        { element: TileElement.Ice },
        { element: TileElement.Ice },
        { element: TileElement.Ice },
      ],
    ];
    const model = new BoardModel({ rows: 3, cols: 5, seedBoard: seed });
    const result = model.trySwap({ row: 1, col: 2 }, { row: 1, col: 3 });
    expect(result.ok).toBe(true);
    expect(result.matches?.[0].cells.length).toBeGreaterThanOrEqual(3);
  });

  it('reverts swap when no match', () => {
    const seed = createTestBoard(4, 4, TileElement.Light);
    const before = JSON.stringify(seed);
    const model = new BoardModel({ rows: 4, cols: 4, seedBoard: seed });
    const result = model.trySwap({ row: 0, col: 0 }, { row: 0, col: 1 });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('no_match');
    expect(JSON.stringify(model.getBoard())).toBe(before);
  });

  it('finds vertical match in static board', () => {
    const seed: import('../../assets/scripts/battle/board/BoardTypes').BoardCell[][] = [
      [
        { element: TileElement.Ice },
        { element: TileElement.Fire },
        { element: TileElement.Dark },
        { element: TileElement.Light },
        { element: TileElement.Wind },
      ],
      [
        { element: TileElement.Fire },
        { element: TileElement.Ice },
        { element: TileElement.Dark },
        { element: TileElement.Wind },
        { element: TileElement.Light },
      ],
      [
        { element: TileElement.Light },
        { element: TileElement.Wind },
        { element: TileElement.Dark },
        { element: TileElement.Ice },
        { element: TileElement.Fire },
      ],
      [
        { element: TileElement.Wind },
        { element: TileElement.Light },
        { element: TileElement.Ice },
        { element: TileElement.Fire },
        { element: TileElement.Ice },
      ],
      [
        { element: TileElement.Ice },
        { element: TileElement.Fire },
        { element: TileElement.Wind },
        { element: TileElement.Light },
        { element: TileElement.Fire },
      ],
    ];
    const model = new BoardModel({ rows: 5, cols: 5, seedBoard: seed });
    const matches = model.findAllMatches();
    expect(matches).toHaveLength(1);
    expect(matches[0].cells).toHaveLength(3);
  });

  it('builds an opening board with no match already lined up', () => {
    let n = 0;
    const random = () => {
      n += 1;
      return ((n * 17) % 100) / 100;
    };
    const model = new BoardModel({ rows: 8, cols: 8, random });
    expect(model.findAllMatches()).toHaveLength(0);
    expect(model.getBoard()).toHaveLength(8);
  });

  it('resolveCascade clears and refills board', () => {
    const seed = createTestBoard(5, 5, TileElement.Ice);
    seed[2][0] = { element: TileElement.Fire };
    seed[2][1] = { element: TileElement.Fire };
    seed[2][2] = { element: TileElement.Fire };
    const model = new BoardModel({ rows: 5, cols: 5, seedBoard: seed });
    const steps = model.resolveCascade();
    expect(steps.length).toBeGreaterThan(0);
    expect(model.findAllMatches()).toHaveLength(0);
    model.getBoard().flat().forEach((cell) => {
      expect(cell.element).not.toBeNull();
    });
  });
});

describe('SkillEffectRegistry', () => {
  it('executes stub handler', async () => {
    const { SkillEffectRegistry } = await import('../../assets/scripts/battle/skills/SkillEffectRegistry');
    const result = SkillEffectRegistry.execute('skill_yanren_burn_row', { bossHpPercent: 62 });
    expect(result.applied).toBe(true);
    expect(result.notes[0]).toContain('燃烧一行');
  });
});
