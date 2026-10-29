import type { LevelConfig } from '../../domain/LevelTypes';
import { TileElement, type BoardCell } from './BoardTypes';

function shuffle(count: number, random: () => number): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const swap = order[i] ?? i;
    order[i] = order[j] ?? j;
    order[j] = swap;
  }
  return order;
}

/**
 * 按关卡 obstacles 铺箱子、锁链、冰层。百分比向下取整，保证不超过 icePercent。
 * 没有传送门切图，portalCount 只保留在关卡里，不占格子。
 */
export function placeObstacles(board: BoardCell[][], level: LevelConfig, random: () => number): BoardCell[][] {
  const spec = level.obstacles;
  const grid = board.map((row) => row.map((cell) => ({ ...cell })));
  if (!spec) {
    return grid;
  }
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const order = shuffle(rows * cols, random);
  const used = new Set<number>();
  const take = (count: number): number[] => {
    const picked: number[] = [];
    if (count <= 0) {
      return picked;
    }
    for (const index of order) {
      if (picked.length >= count) {
        break;
      }
      if (used.has(index)) {
        continue;
      }
      used.add(index);
      picked.push(index);
    }
    return picked;
  };
  const at = (index: number): { row: number; col: number } => ({
    row: Math.floor(index / cols),
    col: index % cols,
  });
  take(spec.boxCount ?? 0).forEach((index) => {
    const pos = at(index);
    grid[pos.row][pos.col] = { element: null, blocked: true, obstacle: 'box', obstacleHp: 1 };
  });
  take(spec.chainCount ?? 0).forEach((index) => {
    const pos = at(index);
    const current = grid[pos.row][pos.col];
    grid[pos.row][pos.col] = {
      element: current?.element ?? TileElement.Fire,
      blocked: true,
      obstacle: 'chain',
      obstacleHp: 1,
    };
  });
  const iceCount = Math.floor((rows * cols * (spec.icePercent ?? 0)) / 100);
  take(iceCount).forEach((index) => {
    const pos = at(index);
    const current = grid[pos.row][pos.col];
    grid[pos.row][pos.col] = {
      element: current?.element ?? TileElement.Ice,
      blocked: true,
      obstacle: 'ice',
      obstacleHp: 2,
    };
  });
  return grid;
}
