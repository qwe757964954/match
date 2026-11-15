import { _decorator, Color, Component, EventTouch, Label, Mask, Node, Sprite, UIOpacity, UITransform, Vec3 } from 'cc';
import heroesJson from '../../resources/configs/heroes.json';
import { applySpriteBox, bindTap, captureSpriteLibrary, childByName, ensureLabel, ensureNode, unbindTap } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import layout from '../ui/p0Layout.json';
import { P0_DEPLOY_LAYER, P0_HERO_SELECT_BG, P0_LEVEL_BRIEF, P0_SPRITE_LIB_NODE, heroAvatarFace } from '../ui/p0UiMap';
import { getCampaignLevel } from './campaignLevels';
import type { CampaignLevel } from './campaignLevels';
import {
  buildDeployPicks,
  deployLayerSubtitle,
  deploySkillShort,
  elementBadgeFile,
  deploySlotCount,
  isRecommendedHero,
  recommendedIdsForLevel,
  toggleHeroCard,
} from './heroSelectCards';
import type { HeroSelectCard } from './heroSelectCards';
import { SceneRouter } from './SceneRouter';
import { closeDeployToBrief, commitRun, confirmDeploy, getRun } from './runRoute';

const { ccclass, property } = _decorator;

const INK = '#3A2A18';

/**
 * 出战弹层：点「出战」之后的选将层。出战位按关卡 1 或 2 个，候选展示完整 roster，锁定英雄不可选。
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
  private closeButton: Node | null = null;
  private deployPanel: Node | null = null;
  private pickScroll = 0;
  private pickDragDistance = 0;
  private activeSkillHeroId: string | null = null;

  onLoad(): void {
    this.library = captureSpriteLibrary(this.node.getChildByName(P0_SPRITE_LIB_NODE));
    this.ensureTree();
    this.paintSelectBg();
    const progress = getRun().progress;
    this.level = getCampaignLevel(getRun().levelId);
    const max = this.slotCount();
    this.cards = buildDeployPicks(
      heroesJson.heroes,
      progress.mainlineStage,
      progress.unlockedHeroIds,
      max,
      recommendedIdsForLevel(heroesJson.heroes, this.level),
    );
    this.bindLayer();
    this.paint();
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = false;
    }
  }

  onDestroy(): void {
    this.unbindLayer();
  }

  private slotCount(): number {
    return deploySlotCount(this.level);
  }

  private onConfirm(): void {
    const selected = this.cards.filter((card) => card.selected).map((card) => card.heroId);
    // 第一个出战英雄决定初始技能；点击卡上技能名只调整此顺序。
    const ordered = this.activeSkillHeroId && selected.includes(this.activeSkillHeroId)
      ? [this.activeSkillHeroId, ...selected.filter((id) => id !== this.activeSkillHeroId)]
      : selected;
    const next = confirmDeploy(getRun(), ordered);
    if (next.phase !== 'battle') {
      this.paint();
      return;
    }
    commitRun(next);
    SceneRouter.goBattle();
  }

  private onClose(): void {
    commitRun(closeDeployToBrief(getRun()));
    SceneRouter.goLobby();
  }

  private onPick(heroId: string): void {
    if (this.pickDragDistance >= layout.deployLayer.scrollThreshold) {
      return;
    }
    this.cards = toggleHeroCard(this.cards, heroId, getRun().progress.mainlineStage, this.slotCount());
    this.paint();
  }

  private onSkill(index: number): void {
    const hero = this.cards.filter((card) => card.selected)[index];
    if (!hero) {
      return;
    }
    this.activeSkillHeroId = hero.heroId;
    this.paint();
  }

  private paintSelectBg(): void {
    const bg = this.node.getChildByName('HeroSelectBg') ?? this.node.parent?.getChildByName('bg') ?? null;
    if (!bg) {
      return;
    }
    applySpriteBox(bg, P0_HERO_SELECT_BG, this.library, 720, 1280);
    this.paintWhite(bg);
  }

  private paintWhite(node: Node | null): void {
    const sprite = node?.getComponent(Sprite);
    if (sprite) {
      sprite.color = new Color(255, 255, 255, 255);
    }
  }

  private paint(): void {
    const panel = this.deployPanel ?? this.node.getChildByName('Panel_Deploy');
    if (!panel) {
      return;
    }
    const max = this.slotCount();
    const title = panel.getChildByName('Title')?.getComponent(Label);
    if (title) {
      title.string = '选择出战';
    }
    const subtitle = panel.getChildByName('Subtitle')?.getComponent(Label);
    if (subtitle) {
      subtitle.string = deployLayerSubtitle(this.level?.mainlineIndex ?? 1, max);
    }
    this.paintSlots(panel, max);
    this.paintPicks(panel);
    const confirm = panel.getChildByName('Btn_Confirm') ?? this.confirmButton;
    applySpriteBox(confirm, P0_DEPLOY_LAYER.confirm, this.library, layout.deployLayer.confirmSize[0], layout.deployLayer.confirmSize[1]);
    this.paintWhite(confirm);
    const opacity = confirm?.getComponent(UIOpacity) ?? confirm?.addComponent(UIOpacity);
    if (opacity) {
      opacity.opacity = this.cards.some((card) => card.selected) ? 255 : 160;
    }
    this.hideConfirmLabels();
  }

  private paintSlots(panel: Node, max: number): void {
    const positions = max <= 1 ? [layout.deployLayer.slotSolo] : layout.deployLayer.slotPair;
    const selected = this.cards.filter((card) => card.selected);
    if (!selected.some((card) => card.heroId === this.activeSkillHeroId)) {
      this.activeSkillHeroId = selected[0]?.heroId ?? null;
    }
    for (let index = 0; index < 2; index += 1) {
      const slot = panel.getChildByName(`DeploySlot_${index}`);
      if (!slot) {
        continue;
      }
      const at = positions[index];
      if (!at) {
        slot.active = false;
        continue;
      }
      slot.active = true;
      slot.setPosition(new Vec3(at[0], at[1], 0));
      const hero = selected[index] ?? null;
      const recommended = hero
        ? isRecommendedHero(hero.heroId, hero.element, this.level)
        : this.cards.some((card) => !card.locked && !card.selected && isRecommendedHero(card.heroId, card.element, this.level));
      const glow = slot.getChildByName('RecommendGlow');
      if (glow) {
        glow.active = recommended;
        this.paintWhite(glow);
      }
      const star = slot.getChildByName('RecommendStar');
      if (star) {
        star.active = recommended;
        this.paintWhite(star);
      }
      const well = slot.getChildByName('Well');
      if (well) {
        well.active = !hero;
        this.paintWhite(well);
      }
      const face = slot.getChildByName('Face');
      if (face) {
        face.active = !!hero;
        if (hero) {
          applySpriteBox(face, heroAvatarFace(hero.heroId), this.library, ...layout.deployLayer.slotFaceSize as [number, number]);
          this.paintWhite(face);
        }
      }
      const badge = slot.getChildByName('Element');
      const badgeFile = hero ? elementBadgeFile(hero.element) : null;
      if (badge) {
        badge.active = !!badgeFile;
        if (badgeFile) {
          applySpriteBox(badge, badgeFile, this.library, ...layout.deployLayer.elementSize as [number, number]);
          this.paintWhite(badge);
        }
      }
      const skill = slot.getChildByName('Skill')?.getComponent(Label);
      if (skill) {
        skill.node.active = !!hero;
        skill.string = hero ? deploySkillShort(hero.heroId) : '';
        skill.color = new Color().fromHEX(hero?.heroId === this.activeSkillHeroId ? '#A45D13' : INK);
      }
      const ring = slot.getChildByName('Ring');
      if (ring) {
        ring.active = true;
        this.paintWhite(ring);
      }
      const name = panel.getChildByName(`SlotName_${index}`)?.getComponent(Label);
      if (name) {
        name.string = hero?.name ?? '';
        name.node.active = !!hero;
        name.node.setPosition(new Vec3(at[0], layout.deployLayer.nameY, 0));
      }
    }
  }

  private paintPicks(panel: Node): void {
    const row = panel.getChildByName('PickRow');
    if (!row) {
      return;
    }
    const xs = layout.deployLayer.pickXs as number[];
    const step = xs.length > 1 ? xs[1] - xs[0] : 140;
    const maxScroll = Math.max(0, this.cards.length - xs.length) * step;
    this.pickScroll = Math.min(Math.max(this.pickScroll, 0), maxScroll);
    this.cards.forEach((card, index) => {
      const pick = row.getChildByName(`Pick_${index}`);
      if (!pick) {
        return;
      }
      pick.active = true;
      const x = (xs[index] ?? xs[xs.length - 1] + step * (index - xs.length + 1)) - this.pickScroll;
      pick.setPosition(new Vec3(x, 0, 0));
      applySpriteBox(pick, card.selected ? P0_DEPLOY_LAYER.pickOn : P0_DEPLOY_LAYER.pick, this.library, ...layout.deployLayer.pickSize as [number, number]);
      this.paintWhite(pick);
      const frame = pick.getChildByName('Frame');
      applySpriteBox(frame, card.selected ? P0_DEPLOY_LAYER.pickOn : P0_DEPLOY_LAYER.pick, this.library, ...layout.deployLayer.pickSize as [number, number]);
      this.paintWhite(frame);
      const face = pick.getChildByName('Face');
      if (face) {
        applySpriteBox(face, heroAvatarFace(card.heroId), this.library, ...layout.deployLayer.pickFaceSize as [number, number]);
        this.paintWhite(face);
      }
      const name = pick.getChildByName('Name')?.getComponent(Label);
      if (name) {
        name.string = card.name;
      }
      const reason = pick.getChildByName('LockReason')?.getComponent(Label);
      if (reason) {
        reason.string = card.lockReason ?? '';
        reason.node.active = card.locked;
      }
      const lock = pick.getChildByName('Lock');
      if (lock) {
        lock.active = card.locked;
        this.paintWhite(lock);
      }
      const check = pick.getChildByName('Check');
      if (check) {
        check.active = card.selected;
        this.paintWhite(check);
      }
    });
    for (let index = this.cards.length; index < 8; index += 1) {
      const pick = row.getChildByName(`Pick_${index}`);
      if (pick) {
        pick.active = false;
      }
    }
  }

  private hideLegacySelect(): void {
    for (const name of ['HeroGrid', 'ResonanceHint', 'StatusLabel', 'TitleLabel', 'HintLabel']) {
      const node = this.node.getChildByName(name);
      if (node) {
        node.active = false;
      }
    }
    const legacy = this.node.getChildByName('Btn_Confirm');
    if (legacy && legacy !== this.confirmButton) {
      unbindTap(legacy);
      legacy.active = false;
    }
  }

  private ensureTree(): void {
    const root = this.node;
    this.heroGrid = this.heroGrid ?? root.getChildByName('HeroGrid');
    this.statusLabel = this.statusLabel ?? root.getChildByName('StatusLabel')?.getComponent(Label) ?? null;
    this.hintLabel = this.hintLabel ?? root.getChildByName('HintLabel')?.getComponent(Label) ?? null;
    this.blacksmithOverlay = this.blacksmithOverlay ?? root.getChildByName('Overlay_Blacksmith');
    if (!this.blacksmithOverlay) {
      this.blacksmithOverlay = ensureNode(root, 'Overlay_Blacksmith', 0, 20, 640, 520);
    }
    this.skipBlacksmithButton = this.skipBlacksmithButton ?? this.blacksmithOverlay.getChildByName('Btn_SmithSkip');
    this.mountDeployLayer();
    this.hideLegacySelect();
  }

  private mountDeployLayer(): void {
    const layer = layout.deployLayer;
    const panel = ensureNode(this.node, 'Panel_Deploy', 0, 0, layer.panelSize[0], layer.panelSize[1]);
    applySpriteBox(panel, P0_DEPLOY_LAYER.panel, this.library, layer.panelSize[0], layer.panelSize[1]);
    this.paintWhite(panel);
    this.deployPanel = panel;

    const close = ensureNode(panel, 'Btn_Close', layer.close[0], layer.close[1], layer.closeSize[0], layer.closeSize[1]);
    applySpriteBox(close, P0_LEVEL_BRIEF.close, this.library, layer.closeSize[0], layer.closeSize[1]);
    this.paintWhite(close);
    const closeCap = close.getChildByName('Caption');
    if (closeCap) {
      closeCap.active = false;
    }
    this.closeButton = close;

    const title = ensureLabel(panel, 'Title', '选择出战', layer.title[0], layer.title[1], 28);
    title.color = new Color().fromHEX(INK);
    title.enableWrapText = false;
    title.node.getComponent(UITransform)?.setContentSize(520, 44);

    const subtitle = ensureLabel(panel, 'Subtitle', '', layer.subtitle[0], layer.subtitle[1], 22);
    subtitle.color = new Color().fromHEX(INK);
    subtitle.enableWrapText = false;
    subtitle.node.getComponent(UITransform)?.setContentSize(520, 36);

    for (let index = 0; index < 2; index += 1) {
      const at = (layer.slotPair[index] ?? layer.slotSolo) as number[];
      const slot = ensureNode(panel, `DeploySlot_${index}`, at[0], at[1], layer.slotSize[0], layer.slotSize[1]);
      const glow = ensureNode(slot, 'RecommendGlow', 0, 0, layer.recommendSize[0], layer.recommendSize[1]);
      applySpriteBox(glow, P0_DEPLOY_LAYER.recommend, this.library, layer.recommendSize[0], layer.recommendSize[1]);
      const well = ensureNode(slot, 'Well', 0, 0, 128, 128);
      applySpriteBox(well, P0_DEPLOY_LAYER.well, this.library, 128, 128);
      ensureNode(slot, 'Face', layer.slotFace[0], layer.slotFace[1], layer.slotFaceSize[0], layer.slotFaceSize[1]);
      const ring = ensureNode(slot, 'Ring', 0, 0, layer.slotSize[0], layer.slotSize[1]);
      applySpriteBox(ring, P0_DEPLOY_LAYER.slot, this.library, layer.slotSize[0], layer.slotSize[1]);
      ring.setSiblingIndex(slot.children.length - 1);
      const star = ensureNode(slot, 'RecommendStar', layer.starOffset[0], layer.starOffset[1], 40, 40);
      applySpriteBox(star, P0_DEPLOY_LAYER.star, this.library, 40, 40);
      ensureNode(slot, 'Element', layer.element[0], layer.element[1], layer.elementSize[0], layer.elementSize[1]);
      const skill = ensureLabel(slot, 'Skill', '', layer.skill[0], layer.skill[1], 18);
      skill.enableWrapText = false;
      skill.node.getComponent(UITransform)?.setContentSize(layer.skillSize[0], layer.skillSize[1]);
      const name = ensureLabel(panel, `SlotName_${index}`, '', at[0], layer.nameY, 20);
      name.color = new Color().fromHEX(INK);
      name.enableWrapText = false;
      name.node.getComponent(UITransform)?.setContentSize(layer.slotNameSize[0], layer.slotNameSize[1]);
    }

    const row = ensureNode(panel, 'PickRow', 0, layer.pickY, layer.pickViewportSize[0], layer.pickViewportSize[1]);
    // 裁掉滚动区外的候选及触点，避免后四张跑出 640 弹层。
    if (!row.getComponent(Mask)) {
      row.addComponent(Mask);
    }
    const xs = layer.pickXs;
    const step = xs[1] - xs[0];
    for (let index = 0; index < 8; index += 1) {
      const pick = ensureNode(row, `Pick_${index}`, xs[0] + step * index, 0, layer.pickSize[0], layer.pickSize[1]);
      ensureNode(pick, 'Face', 0, 0, layer.pickFaceSize[0], layer.pickFaceSize[1]);
      // 金边独立盖在头像之上，避免头像遮住选中态。
      const frame = ensureNode(pick, 'Frame', 0, 0, layer.pickSize[0], layer.pickSize[1]);
      applySpriteBox(frame, P0_DEPLOY_LAYER.pick, this.library, layer.pickSize[0], layer.pickSize[1]);
      const lock = ensureNode(pick, 'Lock', layer.lock[0], layer.lock[1], layer.lockSize[0], layer.lockSize[1]);
      applySpriteBox(lock, 'icon_lock.png', this.library, layer.lockSize[0], layer.lockSize[1]);
      const check = ensureNode(pick, 'Check', layer.checkOffset[0], layer.checkOffset[1], layer.checkSize[0], layer.checkSize[1]);
      applySpriteBox(check, P0_DEPLOY_LAYER.check, this.library, layer.checkSize[0], layer.checkSize[1]);
      const name = ensureLabel(pick, 'Name', '', layer.pickName[0], layer.pickName[1], 20);
      name.color = new Color().fromHEX(INK);
      name.enableWrapText = false;
      name.node.getComponent(UITransform)?.setContentSize(layer.pickNameSize[0], layer.pickNameSize[1]);
      const reason = ensureLabel(pick, 'LockReason', '', layer.lockReason[0], layer.lockReason[1], 16);
      reason.color = new Color().fromHEX(INK);
      reason.enableWrapText = false;
      reason.node.getComponent(UITransform)?.setContentSize(layer.lockReasonSize[0], layer.lockReasonSize[1]);
    }

    const confirm = ensureNode(panel, 'Btn_Confirm', layer.confirm[0], layer.confirm[1], layer.confirmSize[0], layer.confirmSize[1]);
    applySpriteBox(confirm, P0_DEPLOY_LAYER.confirm, this.library, layer.confirmSize[0], layer.confirmSize[1]);
    this.paintWhite(confirm);
    this.confirmButton = confirm;
    this.hideConfirmLabels();
    close.setSiblingIndex(panel.children.length - 1);
  }

  private bindLayer(): void {
    const panel = this.deployPanel;
    if (!panel) {
      return;
    }
    bindTap(this.closeButton, () => this.onClose());
    bindTap(this.confirmButton, () => this.onConfirm());
    for (let index = 0; index < 2; index += 1) {
      bindTap(panel.getChildByName(`DeploySlot_${index}`)?.getChildByName('Skill') ?? null, () => this.onSkill(index));
    }
    const row = panel.getChildByName('PickRow');
    for (let index = 0; index < 8; index += 1) {
      const pick = row?.getChildByName(`Pick_${index}`) ?? null;
      const heroId = this.cards[index]?.heroId;
      if (heroId && !this.cards[index].locked) {
        bindTap(pick, () => this.onPick(heroId));
      }
    }
    this.bindPickScroll(row);
  }

  private bindPickScroll(row: Node | null): void {
    if (!row) {
      return;
    }
    row.off(Node.EventType.TOUCH_START);
    row.on(Node.EventType.TOUCH_START, () => { this.pickDragDistance = 0; });
    row.off(Node.EventType.TOUCH_MOVE);
    row.on(Node.EventType.TOUCH_MOVE, (event: EventTouch) => {
      const dx = event.getDelta().x;
      this.pickDragDistance += Math.abs(dx);
      const xs = layout.deployLayer.pickXs as number[];
      const step = xs.length > 1 ? xs[1] - xs[0] : 140;
      const maxScroll = Math.max(0, this.cards.length - xs.length) * step;
      if (maxScroll <= 0) {
        return;
      }
      this.pickScroll = Math.min(Math.max(this.pickScroll - dx, 0), maxScroll);
      this.paintPicks(this.deployPanel ?? this.node);
    });
  }

  private unbindLayer(): void {
    const panel = childByName(this.node, 'Panel_Deploy');
    unbindTap(childByName(panel, 'Btn_Close'));
    unbindTap(childByName(panel, 'Btn_Confirm'));
    unbindTap(childByName(this.node, 'Btn_Confirm'));
    for (let index = 0; index < 2; index += 1) {
      unbindTap(childByName(childByName(panel, `DeploySlot_${index}`), 'Skill'));
    }
    const row = childByName(panel, 'PickRow');
    if (row) {
      row.off(Node.EventType.TOUCH_MOVE);
      row.off(Node.EventType.TOUCH_START);
    }
    for (let index = 0; index < 8; index += 1) {
      unbindTap(childByName(row, `Pick_${index}`));
    }
  }

  /** 确认出战切图已烤字；关掉所有 Label，避免叠字。 */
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
