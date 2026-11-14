import { TileElement } from './BoardTypes';
import type { BoardCell, CascadeStep, GridPos } from './BoardTypes';
import { breakFxEventsFromBoards } from './breakFx';

export type BoardFxKind = 'clear' | 'match4' | 'bomb' | 'line_h' | 'line_v' | 'spark' | 'wave' | 'break';

export interface BoardFxEvent {
  kind: BoardFxKind;
  file: string;
  flipFile?: string | null;
  row: number;
  col: number;
  span?: 'row' | 'col';
  duration: number;
  scaleFrom: number;
  scaleTo: number;
  sizeMul?: number;
}

const CLEAR_FILE: Record<TileElement, string> = {
  [TileElement.Fire]: 'fx_clear_fire.png',
  [TileElement.Ice]: 'fx_clear_ice.png',
  [TileElement.Wind]: 'fx_clear_wind.png',
  [TileElement.Light]: 'fx_clear_light.png',
  [TileElement.Dark]: 'fx_clear_dark.png',
};

export const BOARD_FX_DURATION = {
  clear: 0.2,
  match4: 0.3,
  bomb: 0.3,
  line: 0.25,
} as const;

export function clearFxFile(element: TileElement): string {
  return CLEAR_FILE[element];
}

export function clearFxFlipFile(element: TileElement): string {
  return clearFxFile(element).replace('.png', '_b.png');
}

function cellAt(board: BoardCell[][], pos: GridPos): BoardCell | null {
  return board[pos.row]?.[pos.col] ?? null;
}

/** 从消前盘面和本步结果推出要播的 Pack ① 特效，不改盘面。 */
export function fxEventsForStep(preBoard: BoardCell[][], step: CascadeStep): BoardFxEvent[] {
  const events: BoardFxEvent[] = [];
  for (const pos of step.cleared) {
    const cell = cellAt(preBoard, pos);
    if (!cell) {
      continue;
    }
    if (cell.element !== null) {
      events.push({
        kind: 'clear',
        file: clearFxFile(cell.element),
        flipFile: clearFxFlipFile(cell.element),
        row: pos.row,
        col: pos.col,
        duration: BOARD_FX_DURATION.clear,
        scaleFrom: 1,
        scaleTo: 1.2,
      });
    }
    if (cell.special === 'bomb') {
      events.push({
        kind: 'bomb',
        file: 'fx_bomb_blast.png',
        flipFile: 'fx_bomb_blast_b.png',
        row: pos.row,
        col: pos.col,
        duration: BOARD_FX_DURATION.bomb,
        scaleFrom: 0.8,
        scaleTo: 1,
      });
    } else if (cell.special === 'line_h') {
      events.push({
        kind: 'line_h',
        file: 'fx_line_h.png',
        row: pos.row,
        col: pos.col,
        span: 'row',
        duration: BOARD_FX_DURATION.line,
        scaleFrom: 1,
        scaleTo: 1,
      });
    } else if (cell.special === 'line_v') {
      events.push({
        kind: 'line_v',
        file: 'fx_line_v.png',
        row: pos.row,
        col: pos.col,
        span: 'col',
        duration: BOARD_FX_DURATION.line,
        scaleFrom: 1,
        scaleTo: 1,
      });
    }
  }
  const after = step.boardAfter;
  if (!after) {
    return events;
  }
  events.push(...breakFxEventsFromBoards(preBoard, after));
  for (let row = 0; row < after.length; row += 1) {
    const line = after[row]!;
    for (let col = 0; col < line.length; col += 1) {
      const next = line[col]!;
      const prev = cellAt(preBoard, { row, col });
      if (!next.special || next.special === prev?.special) {
        continue;
      }
      if (next.special === 'line_h' || next.special === 'line_v') {
        events.push({
          kind: 'match4',
          file: 'fx_match4_ring.png',
          flipFile: 'fx_match4_ring_b.png',
          row,
          col,
          duration: BOARD_FX_DURATION.match4,
          scaleFrom: 0.6,
          scaleTo: 1.4,
        });
      }
    }
  }
  return events;
}
