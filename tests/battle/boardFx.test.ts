import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { TileElement, type BoardCell, type CascadeStep } from '../../assets/scripts/battle/board/BoardTypes';
import { BOARD_FX_DURATION, clearFxFile, clearFxFlipFile, fxEventsForStep } from '../../assets/scripts/battle/board/boardFx';

function cell(element: TileElement | null, extra: Partial<BoardCell> = {}): BoardCell {
  return { element, ...extra };
}

function fire(): BoardCell {
  return cell(TileElement.Fire);
}

describe('clear FX filenames', () => {
  it('maps each element to a clear burst and a flip frame', () => {
    expect(clearFxFile(TileElement.Fire)).toBe('fx_clear_fire.png');
    expect(clearFxFlipFile(TileElement.Fire)).toBe('fx_clear_fire_b.png');
    expect(clearFxFile(TileElement.Ice)).toBe('fx_clear_ice.png');
    expect(clearFxFile(TileElement.Wind)).toBe('fx_clear_wind.png');
    expect(clearFxFile(TileElement.Light)).toBe('fx_clear_light.png');
    expect(clearFxFile(TileElement.Dark)).toBe('fx_clear_dark.png');
  });
});

describe('fxEventsForStep', () => {
  it('spawns a clear burst on each removed gem, without waiting flags', () => {
    const pre = [[fire(), fire(), fire()]];
    const step: CascadeStep = {
      cleared: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
      ],
      fell: [],
      spawned: [],
      removed: [TileElement.Fire, TileElement.Fire, TileElement.Fire],
      boardAfter: [[cell(null), cell(null), cell(null)]],
    };
    const events = fxEventsForStep(pre, step);
    expect(events).toHaveLength(3);
    expect(events.every((item) => item.kind === 'clear' && item.file === 'fx_clear_fire.png')).toBe(true);
    expect(events[0]?.duration).toBe(BOARD_FX_DURATION.clear);
    expect(events[0]?.scaleFrom).toBe(1);
    expect(events[0]?.scaleTo).toBe(1.2);
  });

  it('adds a bomb blast when a bomb special is cleared', () => {
    const pre = [[cell(TileElement.Fire, { special: 'bomb' }), fire()]];
    const step: CascadeStep = {
      cleared: [{ row: 0, col: 0 }],
      fell: [],
      spawned: [],
      boardAfter: [[cell(null), fire()]],
    };
    const events = fxEventsForStep(pre, step);
    expect(events.map((item) => item.kind)).toEqual(['clear', 'bomb']);
    expect(events[1]?.file).toBe('fx_bomb_blast.png');
    expect(events[1]?.duration).toBe(BOARD_FX_DURATION.bomb);
  });

  it('adds a row or column sweep when a line special is cleared', () => {
    const pre = [[cell(TileElement.Ice, { special: 'line_h' })], [cell(TileElement.Wind, { special: 'line_v' })]];
    const horizontal = fxEventsForStep(pre, {
      cleared: [{ row: 0, col: 0 }],
      fell: [],
      spawned: [],
      boardAfter: pre,
    });
    expect(horizontal.some((item) => item.kind === 'line_h' && item.span === 'row' && item.file === 'fx_line_h.png')).toBe(
      true,
    );
    const vertical = fxEventsForStep(pre, {
      cleared: [{ row: 1, col: 0 }],
      fell: [],
      spawned: [],
      boardAfter: pre,
    });
    expect(vertical.some((item) => item.kind === 'line_v' && item.span === 'col' && item.file === 'fx_line_v.png')).toBe(
      true,
    );
  });

  it('adds a match-4 ring where a new line special appears after the step', () => {
    const pre = [[fire(), fire(), fire(), fire()]];
    const step: CascadeStep = {
      cleared: [
        { row: 0, col: 0 },
        { row: 0, col: 2 },
        { row: 0, col: 3 },
      ],
      fell: [],
      spawned: [],
      boardAfter: [[cell(null), cell(TileElement.Fire, { special: 'line_h' }), cell(null), cell(null)]],
    };
    const events = fxEventsForStep(pre, step);
    const ring = events.filter((item) => item.kind === 'match4');
    expect(ring).toHaveLength(1);
    expect(ring[0]).toMatchObject({
      file: 'fx_match4_ring.png',
      row: 0,
      col: 1,
      duration: BOARD_FX_DURATION.match4,
      scaleFrom: 0.6,
      scaleTo: 1.4,
    });
  });

  it('does not emit a match-4 ring when a bomb is created from a 5-match', () => {
    const pre = [[fire(), fire(), fire(), fire(), fire()]];
    const step: CascadeStep = {
      cleared: [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 3 },
        { row: 0, col: 4 },
      ],
      fell: [],
      spawned: [],
      boardAfter: [[cell(null), cell(null), cell(TileElement.Fire, { special: 'bomb' }), cell(null), cell(null)]],
    };
    expect(fxEventsForStep(pre, step).some((item) => item.kind === 'match4')).toBe(false);
  });
});


const repoRoot = path.resolve(__dirname, '../..');
const FX_DIR = path.join(repoRoot, 'assets/resources/textures/fx');
const PACK1_FILES = [
  'fx_clear_fire.png',
  'fx_clear_fire_b.png',
  'fx_clear_ice.png',
  'fx_clear_ice_b.png',
  'fx_clear_wind.png',
  'fx_clear_wind_b.png',
  'fx_clear_light.png',
  'fx_clear_light_b.png',
  'fx_clear_dark.png',
  'fx_clear_dark_b.png',
  'fx_match4_ring.png',
  'fx_match4_ring_b.png',
  'fx_bomb_blast.png',
  'fx_bomb_blast_b.png',
  'fx_line_h.png',
  'fx_line_v.png',
];

describe('Pack ① FX assets', () => {
  it('keeps all 16 clear/bomb/line textures and metas in the resources bundle', () => {
    for (const name of PACK1_FILES) {
      const file = path.join(FX_DIR, name);
      expect(fs.existsSync(file), name).toBe(true);
      expect(fs.existsSync(`${file}.meta`), `${name}.meta`).toBe(true);
      expect(fs.statSync(file).size).toBeGreaterThan(1000);
    }
    expect(fs.existsSync(path.join(repoRoot, 'assets/scripts/battle/board/boardFx.ts.meta'))).toBe(true);
  });
});

describe('BoardView Pack ① hook', () => {
  const view = fs.readFileSync(path.join(repoRoot, 'assets/scripts/battle/BoardView.ts'), 'utf8');

  it('spawns fxEventsForStep in playCascadeFeel without waiting on FX', () => {
    expect(view).toContain('fxEventsForStep');
    expect(view).toContain('spawnBoardFx');
    expect(view).toContain('FxRoot');
    expect(view).toContain('hitTest = () => false');
    expect(view).toContain('textures/fx');
    const start = view.indexOf('private popCleared');
    const end = view.indexOf('private spawnFloatScore');
    const pop = view.slice(start, end);
    expect(pop).not.toContain('BOARD_FX_DURATION');
    expect(pop).not.toContain('spawnBoardFx');
  });
});
