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
  board: { rows: number; cols: number };
  teaching?: { soloHeroId?: string; forceSkillOnMove?: number; lessonKey?: string };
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
