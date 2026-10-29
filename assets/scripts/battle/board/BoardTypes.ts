/** 五系消消块（与 UI tokens 元素色对应） */
export enum TileElement {
  Fire = 0,
  Wind = 1,
  Dark = 2,
  Ice = 3,
  Light = 4,
}

export const TILE_ELEMENT_COUNT = 5;

export interface BoardCell {
  /** null 表示空格（可下落/补子）；障碍格 blocked=true 且 element 可为 null */
  element: TileElement | null;
  blocked?: boolean;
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
}

export interface CascadeStep {
  cleared: GridPos[];
  fell: Array<{ from: GridPos; to: GridPos }>;
  spawned: GridPos[];
}
