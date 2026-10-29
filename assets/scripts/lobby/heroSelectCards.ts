import { isHeroUnlocked, maxSelectableHeroes } from '../domain/ProgressRules';
import type { ElementBadge, HeroCardVisual } from '../ui/p0UiMap';
import { heroCardSprite } from '../ui/p0UiMap';

export interface HeroSelectSource {
  id: string;
  name: string;
  element: string;
}

export interface HeroSelectCard {
  heroId: string;
  name: string;
  element: string;
  locked: boolean;
  selected: boolean;
  visual: HeroCardVisual;
  sprite: string;
}

const CARD_SLOTS = 6;

/** 3×2。锁定的影刃若不在前 6 名，占最后一格，以便锁态卡能挂上。 */
export function buildHeroSelectCards(
  heroes: readonly HeroSelectSource[],
  mainlineStage: number,
  unlockedIds: readonly string[],
): HeroSelectCard[] {
  let shown = heroes.slice(0, CARD_SLOTS);
  const blade = heroes.find((hero) => hero.id === 'yingren_blade');
  if (blade && !shown.some((hero) => hero.id === blade.id)) {
    shown = [...shown.slice(0, CARD_SLOTS - 1), blade];
  }
  const max = maxSelectableHeroes(mainlineStage);
  let picked = 0;
  return shown.map((hero) => {
    const locked = !isHeroUnlocked(hero.id, mainlineStage, [...unlockedIds]);
    const selected = !locked && picked < max;
    if (selected) {
      picked += 1;
    }
    const visual: HeroCardVisual = locked ? 'locked' : selected ? 'selected' : 'normal';
    return {
      heroId: hero.id,
      name: hero.name,
      element: hero.element,
      locked,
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

export function toggleHeroCard(
  cards: readonly HeroSelectCard[],
  heroId: string,
  mainlineStage: number,
): HeroSelectCard[] {
  const max = maxSelectableHeroes(mainlineStage);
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
