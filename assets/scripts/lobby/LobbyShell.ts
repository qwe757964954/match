import { _decorator, Color, Component, Label, Node, Sprite, UITransform, Vec3 } from 'cc';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { SafeAreaHelper } from '../ui/SafeAreaHelper';
import { applySprite, applySpriteBox, bindTap, captureSpriteLibrary, childByName, ensureLabel, ensureNode, spriteSize, tintBlock, unbindTap } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { UiTokens } from '../ui/UiTokens';
import layout from '../ui/p0Layout.json';
import {
  P0_CAMP_MAIN,
  P0_HEADER_RESOURCES,
  P0_HERO_CARDS,
  P0_PILL_BG,
  P0_SPRITE_LIB_NODE,
  P0_TAB_ORDER,
  P0_TABS,
} from '../ui/p0UiMap';

import heroesJson from '../../configs/heroes.json';
import { listCampaignLevels } from './campaignLevels';
import {
  CAMP_DEPLOY,
  CAMP_SKY_ART,
  CHAPTER_PAD,
  HERO_ROSTER_HINT,
  campArtSize,
  campCaptionOffset,
  buildAdventureNodes,
  buildCampBuildings,
  buildHeroRoster,
  deployTargetLevelId,
  openAdventureNode,
  panelActive,
  tabBarItems,
  upgradeNeedLine,
} from './lobbyPlay';
import { LobbyTabId } from './SceneNames';
import { SceneRouter } from './SceneRouter';
import { commitRun, finishBarracksTutorial, getRun } from './runRoute';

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

  private activeTab: LobbyTabId = 'camp';
  private library: SpriteLibrary = new Map();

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
    this.switchTab(this.activeTab);
    const legacyBattle = this.headerBar?.getChildByName('Btn_Battle') ?? null;
    if (legacyBattle) {
      legacyBattle.active = false;
    }
    bindTap(this.panelCamp?.getChildByName(CAMP_DEPLOY.nodeName) ?? null, () => this.enterCurrentLevel());
    this.bindLevelNodes();
    this.bindCampBuildings();
    P0_TAB_ORDER.forEach((tab) => {
      bindTap(this.tabBar?.getChildByName(`Tab_${tab}`) ?? null, () => this.switchTab(tab));
    });
    this.applyPendingBarracksVisit();
  }

  switchTab(tab: LobbyTabId): void {
    this.activeTab = tab;
    const panels = panelActive(tab);
    if (this.panelAdventure) {
      this.panelAdventure.active = panels.adventure;
    }
    if (this.panelCamp) {
      this.panelCamp.active = panels.camp;
    }
    if (this.panelHero) {
      this.panelHero.active = panels.hero;
    }
    const sky = this.node.getChildByName('CampSky');
    if (sky) {
      sky.active = tab === 'camp';
    }
    this.refreshTabs();
    this.refreshHeader();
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

  /** 营地出战：当前主线关进选人。顶栏不再放第二颗出战。 */
  enterCurrentLevel(): void {
    if (getRun().progress.pendingBarracksOnly) {
      return;
    }
    const levelId = deployTargetLevelId(getRun().progress.mainlineStage);
    if (!levelId) {
      return;
    }
    this.openLevel(levelId);
  }

  private openLevel(levelId: string): void {
    const next = openAdventureNode(getRun(), levelId);
    if (next.phase !== 'heroSelect' || next.levelId !== levelId) {
      return;
    }
    commitRun(next);
    SceneRouter.goHeroSelect();
  }

  private refreshHeader(): void {
    const progress = getRun().progress;
    const title = this.activeTab === 'camp' ? '英雄营地' : this.activeTab === 'hero' ? '英雄' : '冒险';
    const titleArt = this.headerBar?.getChildByName('TitleCamp') ?? null;
    if (titleArt) {
      titleArt.active = this.activeTab === 'camp';
      if (this.activeTab === 'camp') {
        applySprite(titleArt, P0_CAMP_MAIN.title, this.library);
      }
    }
    if (this.titleLabel) {
      // 营地标题已烤进 ui_title_camp，关掉 Label 防叠字
      this.titleLabel.node.active = this.activeTab !== 'camp';
      if (this.activeTab !== 'camp') {
        this.titleLabel.string = title;
      }
    }
    const summary = this.headerBar?.getChildByName('ResourceLabel');
    if (summary) {
      summary.active = false;
    }
    P0_HEADER_RESOURCES.forEach((item) => {
      const pill = this.headerBar?.getChildByName(`Pill_${item.id}`) ?? null;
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
        kind.color = new Color().fromHEX(UiTokens.text.primary);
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
        value.color = new Color().fromHEX(UiTokens.text.primary);
        value.node.active = true;
        value.node.setPosition(new Vec3(layout.pillLabel[0], layout.pillLabel[1], 0));
        value.node.getComponent(UITransform)?.setContentSize(84, 24);
      }
    });
  }

  private refreshTabs(): void {
    const plate = this.tabBar?.getChildByName('TabPlate') ?? null;
    if (plate) {
      applySpriteBox(plate, P0_CAMP_MAIN.tabBarBg, this.library, 720, 128);
    }
    tabBarItems(this.activeTab).forEach((tab) => {
      const node = this.tabBar?.getChildByName(tab.nodeName) ?? null;
      if (!node) {
        return;
      }
      const icon = node.getChildByName('Icon') ?? node;
      applySprite(icon, tab.sprite, this.library);
      // 只亮当前 Tab：选中全白，未选中压暗；避免冒险屏看起来像亮了英雄
      const selected = tab.id === this.activeTab;
      const sprite = icon.getComponent(Sprite);
      if (sprite) {
        sprite.color = selected ? new Color(255, 255, 255, 255) : new Color(255, 255, 255, 160);
      }
      const caption = node.getChildByName('Caption')?.getComponent(Label);
      if (caption) {
        caption.color = new Color().fromHEX(selected ? UiTokens.text.primary : '#8A7A68');
        caption.isBold = selected;
      }
    });
  }

  private refreshChapterPad(): void {
    const pad = this.panelAdventure?.getChildByName(CHAPTER_PAD.nodeName) ?? null;
    applySpriteBox(pad, CHAPTER_PAD.artFile, this.library, CHAPTER_PAD.width, CHAPTER_PAD.height);
    const sprite = pad?.getComponent(Sprite);
    if (sprite) {
      sprite.color = new Color().fromHEX('#FFFFFF');
    }
    const caption = pad?.getChildByName('Caption')?.getComponent(Label);
    if (caption) {
      caption.string = CHAPTER_PAD.caption;
    }
    pad?.setSiblingIndex(0);
  }

  private refreshLevelNodes(): void {
    const [w, h] = layout.levelNodeSize;
    buildAdventureNodes(getRun().progress.mainlineStage).forEach((level) => {
      const node = this.panelAdventure?.getChildByName(level.nodeName) ?? null;
      applySpriteBox(node, level.sprite, this.library, w, h);
      if (!node) {
        return;
      }
      // 锁节点加深+背后描边，避免糊进草地
      const locked = level.visual === 'locked';
      let ring = node.getChildByName('LockRing');
      if (locked) {
        if (!ring) {
          ring = ensureNode(node, 'LockRing', 0, 0, w + 10, h + 10);
          ring.setSiblingIndex(0);
        }
        ring.active = true;
        tintBlock(ring, '#2A1A0A', w + 10, h + 10);
        const face = node.getComponent(Sprite);
        if (face) {
          face.color = new Color(210, 190, 160, 255);
        }
      } else if (ring) {
        ring.active = false;
        const face = node.getComponent(Sprite);
        if (face) {
          face.color = new Color(255, 255, 255, 255);
        }
      }
      const caption = node.getChildByName('Caption')?.getComponent(Label);
      if (caption) {
        caption.string = `${level.mainlineIndex}`;
        caption.color = new Color().fromHEX(locked ? '#3A2A18' : UiTokens.text.primary);
      }
    });
  }

  private bindLevelNodes(): void {
    buildAdventureNodes(getRun().progress.mainlineStage).forEach((level) => {
      const node = this.panelAdventure?.getChildByName(level.nodeName) ?? null;
      bindTap(node, () => this.openLevel(level.levelId));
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
      const name = node?.getChildByName('NameLabel')?.getComponent(Label);
      if (name) {
        name.string = row.caption;
      }
      const rarity = node?.getChildByName('RarityLabel')?.getComponent(Label);
      if (rarity) {
        rarity.string = row.rarity;
      }
    });
  }

  onDestroy(): void {
    unbindTap(childByName(this.panelCamp, CAMP_DEPLOY.nodeName));
    P0_TAB_ORDER.forEach((tab) => unbindTap(childByName(this.tabBar, `Tab_${tab}`)));
    listCampaignLevels().forEach((level) => unbindTap(childByName(this.panelAdventure, `LevelNode_${level.id}`)));
    buildCampBuildings().forEach((building) => unbindTap(childByName(this.panelCamp, building.nodeName)));
  }

  private applyPendingBarracksVisit(): void {
    if (!getRun().progress.pendingBarracksOnly) {
      return;
    }
    this.switchTab('camp');
    this.refreshCamp();
  }

  private bindCampBuildings(): void {
    buildCampBuildings().forEach((building) => {
      bindTap(this.panelCamp?.getChildByName(building.nodeName) ?? null, () => this.onCampBuilding(building.nodeName));
    });
  }

  private onCampBuilding(nodeName: string): void {
    const progress = getRun().progress;
    if (progress.pendingBarracksOnly) {
      if (nodeName !== 'Building_Barracks') {
        return;
      }
      commitRun(finishBarracksTutorial(getRun()));
      this.refreshHeader();
      this.refreshCamp();
      this.switchTab('adventure');
      this.refreshLevelNodes();
      return;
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
    applySpriteBox(deploy, P0_CAMP_MAIN.battle, this.library, CAMP_DEPLOY.width, CAMP_DEPLOY.height);
    const caption = deploy.getChildByName('Caption');
    if (caption) {
      caption.active = false;
    }
  }

  private refreshCamp(): void {
    this.refreshDeployArt();
    const progress = getRun().progress;
    buildCampBuildings(progress.mainlineStage, progress).forEach((building) => {
      const node = this.panelCamp?.getChildByName(building.nodeName) ?? null;
      const standee = node?.getChildByName('Standee') ?? node?.getChildByName('Block') ?? null;
      this.paintCampSprite(standee, building.sprite, building.width, building.height);
      const captionY = campCaptionOffset(building.sprite);
      node?.getChildByName('Caption')?.setPosition(new Vec3(0, captionY, 0));
      const lockLabel = node?.getChildByName('LockLabel') ?? null;
      if (lockLabel) {
        lockLabel.setPosition(new Vec3(0, captionY - 24, 0));
        lockLabel.active = building.locked;
      }
      const caption = node?.getChildByName('Caption')?.getComponent(Label);
      if (caption) {
        caption.string = building.caption;
      }
      const captionBg = node?.getChildByName('CaptionBg') ?? null;
      if (captionBg) {
        applySprite(captionBg, P0_CAMP_MAIN.bldLabelBg, this.library);
        captionBg.setPosition(new Vec3(0, captionY, 0));
        captionBg.active = true;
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
        reason.node.active = !!building.lockText;
      }
      const upgrade = node?.getChildByName('UpgradeLabel')?.getComponent(Label);
      if (upgrade) {
        const hallLine = building.nodeName === 'Building_MainHall' ? upgradeNeedLine(null, progress) : null;
        const line = building.upgradeText ?? hallLine;
        upgrade.string = line ?? '';
        upgrade.node.active = !!line;
      }
    });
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
      const node = ensureNode(this.tabBar, `Tab_${tab}`, at[0], at[1], 120, 100);
      ensureNode(node, 'Icon', 0, 16, 56, 56);
      ensureLabel(node, 'Caption', P0_TABS[tab].caption, layout.tabCaption[0], layout.tabCaption[1], 18);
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
      ensureLabel(pad, 'Caption', CHAPTER_PAD.caption, layout.chapterPad.caption[0], layout.chapterPad.caption[1], 22);
      pad.setSiblingIndex(0);
    }
    const [nodeW, nodeH] = layout.levelNodeSize;
    listCampaignLevels().forEach((level, index) => {
      const at = layout.levelNodes[index];
      if (!at || !this.panelAdventure) {
        return;
      }
      const node = ensureNode(this.panelAdventure, `LevelNode_${level.id}`, at[0], at[1], nodeW, nodeH);
      ensureLabel(node, 'Caption', `${level.mainlineIndex}`, layout.levelCaption[0], layout.levelCaption[1], 18);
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
      const lockLabel = node.getChildByName('LockLabel');
      ensureNode(node, 'CaptionBg', 0, captionY, 120, 36);
      if (building.nodeName === 'Building_Blacksmith') {
        const icon = lock ?? ensureNode(node, 'LockIcon', 0, 8, 96, 96);
        icon.active = true;
        // ensureLabel always returns Label; never reuse the Node from getChildByName as if it were Label
        const reason = ensureLabel(node, 'LockLabel', '', 0, captionY - 24, 16);
        reason.node.active = true;
      } else {
        if (lock) {
          lock.active = false;
        }
        if (lockLabel) {
          lockLabel.active = false;
        }
      }
      if (building.nodeName === 'Building_MainHall') {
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
      applySpriteBox(deploy, P0_CAMP_MAIN.battle, this.library, CAMP_DEPLOY.width, CAMP_DEPLOY.height);
      const deployCap = ensureLabel(deploy, 'Caption', CAMP_DEPLOY.caption, 0, 0, 24);
      // 出战字已烤进 ui_btn_battle，关掉 Label 防叠字
      deployCap.node.active = false;
    }
    if (this.panelHero) {
      ensureLabel(this.panelHero, 'HeroHint', HERO_ROSTER_HINT, layout.heroRoster.hint[0], layout.heroRoster.hint[1], 20);
      const [w, h] = layout.heroRoster.size;
      buildHeroRoster(heroesJson.heroes, 1, []).forEach((row, index) => {
        const at = layout.heroRoster.slots[index];
        if (!at) {
          return;
        }
        const node = ensureNode(this.panelHero!, row.nodeName, at[0], at[1], w, h);
        ensureNode(node, 'Badge', layout.heroRoster.badge[0], layout.heroRoster.badge[1], 40, 40);
        ensureNode(node, 'LockIcon', layout.heroRoster.lock[0], layout.heroRoster.lock[1], 44, 44);
        ensureLabel(node, 'RarityLabel', row.rarity, layout.heroRoster.rarity[0], layout.heroRoster.rarity[1], 16);
        ensureLabel(node, 'NameLabel', row.name, layout.heroRoster.name[0], layout.heroRoster.name[1], 18);
      });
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
