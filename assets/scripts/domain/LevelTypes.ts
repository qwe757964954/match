import type { TileElement } from '../battle/board/BoardTypes';

export type ResonanceElement = 'fire' | 'ice' | 'wind' | 'light' | 'dark';

export interface LevelObjective {
  type: 'defeatBoss' | 'collectElement' | 'tutorialRage';
  bossId?: string;
  bossHp?: number;
  bossHpPercentStart?: number;
  element?: ResonanceElement;
  count?: number;
  description?: string;
}

export interface LevelObstacles {
  icePercent?: number;
  chainCount?: number;
  boxCount?: number;
  portalCount?: number;
  noStack?: boolean;
}

export interface LevelLoseFlow {
  openBlacksmith?: boolean;
  preserveProgress?: boolean;
}

export interface LevelConfig {
  id: string;
  name: string;
  mainlineIndex: number;
  moveLimit: number;
  recommendedResonance: ResonanceElement;
  obstacleBias?: 'none' | 'ice' | 'fire' | 'wind' | 'chain' | 'box' | 'portal' | 'mixed';
  obstacles?: LevelObstacles;
  board: { rows: number; cols: number };
  teaching?: {
    soloHeroId?: string;
    forceSkillOnMove?: number;
    lessonKey?: string;
    /** 关 8：进局后点头像切换当前技能。 */
    teachAvatarSwitch?: boolean;
  };
  objectives: LevelObjective[];
  loseFlow?: LevelLoseFlow;
  maxDeploy?: number;
  defaultHeroId?: string;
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
