import heroesJson from '../../configs/heroes.json';
import skillsJson from '../../configs/skills.json';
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
