import { TileElement, type BoardCell } from './BoardTypes';

const GEM_FILE: Record<TileElement, string> = {
  [TileElement.Fire]: 'gem_fire.png',
  [TileElement.Wind]: 'gem_wind.png',
  [TileElement.Dark]: 'gem_dark.png',
  [TileElement.Ice]: 'gem_ice.png',
  [TileElement.Light]: 'gem_light.png',
};

export interface TileVisual {
  gem: string | null;
  overlay: string | null;
  /** 双层盒没有第二张皮时，用剩余层数标出来。 */
  hpMark?: string | null;
}

/** 宝石层与障碍层用的切图文件名。箱子和传送门盖住格子，冰和锁链叠在宝石上。 */
export function tileVisual(cell: BoardCell): TileVisual {
  if (cell.obstacle === 'box') {
    const hp = cell.obstacleHp ?? 1;
    return { gem: 'obs_box.png', overlay: null, hpMark: hp >= 2 ? String(hp) : null };
  }
  if (cell.obstacle === 'portal') {
    return { gem: cell.portalSide === 'b' ? 'obs_portal_b.png' : 'obs_portal_a.png', overlay: null };
  }
  let gem: string | null = null;
  if (cell.special === 'bomb') {
    gem = 'gem_special_bomb.png';
  } else if (cell.special === 'line_h') {
    gem = 'gem_special_line_h.png';
  } else if (cell.special === 'line_v') {
    gem = 'gem_special_line_v.png';
  } else if (cell.element !== null) {
    gem = GEM_FILE[cell.element];
  }
  let overlay: string | null = null;
  if (cell.obstacle === 'chain') {
    overlay = 'obs_chain.png';
  } else if (cell.obstacle === 'ice') {
    overlay = (cell.obstacleHp ?? 1) >= 2 ? 'obs_ice_2.png' : 'obs_ice_1.png';
  }
  return { gem, overlay };
}
