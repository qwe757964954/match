import type { LevelConfig } from '../domain/LevelTypes';
import { ProgressRules } from '../domain/ProgressRules';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';

export type CampForceMode = 'barracksOnly' | null;

export interface WinFlowResult {
  progress: PlayerProgressSnapshot;
  forceCamp: CampForceMode;
  clearNarrative: string | null;
  /** 关 10 通关：立刻兑现铁匠叙事（非败局浮层）。 */
  smithNarrative: boolean;
}

/** 通关后进度与引导。不打开酒馆 / 抽卡 / 第二系统。 */
export function resolveWinFlow(progress: PlayerProgressSnapshot, level: LevelConfig | null | undefined): WinFlowResult {
  const stage = progress.mainlineStage;
  const mainlineStage = level && level.mainlineIndex >= stage ? level.mainlineIndex + 1 : stage;
  let next: PlayerProgressSnapshot = {
    ...progress,
    mainlineStage,
  };

  const forceFromLevel = level?.postClear?.forceCamp === 'barracksOnly';
  const forceFromRule =
    !!level &&
    level.mainlineIndex === ProgressRules.barracksUpgradeAfterStage &&
    !progress.barracksTutorialDone;
  const forceCamp: CampForceMode = !progress.barracksTutorialDone && (forceFromLevel || forceFromRule) ? 'barracksOnly' : null;
  if (forceCamp) {
    next = { ...next, pendingBarracksOnly: true };
  }

  const smithNarrative =
    !!level &&
    level.mainlineIndex === ProgressRules.firstDefeatBlacksmithStage &&
    !progress.smithNarrativeSeen;
  if (smithNarrative) {
    next = { ...next, smithNarrativeSeen: true };
  }

  const clearNarrative = level?.postClear?.narrative ?? (smithNarrative ? '铁匠铺已开启：下一关可带临时增益开战' : null);
  return { progress: next, forceCamp, clearNarrative, smithNarrative };
}

/** 兵营-only 访营：升兵营 +1，清强制标记，立刻可回冒险。 */
export function completeBarracksTutorial(progress: PlayerProgressSnapshot): PlayerProgressSnapshot {
  if (progress.barracksTutorialDone && !progress.pendingBarracksOnly) {
    return progress;
  }
  return {
    ...progress,
    barracksLevel: Math.max(1, progress.barracksLevel + 1),
    barracksTutorialDone: true,
    pendingBarracksOnly: false,
  };
}

/** 强制访营期间只允许点兵营；其它建筑锁住。 */
export function isCampBuildingInteractive(nodeName: string, progress: PlayerProgressSnapshot): boolean {
  if (!progress.pendingBarracksOnly) {
    return true;
  }
  return nodeName === 'Building_Barracks';
}

export function barracksOnlyLockText(nodeName: string, progress: PlayerProgressSnapshot): string | null {
  if (!progress.pendingBarracksOnly || nodeName === 'Building_Barracks') {
    return null;
  }
  return '先升兵营';
}
