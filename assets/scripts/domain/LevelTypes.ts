import type { TileElement } from '../battle/board/BoardTypes';

export type ResonanceElement = 'fire' | 'ice' | 'wind' | 'light' | 'dark';

export interface LevelObjective {
  type: 'defeatBoss' | 'collectElement' | 'tutorialRage' | 'clearObstacle';
  bossId?: string;
  bossHp?: number;
  bossHpPercentStart?: number;
  element?: ResonanceElement;
  count?: number;
  /** 对局目标条上的短标题。缺省时从 description 取「击败…」前半句。 */
  label?: string;
  description?: string;
}

export interface LevelObstacles {
  icePercent?: number;
  /** 单层冰格数（hp 1）。有计数时不再按 icePercent 铺。 */
  iceCount?: number;
  /** 双层冰格数（hp 2，邻消两次）。 */
  iceDoubleCount?: number;
  chainCount?: number;
  boxCount?: number;
  /** 双层盒格数（hp 2）。从 boxCount 里划出，其余仍为 hp 1。 */
  boxDoubleCount?: number;
  portalCount?: number;
  noStack?: boolean;
}

export interface LevelLoseFlow {
  openBlacksmith?: boolean;
  preserveProgress?: boolean;
}

export interface LevelPostClear {
  /** 通关后强制进营地引导。 */
  forceCamp?: 'barracksOnly' | 'shortReturnWarehouse' | 'shortReturnPalace';
  /** 结算/叙事短文案。 */
  narrative?: string;
}

export interface LevelConfig {
  id: string;
  name: string;
  mainlineIndex: number;
  moveLimit: number;
  recommendedResonance: ResonanceElement;
  recommendedHeroIds?: string[];
  obstacleBias?: 'none' | 'ice' | 'fire' | 'wind' | 'chain' | 'box' | 'portal' | 'mixed';
  obstacles?: LevelObstacles;
  board: { rows: number; cols: number };
  teaching?: {
    soloHeroId?: string;
    forceSkillOnMove?: number;
    lessonKey?: string;
    /** 关 8：进局后点头像切换当前技能。 */
    teachAvatarSwitch?: boolean;
    giftHeroId?: string;
  };
  objectives: LevelObjective[];
  loseFlow?: LevelLoseFlow;
  postClear?: LevelPostClear;
  maxDeploy?: number;
  defaultHeroId?: string;
  deployHeroIds?: string[];
}

/** 元素名 → Board TileElement */
export function resonanceToTile(element: ResonanceElement): TileElement {
  const map: Record<ResonanceElement, TileElement> = {
    fire: 0,
    wind: 1,
    dark: 2,
    ice: 3,
    light: 4,
  };
  return map[element];
}
