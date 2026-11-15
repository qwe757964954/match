import heroesJson from '../../resources/configs/heroes.json';

/** 关卡解锁与编队规则（写死，M0） */
export const ProgressRules = {
  /** 第 3 关后开放兵营升 1 */
  barracksUpgradeAfterStage: 3,
  /** 第 5 关赠送霜铃，仍单人 */
  giftShuanglingStage: 5,
  /** 第 8 关起可选 2 人 */
  dualHeroFromStage: 8,
  /** 第 10 关首败免费铁匠 */
  firstDefeatBlacksmithStage: 10,
  /** 约 25–30 关影刃锁态展示 */
  shadowBladeLockUntilStage: 25,
} as const;

interface UnlockSpec {
  type?: string;
  stage?: number;
  reason?: string;
}

function unlockOf(heroId: string): UnlockSpec {
  const hero = heroesJson.heroes.find((item) => item.id === heroId);
  return (hero?.unlock ?? { type: 'default' }) as UnlockSpec;
}

export function maxSelectableHeroes(mainlineStage: number): number {
  return mainlineStage >= ProgressRules.dualHeroFromStage ? 2 : 1;
}

/**
 * 关 1–4 只有默认英雄（烬蕊）可选。
 * 霜铃第 5 关赠送。影刃满 25 关。其余要进 unlockedIds（主线 / 酒馆）才亮。
 */
export function isHeroUnlocked(heroId: string, mainlineStage: number, unlockedIds: readonly string[]): boolean {
  const unlock = unlockOf(heroId);
  if (unlock.type === 'stage') {
    return mainlineStage >= (unlock.stage ?? Number.POSITIVE_INFINITY);
  }
  if (unlock.type === 'stageGift') {
    return mainlineStage >= (unlock.stage ?? Number.POSITIVE_INFINITY) || unlockedIds.includes(heroId);
  }
  if (unlock.type === 'locked') {
    return unlockedIds.includes(heroId);
  }
  return true;
}

/** 未解锁时给选人卡 / 铁匠的原因。已解锁返回 null。 */
export function heroUnlockReason(
  heroId: string,
  mainlineStage: number,
  unlockedIds: readonly string[],
): string | null {
  if (isHeroUnlocked(heroId, mainlineStage, unlockedIds)) {
    return null;
  }
  const unlock = unlockOf(heroId);
  if ((unlock.type === 'stage' || unlock.type === 'stageGift') && typeof unlock.stage === 'number') {
    return `通关第${unlock.stage}关`;
  }
  return '未解锁';
}

export function shouldShowBlacksmithOverlay(mainlineStage: number, firstDefeatUsed: boolean, battleLost: boolean): boolean {
  if (battleLost && mainlineStage >= ProgressRules.firstDefeatBlacksmithStage && !firstDefeatUsed) {
    return true;
  }
  return false;
}
