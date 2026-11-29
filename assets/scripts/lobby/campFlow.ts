import type { LevelConfig } from '../domain/LevelTypes';
import { ProgressRules } from '../domain/ProgressRules';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';

export type CampForceMode = 'barracksOnly' | 'shortReturn' | null;

export function shortCampTaskText(task: NonNullable<PlayerProgressSnapshot['pendingShortCamp']>): string {
  return task === 'warehouse' ? '先点兵营升级' : '先点主殿查看';
}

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
  const giftId = level?.teaching?.giftHeroId;
  if (giftId && !next.unlockedHeroIds.includes(giftId)) {
    next = { ...next, unlockedHeroIds: [...next.unlockedHeroIds, giftId] };
  }

  const forceFromLevel = level?.postClear?.forceCamp === 'barracksOnly';
  const forceFromRule =
    !!level &&
    level.mainlineIndex === ProgressRules.barracksUpgradeAfterStage &&
    !progress.barracksTutorialDone;
  let forceCamp: CampForceMode =
    !progress.barracksTutorialDone && (forceFromLevel || forceFromRule) ? 'barracksOnly' : null;
  if (forceCamp) {
    next = { ...next, pendingBarracksOnly: true };
  }

  const shortCamp = level?.postClear?.forceCamp;
  if (mainlineStage > stage && shortCamp === 'shortReturnWarehouse') {
    next = { ...next, warehouseLit: true };
    if ((progress.barracksLevel ?? 0) < 2) {
      forceCamp = 'shortReturn';
      next = { ...next, pendingShortCamp: 'warehouse', pendingBarracksLevelUp: true };
    }
  } else if (mainlineStage > stage && shortCamp === 'shortReturnPalace') {
    const unlocked = next.unlockedHeroIds.includes('shuangyu')
      ? next.unlockedHeroIds
      : [...next.unlockedHeroIds, 'shuangyu'];
    forceCamp = 'shortReturn';
    next = {
      ...next,
      pendingShortCamp: 'palace',
      palaceLevel: Math.max(1, (progress.palaceLevel ?? 0) + 1),
      unlockedHeroIds: unlocked,
    };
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

export function barracksUpgradePreview(currentLevel: number, milestone: 1 | 2) {
  const nextLevel = currentLevel + 1;
  const reward = nextLevel === milestone ? ProgressRules.barracksUpgradeRewards[milestone] : null;
  return { currentLevel, nextLevel, reward };
}

function applyBarracksUpgrade(progress: PlayerProgressSnapshot, milestone: 1 | 2): PlayerProgressSnapshot {
  const { nextLevel, reward } = barracksUpgradePreview(progress.barracksLevel ?? 0, milestone);
  return {
    ...progress,
    barracksLevel: nextLevel,
    wood: progress.wood + (reward?.wood ?? 0),
    ore: progress.ore + (reward?.ore ?? 0),
  };
}

/** 兵营-only 访营：升级、发奖并清强制标记。 */
export function completeBarracksTutorial(progress: PlayerProgressSnapshot): PlayerProgressSnapshot {
  if (progress.barracksTutorialDone && !progress.pendingBarracksOnly) {
    return progress;
  }
  return {
    ...applyBarracksUpgrade(progress, 1),
    barracksTutorialDone: true,
    pendingBarracksOnly: false,
  };
}

/** 第 15 关短回营：升级、发奖并清短回营标记。 */
export function completeShortCampBarracks(progress: PlayerProgressSnapshot): PlayerProgressSnapshot {
  if (!progress.pendingBarracksLevelUp && progress.pendingShortCamp !== 'warehouse') {
    return progress;
  }
  return {
    ...applyBarracksUpgrade(progress, 2),
    pendingBarracksLevelUp: false,
    pendingShortCamp: progress.pendingShortCamp === 'warehouse' ? null : progress.pendingShortCamp,
  };
}

/** 第 20 关短回营：点亮主殿轻量页后可离营。 */
export function completeShortCampPalace(progress: PlayerProgressSnapshot): PlayerProgressSnapshot {
  if (progress.pendingShortCamp !== 'palace') {
    return progress;
  }
  return {
    ...progress,
    pendingShortCamp: null,
  };
}

/** 强制访营期间只允许点指定建筑。 */
export function isCampBuildingInteractive(nodeName: string, progress: PlayerProgressSnapshot): boolean {
  if (progress.pendingBarracksOnly) {
    return nodeName === 'Building_Barracks';
  }
  if (progress.pendingShortCamp === 'warehouse') {
    return nodeName === 'Building_Barracks' || nodeName === 'Building_Warehouse';
  }
  if (progress.pendingShortCamp === 'palace') {
    return nodeName === 'Building_MainHall' || nodeName === 'Building_Warehouse';
  }
  return true;
}

export function barracksOnlyLockText(nodeName: string, progress: PlayerProgressSnapshot): string | null {
  if (progress.pendingBarracksOnly) {
    return nodeName === 'Building_Barracks' ? null : '先升兵营';
  }
  if (progress.pendingShortCamp === 'warehouse') {
    return nodeName === 'Building_Barracks' || nodeName === 'Building_Warehouse' ? null : shortCampTaskText(progress.pendingShortCamp);
  }
  if (progress.pendingShortCamp === 'palace') {
    return nodeName === 'Building_MainHall' || nodeName === 'Building_Warehouse' ? null : shortCampTaskText(progress.pendingShortCamp);
  }
  return null;
}
