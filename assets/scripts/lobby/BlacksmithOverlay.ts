import { _decorator, Component, Label, Node } from 'cc';
import { applySprite, bindTap, captureSpriteLibrary, ensureLabel, ensureNode, unbindTap, type SpriteLibrary } from '../ui/ShellWidgets';
import layout from '../ui/p0Layout.json';
import { P0_SMITH, P0_SMITH_CAMP_CLOSE_CAPTION, P0_SPRITE_LIB_NODE } from '../ui/p0UiMap';
import { SceneRouter } from './SceneRouter';
import { commitRun, dismissSmith, getRun, requestLobbyLanding } from './runRoute';

const { ccclass, property } = _decorator;

/** 铁匠浮层。败结算与战前：烤字确认 / 跳过。营地：只留关闭。 */
@ccclass('BlacksmithOverlay')
export class BlacksmithOverlay extends Component {
  @property(Label)
  titleLabel: Label | null = null;

  @property(Node)
  skipButton: Node | null = null;

  @property(Node)
  goButton: Node | null = null;

  /** 首败赠送：关闭后回大厅或再战，不改关卡进度与资源。 */
  fromDefeat = false;
  /** 营地建筑打开：只显示关闭，点了留在大厅。 */
  fromLobby = false;

  private closeButton: Node | null = null;

  onLoad(): void {
    this.mount();
  }

  onDestroy(): void {
    unbindTap(this.goButton);
    unbindTap(this.skipButton);
    unbindTap(this.closeButton);
  }

  showFromDefeat(): void {
    this.fromDefeat = true;
    this.fromLobby = false;
    this.node.active = true;
    this.mount();
  }

  show(): void {
    this.fromLobby = false;
    this.node.active = true;
    this.mount();
  }

  showFromLobby(): void {
    this.fromDefeat = false;
    this.fromLobby = true;
    this.node.active = true;
    this.mount();
  }

  hide(): void {
    this.node.active = false;
  }

  private mount(): void {
    const library = captureSpriteLibrary(this.node.parent?.getChildByName(P0_SPRITE_LIB_NODE) ?? null);
    applySprite(this.node, P0_SMITH.panel, library);
    if (!this.titleLabel) {
      const existing = this.node.getChildByName('TitleLabel')?.getComponent(Label) ?? null;
      this.titleLabel = existing ?? ensureLabel(this.node, 'TitleLabel', '', layout.smith.title[0], layout.smith.title[1], 22);
    }
    if (this.titleLabel) {
      this.titleLabel.string = this.fromDefeat ? '铁匠铺 · 首败免费强化' : '铁匠铺';
    }
    const buffs: Array<[string, string]> = [
      ['Buff_ExtraStep', P0_SMITH.buffExtraStep],
      ['Buff_StartBomb', P0_SMITH.buffStartBomb],
    ];
    buffs.forEach(([name, file], index) => {
      const at = layout.smith.buffs[index];
      if (!at) {
        return;
      }
      const node = ensureNode(this.node, name, at[0], at[1], 96, 96);
      applySprite(node, file, library);
    });
    this.goButton = this.goButton ?? this.node.getChildByName('Btn_SmithGo');
    if (!this.goButton) {
      this.goButton = ensureNode(this.node, 'Btn_SmithGo', layout.smith.go[0], layout.smith.go[1], 560, 80);
    }
    this.skipButton = this.skipButton ?? this.node.getChildByName('Btn_SmithSkip');
    if (!this.skipButton) {
      this.skipButton = ensureNode(this.node, 'Btn_SmithSkip', layout.smith.skip[0], layout.smith.skip[1], 560, 64);
    }
    if (this.fromLobby) {
      this.mountCampClose(library);
      return;
    }
    this.mountBattleButtons(library);
  }

  /** 败结算 / 战前：烤字确认 + 跳过，不再叠 Label。 */
  private mountBattleButtons(library: SpriteLibrary): void {
    if (this.goButton) {
      this.goButton.active = true;
    }
    if (this.skipButton) {
      this.skipButton.active = true;
    }
    if (this.closeButton) {
      this.closeButton.active = false;
      unbindTap(this.closeButton);
    }
    applySprite(this.goButton, P0_SMITH.go, library);
    applySprite(this.skipButton, P0_SMITH.skip, library);
    this.hideBakedCaption(this.goButton);
    this.hideBakedCaption(this.skipButton);
    bindTap(this.goButton, () => this.finish(true));
    bindTap(this.skipButton, () => this.finish(false));
  }

  /** 营地：藏起确认/跳过，只留无字 secondary +「关闭」。换皮时改 P0_SMITH.campClose。 */
  private mountCampClose(library: SpriteLibrary): void {
    if (this.goButton) {
      this.goButton.active = false;
    }
    if (this.skipButton) {
      this.skipButton.active = false;
    }
    unbindTap(this.goButton);
    unbindTap(this.skipButton);
    const close = this.ensureCloseButton();
    close.active = true;
    applySprite(close, P0_SMITH.campClose, library);
    this.applyCloseCaption(close);
    bindTap(close, () => this.hide());
  }

  private ensureCloseButton(): Node {
    this.closeButton = this.closeButton ?? this.node.getChildByName('Btn_SmithClose');
    if (!this.closeButton) {
      this.closeButton = ensureNode(this.node, 'Btn_SmithClose', layout.smith.skip[0], layout.smith.skip[1], 560, 64);
    }
    return this.closeButton;
  }

  private applyCloseCaption(close: Node): void {
    const text = P0_SMITH_CAMP_CLOSE_CAPTION;
    const existing = close.getChildByName('Caption');
    if (!text) {
      if (existing) {
        existing.active = false;
      }
      return;
    }
    const label = ensureLabel(close, 'Caption', text, 0, 0, 22);
    label.node.active = true;
  }

  private hideBakedCaption(btn: Node | null): void {
    const cap = btn?.getChildByName('Caption');
    if (cap) {
      cap.active = false;
    }
  }

  private finish(retry: boolean): void {
    if (this.fromLobby) {
      this.hide();
      return;
    }
    if (!this.fromDefeat) {
      this.hide();
      SceneRouter.goBattle();
      return;
    }
    const next = dismissSmith(getRun(), retry);
    commitRun(retry ? next : requestLobbyLanding(next, 'adventure'));
    this.hide();
    if (retry) {
      SceneRouter.goBattle();
      return;
    }
    SceneRouter.goLobby();
  }
}
