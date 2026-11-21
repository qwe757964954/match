import { describe, expect, it } from 'vitest';
import { Label, Sprite, SpriteFrame, UITransform } from 'cc';
import { BattleSession, type BattleViewState } from '../../assets/scripts/battle/BattleSession';
import { BattleHudController } from '../../assets/scripts/battle/BattleHudController';
import { getCampaignLevel } from '../../assets/scripts/lobby/campaignLevels';
import { heroBattleSpec, skillShortName } from '../../assets/scripts/battle/battleSkill';
import { P0_GOAL_ICONS, P0_SKILL_ICONS } from '../../assets/scripts/ui/p0UiMap';
import layout from '../../assets/scripts/ui/p0Layout.json';

type HudHarness = {
  ensureTree(): void;
  paint(state: BattleViewState): void;
  setBattleChromeVisible(visible: boolean): void;
  onPortrait(index: number): void;
  session: BattleSession;
  library: Map<string, SpriteFrame>;
};
function mount(levelId = 'main_01', rage = 0) {
  const session = new BattleSession(getCampaignLevel(levelId)!, {
    heroes: ['jinrui', 'shuangling'].map((id) => heroBattleSpec(id)!), startingRage: rage,
  });
  const controller = new BattleHudController();
  const hud = controller as unknown as HudHarness;
  hud.library = new Map(Object.values({ ...P0_GOAL_ICONS, ...P0_SKILL_ICONS }).map((file) => [file, new SpriteFrame()]));
  hud.session = session;
  hud.ensureTree();
  return { controller, hud, session, root: controller.node };
}

describe('battle objective and skill ring', () => {
  it.each([['main_01', 'flame', 8], ['main_03', 'boss', 14], ['main_11', 'ice', 12], ['main_18', 'clear', 10]] as const)(
    '%s uses the structured goal, icon, number and left anchored fill', (id, kind, target) => {
      const { hud, session, root } = mount(id);
      const initial = session.getState();
      expect(initial.objective).toEqual({ kind, current: kind === 'boss' ? target : 0, target });
      hud.paint(initial);
      const initialFill = root.getChildByName('Bar_Objective')!.getChildByName('ObjectiveFill')!;
      expect(initialFill.active).toBe(kind === 'boss');
      expect(initialFill.getComponent(UITransform)!.contentSize.width).toBe(kind === 'boss' ? 330 : 0);
      const state = { ...initial, objective: { kind, current: 3, target: 8 } };
      hud.paint(state);
      const plate = root.getChildByName('Bar_Objective')!;
      expect(plate.getChildByName('ObjectiveIcon')!.getComponent(Sprite)!.spriteFrame).toBe(hud.library.get(P0_GOAL_ICONS[kind]));
      expect(plate.getChildByName('ObjectiveLabel')!.getComponent(Label)!.string).toBe('3/8');
      const fill = plate.getChildByName('ObjectiveFill')!;
      expect(fill.getComponent(UITransform)!.contentSize.width).toBeCloseTo(330 * 3 / 8);
      expect(fill.position.x - fill.getComponent(UITransform)!.contentSize.width / 2).toBe(-182);
      expect(fill.getComponent(Sprite)!.type).toBe(1);
      expect(root.getChildByName('Hint_CollectFlame')!.active).toBe(false);
      if (kind === 'boss') expect(initial.objective.current).toBe(initial.bossHp);
    },
  );
  it('clamps rage and updates the radial fill and ready layer', () => {
    const { hud, session, root } = mount('main_01', 4);
    expect(session.getState().rageRatio).toBe(0.5);
    hud.paint(session.getState());
    const button = root.getChildByName('Btn_Skill')!;
    const fill = button.getChildByName('SkillRingFill')!.getComponent(Sprite)!;
    expect(fill).toMatchObject({ type: 3, fillType: 2, fillStart: 0.25, fillRange: -0.5 });
    expect(button.getChildByName('SkillRingReady')!.active).toBe(false);
    const full = mount('main_01', 100);
    expect(full.session.getState().rageRatio).toBe(1);
    full.hud.paint(full.session.getState());
    expect(full.root.getChildByName('Btn_Skill')!.getChildByName('SkillRingReady')!.active).toBe(true);
  });
  it('keeps fill inside the slot at zero and over target', () => {
    const { hud, session, root } = mount();
    const state = session.getState();
    hud.paint({ ...state, objective: { kind: 'flame', current: 100, target: 8 } });
    expect(root.getChildByName('Bar_Objective')!.getChildByName('ObjectiveFill')!.getComponent(UITransform)!.contentSize.width).toBe(330);
    const blocked = session.releaseSkill();
    expect(blocked.skillCast).toBeUndefined();
    expect(blocked.rageRatio).toBe(0);
  });
  it('switches icon and locked short caption with the portrait', () => {
    const { hud, session, root } = mount();
    hud.paint(session.getState());
    const button = root.getChildByName('Btn_Skill')!;
    expect(button.getChildByName('Caption')!.getComponent(Label)!.string).toBe('火花弹');
    hud.onPortrait(1);
    expect(session.getState().skillHeroId).toBe('shuangling');
    expect(button.getChildByName('SkillIcon')!.getComponent(Sprite)!.spriteFrame).toBe(hud.library.get(P0_SKILL_ICONS.shuangling));
    expect(button.getChildByName('Caption')!.getComponent(Label)!.string).toBe('霜雾');
    expect(button.getChildByName('Caption')!.getComponent(Label)!.string).not.toContain('技能 ·');
    expect(['langge', 'yaoguang', 'yanren', 'yingren_blade'].map(skillShortName)).toEqual(['羽落聚阵', '圣光爆破', '燃烧一行', '暗影置换']);
  });
  it('hides old rage UI and hides the whole goal and skill subtrees on settlement', () => {
    const { hud, session, root } = mount();
    hud.paint(session.getState());
    expect(root.getChildByName('HeroAvatar_Left')!.getChildByName('Rage')!.getComponent(Label)!.string).toBe('');
    expect(root.getChildByName('HeroAvatar_Left')!.getChildByName('RageTrack')!.active).toBe(false);
    hud.setBattleChromeVisible(false);
    expect(root.getChildByName('Bar_Objective')!.active).toBe(false);
    expect(root.getChildByName('Btn_Skill')!.active).toBe(false);
    expect(root.getChildByName('Btn_Skill')!.position.y).toBe(layout.battle.skill[1]);
  });
});
