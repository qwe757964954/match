import { GIFT_HERO_SKILL_SHORT } from '../lobby/giftHeroCard';
import heroesJson from '../../resources/configs/heroes.json';
import skillsJson from '../../resources/configs/skills.json';
import type { ResonanceElement } from '../domain/LevelTypes';

export type SkillAction =
  | { type: 'clearElement'; element: ResonanceElement; count: number }
  | { type: 'directDamage'; percentHp: number }
  | { type: 'breakObstacle'; obstacle: 'ice' }
  | { type: 'none' };

const ELEMENTS: readonly ResonanceElement[] = ['fire', 'ice', 'wind', 'light', 'dark'];

function isElement(value: unknown): value is ResonanceElement {
  return typeof value === 'string' && ELEMENTS.includes(value as ResonanceElement);
}

export function skillActionForHero(heroId: string): SkillAction {
  const hero = heroesJson.heroes.find((item) => item.id === heroId);
  if (!hero) {
    return { type: 'none' };
  }
  const skill = skillsJson.skills.find((item) => item.id === hero.skillId);
  if (!skill) {
    return { type: 'none' };
  }
  const params = skill.params as Record<string, unknown>;
  if (skill.effectType === 'clearElement' && isElement(params.element)) {
    const count = typeof params.count === 'number' ? params.count : 0;
    return { type: 'clearElement', element: params.element, count };
  }
  if (skill.effectType === 'directDamage' && typeof params.percentHp === 'number') {
    return { type: 'directDamage', percentHp: params.percentHp };
  }
  if (skill.effectType === 'breakObstacle' && params.obstacle === 'ice') {
    return { type: 'breakObstacle', obstacle: 'ice' };
  }
  return { type: 'none' };
}

/** 约 8～12 次共鸣消除满槽。优先读英雄 maxRage；否则按稀有度。 */
export function rageMaxForRarity(rarity: string): number {
  if (rarity === 'SR') {
    return 12;
  }
  if (rarity === 'R') {
    return 10;
  }
  return 8;
}

export function rageMaxForHero(heroId: string, rarity: string): number {
  const hero = heroesJson.heroes.find((item) => item.id === heroId) as
    | { maxRage?: number }
    | undefined;
  if (hero && typeof hero.maxRage === 'number' && hero.maxRage > 0) {
    return hero.maxRage;
  }
  return rageMaxForRarity(rarity);
}

export interface HeroBattleSpec {
  heroId: string;
  name: string;
  element: ResonanceElement;
  rarity: string;
  skillName: string;
  skill: SkillAction;
}

export function heroBattleSpec(heroId: string): HeroBattleSpec | null {
  const hero = heroesJson.heroes.find((item) => item.id === heroId);
  if (!hero || !isElement(hero.element)) {
    return null;
  }
  const skill = skillsJson.skills.find((item) => item.id === hero.skillId);
  const raw = skill?.name ?? '技能';
  const parts = raw.split('·').map((part) => part.trim());
  const skillName = parts.length >= 2 ? (parts[1] ?? raw) : raw;
  return {
    heroId: hero.id,
    name: hero.name,
    element: hero.element,
    rarity: hero.rarity,
    skillName,
    skill: skillActionForHero(heroId),
  };
}

export function skillButtonText(heroName: string, skillName: string): string {
  return `${heroName}技能 · ${skillName}`;
}

export function elementsForHeroes(heroIds: readonly string[]): ResonanceElement[] {
  const elements: ResonanceElement[] = [];
  heroIds.forEach((heroId) => {
    const hero = heroesJson.heroes.find((item) => item.id === heroId);
    if (hero && isElement(hero.element)) {
      elements.push(hero.element);
    }
  });
  return elements;
}

/** HUD 锁定短名；其余英雄沿用技能表。 */
export function skillShortName(heroId: string): string {
  const locked: Record<string, string> = {
    ...GIFT_HERO_SKILL_SHORT,
    langge: '羽落聚阵', yaoguang: '圣光爆破', yingren_blade: '暗影置换',
  };
  return locked[heroId] ?? heroBattleSpec(heroId)?.skillName ?? '';
}
