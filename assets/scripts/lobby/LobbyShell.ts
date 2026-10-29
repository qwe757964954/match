import { _decorator, Color, Component, Label, Node, Sprite, UITransform } from 'cc';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { SafeAreaHelper } from '../ui/SafeAreaHelper';
import { applySprite, applySpriteBox, bindTap, captureSpriteLibrary, ensureLabel, ensureNode, spriteSize, tintBlock } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { UiTokens } from '../ui/UiTokens';
import layout from '../ui/p0Layout.json';
import {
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
  CHAPTER_PAD,
  HERO_ROSTER_HINT,
  buildAdventureNodes,
  buildCampBuildings,
  buildHeroRoster,
  deployTargetLevelId,
  openAdventureNode,
  panelActive,
  tabBarItems,
} from './lobbyPlay';
import { LobbyTabId } from './SceneNames';
import { SceneRouter } from './SceneRouter';
import { commitRun, getRun } from './runRoute';

const { ccclass, property } = _decorator;

const PILL_W = 160;
const PILL_H = 48;

/**
 * 大厅三 Tab：顶栏仅等级 / 木材 / 矿石，底栏 冒险|营地|英雄，冒险页关卡节点。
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
  private library: SpriteLibrary = new Map();

  onLoad(): void {
    SafeAreaHelper.resolve();
    this.ensureTree();
    this.library = captureSpriteLibrary(this.node.getChildByName(P0_SPRITE_LIB_NODE));
    this.refreshHeader();
    this.refreshChapterPad();
    this.refreshLevelNodes();
    this.refreshHeroRoster();
    this.switchTab(this.activeTab);
    bindTap(this.battleEntryButton, () => this.enterCurrentLevel());
    bindTap(this.panelCamp?.getChildByName(CAMP_DEPLOY.nodeName) ?? null, () => this.enterCurrentLevel());
    this.bindLevelNodes();
    P0_TAB_ORDER.forEach((tab) => {
      bindTap(this.tabBar?.getChildByName(`Tab_${tab}`) ?? null, () => this.switchTab(tab));
    });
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

  /** 营地出战 / 顶栏出战：当前主线关进选人。 */
  enterCurrentLevel(): void {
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
    if (this.titleLabel) {
      this.titleLabel.string = title;
    }
    if (this.resourceLabel) {
      this.resourceLabel.string = headerLine(progress);
    }
    P0_HEADER_RESOURCES.forEach((item, index) => {
      const pill = this.headerBar?.getChildByName(`Pill_${item.id}`) ?? null;
      applySprite(pill, P0_PILL_BG, this.library);
      const size = spriteSize(P0_PILL_BG);
      pill?.getComponent(UITransform)?.setContentSize(size.width, size.height);
      applySprite(pill?.getChildByName('Icon') ?? null, item.icon, this.library);
      const value = pill?.getChildByName('ValueLabel')?.getComponent(Label);
      if (value) {
        value.string = headerValue(item.id, progress);
        value.color = new Color().fromHEX(UiTokens.text.primary);
      }
    });
  }

  private refreshTabs(): void {
    tabBarItems(this.activeTab).forEach((tab) => {
      const node = this.tabBar?.getChildByName(tab.nodeName) ?? null;
      applySprite(node?.getChildByName('Icon') ?? node, tab.sprite, this.library);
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
      const caption = node?.getChildByName('Caption')?.getComponent(Label);
      if (caption) {
        caption.string = `${level.mainlineIndex}`;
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
    this.battleEntryButton = this.battleEntryButton ?? this.headerBar.getChildByName('Btn_Battle');
    if (!this.battleEntryButton) {
      this.battleEntryButton = ensureNode(this.headerBar, 'Btn_Battle', layout.battleEntry[0], layout.battleEntry[1], 120, 48);
      ensureLabel(this.battleEntryButton, 'Caption', '出战', 0, 0, 22);
    }
    P0_HEADER_RESOURCES.forEach((item, index) => {
      const at = layout.pills[index];
      if (!at) {
        return;
      }
      const pill = ensureNode(this.headerBar!, `Pill_${item.id}`, at[0], at[1], PILL_W, PILL_H);
      ensureNode(pill, 'Icon', layout.pillIcon[0], layout.pillIcon[1], 48, 48);
      ensureLabel(pill, 'ValueLabel', '', layout.pillLabel[0], layout.pillLabel[1], 18);
    });
    const summary = ensureLabel(this.headerBar, 'ResourceLabel', '', 0, 8, 18);
    this.resourceLabel = summary;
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
    const [blockW, blockH] = layout.buildingBlock;
    buildCampBuildings().forEach((building) => {
      if (!this.panelCamp) {
        return;
      }
      const node = ensureNode(this.panelCamp, building.nodeName, building.x, building.y, blockW, blockH);
      const block = ensureNode(node, 'Block', 0, 0, blockW, blockH);
      tintBlock(block, building.color, blockW, blockH);
      ensureLabel(node, 'Caption', building.caption, 0, 0, 22);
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
      tintBlock(deploy, CAMP_DEPLOY.color, CAMP_DEPLOY.width, CAMP_DEPLOY.height);
      ensureLabel(deploy, 'Caption', CAMP_DEPLOY.caption, 0, 0, 24);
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
        ensureLabel(node, 'NameLabel', row.name, layout.heroRoster.name[0], layout.heroRoster.name[1], 18);
      });
    }
  }
}

function headerValue(id: string, progress: PlayerProgressSnapshot): string {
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
