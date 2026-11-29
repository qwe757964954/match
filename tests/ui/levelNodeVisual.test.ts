import { describe, expect, it } from 'vitest';
import { buildAdventureNodes } from '../../assets/scripts/lobby/lobbyPlay';
import {
  levelNumPlateSprite,
  showsClearStar,
  showsLockChrome,
  visualForLevel,
} from '../../assets/scripts/ui/levelNodeVisual';
import { P0_LEVEL_NODES, P0_LEVEL_NUM_PLATES, P0_LEVEL_STARS_1, levelNodeSprite } from '../../assets/scripts/ui/p0UiMap';

describe('adventure node tri-state', () => {
  it('paints stage 7 as blue current, 1–6 gold with a star, and 8–10 locked', () => {
    const nodes = buildAdventureNodes(7);
    const byId = Object.fromEntries(nodes.map((node) => [node.mainlineIndex, node]));
    for (let index = 1; index <= 6; index += 1) {
      expect(byId[index]).toMatchObject({
        visual: 'cleared',
        sprite: P0_LEVEL_NODES.cleared,
        enterable: true,
      });
      expect(levelNumPlateSprite(byId[index].visual)).toBe(P0_LEVEL_NUM_PLATES.cleared);
      expect(showsClearStar(byId[index].visual)).toBe(true);
      expect(showsLockChrome(byId[index].visual)).toBe(false);
    }
    expect(byId[7]).toMatchObject({
      visual: 'current',
      sprite: P0_LEVEL_NODES.current,
      enterable: true,
    });
    expect(levelNumPlateSprite(byId[7].visual)).toBe(P0_LEVEL_NUM_PLATES.current);
    expect(showsClearStar(byId[7].visual)).toBe(false);
    expect(showsLockChrome(byId[7].visual)).toBe(false);
    for (let index = 8; index <= 10; index += 1) {
      expect(byId[index]).toMatchObject({
        visual: 'locked',
        sprite: P0_LEVEL_NODES.locked,
        enterable: false,
      });
      expect(levelNumPlateSprite(byId[index].visual)).toBe(P0_LEVEL_NUM_PLATES.locked);
      expect(showsClearStar(byId[index].visual)).toBe(false);
      expect(showsLockChrome(byId[index].visual)).toBe(true);
    }
  });

  it('after clearing stage 4 shows 1–4 gold+star, 5 blue, and 6–10 locked', () => {
    const nodes = buildAdventureNodes(5);
    expect(nodes.filter((node) => node.visual === 'cleared').map((node) => node.mainlineIndex)).toEqual([1, 2, 3, 4]);
    expect(nodes.find((node) => node.mainlineIndex === 5)).toMatchObject({
      visual: 'current',
      sprite: 'ui_level_node_current.png',
    });
    expect(nodes.filter((node) => node.visual === 'locked').map((node) => node.mainlineIndex)).toEqual([6, 7, 8, 9, 10]);
  });

  it('uses the blue current skin for a boss stage, never the boss skin', () => {
    expect(visualForLevel({ mainlineIndex: 10, progressStage: 10, hasBossObjective: true })).toBe('current');
    expect(visualForLevel({ mainlineIndex: 20, progressStage: 20, hasBossObjective: true })).toBe('current');
    expect(visualForLevel({ mainlineIndex: 3, progressStage: 3, hasBossObjective: true })).toBe('current');
    expect(visualForLevel({ mainlineIndex: 10, progressStage: 10, hasBossObjective: true })).not.toBe('boss');
    const atTen = buildAdventureNodes(10);
    expect(atTen.find((node) => node.levelId === 'main_10')).toMatchObject({
      visual: 'current',
      sprite: 'ui_level_node_current.png',
      enterable: true,
    });
    expect(atTen.find((node) => node.levelId === 'main_10')?.sprite).not.toBe(P0_LEVEL_NODES.boss);
    const atFifteen = buildAdventureNodes(15);
    expect(atFifteen.find((node) => node.levelId === 'main_15')).toMatchObject({
      visual: 'current',
      sprite: 'ui_level_node_current.png',
    });
    expect(atTen.every((node) => node.visual !== 'boss')).toBe(true);
    expect(levelNodeSprite('current')).toBe('ui_level_node_current.png');
    expect(levelNumPlateSprite('current')).toBe(P0_LEVEL_NUM_PLATES.current);
    expect(showsClearStar('current')).toBe(false);
    expect(P0_LEVEL_STARS_1).toBe('ui_level_stars_1.png');
  });
});
