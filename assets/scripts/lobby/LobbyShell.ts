import { _decorator, Color, Component, Label, Node, UITransform, Vec3 } from 'cc';
import { UiTokens } from '../ui/UiTokens';
import { SafeAreaHelper } from '../ui/SafeAreaHelper';
import { LobbyTabId } from './SceneNames';
import { SceneRouter } from './SceneRouter';

const { ccclass, property } = _decorator;

/**
 * 大厅三 Tab 空壳：顶栏资源 + 底栏 冒险|营地|英雄 + 内容区占位。
 * 节点命名对照效果图：HeaderBar / TabBar / ContentRoot / Panel_* 
 */
@ccclass('LobbyShell')
export class LobbyShell extends Component {
  @property(Node)
  headerBar: Node | null = null;

  @property(Node)
  tabBar: Node | null = null;

  @property(Node)
  contentRoot: Node | null = null;

  @property(Node)
  panelAdventure: Node | null = null;

  @property(Node)
  panelCamp: Node | null = null;

  @property(Node)
  panelHero: Node | null = null;

  @property(Label)
  titleLabel: Label | null = null;

  @property(Label)
  resourceLabel: Label | null = null;

  @property(Node)
  battleEntryButton: Node | null = null;

  private activeTab: LobbyTabId = 'camp';

  onLoad(): void {
    const insets = SafeAreaHelper.resolve();
    if (this.headerBar) {
      this.headerBar.setPosition(new Vec3(0, UiTokens.layout.designHeight / 2 - insets.top - 80, 0));
    }
    if (this.tabBar) {
      this.tabBar.setPosition(new Vec3(0, -UiTokens.layout.designHeight / 2 + insets.bottom + 56, 0));
    }
    this.refreshHeaderCopy();
    this.switchTab(this.activeTab);
    this.battleEntryButton?.on(Node.EventType.TOUCH_END, () => SceneRouter.goHeroSelect());
  }

  switchTab(tab: LobbyTabId): void {
    this.activeTab = tab;
    if (this.panelAdventure) {
      this.panelAdventure.active = tab === 'adventure';
    }
    if (this.panelCamp) {
      this.panelCamp.active = tab === 'camp';
    }
    if (this.panelHero) {
      this.panelHero.active = tab === 'hero';
    }
    this.refreshHeaderCopy();
  }

  onTabAdventure(): void {
    this.switchTab('adventure');
  }

  onTabCamp(): void {
    this.switchTab('camp');
  }

  onTabHero(): void {
    this.switchTab('hero');
  }

  private refreshHeaderCopy(): void {
    if (this.titleLabel) {
      this.titleLabel.string = this.activeTab === 'camp' ? '英雄营地' : this.activeTab === 'hero' ? '英雄' : '冒险';
    }
    if (this.resourceLabel) {
      this.resourceLabel.string = '等级 8 · 木材 1.2k · 矿石 340';
    }
  }

  /** M0 占位：营地建筑名 Label */
  static tintPlaceholder(node: Node | null, text: string): void {
    if (!node) {
      return;
    }
    let label = node.getComponent(Label);
    if (!label) {
      label = node.addComponent(Label);
    }
    label.string = text;
    label.fontSize = 22;
    label.color = new Color().fromHEX(UiTokens.text.primary);
    const ui = node.getComponent(UITransform) ?? node.addComponent(UITransform);
    ui.setContentSize(160, 40);
  }
}
