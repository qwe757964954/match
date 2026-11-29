import { _decorator, Component, game } from 'cc';

const { ccclass } = _decorator;

@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
  onLoad(): void {
    game.frameRate = 60;
  }
}
