import type { GridPos } from './BoardTypes';

/** Cocos UI y-up: positive dy is up (smaller row). Returns null if under threshold. */
export function neighborFromSwipe(
  start: GridPos,
  dx: number,
  dy: number,
  threshold = 24,
): GridPos | null {
  if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) {
    return null;
  }
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { row: start.row, col: start.col + (dx > 0 ? 1 : -1) };
  }
  return { row: start.row + (dy > 0 ? -1 : 1), col: start.col };
}
