import type { HeroSelectSource } from './heroSelectCards';
import { elementBadgeFile } from './heroSelectCards';
import skillsJson from '../../resources/configs/skills.json';
import { heroAvatarFace } from '../ui/p0UiMap';
import { heroUnlockReason, isHeroUnlocked, ProgressRules } from '../domain/ProgressRules';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { barracksOnlyLockText, isCampBuildingInteractive, shortCampTaskText } from './campFlow';
import type { LevelNodeVisual } from '../ui/p0UiMap';
import { P0_GOAL_ICONS, P0_TAB_ORDER, P0_TABS, heroCardSprite, levelNodeSprite, tabSprite } from '../ui/p0UiMap';
import layout from '../ui/p0Layout.json';
import campSprites from '../ui/campSpriteIndex.json';
import type { LobbyTabId } from './SceneNames';
import { briefingObjectiveText, campaignChapterName, getCampaignLevel, heroResonanceShort, levelDeployCount, listCampaignChapterLevels, listCampaignLevels } from './campaignLevels';
import { visualForLevel } from '../ui/levelNodeVisual';
import type { RunState } from './runRoute';
import { selectLevel } from './runRoute';

/**
 * 冒险章可玩数据：第 1–10 关营地初章，第 11–20 关霜原，复用 10 个节点槽。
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

const CAMP_CAPTION: Record<string, string> = {
  Building_MainHall: '主殿',
  Building_Barracks: '兵营',
  Building_Tavern: '酒馆',
  Building_Blacksmith: '铁匠铺',
  Building_Warehouse: '仓库',
};

/** 营地天空与五栋立牌。文件在 assets/resources/textures/camp/。 */
export const CAMP_SKY_ART = 'bg_camp_sky.jpg';

export const CAMP_BUILDING_ART: Record<string, string> = {
  Building_MainHall: 'bld_main_hall.png',
  Building_Barracks: 'bld_barracks.png',
  Building_Tavern: 'bld_tavern.png',
  Building_Blacksmith: 'bld_blacksmith.png',
  Building_Warehouse: 'bld_warehouse.png',
};

type CampSpriteEntry = { width: number; height: number; foot?: number };

const CAMP_SPRITE_SIZES = campSprites as Record<string, CampSpriteEntry>;

export function campArtSize(file: string): CampSpriteEntry {
  const size = CAMP_SPRITE_SIZES[file];
  if (!size) {
    return { width: 64, height: 64 };
  }
  return { width: size.width, height: size.height };
}

/** 标题贴在立绘不透明区域的脚下，不贴在透明画布底边，避免漂到草地或别的建筑上。 */
export function campCaptionOffset(file: string): number {
  const foot = CAMP_SPRITE_SIZES[file]?.foot;
  if (typeof foot !== 'number') {
    return -40;
  }
  return foot - 16;
}

export interface AdventureNodeView {
  levelId: string;
  mainlineIndex: number;
  name: string;
  nodeName: string;
  visual: LevelNodeVisual;
  sprite: string;
  enterable: boolean;
}


export type BriefingGoalKind = 'flame' | 'ice' | 'clear' | 'boss';

export function briefingCardTitle(mainlineIndex: number): string {
  return `第 ${mainlineIndex} 关`;
}

export function briefingGoalCountText(count: number | null): string {
  return typeof count === 'number' ? `×${count}` : '';
}

export function briefingGoal(level: { objectives?: ReadonlyArray<{ type: string; element?: string; count?: number }> } | null): {
  kind: BriefingGoalKind;
  file: string;
  count: number | null;
} {
  const objective = level?.objectives?.find((item) => item.type === 'defeatBoss' || item.type === 'clearObstacle' || item.type === 'collectElement')
    ?? level?.objectives?.[0];
  if (objective?.type === 'defeatBoss') {
    return { kind: 'boss', file: P0_GOAL_ICONS.boss, count: null };
  }
  if (objective?.type === 'clearObstacle') {
    return { kind: 'clear', file: P0_GOAL_ICONS.clear, count: objective.count ?? null };
  }
  if (objective?.type === 'collectElement' && objective.element === 'ice') {
    return { kind: 'ice', file: P0_GOAL_ICONS.ice, count: objective.count ?? null };
  }
  return {
    kind: 'flame',
    file: P0_GOAL_ICONS.flame,
    count: objective?.type === 'collectElement' ? (objective.count ?? null) : null,
  };
}

export interface LevelBriefingView {
  levelId: string;
  name: string;
  title: string;
  mainlineIndex: number;
  objective: string;
  goalKind: BriefingGoalKind;
  goalFile: string;
  goalCount: number | null;
  moves: number;
  deployCount: number;
}

export type CampBuildingAction =
  | { type: 'toast'; text: string }
  | { type: 'openBarracksBrief'; milestone: 1 | 2 }
  | { type: 'openHeroTab' }
  | { type: 'openBlacksmith' }
  | { type: 'openWarehouse' }
  | { type: 'openPalace' };

export const BARRACKS_VISIT_TOAST = '先升兵营';

export const CLOSED_BUILDING_PREVIEW: Record<string, string> = {
  Building_Tavern: '未开放：委托与招募',
};

export interface CampBuildingView {
  nodeName: string;
  caption: string;
  sprite: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  locked: boolean;
  lockText: string | null;
  upgradeText: string | null;
}

export interface HeroRosterRow {
  heroId: string;
  name: string;
  rarity: string;
  nodeName: string;
  locked: boolean;
  lockReason: string | null;
  sprite: string;
  badge: string | null;
  /** 锁卡显示英雄名加一行解锁条件，与选人页对齐。 */
  caption: string;
  face: string;
}

export type HeroTabClick = { type: 'openDetail'; heroId: string } | { type: 'locked' };

export interface HeroDetailView {
  heroId: string;
  name: string;
  art: string;
  skillLine: string;
  rarity: string;
  resonance: string;
}

export interface TabBarItem {
  id: LobbyTabId;
  nodeName: string;
  sprite: string;
  caption: string;
}

export function chapterPadCaption(mainlineStage = 1): string {
  return campaignChapterName(mainlineStage);
}

export function buildAdventureNodes(progressStage: number): AdventureNodeView[] {
  return listCampaignChapterLevels(progressStage).map((level) => {
    const visual = visualForLevel({
      mainlineIndex: level.mainlineIndex,
      progressStage,
      hasBossObjective: level.kind === 'boss',
    });
    return {
      levelId: level.id,
      mainlineIndex: level.mainlineIndex,
      name: level.name,
      nodeName: `LevelNode_${level.id}`,
      visual,
      sprite: levelNodeSprite(visual),
      enterable: visual !== 'locked',
    };
  });
}

/** 锁关提示：通过上一关解锁。 */
export function lockedStageUnlockToast(mainlineIndex: number): string | null {
  const need = mainlineIndex - 1;
  if (need < 1) {
    return null;
  }
  return `通过第 ${need} 关解锁`;
}

/** 点节点被挡时的提示；可进则 null。强制访营优先生效。 */
export function adventureNodeBlockedToast(state: RunState, levelId: string): string | null {
  if (state.progress.pendingBarracksOnly) {
    return BARRACKS_VISIT_TOAST;
  }
  if (state.progress.pendingShortCamp) {
    return shortCampTaskText(state.progress.pendingShortCamp);
  }
  const view = buildAdventureNodes(state.progress.mainlineStage).find((node) => node.levelId === levelId);
  if (!view || view.enterable) {
    return null;
  }
  return lockedStageUnlockToast(view.mainlineIndex);
}

/** 强制访营期间离开营地 Tab 则挡回营地。 */
export function resolveLobbyTab(
  pendingBarracksOnly: boolean,
  tab: LobbyTabId,
  pendingShortCamp: PlayerProgressSnapshot['pendingShortCamp'] = null,
): { tab: LobbyTabId; toast: string | null } {
  if (pendingBarracksOnly && tab !== 'camp') {
    return { tab: 'camp', toast: BARRACKS_VISIT_TOAST };
  }
  if (pendingShortCamp && tab !== 'camp') {
    return { tab: 'camp', toast: shortCampTaskText(pendingShortCamp) };
  }
  return { tab, toast: null };
}

/** 点节点：强制访营或锁关留在大厅；当前 / 已通 / 当前 Boss 带上关卡 id 进选将。 */
export function openAdventureNode(state: RunState, levelId: string): RunState {
  if (adventureNodeBlockedToast(state, levelId)) {
    return state;
  }
  const view = buildAdventureNodes(state.progress.mainlineStage).find((node) => node.levelId === levelId);
  if (!view?.enterable) {
    return state;
  }
  return selectLevel(state, levelId);
}

export function levelBriefingView(levelId: string): LevelBriefingView | null {
  const level = getCampaignLevel(levelId);
  if (!level) {
    return null;
  }
  const goal = briefingGoal(level);
  return {
    levelId: level.id,
    name: level.name,
    title: briefingCardTitle(level.mainlineIndex),
    mainlineIndex: level.mainlineIndex,
    objective: briefingObjectiveText(level),
    goalKind: goal.kind,
    goalFile: goal.file,
    goalCount: goal.count,
    moves: level.moveLimit,
    deployCount: levelDeployCount(level),
  };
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

/** 主殿下的升级消耗。和顶栏库存相同的数字不当作报价，避免对不上。 */
export function upgradeNeedLine(
  cost: { wood: number; ore: number } | null,
  stock: { wood: number; ore: number },
): string | null {
  if (!cost) {
    return null;
  }
  if (cost.wood === stock.wood && cost.ore === stock.ore) {
    return null;
  }
  return `升级需 木材 ${cost.wood} · 矿石 ${cost.ore}`;
}

/** 通关第 10 关后（mainlineStage > 10）才从营地打开铁匠。 */
export function blacksmithLockText(mainlineStage: number): string | null {
  if (mainlineStage > ProgressRules.firstDefeatBlacksmithStage) {
    return null;
  }
  return '通关第10关解锁';
}

export function resolveCampBuildingClick(
  nodeName: string,
  progress: Pick<
    PlayerProgressSnapshot,
    'pendingBarracksOnly' | 'barracksTutorialDone' | 'mainlineStage' | 'pendingShortCamp' | 'pendingBarracksLevelUp' | 'warehouseLit' | 'palaceLevel'
  >,
): CampBuildingAction {
  if (progress.pendingBarracksOnly) {
    if (nodeName === 'Building_Barracks') {
      return { type: 'openBarracksBrief', milestone: 1 };
    }
    return { type: 'toast', text: BARRACKS_VISIT_TOAST };
  }
  if (progress.pendingShortCamp === 'warehouse') {
    if (nodeName === 'Building_Barracks') {
      return { type: 'openBarracksBrief', milestone: 2 };
    }
    if (nodeName === 'Building_Warehouse') {
      return { type: 'openWarehouse' };
    }
    return { type: 'toast', text: shortCampTaskText(progress.pendingShortCamp) };
  }
  if (progress.pendingShortCamp === 'palace') {
    if (nodeName === 'Building_MainHall') {
      return { type: 'openPalace' };
    }
    if (nodeName === 'Building_Warehouse') {
      return { type: 'openWarehouse' };
    }
    return { type: 'toast', text: shortCampTaskText(progress.pendingShortCamp) };
  }
  if (nodeName === 'Building_Barracks') {
    if (progress.pendingBarracksLevelUp) {
      return { type: 'openBarracksBrief', milestone: 2 };
    }
    return { type: 'openHeroTab' };
  }
  if (nodeName === 'Building_Blacksmith') {
    const lock = blacksmithLockText(progress.mainlineStage);
    if (lock) {
      return { type: 'toast', text: lock };
    }
    return { type: 'openBlacksmith' };
  }
  if (nodeName === 'Building_Warehouse') {
    if (!progress.warehouseLit) {
      return { type: 'toast', text: '未开放' };
    }
    return { type: 'openWarehouse' };
  }
  if (nodeName === 'Building_MainHall') {
    if ((progress.palaceLevel ?? 0) < 1) {
      return { type: 'toast', text: '未开放' };
    }
    return { type: 'openPalace' };
  }
  const preview = CLOSED_BUILDING_PREVIEW[nodeName];
  if (preview) {
    return { type: 'toast', text: preview };
  }
  return { type: 'toast', text: '未开放' };
}

export function warehouseLightView(progress: PlayerProgressSnapshot): { title: string; lines: string[] } {
  return {
    title: '仓库',
    lines: [
      `木材 ${progress.wood}`,
      `矿石 ${progress.ore}`,
      `符文 ${progress.rune ?? 0}`,
      '每日材料本（未开放）',
    ],
  };
}

export function palaceLightView(progress: PlayerProgressSnapshot): { title: string; lines: string[] } {
  return {
    title: '主殿',
    lines: [
      `营地等级 ${progress.level}`,
      `主殿等级 ${progress.palaceLevel ?? 0}`,
      '战力上限随营地等级提升',
      `符文 ${progress.rune ?? 0}`,
    ],
  };
}

export function buildCampBuildings(
  mainlineStage = 1,
  progress: Pick<PlayerProgressSnapshot, 'pendingBarracksOnly' | 'pendingShortCamp' | 'pendingBarracksLevelUp' | 'warehouseLit' | 'palaceLevel'> | null = null,
): CampBuildingView[] {
  const colors = layout.buildingColors as Record<string, string>;
  const snapshot = {
    pendingBarracksOnly: !!progress?.pendingBarracksOnly,
    pendingShortCamp: progress?.pendingShortCamp ?? null,
    pendingBarracksLevelUp: !!progress?.pendingBarracksLevelUp,
    warehouseLit: !!progress?.warehouseLit,
    palaceLevel: progress?.palaceLevel ?? 0,
  } as PlayerProgressSnapshot;
  return (layout.buildings as [string, number, number][]).map(([nodeName, x, y]) => {
    const barracksLock = barracksOnlyLockText(nodeName, snapshot);
    const smithLock = nodeName === 'Building_Blacksmith' ? blacksmithLockText(mainlineStage) : null;
    const warehouseLock = nodeName === 'Building_Warehouse' && !snapshot.warehouseLit && snapshot.pendingShortCamp !== 'warehouse' && snapshot.pendingShortCamp !== 'palace'
      ? '未开放'
      : null;
    const palaceLock = nodeName === 'Building_MainHall' && (snapshot.palaceLevel ?? 0) < 1 && snapshot.pendingShortCamp !== 'palace'
      ? '未开放'
      : null;
    const lockText = barracksLock ?? smithLock ?? warehouseLock ?? palaceLock;
    const sprite = CAMP_BUILDING_ART[nodeName] ?? 'bld_main_hall.png';
    const size = campArtSize(sprite);
    const interactive = isCampBuildingInteractive(nodeName, snapshot);
    return {
      nodeName,
      x,
      y,
      width: size.width,
      height: size.height,
      sprite,
      caption: CAMP_CAPTION[nodeName] ?? nodeName,
      color: colors[nodeName] ?? CHAPTER_PAD.color,
      locked: lockText !== null || !interactive,
      lockText,
      upgradeText: nodeName === 'Building_Barracks' && (snapshot.pendingBarracksOnly || snapshot.pendingBarracksLevelUp) ? '升 1 级' : null,
    };
  });
}

export function buildHeroRoster(
  heroes: readonly HeroSelectSource[],
  mainlineStage: number,
  unlockedIds: readonly string[],
): HeroRosterRow[] {
  return heroes.slice(0, layout.heroRoster.slots.length).map((hero) => {
    const locked = !isHeroUnlocked(hero.id, mainlineStage, [...unlockedIds]);
    const lockReason = locked ? heroUnlockReason(hero.id, mainlineStage, [...unlockedIds]) : null;
    return {
      heroId: hero.id,
      name: hero.name,
      rarity: hero.rarity ?? 'N',
      nodeName: `HeroRow_${hero.id}`,
      locked,
      lockReason,
      sprite: heroCardSprite(locked ? 'locked' : 'normal'),
      badge: elementBadgeFile(hero.element),
      caption: locked ? `${hero.name}\n${lockReason ?? '未解锁'}` : hero.name,
      face: heroAvatarFace(hero.id),
    };
  });
}

export function resolveHeroTabClick(row: Pick<HeroRosterRow, 'heroId' | 'locked'>): HeroTabClick {
  if (row.locked) {
    return { type: 'locked' };
  }
  return { type: 'openDetail', heroId: row.heroId };
}

export function heroDetailView(
  heroId: string,
  heroes: readonly (HeroSelectSource & { skillId?: string; resonanceElement?: string })[] = [],
): HeroDetailView | null {
  const hero = heroes.find((item) => item.id === heroId);
  if (!hero) {
    return null;
  }
  const skill = skillsJson.skills.find((item) => item.id === hero.skillId || item.heroId === heroId);
  return {
    heroId,
    name: hero.name,
    art: heroAvatarFace(heroId),
    skillLine: skill?.name ?? hero.name,
    rarity: hero.rarity ?? 'N',
    resonance: heroResonanceShort({ name: hero.name, element: hero.resonanceElement ?? hero.element }),
  };
}
