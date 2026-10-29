import type { HeroSelectSource } from './heroSelectCards';
import { elementBadgeFile } from './heroSelectCards';
import { isHeroUnlocked } from '../domain/ProgressRules';
import type { LevelNodeVisual } from '../ui/p0UiMap';
import { P0_TAB_ORDER, P0_TABS, heroCardSprite, levelNodeSprite, tabSprite } from '../ui/p0UiMap';
import layout from '../ui/p0Layout.json';
import type { LobbyTabId } from './SceneNames';
import { campaignChapterName, listCampaignLevels } from './campaignLevels';
import { visualForLevel } from '../ui/levelNodeVisual';
import type { RunState } from './runRoute';
import { selectLevel } from './runRoute';

/**
 * 冒险章可玩数据：节点读 main_01–main_10，章底是章 1 营地地图。
 * Boss 皮只跟关卡索引 kind。main_01 的训练木人仍算当前关，不画 Boss 节点。
 */
export const ADVENTURE_CHAPTER_BG = 'bg_adventure_ch1.jpg';

export const CHAPTER_PAD = {
  nodeName: 'ChapterPad',
  color: layout.chapterPad.color,
  width: layout.chapterPad.size[0],
  height: layout.chapterPad.size[1],
  x: layout.chapterPad.pos[0],
  y: layout.chapterPad.pos[1],
  caption: campaignChapterName(),
  artFile: ADVENTURE_CHAPTER_BG,
};

export const CAMP_DEPLOY = {
  nodeName: 'Btn_Deploy',
  caption: layout.campDeploy.caption,
  color: layout.campDeploy.color,
  width: layout.campDeploy.size[0],
  height: layout.campDeploy.size[1],
  x: layout.campDeploy.pos[0],
  y: layout.campDeploy.pos[1],
};

export const HERO_ROSTER_HINT = '卡壳占位，立绘下批替换';

const CAMP_CAPTION: Record<string, string> = {
  Building_MainHall: '主殿',
  Building_Barracks: '兵营',
  Building_Tavern: '酒馆',
  Building_Blacksmith: '铁匠铺',
  Building_Warehouse: '仓库',
};

export interface AdventureNodeView {
  levelId: string;
  mainlineIndex: number;
  nodeName: string;
  visual: LevelNodeVisual;
  sprite: string;
  enterable: boolean;
}

export interface CampBuildingView {
  nodeName: string;
  caption: string;
  color: string;
  x: number;
  y: number;
}

export interface HeroRosterRow {
  heroId: string;
  name: string;
  nodeName: string;
  locked: boolean;
  sprite: string;
  badge: string | null;
  caption: string;
}

export interface TabBarItem {
  id: LobbyTabId;
  nodeName: string;
  sprite: string;
  caption: string;
}

export function buildAdventureNodes(progressStage: number): AdventureNodeView[] {
  return listCampaignLevels().map((level) => {
    const visual = visualForLevel({
      mainlineIndex: level.mainlineIndex,
      progressStage,
      hasBossObjective: level.kind === 'boss',
    });
    return {
      levelId: level.id,
      mainlineIndex: level.mainlineIndex,
      nodeName: `LevelNode_${level.id}`,
      visual,
      sprite: levelNodeSprite(visual),
      enterable: visual !== 'locked',
    };
  });
}

/** 点节点：锁关留在大厅；当前 / 已通 / 当前 Boss 带上关卡 id 进选将。 */
export function openAdventureNode(state: RunState, levelId: string): RunState {
  const view = buildAdventureNodes(state.progress.mainlineStage).find((node) => node.levelId === levelId);
  if (!view?.enterable) {
    return state;
  }
  return selectLevel(state, levelId);
}

export function deployTargetLevelId(mainlineStage: number): string | null {
  return listCampaignLevels().find((level) => level.mainlineIndex === mainlineStage)?.id ?? null;
}

export function panelActive(tab: LobbyTabId): Record<LobbyTabId, boolean> {
  return {
    adventure: tab === 'adventure',
    camp: tab === 'camp',
    hero: tab === 'hero',
  };
}

export function tabBarItems(active: LobbyTabId): TabBarItem[] {
  return P0_TAB_ORDER.map((id) => ({
    id,
    nodeName: `Tab_${id}`,
    sprite: tabSprite(id, active),
    caption: P0_TABS[id].caption,
  }));
}

export function buildCampBuildings(): CampBuildingView[] {
  const colors = layout.buildingColors as Record<string, string>;
  return (layout.buildings as [string, number, number][]).map(([nodeName, x, y]) => ({
    nodeName,
    x,
    y,
    caption: CAMP_CAPTION[nodeName] ?? nodeName,
    color: colors[nodeName] ?? CHAPTER_PAD.color,
  }));
}

export function buildHeroRoster(
  heroes: readonly HeroSelectSource[],
  mainlineStage: number,
  unlockedIds: readonly string[],
): HeroRosterRow[] {
  return heroes.slice(0, layout.heroRoster.slots.length).map((hero) => {
    const locked = !isHeroUnlocked(hero.id, mainlineStage, [...unlockedIds]);
    return {
      heroId: hero.id,
      name: hero.name,
      nodeName: `HeroRow_${hero.id}`,
      locked,
      sprite: heroCardSprite(locked ? 'locked' : 'normal'),
      badge: elementBadgeFile(hero.element),
      caption: locked ? `${hero.name}\n未解锁` : hero.name,
    };
  });
}
