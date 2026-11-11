import { _decorator, Component, Node } from 'cc';
import { SceneRouter } from './lobby/SceneRouter';

const { ccclass, property } = _decorator;

/** 挂在 Main.scene 的 Canvas 上，提供 ViewRoot 并进入大厅。 */
@ccclass('MainController')
export class MainController extends Component {
  @property(Node)
  viewRoot: Node | null = null;

  onLoad(): void {
    const root = this.viewRoot ?? this.node.getChildByName('ViewRoot') ?? this.node;
    SceneRouter.setViewRoot(root);
    SceneRouter.goLobby();
  }
}
