import type { BoardFxEvent } from './boardFx';
import type { BoardCell, GridPos, ObstacleKind } from './BoardTypes';

export interface ObstacleBreak {
  row: number;
  col: number;
  kind: ObstacleKind;
}

export const BREAK_FX_FILES: Record<ObstacleKind, string> = {
  ice: 'fx_break_ice.png',
  chain: 'fx_break_chain.png',
  box: 'fx_break_box.png',
  portal: 'fx_break_portal.png',
};

export const BREAK_FX_DURATION: Record<ObstacleKind, number> = {
  ice: 0.25,
  chain: 0.25,
  box: 0.3,
  portal: 0.28,
};

export const BREAK_FX_SCALE = { from: 0.9, to: 1.25 } as const;

export function breakFxEvent(brk: ObstacleBreak): BoardFxEvent {
  return {
    kind: 'break',
    file: BREAK_FX_FILES[brk.kind],
    row: brk.row,
    col: brk.col,
    duration: BREAK_FX_DURATION[brk.kind],
    scaleFrom: BREAK_FX_SCALE.from,
    scaleTo: BREAK_FX_SCALE.to,
  };
}

export function breakFxEvents(breaks: readonly ObstacleBreak[]): BoardFxEvent[] {
  return breaks.map(breakFxEvent);
}

function cellAt(board: BoardCell[][], pos: GridPos): BoardCell | null {
  return board[pos.row]?.[pos.col] ?? null;
}

function obstacleHp(cell: BoardCell): number {
  return cell.obstacleHp ?? 1;
}

/** 比较消前/消后盘面，找出本步被削层或打碎的障碍。 */
export function breakFxEventsFromBoards(preBoard: BoardCell[][], after: BoardCell[][]): BoardFxEvent[] {
  const events: BoardFxEvent[] = [];
  for (let row = 0; row < preBoard.length; row += 1) {
    const line = preBoard[row]!;
    for (let col = 0; col < line.length; col += 1) {
      const prev = line[col]!;
      if (!prev.obstacle) {
        continue;
      }
      const next = cellAt(after, { row, col });
      if (next?.obstacle === prev.obstacle && obstacleHp(next) >= obstacleHp(prev)) {
        continue;
      }
      events.push(breakFxEvent({ row, col, kind: prev.obstacle }));
    }
  }
  return events;
}
