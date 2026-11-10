import { _decorator, Color, Component, Label, Node, UITransform, Vec3, isValid } from 'cc';
import heroesJson from '../../resources/configs/heroes.json';
import { maxSelectableHeroes } from '../domain/ProgressRules';
import { applySprite, applySpriteBox, bindTap, captureSpriteLibrary, childByName, ensureLabel, ensureNode, tintBlock, unbindTap } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import layout from '../ui/p0Layout.json';
import { UiTokens } from '../ui/UiTokens';
import { P0_HERO_CARDS, P0_HERO_SELECT_BG, P0_SPRITE_LIB_NODE, heroSelectFace } from '../ui/p0UiMap';
import { getCampaignLevel, resonanceHintText } from './campaignLevels';
import type { CampaignLevel } from './campaignLevels';
import { buildHeroSelectCards, elementBadgeFile, toggleHeroCard } from './heroSelectCards';
import type { HeroSelectCard } from './heroSelectCards';
import { SceneRouter } from './SceneRouter';
import { commitRun, confirmDeploy, getRun } from './runRoute';

const { ccclass, property } = _decorator;

/**
 * 出战选人：3×2 卡（普通 / 选中 / 锁定）+ 确认出战进入对局。
 * 铁匠不在这里拦截；败结算之后才开铁匠。
 */
@ccclass('HeroSelectController')
export class HeroSelectController extends Component {
  @property(Node)
  heroGrid: Node | null = null;

  @property(Label)
  statusLabel: Label | null = null;

  @property(Label)
  hintLabel: Label | null = null;

  @property(Node)
  confirmButton: Node | null = null;

  @property(Node)
  blacksmithOverlay: Node | null = null;

  @property(Node)
  skipBlacksmithButton: Node | null = null;

  private library: SpriteLibrary = new Map();
  private cards: HeroSelectCard[] = [];
  private level: CampaignLevel | null = null;

  onLoad(): void {
    this.ensureTree();
    this.library = captureSpriteLibrary(this.node.getChildByName(P0_SPRITE_LIB_NODE));
    this.paintSelectBg();
    const progress = getRun().progress;
    this.level = getCampaignLevel(getRun().levelId);
    this.cards = buildHeroSelectCards(heroesJson.heroes, progress.mainlineStage, progress.unlockedHeroIds);
    this.cards.forEach((card, index) => {
      bindTap(this.heroGrid?.getChildByName(`HeroCard_${index}`) ?? null, () => this.onCard(card.heroId));
    });
    this.paint();
    bindTap(this.confirmButton, () => this.onConfirm());
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = false;
    }
  }

  onDestroy(): void {
    this.cards.forEach((_card, index) => unbindTap(childByName(this.heroGrid, `HeroCard_${index}`)));
    unbindTap(isValid(this.confirmButton, true) ? this.confirmButton : null);
  }

  private onConfirm(): void {
    const selected = this.cards.filter((card) => card.selected).map((card) => card.heroId);
    const next = confirmDeploy(getRun(), selected);
    if (next.phase !== 'battle') {
      this.paint();
      return;
    }
    commitRun(next);
    SceneRouter.goBattle();
  }

  private onCard(heroId: string): void {
    this.cards = toggleHeroCard(this.cards, heroId, getRun().progress.mainlineStage);
    this.paint();
  }


  private paintSelectBg(): void {
    const bg = this.node.getChildByName('HeroSelectBg') ?? this.node.parent?.getChildByName('bg') ?? null;
    if (!bg) {
      return;
    }
    applySpriteBox(bg, P0_HERO_SELECT_BG, this.library, 720, 1280);
  }

  private paint(): void {
    const max = maxSelectableHeroes(getRun().progress.mainlineStage);
    const picked = this.cards.filter((card) => card.selected);
    if (this.hintLabel) {
      this.hintLabel.string = resonanceHintText(
        this.level,
        picked.map((card) => ({ name: card.name, element: card.element })),
        max,
      );
    }
    const selected = picked.length;
    if (this.statusLabel) {
      this.statusLabel.string = `可选 ${max} 名英雄 · 已选 ${selected}/${max}`;
    }
    const confirmFile = selected > 0 ? P0_HERO_CARDS.confirm : P0_HERO_CARDS.confirmDisabled;
    applySprite(this.confirmButton, confirmFile, this.library);
    this.cards.forEach((card, index) => {
      const node = this.heroGrid?.getChildByName(`HeroCard_${index}`) ?? null;
      applySprite(node, card.sprite, this.library);
      if (node) {
        const face = node.getChildByName('Face') ?? ensureNode(node, 'Face', 0, 24, 96, 96);
        face.active = true;
        applySpriteBox(face, heroSelectFace(card.heroId), this.library, card.locked ? 72 : 96, card.locked ? 72 : 96);
        face.setSiblingIndex(0);
      }
      const badge = elementBadgeFile(card.element);
      const badgeNode = node?.getChildByName('Badge') ?? null;
      if (badgeNode) {
        badgeNode.active = !!badge && !card.locked;
        if (badge) {
          applySprite(badgeNode, badge, this.library);
        }
      }
      const lock = node?.getChildByName('LockIcon') ?? null;
      if (lock) {
        lock.active = card.locked;
        applySprite(lock, P0_HERO_CARDS.lockIcon, this.library);
      }
      const name = node?.getChildByName('NameLabel')?.getComponent(Label);
      if (name) {
        // 锁卡只显示一行解锁条件，避免 name+reason 叠在卡底乱码
        name.string = card.locked ? (card.lockReason ?? '未解锁') : card.name;
        name.fontSize = card.locked ? 14 : 18;
        name.lineHeight = card.locked ? 16 : 22;
        name.overflow = 2; // CLAMP
        name.enableWrapText = false;
      }
      const rarity = node?.getChildByName('RarityLabel')?.getComponent(Label);
      if (rarity) {
        rarity.string = card.locked ? '' : card.rarity;
        rarity.node.active = !card.locked;
      }
    });
    this.hideConfirmLabels();
  }

  private ensureTree(): void {
    const root = this.node;
    this.heroGrid = this.heroGrid ?? root.getChildByName('HeroGrid');
    if (!this.heroGrid) {
      this.heroGrid = ensureNode(root, 'HeroGrid', 0, 0, 700, 640);
    }
    const title = root.getChildByName('TitleLabel');
    if (!title) {
      ensureLabel(root, 'TitleLabel', '选择出战', layout.heroSelect.title[0], layout.heroSelect.title[1], 28);
    }
    this.mountResonanceBar();
    if (!this.statusLabel) {
      const statusNode = root.getChildByName('StatusLabel');
      this.statusLabel =
        statusNode?.getComponent(Label) ??
        ensureLabel(root, 'StatusLabel', '', layout.heroSelect.status[0], layout.heroSelect.status[1], 20);
    }
    const [cardW, cardH] = layout.heroSelect.cardSize;
    layout.heroSelect.cards.forEach((at, index) => {
      const card = ensureNode(this.heroGrid!, `HeroCard_${index}`, at[0], at[1], cardW, cardH);
      ensureNode(card, 'Badge', layout.heroSelect.badge[0], layout.heroSelect.badge[1], 28, 28);
      ensureLabel(card, 'RarityLabel', '', layout.heroSelect.rarity[0], layout.heroSelect.rarity[1], 18);
      ensureNode(card, 'LockIcon', layout.heroSelect.lock[0], layout.heroSelect.lock[1], 44, 44);
      ensureLabel(card, 'NameLabel', '', layout.heroSelect.name[0], layout.heroSelect.name[1], 18);
    });
    this.confirmButton = this.confirmButton ?? root.getChildByName('Btn_Confirm');
    if (!this.confirmButton) {
      this.confirmButton = ensureNode(root, 'Btn_Confirm', layout.heroSelect.confirm[0], layout.heroSelect.confirm[1], 640, 88);
    }
    this.hideConfirmLabels();
    this.blacksmithOverlay = this.blacksmithOverlay ?? root.getChildByName('Overlay_Blacksmith');
    if (!this.blacksmithOverlay) {
      this.blacksmithOverlay = ensureNode(root, 'Overlay_Blacksmith', 0, 20, 640, 520);
    }
    this.skipBlacksmithButton = this.skipBlacksmithButton ?? this.blacksmithOverlay.getChildByName('Btn_SmithSkip');
  }

  /**
   * 弱提示条，对齐 ui_hint_collect_flame 的短条角色：木色壳 + 可读文案。
   * 放在标题和已选状态之间，不压到确认出战。
   */
  private mountResonanceBar(): void {
    const root = this.node;
    const at = layout.heroSelect.resonance;
    const [w, h] = layout.heroSelect.resonanceSize;
    let bar = root.getChildByName('ResonanceHint');
    if (!bar) {
      bar = ensureNode(root, 'ResonanceHint', at[0], at[1], w, h);
    }
    tintBlock(bar, layout.heroSelect.resonanceColor, w, h);
    let hintNode = bar.getChildByName('HintLabel') ?? root.getChildByName('HintLabel');
    if (!hintNode) {
      this.hintLabel = ensureLabel(bar, 'HintLabel', '', 0, 0, 18);
      hintNode = bar.getChildByName('HintLabel');
    } else if (hintNode.parent !== bar) {
      bar.addChild(hintNode);
      hintNode.setPosition(new Vec3(0, 0, 0));
    }
    if (!hintNode) {
      return;
    }
    this.hintLabel = this.hintLabel ?? hintNode.getComponent(Label);
    if (!this.hintLabel) {
      return;
    }
    const ui = hintNode.getComponent(UITransform) ?? hintNode.addComponent(UITransform);
    ui.setContentSize(w - 32, h - 8);
    this.hintLabel.fontSize = 18;
    this.hintLabel.lineHeight = 20;
    this.hintLabel.overflow = 1;
    this.hintLabel.enableWrapText = true;
    this.hintLabel.horizontalAlign = 1;
    this.hintLabel.verticalAlign = 1;
    this.hintLabel.color = new Color().fromHEX(UiTokens.text.primary);
  }

  /** 确认出战切图已烤字；关掉所有 Label，避免叠「出战」或调试数字。 */
  private hideConfirmLabels(): void {
    if (!this.confirmButton) {
      return;
    }
    this.confirmButton.getComponentsInChildren(Label).forEach((label) => {
      label.string = '';
      label.node.active = false;
    });
  }
}
