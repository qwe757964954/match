import { afterEach, describe, expect, it, vi } from 'vitest';
import { Color, Label, Node, Sprite, UITransform } from 'cc';
import { LobbyShell } from '../../assets/scripts/lobby/LobbyShell';
import { getRun, observeRunProgress, resetRun } from '../../assets/scripts/lobby/runRoute';
import { createDefaultProgress, SAVE_STORAGE_KEY } from '../../assets/scripts/platform/PlatformTypes';

vi.mock('cc', async (original) => ({
  ...await original<typeof import('cc')>(),
  BlockInputEvents: class {},
  Graphics: class {
    rect(): void {}
    roundRect(): void {}
    fill(): void {}
  },
}));

const child = (node: Node, name: string): Node => node.getChildByName(name)!;
const text = (node: Node, name: string): string => child(node, name).getComponent(Label)!.string;
const tap = (node: Node): void => node.emit(Node.EventType.TOUCH_END);

function mount(milestone: 1 | 2) {
  const before = resetRun({
    ...createDefaultProgress(),
    mainlineStage: milestone === 1 ? 4 : 16,
    barracksLevel: milestone - 1,
    barracksTutorialDone: milestone === 2,
    pendingBarracksOnly: milestone === 1,
    pendingShortCamp: milestone === 2 ? 'warehouse' : null,
    pendingBarracksLevelUp: milestone === 2,
    warehouseLit: milestone === 2,
    frostEnterSeen: true,
    rune: 7,
  }).progress;
  const shell = new LobbyShell();
  shell.onLoad();
  const camp = shell.panelCamp!;
  const barracks = child(camp, 'Building_Barracks');
  return { before, shell, camp, barracks };
}

afterEach(() => {
  observeRunProgress();
  resetRun();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('barracks upgrade UX', () => {
  it.each([
    { milestone: 1, wood: 60, ore: 15, gate: '先升兵营' },
    { milestone: 2, wood: 100, ore: 30, gate: '先点兵营升级' },
  ] as const)('opens and dismisses the Lv$milestone brief, saves once, and waits for Continue', (fixture) => {
    const { milestone, wood, ore, gate } = fixture;
    const { before, shell, camp, barracks } = mount(milestone);
    const schedule = vi.spyOn(shell, 'scheduleOnce');
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem });
    const checkGate = (): void => {
      shell.onTabAdventure();
      expect(camp.active).toBe(true);
      expect(text(child(shell.node, 'LobbyToast'), 'Text')).toBe(gate);
    };

    tap(barracks);
    const brief = child(shell.node, 'Overlay_BarracksBrief');
    const panel = child(brief, 'Panel');
    const confirm = child(panel, 'Btn_Upgrade');
    expect(brief.active).toBe(true);
    expect(text(panel, 'Title')).toBe('升级兵营');
    expect(text(panel, 'Levels')).toBe(`当前 ${milestone - 1} 级 → 升至 ${milestone} 级`);
    expect(text(child(panel, 'Reward'), 'WoodLabel')).toBe(`木材 ${wood}`);
    expect(text(child(panel, 'Reward'), 'OreLabel')).toBe(`矿石 ${ore}`);
    expect(child(child(panel, 'Reward'), 'WoodIcon').getComponent(Sprite)).toBeTruthy();
    expect(child(child(panel, 'Reward'), 'OreIcon').getComponent(Sprite)).toBeTruthy();
    expect(panel.getComponent(UITransform)!.contentSize).toMatchObject({ width: 640, height: 440 });
    expect(confirm.getComponent(UITransform)!.contentSize).toMatchObject({ width: 540, height: 88 });
    const upgradeCap = child(confirm, 'Caption').getComponent(Label)!;
    expect(upgradeCap.string).toBe('升级');
    expect(upgradeCap.color).toEqual(new Color(255, 255, 255, 255));
    expect(upgradeCap.enableOutline).toBe(true);
    tap(child(panel, 'Btn_Close'));
    expect(brief.active).toBe(false);
    tap(confirm);
    checkGate();
    tap(barracks);
    tap(child(brief, 'Backdrop'));
    expect(brief.active).toBe(false);
    checkGate();
    expect(getRun().progress).toBe(before);
    expect(setItem).not.toHaveBeenCalled();

    tap(barracks);
    tap(confirm);
    tap(confirm);
    tap(barracks);
    const saved = getRun().progress;
    expect(saved).toMatchObject({
      barracksLevel: milestone, wood: before.wood + wood, ore: before.ore + ore, rune: before.rune,
      pendingBarracksOnly: false, pendingBarracksLevelUp: false, pendingShortCamp: null,
    });
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem.mock.calls[0][0]).toBe(SAVE_STORAGE_KEY);
    expect(JSON.parse(setItem.mock.calls[0][1]).progress).toEqual(saved);
    expect(brief.active).toBe(false);
    expect(shell.node.getChildByName('BarracksCelebrate')).toBeNull();
    const arrival = child(shell.node, 'Overlay_BarracksArrival');
    const arrivalPanel = child(arrival, 'Panel');
    expect(arrival.active).toBe(true);
    expect(text(arrivalPanel, 'Title')).toBe(`兵营升至 ${milestone} 级`);
    expect(text(child(arrivalPanel, 'Reward'), 'WoodLabel')).toBe(`+${wood}`);
    expect(text(child(arrivalPanel, 'Reward'), 'OreLabel')).toBe(`+${ore}`);
    expect(child(child(arrivalPanel, 'Reward'), 'WoodIcon').getComponent(Sprite)).toBeTruthy();
    expect(child(child(arrivalPanel, 'Reward'), 'OreIcon').getComponent(Sprite)).toBeTruthy();
    expect(arrivalPanel.getChildByName('Btn_Close')).toBeNull();
    expect(arrivalPanel.getComponent(UITransform)!.contentSize).toMatchObject({ width: 640, height: 440 });
    const continueBtn = child(arrivalPanel, 'Btn_ContinueAdv');
    expect(continueBtn.getComponent(UITransform)!.contentSize).toMatchObject({ width: 540, height: 88 });
    const continueCap = child(continueBtn, 'Caption').getComponent(Label)!;
    expect(continueCap.string).toBe('继续冒险');
    expect(continueCap.color).toEqual(new Color(255, 255, 255, 255));
    expect(continueCap.enableOutline).toBe(true);
    expect(text(child(shell.headerBar!, 'Pill_wood'), 'ValueLabel')).toBe(String(saved.wood));
    expect(text(child(shell.headerBar!, 'Pill_ore'), 'ValueLabel')).toBe(String(saved.ore));
    expect(schedule).not.toHaveBeenCalled();
    checkGate();
    tap(child(arrival, 'Backdrop'));
    expect(arrival.active).toBe(true);
    expect(camp.active).toBe(true);
    if (milestone === 2) {
      tap(child(camp, 'Building_Warehouse'));
      const warehouse = child(shell.node, 'Overlay_Warehouse');
      expect(warehouse.active).toBe(true);
      tap(child(warehouse, 'Btn_Close'));
    }
    tap(continueBtn);
    expect(arrival.active).toBe(false);
    expect(shell.panelAdventure!.active).toBe(true);
    expect(camp.active).toBe(false);
    expect(child(shell.headerBar!, 'Pill_wood').active).toBe(false);
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('restores a completed local save without issuing another reward', async () => {
    const progress = {
      ...createDefaultProgress(),
      mainlineStage: 16,
      barracksLevel: 2,
      barracksTutorialDone: true,
      warehouseLit: true,
    };
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => key === SAVE_STORAGE_KEY ? JSON.stringify({ version: 1, progress }) : null,
      setItem,
    });
    vi.resetModules();
    const { getRun: getRestoredRun } = await import('../../assets/scripts/lobby/runRoute');
    expect(getRestoredRun().progress).toEqual(progress);
    expect(setItem).not.toHaveBeenCalled();
  });

  it('hands the entire upgrade snapshot to the configured save listener in one call', () => {
    const { before, shell, barracks } = mount(1);
    const save = vi.fn();
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem });
    observeRunProgress(save);
    tap(barracks);
    tap(child(child(child(shell.node, 'Overlay_BarracksBrief'), 'Panel'), 'Btn_Upgrade'));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].progress).toMatchObject({
      barracksLevel: 1, wood: before.wood + 60, ore: before.ore + 15, pendingBarracksOnly: false,
    });
    expect(setItem).not.toHaveBeenCalled();
  });
});
