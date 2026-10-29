import type { LevelNodeVisual } from './p0UiMap';

/**
 * 节点皮：未到关用锁，已过关用通关，当前关有 Boss 目标用 Boss，否则用当前。
 * 不改关卡表，只读调用方传入的目标类型。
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
  if (opts.hasBossObjective) {
    return 'boss';
  }
  return 'current';
}
