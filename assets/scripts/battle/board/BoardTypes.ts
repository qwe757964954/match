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

export type ObstacleKind = 'box' | 'chain' | 'ice' | 'portal';

/** 传送门成对的两端：a 暖金，b 青绿 */
export type PortalSide = 'a' | 'b';

export interface BoardCell {
  /** null 表示空格（可下落/补子）；障碍格 blocked=true 且 element 可为 null */
  element: TileElement | null;
  blocked?: boolean;
  special?: GemSpecial | null;
  obstacle?: ObstacleKind | null;
  /** 冰层 2 为完整冰，1 为裂冰；箱子和锁链为 1 */
  obstacleHp?: number;
  /** 传送门在一对里的一端 */
  portalSide?: PortalSide | null;
  /** 同一对传送门共用的序号，从 0 起 */
  portalPair?: number;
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
  /** 交换后、首次消除前的盘面（表现层弹动用） */
  boardAfterSwap?: BoardCell[][];
  /** 分步连锁；主路径播弹动/飘分/SFX */
  steps?: CascadeStep[];
  removed?: TileElement[];
}

export interface CascadeStep {
  cleared: GridPos[];
  fell: Array<{ from: GridPos; to: GridPos }>;
  spawned: GridPos[];
  removed?: TileElement[];
  /** 本步消+落+补之后的盘面快照 */
  boardAfter?: BoardCell[][];
}
