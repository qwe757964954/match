import { describe, expect, it } from 'vitest';
import { countObstacleUnits, placeObstacles } from '../../assets/scripts/battle/board/placeObstacles';
import { TileElement, type BoardCell } from '../../assets/scripts/battle/board/BoardTypes';
import { isHeroUnlocked, heroUnlockReason } from '../../assets/scripts/domain/ProgressRules';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import {
  campaignChapterName,
  getCampaignLevel,
  listCampaignChapterLevels,
  listCampaignLevels,
} from '../../assets/scripts/lobby/campaignLevels';
import {
  buildAdventureNodes,
  buildCampBuildings,
  chapterPadCaption,
  palaceLightView,
  resolveCampBuildingClick,
  resolveLobbyTab,
  warehouseLightView,
} from '../../assets/scripts/lobby/lobbyPlay';
import { resolveDefeatFlow, withSmithOfferConsumed } from '../../assets/scripts/lobby/DefeatFlow';
import {
  confirmDeploy,
  createRun,
  finishShortCampBarracks,
  finishShortCampPalace,
  loseBattle,
  resolveLobbyLanding,
  selectLevel,
  winBattle,
} from '../../assets/scripts/lobby/runRoute';

function emptyBoard(rows = 8, cols = 8): BoardCell[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ element: TileElement.Fire, blocked: false })),
  );
}

describe('chapter 2 levels hang from the source table', () => {
  it('does not change published chapter 1 numbers', () => {
    const first = listCampaignLevels().filter((level) => level.mainlineIndex <= 10);
    expect(first.map((level) => level.moveLimit)).toEqual([20, 20, 21, 20, 26, 20, 19, 26, 19, 22]);
    expect(getCampaignLevel('main_10')?.objectives[0]?.bossHp).toBe(18);
  });

  it('hangs main_11–main_20 exact values', () => {
    const ch2 = listCampaignChapterLevels(11);
    expect(ch2.map((level) => level.id)).toEqual([
      'main_11', 'main_12', 'main_13', 'main_14', 'main_15',
      'main_16', 'main_17', 'main_18', 'main_19', 'main_20',
    ]);
    expect(ch2.map((level) => level.moveLimit)).toEqual([22, 21, 26, 20, 21, 19, 19, 19, 20, 21]);
    expect(ch2.every((level) => level.maxDeploy === 2)).toBe(true);

    const l11 = getCampaignLevel('main_11')!;
    expect(l11.objectives[0]).toMatchObject({ type: 'collectElement', element: 'ice', count: 12 });
    expect(l11.obstacles).toMatchObject({ iceCount: 6, chainCount: 0, boxCount: 0, portalCount: 0 });

    const l12 = getCampaignLevel('main_12')!;
    expect(l12.objectives[0]).toMatchObject({ type: 'collectElement', element: 'ice', count: 14 });
    expect(l12.obstacles).toMatchObject({ iceCount: 6, iceDoubleCount: 4 });

    const l13 = getCampaignLevel('main_13')!;
    expect(l13.objectives[0]).toMatchObject({ type: 'collectElement', element: 'ice', count: 10 });
    expect(l13.teaching?.giftHeroId).toBe('fengxing');
    expect(l13.deployHeroIds).toEqual(['jinrui', 'fengxing']);
    expect(l13.obstacles?.iceCount ?? 0).toBe(0);

    const l14 = getCampaignLevel('main_14')!;
    expect(l14.objectives[0]).toMatchObject({ type: 'collectElement', element: 'ice', count: 13 });
    expect(l14.obstacles).toMatchObject({ chainCount: 8, iceCount: 4 });

    const l15 = getCampaignLevel('main_15')!;
    expect(l15.objectives[0]).toMatchObject({ type: 'defeatBoss', bossId: 'frost_patrol', bossHp: 22 });
    expect(l15.obstacles).toMatchObject({ iceCount: 6, chainCount: 0 });
    expect(l15.postClear?.forceCamp).toBe('shortReturnWarehouse');

    const l16 = getCampaignLevel('main_16')!;
    expect(l16.objectives[0]).toMatchObject({ type: 'collectElement', element: 'ice', count: 15 });
    expect(l16.obstacles).toMatchObject({ boxCount: 2, boxDoubleCount: 1, iceCount: 0, chainCount: 0 });

    const l17 = getCampaignLevel('main_17')!;
    expect(l17.objectives[0]).toMatchObject({ type: 'collectElement', element: 'ice', count: 13 });
    expect(l17.obstacles).toMatchObject({ portalCount: 3, iceCount: 6 });

    const l18 = getCampaignLevel('main_18')!;
    expect(l18.objectives[0]).toMatchObject({ type: 'clearObstacle', count: 10 });
    expect(l18.obstacles).toMatchObject({ chainCount: 6, boxCount: 2, portalCount: 2 });

    const l19 = getCampaignLevel('main_19')!;
    expect(l19.objectives[0]).toMatchObject({ type: 'collectElement', element: 'ice', count: 12 });
    expect(l19.obstacles).toMatchObject({ portalCount: 3, chainCount: 4 });

    const l20 = getCampaignLevel('main_20')!;
    expect(l20.objectives[0]).toMatchObject({ type: 'defeatBoss', bossId: 'frost_lord', bossHp: 26 });
    expect(l20.obstacles).toMatchObject({ boxCount: 2, portalCount: 0 });
    expect(l20.obstacles?.iceDoubleCount ?? 0).toBe(0);
    expect(l20.loseFlow?.openBlacksmith).toBe(true);
    expect(l20.postClear?.forceCamp).toBe('shortReturnPalace');
    expect(l20.teaching?.giftHeroId).toBe('shuangyu');
  });

  it('places single ice at hp 1 and double ice at hp 2, leaving percent ice at hp 2', () => {
    const random = () => 0.1;
    const single = placeObstacles(emptyBoard(), getCampaignLevel('main_11')!, random);
    const ice = single.flat().filter((cell) => cell.obstacle === 'ice');
    expect(ice).toHaveLength(6);
    expect(ice.every((cell) => cell.obstacleHp === 1)).toBe(true);

    const mixed = placeObstacles(emptyBoard(), getCampaignLevel('main_12')!, random);
    const layered = mixed.flat().filter((cell) => cell.obstacle === 'ice');
    expect(layered.filter((cell) => cell.obstacleHp === 1)).toHaveLength(6);
    expect(layered.filter((cell) => cell.obstacleHp === 2)).toHaveLength(4);

    const boxes = placeObstacles(emptyBoard(), getCampaignLevel('main_16')!, random).flat().filter((cell) => cell.obstacle === 'box');
    expect(boxes).toHaveLength(2);
    expect(boxes.filter((cell) => cell.obstacleHp === 2)).toHaveLength(1);
    expect(boxes.filter((cell) => cell.obstacleHp === 1)).toHaveLength(1);

    const ch1 = getCampaignLevel('main_04')!;
    if ((ch1.obstacles?.icePercent ?? 0) > 0) {
      const percent = placeObstacles(emptyBoard(ch1.board.rows, ch1.board.cols), ch1, random);
      const ch1Ice = percent.flat().filter((cell) => cell.obstacle === 'ice');
      expect(ch1Ice.length).toBeGreaterThan(0);
      expect(ch1Ice.every((cell) => cell.obstacleHp === 2)).toBe(true);
    }

    const l18 = placeObstacles(emptyBoard(), getCampaignLevel('main_18')!, random);
    expect(countObstacleUnits(l18)).toBe(10);
  });

});

describe('adventure map is chapter-aware', () => {
  it('reuses ten slots and does not emit twenty nodes', () => {
    const ch1 = buildAdventureNodes(1);
    expect(ch1.map((node) => node.levelId)).toEqual([
      'main_01', 'main_02', 'main_03', 'main_04', 'main_05',
      'main_06', 'main_07', 'main_08', 'main_09', 'main_10',
    ]);
    const ch2 = buildAdventureNodes(11);
    expect(ch2).toHaveLength(10);
    expect(ch2.map((node) => node.levelId)).toEqual([
      'main_11', 'main_12', 'main_13', 'main_14', 'main_15',
      'main_16', 'main_17', 'main_18', 'main_19', 'main_20',
    ]);
    expect(ch2[0]).toMatchObject({ visual: 'current', enterable: true });
    expect(ch2.find((node) => node.levelId === 'main_15')?.visual).toBe('locked');
    expect(buildAdventureNodes(15).find((node) => node.levelId === 'main_15')).toMatchObject({
      visual: 'current',
      sprite: 'ui_level_node_current.png',
      enterable: true,
    });
    expect(chapterPadCaption(1)).toBe('营地初章');
    expect(campaignChapterName(1)).toBe('营地初章');
    expect(chapterPadCaption(11)).toBe('霜原');
    expect(campaignChapterName(20)).toBe('霜原');
  });
});

describe('hero gifts and camp light pages', () => {
  it('gifts 风行 at 13 and 霜羽 at 20, and keeps 影刃 locked until 25', () => {
    expect(isHeroUnlocked('fengxing', 12, [])).toBe(false);
    expect(heroUnlockReason('fengxing', 12, [])).toBe('通关第13关');
    expect(isHeroUnlocked('fengxing', 13, [])).toBe(true);
    expect(isHeroUnlocked('shuangyu', 19, [])).toBe(false);
    expect(heroUnlockReason('shuangyu', 19, [])).toBe('通关第20关');
    expect(isHeroUnlocked('shuangyu', 20, [])).toBe(true);
    expect(isHeroUnlocked('yingren_blade', 20, [])).toBe(false);
    expect(heroUnlockReason('yingren_blade', 20, [])).toBe('通关第25关');
    expect(isHeroUnlocked('yingren_blade', 25, [])).toBe(true);
  });

  it('keeps warehouse and palace closed until they are lit, and keeps the tavern closed', () => {
    const after = { ...createDefaultProgress(), barracksTutorialDone: true, mainlineStage: 11 };
    expect(resolveCampBuildingClick('Building_Warehouse', after)).toEqual({ type: 'toast', text: '未开放' });
    expect(resolveCampBuildingClick('Building_MainHall', after)).toEqual({ type: 'toast', text: '未开放' });
    expect(resolveCampBuildingClick('Building_Tavern', after)).toEqual({ type: 'toast', text: '未开放：委托与招募' });
    expect(resolveCampBuildingClick('Building_Warehouse', { ...after, warehouseLit: true })).toEqual({ type: 'openWarehouse' });
    expect(resolveCampBuildingClick('Building_MainHall', { ...after, warehouseLit: true })).toEqual({ type: 'toast', text: '未开放' });
    expect(resolveCampBuildingClick('Building_MainHall', { ...after, warehouseLit: true, palaceLevel: 1 })).toEqual({ type: 'openPalace' });
    const warehouse = warehouseLightView(after);
    expect(warehouse.title).toBe('仓库');
    expect(warehouse.lines).toEqual([
      `木材 ${after.wood}`,
      `矿石 ${after.ore}`,
      '符文 0',
      '每日材料本（未开放）',
    ]);
    const palace = palaceLightView(after);
    expect(palace.title).toBe('主殿');
    expect(palace.lines[0]).toBe(`营地等级 ${after.level}`);
    expect(palace.lines[2]).toBe('战力上限随营地等级提升');
  });
});

describe('short return after L15 and L20', () => {
  it('lands camp after L15, lights the warehouse, and rewards the confirmed barracks upgrade', () => {
    let state = createRun({ ...createDefaultProgress(), mainlineStage: 15, barracksTutorialDone: true, barracksLevel: 1 });
    state = selectLevel(state, 'main_15');
    state = confirmDeploy(state, ['jinrui', 'shuangling']);
    state = winBattle(state);
    expect(state.forceCamp).toBe('shortReturn');
    expect(state.progress.pendingShortCamp).toBe('warehouse');
    expect(state.progress.warehouseLit).toBe(true);
    expect(state.progress.pendingBarracksLevelUp).toBe(true);
    expect(state.progress.mainlineStage).toBe(16);
    expect(resolveLobbyLanding(state).tab).toBe('camp');
    expect(resolveLobbyTab(false, 'adventure', state.progress.pendingShortCamp)).toEqual({
      tab: 'camp',
      toast: '先点兵营升级',
    });
    expect(resolveCampBuildingClick('Building_Warehouse', state.progress)).toEqual({ type: 'openWarehouse' });
    expect(resolveCampBuildingClick('Building_Barracks', state.progress)).toEqual({ type: 'openBarracksBrief', milestone: 2 });
    expect(resolveCampBuildingClick('Building_Tavern', state.progress)).toEqual({ type: 'toast', text: '先点兵营升级' });
    const buildings = buildCampBuildings(state.progress.mainlineStage, state.progress);
    expect(buildings.find((item) => item.nodeName === 'Building_Barracks')?.upgradeText).toBe('升 1 级');
    const after = finishShortCampBarracks(state);
    expect(after.progress.pendingShortCamp).toBeNull();
    expect(after.progress.pendingBarracksLevelUp).toBe(false);
    expect(after.progress.barracksLevel).toBe(2);
    expect(after.progress.wood).toBe(state.progress.wood + 100);
    expect(after.progress.ore).toBe(state.progress.ore + 30);
    expect(finishShortCampBarracks(after).progress).toBe(after.progress);
    expect(after.forceCamp).toBeNull();
    expect(after.progress.warehouseLit).toBe(true);
    expect(resolveCampBuildingClick('Building_Warehouse', after.progress)).toEqual({ type: 'openWarehouse' });
    expect(resolveCampBuildingClick('Building_MainHall', after.progress)).toEqual({ type: 'toast', text: '未开放' });
    const replay = winBattle(confirmDeploy(selectLevel(after, 'main_15'), ['jinrui', 'shuangling']));
    expect(replay.forceCamp).toBeNull();
    expect(finishShortCampBarracks(replay).progress).toBe(replay.progress);
  });

  it('lands camp after L20, lights the palace, gifts 霜羽, and keeps rune stock at 0', () => {
    let state = createRun({
      ...createDefaultProgress(),
      mainlineStage: 20,
      barracksTutorialDone: true,
      unlockedHeroIds: ['jinrui', 'shuangling', 'fengxing'],
    });
    state = selectLevel(state, 'main_20');
    state = confirmDeploy(state, ['jinrui', 'shuangling']);
    state = winBattle(state);
    expect(state.forceCamp).toBe('shortReturn');
    expect(state.progress.pendingShortCamp).toBe('palace');
    expect(state.progress.palaceLevel).toBe(1);
    expect(state.progress.unlockedHeroIds).toContain('shuangyu');
    expect(state.progress.rune ?? 0).toBe(0);
    expect(resolveLobbyTab(false, 'adventure', state.progress.pendingShortCamp)).toEqual({
      tab: 'camp',
      toast: '先点主殿查看',
    });
    expect(resolveCampBuildingClick('Building_MainHall', state.progress)).toEqual({ type: 'openPalace' });
    const after = finishShortCampPalace(state);
    expect(after.progress.pendingShortCamp).toBeNull();
    expect(after.progress.palaceLevel).toBe(1);
    expect(resolveCampBuildingClick('Building_MainHall', after.progress)).toEqual({ type: 'openPalace' });
  });

  it.each([15, 20])('does not reopen the camp task after replaying L%i', (stage) => {
    const state = createRun({
      ...createDefaultProgress(),
      mainlineStage: stage + 1,
      barracksTutorialDone: true,
      barracksLevel: 2,
      warehouseLit: true,
      palaceLevel: stage === 20 ? 1 : 0,
    });
    const after = winBattle(confirmDeploy(selectLevel(state, `main_${stage}`), ['jinrui', 'shuangling']));
    expect(after.forceCamp).toBeNull();
    expect(after.progress.pendingShortCamp).toBeNull();
    expect(after.progress.pendingBarracksLevelUp).toBe(false);
    expect(after.progress.palaceLevel).toBe(state.progress.palaceLevel);
    expect(resolveLobbyLanding(after).tab).toBe('adventure');
  });

  it('offers a free L20 blacksmith once, separate from the L10 quota', () => {
    const usedTen = { ...createDefaultProgress(), mainlineStage: 20, firstDefeatBlacksmithUsed: true };
    const flow = resolveDefeatFlow(usedTen, getCampaignLevel('main_20'));
    expect(flow.openBlacksmith).toBe(true);
    const consumed = withSmithOfferConsumed(usedTen, getCampaignLevel('main_20'));
    expect(consumed.frostLordBlacksmithUsed).toBe(true);
    expect(consumed.firstDefeatBlacksmithUsed).toBe(true);
    expect(resolveDefeatFlow(consumed, getCampaignLevel('main_20')).openBlacksmith).toBe(false);
    let state = createRun(usedTen);
    state = selectLevel(state, 'main_20');
    state = confirmDeploy(state, ['jinrui', 'shuangling']);
    state = loseBattle(state);
    expect(state.smithOffer).toBe(true);
    expect(state.progress.firstDefeatBlacksmithUsed).toBe(true);
  });
});
