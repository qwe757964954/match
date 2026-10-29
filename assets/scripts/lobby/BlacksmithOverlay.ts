import { _decorator, Component, Label, Node } from 'cc';
import { SceneRouter } from './SceneRouter';

const { ccclass, property } = _decorator;

/** 选人确认后铁匠浮层：M0 仅「跳过」进入战斗 */
@ccclass('BlacksmithOverlay')
export class BlacksmithOverlay extends Component {
  @property(Label)
  titleLabel: Label | null = null;

  @property(Node)
  skipButton: Node | null = null;

  onLoad(): void {
    if (this.titleLabel) {
      this.titleLabel.string = '铁匠铺 · 首败免费强化（可跳过）';
    }
    this.skipButton?.on(Node.EventType.TOUCH_END, () => SceneRouter.goBattle());
  }

  show(): void {
    this.node.active = true;
  }

  hide(): void {
    this.node.active = false;
  }
}
