import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { battleTitle } from '../../assets/scripts/lobby/campaignLevels';
import { allMountedP0Files, P0_LEVEL_NUM_PLATE } from '../../assets/scripts/ui/p0UiMap';
import layout from '../../assets/scripts/ui/p0Layout.json';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';
import main01 from '../../assets/resources/configs/levels/main_01.json';

const root = path.resolve(__dirname, '../..');

describe('adventure level number plates', () => {
  it('mounts the 72x40 wood plate and hangs only the number under each node', () => {
    expect(P0_LEVEL_NUM_PLATE).toBe('ui_level_num_plate.png');
    expect(allMountedP0Files()).toContain(P0_LEVEL_NUM_PLATE);
    expect(layout.levelCaption).toEqual([0, -56]);
    expect(layout.levelNumPlateSize).toEqual([72, 40]);
    expect(spriteIndex[P0_LEVEL_NUM_PLATE]).toMatchObject({
      width: 72,
      height: 40,
      bytes: 1862,
    });
    expect(fs.statSync(path.join(root, 'assets/resources/textures/ui', P0_LEVEL_NUM_PLATE)).size).toBe(1862);

    const hud = fs.readFileSync(path.join(root, 'assets/scripts/lobby/LobbyShell.ts'), 'utf8');
    expect(hud).toContain('P0_LEVEL_NUM_PLATE');
    expect(hud).toContain('this.mountLevelNumPlate(node, level.mainlineIndex)');
    expect(hud).toContain("ensureNode(node, 'NumPlate'");
    expect(hud).toMatch(/NameLabel[\s\S]*active = false/);
    expect(hud).not.toContain("ensureLabel(node, 'NameLabel', level.name");
    expect(hud).not.toContain('name.string = level.name');

    const frame = spriteIndex[P0_LEVEL_NUM_PLATE].spriteFrame;
    for (const view of [
      'assets/bundles/lobby/LobbyView.prefab',
      'assets/bundles/hero/HeroSelectView.prefab',
      'assets/bundles/battle/BattleView.prefab',
    ]) {
      expect(fs.readFileSync(path.join(root, view), 'utf8')).toContain(frame);
    }
  });

  it('keeps the battle title as 主线 · 第 N 关 and does not change briefing data', () => {
    expect(battleTitle(main01 as never)).toBe('主线 · 第 1 关');
  });
});
