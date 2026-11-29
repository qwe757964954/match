import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Node } from 'cc';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import { ProgressRules } from '../../assets/scripts/domain/ProgressRules';
import heroesJson from '../../assets/resources/configs/heroes.json';
import main01 from '../../assets/resources/configs/levels/main_01.json';
import main10 from '../../assets/resources/configs/levels/main_10.json';
import { headerLine, LobbyShell } from '../../assets/scripts/lobby/LobbyShell';
import { resolveDefeatFlow, withSmithOfferConsumed } from '../../assets/scripts/lobby/DefeatFlow';
import { buildHeroSelectCards } from '../../assets/scripts/lobby/heroSelectCards';
import { getCampaignLevel, levelCollectsFlame, listCampaignLevels } from '../../assets/scripts/lobby/campaignLevels';
import { confirmDeploy, createRun, dismissSmith, finishBarracksTutorial, loseBattle, openSmith, selectLevel, winBattle } from '../../assets/scripts/lobby/runRoute';
import { buildCampBuildings } from '../../assets/scripts/lobby/lobbyPlay';
import { completeBarracksTutorial, resolveWinFlow } from '../../assets/scripts/lobby/campFlow';
import { visualForLevel } from '../../assets/scripts/ui/levelNodeVisual';
import { allMountedP0Files, headerResourceFiles, P0_SETTLE, P0_SMITH } from '../../assets/scripts/ui/p0UiMap';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';
import { compressUuid } from '../../tools/cocos-uuid.mjs';

const root = path.resolve(__dirname, '../..');

describe('P0 UI mount', () => {
  it('keeps the teaching protagonist named 烬蕊', () => {
    const readTree = (dir: string): string =>
      fs
        .readdirSync(dir, { withFileTypes: true })
        .map((entry) => {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            return readTree(full);
          }
          if (!/\.(ts|json|scene|prefab)$/.test(entry.name)) {
            return '';
          }
          return fs.readFileSync(full, 'utf8');
        })
        .join('\n');
    const blob = ['assets/resources/configs', 'assets/scripts', 'assets/scenes', 'assets/bundles'].map((rel) => readTree(path.join(root, rel))).join('\n');
    expect(blob).not.toMatch(/炽蕊|织蓝/);
    expect(blob).toContain('烬蕊');
  });

  it('keeps header resources to level, wood, and ore', () => {
    const files = headerResourceFiles();
    expect(files).toEqual(['icon_res_level.png', 'icon_res_wood.png', 'icon_res_ore.png', 'ui_pill_res_bg.png']);
    const line = headerLine(createDefaultProgress());
    expect(line).toContain('等级');
    expect(line).toContain('木材');
    expect(line).toContain('矿石');
    expect(line).not.toMatch(/金币|能量|gold|energy/i);
    const sources = [
      'assets/scripts/lobby/LobbyShell.ts',
      'assets/scripts/battle/BattleHudController.ts',
      'assets/scripts/ui/p0UiMap.ts',
    ]
      .map((file) => fs.readFileSync(path.join(root, file), 'utf8'))
      .join('\n');
    expect(sources).not.toMatch(/金币|能量/);
  });

  it('mounts every ui png, including the polished ore, lose title, and flame hint', () => {
    const onDisk = fs
      .readdirSync(path.join(root, 'assets/resources/textures/ui'))
      .filter((name) => name.endsWith('.png'))
      .sort();
    const mountedOnDisk = onDisk;
    expect(allMountedP0Files()).toEqual(mountedOnDisk);
    expect(Object.keys(spriteIndex).filter((name) => name.endsWith('.png')).sort()).toEqual(mountedOnDisk);
    expect(spriteIndex['bg_adventure_ch1.jpg']).toMatchObject({ width: 720, height: 960 });
    const chapterMeta = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/resources/textures/ui/bg_adventure_ch1.jpg.meta'), 'utf8'),
    );
    expect(chapterMeta.importer).toBe('image');
    expect(chapterMeta.userData.type).toBe('sprite-frame');
    expect(chapterMeta.userData.hasAlpha).toBe(false);
    expect(chapterMeta.files).toContain('.jpg');
    expect(chapterMeta.subMetas.f9941.importer).toBe('sprite-frame');
    expect(chapterMeta.uuid).toBe(spriteIndex['bg_adventure_ch1.jpg'].uuid);
    expect(fs.statSync(path.join(root, 'assets/resources/textures/ui/icon_res_ore.png')).size).toBe(spriteIndex['icon_res_ore.png'].bytes);
    expect(fs.statSync(path.join(root, 'assets/resources/textures/ui/icon_drop_ore.png')).size).toBe(7015);
    expect(fs.statSync(path.join(root, 'assets/resources/textures/ui/ui_settle_title_lose.png')).size).toBe(spriteIndex['ui_settle_title_lose.png'].bytes);
    expect(fs.statSync(path.join(root, 'assets/resources/textures/ui/ui_hint_collect_flame.png')).size).toBe(940);
    expect(P0_SETTLE.titleLose).toBe('ui_settle_title_lose.png');
    expect(P0_SETTLE.dropOre).toBe('icon_drop_ore.png');
    expect(P0_SETTLE.collectFlameHint).toBe('ui_hint_collect_flame.png');
    expect(P0_SMITH.panel).toBe('ui_panel_smith.png');
    expect(P0_SMITH.go).toBe('ui_btn_smith_go.png');
    expect(P0_SMITH.skip).toBe('ui_btn_smith_skip.png');
    for (const name of mountedOnDisk) {
      const meta = JSON.parse(fs.readFileSync(path.join(root, 'assets/resources/textures/ui', `${name}.meta`), 'utf8'));
      expect(meta.importer).toBe('image');
      expect(meta.userData.type).toBe('sprite-frame');
      expect(meta.subMetas.f9941.importer).toBe('sprite-frame');
      expect(meta.uuid).toBe(spriteIndex[name as keyof typeof spriteIndex].uuid);
    }
    const langgeMeta = JSON.parse(
      fs.readFileSync(path.join(root, 'assets/resources/textures/ui/icon_skill_langge.png.meta'), 'utf8'),
    );
    expect(langgeMeta.importer).toBe('image');
    expect(langgeMeta.userData.type).toBe('sprite-frame');
    expect(langgeMeta.uuid).toBe('1b5e6d0b-2f44-4bb9-afe7-b6b45cb26669');
    expect(langgeMeta.subMetas.f9941.userData.rawWidth).toBe(96);
    expect(langgeMeta.subMetas.f9941.userData.rawHeight).toBe(96);
    expect(fs.statSync(path.join(root, 'assets/resources/textures/ui/icon_skill_langge.png')).size).toBe(12352);
  });

  it('uses card, tab, and level-node sprites from the mounted set', () => {
    const progress = createDefaultProgress();
    const cards = buildHeroSelectCards(heroesJson.heroes, progress.mainlineStage, progress.unlockedHeroIds);
    expect(cards).toHaveLength(8);
    expect(cards.filter((card) => !card.locked).map((card) => card.heroId)).toEqual(['jinrui']);
    expect(cards.find((card) => card.heroId === 'jinrui')?.rarity).toBe('N');
    expect(cards.find((card) => card.heroId === 'langge')?.locked).toBe(true);
    expect(cards.find((card) => card.heroId === 'yaoguang')?.locked).toBe(true);
    expect(cards.map((card) => card.sprite)).toContain('ui_card_hero_selected.png');
    expect(cards.map((card) => card.sprite)).toContain('ui_card_hero_locked.png');
    expect(cards.some((card) => card.heroId === 'yingren_blade' && card.locked)).toBe(true);
    expect(visualForLevel({ mainlineIndex: 1, progressStage: 1, hasBossObjective: false })).toBe('current');
    expect(visualForLevel({ mainlineIndex: 3, progressStage: 1, hasBossObjective: true })).toBe('locked');
    expect(visualForLevel({ mainlineIndex: 3, progressStage: 3, hasBossObjective: true })).toBe('current');
    expect(visualForLevel({ mainlineIndex: 3, progressStage: 4, hasBossObjective: true })).toBe('cleared');
    const flame = listCampaignLevels().filter((level) => levelCollectsFlame(level)).map((level) => level.id);
    expect(flame).toContain('main_01');
    expect(flame).toContain('main_02');
    expect(flame).not.toContain('main_03');
    expect(flame).not.toContain('main_10');
  });
});

describe('lose flow', () => {
  it('walks select → battle → lose settlement → smith without spending progress', () => {
    expect(ProgressRules.firstDefeatBlacksmithStage).toBe(10);
    const base = { ...createDefaultProgress(), mainlineStage: 10 };
    let state = createRun(base);
    state = selectLevel(state, 'main_10');
    expect(state.phase).toBe('heroSelect');
    expect(state.levelId).toBe('main_10');
    state = confirmDeploy(state, ['jinrui', 'shuangling']);
    expect(state.phase).toBe('battle');
    state = loseBattle(state);
    expect(state.phase).toBe('settleLose');
    expect(state.settleTitle).toBe('ui_settle_title_lose.png');
    expect(state.smithOffer).toBe(true);
    expect(state.progress.mainlineStage).toBe(10);
    expect(state.progress.level).toBe(base.level);
    expect(state.progress.wood).toBe(base.wood);
    expect(state.progress.ore).toBe(base.ore);
    state = openSmith(state);
    expect(state.phase).toBe('smith');
    const retry = dismissSmith(state, true);
    expect(retry.phase).toBe('battle');
    expect(retry.progress.mainlineStage).toBe(10);
    expect(retry.progress.wood).toBe(base.wood);
    expect(retry.progress.ore).toBe(base.ore);
    expect(retry.progress.level).toBe(base.level);
    expect(retry.progress.firstDefeatBlacksmithUsed).toBe(true);
    const again = loseBattle(retry);
    expect(again.smithOffer).toBe(false);
    expect(again.progress.mainlineStage).toBe(10);
  });

  it('does not open the first-defeat smith before stage 10', () => {
    const progress = { ...createDefaultProgress(), mainlineStage: 9 };
    const flow = resolveDefeatFlow(progress, getCampaignLevel('main_09'));
    expect(flow.openBlacksmith).toBe(false);
    expect(flow.mainlineStage).toBe(9);
    expect(withSmithOfferConsumed(progress).mainlineStage).toBe(9);
    expect(withSmithOfferConsumed(progress).wood).toBe(progress.wood);
  });



  it('skip consumes the free smith quota without spending resources', () => {
    const base = { ...createDefaultProgress(), mainlineStage: 10 };
    let state = createRun(base);
    state = selectLevel(state, 'main_10');
    state = confirmDeploy(state, ['jinrui', 'shuangling']);
    state = loseBattle(state);
    expect(state.smithOffer).toBe(true);
    state = openSmith(state);
    const skipped = dismissSmith(state, false);
    expect(skipped.phase).toBe('lobby');
    expect(skipped.progress.firstDefeatBlacksmithUsed).toBe(true);
    expect(skipped.progress.wood).toBe(base.wood);
    expect(skipped.progress.ore).toBe(base.ore);
    expect(skipped.progress.mainlineStage).toBe(10);
    const again = loseBattle({ ...skipped, phase: 'battle', levelId: 'main_10' });
    expect(again.smithOffer).toBe(false);
  });

  it('forces barracks-only camp after clearing main_03, then returns to adventure', () => {
    let state = createRun({ ...createDefaultProgress(), mainlineStage: 3 });
    state = selectLevel(state, 'main_03');
    state = confirmDeploy(state, ['jinrui']);
    state = winBattle(state);
    expect(state.phase).toBe('settleWin');
    expect(state.forceCamp).toBe('barracksOnly');
    expect(state.progress.pendingBarracksOnly).toBe(true);
    expect(state.progress.mainlineStage).toBe(4);
    expect(state.progress.barracksTutorialDone).toBe(false);
    const buildings = buildCampBuildings(state.progress.mainlineStage, state.progress);
    expect(buildings.find((b) => b.nodeName === 'Building_Barracks')?.locked).toBe(false);
    expect(buildings.find((b) => b.nodeName === 'Building_Barracks')?.upgradeText).toBe('升 1 级');
    expect(buildings.find((b) => b.nodeName === 'Building_Tavern')?.lockText).toBe('先升兵营');
    expect(buildings.find((b) => b.nodeName === 'Building_Tavern')?.locked).toBe(true);
    const wood = state.progress.wood;
    const ore = state.progress.ore;
    state = finishBarracksTutorial(state);
    expect(state.progress.pendingBarracksOnly).toBe(false);
    expect(state.progress.barracksTutorialDone).toBe(true);
    expect(state.progress.barracksLevel).toBe(1);
    expect(state.progress.wood).toBe(wood + 60);
    expect(state.progress.ore).toBe(ore + 15);
    expect(completeBarracksTutorial(state.progress)).toBe(state.progress);
    expect(state.forceCamp).toBeNull();
    const after = buildCampBuildings(state.progress.mainlineStage, state.progress);
    expect(after.find((b) => b.nodeName === 'Building_Tavern')?.lockText).toBeNull();
  });

  it('plays smith narrative on main_10 clear without a second smith offer', () => {
    let state = createRun({ ...createDefaultProgress(), mainlineStage: 10 });
    state = selectLevel(state, 'main_10');
    state = confirmDeploy(state, ['jinrui', 'shuangling']);
    state = winBattle(state);
    expect(state.phase).toBe('settleWin');
    expect(state.smithNarrative).toBe(true);
    expect(state.smithOffer).toBe(false);
    expect(state.progress.smithNarrativeSeen).toBe(true);
    expect(state.progress.mainlineStage).toBe(11);
    expect(state.clearNarrative).toBeTruthy();
    const again = resolveWinFlow(state.progress, getCampaignLevel('main_10'));
    expect(again.smithNarrative).toBe(false);
  });

  it('keeps published level numbers', () => {
    expect(main01.moveLimit).toBe(20);
    expect(main10.moveLimit).toBe(22);
    expect(main10.loseFlow).toEqual({ openBlacksmith: true, preserveProgress: true });
    expect(main10.objectives[0].bossHp).toBe(18);
    const chapter1Moves = [20, 20, 21, 20, 26, 20, 19, 26, 19, 22];
    const all = listCampaignLevels();
    expect(all.slice(0, 10).map((level) => level.id)).toEqual([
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
    ]);
    expect(all.slice(0, 10).map((level) => level.moveLimit)).toEqual(chapter1Moves);
    expect(all.map((level) => level.id)).toEqual([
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
      'main_11',
      'main_12',
      'main_13',
      'main_14',
      'main_15',
      'main_16',
      'main_17',
      'main_18',
      'main_19',
      'main_20',
    ]);
    expect(all.slice(10).map((level) => level.moveLimit)).toEqual([22, 21, 26, 20, 21, 19, 19, 19, 20, 21]);
  });
});

describe('view prefabs reference P0 sprites', () => {
  it('compresses script uuids the way Creator 3.8 scenes do', () => {
    expect(compressUuid('5372d6f5-721e-43f6-b004-d30da1c8a9a0', false)).toBe('5372db1ch5D9rAE0w2hyKmg');
  });

  it('points lobby, hero, and battle views at the polished frames', () => {
    const lobbyMeta = JSON.parse(fs.readFileSync(path.join(root, 'assets/scripts/lobby/LobbyShell.ts.meta'), 'utf8'));
    const lobbyCid = compressUuid(lobbyMeta.uuid, false);
    const views = [
      'assets/bundles/lobby/LobbyView.prefab',
      'assets/bundles/hero/HeroSelectView.prefab',
      'assets/bundles/battle/BattleView.prefab',
    ];
    for (const viewPath of views) {
      const text = fs.readFileSync(path.join(root, viewPath), 'utf8');
      const scene = JSON.parse(text);
      expect(Array.isArray(scene)).toBe(true);
      for (const file of Object.keys(spriteIndex)) {
        const battleOnly = /^(ui_hud_objective|ui_skill_ring|icon_skill_(jinrui|langge|yaoguang|yanren|yingren))/.test(file);
        const lobbyOnly = /^(ui_bld_unlock_hint|ui_btn_camp_deploy|ui_tab_selected|icon_brief_(moves|party)|ui_brief_divider|ui_chapter_title_frost)\.png$/.test(file);
        if (!file.endsWith('.png') || (battleOnly && !viewPath.includes('/battle/')) || (lobbyOnly && !viewPath.includes('/lobby/'))) {
          continue;
        }
        const frame = spriteIndex[file as keyof typeof spriteIndex].spriteFrame;
        expect(text).toContain(frame);
      }
      expect(text).not.toMatch(/金币|能量/);
    }
    const lobby = fs.readFileSync(path.join(root, 'assets/bundles/lobby/LobbyView.prefab'), 'utf8');
    expect(lobby).toContain(lobbyCid);
    expect(lobby).toContain(spriteIndex['icon_res_ore.png'].spriteFrame);
    expect(lobby).toContain(spriteIndex['ui_tab_camp_on.png'].spriteFrame);
    const battle = fs.readFileSync(path.join(root, 'assets/bundles/battle/BattleView.prefab'), 'utf8');
    expect(battle).toContain(spriteIndex['ui_settle_title_lose.png'].spriteFrame);
    expect(battle).toContain(spriteIndex['ui_hint_collect_flame.png'].spriteFrame);
    expect(battle).toContain(spriteIndex['icon_drop_ore.png'].spriteFrame);
    expect(battle).toContain(spriteIndex['ui_panel_smith.png'].spriteFrame);
    const hero = fs.readFileSync(path.join(root, 'assets/bundles/hero/HeroSelectView.prefab'), 'utf8');
    expect(hero).toContain(spriteIndex['ui_card_hero_locked.png'].spriteFrame);
    expect(hero).toContain(spriteIndex['ui_btn_smith_go.png'].spriteFrame);
    expect(hero).toContain(spriteIndex['ui_btn_smith_skip.png'].spriteFrame);
    const chapterFrame = spriteIndex['bg_adventure_ch1.jpg'].spriteFrame;
    expect(lobby).toContain(chapterFrame);
    expect(battle).not.toContain(chapterFrame);
    expect(hero).not.toContain(chapterFrame);
  });
});

describe('scene teardown guards', () => {
  it('destroys the lobby after Cocos has cleared the adventure panel children', () => {
    const lobby = Object.assign(new LobbyShell(), { unschedule: () => {} });
    lobby.panelAdventure = new Node('Panel_Adventure');
    Object.defineProperty(lobby.panelAdventure, 'children', { value: null });
    expect(() => lobby.onDestroy()).not.toThrow();
  });

  it('LobbyShell onDestroy uses childByName so destroyed parents do not throw', () => {
    const src = fs.readFileSync(path.join(root, 'assets/scripts/lobby/LobbyShell.ts'), 'utf8');
    const block = src.match(/onDestroy\(\): void \{[\s\S]*?\n {2}\}/)?.[0] ?? '';
    expect(block).toContain('childByName(this.panelCamp');
    expect(block).not.toContain('getChildByName');
  });

  it('ShellWidgets childByName guards with isValid', () => {
    const src = fs.readFileSync(path.join(root, 'assets/scripts/ui/ShellWidgets.ts'), 'utf8');
    expect(src).toMatch(/export function childByName/);
    expect(src).toMatch(/isValid\(parent/);
  });

  it('ShellWidgets bindTap and unbindTap skip destroyed nodes', () => {
    const src = fs.readFileSync(path.join(root, 'assets/scripts/ui/ShellWidgets.ts'), 'utf8');
    expect(src).toMatch(/export function bindTap[\s\S]*?isValid\(node/);
    expect(src).toMatch(/export function unbindTap[\s\S]*?isValid\(node/);
  });
});

