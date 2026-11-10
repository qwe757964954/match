import { describe, expect, it, beforeEach } from 'vitest';
import { director, flushDirectorFrame, Node, Prefab } from 'cc';
import { SceneNames } from '../../assets/scripts/lobby/SceneNames';
import { SceneRouter, type ViewLoader } from '../../assets/scripts/lobby/SceneRouter';

function mockLoader(loaded: string[]): ViewLoader {
  return {
    async loadBundle(name: string) {
      loaded.push(name);
      return {
        async load(path: string, _type: typeof Prefab) {
          const prefab = new Prefab();
          (prefab as Prefab & { path: string }).path = path;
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

describe('scene changes wait until the pointer dispatch finishes', () => {
  let loaded: string[];
  let root: Node;

  beforeEach(() => {
    SceneRouter.resetForTests();
    loaded = [];
    root = new Node();
    root.name = 'ViewRoot';
    SceneRouter.setViewRoot(root);
    SceneRouter.setLoader(mockLoader(loaded));
  });

  it('does not swap views inside the click that asked for the next screen', async () => {
    const originalLoadScene = director.loadScene;
    const scenes: string[] = [];
    director.loadScene = (name: string) => {
      scenes.push(name);
    };
    SceneRouter.goLobby();
    expect(loaded).toEqual([]);
    expect(root.children).toEqual([]);
    flushDirectorFrame();
    await SceneRouter.flushPending();
    expect(loaded).toEqual(['lobby']);
    expect(root.children.map((node) => node.name)).toEqual(['LobbyView']);
    expect(scenes).toEqual([]);
    director.loadScene = originalLoadScene;
  });

  it('keeps the lobby instance and rebuilds battle each time', async () => {
    SceneRouter.goLobby();
    flushDirectorFrame();
    await SceneRouter.flushPending();
    const lobby = root.getChildByName('LobbyView');
    expect(lobby).not.toBeNull();

    SceneRouter.goBattle();
    flushDirectorFrame();
    await SceneRouter.flushPending();
    expect(loaded).toEqual(['lobby', 'battle']);
    expect(lobby?.active).toBe(false);
    const firstBattle = root.getChildByName('BattleView');
    expect(firstBattle?.active).toBe(true);

    SceneRouter.goLobby();
    flushDirectorFrame();
    await SceneRouter.flushPending();
    expect(lobby?.active).toBe(true);
    expect(root.getChildByName('BattleView')).toBeNull();
    expect(loaded).toEqual(['lobby', 'battle']);

    SceneRouter.goBattle();
    flushDirectorFrame();
    await SceneRouter.flushPending();
    expect(loaded).toEqual(['lobby', 'battle', 'battle']);
    const secondBattle = root.getChildByName('BattleView');
    expect(secondBattle).not.toBe(firstBattle);
  });
});
