import { _decorator, Component, Director, director } from 'cc';
import { SceneNames } from './SceneNames';

const { ccclass, property } = _decorator;

/**
 * 切场景延到本帧结束。点击回调里立刻 loadScene 会拆掉 Camera，
 * 鼠标离开预览时 PointerEventDispatcher 仍按 cameraPriority 排序，读到 null。
 */
function loadWhenPointerSettles(scene: string): void {
  director.once(Director.EVENT_END_FRAME, () => {
    director.loadScene(scene);
  });
}

@ccclass('SceneRouter')
export class SceneRouter extends Component {
  static goLobby(): void {
    loadWhenPointerSettles(SceneNames.Lobby);
  }

  static goHeroSelect(): void {
    loadWhenPointerSettles(SceneNames.HeroSelect);
  }

  static goBattle(): void {
    loadWhenPointerSettles(SceneNames.Battle);
  }

  @property
  targetScene = SceneNames.Lobby;

  loadTarget(): void {
    loadWhenPointerSettles(this.targetScene);
  }
}
