import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import heroesJson from '../../assets/configs/heroes.json';
import main01 from '../../assets/configs/levels/main_01.json';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import {
  CAMP_DEPLOY,
  CAMP_SKY,
  CHAPTER_PAD,
  buildAdventureNodes,
  buildCampBuildings,
  buildHeroRoster,
  deployTargetLevelId,
  openAdventureNode,
  panelActive,
  tabBarItems,
} from '../../assets/scripts/lobby/lobbyPlay';
import { confirmDeploy, createRun } from '../../assets/scripts/lobby/runRoute';
import campIndex from '../../assets/scripts/ui/campSpriteIndex.json';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';

const root = path.resolve(__dirname, '../..');
const BUILTIN = 'b730527c-3233-41c2-aaf7-7cdab58f9749@f9941';
const LEVEL_IDS = [
  'main_01',
  'main_02',
  'main_03',
  'main_04',
  'main_05',
  'main_06',
  'main_07',
  'main_08',
  'main_09',
  'main_10',
] as const;

type SceneObj = {
  __type__?: string;
  _name?: string;
  _active?: boolean;
  _children?: { __id__: number }[];
  _components?: { __id__: number }[];
  _color?: { r: number; g: number; b: number };
  _spriteFrame?: { __uuid__?: string };
  _string?: string;
};

function loadLobby(): SceneObj[] {
  return JSON.parse(fs.readFileSync(path.join(root, 'assets/scenes/Lobby.scene'), 'utf8')) as SceneObj[];
}

function findNode(scene: SceneObj[], name: string): SceneObj {
  const node = scene.find((obj) => obj.__type__ === 'cc.Node' && obj._name === name);
  if (!node) {
    throw new Error(`missing node ${name}`);
  }
  return node;
}

function child(scene: SceneObj[], node: SceneObj, name: string): SceneObj | null {
  for (const ref of node._children ?? []) {
    const next = scene[ref.__id__];
    if (next?._name === name) {
      return next;
    }
  }
  return null;
}

function spriteOf(scene: SceneObj[], node: SceneObj): SceneObj | null {
  for (const ref of node._components ?? []) {
    const comp = scene[ref.__id__];
    if (comp?.__type__ === 'cc.Sprite') {
      return comp;
    }
  }
  return null;
}

describe('adventure chapter nodes', () => {
  it('lists main_01–main_10 and keeps boss skin on index kind', () => {
    const nodes = buildAdventureNodes(1);
    expect(nodes.map((node) => node.levelId)).toEqual([...LEVEL_IDS]);
    expect(nodes.map((node) => node.nodeName)).toEqual(LEVEL_IDS.map((id) => `LevelNode_${id}`));
    expect(main01.objectives.some((objective) => objective.type === 'defeatBoss')).toBe(true);
    expect(nodes.find((node) => node.levelId === 'main_01')).toMatchObject({
      visual: 'current',
      sprite: 'ui_level_node_current.png',
      enterable: true,
    });
    expect(nodes.filter((node) => node.visual === 'locked')).toHaveLength(9);
    expect(nodes.find((node) => node.levelId === 'main_03')).toMatchObject({
      visual: 'locked',
      sprite: 'ui_level_node_locked.png',
      enterable: false,
    });
  });

  it('marks the current chapter boss and clears it after the stage advances', () => {
    const atBoss = buildAdventureNodes(3);
    expect(atBoss.find((node) => node.levelId === 'main_01')).toMatchObject({ visual: 'cleared', enterable: true });
    expect(atBoss.find((node) => node.levelId === 'main_02')).toMatchObject({ visual: 'cleared', enterable: true });
    expect(atBoss.find((node) => node.levelId === 'main_03')).toMatchObject({
      visual: 'boss',
      sprite: 'ui_level_node_boss.png',
      enterable: true,
    });
    expect(atBoss.find((node) => node.levelId === 'main_04')).toMatchObject({ visual: 'locked', enterable: false });
    expect(buildAdventureNodes(4).find((node) => node.levelId === 'main_03')?.visual).toBe('cleared');
    expect(buildAdventureNodes(10).find((node) => node.levelId === 'main_10')).toMatchObject({
      visual: 'boss',
      sprite: 'ui_level_node_boss.png',
      enterable: true,
    });
    expect(buildAdventureNodes(10).find((node) => node.levelId === 'main_09')?.visual).toBe('cleared');
  });

  it('carries the clicked level id into hero select, then battle', () => {
    const progress = { ...createDefaultProgress(), mainlineStage: 5 };
    const state = createRun(progress);
    const locked = openAdventureNode(state, 'main_06');
    expect(locked).toBe(state);
    expect(locked.phase).toBe('lobby');
    expect(locked.levelId).toBeNull();

    const opened = openAdventureNode(state, 'main_05');
    expect(opened.phase).toBe('heroSelect');
    expect(opened.levelId).toBe('main_05');
    const battle = confirmDeploy(opened, ['jinrui']);
    expect(battle.phase).toBe('battle');
    expect(battle.levelId).toBe('main_05');

    const replay = openAdventureNode(state, 'main_03');
    expect(replay.phase).toBe('heroSelect');
    expect(replay.levelId).toBe('main_03');
    expect(openAdventureNode(state, 'missing').phase).toBe('lobby');
  });

  it('uses a color block for the chapter pad', () => {
    expect(CHAPTER_PAD.nodeName).toBe('ChapterPad');
    expect(CHAPTER_PAD.artFile).toBeNull();
    expect(CHAPTER_PAD.color).toBe('#C4A574');
    expect(CHAPTER_PAD.caption).toBe('营地初章');
    expect(CHAPTER_PAD.color.endsWith('.png')).toBe(false);
  });
});

describe('lobby tabs, camp, and hero roster', () => {
  it('switches the three tabs with the mounted tab sprites', () => {
    expect(panelActive('adventure')).toEqual({ adventure: true, camp: false, hero: false });
    expect(panelActive('camp')).toEqual({ adventure: false, camp: true, hero: false });
    expect(panelActive('hero')).toEqual({ adventure: false, camp: false, hero: true });
    expect(tabBarItems('hero').map((tab) => [tab.id, tab.sprite, tab.caption])).toEqual([
      ['adventure', 'ui_tab_adventure_off.png', '冒险'],
      ['camp', 'ui_tab_camp_off.png', '营地'],
      ['hero', 'ui_tab_hero_on.png', '英雄'],
    ]);
  });

  it('shows five camp buildings and a deploy target for the current stage', () => {
    expect(CAMP_SKY.file).toBe('bg_camp_sky.jpg');
    expect(buildCampBuildings().map((building) => [building.caption, building.sprite])).toEqual([
      ['主殿', 'bld_main_hall.png'],
      ['兵营', 'bld_barracks.png'],
      ['酒馆', 'bld_tavern.png'],
      ['铁匠铺', 'bld_blacksmith.png'],
      ['仓库', 'bld_warehouse.png'],
    ]);
    expect(buildCampBuildings().map((building) => building.nodeName)).toEqual([
      'Building_MainHall',
      'Building_Barracks',
      'Building_Tavern',
      'Building_Blacksmith',
      'Building_Warehouse',
    ]);
    expect(CAMP_DEPLOY.caption).toBe('出战');
    expect(deployTargetLevelId(1)).toBe('main_01');
    expect(deployTargetLevelId(10)).toBe('main_10');
    expect(deployTargetLevelId(11)).toBeNull();
  });

  it('places a card-shell roster and locks 影刃', () => {
    const progress = createDefaultProgress();
    const rows = buildHeroRoster(heroesJson.heroes, progress.mainlineStage, progress.unlockedHeroIds);
    expect(rows).toHaveLength(8);
    expect(rows.map((row) => row.heroId)).toEqual(heroesJson.heroes.map((hero) => hero.id));
    expect(rows.find((row) => row.heroId === 'jinrui')).toMatchObject({
      locked: false,
      sprite: 'ui_card_hero_normal.png',
      nodeName: 'HeroRow_jinrui',
    });
    expect(rows.find((row) => row.heroId === 'yingren_blade')).toMatchObject({
      locked: true,
      sprite: 'ui_card_hero_locked.png',
      caption: '影刃\n未解锁',
    });
  });
});

describe('camp textures', () => {
  it('mounts the sky and five building cutouts as sprite frames', () => {
    expect(Object.keys(campIndex).sort()).toEqual([
      'bg_camp_sky.jpg',
      'bld_barracks.png',
      'bld_blacksmith.png',
      'bld_main_hall.png',
      'bld_tavern.png',
      'bld_warehouse.png',
    ]);
    expect(campIndex['bg_camp_sky.jpg'].width).toBe(720);
    expect(campIndex['bg_camp_sky.jpg'].height).toBe(1280);
    for (const name of Object.keys(campIndex)) {
      const file = path.join(root, 'assets/textures/camp', name);
      expect(fs.existsSync(file)).toBe(true);
      const meta = JSON.parse(fs.readFileSync(`${file}.meta`, 'utf8')) as {
        importer: string;
        uuid: string;
        files: string[];
        userData: { type: string; hasAlpha: boolean };
        subMetas: { f9941: { importer: string } };
      };
      expect(meta.importer).toBe('image');
      expect(meta.userData.type).toBe('sprite-frame');
      expect(meta.subMetas.f9941.importer).toBe('sprite-frame');
      expect(meta.uuid).toBe(campIndex[name as keyof typeof campIndex].uuid);
      if (name.endsWith('.jpg')) {
        expect(meta.userData.hasAlpha).toBe(false);
        expect(meta.files).toContain('.jpg');
      }
    }
  });
});

describe('Lobby scene shell', () => {
  it('bakes the chapter pad, ten nodes, camp, and hero rows without a map texture', () => {
    const scene = loadLobby();
    const text = fs.readFileSync(path.join(root, 'assets/scenes/Lobby.scene'), 'utf8');
    expect(text).not.toMatch(/bigmap|Demo3\.8|chapter_map|map_bg/);
    expect(findNode(scene, 'Panel_Adventure')._active).toBe(false);
    expect(findNode(scene, 'Panel_Camp')._active).toBe(true);
    expect(findNode(scene, 'Panel_Hero')._active).toBe(false);

    const pad = findNode(scene, 'ChapterPad');
    const padSprite = spriteOf(scene, pad);
    expect(padSprite?._color).toMatchObject({ r: 196, g: 165, b: 116 });
    expect(padSprite?._spriteFrame?.__uuid__).toBe(BUILTIN);
    expect(text).toContain('营地初章');

    const frame = (file: string) => spriteIndex[file as keyof typeof spriteIndex].spriteFrame;
    expect(spriteOf(scene, findNode(scene, 'LevelNode_main_01'))?._spriteFrame?.__uuid__).toBe(frame('ui_level_node_current.png'));
    expect(spriteOf(scene, findNode(scene, 'LevelNode_main_03'))?._spriteFrame?.__uuid__).toBe(frame('ui_level_node_locked.png'));
    expect(spriteOf(scene, findNode(scene, 'LevelNode_main_10'))?._spriteFrame?.__uuid__).toBe(frame('ui_level_node_locked.png'));
    for (const id of LEVEL_IDS) {
      expect(findNode(scene, `LevelNode_${id}`)._name).toBe(`LevelNode_${id}`);
    }

    const campFrame = (file: string) => campIndex[file as keyof typeof campIndex].spriteFrame;
    expect(spriteOf(scene, findNode(scene, 'CampSky'))?._spriteFrame?.__uuid__).toBe(campFrame('bg_camp_sky.jpg'));
    expect(findNode(scene, 'CampSky')._active).toBe(true);
    const campArt: Array<[string, string]> = [
      ['Building_MainHall', 'bld_main_hall.png'],
      ['Building_Barracks', 'bld_barracks.png'],
      ['Building_Tavern', 'bld_tavern.png'],
      ['Building_Blacksmith', 'bld_blacksmith.png'],
      ['Building_Warehouse', 'bld_warehouse.png'],
    ];
    for (const [name, file] of campArt) {
      expect(spriteOf(scene, findNode(scene, name))?._spriteFrame?.__uuid__).toBe(campFrame(file));
      expect(child(scene, findNode(scene, name), 'Block')).toBeNull();
    }
    expect(findNode(scene, 'Btn_Deploy')._name).toBe('Btn_Deploy');
    expect(spriteOf(scene, findNode(scene, 'Btn_Deploy'))?._color).toMatchObject({ r: 232, g: 184, b: 74 });

    expect(findNode(scene, 'HeroRow_jinrui')._name).toBe('HeroRow_jinrui');
    expect(spriteOf(scene, findNode(scene, 'HeroRow_yingren_blade'))?._spriteFrame?.__uuid__).toBe(frame('ui_card_hero_locked.png'));
    expect(spriteOf(scene, child(scene, findNode(scene, 'Tab_camp'), 'Icon')!)?._spriteFrame?.__uuid__).toBe(
      frame('ui_tab_camp_on.png'),
    );
    expect(spriteOf(scene, child(scene, findNode(scene, 'Tab_adventure'), 'Icon')!)?._spriteFrame?.__uuid__).toBe(
      frame('ui_tab_adventure_off.png'),
    );
  });
});
