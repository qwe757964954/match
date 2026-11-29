import { describe, expect, it, beforeEach } from 'vitest';
import { flushDirectorFrame, Node, Prefab, Sprite, SpriteFrame, UITransform } from 'cc';
import { LobbyShell } from '../../assets/scripts/lobby/LobbyShell';
import { SceneRouter, type ViewLoader } from '../../assets/scripts/lobby/SceneRouter';
import { buildAdventureNodes } from '../../assets/scripts/lobby/lobbyPlay';
import {
  commitRun,
  createRun,
  getRun,
  requestLobbyLanding,
  resetRun,
  selectLevel,
  winBattle,
} from '../../assets/scripts/lobby/runRoute';
import { createDefaultProgress } from '../../assets/scripts/platform/PlatformTypes';
import { P0_LEVEL_NODES } from '../../assets/scripts/ui/p0UiMap';
import fs from 'node:fs';
import path from 'node:path';

function mockLoader(loaded: string[]): ViewLoader {
  return {
    async loadBundle(name: string) {
      loaded.push(name);
      return {
        async load(pathName: string, _type: typeof Prefab) {
          const prefab = new Prefab();
          (prefab as Prefab & { path: string }).path = pathName;
          return prefab;
        },
      };
    },
    instantiate(prefab: Prefab) {
      const node = new Node();
      node.name = (prefab as Prefab & { path?: string }).path || 'view';
      return node;
    },
  };
}

function frame(name: string): SpriteFrame {
  const sprite = new SpriteFrame();
  sprite.name = name;
  return sprite;
}

function spriteName(node: Node | null): string | undefined {
  return node?.getComponent(Sprite)?.spriteFrame?.name;
}

type RefreshableLobby = LobbyShell & {
  library: Map<string, SpriteFrame>;
  refreshLevelNodes(): void;
};

function mountAdventureLobby(): RefreshableLobby {
  const shell = new LobbyShell() as RefreshableLobby;
  shell.node.name = 'LobbyRoot';
  const panel = new Node('Panel_Adventure');
  shell.node.addChild(panel);
  shell.panelAdventure = panel;
  shell.panelCamp = new Node('Panel_Camp');
  shell.node.addChild(shell.panelCamp);
  shell.panelHero = new Node('Panel_Hero');
  shell.node.addChild(shell.panelHero);
  const library = new Map<string, SpriteFrame>();
  for (const file of Object.values(P0_LEVEL_NODES)) {
    library.set(file, frame(file));
  }
  shell.library = library;
  for (let index = 1; index <= 10; index += 1) {
    const id = `main_${String(index).padStart(2, '0')}`;
    const node = new Node(`LevelNode_${id}`);
    node.addComponent(UITransform).setContentSize(72, 72);
    node.addComponent(Sprite);
    panel.addChild(node);
  }
  return shell;
}

describe('settle return refreshes persisted lobby nodes', () => {
  beforeEach(() => {
    SceneRouter.resetForTests();
    resetRun();
  });

  it('keeps the lobby instance when returning from battle, then repaints stage 8 as current after a win', async () => {
    const loaded: string[] = [];
    const root = new Node('ViewRoot');
    SceneRouter.setViewRoot(root);
    SceneRouter.setLoader(mockLoader(loaded));

    SceneRouter.goLobby();
    flushDirectorFrame();
    await SceneRouter.flushPending();
    const lobby = root.getChildByName('LobbyView');
    expect(lobby).not.toBeNull();

    const shell = mountAdventureLobby();
    commitRun(createRun({ ...createDefaultProgress(), mainlineStage: 7 }));
    shell.refreshLevelNodes();
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_07'))).toBe(P0_LEVEL_NODES.current);
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_08'))).toBe(P0_LEVEL_NODES.locked);
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_06'))).toBe(P0_LEVEL_NODES.cleared);

    const opened = selectLevel(getRun(), 'main_07');
    commitRun(opened);
    const settled = winBattle(getRun());
    commitRun(requestLobbyLanding(settled, 'adventure'));
    expect(getRun().progress.mainlineStage).toBe(8);
    expect(buildAdventureNodes(getRun().progress.mainlineStage).find((node) => node.levelId === 'main_07')).toMatchObject({
      visual: 'cleared',
    });
    expect(buildAdventureNodes(getRun().progress.mainlineStage).find((node) => node.levelId === 'main_08')).toMatchObject({
      visual: 'current',
    });

    // 结算回营：常驻大厅只是重新显示，不会销毁重建。未 onEnable 前画面仍停在第 7 关。
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_07'))).toBe(P0_LEVEL_NODES.current);
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_08'))).toBe(P0_LEVEL_NODES.locked);

    SceneRouter.goBattle();
    flushDirectorFrame();
    await SceneRouter.flushPending();
    expect(lobby?.active).toBe(false);

    SceneRouter.goLobby();
    flushDirectorFrame();
    await SceneRouter.flushPending();
    expect(lobby?.active).toBe(true);
    expect(root.getChildByName('LobbyView')).toBe(lobby);
    expect(loaded).toEqual(['lobby', 'battle']);

    shell.onEnable();
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_07'))).toBe(P0_LEVEL_NODES.cleared);
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_08'))).toBe(P0_LEVEL_NODES.current);
    expect(spriteName(shell.panelAdventure!.getChildByName('LevelNode_main_09'))).toBe(P0_LEVEL_NODES.locked);
  });

  it('does not rebuild the lobby tree or rebind taps from onEnable', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../assets/scripts/lobby/LobbyShell.ts'), 'utf8');
    const start = src.indexOf('onEnable(): void {');
    expect(start).toBeGreaterThan(0);
    const body = src.slice(start, src.indexOf('\n  switchTab', start));
    expect(body).toContain('this.refreshLevelNodes()');
    expect(body).toContain('resolveLobbyLanding');
    expect(body).toContain('consumePendingLevelBrief');
    expect(body).not.toContain('ensureTree');
    expect(body).not.toContain('captureSpriteLibrary');
    expect(body).not.toContain('bindLevelNodes');
    expect(body).not.toContain('bindCampBuildings');
    expect(body).not.toContain('bindHeroRoster');
  });
});
