import { _decorator, BlockInputEvents, Color, Component, Graphics, Label, Node, Sprite, SpriteFrame, Tween, UIOpacity, UITransform, Vec3, isValid, resources, tween } from 'cc';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { SafeAreaHelper } from '../ui/SafeAreaHelper';
import { applySprite, applySpriteBox, bindTap, captureSpriteLibrary, childByName, ensureLabel, ensureNode, spriteSize, tintBlock, unbindTap } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { UiTokens } from '../ui/UiTokens';
import layout from '../ui/p0Layout.json';
import {
  P0_CAMP_MAIN,
  P0_BTN_SKIN,
  P0_HEADER_RESOURCES,
  P0_HERO_CARDS,
  P0_LEVEL_BRIEF,
  P0_LEVEL_STARS_1,
  P0_LEVEL_STARS_SIZE,
  P0_PILL_BG,
  P0_SPRITE_LIB_NODE,
  P0_TAB_ORDER,
  P0_TABS,
  P0_FROST_TITLE_PLATE,
  P0_TOAST_UNLOCK,
  type LevelNodeVisual,
} from '../ui/p0UiMap';

import heroesJson from '../../resources/configs/heroes.json';
import { visualForLevel, levelNumPlateSprite, showsClearStar } from '../ui/levelNodeVisual';
import { listCampaignChapterLevels, listCampaignLevels } from './campaignLevels';
import { BlacksmithOverlay } from './BlacksmithOverlay';
import { barracksUpgradePreview } from './campFlow';
import {
  ADVENTURE_CHAPTER_BG_CH1,
  ADVENTURE_CHAPTER_BG_FROST,
  CHAPTER_TITLE_PLATE,
  CHAPTER_TITLE_PLATE_SIZE,
  FROST_ENTER_CROSSFADE,
  FROST_ENTER_DURATION,
  FROST_ENTER_FX,
  FROST_ENTER_FX_SIZE,
  FROST_TITLE_PLATE_SIZE,
  adventureChapterBg,
  chapterTitleView,
  markFrostEnterSeen,
  shouldPlayFrostEnter,
} from './frostMap';
import {
  BARRACKS_VISIT_TOAST,
  CAMP_DEPLOY,
  CAMP_SKY_ART,
  CHAPTER_PAD,
  adventureNodeBlockedToast,
  campArtSize,
  campCaptionOffset,
  buildAdventureNodes,
  buildCampBuildings,
  buildHeroRoster,
  briefingGoalCountText,
  deployTargetLevelId,
  heroDetailView,
  levelBriefingView,
  palaceLightView,
  resolveHeroTabClick,
  openAdventureNode,
  panelActive,
  resolveCampBuildingClick,
  resolveLobbyTab,
  tabBarItems,
  upgradeNeedLine,
  warehouseLightView,
} from './lobbyPlay';
import { shortCampTaskText } from './campFlow';
import { LobbyTabId } from './SceneNames';
import { SceneRouter } from './SceneRouter';
import { commitRun, consumePendingLevelBrief, finishBarracksTutorial, finishShortCampBarracks, finishShortCampPalace, getRun, resolveLobbyLanding } from './runRoute';

const { ccclass, property } = _decorator;

const PILL_W = 200;
const PILL_H = 52;

/**
 * 大厅三 Tab：顶栏仅等级 / 木材 / 矿石。营地是天空底 + 五栋立牌，出战只留营地一颗。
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

  private activeTab: LobbyTabId = 'adventure';
  private library: SpriteLibrary = new Map();
  private barracksCelebrationGate: 1 | 2 | null = null;
  private briefLevelId: string | null = null;
  private detailHeroId: string | null = null;

  onLoad(): void {
    SafeAreaHelper.resolve();
    // 先抓 P0SpriteRefs，再 ensureTree 里 applySprite（出战/底栏/标题）才有帧
    this.library = captureSpriteLibrary(this.node.getChildByName(P0_SPRITE_LIB_NODE));
    this.ensureTree();
    this.refreshHeader();
    this.refreshChapterPad();
    this.refreshLevelNodes();
    this.refreshCamp();
    this.paintCampSky();
    this.refreshHeroRoster();
    const landing = resolveLobbyLanding(getRun());
    const brief = consumePendingLevelBrief(landing.next);
    commitRun(brief.next);
    this.switchTab(landing.tab);
    if (brief.levelId && landing.tab === 'adventure') {
      this.showLevelBrief(brief.levelId);
    }
    const legacyBattle = this.headerBar?.getChildByName('Btn_Battle') ?? null;
    if (legacyBattle) {
      legacyBattle.active = false;
    }
    bindTap(this.panelCamp?.getChildByName(CAMP_DEPLOY.nodeName) ?? null, () => this.enterCurrentLevel());
    this.bindLevelNodes();
    this.bindCampBuildings();
    this.bindHeroRoster();
    P0_TAB_ORDER.forEach((tab) => {
      bindTap(this.tabBar?.getChildByName(`Tab_${tab}`) ?? null, () => this.switchTab(tab));
    });
    this.applyPendingBarracksVisit();
  }

  /**
   * 大厅常驻：对局回来只是把节点重新 active，不会再走 onLoad。
   * 这里按 getRun() 最新进度重画，并落地 Tab / 待打开简报。不重复绑事件或重建树。
   */
  onEnable(): void {
    this.refreshHeader();
    this.refreshCamp();
    this.paintCampSky();
    this.refreshHeroRoster();
    this.refreshLevelNodes();
    const landing = resolveLobbyLanding(getRun());
    const brief = consumePendingLevelBrief(landing.next);
    commitRun(brief.next);
    this.switchTab(landing.tab);
    if (brief.levelId && landing.tab === 'adventure') {
      this.showLevelBrief(brief.levelId);
    }
    this.applyPendingBarracksVisit();
  }

  switchTab(tab: LobbyTabId): void {
    this.hideHeroDetail();
    this.hideWarehouse();
    this.hidePalace();
    const progress = this.campGateProgress();
    const resolved = resolveLobbyTab(progress.pendingBarracksOnly, tab, progress.pendingShortCamp);
    if (resolved.toast) {
      this.showLobbyToast(resolved.toast);
    }
    this.activeTab = resolved.tab;
    const panels = panelActive(resolved.tab);
    if (this.panelAdventure) {
      this.panelAdventure.active = panels.adventure;
    }
    if (this.panelCamp) {
      this.panelCamp.active = panels.camp;
    }
    if (this.panelHero) {
      this.panelHero.active = panels.hero;
    }
    this.refreshTabs();
    this.refreshHeader();
    if (this.activeTab === 'adventure') {
      this.refreshLevelNodes();
      this.refreshChapterPad({ allowIntro: true });
    }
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

  /** 营地出战：当前主线关先出浮层，再进选人。顶栏不再放第二颗出战。 */
  enterCurrentLevel(): void {
    const progress = this.campGateProgress();
    if (progress.pendingBarracksOnly) {
      this.showLobbyToast(BARRACKS_VISIT_TOAST);
      return;
    }
    if (progress.pendingShortCamp) {
      this.showLobbyToast(shortCampTaskText(progress.pendingShortCamp));
      return;
    }
    const levelId = deployTargetLevelId(progress.mainlineStage);
    if (!levelId) {
      return;
    }
    this.openLevel(levelId);
  }

  private openLevel(levelId: string): void {
    const current = getRun();
    const blocked = adventureNodeBlockedToast(current, levelId);
    if (blocked) {
      this.showLobbyToast(blocked, this.adventureNodeOf(levelId));
      if (current.progress.pendingBarracksOnly || current.progress.pendingShortCamp) {
        this.switchTab('camp');
      }
      return;
    }
    const briefing = levelBriefingView(levelId);
    if (!briefing) {
      return;
    }
    this.showLevelBrief(briefing.levelId);
  }

  private confirmBriefDeploy(): void {
    const levelId = this.briefLevelId;
    if (!levelId) {
      return;
    }
    const next = openAdventureNode(getRun(), levelId);
    if (next.phase !== 'heroSelect' || next.levelId !== levelId) {
      const blocked = adventureNodeBlockedToast(getRun(), levelId);
      if (blocked) {
        this.showLobbyToast(blocked, this.adventureNodeOf(levelId));
      }
      this.hideLevelBrief();
      return;
    }
    this.hideLevelBrief();
    commitRun(next);
    SceneRouter.goHeroSelect();
  }

  private refreshHeader(): void {
    const progress = getRun().progress;
    const titleArt = this.headerBar?.getChildByName('TitleCamp') ?? null;
    if (titleArt) {
      titleArt.active = this.activeTab !== 'adventure';
      if (this.activeTab === 'camp') {
        applySpriteBox(titleArt, P0_CAMP_MAIN.title, this.library, 368, 100);
      } else if (this.activeTab === 'hero') {
        applySpriteBox(titleArt, P0_BTN_SKIN.primary, this.library, 290, 64);
      }
    }
    if (this.titleLabel) {
      this.titleLabel.node.active = this.activeTab === 'hero';
      this.titleLabel.fontSize = 34;
      this.titleLabel.lineHeight = 42;
      this.titleLabel.isBold = true;
      this.titleLabel.color = new Color().fromHEX('#FFF3D6');
      this.titleLabel.enableOutline = true;
      this.titleLabel.outlineColor = new Color().fromHEX('#63350F');
      this.titleLabel.outlineWidth = 3;
      this.titleLabel.node.getComponent(UITransform)?.setContentSize(280, 54);
      this.titleLabel.string = '英雄';
      this.titleLabel.node.setSiblingIndex(this.titleLabel.node.parent!.children.length - 1);
    }
    const summary = this.headerBar?.getChildByName('ResourceLabel');
    if (summary) {
      summary.active = false;
    }
    P0_HEADER_RESOURCES.forEach((item) => {
      const pill = this.headerBar?.getChildByName(`Pill_${item.id}`) ?? null;
      if (pill) pill.active = this.activeTab === 'camp';
      applySprite(pill, P0_PILL_BG, this.library);
      const size = spriteSize(P0_PILL_BG);
      pill?.getComponent(UITransform)?.setContentSize(size.width, size.height);
      applySpriteBox(pill?.getChildByName('Icon') ?? null, item.icon, this.library, 36, 36);
      const kind = pill?.getChildByName('KindLabel')?.getComponent(Label);
      if (kind) {
        kind.string = item.caption;
        kind.fontSize = 12;
        kind.lineHeight = 16;
        kind.overflow = 0;
        kind.enableWrapText = false;
        kind.isBold = false;
        kind.color = new Color().fromHEX('#67401F');
        kind.node.active = true;
        kind.node.setPosition(new Vec3(layout.pillKind[0], layout.pillKind[1], 0));
        kind.node.getComponent(UITransform)?.setContentSize(72, 18);
      }
      const value = pill?.getChildByName('ValueLabel')?.getComponent(Label);
      if (value) {
        // CLAMP (overflow 1) drops the glyphs when lineHeight >= the label height.
        // That hid 8 / 1200 / 340 even though the string was already assigned.
        value.string = headerValue(item.id, progress);
        value.fontSize = 16;
        value.lineHeight = 20;
        value.overflow = 0;
        value.enableWrapText = false;
        value.isBold = false;
        value.color = new Color().fromHEX('#563217');
        value.isBold = true;
        value.node.active = true;
        value.node.setPosition(new Vec3(layout.pillLabel[0], layout.pillLabel[1], 0));
        value.node.getComponent(UITransform)?.setContentSize(84, 24);
      }
    });
  }

  private refreshTabs(): void {
    const plate = this.tabBar?.getChildByName('TabPlate') ?? null;
    if (plate) {
      plate.setPosition(new Vec3(0, -574, 0));
      applySpriteBox(plate, P0_CAMP_MAIN.tabBarBg, this.library, 686, 130);
    }
    const progress = this.campGateProgress();
    tabBarItems(this.activeTab).forEach((tab) => {
      const node = this.tabBar?.getChildByName(tab.nodeName) ?? null;
      if (!node) {
        return;
      }
      const icon = node.getChildByName('Icon') ?? node;
      const highlight = ensureNode(node, 'SelectedPlate', 0, -8, 224, 138);
      applySpriteBox(highlight, P0_CAMP_MAIN.tabSelected, this.library, 224, 138);
      highlight.active = tab.id === this.activeTab;
      highlight.setSiblingIndex(0);
      const iconSize = tab.id === 'camp' ? 100 : 76;
      applySpriteBox(icon, tab.sprite, this.library, iconSize, iconSize);
      // 只亮当前 Tab：选中全白，未选中压暗；避免冒险屏看起来像亮了英雄
      const locked = (progress.pendingBarracksOnly || !!progress.pendingShortCamp) && tab.id !== 'camp';
      const sprite = icon.getComponent(Sprite);
      if (sprite) {
        sprite.color = new Color(255, 255, 255, locked ? 120 : 255);
      }
      const caption = node.getChildByName('Caption')?.getComponent(Label);
      if (caption) {
        caption.color = new Color().fromHEX(locked ? '#DCC39D' : '#FFF6DC');
        caption.enableOutline = true;
        caption.outlineColor = new Color().fromHEX('#633911');
        caption.outlineWidth = 3;
        caption.isBold = true;
      }
    });
  }

  private playingFrostEnter = false;
  private readonly frostEnterTweenTargets = new Set<UIOpacity>();

  private chapterTitleLocal(): { x: number; y: number } {
    const frost = adventureChapterBg(getRun().progress.mainlineStage) === ADVENTURE_CHAPTER_BG_FROST;
    return {
      x: CHAPTER_PAD.x + layout.chapterPad.caption[0],
      y: frost ? layout.frostTitleY : layout.headerTitle[1],
    };
  }

  /** 标题挂在冒险面板上，避免跟垫底图一起被淡出，也避免被霜原下一张挡住。 */
  private takeChapterTitleNode(name: string): Node | null {
    const parent = this.panelAdventure;
    if (!parent) {
      return null;
    }
    const pad = parent.getChildByName(CHAPTER_PAD.nodeName);
    const existing = parent.getChildByName(name) ?? pad?.getChildByName(name) ?? null;
    if (!existing) {
      return null;
    }
    if (existing.parent !== parent) {
      existing.removeFromParent();
      parent.addChild(existing);
    }
    const at = this.chapterTitleLocal();
    existing.setPosition(at.x, at.y, 0);
    return existing;
  }

  private opacityOf(node: Node | null): UIOpacity | null {
    if (!node) {
      return null;
    }
    return node.getComponent(UIOpacity) ?? node.addComponent(UIOpacity);
  }

  private stopFrostEnterTweens(): void {
    // Cocos 销毁子节点后才调用大厅组件的 onDestroy。
    for (const target of this.frostEnterTweenTargets) {
      Tween.stopAllByTarget(target);
    }
    this.frostEnterTweenTargets.clear();
  }

  private finishFrostEnter(): void {
    if (!this.playingFrostEnter) {
      return;
    }
    this.stopFrostEnterTweens();
    const pad = this.panelAdventure?.getChildByName(CHAPTER_PAD.nodeName) ?? null;
    this.paintChapterMap(pad, ADVENTURE_CHAPTER_BG_FROST);
    const sprite = pad?.getComponent(Sprite);
    if (sprite) {
      sprite.color = new Color().fromHEX('#FFFFFF');
    }
    const padOp = this.opacityOf(pad);
    if (padOp) {
      padOp.opacity = 255;
    }
    const next = this.panelAdventure?.getChildByName('ChapterPadNext');
    if (next) {
      next.active = false;
    }
    const band = this.panelAdventure?.getChildByName('FrostEnterBand');
    if (band) {
      band.active = false;
    }
    const plate = this.takeChapterTitleNode('ChapterTitlePlate');
    if (plate) {
      plate.active = true;
      const op = this.opacityOf(plate);
      if (op) {
        op.opacity = 255;
      }
    }
    const caption = this.takeChapterTitleNode('Caption');
    if (caption) {
      caption.active = true;
      const op = this.opacityOf(caption);
      if (op) {
        op.opacity = 255;
      }
    }
    pad?.setSiblingIndex(0);
    if (plate) {
      plate.setSiblingIndex(1);
    }
    if (caption) {
      caption.setSiblingIndex(2);
    }
    this.playingFrostEnter = false;
  }

  private playFrostEnter(): void {
    const parent = this.panelAdventure;
    const pad = parent?.getChildByName(CHAPTER_PAD.nodeName) ?? null;
    if (!parent || !pad) {
      this.playingFrostEnter = false;
      return;
    }
    this.stopFrostEnterTweens();
    this.paintChapterMap(pad, ADVENTURE_CHAPTER_BG_CH1);
    const padSprite = pad.getComponent(Sprite);
    if (padSprite) {
      padSprite.color = new Color().fromHEX('#FFFFFF');
    }
    const padOp = this.opacityOf(pad);
    if (padOp) {
      padOp.opacity = 255;
    }
    const next = parent.getChildByName('ChapterPadNext')
      ?? ensureNode(parent, 'ChapterPadNext', CHAPTER_PAD.x, CHAPTER_PAD.y, CHAPTER_PAD.width, CHAPTER_PAD.height);
    this.paintChapterMap(next, ADVENTURE_CHAPTER_BG_FROST);
    const nextSprite = next.getComponent(Sprite);
    if (nextSprite) {
      nextSprite.color = new Color().fromHEX('#FFFFFF');
    }
    next.active = true;
    const nextOp = this.opacityOf(next);
    if (nextOp) {
      nextOp.opacity = 0;
    }
    pad.setSiblingIndex(0);
    next.setSiblingIndex(1);
    const plate = this.takeChapterTitleNode('ChapterTitlePlate');
    const caption = this.takeChapterTitleNode('Caption');
    if (plate) {
      plate.setSiblingIndex(2);
    }
    if (caption) {
      caption.setSiblingIndex(3);
    }
    for (const node of [plate, caption]) {
      if (!node) {
        continue;
      }
      node.active = true;
      const op = this.opacityOf(node);
      if (op) {
        op.opacity = 0;
      }
    }
    const band = parent.getChildByName('FrostEnterBand')
      ?? ensureNode(parent, 'FrostEnterBand', 0, 0, FROST_ENTER_FX_SIZE[0], FROST_ENTER_FX_SIZE[1]);
    band.active = true;
    band.setSiblingIndex(parent.children.length - 1);
    const bandOp = this.opacityOf(band);
    if (bandOp) {
      bandOp.opacity = 0;
    }
    resources.load(FROST_ENTER_FX, SpriteFrame, (err, frame) => {
      if (err || !frame || !isValid(band, true)) {
        return;
      }
      const sprite = band.getComponent(Sprite) ?? band.addComponent(Sprite);
      sprite.sizeMode = 0;
      sprite.color = Color.WHITE;
      sprite.spriteFrame = frame;
      band.getComponent(UITransform)?.setContentSize(FROST_ENTER_FX_SIZE[0], FROST_ENTER_FX_SIZE[1]);
    });
    const fade = FROST_ENTER_CROSSFADE;
    if (padOp) {
      this.frostEnterTweenTargets.add(padOp);
      tween(padOp).to(fade, { opacity: 0 }, { easing: 'quadIn' }).start();
    }
    if (nextOp) {
      this.frostEnterTweenTargets.add(nextOp);
      tween(nextOp).to(fade, { opacity: 255 }, { easing: 'quadOut' }).start();
    }
    if (bandOp) {
      this.frostEnterTweenTargets.add(bandOp);
      tween(bandOp)
        .to(fade, { opacity: 255 }, { easing: 'quadOut' })
        .to(fade, { opacity: 0 }, { easing: 'quadIn' })
        .start();
    }
    for (const node of [plate, caption]) {
      const op = this.opacityOf(node);
      if (!op) {
        continue;
      }
      this.frostEnterTweenTargets.add(op);
      tween(op).to(fade, { opacity: 255 }, { easing: 'quadOut' }).start();
    }
    this.scheduleOnce(this.finishFrostEnter, FROST_ENTER_DURATION);
  }

  private paintChapterMap(node: Node | null, file: string): void {
    node?.setPosition(new Vec3(0, 0, 0));
    applySpriteBox(node, file, this.library, 720, 1280);
  }

  private refreshChapterPad(opts?: { allowIntro?: boolean }): void {
    if (this.playingFrostEnter) {
      return;
    }
    const pad = this.panelAdventure?.getChildByName(CHAPTER_PAD.nodeName) ?? null;
    if (!pad) {
      return;
    }
    const stage = getRun().progress.mainlineStage;
    const view = chapterTitleView(stage);
    const playIntro = !!opts?.allowIntro
      && this.activeTab === 'adventure'
      && !!this.panelAdventure?.active
      && shouldPlayFrostEnter(getRun().progress);
    const bg = playIntro ? ADVENTURE_CHAPTER_BG_CH1 : adventureChapterBg(stage);
    this.paintChapterMap(pad, bg);
    const sprite = pad.getComponent(Sprite);
    if (sprite) {
      sprite.color = new Color().fromHEX('#FFFFFF');
    }
    const padOp = this.opacityOf(pad);
    if (padOp) {
      padOp.opacity = 255;
    }
    const parent = this.panelAdventure!;
    const at = this.chapterTitleLocal();
    const plate = this.takeChapterTitleNode('ChapterTitlePlate')
      ?? ensureNode(parent, 'ChapterTitlePlate', at.x, at.y, CHAPTER_TITLE_PLATE_SIZE[0], CHAPTER_TITLE_PLATE_SIZE[1]);
    plate.setPosition(at.x, at.y, 0);
    const plateFile = view.plate ? P0_FROST_TITLE_PLATE : CHAPTER_TITLE_PLATE;
    const plateSize = view.plate ? FROST_TITLE_PLATE_SIZE : CHAPTER_TITLE_PLATE_SIZE;
    applySpriteBox(plate, plateFile, this.library, ...plateSize);
    this.paintWhite(plate);
    plate.active = true;
    const plateOp = this.opacityOf(plate);
    if (plateOp) {
      plateOp.opacity = playIntro ? 0 : 255;
    }
    const captionNode = this.takeChapterTitleNode('Caption');
    const caption = captionNode?.getComponent(Label)
      ?? ensureLabel(parent, 'Caption', view.caption, at.x, at.y, 22);
    caption.node.setPosition(at.x, at.y, 0);
    caption.string = view.caption;
    caption.fontSize = 32;
    caption.lineHeight = 40;
    caption.isBold = true;
    caption.node.getComponent(UITransform)?.setContentSize(300, 48);
    if (view.outlineWidth) {
      caption.color = new Color().fromHEX(view.fill);
      caption.enableOutline = true;
      caption.outlineColor = new Color().fromHEX(view.outline);
      caption.outlineWidth = view.outlineWidth;
    } else {
      caption.color = new Color().fromHEX('#FFF3D6');
      caption.enableOutline = true;
      caption.outlineColor = new Color().fromHEX('#563217');
      caption.outlineWidth = 2;
    }
    const captionOp = this.opacityOf(caption.node);
    if (captionOp) {
      captionOp.opacity = playIntro && view.plate ? 0 : 255;
    }
    pad.setSiblingIndex(0);
    plate.setSiblingIndex(1);
    caption.node.setSiblingIndex(2);
    const leftover = this.panelAdventure?.getChildByName('ChapterPadNext');
    if (leftover) {
      leftover.active = false;
    }
    const band = this.panelAdventure?.getChildByName('FrostEnterBand');
    if (band && !playIntro) {
      band.active = false;
    }
    if (playIntro) {
      this.playingFrostEnter = true;
      commitRun({ ...getRun(), progress: markFrostEnterSeen(getRun().progress) });
      this.playFrostEnter();
    }
  }

  private refreshLevelNodes(): void {
    const [w, h] = [66, 56];
    const stage = getRun().progress.mainlineStage;
    const visible = new Set(buildAdventureNodes(stage).map((level) => level.nodeName));
    listCampaignLevels().forEach((level) => {
      const node = this.panelAdventure?.getChildByName(`LevelNode_${level.id}`) ?? null;
      if (node) {
        node.active = visible.has(`LevelNode_${level.id}`);
      }
    });
    const slots = adventureChapterBg(stage) === ADVENTURE_CHAPTER_BG_CH1
      ? layout.summerLevelNodes
      : layout.frostLevelNodes;
    buildAdventureNodes(stage).forEach((level) => {
      const node = this.panelAdventure?.getChildByName(level.nodeName) ?? null;
      applySpriteBox(node, level.sprite, this.library, w, h);
      if (!node) {
        return;
      }
      const slot = slots[(level.mainlineIndex - 1) % slots.length];
      node.setPosition(slot[0], slot[1], 0);
      const ring = node.getChildByName('LockRing');
      if (ring) ring.active = false;
      this.paintWhite(node);
      this.mountLevelNumPlate(node, level.mainlineIndex, level.visual);
    });
  }

  private mountLevelNumPlate(node: Node, mainlineIndex: number, visual: LevelNodeVisual): void {
    const [plateW, plateH] = layout.levelNumPlateSize;
    const [plateX, plateY] = layout.levelCaption;
    const plate = ensureNode(node, 'NumPlate', plateX, plateY, plateW, plateH);
    applySpriteBox(plate, levelNumPlateSprite(visual), this.library, plateW, plateH);
    plate.active = true;
    const caption = ensureLabel(node, 'Caption', `${mainlineIndex}`, plateX, plateY, 18);
    caption.string = `${mainlineIndex}`;
    caption.overflow = 0;
    caption.enableWrapText = false;
    caption.color = new Color().fromHEX('#3A2A18');
    caption.node.getComponent(UITransform)?.setContentSize(plateW, plateH);
    const [starW, starH] = P0_LEVEL_STARS_SIZE;
    const starY = plateY - plateH / 2 - starH / 2;
    const star = ensureNode(node, 'ClearStar', plateX, starY, starW, starH);
    applySpriteBox(star, P0_LEVEL_STARS_1, this.library, starW, starH);
    star.active = showsClearStar(visual);
    const name = node.getChildByName('NameLabel');
    if (name) {
      name.active = false;
    }
    node.children.forEach((child) => {
      if (child.name === 'Caption' || child.name === 'NumPlate' || child.name === 'LockRing' || child.name === 'ClearStar') {
        return;
      }
      const leftover = child.getComponent(Label);
      if (leftover && /主线/.test(leftover.string)) {
        leftover.string = '';
        child.active = false;
      }
    });
    caption.node.setSiblingIndex(node.children.length - 1);
  }

  private bindLevelNodes(): void {
    buildAdventureNodes(getRun().progress.mainlineStage).forEach((level) => {
      const node = this.panelAdventure?.getChildByName(level.nodeName) ?? null;
      bindTap(node, () => this.openLevel(level.levelId));
      bindTap(node?.getChildByName('NumPlate') ?? null, () => this.openLevel(level.levelId));
      bindTap(node?.getChildByName('ClearStar') ?? null, () => this.openLevel(level.levelId));
    });
  }

  private refreshHeroRoster(): void {
    const progress = getRun().progress;
    const [w, h] = layout.heroRoster.size;
    buildHeroRoster(heroesJson.heroes, progress.mainlineStage, progress.unlockedHeroIds).forEach((row) => {
      const node = this.panelHero?.getChildByName(row.nodeName) ?? null;
      applySpriteBox(node, row.sprite, this.library, w, h);
      const badge = node?.getChildByName('Badge') ?? null;
      if (badge) {
        badge.active = !!row.badge;
        if (row.badge) {
          applySprite(badge, row.badge, this.library);
        }
      }
      const lock = node?.getChildByName('LockIcon') ?? null;
      if (lock) {
        lock.active = row.locked;
        applySprite(lock, P0_HERO_CARDS.lockIcon, this.library);
      }
      const face = node?.getChildByName('Face') ?? (node ? ensureNode(node, 'Face', layout.heroRoster.face[0], layout.heroRoster.face[1], layout.heroRoster.faceSize[0], layout.heroRoster.faceSize[1]) : null);
      if (face && node) {
        face.active = true;
        const size = layout.heroRoster.faceSize[0];
        applySpriteBox(face, row.face, this.library, size, size);
        face.setSiblingIndex(0);
        const portrait = face.getComponent(Sprite);
        if (portrait) portrait.grayscale = row.locked;
      }
      const name = node?.getChildByName('NameLabel')?.getComponent(Label);
      if (name) {
        name.string = row.caption;
        name.fontSize = row.locked ? 18 : 24;
        name.lineHeight = row.locked ? 21 : 28;
        name.overflow = 1;
        name.enableWrapText = true;
        name.horizontalAlign = 1;
        name.color = new Color().fromHEX(row.locked ? '#594B3E' : UiTokens.text.primary);
        name.node.getComponent(UITransform)?.setContentSize(140, row.locked ? 48 : 34);
      }
      const rarity = node?.getChildByName('RarityLabel')?.getComponent(Label);
      if (rarity) {
        rarity.string = row.locked ? '' : row.rarity;
        rarity.node.active = !row.locked;
      }
    });
  }

  onDestroy(): void {
    this.unschedule(this.finishFrostEnter);
    this.stopFrostEnterTweens();
    const toast = childByName(this.node, 'LobbyToast');
    if (toast) {
      Tween.stopAllByTarget(toast.getComponent(UIOpacity) ?? toast);
    }
    const barracks = childByName(this.panelCamp, 'Building_Barracks');
    if (barracks) {
      Tween.stopAllByTarget(barracks);
    }
    unbindTap(childByName(this.panelCamp, CAMP_DEPLOY.nodeName));
    P0_TAB_ORDER.forEach((tab) => unbindTap(childByName(this.tabBar, `Tab_${tab}`)));
    listCampaignLevels().forEach((level) => {
      const node = childByName(this.panelAdventure, `LevelNode_${level.id}`);
      unbindTap(node);
      unbindTap(childByName(node, 'NumPlate'));
    });
    buildCampBuildings().forEach((building) => unbindTap(childByName(this.panelCamp, building.nodeName)));
    buildHeroRoster(heroesJson.heroes, 1, []).forEach((row) => unbindTap(childByName(this.panelHero, row.nodeName)));
    const heroDetail = childByName(this.node, 'Overlay_HeroDetail');
    unbindTap(childByName(heroDetail, 'Btn_Close'));
    unbindTap(childByName(heroDetail, 'Backdrop'));
    const brief = childByName(this.node, 'Overlay_LevelBrief');
    const briefPanel = childByName(brief, 'Panel');
    unbindTap(childByName(brief, 'Btn_Close'));
    unbindTap(childByName(brief, 'Btn_Deploy'));
    unbindTap(childByName(briefPanel, 'Btn_Close'));
    unbindTap(childByName(briefPanel, 'Btn_Deploy'));
    unbindTap(childByName(brief, 'Backdrop'));
    const barracksBrief = childByName(this.node, 'Overlay_BarracksBrief');
    const barracksPanel = childByName(barracksBrief, 'Panel');
    unbindTap(childByName(barracksBrief, 'Backdrop'));
    unbindTap(childByName(barracksPanel, 'Btn_Close'));
    unbindTap(childByName(barracksPanel, 'Btn_Upgrade'));
    const barracksArrival = childByName(this.node, 'Overlay_BarracksArrival');
    const barracksArrivalPanel = childByName(barracksArrival, 'Panel');
    unbindTap(childByName(barracksArrival, 'Backdrop'));
    unbindTap(childByName(barracksArrivalPanel, 'Btn_ContinueAdv'));
    const warehouse = childByName(this.node, 'Overlay_Warehouse');
    unbindTap(childByName(warehouse, 'Btn_Close'));
    unbindTap(childByName(warehouse, 'Backdrop'));
    const palace = childByName(this.node, 'Overlay_Palace');
    unbindTap(childByName(palace, 'Btn_Close'));
    unbindTap(childByName(palace, 'Backdrop'));
  }

  private applyPendingBarracksVisit(): void {
    const progress = getRun().progress;
    if (!progress.pendingBarracksOnly && !progress.pendingShortCamp) {
      return;
    }
    this.switchTab('camp');
    this.refreshCamp();
  }


  private bindHeroRoster(): void {
    buildHeroRoster(heroesJson.heroes, 1, []).forEach((row) => {
      bindTap(this.panelHero?.getChildByName(row.nodeName) ?? null, () => this.onHeroRow(row.heroId));
    });
  }

  private onHeroRow(heroId: string): void {
    const progress = getRun().progress;
    const row = buildHeroRoster(heroesJson.heroes, progress.mainlineStage, progress.unlockedHeroIds).find((item) => item.heroId === heroId);
    if (!row) {
      return;
    }
    const action = resolveHeroTabClick(row);
    if (action.type === 'locked') {
      return;
    }
    this.showHeroDetail(action.heroId);
  }

  private showHeroDetail(heroId: string): void {
    const detail = heroDetailView(heroId, heroesJson.heroes);
    if (!detail) {
      return;
    }
    this.detailHeroId = heroId;
    const overlay = this.ensureHeroDetail();
    overlay.active = true;
    overlay.setSiblingIndex(this.node.children.length - 1);
    const setText = (name: string, value: string): void => {
      const label = overlay.getChildByName(name)?.getComponent(Label);
      if (label) {
        label.string = value;
        label.node.active = true;
      }
    };
    setText('Name', detail.name);
    setText('Skill', detail.skillLine);
    setText('Rarity', `稀有度 ${detail.rarity}`);
    setText('Resonance', detail.resonance);
    const art = overlay.getChildByName('Art');
    if (art) {
      applySpriteBox(art, detail.art, this.library, 200, 200);
      art.active = true;
    }
  }

  private hideHeroDetail(): void {
    this.detailHeroId = null;
    const overlay = this.node.getChildByName('Overlay_HeroDetail');
    if (overlay) {
      overlay.active = false;
    }
  }

  private ensureHeroDetail(): Node {
    let overlay = this.node.getChildByName('Overlay_HeroDetail');
    if (!overlay) {
      overlay = ensureNode(this.node, 'Overlay_HeroDetail', 0, 0, 720, 1280);
      const backdrop = ensureNode(overlay, 'Backdrop', 0, 0, 720, 1280);
      tintBlock(backdrop, '#000000', 720, 1280);
      const shade = backdrop.getComponent(Sprite);
      if (shade) {
        shade.color = new Color(0, 0, 0, 140);
      }
      tintBlock(ensureNode(overlay, 'Panel', 0, 40, 560, 620), '#F5EDE0', 560, 620);
      ensureLabel(overlay, 'Name', '', 0, 280, 28);
      ensureNode(overlay, 'Art', 0, 110, 200, 200);
      ensureLabel(overlay, 'Skill', '', 0, -40, 22);
      ensureLabel(overlay, 'Rarity', '', 0, -90, 20);
      ensureLabel(overlay, 'Resonance', '', 0, -140, 20);
      const close = ensureNode(overlay, 'Btn_Close', 220, 300, 72, 48);
      tintBlock(close, '#6B4F2A', 72, 48);
      const closeCap = ensureLabel(close, 'Caption', '关闭', 0, 0, 18);
      closeCap.color = new Color().fromHEX('#FFFFFF');
      bindTap(backdrop, () => this.hideHeroDetail());
      bindTap(close, () => this.hideHeroDetail());
    }
    overlay.active = false;
    return overlay;
  }

  private bindCampBuildings(): void {
    buildCampBuildings().forEach((building) => {
      bindTap(this.panelCamp?.getChildByName(building.nodeName) ?? null, () => this.onCampBuilding(building.nodeName));
    });
  }

  private campGateProgress(): PlayerProgressSnapshot {
    const progress = getRun().progress;
    if (this.barracksCelebrationGate === 1) {
      return { ...progress, pendingBarracksOnly: true };
    }
    if (this.barracksCelebrationGate === 2) {
      return { ...progress, pendingShortCamp: 'warehouse' };
    }
    return progress;
  }

  private onCampBuilding(nodeName: string): void {
    const action = resolveCampBuildingClick(nodeName, this.campGateProgress());
    if (action.type === 'toast') {
      this.showLobbyToast(action.text);
      return;
    }
    if (action.type === 'openBarracksBrief') {
      if (!this.barracksCelebrationGate) {
        this.showBarracksBrief(action.milestone);
      }
      return;
    }
    if (action.type === 'openHeroTab') {
      this.switchTab('hero');
      return;
    }
    if (action.type === 'openBlacksmith') {
      this.openLobbyBlacksmith();
      return;
    }
    if (action.type === 'openWarehouse') {
      this.showWarehouse();
      return;
    }
    if (action.type === 'openPalace') {
      this.showPalace();
    }
  }

  private paintCampSky(): void {
    const sky = this.node.getChildByName('CampSky');
    const size = campArtSize(CAMP_SKY_ART);
    this.paintCampSprite(sky, CAMP_SKY_ART, size.width, size.height);
  }

  private paintCampSprite(node: Node | null, file: string, w: number, h: number): void {
    applySpriteBox(node, file, this.library, w, h);
    const sprite = node?.getComponent(Sprite);
    if (sprite) {
      sprite.color = new Color(255, 255, 255, 255);
    }
  }


  private refreshDeployArt(): void {
    const deploy = this.panelCamp?.getChildByName(CAMP_DEPLOY.nodeName) ?? null;
    if (!deploy) {
      return;
    }
    applySpriteBox(deploy, P0_CAMP_MAIN.deploy, this.library, CAMP_DEPLOY.width, CAMP_DEPLOY.height);
    this.paintWhite(deploy);
    const caption = deploy.getChildByName('Caption');
    if (caption) {
      caption.active = false;
    }
  }

  private refreshCamp(): void {
    this.refreshDeployArt();
    const progress = this.campGateProgress();
    buildCampBuildings(progress.mainlineStage, progress).forEach((building) => {
      const node = this.panelCamp?.getChildByName(building.nodeName) ?? null;
      const standee = node?.getChildByName('Standee') ?? node?.getChildByName('Block') ?? null;
      this.paintCampSprite(standee, building.sprite, building.width, building.height);
      const captionY = campCaptionOffset(building.sprite);
      node?.getChildByName('Caption')?.setPosition(new Vec3(0, captionY, 0));
      const caption = node?.getChildByName('Caption')?.getComponent(Label);
      if (caption) {
        caption.string = building.caption;
        caption.color = new Color().fromHEX('#FFF3D6');
      }
      const captionBg = node?.getChildByName('CaptionBg') ?? null;
      if (captionBg) {
        applySprite(captionBg, P0_CAMP_MAIN.bldLabelBg, this.library);
        captionBg.setPosition(new Vec3(0, captionY, 0));
        captionBg.active = true;
        captionBg.setSiblingIndex(1);
        if (caption) caption.node.setSiblingIndex(node!.children.length - 1);
      }
      const lock = node?.getChildByName('LockIcon') ?? null;
      if (lock) {
        lock.active = building.locked;
        if (building.locked) {
          applySprite(lock, P0_CAMP_MAIN.lockGlow, this.library);
        }
      }
      const reason = node?.getChildByName('LockLabel')?.getComponent(Label);
      if (reason) {
        reason.string = building.lockText ?? '';
        reason.color = new Color().fromHEX('#3A2A18');
        reason.node.setPosition(new Vec3(0, captionY - 24, 0));
        reason.node.active = !!building.lockText;
      }
      const hint = node?.getChildByName('LockLabelBg') ?? null;
      if (hint) {
        hint.setPosition(new Vec3(0, captionY - 24, 0));
        hint.active = !!building.lockText;
      }
      const upgrade = node?.getChildByName('UpgradeLabel')?.getComponent(Label);
      if (upgrade) {
        const hallLine = building.nodeName === 'Building_MainHall'
          ? progress.pendingShortCamp === 'palace' ? '点击查看主殿' : upgradeNeedLine(null, progress)
          : null;
        const line = this.barracksCelebrationGate ? hallLine : building.upgradeText ?? hallLine;
        upgrade.string = line ?? '';
        upgrade.node.active = !!line;
        if (building.nodeName === 'Building_Barracks') {
          // The upgrade label sits below the usual building tap area.
          node?.getComponent(UITransform)?.setContentSize(building.width, building.height + (line ? 72 : 48));
        }
      }
    });
  }

  private adventureNodeOf(levelId: string): Node | null {
    return this.panelAdventure?.getChildByName(`LevelNode_${levelId}`) ?? null;
  }

  private toastPosition(anchor: Node | null): Vec3 {
    const [dx, dy] = layout.unlockToast.nodeOffset;
    const [fx, fy] = layout.unlockToast.defaultPos;
    if (!anchor) {
      return new Vec3(fx, fy, 0);
    }
    let x = dx;
    let y = dy;
    let cur: Node | null = anchor;
    while (cur && cur !== this.node) {
      x += cur.position.x;
      y += cur.position.y;
      cur = cur.parent;
    }
    return new Vec3(x, y, 0);
  }

  private paintWhite(node: Node | null): void {
    const sprite = node?.getComponent(Sprite);
    if (sprite) {
      sprite.color = new Color(255, 255, 255, 255);
    }
  }

  private showLobbyToast(text: string, anchor: Node | null = null): void {
    const [w, h] = layout.unlockToast.size;
    const pos = this.toastPosition(anchor);
    const toast = ensureNode(this.node, 'LobbyToast', pos.x, pos.y, w, h);
    applySpriteBox(toast, P0_TOAST_UNLOCK, this.library, w, h);
    this.paintWhite(toast);
    toast.setPosition(pos);
    toast.setSiblingIndex(this.node.children.length - 1);
    const label = ensureLabel(toast, 'Text', text, 0, 0, 22);
    label.string = text;
    label.overflow = 1;
    label.enableWrapText = false;
    label.fontSize = 22;
    label.lineHeight = 28;
    label.color = new Color().fromHEX('#3A2A18');
    label.node.getComponent(UITransform)?.setContentSize(w - 24, h - 8);
    toast.active = true;
    let opacity = toast.getComponent(UIOpacity);
    if (!opacity) {
      opacity = toast.addComponent(UIOpacity);
    }
    opacity.opacity = 255;
    Tween.stopAllByTarget(opacity);
    tween(opacity)
      .delay(1.2)
      .to(0.25, { opacity: 0 }, { easing: 'quadIn' })
      .call(() => {
        toast.active = false;
      })
      .start();
  }

  private showLevelBrief(levelId: string): void {
    const briefing = levelBriefingView(levelId);
    if (!briefing) {
      return;
    }
    this.briefLevelId = levelId;
    const overlay = this.ensureLevelBrief();
    overlay.active = true;
    overlay.setSiblingIndex(this.node.children.length - 1);
    const panel = overlay.getChildByName('Panel');
    const title = panel?.getChildByName('Title')?.getComponent(Label);
    if (title) {
      title.string = briefing.title;
      title.node.active = true;
    }
    const goalIcon = panel?.getChildByName('GoalIcon') ?? null;
    applySpriteBox(goalIcon, briefing.goalFile, this.library, layout.levelBrief.goalIconSize[0], layout.levelBrief.goalIconSize[1]);
    this.paintWhite(goalIcon);
    const count = panel?.getChildByName('GoalCount')?.getComponent(Label);
    if (count) {
      count.string = briefingGoalCountText(briefing.goalCount);
      count.node.active = !!count.string;
    }
    const moves = panel?.getChildByName('MovesBadge')?.getChildByName('Text')?.getComponent(Label);
    if (moves) {
      moves.string = String(briefing.moves);
    }
    const party = panel?.getChildByName('PartyBadge')?.getChildByName('Text')?.getComponent(Label);
    if (party) {
      party.string = String(briefing.deployCount);
    }
  }

  private hideLevelBrief(): void {
    this.briefLevelId = null;
    const overlay = this.node.getChildByName('Overlay_LevelBrief');
    if (overlay) {
      overlay.active = false;
    }
  }

  private ensureLevelBrief(): Node {
    let overlay = this.node.getChildByName('Overlay_LevelBrief');
    if (!overlay) {
      overlay = ensureNode(this.node, 'Overlay_LevelBrief', 0, 0, 720, 1280);
      const backdrop = ensureNode(overlay, 'Backdrop', 0, 0, 720, 1280);
      tintBlock(backdrop, '#000000', 720, 1280);
      const shade = backdrop.getComponent(Sprite);
      if (shade) {
        shade.color = new Color(0, 0, 0, 140);
      }
    }
    const backdrop = overlay.getChildByName('Backdrop');
    applySpriteBox(backdrop, ADVENTURE_CHAPTER_BG_CH1, this.library, 720, 1280);
    const shade = backdrop?.getComponent(Sprite);
    if (shade) shade.color = new Color(0, 0, 0, 105);
    this.mountLevelBrief(overlay);
    overlay.active = false;
    return overlay;
  }

  private mountLevelBrief(overlay: Node): void {
    const brief = layout.levelBrief;
    const panel = ensureNode(overlay, 'Panel', brief.panel[0], brief.panel[1], brief.panelSize[0], brief.panelSize[1]);
    applySpriteBox(panel, P0_LEVEL_BRIEF.panel, this.library, brief.panelSize[0], brief.panelSize[1]);
    this.paintWhite(panel);
    for (const name of ['Title', 'Objective', 'Moves', 'Deploy']) {
      const leftover = overlay.getChildByName(name);
      if (leftover) {
        leftover.active = false;
      }
    }
    const oldClose = overlay.getChildByName('Btn_Close');
    const oldDeploy = overlay.getChildByName('Btn_Deploy');

    const title = ensureLabel(panel, 'Title', '', brief.title[0], brief.title[1], 28);
    title.color = new Color().fromHEX('#3A2A18');
    title.enableWrapText = false;
    title.fontSize = 34;
    title.isBold = true;
    title.lineHeight = 36;
    title.node.getComponent(UITransform)?.setContentSize(520, 44);

    ensureNode(panel, 'GoalIcon', brief.goalIcon[0], brief.goalIcon[1], brief.goalIconSize[0], brief.goalIconSize[1]);
    const count = ensureLabel(panel, 'GoalCount', '', brief.goalCount[0], brief.goalCount[1], 32);
    count.color = new Color().fromHEX('#3A2A18');
    count.enableWrapText = false;
    count.node.getComponent(UITransform)?.setContentSize(160, 48);
    count.isBold = true;

    const divider = ensureNode(panel, 'TitleDivider', 0, 123, 432, 15);
    applySpriteBox(divider, P0_LEVEL_BRIEF.divider, this.library, 432, 15);
    count.isBold = true;

    const styleBadge = (name: string, pos: number[], art: string, width: number): void => {
      const badge = ensureNode(panel, name, pos[0], pos[1], brief.badgeSize[0], brief.badgeSize[1]);
      applySpriteBox(badge, P0_LEVEL_BRIEF.badge, this.library, brief.badgeSize[0], brief.badgeSize[1]);
      this.paintWhite(badge);
      const icon = ensureNode(badge, 'Icon', -27, 0, width, 33);
      applySpriteBox(icon, art, this.library, width, 33);
      const label = ensureLabel(badge, 'Text', '', 25, 0, 28);
      label.isBold = true;
      label.color = new Color().fromHEX('#3A2A18');
      label.enableWrapText = false;
      label.overflow = 2;
      label.fontSize = 28;
      label.lineHeight = 34;
      label.node.getComponent(UITransform)?.setContentSize(78, brief.badgeSize[1]);
    };
    styleBadge('MovesBadge', brief.movesBadge, P0_LEVEL_BRIEF.movesIcon, 33);
    styleBadge('PartyBadge', brief.partyBadge, P0_LEVEL_BRIEF.partyIcon, 47);

    const close = ensureNode(panel, 'Btn_Close', brief.close[0], brief.close[1], brief.closeSize[0], brief.closeSize[1]);
    applySpriteBox(close, P0_LEVEL_BRIEF.close, this.library, brief.closeSize[0], brief.closeSize[1]);
    this.paintWhite(close);
    const closeCap = close.getChildByName('Caption');
    if (closeCap) {
      closeCap.active = false;
    }

    const deploy = ensureNode(panel, 'Btn_Deploy', brief.battle[0], brief.battle[1], brief.battleSize[0], brief.battleSize[1]);
    applySpriteBox(deploy, P0_CAMP_MAIN.battle, this.library, brief.battleSize[0], brief.battleSize[1]);
    this.paintWhite(deploy);
    const deployCap = deploy.getChildByName('Caption');
    if (deployCap) {
      deployCap.active = false;
    }

    if (oldClose && oldClose !== close) {
      unbindTap(oldClose);
      oldClose.active = false;
    }
    if (oldDeploy && oldDeploy !== deploy) {
      unbindTap(oldDeploy);
      oldDeploy.active = false;
    }

    bindTap(overlay.getChildByName('Backdrop'), () => this.hideLevelBrief());
    bindTap(close, () => this.hideLevelBrief());
    bindTap(deploy, () => this.confirmBriefDeploy());
  }

  private completeBarracksAndCelebrate(): void {
    const overlay = this.node.getChildByName('Overlay_BarracksBrief');
    if (!overlay?.active || this.barracksCelebrationGate) {
      return;
    }
    const state = getRun();
    const action = resolveCampBuildingClick('Building_Barracks', state.progress);
    if (action.type !== 'openBarracksBrief') {
      overlay.active = false;
      return;
    }
    const { nextLevel, reward } = barracksUpgradePreview(state.progress.barracksLevel ?? 0, action.milestone);
    const next = action.milestone === 2 ? finishShortCampBarracks(state) : finishBarracksTutorial(state);
    commitRun(next, 'barracksUpgrade');
    overlay.active = false;
    this.barracksCelebrationGate = action.milestone;
    this.refreshHeader();
    this.refreshCamp();
    this.refreshTabs();

    const barracks = this.panelCamp?.getChildByName('Building_Barracks') ?? null;
    if (barracks) {
      barracks.setScale(new Vec3(1, 1, 1));
      Tween.stopAllByTarget(barracks);
      tween(barracks)
        .to(0.2, { scale: new Vec3(1.12, 1.12, 1) }, { easing: 'quadOut' })
        .to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'quadIn' })
        .start();
    }
    const arrival = this.ensureBarracksArrival();
    const panel = arrival.getChildByName('Panel')!;
    panel.getChildByName('Title')!.getComponent(Label)!.string = `兵营升至 ${nextLevel} 级`;
    this.paintBarracksReward(panel, reward, 'arrival');
    arrival.active = true;
    arrival.setSiblingIndex(this.node.children.length - 1);
  }

  private showBarracksBrief(milestone: 1 | 2): void {
    const { currentLevel, nextLevel, reward } = barracksUpgradePreview(getRun().progress.barracksLevel ?? 0, milestone);
    const overlay = this.ensureBarracksBrief();
    const panel = overlay.getChildByName('Panel')!;
    panel.getChildByName('Title')!.getComponent(Label)!.string = '升级兵营';
    panel.getChildByName('Levels')!.getComponent(Label)!.string = `当前 ${currentLevel} 级 → 升至 ${nextLevel} 级`;
    this.paintBarracksReward(panel, reward, 'brief');
    overlay.active = true;
    overlay.setSiblingIndex(this.node.children.length - 1);
  }

  private ensureBarracksBrief(): Node {
    const existing = this.node.getChildByName('Overlay_BarracksBrief');
    if (existing) {
      return existing;
    }
    return this.mountBarracksBoard('Overlay_BarracksBrief', {
      title: '升级兵营',
      showLevels: true,
      showClose: true,
      buttonName: 'Btn_Upgrade',
      buttonCaption: '升级',
      dismissOnBackdrop: true,
      onButton: () => this.completeBarracksAndCelebrate(),
    });
  }

  private finishBarracksCelebrate(): void {
    if (!this.barracksCelebrationGate) {
      return;
    }
    this.barracksCelebrationGate = null;
    const barracks = this.panelCamp?.getChildByName('Building_Barracks') ?? null;
    if (barracks) {
      Tween.stopAllByTarget(barracks);
      barracks.setScale(new Vec3(1, 1, 1));
    }
    const arrival = this.node.getChildByName('Overlay_BarracksArrival');
    if (arrival) {
      arrival.active = false;
    }
    this.refreshCamp();
    this.switchTab('adventure');
    this.refreshLevelNodes();
  }

  private ensureBarracksArrival(): Node {
    const existing = this.node.getChildByName('Overlay_BarracksArrival');
    if (existing) {
      return existing;
    }
    return this.mountBarracksBoard('Overlay_BarracksArrival', {
      title: '',
      showLevels: false,
      showClose: false,
      buttonName: 'Btn_ContinueAdv',
      buttonCaption: '继续冒险',
      dismissOnBackdrop: false,
      onButton: () => this.finishBarracksCelebrate(),
    });
  }

  private mountBarracksBoard(
    name: string,
    opts: {
      title: string;
      showLevels: boolean;
      showClose: boolean;
      buttonName: string;
      buttonCaption: string;
      dismissOnBackdrop: boolean;
      onButton: () => void;
    },
  ): Node {
    const brief = layout.levelBrief;
    const ink = new Color().fromHEX('#3A2A18');
    const overlay = ensureNode(this.node, name, 0, 0, 720, 1280);
    const backdrop = ensureNode(overlay, 'Backdrop', 0, 0, 720, 1280);
    const shade = backdrop.addComponent(Graphics);
    shade.fillColor = new Color(0, 0, 0, 140);
    shade.rect(-360, -640, 720, 1280);
    shade.fill();
    backdrop.addComponent(BlockInputEvents);
    const panel = ensureNode(overlay, 'Panel', brief.panel[0], brief.panel[1], brief.panelSize[0], brief.panelSize[1]);
    applySpriteBox(panel, P0_LEVEL_BRIEF.panel, this.library, brief.panelSize[0], brief.panelSize[1]);
    this.paintWhite(panel);
    panel.addComponent(BlockInputEvents);

    const title = ensureLabel(panel, 'Title', opts.title, brief.title[0], brief.title[1], 28);
    title.isBold = true;
    title.color = ink;
    title.enableWrapText = false;
    title.overflow = 0;
    title.fontSize = 28;
    title.lineHeight = 36;
    title.node.getComponent(UITransform)?.setContentSize(520, 44);

    if (opts.showLevels) {
      const levels = ensureLabel(panel, 'Levels', '', 0, 70, 26);
      levels.color = ink;
      levels.overflow = 0;
      levels.enableWrapText = false;
    }

    this.ensureBarracksRewardRow(panel, ink);

    if (opts.showClose) {
      const close = ensureNode(panel, 'Btn_Close', brief.close[0], brief.close[1], brief.closeSize[0], brief.closeSize[1]);
      applySpriteBox(close, P0_LEVEL_BRIEF.close, this.library, brief.closeSize[0], brief.closeSize[1]);
      this.paintWhite(close);
      bindTap(close, () => { overlay.active = false; });
    }

    const button = ensureNode(panel, opts.buttonName, 0, -140, 540, 88);
    applySpriteBox(button, P0_BTN_SKIN.primary, this.library, 540, 88);
    this.paintWhite(button);
    const caption = ensureLabel(button, 'Caption', opts.buttonCaption, 0, 0, 28);
    this.styleBarracksPrimaryCaption(caption, opts.buttonCaption);
    bindTap(button, opts.onButton);

    if (opts.dismissOnBackdrop) {
      bindTap(backdrop, () => { overlay.active = false; });
    }
    overlay.active = false;
    return overlay;
  }

  private styleBarracksPrimaryCaption(label: Label, caption: string): void {
    label.string = caption;
    label.isBold = true;
    label.color = new Color(255, 255, 255, 255);
    label.enableOutline = true;
    label.outlineColor = new Color().fromHEX('#3A2A18');
    label.outlineWidth = 2;
    label.overflow = 0;
    label.enableWrapText = false;
    label.fontSize = 28;
    label.lineHeight = 34;
    label.node.getComponent(UITransform)?.setContentSize(500, 64);
  }

  private ensureBarracksRewardRow(panel: Node, ink: Color): Node {
    const row = ensureNode(panel, 'Reward', 0, 0, 520, 56);
    const styleQty = (label: Label): void => {
      label.color = ink;
      label.overflow = 0;
      label.enableWrapText = false;
      label.fontSize = 24;
      label.lineHeight = 30;
      label.node.getComponent(UITransform)?.setContentSize(140, 48);
    };
    const woodIcon = ensureNode(row, 'WoodIcon', -170, 0, 48, 48);
    applySpriteBox(woodIcon, 'icon_res_wood.png', this.library, 48, 48);
    this.paintWhite(woodIcon);
    const wood = ensureLabel(row, 'WoodLabel', '', -90, 0, 24);
    styleQty(wood);
    const oreIcon = ensureNode(row, 'OreIcon', 50, 0, 48, 48);
    applySpriteBox(oreIcon, 'icon_res_ore.png', this.library, 48, 48);
    this.paintWhite(oreIcon);
    const ore = ensureLabel(row, 'OreLabel', '', 130, 0, 24);
    styleQty(ore);
    return row;
  }

  private paintBarracksReward(
    panel: Node,
    reward: { wood: number; ore: number } | null,
    kind: 'brief' | 'arrival',
  ): void {
    const row = panel.getChildByName('Reward');
    if (!row) {
      return;
    }
    const wood = row.getChildByName('WoodLabel')?.getComponent(Label);
    const ore = row.getChildByName('OreLabel')?.getComponent(Label);
    if (wood) {
      wood.string = reward ? (kind === 'brief' ? `木材 ${reward.wood}` : `+${reward.wood}`) : '';
    }
    if (ore) {
      ore.string = reward ? (kind === 'brief' ? `矿石 ${reward.ore}` : `+${reward.ore}`) : '';
    }
    row.active = !!reward;
  }

  private showWarehouse(): void {
    const view = warehouseLightView(getRun().progress);
    const overlay = this.ensureWarehouse();
    this.paintLightPage(overlay, view.title, view.lines);
    overlay.active = true;
    overlay.setSiblingIndex(this.node.children.length - 1);
  }

  private hideWarehouse(): void {
    const overlay = this.node.getChildByName('Overlay_Warehouse');
    if (overlay) {
      overlay.active = false;
    }
  }

  private ensureWarehouse(): Node {
    let overlay = this.node.getChildByName('Overlay_Warehouse');
    if (!overlay) {
      overlay = this.buildLightOverlay('Overlay_Warehouse', () => this.hideWarehouse());
    }
    overlay.active = false;
    return overlay;
  }

  private showPalace(): void {
    if (getRun().progress.pendingShortCamp === 'palace') {
      commitRun(finishShortCampPalace(getRun()));
      this.refreshCamp();
    }
    const view = palaceLightView(getRun().progress);
    const overlay = this.ensurePalace();
    this.paintLightPage(overlay, view.title, view.lines);
    overlay.active = true;
    overlay.setSiblingIndex(this.node.children.length - 1);
  }

  private hidePalace(): void {
    const overlay = this.node.getChildByName('Overlay_Palace');
    if (overlay) {
      overlay.active = false;
    }
  }

  private ensurePalace(): Node {
    let overlay = this.node.getChildByName('Overlay_Palace');
    if (!overlay) {
      overlay = this.buildLightOverlay('Overlay_Palace', () => this.hidePalace());
    }
    overlay.active = false;
    return overlay;
  }

  private buildLightOverlay(name: string, onClose: () => void): Node {
    const overlay = ensureNode(this.node, name, 0, 0, 720, 1280);
    const backdrop = ensureNode(overlay, 'Backdrop', 0, 0, 720, 1280);
    tintBlock(backdrop, '#000000', 720, 1280);
    const shade = backdrop.getComponent(Sprite);
    if (shade) {
      shade.color = new Color(0, 0, 0, 140);
    }
    tintBlock(ensureNode(overlay, 'Panel', 0, 40, 560, 560), '#F5EDE0', 560, 560);
    ensureLabel(overlay, 'Title', '', 0, 240, 28);
    ensureLabel(overlay, 'Line0', '', 0, 140, 22);
    ensureLabel(overlay, 'Line1', '', 0, 90, 22);
    ensureLabel(overlay, 'Line2', '', 0, 40, 22);
    ensureLabel(overlay, 'Line3', '', 0, -10, 20);
    const close = ensureNode(overlay, 'Btn_Close', 220, 260, 72, 48);
    tintBlock(close, '#6B4F2A', 72, 48);
    const closeCap = ensureLabel(close, 'Caption', '关闭', 0, 0, 18);
    closeCap.color = new Color().fromHEX('#FFFFFF');
    bindTap(backdrop, onClose);
    bindTap(close, onClose);
    return overlay;
  }

  private paintLightPage(overlay: Node, title: string, lines: string[]): void {
    const titleLabel = overlay.getChildByName('Title')?.getComponent(Label);
    if (titleLabel) {
      titleLabel.string = title;
    }
    lines.forEach((line, index) => {
      const label = overlay.getChildByName(`Line${index}`)?.getComponent(Label);
      if (label) {
        label.string = line;
        label.node.active = true;
      }
    });
  }

  private openLobbyBlacksmith(): void {
    const overlay = this.ensureLobbyBlacksmith();
    const smith = overlay.getComponent(BlacksmithOverlay);
    if (smith) {
      smith.showFromLobby();
      return;
    }
    overlay.active = true;
  }

  private ensureLobbyBlacksmith(): Node {
    let overlay = this.node.getChildByName('Overlay_Blacksmith');
    if (!overlay) {
      overlay = ensureNode(this.node, 'Overlay_Blacksmith', 0, 20, 640, 520);
    }
    if (!overlay.getComponent(BlacksmithOverlay)) {
      overlay.addComponent(BlacksmithOverlay);
    }
    overlay.setSiblingIndex(this.node.children.length - 1);
    return overlay;
  }

  private ensureTree(): void {
    const root = this.node;
    this.headerBar = this.headerBar ?? root.getChildByName('HeaderBar');
    this.tabBar = this.tabBar ?? root.getChildByName('TabBar');
    this.contentRoot = this.contentRoot ?? root.getChildByName('ContentRoot');
    if (!this.headerBar) {
      this.headerBar = ensureNode(root, 'HeaderBar', 0, 0, 720, 200);
    }
    if (!this.contentRoot) {
      this.contentRoot = ensureNode(root, 'ContentRoot', 0, 0, 720, 860);
    }
    if (!this.tabBar) {
      this.tabBar = ensureNode(root, 'TabBar', 0, 0, 720, 120);
    }
    this.panelAdventure = this.panelAdventure ?? this.contentRoot.getChildByName('Panel_Adventure');
    this.panelCamp = this.panelCamp ?? this.contentRoot.getChildByName('Panel_Camp');
    this.panelHero = this.panelHero ?? this.contentRoot.getChildByName('Panel_Hero');
    if (!this.panelAdventure) {
      this.panelAdventure = ensureNode(this.contentRoot, 'Panel_Adventure', 0, 40, 720, 640);
    }
    if (!this.panelCamp) {
      this.panelCamp = ensureNode(this.contentRoot, 'Panel_Camp', 0, 40, 720, 640);
    }
    if (!this.panelHero) {
      this.panelHero = ensureNode(this.contentRoot, 'Panel_Hero', 0, 40, 720, 640);
    }
    this.titleLabel =
      this.titleLabel ?? ensureLabel(this.headerBar, 'TitleLabel', '英雄营地', layout.headerTitle[0], layout.headerTitle[1], 28);
    ensureNode(this.headerBar!, 'TitleCamp', layout.headerTitle[0], layout.headerTitle[1], 400, 80);
    const legacyBattle = this.headerBar.getChildByName('Btn_Battle');
    if (legacyBattle) {
      legacyBattle.active = false;
    }
    P0_HEADER_RESOURCES.forEach((item, index) => {
      const at = layout.pills[index];
      if (!at) {
        return;
      }
      const pill = ensureNode(this.headerBar!, `Pill_${item.id}`, at[0], at[1], PILL_W, PILL_H);
      ensureNode(pill, 'Icon', layout.pillIcon[0], layout.pillIcon[1], 36, 36);
      ensureLabel(pill, 'KindLabel', item.caption, layout.pillKind[0], layout.pillKind[1], 12);
      ensureLabel(pill, 'ValueLabel', headerValue(item.id, getRun().progress), layout.pillLabel[0], layout.pillLabel[1], 16);
    });
    const summary = this.headerBar.getChildByName('ResourceLabel');
    if (summary) {
      summary.active = false;
    }
    if (this.tabBar && !this.tabBar.getChildByName('TabPlate')) {
      const plate = ensureNode(this.tabBar, 'TabPlate', 0, layout.tabs[1]?.[1] ?? -550, 720, 128);
      applySpriteBox(plate, P0_CAMP_MAIN.tabBarBg, this.library, 720, 128);
      plate.setSiblingIndex(0);
    } else if (this.tabBar) {
      const plate = this.tabBar.getChildByName('TabPlate');
      if (plate) {
        applySpriteBox(plate, P0_CAMP_MAIN.tabBarBg, this.library, 720, 128);
        plate.setSiblingIndex(0);
      }
    }
    P0_TAB_ORDER.forEach((tab, index) => {
      const at = layout.tabs[index];
      if (!at || !this.tabBar) {
        return;
      }
      const node = ensureNode(this.tabBar, `Tab_${tab}`, at[0], at[1], 208, 112);
      ensureNode(node, 'Icon', 0, 15, 76, 76);
      ensureLabel(node, 'Caption', P0_TABS[tab].caption, layout.tabCaption[0], layout.tabCaption[1], 26);
    });
    if (this.panelAdventure) {
      const pad = ensureNode(
        this.panelAdventure,
        CHAPTER_PAD.nodeName,
        CHAPTER_PAD.x,
        CHAPTER_PAD.y,
        CHAPTER_PAD.width,
        CHAPTER_PAD.height,
      );
      const titleAt = {
        x: CHAPTER_PAD.x + layout.chapterPad.caption[0],
        y: CHAPTER_PAD.y + layout.chapterPad.caption[1],
      };
      const adoptTitle = (name: string): void => {
        const leftover = pad.getChildByName(name);
        if (leftover && leftover.parent === pad) {
          leftover.removeFromParent();
          this.panelAdventure!.addChild(leftover);
          leftover.setPosition(titleAt.x, titleAt.y, 0);
        }
      };
      adoptTitle('Caption');
      adoptTitle('ChapterTitlePlate');
      ensureLabel(this.panelAdventure, 'Caption', CHAPTER_PAD.caption, titleAt.x, titleAt.y, 22);
      ensureNode(this.panelAdventure, 'ChapterTitlePlate', titleAt.x, titleAt.y, 320, 84);
      pad.setSiblingIndex(0);
    }
    const [nodeW, nodeH] = layout.levelNodeSize;
    const stage = getRun().progress.mainlineStage;
    const chapterLevels = listCampaignChapterLevels(stage);
    listCampaignLevels().forEach((level) => {
      const slot = chapterLevels.findIndex((item) => item.id === level.id);
      const at = slot >= 0 ? layout.levelNodes[slot] : layout.levelNodes[(level.mainlineIndex - 1) % 10];
      if (!at || !this.panelAdventure) {
        return;
      }
      const node = ensureNode(this.panelAdventure, `LevelNode_${level.id}`, at[0], at[1], nodeW, nodeH);
      node.active = slot >= 0;
      const visual = visualForLevel({
        mainlineIndex: level.mainlineIndex,
        progressStage: stage,
        hasBossObjective: level.kind === 'boss',
      });
      this.mountLevelNumPlate(node, level.mainlineIndex, visual);
    });
    this.panelAdventure?.getChildByName(CHAPTER_PAD.nodeName)?.setSiblingIndex(0);
    const skySize = campArtSize(CAMP_SKY_ART);
    let sky = this.node.getChildByName('CampSky') ?? this.panelCamp?.getChildByName('CampSky') ?? null;
    if (!sky) {
      sky = ensureNode(this.node, 'CampSky', 0, 0, skySize.width, skySize.height);
    } else if (sky.parent !== this.node) {
      sky.removeFromParent();
      this.node.addChild(sky);
    }
    sky.setPosition(new Vec3(0, 0, 0));
    sky.setSiblingIndex(0);
    const ground = this.panelCamp?.getChildByName('CampGround') ?? null;
    if (ground) {
      ground.active = false;
    }
    buildCampBuildings().forEach((building) => {
      if (!this.panelCamp) {
        return;
      }
      const captionY = campCaptionOffset(building.sprite);
      const node = ensureNode(this.panelCamp, building.nodeName, building.x, building.y, building.width, building.height + 48);
      const standee = node.getChildByName('Standee') ?? node.getChildByName('Block');
      const body = standee ?? ensureNode(node, 'Standee', 0, 0, building.width, building.height);
      if (body.name === 'Block') {
        body.name = 'Standee';
      }
      body.setPosition(new Vec3(0, 0, 0));
      ensureLabel(node, 'Caption', building.caption, 0, captionY, 22);
      const lock = node.getChildByName('LockIcon');
      ensureNode(node, 'CaptionBg', 0, captionY, 120, 36);
      const hint = ensureNode(node, 'LockLabelBg', 0, captionY - 24, 240, 36);
      applySpriteBox(hint, P0_CAMP_MAIN.bldUnlockHint, this.library, 240, 36);
      const reason = ensureLabel(node, 'LockLabel', '', 0, captionY - 24, 16);
      reason.node.setSiblingIndex(node.children.length - 1);
      if (building.nodeName === 'Building_Blacksmith') {
        const icon = lock ?? ensureNode(node, 'LockIcon', 0, 8, 96, 96);
        icon.active = true;
      } else {
        if (lock) {
          lock.active = false;
        }
      }
      if (building.nodeName === 'Building_MainHall' || building.nodeName === 'Building_Barracks') {
        ensureLabel(node, 'UpgradeLabel', '', 0, -150, 16);
      }
    });
    if (this.panelCamp) {
      const deploy = ensureNode(
        this.panelCamp,
        CAMP_DEPLOY.nodeName,
        CAMP_DEPLOY.x,
        CAMP_DEPLOY.y,
        CAMP_DEPLOY.width,
        CAMP_DEPLOY.height,
      );
      applySpriteBox(deploy, P0_CAMP_MAIN.deploy, this.library, CAMP_DEPLOY.width, CAMP_DEPLOY.height);
      const deployCap = ensureLabel(deploy, 'Caption', CAMP_DEPLOY.caption, 0, 0, 24);
      // 出战字已烤进 ui_btn_camp_deploy，关掉 Label 防叠字
      deployCap.node.active = false;
    }
    if (this.panelHero) {
      const leftoverHint = this.panelHero.getChildByName('HeroHint');
      if (leftoverHint) {
        leftoverHint.removeFromParent();
        leftoverHint.destroy();
      }
      const [w, h] = layout.heroRoster.size;
      const [faceW, faceH] = layout.heroRoster.faceSize;
      buildHeroRoster(heroesJson.heroes, 1, []).forEach((row, index) => {
        const at = layout.heroRoster.slots[index];
        if (!at) {
          return;
        }
        const node = ensureNode(this.panelHero!, row.nodeName, at[0], at[1], w, h);
        ensureNode(node, 'Face', layout.heroRoster.face[0], layout.heroRoster.face[1], faceW, faceH);
        ensureNode(node, 'Badge', layout.heroRoster.badge[0], layout.heroRoster.badge[1], 40, 40);
        ensureNode(node, 'LockIcon', layout.heroRoster.lock[0], layout.heroRoster.lock[1], 44, 44);
        ensureLabel(node, 'RarityLabel', row.rarity, layout.heroRoster.rarity[0], layout.heroRoster.rarity[1], 16);
        ensureLabel(node, 'NameLabel', row.caption, layout.heroRoster.name[0], layout.heroRoster.name[1], row.locked ? 14 : 18);
      });
    }
    this.ensureLevelBrief();
    this.ensureHeroDetail();
    this.ensureWarehouse();
    this.ensurePalace();
    this.ensureBarracksArrival().active = false;
    const smith = this.node.getChildByName('Overlay_Blacksmith');
    if (smith) {
      smith.active = false;
    }
  }
}

export function headerValue(id: string, progress: PlayerProgressSnapshot): string {
  if (id === 'level') {
    return `${progress.level}`;
  }
  if (id === 'wood') {
    return `${progress.wood}`;
  }
  if (id === 'ore') {
    return `${progress.ore}`;
  }
  return '';
}

export function headerLine(progress: PlayerProgressSnapshot): string {
  return `等级 ${progress.level} · 木材 ${progress.wood} · 矿石 ${progress.ore}`;
}
