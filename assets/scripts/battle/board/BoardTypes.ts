/** 五系消消块（与 UI tokens 元素色对应） */
export enum TileElement {
  Fire = 0,
  Wind = 1,
  Dark = 2,
  Ice = 3,
  Light = 4,
}

export const TILE_ELEMENT_COUNT = 5;

export type GemSpecial = 'bomb' | 'line_h' | 'line_v';

export type ObstacleKind = 'box' | 'chain' | 'ice';

export interface BoardCell {
  /** null 表示空格（可下落/补子）；障碍格 blocked=true 且 element 可为 null */
  element: TileElement | null;
  blocked?: boolean;
  special?: GemSpecial | null;
  obstacle?: ObstacleKind | null;
  /** 冰层 2 为完整冰，1 为裂冰；箱子和锁链为 1 */
  obstacleHp?: number;
}

export interface GridPos {
  row: number;
  col: number;
}

export interface MatchGroup {
  cells: GridPos[];
  element: TileElement;
}

export interface SwapResult {
  ok: boolean;
  reason?: 'not_adjacent' | 'no_match' | 'blocked' | 'empty_cell';
  matches?: MatchGroup[];
  board?: BoardCell[][];
  removed?: TileElement[];
}

export interface CascadeStep {
  cleared: GridPos[];
  fell: Array<{ from: GridPos; to: GridPos }>;
  spawned: GridPos[];
  removed?: TileElement[];
}
