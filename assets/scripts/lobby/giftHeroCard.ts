import heroesJson from '../../resources/configs/heroes.json';
import type { LevelConfig } from '../domain/LevelTypes';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { heroArtKey, P0_BUST, P0_SKILL_ICONS, heroAvatarFace } from '../ui/p0UiMap';

/** 获得卡技能短名（产品锁定，不改技能表里的战斗名）。 */
export const GIFT_HERO_SKILL_SHORT: Record<string, string> = {
  shuangling: '霜雾',
  fengxing: '换色风暴',
  shuangyu: '冰封一列',
};

export interface GiftHeroView {
  heroId: string;
  name: string;
  bust: string;
  skillIcon: string;
  skillShort: string;
}

/** 首次通关且尚未拥有该赠英雄时出卡；已获得过不再出。 */
export function giftHeroOnWin(
  progress: PlayerProgressSnapshot,
  level: LevelConfig | null | undefined,
): string | null {
  const giftId = level?.teaching?.giftHeroId;
  if (!giftId) {
    return null;
  }
  if (progress.unlockedHeroIds.includes(giftId)) {
    return null;
  }
  return giftId;
}

export function giftHeroView(heroId: string): GiftHeroView | null {
  const hero = heroesJson.heroes.find((item) => item.id === heroId);
  if (!hero) {
    return null;
  }
  const key = heroArtKey(heroId);
  return {
    heroId,
    name: hero.name,
    bust: P0_BUST[key] ?? heroAvatarFace(heroId),
    skillIcon: P0_SKILL_ICONS[key] ?? P0_SKILL_ICONS[heroId] ?? '',
    skillShort: GIFT_HERO_SKILL_SHORT[heroId] ?? GIFT_HERO_SKILL_SHORT[key] ?? '',
  };
}

/** 技能图标在左、短名在右，整行相对中心点居中。 */
export function giftSkillRowLayout(short: string, fontSize = 22, icon = 40, gap = 8): {
  iconX: number;
  labelX: number;
  textWidth: number;
  total: number;
} {
  const textWidth = short.length * fontSize;
  const total = icon + gap + textWidth;
  return {
    iconX: -total / 2 + icon / 2,
    labelX: -total / 2 + icon + gap + textWidth / 2,
    textWidth,
    total,
  };
}
