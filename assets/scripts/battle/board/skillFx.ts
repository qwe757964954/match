import type { BoardFxEvent } from './boardFx';
import type { GridPos } from './BoardTypes';

export const SKILL_FX_FILES = {
  rageFull: 'fx_rage_full.png',
  avatarFlash: 'fx_skill_avatar_flash.png',
  spark: 'fx_skill_jinrui_spark.png',
  wave: 'fx_skill_wave.png',
} as const;

export const SKILL_FX_DURATION = {
  rageFull: 0.25,
  avatarFlash: 0.4,
  spark: 0.4,
  wave: 0.4,
} as const;

export const SKILL_FX_SCALE = {
  rageFull: { from: 0.85, to: 1.15 },
  avatarFlash: { from: 0.9, to: 1.2 },
  spark: { from: 0.7, to: 1.1 },
  wave: { from: 0.5, to: 1.6 },
} as const;

function centroid(impacts: readonly GridPos[], fallback: GridPos): GridPos {
  if (impacts.length === 0) {
    return fallback;
  }
  const row = impacts.reduce((sum, pos) => sum + pos.row, 0) / impacts.length;
  const col = impacts.reduce((sum, pos) => sum + pos.col, 0) / impacts.length;
  return { row: Math.round(row), col: Math.round(col) };
}

/** Pack ② 棋盘技能特效：火花弹落点 + 一层径向色波，总时长 ≤0.4s，不挡输入。 */
export function skillBoardFxEvents(impacts: readonly GridPos[], fallback: GridPos): BoardFxEvent[] {
  const points = impacts.length > 0 ? impacts : [fallback];
  const events: BoardFxEvent[] = points.map((pos) => ({
    kind: 'spark',
    file: SKILL_FX_FILES.spark,
    row: pos.row,
    col: pos.col,
    duration: SKILL_FX_DURATION.spark,
    scaleFrom: SKILL_FX_SCALE.spark.from,
    scaleTo: SKILL_FX_SCALE.spark.to,
    sizeMul: 2,
  }));
  const waveAt = centroid(impacts, fallback);
  events.push({
    kind: 'wave',
    file: SKILL_FX_FILES.wave,
    row: waveAt.row,
    col: waveAt.col,
    duration: SKILL_FX_DURATION.wave,
    scaleFrom: SKILL_FX_SCALE.wave.from,
    scaleTo: SKILL_FX_SCALE.wave.to,
    sizeMul: 3,
  });
  return events;
}
