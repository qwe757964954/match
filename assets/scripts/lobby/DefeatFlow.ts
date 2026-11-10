import type { LevelConfig } from '../domain/LevelTypes';
import { shouldShowBlacksmithOverlay } from '../domain/ProgressRules';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { P0_SETTLE, P0_SMITH } from '../ui/p0UiMap';

export interface DefeatFlowResult {
  mainlineStage: number;
  level: number;
  wood: number;
  ore: number;
  firstDefeatBlacksmithUsed: boolean;
  openBlacksmith: boolean;
  settleTitle: typeof P0_SETTLE.titleLose;
  smithPanel: string | null;
  smithGo: string | null;
  smithSkip: string | null;
}

/**
 * 败结算：不扣主线进度、等级、木材、矿石。
 * 关卡 loseFlow.openBlacksmith，或 ProgressRules 首败铁匠关，且尚未使用时，结算后开铁匠。
 */
export function resolveDefeatFlow(progress: PlayerProgressSnapshot, level?: LevelConfig | null): DefeatFlowResult {
  const frostLord =
    !!level?.loseFlow?.openBlacksmith && level.mainlineIndex === 20;
  const levelOffers =
    !!level?.loseFlow?.openBlacksmith &&
    (level.mainlineIndex == null || level.mainlineIndex === progress.mainlineStage);
  const ruleOffers = shouldShowBlacksmithOverlay(progress.mainlineStage, progress.firstDefeatBlacksmithUsed, true);
  const openBlacksmith = frostLord
    ? !progress.frostLordBlacksmithUsed
    : (levelOffers || ruleOffers) && !progress.firstDefeatBlacksmithUsed;
  return {
    mainlineStage: progress.mainlineStage,
    level: progress.level,
    wood: progress.wood,
    ore: progress.ore,
    firstDefeatBlacksmithUsed: progress.firstDefeatBlacksmithUsed,
    openBlacksmith,
    settleTitle: P0_SETTLE.titleLose,
    smithPanel: openBlacksmith ? P0_SMITH.panel : null,
    smithGo: openBlacksmith ? P0_SMITH.go : null,
    smithSkip: openBlacksmith ? P0_SMITH.skip : null,
  };
}

/** 铁匠浮层关闭后只记下“首败赠送已用”，资源与关卡进度不动。 */
export function withSmithOfferConsumed(
  progress: PlayerProgressSnapshot,
  level?: LevelConfig | null,
): PlayerProgressSnapshot {
  if (level?.mainlineIndex === 20) {
    return {
      ...progress,
      frostLordBlacksmithUsed: true,
    };
  }
  return {
    ...progress,
    firstDefeatBlacksmithUsed: true,
  };
}
