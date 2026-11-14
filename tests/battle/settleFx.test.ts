import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SETTLE_FX_DURATION,
  SETTLE_FX_FILES,
  SETTLE_FX_SCALE,
  SETTLE_FX_SIZE,
  settleBannerFile,
} from '../../assets/scripts/battle/settleFx';

const root = path.resolve(__dirname, '../..');
const fxDir = path.join(root, 'assets/resources/textures/fx');
const hudPath = path.join(root, 'assets/scripts/battle/BattleHudController.ts');

describe('Pack 4 settle FX assets', () => {
  it('keeps the delivered win/lose/glow files', () => {
    expect(fs.statSync(path.join(fxDir, SETTLE_FX_FILES.win)).size).toBe(96966);
    expect(fs.statSync(path.join(fxDir, SETTLE_FX_FILES.lose)).size).toBe(83509);
    expect(fs.statSync(path.join(fxDir, SETTLE_FX_FILES.panelGlow)).size).toBe(74164);
  });
});

describe('settleFx mapping', () => {
  it('caps the banner at 0.25-0.4s with a horizontal sweep', () => {
    expect(SETTLE_FX_DURATION.banner).toBeGreaterThanOrEqual(0.25);
    expect(SETTLE_FX_DURATION.banner).toBeLessThanOrEqual(0.4);
    expect(SETTLE_FX_SCALE.banner.from).toBe(0.85);
    expect(SETTLE_FX_SCALE.banner.to).toBe(1.05);
    expect(SETTLE_FX_SIZE.banner).toEqual({ width: 720, height: 200 });
    expect(settleBannerFile('win')).toBe(SETTLE_FX_FILES.win);
    expect(settleBannerFile('lose')).toBe(SETTLE_FX_FILES.lose);
  });
});

describe('Pack 4 HUD hooks', () => {
  it('plays settle FX when the panel is shown, without blocking input', () => {
    const hud = fs.readFileSync(hudPath, 'utf8');
    expect(hud).toContain('SETTLE_FX_FILES.win');
    expect(hud).toContain('SETTLE_FX_FILES.lose');
    expect(hud).toContain('SETTLE_FX_FILES.panelGlow');
    expect(hud).toContain('this.playSettleFx(outcome)');
    expect(hud).toContain('spawnSettleFx');
    expect(hud).toContain('hitTest = () => false');
    const show = hud.slice(hud.indexOf('private showSettlement'), hud.indexOf('private onUpgrade'));
    const activeAt = show.indexOf('this.settleOverlay.active = true');
    const playAt = show.indexOf('this.playSettleFx(outcome)');
    expect(activeAt).toBeGreaterThanOrEqual(0);
    expect(playAt).toBeGreaterThan(activeAt);
  });
});
