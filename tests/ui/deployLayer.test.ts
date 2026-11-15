import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCampaignLevel } from '../../assets/scripts/lobby/campaignLevels';
import {
  buildDeployPicks,
  buildHeroSelectCards,
  deployLayerSubtitle,
  deploySlotCount,
  isRecommendedHero,
  toggleHeroCard,
} from '../../assets/scripts/lobby/heroSelectCards';
import { closeDeployToBrief, consumePendingLevelBrief, createRun, selectLevel } from '../../assets/scripts/lobby/runRoute';
import { allMountedP0Files, P0_DEPLOY_LAYER, P0_LEVEL_BRIEF } from '../../assets/scripts/ui/p0UiMap';
import layout from '../../assets/scripts/ui/p0Layout.json';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';
import heroesJson from '../../assets/resources/configs/heroes.json';

const root = path.resolve(__dirname, '../..');
const views = [
  'assets/bundles/lobby/LobbyView.prefab',
  'assets/bundles/hero/HeroSelectView.prefab',
  'assets/bundles/battle/BattleView.prefab',
];

describe('deploy layer', () => {
  it('registers the deploy-layer art on the P0 mount', () => {
    expect(layout.deployLayer.panelSize).toEqual([640, 640]);
    expect(layout.deployLayer.close).toEqual([268, 268]);
    expect(layout.deployLayer.title).toEqual([0, 258]);
    expect(layout.deployLayer.subtitle).toEqual([0, 206]);
    expect(layout.deployLayer.slotY).toBe(100);
    expect(layout.deployLayer.slotSolo).toEqual([0, 100]);
    expect(layout.deployLayer.slotPair).toEqual([[-110, 100], [110, 100]]);
    expect(layout.deployLayer.slotSize).toEqual([176, 176]);
    expect(layout.deployLayer.recommendSize).toEqual([208, 208]);
    expect(layout.deployLayer.starOffset).toEqual([58, 58]);
    expect(layout.deployLayer.nameY).toBe(64);
    expect(layout.deployLayer.pickY).toBe(-100);
    expect(layout.deployLayer.pickXs).toEqual([-210, -70, 70, 210]);
    expect(layout.deployLayer.pickSize).toEqual([112, 112]);
    expect(layout.deployLayer.checkOffset).toEqual([38, 38]);
    expect(layout.deployLayer.confirm).toEqual([0, -250]);
    expect(layout.deployLayer.confirmSize).toEqual([540, 88]);

    const files = [...Object.values(P0_DEPLOY_LAYER), P0_LEVEL_BRIEF.close];
    for (const file of files) {
      expect(allMountedP0Files()).toContain(file);
      const entry = spriteIndex[file as keyof typeof spriteIndex] as { spriteFrame: string; bytes: number };
      expect(entry).toBeTruthy();
      expect(fs.statSync(path.join(root, 'assets/resources/textures/ui', file)).size).toBe(entry.bytes);
      for (const view of views) {
        expect(fs.readFileSync(path.join(root, view), 'utf8')).toContain(entry.spriteFrame);
      }
    }
  });

  it('shows one slot on stages 1–7 and two from stage 8, and includes locked heroes without preselecting them', () => {
    expect(deploySlotCount(getCampaignLevel('main_07'))).toBe(1);
    expect(deploySlotCount(getCampaignLevel('main_08'))).toBe(2);
    expect(deploySlotCount(getCampaignLevel('main_12'))).toBe(2);
    expect(deployLayerSubtitle(5, 1)).toBe('第5关 · 出战 1 人');
    expect(deployLayerSubtitle(12, 2)).toBe('第12关 · 出战 2 人');

    const early = buildDeployPicks(heroesJson.heroes, 1, [], 1, ['jinrui']);
    expect(early.map((card) => card.heroId)).toEqual(heroesJson.heroes.map((hero) => hero.id));
    expect(early[0]?.selected).toBe(true);
    expect(early.filter((card) => !card.locked).map((card) => card.heroId)).toEqual(['jinrui']);

    const mid = buildDeployPicks(heroesJson.heroes, 5, [], 1, ['shuangling', 'jinrui']);
    expect(mid.filter((card) => !card.locked).map((card) => card.heroId)).toEqual(['jinrui', 'shuangling']);
    expect(mid.find((card) => card.heroId === 'shuangling')?.selected).toBe(true);
    expect(mid.find((card) => card.heroId === 'jinrui')?.selected).toBe(false);

    const late = buildDeployPicks(heroesJson.heroes, 8, [], 2, ['jinrui', 'shuangling']);
    expect(late.filter((card) => card.selected).map((card) => card.heroId)).toEqual(['jinrui', 'shuangling']);
    expect(late.find((card) => card.heroId === 'yingren_blade')).toMatchObject({ locked: true, selected: false });

    const roster = buildHeroSelectCards(heroesJson.heroes, 1, []);
    expect(roster).toHaveLength(8);
  });

  it('marks recommended heroes with art hooks only, not 共鸣推荐 copy', () => {
    const level5 = getCampaignLevel('main_05');
    expect(isRecommendedHero('shuangling', 'ice', level5)).toBe(true);
    expect(isRecommendedHero('jinrui', 'fire', level5)).toBe(true);
    expect(isRecommendedHero('yanren', 'fire', level5)).toBe(false);
    const level1 = getCampaignLevel('main_01');
    expect(isRecommendedHero('jinrui', 'fire', level1)).toBe(true);
    expect(isRecommendedHero('shuangling', 'ice', level1)).toBe(false);

    const hud = fs.readFileSync(path.join(root, 'assets/scripts/lobby/HeroSelectController.ts'), 'utf8');
    expect(hud).toContain('P0_DEPLOY_LAYER');
    expect(hud).toContain('heroAvatarFace');
    expect(hud).toContain("ensureNode(panel, 'Btn_Confirm'");
    expect(hud).toContain("ensureNode(panel, 'Btn_Close'");
    expect(hud).toContain('hideLegacySelect');
    expect(hud).not.toContain('共鸣推荐');
    expect(hud).not.toContain('resonanceHintText');
    const swapped = toggleHeroCard(buildDeployPicks(heroesJson.heroes, 8, [], 2, ['jinrui', 'shuangling']), 'jinrui', 8, 2);
    expect(swapped.find((card) => card.heroId === 'jinrui')?.selected).toBe(false);
  });

  it('closes the deploy layer back to the same level briefing, not a bare lobby', () => {
    const selected = selectLevel(createRun(), 'main_01');
    expect(selected.phase).toBe('heroSelect');
    expect(selected.levelId).toBe('main_01');
    const closed = closeDeployToBrief(selected);
    expect(closed.phase).toBe('lobby');
    expect(closed.levelId).toBe('main_01');
    expect(closed.lobbyLanding).toBe('adventure');
    expect(closed.pendingLevelBriefId).toBe('main_01');
    const consumed = consumePendingLevelBrief(closed);
    expect(consumed.levelId).toBe('main_01');
    expect(consumed.next.pendingLevelBriefId).toBeNull();
    expect(consumePendingLevelBrief(consumed.next).levelId).toBeNull();

    const hud = fs.readFileSync(path.join(root, 'assets/scripts/lobby/HeroSelectController.ts'), 'utf8');
    expect(hud).toContain('closeDeployToBrief(getRun())');
    expect(hud).not.toContain("commitRun({ ...getRun(), phase: 'lobby' })");
    const lobby = fs.readFileSync(path.join(root, 'assets/scripts/lobby/LobbyShell.ts'), 'utf8');
    expect(lobby).toContain('consumePendingLevelBrief(landing.next)');
    expect(lobby).toContain('this.showLevelBrief(brief.levelId)');
  });
});
