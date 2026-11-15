import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Label, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { HeroSelectController } from '../../assets/scripts/lobby/HeroSelectController';
import { heroUnlockReason } from '../../assets/scripts/domain/ProgressRules';
import { commitRun, createRun, getRun, selectLevel } from '../../assets/scripts/lobby/runRoute';
import { SceneRouter } from '../../assets/scripts/lobby/SceneRouter';
import { allMountedP0Files, heroAvatarFace, P0_SPRITE_LIB_NODE } from '../../assets/scripts/ui/p0UiMap';
import { buildDeployPicks } from '../../assets/scripts/lobby/heroSelectCards';
import layout from '../../assets/scripts/ui/p0Layout.json';
import heroes from '../../assets/resources/configs/heroes.json';

vi.mock('cc', async (original) => {
  const cc = await original<typeof import('cc')>();
  // The shared lightweight engine stub lacks these runtime APIs.
  Object.assign(cc.Node.prototype, {
    getComponentsInChildren(type: typeof Label): Label[] {
      const node = this as Node;
      const own = node.getComponent(type);
      return [...(own ? [own] : []), ...node.children.flatMap((child) =>
        (child as Node & { getComponentsInChildren(t: typeof Label): Label[] }).getComponentsInChildren(type))];
    },
  });
  return { ...cc, Mask: class Mask { type = 0; } };
});

function mount(stage = 1, level = 'main_01', unlockedIds: string[] = []) {
  const state = createRun();
  state.progress.mainlineStage = stage;
  state.progress.unlockedHeroIds = unlockedIds;
  commitRun(selectLevel(state, level));
  const controller = new HeroSelectController();
  const refs = new Node(P0_SPRITE_LIB_NODE);
  controller.node.addChild(refs);
  const frames = new Map<string, SpriteFrame>();
  for (const file of allMountedP0Files()) {
    const ref = new Node(file);
    const frame = new SpriteFrame();
    ref.addComponent(Sprite).spriteFrame = frame;
    refs.addChild(ref);
    frames.set(file, frame);
  }
  for (const name of ['HeroGrid', 'ResonanceHint', 'StatusLabel', 'TitleLabel', 'HintLabel', 'Btn_Confirm']) {
    controller.node.addChild(new Node(name));
  }
  controller.onLoad();
  const panel = controller.node.getChildByName('Panel_Deploy')!;
  const picks = panel.getChildByName('PickRow')!;
  return { controller, panel, picks, frames };
}
const child = (node: Node, name: string) => node.getChildByName(name)!;
const text = (node: Node, name: string) => child(node, name).getComponent(Label)!.string;
const tap = (node: Node) => node.emit(Node.EventType.TOUCH_END);

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(SceneRouter, 'goLobby').mockImplementation(() => {});
  vi.spyOn(SceneRouter, 'goBattle').mockImplementation(() => {});
});

describe('deploy cards', () => {
  it('shows matching real names and avatars with identical structures for unlocked heroes', () => {
    const { panel, picks, frames } = mount(25, 'main_01', heroes.heroes.map((hero) => hero.id));
    expect(panel.getComponent(UITransform)!.contentSize).toEqual({ width: 640, height: 640 });
    const structure = child(picks, 'Pick_0').children.map((node) => node.name);
    heroes.heroes.forEach((hero, index) => {
      const pick = child(picks, `Pick_${index}`);
      expect(pick.children.map((node) => node.name)).toEqual(structure);
      expect(pick.getComponent(UITransform)!.contentSize).toEqual({ width: 112, height: 112 });
      expect(text(pick, 'Name')).toBe(hero.name);
      expect(child(pick, 'Face').getComponent(Sprite)!.spriteFrame).toBe(frames.get(heroAvatarFace(hero.id)));
      expect(pick.getChildByName('Lock')).toBeNull();
      expect(pick.getChildByName('LockReason')).toBeNull();
      expect(child(pick, 'Check').active).toBe(index === 0);
      expect(child(pick, 'Check').getComponent(Sprite)!.spriteFrame).toBe(frames.get('icon_deploy_check.png'));
      expect(child(pick, 'Frame').getComponent(Sprite)!.spriteFrame).toBe(frames.get(index === 0 ? 'ui_deploy_pick_on.png' : 'ui_deploy_pick.png'));
      expect(pick.getChildByName('RarityLabel')).toBeNull();
    });
    expect(child(picks, 'Pick_0').getComponent(Sprite)!.spriteFrame).toBe(frames.get('ui_deploy_pick_on.png'));
  });

  it('updates the frame and check when switching unlocked heroes', () => {
    const { panel, picks } = mount(5, 'main_05');
    expect(text(panel, 'SlotName_0')).toBe('霜铃');
    expect(text(child(picks, 'Pick_1'), 'Name')).toBe('霜铃');
    tap(child(picks, 'Pick_0'));
    expect(text(panel, 'SlotName_0')).toBe('烬蕊');
    expect(child(child(picks, 'Pick_0'), 'Check').active).toBe(true);
    expect(child(child(picks, 'Pick_1'), 'Check').active).toBe(false);
    const cards = buildDeployPicks(heroes.heroes, 1, [], 1, ['yanren']);
    expect(cards.map((card) => card.heroId)).toEqual(['jinrui']);
    expect(cards[0].selected).toBe(true);
  });

  it('only lists unlocked heroes and preserves source reasons for the hero tab', () => {
    for (const [stage, ids] of [
      [1, ['jinrui']],
      [5, ['jinrui', 'shuangling']],
      [13, ['jinrui', 'shuangling', 'fengxing']],
      [20, ['jinrui', 'shuangling', 'shuangyu', 'fengxing']],
      [25, ['jinrui', 'shuangling', 'shuangyu', 'fengxing', 'yingren_blade']],
    ] as const) {
      const cards = buildDeployPicks(heroes.heroes, stage, [], 1, []);
      expect(cards.map((card) => card.heroId)).toEqual(ids);
      expect(cards.every((card) => !card.locked && card.lockReason === null)).toBe(true);
      const { picks } = mount(stage);
      expect(picks.children.filter((pick) => pick.active).map((pick) => text(pick, 'Name')))
        .toEqual(ids.map((id) => heroes.heroes.find((hero) => hero.id === id)!.name));
    }
    for (const hero of heroes.heroes.slice(1)) {
      expect(heroUnlockReason(hero.id, 1, [])).toBe(hero.unlock.reason);
    }
    expect(heroUnlockReason('shuangling', 5, [])).toBeNull();
    expect(heroUnlockReason('yanren', 1, ['yanren'])).toBeNull();
  });

  it('places gems and clickable short skills on selected cards, leaving teaching hidden', () => {
    const { controller, panel, frames } = mount(8, 'main_08');
    const left = child(panel, 'DeploySlot_0');
    const right = child(panel, 'DeploySlot_1');
    expect(child(left, 'Element').getComponent(Sprite)!.spriteFrame).toBe(frames.get('badge_element_fire.png'));
    expect(text(left, 'Skill')).toBe('火花弹');
    expect(text(right, 'Skill')).toBe('霜雾');
    tap(child(right, 'Skill'));
    tap(child(panel, 'Btn_Confirm'));
    expect(getRun().progress.selectedHeroIds).toEqual(['shuangling', 'jinrui']);
    expect(controller.node.getChildByName('ResonanceHint')!.active).toBe(false);
    expect(controller.node.getChildByName('HeroGrid')!.active).toBe(false);
  });

  it('clamps scrolling, suppresses drag-end selection, and accepts the next tap', () => {
    const bindings = vi.spyOn(Node.prototype, 'on');
    const { controller, panel, picks } = mount(25, 'main_05', heroes.heroes.map((hero) => hero.id));
    const moveIndex = bindings.mock.calls.findIndex(([event], index) =>
      event === Node.EventType.TOUCH_MOVE && bindings.mock.contexts[index] === picks);
    const move = bindings.mock.calls[moveIndex][1] as unknown as (event: { getDelta(): { x: number } }) => void;
    picks.emit(Node.EventType.TOUCH_START);
    move({ getDelta: () => ({ x: -10000 }) });
    expect(child(picks, 'Pick_7').position.x).toBe(layout.deployLayer.pickXs[3]);
    move({ getDelta: () => ({ x: 10000 }) });
    expect(child(picks, 'Pick_0').position.x).toBe(layout.deployLayer.pickXs[0]);
    tap(child(picks, 'Pick_0'));
    expect(text(panel, 'SlotName_0')).toBe('霜铃');
    picks.emit(Node.EventType.TOUCH_START);
    tap(child(picks, 'Pick_0'));
    expect(text(panel, 'SlotName_0')).toBe('烬蕊');
    controller.onDestroy();
    tap(child(picks, 'Pick_0'));
    tap(child(panel, 'Btn_Close'));
    expect(text(panel, 'SlotName_0')).toBe('烬蕊');
    expect(SceneRouter.goLobby).not.toHaveBeenCalled();
  });

  it('renders a visible close cross at layout position and returns to the same replayed level', () => {
    const { panel, frames } = mount(8, 'main_05');
    const close = child(panel, 'Btn_Close');
    expect(close.getComponent(Sprite)!.spriteFrame).toBe(frames.get('ui_btn_brief_close.png'));
    expect(close.getComponent(UITransform)!.contentSize).toEqual({ width: 64, height: 64 });
    expect([close.position.x, close.position.y]).toEqual(layout.deployLayer.close);
    tap(close);
    expect(getRun()).toMatchObject({ phase: 'lobby', levelId: 'main_05', pendingLevelBriefId: 'main_05' });
    expect(getRun().progress.mainlineStage).toBe(8);
    expect(SceneRouter.goLobby).toHaveBeenCalledOnce();
  });
});
