import { P0_LEVEL_NUM_PLATES, type LevelNodeVisual } from './p0UiMap';

/**
 * 冒险节点只分三态：已通关金、当前关蓝、未到关锁。
 * 第 10／20 关等 Boss 关同样走这三态，当前关用蓝皮，不挂 Boss 皮。
 */
export function visualForLevel(opts: {
  mainlineIndex: number;
  progressStage: number;
  hasBossObjective: boolean;
}): LevelNodeVisual {
  if (opts.mainlineIndex > opts.progressStage) {
    return 'locked';
  }
  if (opts.mainlineIndex < opts.progressStage) {
    return 'cleared';
  }
  return 'current';
}

/** 号牌跟节点三态一起切；Boss 当前关也用蓝牌。 */
export function levelNumPlateSprite(visual: LevelNodeVisual): string {
  if (visual === 'cleared') {
    return P0_LEVEL_NUM_PLATES.cleared;
  }
  if (visual === 'locked') {
    return P0_LEVEL_NUM_PLATES.locked;
  }
  return P0_LEVEL_NUM_PLATES.current;
}

export function showsClearStar(visual: LevelNodeVisual): boolean {
  return visual === 'cleared';
}

export function showsLockChrome(visual: LevelNodeVisual): boolean {
  return visual === 'locked';
}
