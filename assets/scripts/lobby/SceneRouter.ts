import { _decorator, Component, director } from 'cc';
import { SceneNames } from './SceneNames';

const { ccclass, property } = _decorator;

@ccclass('SceneRouter')
export class SceneRouter extends Component {
  static goLobby(): void {
    director.loadScene(SceneNames.Lobby);
  }

  static goHeroSelect(): void {
    director.loadScene(SceneNames.HeroSelect);
  }

  static goBattle(): void {
    director.loadScene(SceneNames.Battle);
  }

  @property
  targetScene = SceneNames.Lobby;

  loadTarget(): void {
    director.loadScene(this.targetScene);
  }
}
