import { heroUnlockReason, isHeroUnlocked, maxSelectableHeroes } from '../domain/ProgressRules';
import type { ElementBadge, HeroCardVisual } from '../ui/p0UiMap';
import { heroCardSprite } from '../ui/p0UiMap';
import layout from '../ui/p0Layout.json';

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
