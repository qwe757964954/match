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

/** 定稿：一关传送门最多 3 对，不按关卡文件以外的数量加铺。 */
const MAX_PORTAL_PAIRS = 3;

/**
 * 按关卡 obstacles 铺箱子、锁链、冰层和成对传送门。
 * 冰层百分比向下取整。传送门按 portalCount 成对占格（a 暖金 / b 青绿），最多 3 对；格子不够放下一对就停。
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
  const doubleBox = Math.min(spec.boxDoubleCount ?? 0, spec.boxCount ?? 0);
  const singleBox = Math.max(0, (spec.boxCount ?? 0) - doubleBox);
  take(doubleBox).forEach((index) => {
    const pos = at(index);
    grid[pos.row][pos.col] = { element: null, blocked: true, obstacle: 'box', obstacleHp: 2 };
  });
  take(singleBox).forEach((index) => {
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
  const countedIce = (spec.iceCount ?? 0) > 0 || (spec.iceDoubleCount ?? 0) > 0;
  const iceSingle = countedIce ? (spec.iceCount ?? 0) : 0;
  const iceDouble = countedIce ? (spec.iceDoubleCount ?? 0) : Math.floor((rows * cols * (spec.icePercent ?? 0)) / 100);
  // 无计数时 icePercent 仍全部铺成双层冰（初章既有行为）。
  take(iceDouble).forEach((index) => {
    const pos = at(index);
    const current = grid[pos.row][pos.col];
    grid[pos.row][pos.col] = {
      element: current?.element ?? TileElement.Ice,
      blocked: true,
      obstacle: 'ice',
      obstacleHp: 2,
    };
  });
  take(iceSingle).forEach((index) => {
    const pos = at(index);
    const current = grid[pos.row][pos.col];
    grid[pos.row][pos.col] = {
      element: current?.element ?? TileElement.Ice,
      blocked: true,
      obstacle: 'ice',
      obstacleHp: 1,
    };
  });
  const requestedPairs = spec.portalCount ?? 0;
  const pairs = requestedPairs > 0 ? Math.min(MAX_PORTAL_PAIRS, Math.floor(requestedPairs)) : 0;
  for (let pair = 0; pair < pairs; pair++) {
    const slots = take(2);
    if (slots.length < 2) {
      break;
    }
    const ends: Array<'a' | 'b'> = ['a', 'b'];
    slots.forEach((index, end) => {
      const pos = at(index);
      grid[pos.row][pos.col] = {
        element: null,
        blocked: true,
        obstacle: 'portal',
        portalSide: ends[end],
        portalPair: pair,
      };
    });
  }
  return grid;
}

/** 清障单位：冰/锁/盒各 1，传送门按「对」计 1（两端都消失才算清掉）。 */
export function countObstacleUnits(board: BoardCell[][]): number {
  let cells = 0;
  const pairs = new Set<number>();
  board.forEach((row) => {
    row.forEach((cell) => {
      if (!cell.obstacle) {
        return;
      }
      if (cell.obstacle === 'portal') {
        pairs.add(cell.portalPair ?? -1);
        return;
      }
      cells += 1;
    });
  });
  return cells + pairs.size;
}
