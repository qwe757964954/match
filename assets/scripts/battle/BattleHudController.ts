import { _decorator, Color, Component, Label, Node, Sprite, UITransform, Vec3, isValid } from 'cc';
import {
  battleObjectiveText,
  battleTitle,
  deployParty,
  getCampaignLevel,
  initialObjectiveSnapshot,
  nextCampaignLevel,
} from '../lobby/campaignLevels';
import { BlacksmithOverlay } from '../lobby/BlacksmithOverlay';
import { SceneRouter } from '../lobby/SceneRouter';
import { commitRun, getRun, loseBattle, openSmith, selectLevel, winBattle } from '../lobby/runRoute';
import { applySprite, applySpriteBox, bindTap, captureSpriteLibrary, childByName, ensureLabel, ensureNode, tintBlock, unbindTap } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import layout from '../ui/p0Layout.json';
import { P0_BATTLE_BG, P0_BATTLE_BTNS, P0_ELEMENT_BADGES, P0_HERO_CARDS, P0_SETTLE, P0_SETTLE_BG, P0_SPRITE_LIB_NODE, heroHudFace } from '../ui/p0UiMap';
import type { ElementBadge } from '../ui/p0UiMap';
import { UiTokens } from '../ui/UiTokens';
import { heroBattleSpec } from './battleSkill';
import { BattleSession, type BattleHeroView, type BattleViewState } from './BattleSession';
import type { LevelConfig } from '../domain/LevelTypes';
import type { GridPos } from './board/BoardTypes';
import { BoardView } from './BoardView';

const { ccclass, property } = _decorator;

const READY = '#E8B84A';
const LOCKED = '#A8A29E';

/**
 * 对局 HUD。标题是「主线 · 第 N 关」。目标条写关卡目标 + 进度，不单写 HP。
 * 1–2 个头像带怒气；点头像切当前技能。怒气未满时技能钮灰色且点了不放。
 */
@ccclass('BattleHudController')
export class BattleHudController extends Component {
  @property(Label)
  levelLabel: Label | null = null;

  @property(Label)
  moveLabel: Label | null = null;

  @property(Label)
  objectiveLabel: Label | null = null;

  @property(Label)
  bossHpLabel: Label | null = null;

  @property(Label)
  skillButtonLabel: Label | null = null;

  @property(Node)
  pauseButton: Node | null = null;

  @property(Node)
  heroAvatarLeft: Node | null = null;

  @property(Node)
  heroAvatarRight: Node | null = null;

  @property(Node)
  settleOverlay: Node | null = null;

  @property(Node)
  blacksmithOverlay: Node | null = null;

  @property(Node)
  flameHint: Node | null = null;

  private library: SpriteLibrary = new Map();
  private session: BattleSession | null = null;
  private level: LevelConfig | null = null;
  private boardView: BoardView | null = null;
  private settled = false;

  onLoad(): void {
    this.ensureTree();
    this.library = captureSpriteLibrary(this.node.getChildByName(P0_SPRITE_LIB_NODE));
    this.paintBattleBg();
    this.refreshBattleInfo();
    bindTap(this.pauseButton, () => SceneRouter.goLobby());
    bindTap(this.settleOverlay?.getChildByName('Btn_NextLevel') ?? null, () => this.onNextLevel());
    bindTap(this.settleOverlay?.getChildByName('Btn_ToCamp') ?? null, () => SceneRouter.goLobby());
    bindTap(this.settleOverlay?.getChildByName('Btn_ToUpgrade') ?? null, () => this.onUpgrade());
    bindTap(this.node.getChildByName('Btn_Skill'), () => this.onSkill());
    bindTap(this.heroAvatarLeft, () => this.onPortrait(0));
    if (this.settleOverlay) {
      this.settleOverlay.active = false;
    }
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = false;
    }
    this.startBattle();
  }

  start(): void {
    this.boardView?.prepareSprites();
    if (this.session) {
      this.paint(this.session.getState());
    }
    this.raiseHud();
  }

  onDestroy(): void {
    unbindTap(isValid(this.pauseButton, true) ? this.pauseButton : null);
    unbindTap(childByName(isValid(this.node, true) ? this.node : null, 'Btn_Skill'));
    unbindTap(isValid(this.heroAvatarLeft, true) ? this.heroAvatarLeft : null);
    unbindTap(isValid(this.heroAvatarRight, true) ? this.heroAvatarRight : null);
    unbindTap(childByName(this.settleOverlay, 'Btn_NextLevel'));
    unbindTap(childByName(this.settleOverlay, 'Btn_ToCamp'));
    unbindTap(childByName(this.settleOverlay, 'Btn_ToUpgrade'));
  }

  private startBattle(): void {
    const level = getCampaignLevel(getRun().levelId) ?? getCampaignLevel('main_01');
    if (!level) {
      return;
    }
    this.level = level;
    if (!getRun().levelId) {
      commitRun({ ...getRun(), levelId: level.id, phase: 'battle' });
    }
    const ids = deployParty(level, getRun().progress.selectedHeroIds);
    const heroes = ids.map((id) => heroBattleSpec(id)).filter((hero) => hero !== null);
    this.session = new BattleSession(level, {
      heroes,
    });
    const boardNode = this.node.getChildByName('BoardContainer');
    this.boardView = boardNode?.getComponent(BoardView) ?? null;
    this.boardView?.prepareSprites();
    this.boardView?.setSwapHandler((a, b) => this.onSwap(a, b));
    this.paint(this.session.getState());
  }

  private onSwap(a: GridPos, b: GridPos): void {
    if (!this.session || this.settled) {
      return;
    }
    this.publish(this.session.swap(a, b));
  }

  private onSkill(): void {
    if (!this.session || this.settled) {
      return;
    }
    const state = this.session.getState();
    if (!state.skillReady) {
      this.paint(state);
      return;
    }
    this.publish(this.session.releaseSkill());
  }

  private onPortrait(index: number): void {
    if (!this.session || this.settled) {
      return;
    }
    const hero = this.session.getState().heroes[index];
    if (!hero) {
      return;
    }
    this.paint(this.session.setActiveHero(hero.heroId));
  }

  private publish(state: BattleViewState): void {
    this.paint(state);
    if (this.settled || state.status === 'playing') {
      return;
    }
    this.settled = true;
    if (state.status === 'win') {
      this.presentVictory();
      return;
    }
    if (state.status === 'lose') {
      this.presentDefeat();
    }
  }

  private paint(state: BattleViewState): void {
    this.boardView?.renderBoard(state.board);
    if (this.levelLabel) {
      this.levelLabel.string = battleTitle(this.level);
    }
    if (this.moveLabel) {
      this.moveLabel.string = state.moveText;
    }
    if (this.objectiveLabel) {
      this.objectiveLabel.string = state.objectiveText;
    }
    if (this.bossHpLabel) {
      this.bossHpLabel.string = '';
    }
    this.paintSkill(state);
    this.paintHeroes(state.heroes);
  }

  private paintSkill(state: BattleViewState): void {
    const button = this.node.getChildByName('Btn_Skill');
    if (button) {
      applySpriteBox(button, P0_BATTLE_BTNS.skill, this.library, 120, 120);
      const sprite = button.getComponent(Sprite);
      if (sprite) {
        // 未就绪略压暗；就绪全亮
        const a = state.skillReady ? 255 : 140;
        sprite.color = new Color(255, 255, 255, a);
      }
    }
    if (this.skillButtonLabel) {
      this.skillButtonLabel.string = state.skillText;
      this.skillButtonLabel.color = new Color().fromHEX(UiTokens.text.primary);
    }
  }


  private paintBattleBg(): void {
    const canvas = this.node.parent;
    const bg =
      this.node.getChildByName('BattleBg') ??
      canvas?.getChildByName('bg') ??
      null;
    if (!bg) {
      return;
    }
    applySpriteBox(bg, P0_BATTLE_BG, this.library, 720, 1280);
    const sprite = bg.getComponent(Sprite);
    if (sprite) {
      sprite.color = new Color(255, 255, 255, 255);
    }
  }

  private paintHeroes(heroes: BattleHeroView[]): void {
    this.paintHeroSlot(this.heroAvatarLeft, heroes[0] ?? null);
    const right = heroes[1] ?? null;
    if (this.heroAvatarRight) {
      this.heroAvatarRight.active = right !== null;
    }
    if (right && this.heroAvatarRight) {
      bindTap(this.heroAvatarRight, () => this.onPortrait(1));
    }
    this.paintHeroSlot(this.heroAvatarRight, right);
    this.raiseHud();
  }

  private paintHeroSlot(node: Node | null, hero: BattleHeroView | null): void {
    if (!node || !hero) {
      return;
    }
    const frame = node.getChildByName('Frame');
    applySpriteBox(frame, hero.active ? P0_HERO_CARDS.selected : P0_HERO_CARDS.normal, this.library, 96, 108);
    const portrait = node.getChildByName('Portrait');
    if (portrait) {
      portrait.active = true;
      portrait.setPosition(new Vec3(0, 28, 0));
      applySpriteBox(portrait, heroHudFace(hero.heroId), this.library, 88, 104);
      const face = portrait.getComponent(Sprite);
      if (face) {
        face.color = new Color(255, 255, 255, 255);
      }
      portrait.setSiblingIndex((frame?.getSiblingIndex() ?? 0) + 1);
    }
    const badge = node.getChildByName('Badge');
    const badgeFile = P0_ELEMENT_BADGES[hero.element as ElementBadge];
    if (badge && badgeFile) {
      badge.active = true;
      applySprite(badge, badgeFile, this.library);
    }
    const name = node.getChildByName('Name')?.getComponent(Label);
    if (name) {
      name.string = hero.name;
    }
    const rage = node.getChildByName('Rage')?.getComponent(Label);
    const shown = Math.min(hero.rageMax, Math.floor(hero.rage));
    if (rage) {
      rage.string = `怒气 ${shown}/${hero.rageMax}`;
    }
    const track = node.getChildByName('RageTrack');
    tintBlock(track, '#6B4F2A', 96, 12);
    const ratio = Math.max(0, Math.min(1, hero.rage / Math.max(1, hero.rageMax)));
    const fillW = Math.round(96 * ratio);
    const bar = node.getChildByName('RageBar');
    if (bar) {
      bar.active = fillW > 0;
      bar.setPosition(new Vec3(-48 + fillW / 2, -76, 0));
      tintBlock(bar, hero.active ? READY : UiTokens.element[hero.element as ElementBadge] ?? READY, Math.max(fillW, 1), 12);
    }
  }

  /** 主路径：对局失败 → 败结算。关 10 首败再由去强化打开铁匠。 */
  presentDefeat(): void {
    const next = loseBattle(getRun());
    commitRun(next);
    this.showSettlement('lose');
  }

  presentVictory(): void {
    const next = winBattle(getRun());
    commitRun(next);
    this.showSettlement('win');
  }

  private showSettlement(outcome: 'win' | 'lose'): void {
    if (!this.settleOverlay) {
      return;
    }
    this.settleOverlay.active = true;
    const settleBg = this.settleOverlay.getChildByName('SettleBg');
    if (settleBg) {
      applySpriteBox(settleBg, P0_SETTLE_BG, this.library, 720, 1280);
    }
    applySprite(this.settleOverlay.getChildByName('SettlePanel'), P0_SETTLE.panel, this.library);
    applySprite(
      this.settleOverlay.getChildByName('SettleTitle'),
      outcome === 'lose' ? P0_SETTLE.titleLose : P0_SETTLE.titleWin,
      this.library,
    );
    const drops: Array<[string, string]> = [
      ['Drop_Exp', P0_SETTLE.dropExp],
      ['Drop_Shard', P0_SETTLE.dropShard],
      ['Drop_Wood', P0_SETTLE.dropWood],
      ['Drop_Ore', P0_SETTLE.dropOre],
    ];
    drops.forEach(([name, file]) => applySprite(this.settleOverlay?.getChildByName(name) ?? null, file, this.library));
    applySprite(this.settleOverlay.getChildByName('Btn_NextLevel'), P0_SETTLE.nextLevel, this.library);
    applySprite(this.settleOverlay.getChildByName('Btn_ToCamp'), P0_SETTLE.toCamp, this.library);
    applySprite(this.settleOverlay.getChildByName('Btn_ToUpgrade'), P0_SETTLE.toUpgrade, this.library);
    ['Btn_NextLevel', 'Btn_ToCamp', 'Btn_ToUpgrade'].forEach((name) => {
      const cap = this.settleOverlay?.getChildByName(name)?.getChildByName('Caption');
      if (cap) {
        cap.active = false;
      }
    });
    const run = getRun();
    const forceCamp = outcome === 'win' && !!run.forceCamp;
    const next = this.settleOverlay.getChildByName('Btn_NextLevel');
    if (next) {
      // 关 3 强制访营：隐藏「下一关」，主路径走回营地升兵营。
      next.active = outcome === 'win' && !forceCamp;
    }
    const upgrade = this.settleOverlay.getChildByName('Btn_ToUpgrade');
    if (upgrade) {
      // 关 10 通关叙事：不塞铁匠浮层当第二系统；败局首败才走去强化。
      upgrade.active = outcome === 'lose' && run.smithOffer;
    }
    const narrative = this.settleOverlay.getChildByName('NarrativeLabel')?.getComponent(Label);
    if (narrative) {
      narrative.string = outcome === 'win' ? run.clearNarrative ?? '' : '';
      narrative.node.active = !!narrative.string;
    }
  }

  private onUpgrade(): void {
    const next = openSmith(getRun());
    commitRun(next);
    const overlay = this.blacksmithOverlay;
    if (!overlay) {
      return;
    }
    const smith = overlay.getComponent(BlacksmithOverlay);
    if (getRun().smithOffer && smith) {
      smith.showFromDefeat();
      return;
    }
    if (smith) {
      smith.show();
      return;
    }
    overlay.active = true;
  }

  private onNextLevel(): void {
    if (getRun().forceCamp) {
      SceneRouter.goLobby();
      return;
    }
    const upcoming = nextCampaignLevel(getRun().levelId);
    if (!upcoming) {
      SceneRouter.goLobby();
      return;
    }
    const selected = selectLevel(getRun(), upcoming.id);
    commitRun(selected);
    if (selected.phase === 'heroSelect') {
      SceneRouter.goHeroSelect();
    }
  }

  private refreshBattleInfo(): void {
    const level = getCampaignLevel(getRun().levelId) ?? getCampaignLevel('main_01');
    this.level = level;
    if (this.levelLabel) {
      this.levelLabel.string = battleTitle(level);
    }
    if (this.moveLabel) {
      this.moveLabel.string = level ? `步数 ${level.moveLimit}` : '';
    }
    if (this.objectiveLabel) {
      this.objectiveLabel.string = battleObjectiveText(level, initialObjectiveSnapshot(level));
      this.objectiveLabel.node.getComponent(UITransform)?.setContentSize(640, 88);
    }
    if (this.bossHpLabel) {
      this.bossHpLabel.string = '';
    }
    if (this.flameHint) {
      this.flameHint.active = false;
    }
  }

  private ensureTree(): void {
    const root = this.node;
    const b = layout.battle;
    if (!this.levelLabel) {
      this.levelLabel = root.getChildByName('LevelLabel')?.getComponent(Label) ?? ensureLabel(root, 'LevelLabel', '', b.level[0], b.level[1], 24);
    }
    if (!this.moveLabel) {
      this.moveLabel = root.getChildByName('MoveLabel')?.getComponent(Label) ?? ensureLabel(root, 'MoveLabel', '', b.moves[0], b.moves[1], 22);
    }
    this.pauseButton = this.pauseButton ?? root.getChildByName('Btn_Pause');
    if (!this.pauseButton) {
      this.pauseButton = ensureNode(root, 'Btn_Pause', b.pause[0], b.pause[1], 96, 96);
    }
    applySpriteBox(this.pauseButton, P0_BATTLE_BTNS.pause, this.library, 96, 96);
    const pauseCap = this.pauseButton.getChildByName('Caption');
    if (pauseCap) {
      pauseCap.active = false;
    }
    if (!this.objectiveLabel) {
      this.objectiveLabel =
        root.getChildByName('ObjectiveLabel')?.getComponent(Label) ??
        ensureLabel(root, 'ObjectiveLabel', '', b.objective[0], b.objective[1], 20);
    }
    this.flameHint = this.flameHint ?? root.getChildByName('Hint_CollectFlame');
    if (!this.flameHint) {
      this.flameHint = ensureNode(root, 'Hint_CollectFlame', b.flameHint[0], b.flameHint[1], 200, 32);
    }
    if (!this.bossHpLabel) {
      this.bossHpLabel = root.getChildByName('BossHpLabel')?.getComponent(Label) ?? ensureLabel(root, 'BossHpLabel', '', b.boss[0], b.boss[1], 20);
    }
    const skill = root.getChildByName('Btn_Skill') ?? ensureNode(root, 'Btn_Skill', b.skill[0], b.skill[1], 120, 120);
    applySpriteBox(skill, P0_BATTLE_BTNS.skill, this.library, 120, 120);
    if (!this.skillButtonLabel) {
      this.skillButtonLabel = skill.getChildByName('Caption')?.getComponent(Label) ?? ensureLabel(skill, 'Caption', '', 0, -70, 18);
    }
    this.heroAvatarLeft = this.mountAvatar(this.heroAvatarLeft, 'HeroAvatar_Left', b.avatarL[0], b.avatarL[1]);
    this.heroAvatarRight = this.mountAvatar(this.heroAvatarRight, 'HeroAvatar_Right', b.avatarR[0], b.avatarR[1]);
    this.settleOverlay = this.settleOverlay ?? root.getChildByName('Overlay_Settle');
    if (!this.settleOverlay) {
      this.settleOverlay = ensureNode(root, 'Overlay_Settle', 0, 20, 640, 720);
    }
    ensureNode(this.settleOverlay, 'SettlePanel', 0, 0, 640, 720);
    ensureNode(this.settleOverlay, 'SettleTitle', b.settleTitle[0], b.settleTitle[1], 400, 96);
    ensureLabel(this.settleOverlay, 'NarrativeLabel', '', 0, b.settleTitle[1] - 72, 18);
    const dropNames = ['Drop_Exp', 'Drop_Shard', 'Drop_Wood', 'Drop_Ore'] as const;
    dropNames.forEach((name, index) => {
      const at = b.drops[index];
      if (!at || !this.settleOverlay) {
        return;
      }
      ensureNode(this.settleOverlay, name, at[0], at[1], 64, 64);
    });
    const buttonNames = ['Btn_NextLevel', 'Btn_ToCamp', 'Btn_ToUpgrade'] as const;
    buttonNames.forEach((name, index) => {
      const at = b.settleButtons[index];
      if (!at || !this.settleOverlay) {
        return;
      }
      ensureNode(this.settleOverlay, name, at[0], at[1], 560, name === 'Btn_NextLevel' ? 80 : 64);
    });
    this.blacksmithOverlay = this.blacksmithOverlay ?? root.getChildByName('Overlay_Blacksmith');
    if (!this.blacksmithOverlay) {
      this.blacksmithOverlay = ensureNode(root, 'Overlay_Blacksmith', 0, 20, 640, 520);
    }
    const board = root.getChildByName('BoardContainer') ?? ensureNode(root, 'BoardContainer', b.board[0], b.board[1], b.boardSize[0], b.boardSize[1]);
    const plate = ensureNode(board, 'BoardPlate', 0, 0, b.boardSize[0], b.boardSize[1]);
    tintBlock(plate, '#E4D2B0', b.boardSize[0], b.boardSize[1]);
    plate.setSiblingIndex(0);
    if (!board.getChildByName('TileRoot')) {
      ensureNode(board, 'TileRoot', 0, 0, b.boardSize[0], b.boardSize[1]);
    }
  }

  private mountAvatar(existing: Node | null, name: string, x: number, y: number): Node {
    const node = existing ?? this.node.getChildByName(name) ?? ensureNode(this.node, name, x, y, 120, 160);
    ensureNode(node, 'Frame', 0, 28, 96, 108);
    if (!node.getChildByName('Portrait')) {
      ensureNode(node, 'Portrait', 0, 28, 88, 104);
    }
    ensureNode(node, 'Badge', -28, 58, 28, 28);
    ensureLabel(node, 'Name', '', 0, -40, 16);
    ensureLabel(node, 'Rage', '', 0, -58, 14);
    const track = node.getChildByName('RageTrack') ?? ensureNode(node, 'RageTrack', 0, -76, 96, 12);
    tintBlock(track, '#6B4F2A', 96, 12);
    const bar = node.getChildByName('RageBar') ?? ensureNode(node, 'RageBar', -48, -76, 4, 12);
    tintBlock(bar, READY, 4, 12);
    return node;
  }

  private raiseHud(): void {
    ['HeroAvatar_Left', 'HeroAvatar_Right', 'Btn_Skill', 'Btn_Pause'].forEach((name) => {
      const node = this.node.getChildByName(name);
      node?.setSiblingIndex(Math.max(0, this.node.children.length - 1));
    });
  }
}
