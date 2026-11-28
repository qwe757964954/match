import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { battleTitle } from '../../assets/scripts/lobby/campaignLevels';
import { allMountedP0Files, P0_LEVEL_NUM_PLATE, P0_LEVEL_NUM_PLATES, P0_LEVEL_STARS_1, P0_LEVEL_STARS_SIZE } from '../../assets/scripts/ui/p0UiMap';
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
    expect(hud).toContain('levelNumPlateSprite(visual)');
    expect(hud).toContain('this.mountLevelNumPlate(node, level.mainlineIndex, level.visual)');
    expect(hud).toContain("ensureNode(node, 'NumPlate'");
    expect(hud).toContain("fromHEX('#3A2A18')");
    expect(hud).toContain('P0_LEVEL_STARS_1');
    expect(hud).toContain("ensureNode(node, 'ClearStar'");
    expect(hud).toContain('star.active = showsClearStar(visual)');
    expect(allMountedP0Files()).toEqual(expect.arrayContaining([...Object.values(P0_LEVEL_NUM_PLATES), P0_LEVEL_STARS_1]));
    expect(P0_LEVEL_STARS_SIZE).toEqual([72, 24]);
    expect(spriteIndex[P0_LEVEL_NUM_PLATES.cleared]).toMatchObject({ width: 72, height: 40, bytes: 4451 });
    expect(spriteIndex[P0_LEVEL_NUM_PLATES.current]).toMatchObject({ width: 72, height: 40, bytes: 5366 });
    expect(spriteIndex[P0_LEVEL_NUM_PLATES.locked]).toMatchObject({ width: 72, height: 40, bytes: 4428 });
    expect(spriteIndex[P0_LEVEL_STARS_1]).toMatchObject({ width: 72, height: 24, bytes: 2236 });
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


  it('drops every 主线 · 第 N 关 label on adventure nodes and leaves space around the current star and next lock', () => {
    const hud = fs.readFileSync(path.join(root, 'assets/scripts/lobby/LobbyShell.ts'), 'utf8');
    expect(hud).toContain('caption.string = `${mainlineIndex}`');
    expect(hud).toMatch(/主线[\s\S]*child\.active = false/);

    const scene = JSON.parse(fs.readFileSync(path.join(root, 'assets/bundles/lobby/LobbyView.prefab'), 'utf8')) as Array<{
      __type__?: string;
      _name?: string;
      _string?: string;
      _children?: { __id__: number }[];
      _components?: { __id__: number }[];
    }>;
    const byId = (id: number) => scene[id];
    const collectLabels = (idx: number): string[] => {
      const node = scene[idx];
      const out: string[] = [];
      for (const ref of node._components ?? []) {
        const comp = byId(ref.__id__);
        if (comp.__type__ === 'cc.Label' && typeof comp._string === 'string') {
          out.push(comp._string);
        }
      }
      for (const ref of node._children ?? []) {
        out.push(...collectLabels(ref.__id__));
      }
      return out;
    };
    scene.forEach((obj, idx) => {
      if (obj.__type__ !== 'cc.Node' || !obj._name?.startsWith('LevelNode_')) {
        return;
      }
      const labels = collectLabels(idx);
      expect(labels.some((text) => text.includes('主线')), obj._name).toBe(false);
      const numbers = labels.filter((text) => text.trim().length > 0);
      expect(numbers.length, obj._name).toBeGreaterThan(0);
      numbers.forEach((text) => expect(text).toMatch(/^\d+$/));
    });

    const slots = layout.levelNodes;
    const minDist = slots.reduce((best, a, i) => {
      const next = slots.slice(i + 1).reduce((inner, b) => {
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        return Math.min(inner, d);
      }, Infinity);
      return Math.min(best, next);
    }, Infinity);
    expect(minDist).toBeGreaterThanOrEqual(96);
  });

  it('keeps the battle title as 主线 · 第 N 关 and does not change briefing data', () => {
    expect(battleTitle(main01 as never)).toBe('主线 · 第 1 关');
  });
});
