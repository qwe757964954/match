import { _decorator, Color, Component, Label, Node, UITransform } from 'cc';
import type { PlayerProgressSnapshot } from '../platform/PlatformTypes';
import { SafeAreaHelper } from '../ui/SafeAreaHelper';
import { applySprite, bindTap, captureSpriteLibrary, ensureLabel, ensureNode, spriteSize } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import { UiTokens } from '../ui/UiTokens';
import { visualForLevel } from '../ui/levelNodeVisual';
import layout from '../ui/p0Layout.json';
import {
  P0_HEADER_RESOURCES,
  P0_PILL_BG,
  P0_SPRITE_LIB_NODE,
  P0_TAB_ORDER,
  P0_TABS,
  levelNodeSprite,
  tabSprite,
} from '../ui/p0UiMap';
import { listCampaignLevels } from './campaignLevels';
import { LobbyTabId } from './SceneNames';
import { SceneRouter } from './SceneRouter';
import { commitRun, getRun, selectLevel } from './runRoute';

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
    this.refreshLevelNodes();
    this.switchTab(this.activeTab);
    bindTap(this.battleEntryButton, () => this.enterCurrentLevel());
    P0_TAB_ORDER.forEach((tab) => {
      bindTap(this.tabBar?.getChildByName(`Tab_${tab}`) ?? null, () => this.switchTab(tab));
    });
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

  /** 点当前可玩关，或顶栏出战，进入选人。 */
  enterCurrentLevel(): void {
    const progress = getRun().progress;
    const level = listCampaignLevels().find((item) => item.mainlineIndex === progress.mainlineStage);
    if (!level) {
      return;
    }
    this.openLevel(level.id);
  }

  private openLevel(levelId: string): void {
    const next = selectLevel(getRun(), levelId);
    if (next.phase !== 'heroSelect') {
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
    P0_TAB_ORDER.forEach((tab) => {
      const node = this.tabBar?.getChildByName(`Tab_${tab}`) ?? null;
      applySprite(node?.getChildByName('Icon') ?? node, tabSprite(tab, this.activeTab), this.library);
    });
  }

  private refreshLevelNodes(): void {
    const stage = getRun().progress.mainlineStage;
    listCampaignLevels().forEach((level) => {
      const node = this.panelAdventure?.getChildByName(`LevelNode_${level.id}`) ?? null;
      const visual = visualForLevel({
        mainlineIndex: level.mainlineIndex,
        progressStage: stage,
        hasBossObjective: level.kind === 'boss',
      });
      applySprite(node, levelNodeSprite(visual), this.library);
      const caption = node?.getChildByName('Caption')?.getComponent(Label);
      if (caption) {
        caption.string = `${level.mainlineIndex}`;
      }
      bindTap(node, () => this.openLevel(level.id));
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
    listCampaignLevels().forEach((level, index) => {
      const at = layout.levelNodes[index];
      if (!at || !this.panelAdventure) {
        return;
      }
      const node = ensureNode(this.panelAdventure, `LevelNode_${level.id}`, at[0], at[1], 96, 96);
      ensureLabel(node, 'Caption', `${level.mainlineIndex}`, layout.levelCaption[0], layout.levelCaption[1], 18);
    });
    const buildings = layout.buildings as Array<[string, number, number]>;
    buildings.forEach(([name, x, y]) => {
      if (!this.panelCamp) {
        return;
      }
      const node = ensureNode(this.panelCamp, name, x, y, 160, 40);
      LobbyShell.tintPlaceholder(node, buildingCaption(name));
    });
    if (this.panelHero && !this.panelHero.getChildByName('HeroHint')) {
      ensureLabel(this.panelHero, 'HeroHint', '英雄在出战页编队', 0, 80, 22);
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

function buildingCaption(name: string): string {
  switch (name) {
    case 'Building_Barracks':
      return '兵营';
    case 'Building_MainHall':
      return '主殿';
    case 'Building_Tavern':
      return '酒馆';
    case 'Building_Blacksmith':
      return '铁匠铺';
    case 'Building_Warehouse':
      return '仓库';
    default:
      return name;
  }
}
