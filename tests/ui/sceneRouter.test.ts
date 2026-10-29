import { describe, expect, it } from 'vitest';
import { director, flushDirectorFrame } from 'cc';
import { SceneNames } from '../../assets/scripts/lobby/SceneNames';
import { SceneRouter } from '../../assets/scripts/lobby/SceneRouter';

describe('scene changes wait until the pointer dispatch finishes', () => {
  it('does not destroy the camera inside the click that asked for the next scene', () => {
    const loaded: string[] = [];
    const original = director.loadScene;
    director.loadScene = (name: string) => {
      loaded.push(name);
    };
    SceneRouter.goLobby();
    expect(loaded).toEqual([]);
    flushDirectorFrame();
    expect(loaded).toEqual([SceneNames.Lobby]);
    director.loadScene = original;
  });
});
