import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  briefingCardTitle,
  briefingGoalCountText,
  levelBriefingView,
  lockedStageUnlockToast,
} from '../../assets/scripts/lobby/lobbyPlay';
import { allMountedP0Files, P0_GOAL_ICONS, P0_LEVEL_BRIEF, P0_TOAST_UNLOCK } from '../../assets/scripts/ui/p0UiMap';
import layout from '../../assets/scripts/ui/p0Layout.json';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';

const root = path.resolve(__dirname, '../..');
const views = [
  'assets/bundles/lobby/LobbyView.prefab',
  'assets/bundles/hero/HeroSelectView.prefab',
  'assets/bundles/battle/BattleView.prefab',
];

const files = [...Object.values(P0_LEVEL_BRIEF), ...Object.values(P0_GOAL_ICONS), P0_TOAST_UNLOCK];

describe('level briefing card and lock toast', () => {
  it('registers the briefing and unlock-toast art on the P0 mount', () => {
    expect(layout.levelBrief.panelSize).toEqual([640, 440]);
    expect(layout.levelBrief.close).toEqual([268, 178]);
    expect(layout.levelBrief.closeSize).toEqual([64, 64]);
    expect(layout.levelBrief.title).toEqual([0, 155]);
    expect(layout.levelBrief.panel).toEqual([0, -248]);
    expect(layout.levelBrief.goalIcon).toEqual([-86, 58]);
    expect(layout.levelBrief.goalIconSize).toEqual([68, 68]);
    expect(layout.levelBrief.goalCount).toEqual([10, 58]);
    expect(layout.levelBrief.movesBadge).toEqual([-125, -33]);
    expect(layout.levelBrief.partyBadge).toEqual([125, -33]);
    expect(layout.levelBrief.badgeSize).toEqual([225, 50]);
    expect(layout.levelBrief.battle).toEqual([0, -136]);
    expect(layout.levelBrief.battleSize).toEqual([540, 86]);
    expect(layout.unlockToast.size).toEqual([420, 56]);
    expect(layout.unlockToast.defaultPos).toEqual([0, 120]);
    expect(layout.unlockToast.nodeOffset).toEqual([0, 80]);

    for (const file of files) {
      expect(allMountedP0Files()).toContain(file);
      const entry = spriteIndex[file as keyof typeof spriteIndex] as { spriteFrame: string; bytes: number };
      expect(entry).toBeTruthy();
      expect(fs.statSync(path.join(root, 'assets/resources/textures/ui', file)).size).toBe(entry.bytes);
      const briefOnly = file === P0_LEVEL_BRIEF.divider || file === P0_LEVEL_BRIEF.movesIcon || file === P0_LEVEL_BRIEF.partyIcon;
      for (const view of briefOnly ? views.slice(0, 1) : views) {
        expect(fs.readFileSync(path.join(root, view), 'utf8')).toContain(entry.spriteFrame);
      }
    }
  });

  it('titles the card 第 N 关 and skins the goal by the primary objective', () => {
    expect(briefingCardTitle(4)).toBe('第 4 关');
    expect(briefingGoalCountText(12)).toBe('×12');
    expect(briefingGoalCountText(null)).toBe('');

    const first = levelBriefingView('main_01');
    expect(first).toMatchObject({
      name: '主线 · 第 1 关',
      title: '第 1 关',
      goalKind: 'flame',
      goalFile: P0_GOAL_ICONS.flame,
      goalCount: 8,
      moves: 20,
      deployCount: 1,
    });
    expect(levelBriefingView('main_03')).toMatchObject({ title: '第 3 关', goalKind: 'boss', goalCount: null });
    expect(levelBriefingView('main_10')).toMatchObject({ goalKind: 'boss' });
    expect(levelBriefingView('main_11')).toMatchObject({ goalKind: 'ice', goalFile: P0_GOAL_ICONS.ice, goalCount: 12 });
    expect(levelBriefingView('main_14')).toMatchObject({ goalKind: 'ice', goalCount: 13 });
    expect(levelBriefingView('main_15')).toMatchObject({ goalKind: 'boss', goalFile: P0_GOAL_ICONS.boss });
    expect(levelBriefingView('main_18')).toMatchObject({ goalKind: 'clear', goalFile: P0_GOAL_ICONS.clear, goalCount: 10 });
    expect(levelBriefingView('main_20')).toMatchObject({ goalKind: 'boss' });
  });

  it('puts 出战 on the card without a stacked caption and anchors the wood lock toast', () => {
    const hud = fs.readFileSync(path.join(root, 'assets/scripts/lobby/LobbyShell.ts'), 'utf8');
    expect(hud).toContain('P0_LEVEL_BRIEF');
    expect(hud).toContain('P0_TOAST_UNLOCK');
    expect(hud).toContain("ensureNode(panel, 'Btn_Deploy'");
    expect(hud).toContain("ensureNode(panel, 'Btn_Close'");
    expect(hud).toContain('deployCap.active = false');
    expect(hud).toContain('closeCap.active = false');
    expect(hud).toContain('this.toastPosition(anchor)');
    expect(hud).toContain('this.adventureNodeOf(levelId)');
    expect(hud).not.toContain("ensureLabel(deploy, 'Caption', '出战'");
    const mount = hud.split('private mountLevelBrief')[1]?.split('private completeBarracksAndCelebrate')[0] ?? '';
    expect(mount).toContain("ensureNode(panel, 'Btn_Close'");
    expect(mount).not.toContain('关闭');
    expect(mount).not.toContain("'出战'");
    expect(lockedStageUnlockToast(4)).toBe('通过第 3 关解锁');
  });
});
