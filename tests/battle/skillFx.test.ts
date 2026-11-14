import { existsSync, statSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SKILL_FX_DURATION, SKILL_FX_FILES, skillBoardFxEvents } from '../../assets/scripts/battle/board/skillFx';

const ROOT = resolve(__dirname, '../..');

const PACK2_FILES = [
  'fx_rage_full.png',
  'fx_skill_avatar_flash.png',
  'fx_skill_jinrui_spark.png',
  'fx_skill_wave.png',
] as const;

describe('Pack ② skill FX assets', () => {
  it('keeps all four Pack ② textures and metas in the resources bundle', () => {
    for (const file of PACK2_FILES) {
      const png = resolve(ROOT, 'assets/resources/textures/fx', file);
      const meta = `${png}.meta`;
      expect(existsSync(png), png).toBe(true);
      expect(existsSync(meta), meta).toBe(true);
      expect(statSync(png).size).toBeGreaterThan(1000);
    }
    expect(existsSync(resolve(ROOT, 'assets/scripts/battle/board/skillFx.ts.meta'))).toBe(true);
  });
});

describe('skillBoardFxEvents', () => {
  it('spawns a spark on each impact and one wave at the centroid, within 0.4s', () => {
    const events = skillBoardFxEvents(
      [
        { row: 1, col: 1 },
        { row: 1, col: 3 },
      ],
      { row: 4, col: 4 },
    );
    const sparks = events.filter((ev) => ev.kind === 'spark');
    const waves = events.filter((ev) => ev.kind === 'wave');
    expect(sparks).toHaveLength(2);
    expect(waves).toHaveLength(1);
    expect(sparks[0]?.file).toBe(SKILL_FX_FILES.spark);
    expect(waves[0]?.file).toBe(SKILL_FX_FILES.wave);
    expect(waves[0]?.row).toBe(1);
    expect(waves[0]?.col).toBe(2);
    expect(SKILL_FX_DURATION.spark).toBeLessThanOrEqual(0.4);
    expect(SKILL_FX_DURATION.wave).toBeLessThanOrEqual(0.4);
    expect(SKILL_FX_DURATION.rageFull).toBeLessThanOrEqual(0.3);
    expect(events.every((ev) => ev.duration <= 0.4)).toBe(true);
  });

  it('falls back to the board center when a skill has no impact cells', () => {
    const events = skillBoardFxEvents([], { row: 3, col: 4 });
    expect(events.some((ev) => ev.kind === 'spark' && ev.row === 3 && ev.col === 4)).toBe(true);
    expect(events.some((ev) => ev.kind === 'wave' && ev.row === 3 && ev.col === 4)).toBe(true);
  });
});

describe('Pack ② hook points', () => {
  it('wires skill FX through BoardView, the HUD, and BattleSession without waiting on popCleared', () => {
    const boardView = readFileSync(resolve(ROOT, 'assets/scripts/battle/BoardView.ts'), 'utf8');
    const hud = readFileSync(resolve(ROOT, 'assets/scripts/battle/BattleHudController.ts'), 'utf8');
    const session = readFileSync(resolve(ROOT, 'assets/scripts/battle/BattleSession.ts'), 'utf8');
    expect(boardView).toContain('spawnSkillFx');
    expect(boardView).toContain('skillBoardFxEvents');
    expect(boardView).toContain('sizeMul');
    const popSlice = boardView.slice(boardView.indexOf('private popCleared'), boardView.indexOf('private spawnFloatScore'));
    expect(popSlice).not.toContain('spawnSkillFx');
    expect(hud).toContain('playSkillCastFx');
    expect(hud).toContain('SKILL_FX_FILES.rageFull');
    expect(hud).toContain('SKILL_FX_FILES.avatarFlash');
    expect(hud).toContain('hitTest = () => false');
    expect(session).toContain('skillCast');
    expect(session).toContain('takeLastImpacts');
  });
});
