import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { acceptGiftHero, createRun, selectLevel, confirmDeploy, winBattle } from '../../assets/scripts/lobby/runRoute';
import { giftHeroView, giftSkillRowLayout, GIFT_HERO_SKILL_SHORT } from '../../assets/scripts/lobby/giftHeroCard';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import { allMountedP0Files, P0_BUST, P0_GIFT_HERO, P0_SKILL_ICONS } from '../../assets/scripts/ui/p0UiMap';
import layout from '../../assets/scripts/ui/p0Layout.json';
import spriteIndex from '../../assets/scripts/ui/p0SpriteIndex.json';

const root = path.resolve(__dirname, '../..');
const views = [
  'assets/bundles/lobby/LobbyView.prefab',
  'assets/bundles/hero/HeroSelectView.prefab',
  'assets/bundles/battle/BattleView.prefab',
];

describe('gift hero obtain card', () => {
  it('registers obtain-card art on the P0 mount and keeps hook points', () => {
    expect(layout.giftHero.panel).toEqual([0, 0]);
    expect(layout.giftHero.panelSize).toEqual([560, 760]);
    expect(layout.giftHero.title).toEqual([0, 314]);
    expect(layout.giftHero.titleSize).toEqual([400, 96]);
    expect(layout.giftHero.bust).toEqual([0, 80]);
    expect(layout.giftHero.bustSize).toEqual([360, 360]);
    expect(layout.giftHero.name).toEqual([0, -140]);
    expect(layout.giftHero.skillRow).toEqual([0, -215]);
    expect(layout.giftHero.skillIconSize).toEqual([40, 40]);
    expect(layout.giftHero.skillGap).toBe(8);
    expect(layout.giftHero.accept).toEqual([0, -304]);
    expect(layout.giftHero.acceptSize).toEqual([480, 88]);
    expect(layout.giftHero.glowSize).toEqual([640, 880]);

    const files = [
      ...Object.values(P0_GIFT_HERO),
      P0_BUST.fengxing,
      P0_BUST.shuangyu,
      P0_SKILL_ICONS.shuangling,
      P0_SKILL_ICONS.fengxing,
      P0_SKILL_ICONS.shuangyu,
    ];
    for (const file of files) {
      expect(allMountedP0Files()).toContain(file);
      const entry = spriteIndex[file as keyof typeof spriteIndex] as { spriteFrame: string; bytes: number };
      expect(entry).toBeTruthy();
      // 审图中的霜羽允许替换 PNG，仍校验格式与 96px 规格，不绑定文件压缩字节数。
      const png = fs.readFileSync(path.join(root, 'assets/resources/textures/ui', file));
      if (file === P0_SKILL_ICONS.shuangyu) {
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([96, 96]);
      } else {
        expect(png.length).toBe(entry.bytes);
      }
      for (const view of views) {
        expect(fs.readFileSync(path.join(root, view), 'utf8')).toContain(entry.spriteFrame);
      }
    }
    expect(fs.existsSync(path.join(root, 'assets/resources/textures/fx/fx_gift_hero_glow.png'))).toBe(true);
  });

  it('shows the obtain card only on the first clear of stages 5, 13 and 20', () => {
    const first = (levelId: string, stage: number, unlocked: string[], deploy: string[]) => {
      let state = createRun({
        ...createDefaultProgress(),
        mainlineStage: stage,
        barracksTutorialDone: true,
        unlockedHeroIds: unlocked,
      });
      state = selectLevel(state, levelId);
      state = confirmDeploy(state, deploy);
      return winBattle(state);
    };

    const l5 = first('main_05', 5, ['jinrui'], ['jinrui']);
    expect(l5.pendingGiftHeroId).toBe('shuangling');
    expect(l5.phase).toBe('settleWin');
    expect(l5.progress.unlockedHeroIds).toContain('shuangling');
    const after5 = acceptGiftHero(l5);
    expect(after5.pendingGiftHeroId).toBeNull();
    expect(after5.phase).toBe('settleWin');

    const again = first('main_05', 6, ['jinrui', 'shuangling'], ['jinrui']);
    expect(again.pendingGiftHeroId).toBeNull();

    const l13 = first('main_13', 13, ['jinrui', 'shuangling'], ['jinrui', 'shuangling']);
    expect(l13.pendingGiftHeroId).toBe('fengxing');
    expect(l13.progress.unlockedHeroIds).toContain('fengxing');

    const l20 = first('main_20', 20, ['jinrui', 'shuangling', 'fengxing'], ['jinrui', 'shuangling']);
    expect(l20.pendingGiftHeroId).toBe('shuangyu');
    expect(l20.forceCamp).toBe('shortReturn');
    expect(l20.progress.pendingShortCamp).toBe('palace');
    expect(acceptGiftHero(l20).forceCamp).toBe('shortReturn');
    expect(acceptGiftHero(l20).pendingGiftHeroId).toBeNull();
  });

  it('keeps bust, obtain title, accept, and a centered skill row, with no close or quality copy', () => {
    expect(giftHeroView('shuangling')).toMatchObject({
      name: '霜铃',
      bust: 'bust_shuangling.png',
      skillIcon: 'icon_skill_shuangling.png',
      skillShort: '霜雾',
    });
    expect(giftHeroView('fengxing')).toMatchObject({
      name: '风行',
      bust: 'bust_fengxing.png',
      skillIcon: 'icon_skill_fengxing.png',
      skillShort: '换色风暴',
    });
    expect(giftHeroView('shuangyu')).toMatchObject({
      name: '霜羽',
      bust: 'bust_shuangyu.png',
      skillIcon: 'icon_skill_shuangyu.png',
      skillShort: '冰封一列',
    });
    expect(GIFT_HERO_SKILL_SHORT).toEqual({
      shuangling: '霜雾',
      fengxing: '换色风暴',
      shuangyu: '冰封一列',
    });
    const row = giftSkillRowLayout('换色风暴', 22, 40, 8);
    expect(row.total).toBe(40 + 8 + 4 * 22);
    const left = row.iconX - 40 / 2;
    const right = row.labelX + row.textWidth / 2;
    expect(left + right).toBeCloseTo(0, 5);

    const hud = fs.readFileSync(path.join(root, 'assets/scripts/battle/BattleHudController.ts'), 'utf8');
    expect(hud).toContain('showGiftHero');
    expect(hud).toContain('P0_GIFT_HERO');
    expect(hud).toContain('acceptGiftHero');
    expect(hud).not.toContain("ensureNode(panel, 'Btn_Close'");
    expect(hud).not.toContain('品质');
    expect(hud).not.toContain('养成');
  });
});
