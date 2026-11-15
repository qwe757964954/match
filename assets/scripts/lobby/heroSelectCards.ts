import { heroUnlockReason, isHeroUnlocked, maxSelectableHeroes } from '../domain/ProgressRules';
import type { ElementBadge, HeroCardVisual } from '../ui/p0UiMap';
import { heroCardSprite } from '../ui/p0UiMap';
import layout from '../ui/p0Layout.json';
import skillsJson from '../../resources/configs/skills.json';
import { GIFT_HERO_SKILL_SHORT } from './giftHeroCard';
import { levelDeployCount } from './campaignLevels';

export interface HeroSelectSource {
  id: string;
  name: string;
  element: string;
  rarity?: string;
}

export interface HeroSelectCard {
  heroId: string;
  name: string;
  element: string;
  rarity: string;
  locked: boolean;
  lockReason: string | null;
  selected: boolean;
  visual: HeroCardVisual;
  sprite: string;
}

/** 选人页按布局槽位铺满 MVP 8 人，不再把后面的人挤掉。 */
export function buildHeroSelectCards(
  heroes: readonly HeroSelectSource[],
  mainlineStage: number,
  unlockedIds: readonly string[],
): HeroSelectCard[] {
  const slots = layout.heroSelect.cards.length;
  const shown = heroes.slice(0, slots);
  const max = maxSelectableHeroes(mainlineStage);
  let picked = 0;
  return shown.map((hero) => {
    const locked = !isHeroUnlocked(hero.id, mainlineStage, unlockedIds);
    const selected = !locked && picked < max;
    if (selected) {
      picked += 1;
    }
    const visual: HeroCardVisual = locked ? 'locked' : selected ? 'selected' : 'normal';
    return {
      heroId: hero.id,
      name: hero.name,
      element: hero.element,
      rarity: hero.rarity ?? 'N',
      locked,
      lockReason: locked ? heroUnlockReason(hero.id, mainlineStage, unlockedIds) : null,
      selected,
      visual,
      sprite: heroCardSprite(visual),
    };
  });
}

export function elementBadgeFile(element: string): string | null {
  const badges: Record<ElementBadge, string> = {
    fire: 'badge_element_fire.png',
    ice: 'badge_element_ice.png',
    wind: 'badge_element_wind.png',
    light: 'badge_element_light.png',
    dark: 'badge_element_dark.png',
  };
  if (element in badges) {
    return badges[element as ElementBadge];
  }
  return null;
}

export function deploySlotCount(level: { maxDeploy?: number; mainlineIndex?: number } | null): number {
  if (level?.maxDeploy && level.maxDeploy > 0) {
    return level.maxDeploy;
  }
  if ((level?.mainlineIndex ?? 0) >= 8) {
    return 2;
  }
  return levelDeployCount(level ?? null);
}

export function deployLayerSubtitle(stage: number, slots: number): string {
  return `第${stage}关 · 出战 ${slots} 人`;
}

export function isRecommendedHero(
  heroId: string,
  element: string,
  level: { recommendedHeroIds?: readonly string[]; recommendedResonance?: string } | null,
): boolean {
  const ids = level?.recommendedHeroIds;
  if (ids && ids.length > 0) {
    return ids.includes(heroId);
  }
  return !!level?.recommendedResonance && element === level.recommendedResonance;
}

export function recommendedIdsForLevel(
  heroes: readonly HeroSelectSource[],
  level: { recommendedHeroIds?: readonly string[]; recommendedResonance?: string } | null,
): string[] {
  if (level?.recommendedHeroIds && level.recommendedHeroIds.length > 0) {
    return [...level.recommendedHeroIds];
  }
  const resonance = level?.recommendedResonance;
  if (!resonance) {
    return [];
  }
  return heroes.filter((hero) => hero.element === resonance).map((hero) => hero.id);
}

/** 出战弹层展示完整 roster，仅从已解锁英雄中预选推荐位。 */
export function buildDeployPicks(
  heroes: readonly HeroSelectSource[],
  mainlineStage: number,
  unlockedIds: readonly string[],
  maxSlots: number,
  recommendedIds: readonly string[],
): HeroSelectCard[] {
  const unlockedHeroes = heroes.filter((hero) => isHeroUnlocked(hero.id, mainlineStage, unlockedIds));
  const recSet = new Set(recommendedIds);
  const recOrdered = recommendedIds
    .map((id) => unlockedHeroes.find((hero) => hero.id === id))
    .filter((hero): hero is HeroSelectSource => !!hero);
  const rest = unlockedHeroes.filter((hero) => !recSet.has(hero.id));
  const pre = new Set([...recOrdered, ...rest].slice(0, maxSlots).map((hero) => hero.id));
  return heroes.map((hero) => {
    const locked = !isHeroUnlocked(hero.id, mainlineStage, unlockedIds);
    const selected = !locked && pre.has(hero.id);
    const visual: HeroCardVisual = locked ? 'locked' : selected ? 'selected' : 'normal';
    return {
      heroId: hero.id,
      name: hero.name,
      element: hero.element,
      rarity: hero.rarity ?? 'N',
      locked,
      lockReason: locked ? heroUnlockReason(hero.id, mainlineStage, unlockedIds) : null,
      selected,
      visual,
      sprite: heroCardSprite(visual),
    };
  });
}

export function toggleHeroCard(
  cards: readonly HeroSelectCard[],
  heroId: string,
  mainlineStage: number,
  maxSlots = maxSelectableHeroes(mainlineStage),
): HeroSelectCard[] {
  const max = maxSlots;
  const next = cards.map((card) => ({ ...card }));
  const target = next.find((card) => card.heroId === heroId);
  if (!target || target.locked) {
    return stamp(next);
  }
  if (target.selected) {
    target.selected = false;
    return stamp(next);
  }
  const selected = next.filter((card) => card.selected);
  if (selected.length >= max) {
    const oldest = selected[0];
    if (oldest) {
      oldest.selected = false;
    }
  }
  target.selected = true;
  return stamp(next);
}

function stamp(cards: HeroSelectCard[]): HeroSelectCard[] {
  return cards.map((card) => {
    const visual: HeroCardVisual = card.locked ? 'locked' : card.selected ? 'selected' : 'normal';
    return { ...card, visual, sprite: heroCardSprite(visual) };
  });
}

/** 与获得卡短名一致；其余从现有技能名去掉英雄名前缀。 */
export function deploySkillShort(heroId: string): string {
  const name = skillsJson.skills.find((skill) => skill.heroId === heroId)?.name ?? '';
  return GIFT_HERO_SKILL_SHORT[heroId] ?? name.split('·').pop()?.trim() ?? '';
}
