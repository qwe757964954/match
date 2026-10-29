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

export function maxSelectableHeroes(mainlineStage: number): number {
  return mainlineStage >= ProgressRules.dualHeroFromStage ? 2 : 1;
}

export function isHeroUnlocked(heroId: string, mainlineStage: number, unlockedIds: string[]): boolean {
  if (heroId === 'yingren_blade') {
    return mainlineStage >= ProgressRules.shadowBladeLockUntilStage;
  }
  return unlockedIds.includes(heroId);
}

export function shouldShowBlacksmithOverlay(mainlineStage: number, firstDefeatUsed: boolean, battleLost: boolean): boolean {
  if (battleLost && mainlineStage >= ProgressRules.firstDefeatBlacksmithStage && !firstDefeatUsed) {
    return true;
  }
  return false;
}
