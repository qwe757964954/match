#!/usr/bin/env node
/** Build Lobby / HeroSelect / Battle scenes that reference P0 sprite frames. Does not touch level JSON. */
import fs from 'node:fs';
import path from 'node:path';
import { compressUuid } from './cocos-uuid.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/scripts/ui/p0SpriteIndex.json'), 'utf8'));
const CAMP = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/scripts/ui/campSpriteIndex.json'), 'utf8'));
const BOARD = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/scripts/battle/boardSpriteIndex.json'), 'utf8'));
const LAYOUT = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/scripts/ui/p0Layout.json'), 'utf8'));
const HEROES = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/configs/heroes.json'), 'utf8')).heroes;
const LEVEL_INDEX = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/configs/levels/index.json'), 'utf8'));
const BUILTIN = 'b730527c-3233-41c2-aaf7-7cdab58f9749@f9941';

function hexRgb(hex) {
  const h = String(hex).replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}
const LAYER = 524288;

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function scriptCid(rel) {
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  return compressUuid(meta.uuid, false);
}

const CID = {
  bootstrap: scriptCid('assets/scripts/GameBootstrap.ts.meta'),
  lobby: scriptCid('assets/scripts/lobby/LobbyShell.ts.meta'),
  hero: scriptCid('assets/scripts/lobby/HeroSelectController.ts.meta'),
  smith: scriptCid('assets/scripts/lobby/BlacksmithOverlay.ts.meta'),
  battle: scriptCid('assets/scripts/battle/BattleHudController.ts.meta'),
  board: scriptCid('assets/scripts/battle/BoardView.ts.meta'),
};

function sf(file) {
  const entry = INDEX[file];
  if (!entry) {
    throw new Error(`missing sprite ${file}`);
  }
  return entry.spriteFrame;
}

function campSf(file) {
  const entry = CAMP[file];
  if (!entry) {
    throw new Error(`missing camp sprite ${file}`);
  }
  return entry.spriteFrame;
}

const CAMP_FILE = {
  Building_MainHall: 'bld_main_hall.png',
  Building_Barracks: 'bld_barracks.png',
  Building_Tavern: 'bld_tavern.png',
  Building_Blacksmith: 'bld_blacksmith.png',
  Building_Warehouse: 'bld_warehouse.png',
};

function vec3(x, y, z = 0) {
  return { __type__: 'cc.Vec3', x, y, z };
}
function quat() {
  return { __type__: 'cc.Quat', x: 0, y: 0, z: 0, w: 1 };
}

function makeScene(fill) {
  const objs = [];
  const add = (obj) => {
    objs.push(obj);
    return objs.length - 1;
  };
  const linkChild = (parentId, childId) => {
    objs[parentId]._children.push({ __id__: childId });
  };
  const node = (name, parentId, x, y, active = true) => {
    const id = add({
      __type__: 'cc.Node',
      _name: name,
      _objFlags: 0,
      _parent: parentId === null ? null : { __id__: parentId },
      _children: [],
      _active: active,
      _components: [],
      _prefab: null,
      _lpos: vec3(x, y, 0),
      _lrot: quat(),
      _lscale: vec3(1, 1, 1),
      _layer: LAYER,
      _euler: vec3(0, 0, 0),
      _id: `n_${name}_${objs.length}`,
    });
    if (parentId !== null) {
      linkChild(parentId, id);
    }
    return id;
  };
  const comp = (nodeId, body) => {
    const id = add({ ...body, node: { __id__: nodeId }, _objFlags: 0, _enabled: true });
    objs[nodeId]._components.push({ __id__: id });
    return id;
  };
  const ui = (nodeId, w, h) =>
    comp(nodeId, {
      __type__: 'cc.UITransform',
      _name: '',
      _priority: 0,
      _contentSize: { __type__: 'cc.Size', width: w, height: h },
      _anchorPoint: { __type__: 'cc.Vec2', x: 0.5, y: 0.5 },
      _id: `ui_${nodeId}`,
    });
  const spriteBody = (nodeId, uuid, w, h, rgb) => {
    ui(nodeId, w, h);
    comp(nodeId, {
      __type__: 'cc.Sprite',
      _name: '',
      _srcBlendFactor: 2,
      _dstBlendFactor: 4,
      _color: { __type__: 'cc.Color', r: rgb.r, g: rgb.g, b: rgb.b, a: 255 },
      _sharedMaterial: null,
      _spriteFrame: { __uuid__: uuid, __expectedType__: 'cc.SpriteFrame' },
      _type: 0,
      _fillType: 0,
      _sizeMode: 0,
      _fillCenter: { __type__: 'cc.Vec2', x: 0, y: 0 },
      _fillStart: 0,
      _fillRange: 0,
      _isTrimmedMode: true,
      _useGrayscale: false,
      _atlas: null,
      _id: `sp_${nodeId}`,
    });
  };
  const sprite = (nodeId, uuid, w, h) => spriteBody(nodeId, uuid, w, h, { r: 255, g: 255, b: 255 });
  const colorSprite = (nodeId, rgb, w, h) => spriteBody(nodeId, BUILTIN, w, h, rgb);
  const label = (nodeId, text, size, w = 280, h, overflow = 1) => {
    const boxH = h ?? size + 10;
    ui(nodeId, w, boxH);
    const lineHeight = overflow === 0 ? size + 4 : h ? Math.max(size + 2, Math.floor((h - 4) / 2)) : size + 6;
    comp(nodeId, {
      __type__: 'cc.Label',
      _name: '',
      _srcBlendFactor: 2,
      _dstBlendFactor: 4,
      _color: { __type__: 'cc.Color', r: 61, g: 52, b: 41, a: 255 },
      _sharedMaterial: null,
      _string: text,
      _horizontalAlign: 1,
      _verticalAlign: 1,
      _actualFontSize: size,
      _fontSize: size,
      _fontFamily: 'Arial',
      _lineHeight: lineHeight,
      _overflow: overflow,
      _enableWrapText: overflow !== 0,
      _font: null,
      _isSystemFontUsed: true,
      _isItalic: false,
      _isBold: false,
      _isUnderline: false,
      _cacheMode: 0,
      _id: `lb_${nodeId}`,
    });
  };
  const script = (nodeId, cid) =>
    comp(nodeId, {
      __type__: cid,
      _name: '',
      __prefab: null,
      _id: `sc_${nodeId}`,
    });

  const sceneAsset = add({
    __type__: 'cc.SceneAsset',
    _name: '',
    _objFlags: 0,
    _native: '',
    scene: null,
    asyncLoadAssets: false,
  });
  const sceneId = add({
    __type__: 'cc.Scene',
    _name: '',
    _objFlags: 0,
    _parent: null,
    _children: [],
    _active: true,
    _components: [],
    _prefab: null,
    autoReleaseAssets: false,
    _globals: null,
    _id: 'scene-root',
  });
  objs[sceneAsset].scene = { __id__: sceneId };
  const canvas = node('Canvas', sceneId, 360, 640);

  const bg = node('bg', canvas, 0, 0);
  ui(bg, 720, 1280);
  comp(bg, {
    __type__: 'cc.Sprite',
    _name: '',
    _srcBlendFactor: 2,
    _dstBlendFactor: 4,
    _color: { __type__: 'cc.Color', r: 245, g: 237, b: 224, a: 255 },
    _sharedMaterial: null,
    _spriteFrame: { __uuid__: BUILTIN, __expectedType__: 'cc.SpriteFrame' },
    _type: 0,
    _fillType: 0,
    _sizeMode: 0,
    _fillCenter: { __type__: 'cc.Vec2', x: 0, y: 0 },
    _fillStart: 0,
    _fillRange: 0,
    _isTrimmedMode: true,
    _useGrayscale: false,
    _atlas: null,
    _id: 'bg_sprite',
  });

  const api = { node, ui, sprite, colorSprite, label, script, comp, objs, canvas };
  const rootId = fill(api);

  const lib = node('P0SpriteRefs', rootId, 0, 0, false);
  ui(lib, 4, 4);
  const lobbyOnly = objs[rootId]._name === 'LobbyRoot';
  const rootName = objs[rootId]._name;
  const battleOnly = rootName === 'BattleHUD';
  const heroOnly = rootName === 'HeroSelectRoot';
  const battleJpgs = new Set(['bg_battle.jpg', 'bg_settle.jpg']);
  const heroJpgs = new Set(['bg_hero_select.jpg']);
  for (const file of Object.keys(INDEX).sort()) {
    if (
      file.endsWith('.jpg') &&
      !lobbyOnly &&
      !(battleOnly && battleJpgs.has(file)) &&
      !(heroOnly && heroJpgs.has(file))
    ) {
      continue;
    }
    const child = node(file, lib, 0, 0, true);
    const size = INDEX[file];
    sprite(child, size.spriteFrame, size.width, size.height);
  }
  if (lobbyOnly) {
    for (const file of Object.keys(CAMP).sort()) {
      const child = node(file, lib, 0, 0, true);
      const size = CAMP[file];
      sprite(child, size.spriteFrame, size.width, size.height);
    }
  }
  const camNode = node('UICamera_Canvas', canvas, 0, 0);
  const cam = comp(camNode, {
    __type__: 'cc.Camera',
    _name: '',
    __prefab: null,
    _projection: 0,
    _priority: 1073741824,
    _fov: 45,
    _fovAxis: 0,
    _orthoHeight: 640,
    _near: 1,
    _far: 2000,
    _color: { __type__: 'cc.Color', r: 0, g: 0, b: 0, a: 0 },
    _depth: 1,
    _stencil: 0,
    _clearFlags: 7,
    _rect: { x: 0, y: 0, width: 1, height: 1 },
    _aperture: 19,
    _shutter: 7,
    _iso: 0,
    _screenScale: 1,
    _visibility: 42467328,
    _targetTexture: null,
    _id: 'ui_camera',
  });
  comp(canvas, {
    __type__: 'cc.UITransform',
    _name: 'Canvas<UITransform>',
    _priority: 0,
    _contentSize: { __type__: 'cc.Size', width: 720, height: 1280 },
    _anchorPoint: { __type__: 'cc.Vec2', x: 0.5, y: 0.5 },
    _id: 'canvas_ui',
  });
  comp(canvas, {
    __type__: 'cc.Canvas',
    _name: 'Canvas<Canvas>',
    _priority: 0,
    _targetTexture: null,
    _clearFlag: 7,
    _color: { __type__: 'cc.Color', r: 0, g: 0, b: 0, a: 0 },
    _renderMode: 0,
    _id: 'canvas_canvas',
    _cameraComponent: { __id__: cam },
    _alignCanvasWithScreen: true,
  });
  comp(canvas, {
    __type__: 'cc.Widget',
    _alignFlags: 45,
    _target: null,
    _left: 0,
    _right: 0,
    _top: 0,
    _bottom: 0,
    _horizontalCenter: 0,
    _verticalCenter: 0,
    _isAbsLeft: true,
    _isAbsRight: true,
    _isAbsTop: true,
    _isAbsBottom: true,
    _isAbsHorizontalCenter: true,
    _isAbsVerticalCenter: true,
    _originalWidth: 0,
    _originalHeight: 0,
    _alignMode: 2,
    _lockFlags: 0,
  });

  const globals = add({
    __type__: 'cc.SceneGlobals',
    ambient: null,
    _skybox: null,
    shadows: null,
  });
  const ambient = add({
    __type__: 'cc.AmbientInfo',
    _skyColor: { __type__: 'cc.Vec4', x: 0.2, y: 0.5019607843137255, z: 0.8, w: 0.520833125 },
    _skyIllum: 20000,
    _groundAlbedo: { __type__: 'cc.Vec4', x: 0.2, y: 0.2, z: 0.2, w: 1 },
    _skyColorLDR: { __type__: 'cc.Vec4', x: 0.2, y: 0.5019607843137255, z: 0.8, w: 0.520833125 },
    _skyColorHDR: { __type__: 'cc.Vec4', x: 0.2, y: 0.5019607843137255, z: 0.8, w: 0.520833125 },
    _groundAlbedoLDR: { __type__: 'cc.Vec4', x: 0.2, y: 0.2, z: 0.2, w: 1 },
    _groundAlbedoHDR: { __type__: 'cc.Vec4', x: 0.2, y: 0.2, z: 0.2, w: 1 },
    _skyIllumLDR: 0.78125,
    _skyIllumHDR: 20000,
  });
  const sky = add({
    __type__: 'cc.SkyboxInfo',
    _envmap: null,
    _enabled: false,
    _useHDR: true,
    _envmapLDR: null,
    _envmapHDR: null,
    _diffuseMapLDR: null,
    _diffuseMapHDR: null,
    _envLightingType: 0,
  });
  const shadows = add({
    __type__: 'cc.ShadowsInfo',
    _enabled: false,
    _normal: { __type__: 'cc.Vec3', x: 0, y: 1, z: 0 },
    _distance: 0,
    _shadowColor: { __type__: 'cc.Color', r: 0, g: 0, b: 0, a: 76 },
  });
  objs[globals].ambient = { __id__: ambient };
  objs[globals]._skybox = { __id__: sky };
  objs[globals].shadows = { __id__: shadows };
  objs[sceneId]._globals = { __id__: globals };
  const prefab = add({ __type__: 'cc.PrefabInfo', fileId: 'p0-scene' });
  objs[sceneId]._prefab = { __id__: prefab };

  for (const obj of objs) {
    const visit = (value) => {
      if (!value || typeof value !== 'object') {
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      if (Object.prototype.hasOwnProperty.call(value, '__id__')) {
        const id = value.__id__;
        if (typeof id !== 'number' || !objs[id]) {
          throw new Error(`bad ref ${id}`);
        }
      }
      Object.values(value).forEach(visit);
    };
    visit(obj);
  }
  return objs;
}

function visual(mainlineIndex, stage, boss) {
  if (mainlineIndex > stage) {
    return 'locked';
  }
  if (mainlineIndex < stage) {
    return 'cleared';
  }
  return boss ? 'boss' : 'current';
}

const NODE_FILE = {
  locked: 'ui_level_node_locked.png',
  current: 'ui_level_node_current.png',
  cleared: 'ui_level_node_cleared.png',
  boss: 'ui_level_node_boss.png',
};

function heroUnlockedAt(hero, stage) {
  const unlock = hero.unlock || { type: 'default' };
  if (unlock.type === 'stage') {
    return stage >= (unlock.stage || 99);
  }
  if (unlock.type === 'stageGift') {
    return stage >= (unlock.stage || 99);
  }
  if (unlock.type === 'locked') {
    return false;
  }
  return true;
}

function selectCards() {
  const stage = 1;
  const max = stage >= 8 ? 2 : 1;
  let picked = 0;
  return HEROES.map((hero) => {
    const locked = !heroUnlockedAt(hero, stage);
    const selected = !locked && picked < max;
    if (selected) {
      picked += 1;
    }
    const state = locked ? 'locked' : selected ? 'selected' : 'normal';
    const file =
      state === 'locked'
        ? 'ui_card_hero_locked.png'
        : state === 'selected'
          ? 'ui_card_hero_selected.png'
          : 'ui_card_hero_normal.png';
    const reason = locked ? hero.unlock?.reason || '未解锁' : '';
    return { ...hero, locked, selected, file, reason, rarity: hero.rarity || 'N' };
  });
}

function buildLobby(api) {
  const boot = api.node('GameBootstrap', api.canvas, 0, 0);
  api.ui(boot, 8, 8);
  api.script(boot, CID.bootstrap);
  const root = api.node('LobbyRoot', api.canvas, 0, 0);
  api.ui(root, 720, 1280);
  api.script(root, CID.lobby);
  const skyFile = 'bg_camp_sky.jpg';
  const sky = api.node('CampSky', root, 0, 0);
  api.sprite(sky, campSf(skyFile), CAMP[skyFile].width, CAMP[skyFile].height);
  const header = api.node('HeaderBar', root, 0, 0);
  api.ui(header, 720, 200);
  const title = api.node('TitleLabel', header, LAYOUT.headerTitle[0], LAYOUT.headerTitle[1]);
  api.label(title, '英雄营地', 28, 320);
  const pills = [
    ['level', 'icon_res_level.png', '等级', '8'],
    ['wood', 'icon_res_wood.png', '木材', '1200'],
    ['ore', 'icon_res_ore.png', '矿石', '340'],
  ];
  pills.forEach(([id, icon, kind, text], index) => {
    const at = LAYOUT.pills[index];
    const pill = api.node(`Pill_${id}`, header, at[0], at[1]);
    api.sprite(pill, sf('ui_pill_res_bg.png'), INDEX['ui_pill_res_bg.png'].width, INDEX['ui_pill_res_bg.png'].height);
    const iconNode = api.node('Icon', pill, LAYOUT.pillIcon[0], LAYOUT.pillIcon[1]);
    api.sprite(iconNode, sf(icon), 36, 36);
    const kindNode = api.node('KindLabel', pill, LAYOUT.pillKind[0], LAYOUT.pillKind[1]);
    api.label(kindNode, kind, 12, 72, 18, 0);
    const value = api.node('ValueLabel', pill, LAYOUT.pillLabel[0], LAYOUT.pillLabel[1]);
    api.label(value, text, 16, 84, 24, 0);
  });
  const content = api.node('ContentRoot', root, 0, 0);
  api.ui(content, 720, 860);
  const adventure = api.node('Panel_Adventure', content, 0, 0, false);
  api.ui(adventure, 720, 700);
  const pad = api.node('ChapterPad', adventure, LAYOUT.chapterPad.pos[0], LAYOUT.chapterPad.pos[1]);
  const chapterBg = 'bg_adventure_ch1.jpg';
  api.sprite(pad, sf(chapterBg), LAYOUT.chapterPad.size[0], LAYOUT.chapterPad.size[1]);
  const padCaption = api.node('Caption', pad, LAYOUT.chapterPad.caption[0], LAYOUT.chapterPad.caption[1]);
  api.label(padCaption, LEVEL_INDEX.chapterName, 22, 280);
  const [nodeW, nodeH] = LAYOUT.levelNodeSize;
  LEVEL_INDEX.levels.forEach((entry, index) => {
    const level = readJson(`assets/configs/levels/${entry.file}`);
    const at = LAYOUT.levelNodes[index];
    const state = visual(level.mainlineIndex, 1, entry.kind === 'boss');
    const file = NODE_FILE[state];
    const item = api.node(`LevelNode_${entry.id}`, adventure, at[0], at[1]);
    api.sprite(item, sf(file), nodeW, nodeH);
    const cap = api.node('Caption', item, LAYOUT.levelCaption[0], LAYOUT.levelCaption[1]);
    api.label(cap, String(level.mainlineIndex), 18, 80);
  });
  const camp = api.node('Panel_Camp', content, 0, 0, true);
  api.ui(camp, 720, 700);
  const ground = api.node('CampGround', camp, LAYOUT.campGround.pos[0], LAYOUT.campGround.pos[1], false);
  api.colorSprite(ground, hexRgb(LAYOUT.campGround.color), LAYOUT.campGround.size[0], LAYOUT.campGround.size[1]);
  const buildingCaption = {
    Building_MainHall: '主殿',
    Building_Barracks: '兵营',
    Building_Tavern: '酒馆',
    Building_Blacksmith: '铁匠铺',
    Building_Warehouse: '仓库',
  };
  LAYOUT.buildings.forEach(([name, x, y]) => {
    const file = CAMP_FILE[name];
    const art = CAMP[file];
    const item = api.node(name, camp, x, y);
    api.ui(item, art.width, art.height + 64);
    const standee = api.node('Standee', item, 0, 0);
    api.sprite(standee, art.spriteFrame, art.width, art.height);
    const capY = (typeof art.foot === 'number' ? art.foot : -Math.round(art.height / 2)) - 16;
    const cap = api.node('Caption', item, 0, capY);
    api.label(cap, buildingCaption[name], 22, 160);
    if (name === 'Building_Blacksmith') {
      const lock = api.node('LockIcon', item, 0, 8, true);
      api.sprite(lock, sf('icon_lock.png'), INDEX['icon_lock.png'].width, INDEX['icon_lock.png'].height);
      const reason = api.node('LockLabel', item, 0, capY - 24);
      api.label(reason, '第10关后开启', 16, 180);
    }
    if (name === 'Building_MainHall') {
      const upgrade = api.node('UpgradeLabel', item, 0, -150, false);
      api.label(upgrade, '', 16, 220);
    }
  });
  const deploy = api.node('Btn_Deploy', camp, LAYOUT.campDeploy.pos[0], LAYOUT.campDeploy.pos[1]);
  api.colorSprite(deploy, hexRgb(LAYOUT.campDeploy.color), LAYOUT.campDeploy.size[0], LAYOUT.campDeploy.size[1]);
  const deployCap = api.node('Caption', deploy, 0, 0);
  api.label(deployCap, LAYOUT.campDeploy.caption, 24, 200);
  const hero = api.node('Panel_Hero', content, 0, 0, false);
  api.ui(hero, 720, 700);
  const heroHint = api.node('HeroHint', hero, LAYOUT.heroRoster.hint[0], LAYOUT.heroRoster.hint[1]);
  api.label(heroHint, '卡壳占位，立绘下批替换', 20, 360);
  HEROES.forEach((heroDef, index) => {
    const at = LAYOUT.heroRoster.slots[index];
    if (!at) {
      return;
    }
    const locked = !heroUnlockedAt(heroDef, 1);
    const file = locked ? 'ui_card_hero_locked.png' : 'ui_card_hero_normal.png';
    const reason = locked ? heroDef.unlock?.reason || '未解锁' : '';
    const [w, h] = LAYOUT.heroRoster.size;
    const item = api.node(`HeroRow_${heroDef.id}`, hero, at[0], at[1]);
    api.sprite(item, sf(file), w, h);
    const badgeFile = `badge_element_${heroDef.element}.png`;
    const badge = api.node('Badge', item, LAYOUT.heroRoster.badge[0], LAYOUT.heroRoster.badge[1]);
    api.sprite(badge, sf(badgeFile), INDEX[badgeFile].width, INDEX[badgeFile].height);
    const lock = api.node('LockIcon', item, LAYOUT.heroRoster.lock[0], LAYOUT.heroRoster.lock[1], locked);
    api.sprite(lock, sf('icon_lock.png'), INDEX['icon_lock.png'].width, INDEX['icon_lock.png'].height);
    const rarity = api.node('RarityLabel', item, LAYOUT.heroRoster.rarity[0], LAYOUT.heroRoster.rarity[1]);
    api.label(rarity, heroDef.rarity || 'N', 16, 48);
    const name = api.node('NameLabel', item, LAYOUT.heroRoster.name[0], LAYOUT.heroRoster.name[1]);
    api.label(name, locked ? `${heroDef.name}\n${reason}` : heroDef.name, 18, 140);
  });
  const tabs = api.node('TabBar', root, 0, 0);
  api.ui(tabs, 720, 140);
  const tabPlate = api.node('TabPlate', tabs, 0, LAYOUT.tabs[1][1]);
  api.colorSprite(tabPlate, hexRgb('#E7D3B0'), 720, 120);
  const tabFiles = {
    adventure: 'ui_tab_adventure_off.png',
    camp: 'ui_tab_camp_on.png',
    hero: 'ui_tab_hero_off.png',
  };
  const captions = { adventure: '冒险', camp: '营地', hero: '英雄' };
  ['adventure', 'camp', 'hero'].forEach((tab, index) => {
    const at = LAYOUT.tabs[index];
    const item = api.node(`Tab_${tab}`, tabs, at[0], at[1]);
    api.ui(item, 120, 100);
    const icon = api.node('Icon', item, 0, 16);
    const file = tabFiles[tab];
    api.sprite(icon, sf(file), INDEX[file].width, INDEX[file].height);
    const cap = api.node('Caption', item, 0, -46);
    api.label(cap, captions[tab], 18, 80);
  });
  return root;
}

function smithChildren(api, overlay) {
  api.sprite(overlay, sf('ui_panel_smith.png'), INDEX['ui_panel_smith.png'].width, INDEX['ui_panel_smith.png'].height);
  const title = api.node('TitleLabel', overlay, LAYOUT.smith.title[0], LAYOUT.smith.title[1]);
  api.label(title, '铁匠铺 · 首败免费强化', 22, 420);
  [
    ['Buff_ExtraStep', 'icon_buff_extra_step.png'],
    ['Buff_StartBomb', 'icon_buff_start_bomb.png'],
  ].forEach(([name, file], index) => {
    const at = LAYOUT.smith.buffs[index];
    const item = api.node(name, overlay, at[0], at[1]);
    api.sprite(item, sf(file), INDEX[file].width, INDEX[file].height);
  });
  const go = api.node('Btn_SmithGo', overlay, LAYOUT.smith.go[0], LAYOUT.smith.go[1]);
  api.sprite(go, sf('ui_btn_smith_go.png'), INDEX['ui_btn_smith_go.png'].width, INDEX['ui_btn_smith_go.png'].height);
  const skip = api.node('Btn_SmithSkip', overlay, LAYOUT.smith.skip[0], LAYOUT.smith.skip[1]);
  api.sprite(skip, sf('ui_btn_smith_skip.png'), INDEX['ui_btn_smith_skip.png'].width, INDEX['ui_btn_smith_skip.png'].height);
}

function buildHero(api) {
  const root = api.node('HeroSelectRoot', api.canvas, 0, 0);
  api.ui(root, 720, 1280);
  api.script(root, CID.hero);
  const selectBg = api.node('HeroSelectBg', root, 0, 0);
  api.sprite(selectBg, sf('bg_hero_select.jpg'), 720, 1280);
  const title = api.node('TitleLabel', root, LAYOUT.heroSelect.title[0], LAYOUT.heroSelect.title[1]);
  api.label(title, '选择出战', 28, 320);
  const [barW, barH] = LAYOUT.heroSelect.resonanceSize;
  const bar = api.node('ResonanceHint', root, LAYOUT.heroSelect.resonance[0], LAYOUT.heroSelect.resonance[1]);
  api.colorSprite(bar, hexRgb(LAYOUT.heroSelect.resonanceColor), barW, barH);
  const hint = api.node('HintLabel', bar, 0, 0);
  api.label(hint, '烬蕊 · 火 · 共鸣红 · 消红加速攒怒\n暂未开放双人共鸣', 18, barW - 32, barH - 8);
  const status = api.node('StatusLabel', root, LAYOUT.heroSelect.status[0], LAYOUT.heroSelect.status[1]);
  api.label(status, '可选 1 名英雄 · 已选 1/1', 20, 480);
  const grid = api.node('HeroGrid', root, 0, 0);
  api.ui(grid, 700, 640);
  const [cardW, cardH] = LAYOUT.heroSelect.cardSize;
  selectCards().forEach((card, index) => {
    const at = LAYOUT.heroSelect.cards[index];
    if (!at) {
      return;
    }
    const item = api.node(`HeroCard_${index}`, grid, at[0], at[1]);
    api.sprite(item, sf(card.file), cardW, cardH);
    const badgeFile = `badge_element_${card.element}.png`;
    const badge = api.node('Badge', item, LAYOUT.heroSelect.badge[0], LAYOUT.heroSelect.badge[1]);
    api.sprite(badge, sf(badgeFile), 28, 28);
    const rarity = api.node('RarityLabel', item, LAYOUT.heroSelect.rarity[0], LAYOUT.heroSelect.rarity[1]);
    api.label(rarity, card.rarity, 18, 48);
    const lock = api.node('LockIcon', item, LAYOUT.heroSelect.lock[0], LAYOUT.heroSelect.lock[1], card.locked);
    api.sprite(lock, sf('icon_lock.png'), INDEX['icon_lock.png'].width, INDEX['icon_lock.png'].height);
    const name = api.node('NameLabel', item, LAYOUT.heroSelect.name[0], LAYOUT.heroSelect.name[1]);
    api.label(name, card.locked ? `${card.name}\n${card.reason}` : card.name, 18, 140);
  });
  const confirm = api.node('Btn_Confirm', root, LAYOUT.heroSelect.confirm[0], LAYOUT.heroSelect.confirm[1]);
  api.sprite(
    confirm,
    sf('ui_btn_confirm_deploy.png'),
    INDEX['ui_btn_confirm_deploy.png'].width,
    INDEX['ui_btn_confirm_deploy.png'].height,
  );
  const confirmCap = api.node('Caption', confirm, 0, 0);
  api.label(confirmCap, '出战', 32, 200, 48);
  const overlay = api.node('Overlay_Blacksmith', root, 0, 20, false);
  api.script(overlay, CID.smith);
  smithChildren(api, overlay);
  return root;
}

function mountPortrait(api, parent, name, x, y, active) {
  const node = api.node(name, parent, x, y, active);
  api.ui(node, 120, 168);
  const frame = api.node('Frame', node, 0, 28);
  api.sprite(frame, sf(active ? 'ui_card_hero_selected.png' : 'ui_card_hero_normal.png'), 96, 108);
  const face = INDEX['portrait_jinrui.png'];
  const portrait = api.node('Portrait', node, 0, 28, active);
  api.sprite(portrait, face.spriteFrame, 88, 104);
  const badge = api.node('Badge', node, -28, 58);
  api.sprite(badge, sf('badge_element_fire.png'), 28, 28);
  const caption = api.node('Name', node, 0, -40);
  api.label(caption, active ? '烬蕊' : '', 16, 100);
  const rage = api.node('Rage', node, 0, -58);
  api.label(rage, active ? '怒气 0/8' : '', 14, 110);
  const track = api.node('RageTrack', node, 0, -76);
  api.colorSprite(track, hexRgb('#6B4F2A'), 96, 12);
  const bar = api.node('RageBar', node, -48, -76);
  api.colorSprite(bar, hexRgb('#E8B84A'), active ? 4 : 0, 12);
  return node;
}

function bakeBoard(api, tileRoot, boardW, boardH) {
  const gemFiles = ['gem_fire.png', 'gem_ice.png', 'gem_wind.png', 'gem_light.png', 'gem_dark.png'];
  const cols = 8;
  const rows = 8;
  const cell = Math.min(boardW / cols, boardH / rows);
  const originX = -((cols - 1) * cell) / 2;
  const originY = ((rows - 1) * cell) / 2;
  const spritePx = Math.floor(cell * 0.9);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const tile = api.node(`Tile_${r}_${c}`, tileRoot, originX + c * cell, originY - r * cell);
      api.ui(tile, cell, cell);
      const gemFile = r === 3 && c === 3 ? 'obs_box.png' : gemFiles[(r * 2 + c) % gemFiles.length];
      const gem = api.node('Gem', tile, 0, 0);
      api.sprite(gem, BOARD[gemFile].spriteFrame, spritePx, spritePx);
      if (r === 1 && c === 2) {
        const overlay = api.node('Overlay', tile, 0, 0);
        api.sprite(overlay, BOARD['obs_ice_1.png'].spriteFrame, spritePx, spritePx);
      } else if (r === 4 && c === 5) {
        const overlay = api.node('Overlay', tile, 0, 0);
        api.sprite(overlay, BOARD['obs_chain.png'].spriteFrame, spritePx, spritePx);
      }
    }
  }
}

function buildBattle(api) {
  const root = api.node('BattleHUD', api.canvas, 0, 0);
  api.ui(root, 720, 1280);
  api.script(root, CID.battle);
  const battleBg = api.node('BattleBg', root, 0, 0);
  api.sprite(battleBg, sf('bg_battle.jpg'), 720, 1280);
  const b = LAYOUT.battle;
  const level = api.node('LevelLabel', root, b.level[0], b.level[1]);
  api.label(level, '主线 · 第 1 关', 24, 520);
  const moves = api.node('MoveLabel', root, b.moves[0], b.moves[1]);
  api.label(moves, '步数 20', 22, 240);
  const pause = api.node('Btn_Pause', root, b.pause[0], b.pause[1]);
  api.colorSprite(pause, hexRgb('#E8B84A'), 120, 48);
  const pauseCap = api.node('Caption', pause, 0, 0);
  api.label(pauseCap, '暂停', 20, 96);
  const objective = api.node('ObjectiveLabel', root, b.objective[0], b.objective[1]);
  api.label(objective, '收集火焰 0/8', 22, 640, 48);
  const flame = api.node('Hint_CollectFlame', root, b.flameHint[0], b.flameHint[1], false);
  api.sprite(flame, sf('ui_hint_collect_flame.png'), INDEX['ui_hint_collect_flame.png'].width, INDEX['ui_hint_collect_flame.png'].height);
  const boss = api.node('BossHpLabel', root, b.boss[0], b.boss[1]);
  api.label(boss, '', 20, 240);
  const [boardW, boardH] = b.boardSize;
  const board = api.node('BoardContainer', root, b.board[0], b.board[1]);
  api.ui(board, boardW, boardH);
  api.script(board, CID.board);
  const plate = api.node('BoardPlate', board, 0, 0);
  api.colorSprite(plate, hexRgb('#E4D2B0'), boardW, boardH);
  const tileRoot = api.node('TileRoot', board, 0, 0);
  api.ui(tileRoot, boardW, boardH);
  bakeBoard(api, tileRoot, boardW, boardH);
  mountPortrait(api, root, 'HeroAvatar_Left', b.avatarL[0], b.avatarL[1], true);
  mountPortrait(api, root, 'HeroAvatar_Right', b.avatarR[0], b.avatarR[1], false);
  const skill = api.node('Btn_Skill', root, b.skill[0], b.skill[1]);
  api.colorSprite(skill, hexRgb('#A8A29E'), 520, 64);
  const skillCap = api.node('Caption', skill, 0, 0);
  api.label(skillCap, '烬蕊技能 · 火花弹', 20, 480);
  const boardRefs = api.node('BoardSpriteRefs', root, 0, 3200, true);
  api.ui(boardRefs, 4, 4);
  for (const file of Object.keys(BOARD).sort()) {
    const child = api.node(file, boardRefs, 0, 0, true);
    api.sprite(child, BOARD[file].spriteFrame, BOARD[file].width, BOARD[file].height);
  }
  const settle = api.node('Overlay_Settle', root, 0, 20, false);
  api.ui(settle, 640, 720);
  const settleBg = api.node('SettleBg', settle, 0, 0);
  api.sprite(settleBg, sf('bg_settle.jpg'), 720, 1280);
  const panel = api.node('SettlePanel', settle, 0, 0);
  api.sprite(panel, sf('ui_settle_panel.png'), INDEX['ui_settle_panel.png'].width, INDEX['ui_settle_panel.png'].height);
  const title = api.node('SettleTitle', settle, b.settleTitle[0], b.settleTitle[1]);
  api.sprite(title, sf('ui_settle_title_lose.png'), INDEX['ui_settle_title_lose.png'].width, INDEX['ui_settle_title_lose.png'].height);
  const drops = [
    ['Drop_Exp', 'icon_drop_exp.png'],
    ['Drop_Shard', 'icon_drop_shard.png'],
    ['Drop_Wood', 'icon_drop_wood.png'],
    ['Drop_Ore', 'icon_drop_ore.png'],
  ];
  drops.forEach(([name, file], index) => {
    const at = b.drops[index];
    const item = api.node(name, settle, at[0], at[1]);
    api.sprite(item, sf(file), INDEX[file].width, INDEX[file].height);
  });
  const buttons = [
    ['Btn_NextLevel', 'ui_btn_next_level.png'],
    ['Btn_ToCamp', 'ui_btn_to_camp.png'],
    ['Btn_ToUpgrade', 'ui_btn_to_upgrade.png'],
  ];
  buttons.forEach(([name, file], index) => {
    const at = b.settleButtons[index];
    const item = api.node(name, settle, at[0], at[1]);
    api.sprite(item, sf(file), INDEX[file].width, INDEX[file].height);
  });
  const smith = api.node('Overlay_Blacksmith', root, 0, 20, false);
  api.script(smith, CID.smith);
  smithChildren(api, smith);
  const winRef = api.node('SettleTitleWinRef', settle, 0, 400, false);
  api.sprite(winRef, sf('ui_settle_title_win.png'), INDEX['ui_settle_title_win.png'].width, INDEX['ui_settle_title_win.png'].height);
  return root;
}

const scenes = {
  'assets/scenes/Lobby.scene': buildLobby,
  'assets/scenes/HeroSelect.scene': buildHero,
  'assets/scenes/Battle.scene': buildBattle,
};

const only = process.argv[2];
for (const [rel, fill] of Object.entries(scenes)) {
  if (only && !rel.endsWith(only)) {
    continue;
  }
  const data = makeScene(fill);
  fs.writeFileSync(path.join(ROOT, rel), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`${rel} objects=${data.length}`);
}
