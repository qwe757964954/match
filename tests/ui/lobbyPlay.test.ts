import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import heroesJson from '../../assets/resources/configs/heroes.json';
import main01 from '../../assets/resources/configs/levels/main_01.json';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import { headerValue } from '../../assets/scripts/lobby/LobbyShell';
import {
  CAMP_DEPLOY,
  CHAPTER_PAD,
  CAMP_BUILDING_ART,
  CAMP_SKY_ART,
  adventureNodeBlockedToast,
  buildAdventureNodes,
  buildCampBuildings,
  buildHeroRoster,
  heroDetailView,
  resolveHeroTabClick,
  campCaptionOffset,
  deployTargetLevelId,
  levelBriefingView,
  upgradeNeedLine,
  openAdventureNode,
  panelActive,
  resolveCampBuildingClick,
  resolveLobbyTab,
  tabBarItems,
} from '../../assets/scripts/lobby/lobbyPlay';
import { confirmDeploy, createRun, requestLobbyLanding, resolveLobbyLanding } from '../../assets/scripts/lobby/runRoute';
import layout from '../../assets/scripts/ui/p0Layout.json';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';
import campSprites from '../../assets/scripts/ui/campSpriteIndex.json';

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
  _lpos?: { x: number; y: number };
  _contentSize?: { width: number; height: number };
};

/** 章地图上沿小路石垫的节点位（相对冒险面板中心）；下半段为当前金星与下一锁留出空隙。 */
const CHAPTER_NODE_SLOTS = [
  [-74, -140],
  [73, -140],
  [-4, -207],
  [88, -235],
  [-22, -302],
  [90, -331],
  [-90, -370],
  [49, -418],
  [-63, -463],
  [21, -510],
] as const;

function loadLobby(): SceneObj[] {
  return JSON.parse(fs.readFileSync(path.join(root, 'assets/bundles/lobby/LobbyView.prefab'), 'utf8')) as SceneObj[];
}

function findNode(scene: SceneObj[], name: string): SceneObj {
  const node = scene.find((obj) => obj.__type__ === 'cc.Node' && obj._name === name);
  if (!node) {
    throw new Error(`missing node ${name}`);
  }
  return node;
}

function parentName(scene: SceneObj[], node: SceneObj): string | null {
  const id = scene.indexOf(node);
  const parent = scene.find((obj) => obj._children?.some((ref) => ref.__id__ === id));
  return parent?._name ?? null;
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

function labelOf(scene: SceneObj[], node: SceneObj): SceneObj | null {
  for (const ref of node._components ?? []) {
    const comp = scene[ref.__id__];
    if (comp?.__type__ === 'cc.Label') {
      return comp;
    }
  }
  return null;
}

function uiOf(scene: SceneObj[], node: SceneObj): SceneObj | null {
  for (const ref of node._components ?? []) {
    const comp = scene[ref.__id__];
    if (comp?.__type__ === 'cc.UITransform') {
      return comp;
    }
  }
  return null;
}

function jpegSize(buf: Buffer): { width: number; height: number } {
  let i = 2;
  while (i + 8 < buf.length) {
    if (buf[i] !== 0xff) {
      break;
    }
    const marker = buf[i + 1];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const len = buf.readUInt16BE(i + 2);
    const sof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (sof) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  throw new Error('jpeg has no size marker');
}

describe('adventure chapter nodes', () => {
  it('lists main_01–main_10 and uses tri-state skins, not boss art', () => {
    const nodes = buildAdventureNodes(1);
    expect(nodes.map((node) => node.levelId)).toEqual([...LEVEL_IDS]);
    expect(nodes.map((node) => node.nodeName)).toEqual(LEVEL_IDS.map((id) => `LevelNode_${id}`));
    expect(main01.objectives.some((objective) => objective.type === 'defeatBoss')).toBe(false);
    expect(main01.objectives[0]).toMatchObject({ type: 'collectElement', element: 'fire', count: 8 });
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

  it('marks the current chapter boss stage as blue current and clears it after the stage advances', () => {
    const atBoss = buildAdventureNodes(3);
    expect(atBoss.find((node) => node.levelId === 'main_01')).toMatchObject({ visual: 'cleared', enterable: true });
    expect(atBoss.find((node) => node.levelId === 'main_02')).toMatchObject({ visual: 'cleared', enterable: true });
    expect(atBoss.find((node) => node.levelId === 'main_03')).toMatchObject({
      visual: 'current',
      sprite: 'ui_level_node_current.png',
      enterable: true,
    });
    expect(atBoss.find((node) => node.levelId === 'main_04')).toMatchObject({ visual: 'locked', enterable: false });
    expect(buildAdventureNodes(4).find((node) => node.levelId === 'main_03')?.visual).toBe('cleared');
    expect(buildAdventureNodes(10).find((node) => node.levelId === 'main_10')).toMatchObject({
      visual: 'current',
      sprite: 'ui_level_node_current.png',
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

  it('uses the chapter 1 map as the adventure pad', () => {
    expect(CHAPTER_PAD.nodeName).toBe('ChapterPad');
    expect(CHAPTER_PAD.artFile).toBe('bg_adventure_ch1.jpg');
    expect(CHAPTER_PAD.caption).toBe('营地初章');
    expect(CHAPTER_PAD.width).toBe(720);
    expect(CHAPTER_PAD.height).toBe(960);
    expect(CHAPTER_PAD.x).toBe(0);
    expect(CHAPTER_PAD.y).toBe(-56);
    expect(layout.levelNodes).toEqual(CHAPTER_NODE_SLOTS.map((slot) => [...slot]));
    expect(layout.levelNodeSize).toEqual([72, 72]);
    const jpg = fs.readFileSync(path.join(root, 'assets/resources/textures/ui/bg_adventure_ch1.jpg'));
    expect(jpegSize(jpg)).toEqual({ width: 720, height: 960 });
    expect(spriteIndex['bg_adventure_ch1.jpg']).toMatchObject({
      width: 720,
      height: 960,
      bytes: jpg.length,
    });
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
    expect(buildCampBuildings().map((building) => building.caption)).toEqual(['主殿', '兵营', '酒馆', '铁匠铺', '仓库']);
    expect(buildCampBuildings().map((building) => building.nodeName)).toEqual([
      'Building_MainHall',
      'Building_Barracks',
      'Building_Tavern',
      'Building_Blacksmith',
      'Building_Warehouse',
    ]);
    expect(buildCampBuildings().every((building) => building.color.startsWith('#'))).toBe(true);
    expect(buildCampBuildings().map((building) => building.sprite)).toEqual([
      'bld_main_hall.png',
      'bld_barracks.png',
      'bld_tavern.png',
      'bld_blacksmith.png',
      'bld_warehouse.png',
    ]);
    const hall = buildCampBuildings().find((building) => building.nodeName === 'Building_MainHall');
    expect(hall).toMatchObject({
      sprite: CAMP_BUILDING_ART.Building_MainHall,
      width: campSprites['bld_main_hall.png'].width,
      height: campSprites['bld_main_hall.png'].height,
    });
    expect(CAMP_DEPLOY.caption).toBe('出战');
    expect(deployTargetLevelId(1)).toBe('main_01');
    expect(deployTargetLevelId(10)).toBe('main_10');
    expect(deployTargetLevelId(11)).toBe('main_11');
    expect(deployTargetLevelId(20)).toBe('main_20');
    expect(deployTargetLevelId(21)).toBeNull();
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
    expect(rows.filter((row) => !row.locked).map((row) => row.heroId)).toEqual(['jinrui']);
    expect(rows.find((row) => row.heroId === 'shuangling')).toMatchObject({
      locked: true,
      caption: '霜铃\n通关第5关',
      face: 'avatar_shuangling.png',
    });
    expect(rows.find((row) => row.heroId === 'langge')?.locked).toBe(true);
    expect(rows.find((row) => row.heroId === 'yaoguang')?.locked).toBe(true);
    expect(rows.find((row) => row.heroId === 'yingren_blade')).toMatchObject({
      locked: true,
      sprite: 'ui_card_hero_locked.png',
      caption: '影刃\n通关第25关',
      face: 'avatar_yingren.png',
    });
    expect(rows.find((row) => row.heroId === 'jinrui')?.face).toBe('avatar_jinrui.png');
    expect(rows.find((row) => row.heroId === 'jinrui')?.caption).toBe('烬蕊');
    const atFive = buildHeroRoster(heroesJson.heroes, 5, progress.unlockedHeroIds);
    expect(atFive.find((row) => row.heroId === 'shuangling')?.locked).toBe(false);
    expect(atFive.find((row) => row.heroId === 'yanren')?.locked).toBe(true);
  });

  it('opens a light detail for unlocked heroes and keeps locked cards closed', () => {
    const progress = createDefaultProgress();
    const rows = buildHeroRoster(heroesJson.heroes, progress.mainlineStage, progress.unlockedHeroIds);
    const jinrui = rows.find((row) => row.heroId === 'jinrui');
    const frost = rows.find((row) => row.heroId === 'shuangling');
    expect(resolveHeroTabClick(jinrui!)).toEqual({ type: 'openDetail', heroId: 'jinrui' });
    expect(resolveHeroTabClick(frost!)).toEqual({ type: 'locked' });
    expect(heroDetailView('jinrui', heroesJson.heroes)).toMatchObject({
      name: '烬蕊',
      art: 'avatar_jinrui.png',
      skillLine: '烬蕊 · 火花弹',
      rarity: 'N',
      resonance: '烬蕊 · 火 · 共鸣红',
    });
    expect(heroDetailView('yingren_blade', heroesJson.heroes)?.art).toBe('avatar_yingren.png');
  });

  it('labels an upgrade quote only when the cost is not a copy of stock', () => {
    expect(upgradeNeedLine(null, { wood: 1200, ore: 340 })).toBeNull();
    expect(upgradeNeedLine({ wood: 1200, ore: 340 }, { wood: 1200, ore: 340 })).toBeNull();
    expect(upgradeNeedLine({ wood: 80, ore: 20 }, { wood: 1200, ore: 340 })).toBe('升级需 木材 80 · 矿石 20');
  });
});

describe('Lobby view shell', () => {
  it('bakes the chapter map under the ten level nodes and a sky camp of standees', () => {
    const scene = loadLobby();
    const text = fs.readFileSync(path.join(root, 'assets/bundles/lobby/LobbyView.prefab'), 'utf8');
    expect(text).not.toMatch(/bigmap|Demo3\.8|chapter_map|map_bg/);
    expect(findNode(scene, 'Panel_Adventure')._active).toBe(false);
    expect(findNode(scene, 'Panel_Camp')._active).toBe(true);
    expect(findNode(scene, 'Panel_Hero')._active).toBe(false);

    const pad = findNode(scene, 'ChapterPad');
    const padSprite = spriteOf(scene, pad);
    const chapterFrame = spriteIndex['bg_adventure_ch1.jpg'].spriteFrame;
    expect(pad._lpos).toMatchObject({ x: 0, y: -56 });
    expect(uiOf(scene, pad)?._contentSize).toMatchObject({ width: 720, height: 960 });
    expect(padSprite?._color).toMatchObject({ r: 255, g: 255, b: 255 });
    expect(padSprite?._spriteFrame?.__uuid__).toBe(chapterFrame);
    expect(padSprite?._spriteFrame?.__uuid__).not.toBe(BUILTIN);
    expect(text).toContain('营地初章');
    expect(text).toContain(chapterFrame);

    const frame = (file: string) => spriteIndex[file as keyof typeof spriteIndex].spriteFrame;
    expect(spriteOf(scene, findNode(scene, 'LevelNode_main_01'))?._spriteFrame?.__uuid__).toBe(frame('ui_level_node_current.png'));
    expect(spriteOf(scene, findNode(scene, 'LevelNode_main_03'))?._spriteFrame?.__uuid__).toBe(frame('ui_level_node_locked.png'));
    expect(spriteOf(scene, findNode(scene, 'LevelNode_main_10'))?._spriteFrame?.__uuid__).toBe(frame('ui_level_node_locked.png'));
    LEVEL_IDS.forEach((id, index) => {
      const node = findNode(scene, `LevelNode_${id}`);
      expect(node._lpos).toMatchObject({ x: CHAPTER_NODE_SLOTS[index][0], y: CHAPTER_NODE_SLOTS[index][1] });
      expect(uiOf(scene, node)?._contentSize).toMatchObject({ width: 72, height: 72 });
    });

    const sky = findNode(scene, 'CampSky');
    const skyFrame = campSprites[CAMP_SKY_ART].spriteFrame;
    expect(spriteOf(scene, sky)?._spriteFrame?.__uuid__).toBe(skyFrame);
    expect(spriteOf(scene, sky)?._spriteFrame?.__uuid__).not.toBe(BUILTIN);
    expect(spriteOf(scene, sky)?._color).toMatchObject({ r: 255, g: 255, b: 255 });
    expect(uiOf(scene, sky)?._contentSize).toMatchObject({
      width: campSprites[CAMP_SKY_ART].width,
      height: campSprites[CAMP_SKY_ART].height,
    });
    expect(parentName(scene, sky)).toBe('LobbyRoot');
    expect(findNode(scene, 'CampGround')._active).toBe(false);
    for (const name of ['Building_MainHall', 'Building_Barracks', 'Building_Tavern', 'Building_Blacksmith', 'Building_Warehouse']) {
      const file = CAMP_BUILDING_ART[name];
      const standee = child(scene, findNode(scene, name), 'Standee');
      expect(standee).toBeTruthy();
      expect(spriteOf(scene, standee!)?._spriteFrame?.__uuid__).toBe(campSprites[file].spriteFrame);
      expect(spriteOf(scene, standee!)?._color).toMatchObject({ r: 255, g: 255, b: 255 });
      expect(uiOf(scene, standee!)?._contentSize).toMatchObject({
        width: campSprites[file].width,
        height: campSprites[file].height,
      });
      const caption = child(scene, findNode(scene, name), 'Caption');
      expect(caption?._lpos?.y).toBe(campCaptionOffset(file));
      const lock = child(scene, findNode(scene, name), 'LockIcon');
      if (name === 'Building_Blacksmith') {
        expect(lock?._active).toBe(true);
        expect(child(scene, findNode(scene, name), 'LockLabel')).toBeTruthy();
      } else {
        expect(lock == null || lock._active === false).toBe(true);
      }
    }
    expect(findNode(scene, 'TabPlate')._name).toBe('TabPlate');
    expect(text).not.toMatch(/视想|遥视怒/);
    expect(text).toContain(skyFrame);
    expect(child(scene, findNode(scene, 'P0SpriteRefs'), 'bld_main_hall.png')).toBeTruthy();
    expect(child(scene, findNode(scene, 'P0SpriteRefs'), CAMP_SKY_ART)).toBeTruthy();
    expect(scene.some((obj) => obj._name === 'Btn_Battle')).toBe(false);
    expect(text).not.toContain('等级 8 · 木材 1200 · 矿石 340');
    expect(text).toContain('通关第10关解锁');
    expect(scene.filter((obj) => obj.__type__ === 'cc.Label' && obj._string === '出战')).toHaveLength(1);
    const levelPill = findNode(scene, 'Pill_level');
    expect(child(scene, levelPill, 'KindLabel')).toBeTruthy();
    expect(text).toContain('等级');
    const progress = createDefaultProgress();
    for (const [id, sample] of [
      ['level', headerValue('level', progress)],
      ['wood', headerValue('wood', progress)],
      ['ore', headerValue('ore', progress)],
    ] as const) {
      const pill = findNode(scene, `Pill_${id}`);
      const kind = child(scene, pill, 'KindLabel');
      const value = child(scene, pill, 'ValueLabel');
      expect(kind?._lpos?.y).toBe(layout.pillKind[1]);
      expect(value?._lpos?.y).toBe(layout.pillLabel[1]);
      expect(value?._active).toBe(true);
      const valueLabel = labelOf(scene, value!);
      const kindLabel = labelOf(scene, kind!);
      expect(valueLabel?._string).toBe(sample);
      expect(valueLabel?._overflow).toBe(0);
      expect(valueLabel?._isBold).toBe(false);
      expect(valueLabel?._fontSize).toBe(16);
      expect(valueLabel?._color).toMatchObject({ r: 61, g: 52, b: 41, a: 255 });
      const box = uiOf(scene, value!);
      expect(valueLabel?._lineHeight ?? 0).toBeLessThan(box?._contentSize?.height ?? 0);
      const glyphBottom = (value?._lpos?.y ?? 0) - (valueLabel?._lineHeight ?? 0) / 2;
      const glyphTop = (kind?._lpos?.y ?? 0) + (kindLabel?._lineHeight ?? 0) / 2;
      expect(glyphBottom).toBeGreaterThan(-18);
      expect(glyphTop).toBeLessThan(20);
    }
    expect(headerValue('level', progress)).toBe('8');
    expect(headerValue('wood', progress)).toBe('1200');
    expect(headerValue('ore', progress)).toBe('340');
    expect(findNode(scene, 'Btn_Deploy')._name).toBe('Btn_Deploy');
    expect(spriteOf(scene, findNode(scene, 'Btn_Deploy'))?._color).toMatchObject({ r: 232, g: 184, b: 74 });

    expect(text).not.toContain('卡壳占位');
    expect(text).not.toContain('立绘下批');
    expect(scene.find((obj) => obj.__type__ === 'cc.Node' && obj._name === 'HeroHint')).toBeUndefined();
    const wire = fs.readFileSync(path.join(root, 'tools/wire-p0-scenes.mjs'), 'utf8');
    expect(wire).not.toContain('卡壳占位');
    expect(wire).not.toContain('HeroHint');
    const frostName = child(scene, findNode(scene, 'HeroRow_shuangling'), 'NameLabel');
    const frostLabel = labelOf(scene, frostName!);
    const frostBox = uiOf(scene, frostName!);
    expect(frostLabel?._string).toBe('霜铃\n通关第5关');
    expect((frostBox?._contentSize?.height ?? 0)).toBeGreaterThanOrEqual(40);
    expect(labelOf(scene, child(scene, findNode(scene, 'HeroRow_fengxing'), 'NameLabel')!)?._string).toBe('风行\n通关第13关');
    expect(labelOf(scene, child(scene, findNode(scene, 'HeroRow_shuangyu'), 'NameLabel')!)?._string).toBe('霜羽\n通关第20关');
    expect(labelOf(scene, child(scene, findNode(scene, 'HeroRow_jinrui'), 'NameLabel')!)?._string).toBe('烬蕊');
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

describe('lobby gate, landing, buildings, and briefing', () => {
  it('blocks adventure tabs and enterable stages during forced barracks visit', () => {
    const progress = { ...createDefaultProgress(), mainlineStage: 4, pendingBarracksOnly: true };
    const state = createRun(progress);
    expect(openAdventureNode(state, 'main_04')).toBe(state);
    expect(adventureNodeBlockedToast(state, 'main_04')).toBe('先升兵营');
    expect(adventureNodeBlockedToast(state, 'main_06')).toBe('先升兵营');
    expect(resolveLobbyTab(true, 'adventure')).toEqual({ tab: 'camp', toast: '先升兵营' });
    expect(resolveLobbyTab(true, 'hero')).toEqual({ tab: 'camp', toast: '先升兵营' });
    expect(resolveLobbyTab(true, 'camp')).toEqual({ tab: 'camp', toast: null });
    expect(resolveLobbyTab(false, 'adventure')).toEqual({ tab: 'adventure', toast: null });
  });

  it('toasts the previous-stage unlock requirement for a locked node', () => {
    const state = createRun({ ...createDefaultProgress(), mainlineStage: 5 });
    expect(adventureNodeBlockedToast(state, 'main_06')).toBe('通过第 5 关解锁');
    expect(adventureNodeBlockedToast(state, 'main_10')).toBe('通过第 9 关解锁');
    expect(adventureNodeBlockedToast(state, 'main_05')).toBeNull();
    expect(adventureNodeBlockedToast(state, 'main_03')).toBeNull();
    expect(adventureNodeBlockedToast(state, 'missing')).toBeNull();
    expect(openAdventureNode(state, 'main_06')).toBe(state);
  });

  it('lands on adventure by default, camp only for forced visit or 回营地', () => {
    const fresh = createRun();
    expect(resolveLobbyLanding(fresh)).toEqual({ tab: 'adventure', next: { ...fresh, lobbyLanding: 'adventure' } });
    const fromCampBtn = requestLobbyLanding(fresh, 'camp');
    expect(resolveLobbyLanding(fromCampBtn).tab).toBe('camp');
    expect(resolveLobbyLanding(fromCampBtn).next.lobbyLanding).toBe('adventure');
    const pending = createRun({ ...createDefaultProgress(), pendingBarracksOnly: true });
    expect(resolveLobbyLanding(requestLobbyLanding(pending, 'adventure')).tab).toBe('camp');
  });

  it('routes camp building taps: toast, barracks, and smith', () => {
    const pending = { ...createDefaultProgress(), pendingBarracksOnly: true, mainlineStage: 4 };
    expect(resolveCampBuildingClick('Building_Barracks', pending)).toEqual({ type: 'openBarracksBrief', milestone: 1 });
    expect(resolveCampBuildingClick('Building_Tavern', pending)).toEqual({ type: 'toast', text: '先升兵营' });
    expect(resolveCampBuildingClick('Building_MainHall', pending)).toEqual({ type: 'toast', text: '先升兵营' });
    const after = { ...createDefaultProgress(), barracksTutorialDone: true, pendingBarracksOnly: false, mainlineStage: 4 };
    expect(resolveCampBuildingClick('Building_Barracks', after)).toEqual({ type: 'openHeroTab' });
    expect(resolveCampBuildingClick('Building_MainHall', after)).toEqual({ type: 'toast', text: '未开放' });
    expect(resolveCampBuildingClick('Building_Tavern', after)).toEqual({ type: 'toast', text: '未开放：委托与招募' });
    expect(resolveCampBuildingClick('Building_Warehouse', after)).toEqual({ type: 'toast', text: '未开放' });
    expect(resolveCampBuildingClick('Building_Warehouse', { ...after, warehouseLit: true })).toEqual({ type: 'openWarehouse' });
    expect(resolveCampBuildingClick('Building_MainHall', { ...after, palaceLevel: 1 })).toEqual({ type: 'openPalace' });
    expect(resolveCampBuildingClick('Building_Blacksmith', after)).toEqual({ type: 'toast', text: '通关第10关解锁' });
    const atTen = { ...after, mainlineStage: 10 };
    expect(resolveCampBuildingClick('Building_Blacksmith', atTen)).toEqual({ type: 'toast', text: '通关第10关解锁' });
    const clearedTen = { ...after, mainlineStage: 11 };
    expect(resolveCampBuildingClick('Building_Blacksmith', clearedTen)).toEqual({ type: 'openBlacksmith' });
  });

  it('builds a level briefing without resonance and labels nodes with the config name', () => {
    const nodes = buildAdventureNodes(1);
    expect(nodes[0]).toMatchObject({ levelId: 'main_01', name: '主线 · 第 1 关', mainlineIndex: 1 });
    const first = levelBriefingView('main_01');
    expect(first).toMatchObject({
      name: '主线 · 第 1 关',
      moves: 20,
      deployCount: 1,
    });
    expect(first?.objective).toContain('收集火焰');
    expect(JSON.stringify(first)).not.toMatch(/共鸣|推荐/);
    const boss = levelBriefingView('main_03');
    expect(boss).toMatchObject({ moves: 21, deployCount: 1 });
    expect(boss?.objective).toContain('击败营地入侵者');
    expect(boss?.objective).not.toContain('HP');
    const late = levelBriefingView('main_08');
    expect(late).toMatchObject({ deployCount: 2, moves: 26 });
    expect(levelBriefingView('missing')).toBeNull();
  });
});
