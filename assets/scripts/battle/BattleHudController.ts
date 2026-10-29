import { _decorator, Component, Label, Node } from 'cc';
import { bossHpCaption, getCampaignLevel, levelCollectsFlame, nextCampaignLevel, objectiveCaption } from '../lobby/campaignLevels';
import { BlacksmithOverlay } from '../lobby/BlacksmithOverlay';
import { SceneRouter } from '../lobby/SceneRouter';
import { commitRun, getRun, loseBattle, openSmith, selectLevel, winBattle } from '../lobby/runRoute';
import { applySprite, bindTap, captureSpriteLibrary, ensureLabel, ensureNode } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import layout from '../ui/p0Layout.json';
import { P0_SETTLE, P0_SPRITE_LIB_NODE } from '../ui/p0UiMap';
import { elementsForHeroes, skillActionForHero } from './battleSkill';
import { BattleSession, type BattleViewState } from './BattleSession';
import type { GridPos } from './board/BoardTypes';
import { BoardView } from './BoardView';

const { ccclass, property } = _decorator;

/**
 * 对局 HUD。败结算用 ui_settle_title_lose；首败按 loseFlow / ProgressRules 开铁匠且不扣进度。
 * 收集火焰关显示 ui_hint_collect_flame。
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
  private boardView: BoardView | null = null;
  private settled = false;

  onLoad(): void {
    this.ensureTree();
    this.library = captureSpriteLibrary(this.node.getChildByName(P0_SPRITE_LIB_NODE));
    this.refreshBattleInfo();
    bindTap(this.pauseButton, () => SceneRouter.goLobby());
    bindTap(this.settleOverlay?.getChildByName('Btn_NextLevel') ?? null, () => this.onNextLevel());
    bindTap(this.settleOverlay?.getChildByName('Btn_ToCamp') ?? null, () => SceneRouter.goLobby());
    bindTap(this.settleOverlay?.getChildByName('Btn_ToUpgrade') ?? null, () => this.onUpgrade());
    bindTap(this.node.getChildByName('Btn_Skill'), () => this.onSkill());
    if (this.settleOverlay) {
      this.settleOverlay.active = false;
    }
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = false;
    }
    this.startBattle();
  }

  private startBattle(): void {
    const level = getCampaignLevel(getRun().levelId) ?? getCampaignLevel('main_01');
    if (!level) {
      return;
    }
    if (!getRun().levelId) {
      commitRun({ ...getRun(), levelId: level.id, phase: 'battle' });
    }
    const heroIds = getRun().progress.selectedHeroIds;
    const heroElements = elementsForHeroes(heroIds);
    const lead = heroIds[0] ?? level.teaching?.soloHeroId ?? 'jinrui';
    this.session = new BattleSession(level, {
      heroElements: heroElements.length > 0 ? heroElements : [level.recommendedResonance],
      skill: skillActionForHero(lead),
    });
    const boardNode = this.node.getChildByName('BoardContainer');
    this.boardView = boardNode?.getComponent(BoardView) ?? null;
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
    this.publish(this.session.releaseSkill());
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
    if (this.moveLabel) {
      this.moveLabel.string = state.moveText;
    }
    if (this.objectiveLabel) {
      this.objectiveLabel.string = state.objectiveText;
    }
    if (this.bossHpLabel) {
      this.bossHpLabel.string = state.bossText;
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
    const next = this.settleOverlay.getChildByName('Btn_NextLevel');
    if (next) {
      next.active = outcome === 'win';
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
    const level = getCampaignLevel(getRun().levelId);
    if (this.levelLabel) {
      this.levelLabel.string = level?.name ?? '主线';
    }
    if (this.moveLabel) {
      this.moveLabel.string = level ? `步数 ${level.moveLimit}` : '';
    }
    if (this.objectiveLabel) {
      this.objectiveLabel.string = objectiveCaption(level);
    }
    if (this.bossHpLabel) {
      this.bossHpLabel.string = bossHpCaption(level);
    }
    if (this.skillButtonLabel) {
      const ids = getRun().progress.selectedHeroIds;
      this.skillButtonLabel.string = ids.length > 0 ? `出战 ${ids.join(' / ')}` : '技能';
    }
    const showFlame = levelCollectsFlame(level);
    if (this.flameHint) {
      this.flameHint.active = showFlame;
      applySprite(this.flameHint, P0_SETTLE.collectFlameHint, this.library);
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
      this.pauseButton = ensureNode(root, 'Btn_Pause', b.pause[0], b.pause[1], 96, 48);
      ensureLabel(this.pauseButton, 'Caption', '暂停', 0, 0, 20);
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
    const skill = root.getChildByName('Btn_Skill') ?? ensureNode(root, 'Btn_Skill', b.skill[0], b.skill[1], 420, 64);
    if (!this.skillButtonLabel) {
      this.skillButtonLabel = skill.getChildByName('Caption')?.getComponent(Label) ?? ensureLabel(skill, 'Caption', '', 0, 0, 18);
    }
    this.heroAvatarLeft = this.heroAvatarLeft ?? root.getChildByName('HeroAvatar_Left');
    this.heroAvatarRight = this.heroAvatarRight ?? root.getChildByName('HeroAvatar_Right');
    if (!this.heroAvatarLeft) {
      this.heroAvatarLeft = ensureNode(root, 'HeroAvatar_Left', b.avatarL[0], b.avatarL[1], 96, 96);
    }
    if (!this.heroAvatarRight) {
      this.heroAvatarRight = ensureNode(root, 'HeroAvatar_Right', b.avatarR[0], b.avatarR[1], 96, 96);
    }
    this.settleOverlay = this.settleOverlay ?? root.getChildByName('Overlay_Settle');
    if (!this.settleOverlay) {
      this.settleOverlay = ensureNode(root, 'Overlay_Settle', 0, 20, 640, 720);
    }
    ensureNode(this.settleOverlay, 'SettlePanel', 0, 0, 640, 720);
    ensureNode(this.settleOverlay, 'SettleTitle', b.settleTitle[0], b.settleTitle[1], 400, 96);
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
    if (!root.getChildByName('BoardContainer')) {
      ensureNode(root, 'BoardContainer', 0, -40, 640, 640);
    }
  }
}
