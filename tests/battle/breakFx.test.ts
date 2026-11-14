import { existsSync, statSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { BoardCell, CascadeStep } from '../../assets/scripts/battle/board/BoardTypes';
import { TileElement } from '../../assets/scripts/battle/board/BoardTypes';
import { fxEventsForStep } from '../../assets/scripts/battle/board/boardFx';
import { BREAK_FX_DURATION, BREAK_FX_FILES, breakFxEvents, breakFxEventsFromBoards } from '../../assets/scripts/battle/board/breakFx';

const ROOT = resolve(__dirname, '../..');

const PACK3_FILES = [
  'fx_break_ice.png',
  'fx_break_chain.png',
  'fx_break_box.png',
  'fx_break_portal.png',
] as const;

function cell(element: TileElement | null, extra: Partial<BoardCell> = {}): BoardCell {
  return { element, ...extra };
}

describe('Pack ③ break FX assets', () => {
  it('keeps all four obstacle-break textures and metas in the resources bundle', () => {
    for (const file of PACK3_FILES) {
      const png = resolve(ROOT, 'assets/resources/textures/fx', file);
      expect(existsSync(png), png).toBe(true);
      expect(existsSync(`${png}.meta`), `${file}.meta`).toBe(true);
      expect(statSync(png).size).toBeGreaterThan(1000);
    }
    expect(existsSync(resolve(ROOT, 'assets/scripts/battle/board/breakFx.ts.meta'))).toBe(true);
  });
});

describe('breakFxEvents', () => {
  it('maps each obstacle kind to its break texture and stays within the deliver duration', () => {
    const events = breakFxEvents([
      { row: 1, col: 2, kind: 'ice' },
      { row: 2, col: 2, kind: 'chain' },
      { row: 3, col: 0, kind: 'box' },
      { row: 4, col: 1, kind: 'portal' },
    ]);
    expect(events.map((ev) => ev.file)).toEqual([
      BREAK_FX_FILES.ice,
      BREAK_FX_FILES.chain,
      BREAK_FX_FILES.box,
      BREAK_FX_FILES.portal,
    ]);
    expect(events.every((ev) => ev.kind === 'break')).toBe(true);
    expect(BREAK_FX_DURATION.ice).toBeLessThanOrEqual(0.25);
    expect(BREAK_FX_DURATION.chain).toBeLessThanOrEqual(0.25);
    expect(BREAK_FX_DURATION.box).toBeLessThanOrEqual(0.3);
    expect(BREAK_FX_DURATION.portal).toBeLessThanOrEqual(0.3);
    expect(events.every((ev) => ev.duration <= 0.3)).toBe(true);
  });

  it('emits ice chip and destroy, but not an unchanged cell', () => {
    const pre = [
      [
        cell(TileElement.Ice, { blocked: true, obstacle: 'ice', obstacleHp: 2 }),
        cell(TileElement.Ice, { blocked: true, obstacle: 'ice', obstacleHp: 1 }),
        cell(TileElement.Fire, { blocked: true, obstacle: 'chain', obstacleHp: 1 }),
      ],
    ];
    const after = [
      [
        cell(TileElement.Ice, { blocked: true, obstacle: 'ice', obstacleHp: 1 }),
        cell(TileElement.Ice, { blocked: false }),
        cell(TileElement.Fire, { blocked: true, obstacle: 'chain', obstacleHp: 1 }),
      ],
    ];
    const events = breakFxEventsFromBoards(pre, after);
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ kind: 'break', file: BREAK_FX_FILES.ice, row: 0, col: 0 });
    expect(events[1]).toMatchObject({ kind: 'break', file: BREAK_FX_FILES.ice, row: 0, col: 1 });
  });
});

describe('fxEventsForStep Pack ③', () => {
  it('adds break bursts next to a clear without stretching pop timing', () => {
    const pre = [
      [cell(TileElement.Fire), cell(TileElement.Fire), cell(TileElement.Fire)],
      [cell(null, { blocked: true, obstacle: 'box', obstacleHp: 1 })],
    ];
    const step: CascadeStep = {
      cleared: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
      ],
      fell: [],
      spawned: [],
      boardAfter: [
        [cell(null), cell(null), cell(null)],
        [cell(null, { blocked: false })],
      ],
    };
    const events = fxEventsForStep(pre, step);
    expect(events.filter((ev) => ev.kind === 'clear')).toHaveLength(3);
    expect(events.some((ev) => ev.kind === 'break' && ev.file === BREAK_FX_FILES.box && ev.row === 1 && ev.col === 0)).toBe(
      true,
    );
  });
});

describe('Pack ③ hook points', () => {
  it('wires break FX through the cascade, empty-step detonate path, and skill casts without waiting on popCleared', () => {
    const boardView = readFileSync(resolve(ROOT, 'assets/scripts/battle/BoardView.ts'), 'utf8');
    const hud = readFileSync(resolve(ROOT, 'assets/scripts/battle/BattleHudController.ts'), 'utf8');
    const session = readFileSync(resolve(ROOT, 'assets/scripts/battle/BattleSession.ts'), 'utf8');
    const model = readFileSync(resolve(ROOT, 'assets/scripts/battle/board/BoardModel.ts'), 'utf8');
    expect(boardView).toContain('spawnBreakFx');
    expect(boardView).toContain('breakFxEvents');
    const popSlice = boardView.slice(boardView.indexOf('private popCleared'), boardView.indexOf('private spawnFloatScore'));
    expect(popSlice).not.toContain('spawnBreakFx');
    expect(popSlice).not.toContain('spawnBoardFx');
    expect(hud).toContain('breaks:');
    expect(session).toContain('takeLastBreaks');
    expect(session).toContain('breaks:');
    expect(model).toContain('takeLastBreaks');
    expect(model).toContain('lastBreaks');
  });
});
