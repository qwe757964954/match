/** 连锁半音与飘分纯函数；不依赖 Cocos 运行时。 */

import type { CascadeStep } from './board/BoardTypes';
import { TileElement } from './board/BoardTypes';
import type { ResonanceElement } from '../domain/LevelTypes';

const ELEMENT_NAME: Record<TileElement, ResonanceElement> = {
  [TileElement.Fire]: 'fire',
  [TileElement.Wind]: 'wind',
  [TileElement.Dark]: 'dark',
  [TileElement.Ice]: 'ice',
  [TileElement.Light]: 'light',
};

/** Cascade 第 N 步（1-based）抬半音：pitch = 2^((N-1)/12) */
export function cascadePitch(stepIndex1Based: number): number {
  const n = Math.max(1, Math.floor(stepIndex1Based));
  return 2 ** ((n - 1) / 12);
}

export function flattenRemoved(steps: CascadeStep[]): TileElement[] {
  return steps.flatMap((step) => step.removed ?? []);
}

/**
 * 每步飘分：优先 Boss 伤害（推荐色 × perGem），否则消除颗数。
 */
export function floatScoresForSteps(
  steps: CascadeStep[],
  options: {
    recommended?: ResonanceElement | null;
    perGem?: number;
    bossHp?: number | null;
  } = {},
): number[] {
  const recommended = options.recommended ?? null;
  const perGem = options.perGem ?? 0;
  const bossActive = options.bossHp !== null && options.bossHp !== undefined && perGem > 0 && !!recommended;
  return steps.map((step) => {
    const removed = step.removed ?? [];
    if (removed.length === 0) {
      return 0;
    }
    if (bossActive) {
      const hits = removed.filter((el) => ELEMENT_NAME[el] === recommended).length;
      return hits > 0 ? hits * perGem : removed.length;
    }
    return removed.length;
  });
}
