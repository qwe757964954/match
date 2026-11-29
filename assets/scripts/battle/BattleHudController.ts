import { _decorator, Color, Component, Label, Node, Sprite, SpriteFrame, UIOpacity, UITransform, Vec3, isValid, resources, tween } from 'cc';
import {
  battleTitle,
  deployParty,
  getCampaignLevel,
  nextCampaignLevel,
} from '../lobby/campaignLevels';
import { giftHeroView, giftSkillRowLayout } from '../lobby/giftHeroCard';
import { BlacksmithOverlay } from '../lobby/BlacksmithOverlay';
import { SceneRouter } from '../lobby/SceneRouter';
import { acceptGiftHero, commitRun, getRun, loseBattle, openSmith, requestLobbyLanding, selectLevel, winBattle } from '../lobby/runRoute';
import { applySprite, applySpriteBox, bindTap, captureSpriteLibrary, childByName, ensureLabel, ensureNode, tintBlock, unbindTap } from '../ui/ShellWidgets';
import type { SpriteLibrary } from '../ui/ShellWidgets';
import layout from '../ui/p0Layout.json';
import { P0_BATTLE_BG, P0_BATTLE_BTNS, P0_BATTLE_OBJECTIVE, P0_GOAL_ICONS, P0_SKILL_ICONS, P0_SKILL_RING, heroArtKey, P0_ELEMENT_BADGES, P0_GIFT_HERO, P0_HEADER_RESOURCES, P0_HERO_CARDS, P0_LEVEL_BRIEF, P0_PILL_BG, P0_SETTLE, P0_SETTLE_BG, P0_SPRITE_LIB_NODE, heroHudFace, heroSelectFace } from '../ui/p0UiMap';
import type { ElementBadge } from '../ui/p0UiMap';
import { heroBattleSpec, skillShortName } from './battleSkill';
import { BattleSession, type BattleHeroView, type BattleViewState, type SkillCastFx } from './BattleSession';
import { SKILL_FX_DURATION, SKILL_FX_FILES, SKILL_FX_SCALE } from './board/skillFx';
import { SETTLE_FX_DURATION, SETTLE_FX_FILES, SETTLE_FX_SCALE, SETTLE_FX_SIZE } from './settleFx';
import type { LevelConfig } from '../domain/LevelTypes';
import type { GridPos } from './board/BoardTypes';
import { BoardView } from './BoardView';

const { ccclass, property } = _decorator;

/**
 * 对局 HUD。标题是「主线 · 第 N 关」。木牌显示目标图标和数字。
 * 1–2 个头像；点头像切当前技能，怒气看技能环。怒气未满时技能钮灰色且点了不放。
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

  private giftOverlay: Node | null = null;

  @property(Node)
  flameHint: Node | null = null;

  private library: SpriteLibrary = new Map();
  private session: BattleSession | null = null;
  private level: LevelConfig | null = null;
  private boardView: BoardView | null = null;
  private settled = false;
  private idleSecs = 0;
  private illegalStreak = 0;
  private hintCooldownLeft = 0;
  private lastHintKey: string | null = null;
  private readonly HINT_IDLE_S = 8;
  private readonly HINT_COOLDOWN_S = 12;
  private readonly HINT_ILLEGAL = 3;
  private readonly rageFullSeen = new Set<string>();
  private hudFxSeq = 0;
  private readonly hudFxFrames = new Map<string, SpriteFrame>();

  onLoad(): void {
    this.library = captureSpriteLibrary(this.node.getChildByName(P0_SPRITE_LIB_NODE));
    this.ensureTree();
    this.paintBattleBg();
    this.paintBattleChrome();
    this.refreshBattleInfo();
    bindTap(this.pauseButton, () => {
      this.setBattleChromeVisible(false);
      this.goLobbyWithLanding('adventure');
    });
    bindTap(this.settleOverlay?.getChildByName('Btn_NextLevel') ?? null, () => this.onNextLevel());
    bindTap(this.settleOverlay?.getChildByName('Btn_ToCamp') ?? null, () => this.goLobbyWithLanding('camp'));
    bindTap(this.settleOverlay?.getChildByName('Btn_ToUpgrade') ?? null, () => this.onUpgrade());
    bindTap(this.node.getChildByName('Btn_Skill'), () => this.onSkill());
    bindTap(this.heroAvatarLeft, () => this.onPortrait(0));
    if (this.settleOverlay) {
      this.settleOverlay.active = false;
    }
    if (this.blacksmithOverlay) {
      this.blacksmithOverlay.active = false;
    }
    if (this.giftOverlay) {
      this.giftOverlay.active = false;
    }
    this.setBattleChromeVisible(true);
    this.preloadHudFx();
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
    unbindTap(childByName(this.giftOverlay, 'Btn_GiftAccept'));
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
    if (boardNode) {
      const [width, height] = layout.battle.boardSize;
      const frame = ensureNode(boardNode, 'BoardFrame', 0, 0, width + 40, height + 40);
      applySpriteBox(frame, P0_SETTLE.panel, this.library, width + 40, height + 40);
      frame.setSiblingIndex(0);
    }
    this.boardView?.prepareSprites();
    this.boardView?.setSwapHandler((a, b) => this.onSwap(a, b));
    this.idleSecs = 0;
    this.illegalStreak = 0;
    this.hintCooldownLeft = 0;
    this.lastHintKey = null;
    this.rageFullSeen.clear();
    this.paint(this.session.getState());
  }

  private onSwap(a: GridPos, b: GridPos): boolean {
    if (!this.session || this.settled) {
      return false;
    }
    const next = this.session.swap(a, b);
    if (next.ok) {
      this.idleSecs = 0;
      this.illegalStreak = 0;
      this.boardView?.clearHint();
      const steps = next.steps ?? [];
      if (this.boardView && next.boardAfterSwap && (steps.length > 0 || (next.breaks?.length ?? 0) > 0)) {
        // 先刷 HUD 字，棋盘走分步弹动/飘分/SFX，完成后再结算胜负
        this.paint(next, { skipBoard: true });
        this.boardView.playCascadeFeel({
          boardAfterSwap: next.boardAfterSwap,
          steps,
          floatScores: next.floatScores ?? [],
          finalBoard: next.board,
          breaks: next.breaks ?? [],
          onComplete: () => {
            this.playSkillCastFx(next.skillCast);
            this.publish(next);
          },
        });
        return true;
      }
    } else {
      this.illegalStreak += 1;
      if (this.illegalStreak >= this.HINT_ILLEGAL) {
        this.illegalStreak = 0;
        this.tryShowHint(true);
      }
    }
    this.publish(next);
    return next.ok;
  }

  update(dt: number): void {
    if (!this.session || this.settled) {
      return;
    }
    if (this.hintCooldownLeft > 0) {
      this.hintCooldownLeft = Math.max(0, this.hintCooldownLeft - dt);
    }
    const state = this.session.getState();
    if (state.status !== 'playing') {
      return;
    }
    // 怒气满优先让技能钮，不抢提示
    if (state.skillReady) {
      this.idleSecs = 0;
      return;
    }
    this.idleSecs += dt;
    if (this.idleSecs >= this.HINT_IDLE_S) {
      this.idleSecs = 0;
      this.tryShowHint(false);
    }
  }

  private tryShowHint(fromIllegal: boolean): void {
    if (!this.session || this.settled || !this.boardView) {
      return;
    }
    if (!fromIllegal && this.hintCooldownLeft > 0) {
      return;
    }
    if (this.session.getState().skillReady) {
      return;
    }
    const pair = this.session.findHintSwap();
    if (!pair) {
      return;
    }
    const key = this.hintKey(pair.a, pair.b);
    if (key === this.lastHintKey && this.hintCooldownLeft > 0) {
      return;
    }
    this.boardView.showHint(pair.a, pair.b);
    this.lastHintKey = key;
    this.hintCooldownLeft = this.HINT_COOLDOWN_S;
    this.idleSecs = 0;
  }

  private hintKey(a: GridPos, b: GridPos): string {
    const p1 = `${a.row},${a.col}`;
    const p2 = `${b.row},${b.col}`;
    return p1 < p2 ? `${p1}|${p2}` : `${p2}|${p1}`;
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
    const next = this.session.releaseSkill();
    this.playSkillCastFx(next.skillCast);
    this.publish(next);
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

  private paint(state: BattleViewState, options?: { skipBoard?: boolean }): void {
    if (!options?.skipBoard) {
      this.boardView?.renderBoard(state.board);
    }
    if (this.settled) {
      return;
    }
    if (this.levelLabel) {
      this.levelLabel.string = battleTitle(this.level);
    }
    if (this.moveLabel) {
      this.moveLabel.string = state.moveText;
    }
    if (this.objectiveLabel) {
      this.objectiveLabel.string = `${state.objective.current}/${state.objective.target}`;
    }
    if (this.bossHpLabel) {
      this.bossHpLabel.string = '';
    }
    this.paintObjective(state);
    this.paintSkill(state);
    this.paintHeroes(state.heroes);
    this.syncRageFullFx(state.heroes);
  }

  private paintObjective(state: BattleViewState): void {
    const plate = this.node.getChildByName('Bar_Objective');
    const b = layout.battle;
    applySpriteBox(plate?.getChildByName('ObjectiveIcon') ?? null, P0_GOAL_ICONS[state.objective.kind],
      this.library, b.objectiveIconSize[0], b.objectiveIconSize[1]);
    const ratio = Math.max(0, Math.min(1, state.objective.current / Math.max(1, state.objective.target)));
    const width = b.objectiveSlotSize[0] * ratio;
    const fill = plate?.getChildByName('ObjectiveFill');
    if (fill) {
      fill.active = width > 0;
      applySpriteBox(fill, P0_BATTLE_OBJECTIVE.fill, this.library, width, b.objectiveSlotSize[1]);
      fill.setPosition(new Vec3(b.objectiveSlot[0] + width / 2, b.objectiveSlot[1], 0));
      const sprite = fill.getComponent(Sprite)!;
      sprite.type = 1; // SLICED; frame borders are 11px left/right.
    }
    if (this.flameHint) this.flameHint.active = false;
  }

  private paintSkill(state: BattleViewState): void {
    const button = this.node.getChildByName('Btn_Skill');
    const b = layout.battle;
    if (button) {
      applySpriteBox(button, P0_BATTLE_BTNS.skill, this.library, b.skillSize[0], b.skillSize[1]);
      button.getComponent(Sprite)!.color = new Color(255, 255, 255, 255);
      const opacity = button.getComponent(UIOpacity) ?? button.addComponent(UIOpacity);
      opacity.opacity = state.skillReady ? 255 : 140;
      const icon = button.getChildByName('SkillIcon');
      applySpriteBox(icon, P0_SKILL_ICONS[heroArtKey(state.skillHeroId)], this.library, b.skillIconSize[0], b.skillIconSize[1]);
      const fill = button.getChildByName('SkillRingFill')?.getComponent(Sprite);
      if (fill) {
        fill.type = 3; // FILLED
        fill.fillType = 2; // RADIAL
        fill.fillCenter.set(0.5, 0.5);
        fill.fillStart = 0.25; // top; negative range is clockwise in Creator.
        fill.fillRange = -state.rageRatio;
      }
      const ready = button.getChildByName('SkillRingReady');
      if (ready) ready.active = state.skillReady;
    }
    if (this.skillButtonLabel) {
      this.skillButtonLabel.string = skillShortName(state.skillHeroId);
    }
  }

  private styleHudLabel(label: Label): void {
    const b = layout.battle;
    label.color = new Color().fromHEX(b.hudTextColor);
    label.enableOutline = true;
    label.outlineColor = new Color().fromHEX(b.hudOutlineColor);
    label.outlineWidth = b.hudOutlineWidth;
    label.enableWrapText = false;
  }

  private paintBattleBg(): void {
    const host = this.node.parent;
    const bg =
      this.node.getChildByName('BattleBg') ??
      host?.getChildByName('bg') ??
      host?.parent?.getChildByName('bg') ??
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

  private preloadHudFx(): void {
    resources.loadDir('textures/fx', SpriteFrame, (err, frames) => {
      if (err || !frames) {
        return;
      }
      for (const frame of frames) {
        const name = frame.name;
        if (!name || name === 'spriteFrame') {
          continue;
        }
        const file = name.endsWith('.png') ? name : `${name}.png`;
        this.hudFxFrames.set(file, frame);
      }
    });
  }

  private playSkillCastFx(cast: SkillCastFx | undefined): void {
    if (!cast) {
      return;
    }
    const heroes = this.session?.getState().heroes ?? [];
    const index = Math.max(0, heroes.findIndex((hero) => hero.heroId === cast.heroId));
    const avatar = index === 1 ? this.heroAvatarRight : this.heroAvatarLeft;
    const portrait = avatar?.getChildByName('Portrait') ?? avatar;
    this.playHudFx(portrait, SKILL_FX_FILES.avatarFlash, 160, SKILL_FX_DURATION.avatarFlash, SKILL_FX_SCALE.avatarFlash.from, SKILL_FX_SCALE.avatarFlash.to);
    this.boardView?.spawnSkillFx(cast.impacts);
    if (cast.breaks?.length) {
      this.boardView?.spawnBreakFx(cast.breaks);
    }
  }

  private syncRageFullFx(heroes: BattleHeroView[]): void {
    heroes.forEach((hero, index) => {
      const full = hero.rage >= hero.rageMax;
      if (!full) {
        this.rageFullSeen.delete(hero.heroId);
        return;
      }
      if (this.rageFullSeen.has(hero.heroId)) {
        return;
      }
      this.rageFullSeen.add(hero.heroId);
      const avatar = index === 1 ? this.heroAvatarRight : this.heroAvatarLeft;
      const slot = hero.active ? this.node.getChildByName('Btn_Skill') : avatar;
      this.playHudFx(slot, SKILL_FX_FILES.rageFull, 160, SKILL_FX_DURATION.rageFull, SKILL_FX_SCALE.rageFull.from, SKILL_FX_SCALE.rageFull.to);
    });
  }

  private playHudFx(host: Node | null, file: string, size: number, duration: number, scaleFrom: number, scaleTo: number): void {
    if (!host || !isValid(host, true)) {
      return;
    }
    this.hudFxSeq += 1;
    const node = new Node(`HudFx_${file}_${this.hudFxSeq}`);
    if (typeof host.layer === 'number') {
      node.layer = host.layer;
    }
    host.addChild(node);
    node.setPosition(new Vec3(0, 0, 0));
    const ui = node.getComponent(UITransform) ?? node.addComponent(UITransform);
    ui.setContentSize(size, size);
    ui.hitTest = () => false;
    const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite);
    sprite.type = 0;
    sprite.sizeMode = 0;
    const cached = this.hudFxFrames.get(file) ?? this.library.get(file);
    if (cached) {
      this.hudFxFrames.set(file, cached);
      sprite.spriteFrame = cached;
    } else {
      resources.load(`textures/fx/${file.replace(/\.png$/i, '')}`, SpriteFrame, (err, frame) => {
        if (err || !frame || !isValid(node)) {
          return;
        }
        this.hudFxFrames.set(file, frame);
        sprite.spriteFrame = frame;
      });
    }
    node.setScale(new Vec3(scaleFrom, scaleFrom, 1));
    let opacity = node.getComponent(UIOpacity);
    if (!opacity) {
      opacity = node.addComponent(UIOpacity);
    }
    opacity.opacity = 255;
    tween(node)
      .to(duration, { scale: new Vec3(scaleTo, scaleTo, 1) }, { easing: 'sineOut' })
      .start();
    tween(opacity)
      .to(duration, { opacity: 0 }, { easing: 'quadIn' })
      .call(() => {
        if (isValid(node)) {
          node.destroy();
        }
      })
      .start();
  }


  /** Pack 4 settle short transition: same beat as the panel, fire-and-forget, does not block buttons. */
  private playSettleFx(outcome: 'win' | 'lose'): void {
    const overlay = this.settleOverlay;
    if (!overlay) {
      return;
    }
    const title = overlay.getChildByName('SettleTitle');
    const panel = overlay.getChildByName('SettlePanel');
    const banner = outcome === 'lose' ? SETTLE_FX_FILES.lose : SETTLE_FX_FILES.win;
    this.spawnSettleFx(
      title,
      'SettleBannerFx',
      banner,
      SETTLE_FX_SIZE.banner.width,
      SETTLE_FX_SIZE.banner.height,
      true,
      SETTLE_FX_SCALE.banner.from,
      SETTLE_FX_SCALE.banner.to,
      0.26,
    );
    this.spawnSettleFx(
      panel,
      'SettlePanelGlow',
      SETTLE_FX_FILES.panelGlow,
      SETTLE_FX_SIZE.glow.width,
      SETTLE_FX_SIZE.glow.height,
      false,
      1,
      1,
      0.18,
    );
  }

  private spawnSettleFx(
    host: Node | null,
    name: string,
    file: string,
    width: number,
    height: number,
    behindHost: boolean,
    scaleXFrom: number,
    scaleXTo: number,
    fadeTo: number,
  ): void {
    if (!host || !isValid(host, true)) {
      return;
    }
    const parent = behindHost ? host.parent : host;
    if (!parent || !isValid(parent, true)) {
      return;
    }
    let node = parent.getChildByName(name);
    if (node) {
      tween(node).stop();
      const prev = node.getComponent(UIOpacity);
      if (prev) {
        tween(prev).stop();
      }
    } else {
      node = new Node(name);
      parent.addChild(node);
    }
    if (behindHost) {
      node.setPosition(host.position);
      const idx = host.getSiblingIndex();
      if (node.getSiblingIndex() > idx) {
        node.setSiblingIndex(idx);
      }
    } else {
      node.setPosition(new Vec3(0, 0, 0));
    }
    if (typeof host.layer === 'number') {
      node.layer = host.layer;
    }
    const ui = node.getComponent(UITransform) ?? node.addComponent(UITransform);
    ui.setContentSize(width, height);
    ui.hitTest = () => false;
    const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite);
    sprite.type = 0;
    sprite.sizeMode = 0;
    const cached = this.hudFxFrames.get(file) ?? this.library.get(file);
    if (cached) {
      this.hudFxFrames.set(file, cached);
      sprite.spriteFrame = cached;
    } else {
      resources.load(`textures/fx/${file.replace(/\.png$/, '')}`, SpriteFrame, (err, frame) => {
        if (err || !frame || !isValid(node)) {
          return;
        }
        this.hudFxFrames.set(file, frame);
        sprite.spriteFrame = frame;
      });
    }
    node.setScale(new Vec3(scaleXFrom, 1, 1));
    let opacity = node.getComponent(UIOpacity);
    if (!opacity) {
      opacity = node.addComponent(UIOpacity);
    }
    opacity.opacity = 0;
    const duration = SETTLE_FX_DURATION.banner;
    tween(node)
      .to(duration, { scale: new Vec3(scaleXTo, 1, 1) }, { easing: 'sineOut' })
      .start();
    tween(opacity)
      .to(duration * 0.4, { opacity: 255 }, { easing: 'quadOut' })
      .to(duration * 0.6, { opacity: Math.round(255 * fadeTo) }, { easing: 'quadIn' })
      .start();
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
    if (rage) rage.string = '';
    ['Rage', 'RageTrack', 'RageBar'].forEach((name) => {
      const child = node.getChildByName(name);
      if (child) child.active = false;
    });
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
    if (next.pendingGiftHeroId) {
      this.showGiftHero(next.pendingGiftHeroId);
      return;
    }
    this.showSettlement('win');
  }

  private ensureGiftOverlay(): Node {
    if (this.giftOverlay && this.giftOverlay.isValid) {
      return this.giftOverlay;
    }
    const root = this.node;
    const g = layout.giftHero;
    const overlay = root.getChildByName('Overlay_GiftHero') ?? ensureNode(root, 'Overlay_GiftHero', 0, 0, 720, 1280);
    overlay.setSiblingIndex(root.children.length - 1);
    const glow = overlay.getChildByName('GiftGlow') ?? ensureNode(overlay, 'GiftGlow', 0, 0, g.glowSize[0], g.glowSize[1]);
    glow.setSiblingIndex(0);
    void (overlay.getChildByName('GiftPanel') ?? ensureNode(overlay, 'GiftPanel', g.panel[0], g.panel[1], g.panelSize[0], g.panelSize[1]));
    void (overlay.getChildByName('GiftTitle') ?? ensureNode(overlay, 'GiftTitle', g.title[0], g.title[1], g.titleSize[0], g.titleSize[1]));
    void (overlay.getChildByName('GiftBust') ?? ensureNode(overlay, 'GiftBust', g.bust[0], g.bust[1], g.bustSize[0], g.bustSize[1]));
    if (!overlay.getChildByName('GiftName')) {
      const name = ensureLabel(overlay, 'GiftName', '', g.name[0], g.name[1], 36);
      name.color = Color.WHITE;
    }
    const row = overlay.getChildByName('GiftSkillRow') ?? ensureNode(overlay, 'GiftSkillRow', g.skillRow[0], g.skillRow[1], 400, 40);
    void (row.getChildByName('SkillIcon') ?? ensureNode(row, 'SkillIcon', 0, 0, g.skillIconSize[0], g.skillIconSize[1]));
    if (!row.getChildByName('SkillShort')) {
      const short = ensureLabel(row, 'SkillShort', '', 0, 0, 22);
      short.color = Color.WHITE;
      short.enableWrapText = false;
    }
    void (overlay.getChildByName('Btn_GiftAccept') ?? ensureNode(overlay, 'Btn_GiftAccept', g.accept[0], g.accept[1], g.acceptSize[0], g.acceptSize[1]));
    this.giftOverlay = overlay;
    return overlay;
  }

  private showGiftHero(heroId: string): void {
    const view = giftHeroView(heroId);
    if (!view) {
      this.showSettlement('win');
      return;
    }
    this.setBattleChromeVisible(false);
    if (this.settleOverlay) {
      this.settleOverlay.active = false;
    }
    const g = layout.giftHero;
    const overlay = this.ensureGiftOverlay();
    overlay.active = true;
    overlay.setSiblingIndex(this.node.children.length - 1);
    const white = (node: Node | null) => {
      const sprite = node?.getComponent(Sprite);
      if (sprite) {
        sprite.color = Color.WHITE;
      }
    };
    applySpriteBox(overlay.getChildByName('GiftPanel'), P0_GIFT_HERO.panel, this.library, g.panelSize[0], g.panelSize[1]);
    white(overlay.getChildByName('GiftPanel'));
    applySpriteBox(overlay.getChildByName('GiftTitle'), P0_GIFT_HERO.title, this.library, g.titleSize[0], g.titleSize[1]);
    white(overlay.getChildByName('GiftTitle'));
    applySpriteBox(overlay.getChildByName('GiftBust'), view.bust, this.library, g.bustSize[0], g.bustSize[1]);
    white(overlay.getChildByName('GiftBust'));
    const name = overlay.getChildByName('GiftName')?.getComponent(Label);
    if (name) {
      name.string = view.name;
      name.node.active = true;
    }
    const row = overlay.getChildByName('GiftSkillRow');
    if (row) {
      row.setPosition(new Vec3(g.skillRow[0], g.skillRow[1], 0));
      const placed = giftSkillRowLayout(view.skillShort, 22, g.skillIconSize[0], g.skillGap);
      const icon = row.getChildByName('SkillIcon');
      if (icon) {
        icon.setPosition(new Vec3(placed.iconX, 0, 0));
        applySpriteBox(icon, view.skillIcon, this.library, g.skillIconSize[0], g.skillIconSize[1]);
        white(icon);
      }
      const short = row.getChildByName('SkillShort')?.getComponent(Label);
      if (short) {
        short.string = view.skillShort;
        short.node.active = true;
        short.node.setPosition(new Vec3(placed.labelX, 0, 0));
        short.node.getComponent(UITransform)?.setContentSize(placed.textWidth, 40);
      }
    }
    const accept = overlay.getChildByName('Btn_GiftAccept');
    applySpriteBox(accept, P0_GIFT_HERO.accept, this.library, g.acceptSize[0], g.acceptSize[1]);
    white(accept);
    if (accept) {
      accept.active = true;
      bindTap(accept, () => this.onAcceptGiftHero());
    }
    const glow = overlay.getChildByName('GiftGlow');
    if (glow) {
      resources.load('textures/fx/fx_gift_hero_glow', SpriteFrame, (err, frame) => {
        if (err || !frame || !isValid(glow, true)) {
          return;
        }
        const sprite = glow.getComponent(Sprite) ?? glow.addComponent(Sprite);
        sprite.sizeMode = 0;
        sprite.color = Color.WHITE;
        sprite.spriteFrame = frame;
        glow.getComponent(UITransform)?.setContentSize(g.glowSize[0], g.glowSize[1]);
      });
    }
  }

  private onAcceptGiftHero(): void {
    commitRun(acceptGiftHero(getRun()));
    if (this.giftOverlay) {
      this.giftOverlay.active = false;
    }
    this.showSettlement('win');
  }

  private showSettlement(outcome: 'win' | 'lose'): void {
    if (!this.settleOverlay) {
      return;
    }
    if (this.giftOverlay) {
      this.giftOverlay.active = false;
    }
    this.setBattleChromeVisible(false);
    this.settleOverlay.active = true;
    this.settleOverlay.setSiblingIndex(this.node.children.length - 1);
    const settleBg = this.settleOverlay.getChildByName('SettleBg');
    if (settleBg) {
      applySpriteBox(settleBg, P0_SETTLE_BG, this.library, 720, 1280);
    }
    applySpriteBox(this.settleOverlay.getChildByName('SettlePanel'), P0_SETTLE.panel, this.library, 640, 600);
    this.paintVictoryHeader(this.settleOverlay, outcome === 'win');
    const titleNode = this.settleOverlay.getChildByName('SettleTitle');
    applySprite(titleNode, outcome === 'lose' ? P0_SETTLE.titleLose : P0_SETTLE.titleWin, this.library);
    const titleText = titleNode?.getChildByName('TitleText')?.getComponent(Label);
    if (titleText) {
      titleText.string = outcome === 'lose' ? '战斗失败' : '战斗胜利';
      titleText.color = new Color().fromHEX('#FFF5DA');
      titleText.enableOutline = true;
      titleText.outlineColor = new Color().fromHEX('#68391D');
      titleText.outlineWidth = 3;
      titleText.isBold = true;
      titleText.node.active = true;
    }
    const drops: Array<[string, string, string, number]> = [
      ['Drop_Exp', P0_SETTLE.dropExp, '营地经验', outcome === 'win' ? 10 : 0],
      ['Drop_Shard', P0_SETTLE.dropShard, '碎片', outcome === 'win' ? 1 : 0],
      ['Drop_Wood', P0_SETTLE.dropWood, '木材', outcome === 'win' ? 20 : 0],
      ['Drop_Ore', P0_SETTLE.dropOre, '矿石', outcome === 'win' ? 5 : 0],
    ];
    drops.forEach(([name, file, caption, qty]) => {
      const node = this.settleOverlay?.getChildByName(name);
      if (!node) return;
      const previousIcon = node.getComponent(Sprite);
      if (previousIcon) previousIcon.enabled = false;
      const card = ensureNode(node, 'RewardCard', 0, 0, 136, 126);
      applySpriteBox(card, P0_HERO_CARDS.normal, this.library, 136, 126);
      card.setSiblingIndex(0);
      const icon = ensureNode(node, 'RewardIcon', 0, 18, 62, 62);
      applySpriteBox(icon, file, this.library, 62, 62);
      const qtyLabel = node?.getChildByName('Qty')?.getComponent(Label);
      if (qtyLabel) {
        qtyLabel.string = `${caption} ${qty > 0 ? `×${qty}` : '—'}`;
        qtyLabel.fontSize = 18;
        qtyLabel.lineHeight = 22;
        qtyLabel.isBold = true;
        qtyLabel.enableWrapText = false;
        qtyLabel.node.setPosition(new Vec3(0, -38, 0));
        qtyLabel.node.getComponent(UITransform)?.setContentSize(128, 30);
        qtyLabel.node.setSiblingIndex(node.children.length - 1);
        qtyLabel.node.active = true;
      }
    });
    applySprite(this.settleOverlay.getChildByName('Btn_NextLevel'), P0_SETTLE.nextLevel, this.library);
    applySprite(this.settleOverlay.getChildByName('Btn_ToCamp'), P0_SETTLE.toCamp, this.library);
    applySprite(this.settleOverlay.getChildByName('Btn_ToUpgrade'), P0_SETTLE.toUpgrade, this.library);
    ['Btn_NextLevel', 'Btn_ToCamp', 'Btn_ToUpgrade'].forEach((name) => {
      const btn = this.settleOverlay?.getChildByName(name);
      const cap = btn?.getChildByName('Caption');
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
    if (outcome === 'lose') this.playSettleFx(outcome);
  }

  private paintVictoryHeader(overlay: Node, won: boolean): void {
    const heroes = won ? this.session?.getState().heroes.slice(0, 2) ?? [] : [];
    const panel = overlay.getChildByName('SettlePanel');
    for (let index = 0; index < 2; index += 1) {
      const hero = heroes[index];
      const x = heroes.length === 1 ? 0 : (index === 0 ? -160 : 160);
      const node = ensureNode(overlay, `SettleHero_${index}`, x, 362, 184, 206);
      node.active = !!hero;
      if (hero) {
        applySpriteBox(node, heroSelectFace(hero.heroId), this.library, 184, 206);
        if (panel) node.setSiblingIndex(panel.getSiblingIndex());
      }
    }
    for (let index = 0; index < 3; index += 1) {
      const size = index === 1 ? 61 : 51;
      const star = ensureNode(overlay, `VictoryStar_${index}`, (index - 1) * 61, 188, size, size);
      applySpriteBox(star, P0_HEADER_RESOURCES[0].icon, this.library, size, size);
      star.active = won;
    }
    const stage = ensureLabel(overlay, 'SettleStage', this.level ? `第 ${this.level.mainlineIndex} 关` : '', 0, 129, 25);
    stage.color = new Color().fromHEX('#663B18');
    stage.isBold = true;
    stage.node.active = won;
    const separator = ensureNode(overlay, 'SettleDivider', 0, 101, 430, 12);
    applySpriteBox(separator, P0_LEVEL_BRIEF.badge, this.library, 430, 3);
    separator.active = won;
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

  private goLobbyWithLanding(landing: 'adventure' | 'camp'): void {
    commitRun(requestLobbyLanding(getRun(), landing));
    SceneRouter.goLobby();
  }

  private onNextLevel(): void {
    if (getRun().forceCamp) {
      this.goLobbyWithLanding('camp');
      return;
    }
    const upcoming = nextCampaignLevel(getRun().levelId);
    if (!upcoming) {
      this.goLobbyWithLanding('adventure');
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
      this.objectiveLabel.string = '';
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
    const movesBar = root.getChildByName('Bar_Moves') ?? ensureNode(root, 'Bar_Moves', b.moves[0], b.moves[1], 280, 40);
    applySpriteBox(movesBar, P0_PILL_BG, this.library, 280, 40);
    if (!this.moveLabel) {
      this.moveLabel =
        movesBar.getChildByName('MoveLabel')?.getComponent(Label) ??
        root.getChildByName('MoveLabel')?.getComponent(Label) ??
        ensureLabel(movesBar, 'MoveLabel', '', 0, 0, 22);
      if (this.moveLabel.node.parent !== movesBar) {
        movesBar.addChild(this.moveLabel.node);
        this.moveLabel.node.setPosition(new Vec3(0, 0, 0));
      }
    }
    this.pauseButton = this.pauseButton ?? root.getChildByName('Btn_Pause');
    if (!this.pauseButton) {
      this.pauseButton = ensureNode(root, 'Btn_Pause', b.pause[0], b.pause[1], 96, 96);
    }
    const objectiveBar = ensureNode(root, 'Bar_Objective', b.objective[0], b.objective[1], b.objectivePlate[0], b.objectivePlate[1]);
    applySpriteBox(objectiveBar, P0_BATTLE_OBJECTIVE.plate, this.library, b.objectivePlate[0], b.objectivePlate[1]);
    ensureNode(objectiveBar, 'ObjectiveIcon', b.objectiveIcon[0], b.objectiveIcon[1], b.objectiveIconSize[0], b.objectiveIconSize[1]);
    ensureNode(objectiveBar, 'ObjectiveFill', b.objectiveSlot[0], b.objectiveSlot[1], b.objectiveSlotSize[0], b.objectiveSlotSize[1]);
    this.objectiveLabel = this.objectiveLabel ?? root.getChildByName('ObjectiveLabel')?.getComponent(Label)
      ?? ensureLabel(objectiveBar, 'ObjectiveLabel', '', b.objectiveNumber[0], b.objectiveNumber[1], b.objectiveNumberFontSize);
    this.objectiveLabel.node.parent = objectiveBar;
    this.objectiveLabel.node.setPosition(new Vec3(b.objectiveNumber[0], b.objectiveNumber[1], 0));
    this.objectiveLabel.node.getComponent(UITransform)?.setContentSize(b.objectiveNumberSize[0], b.objectiveNumberSize[1]);
    this.objectiveLabel.fontSize = b.objectiveNumberFontSize;
    this.styleHudLabel(this.objectiveLabel);
    this.flameHint = this.flameHint ?? root.getChildByName('Hint_CollectFlame');
    if (!this.flameHint) {
      this.flameHint = ensureNode(root, 'Hint_CollectFlame', b.flameHint[0], b.flameHint[1], 200, 32);
    }
    if (!this.bossHpLabel) {
      this.bossHpLabel = root.getChildByName('BossHpLabel')?.getComponent(Label) ?? ensureLabel(root, 'BossHpLabel', '', b.boss[0], b.boss[1], 20);
    }
    const skill = ensureNode(root, 'Btn_Skill', b.skill[0], b.skill[1], b.skillSize[0], b.skillSize[1]);
    for (const [name, file] of Object.entries(P0_SKILL_RING)) {
      const child = ensureNode(skill, `SkillRing${name[0].toUpperCase()}${name.slice(1)}`, b.skillRing[0], b.skillRing[1], b.skillRingSize[0], b.skillRingSize[1]);
      applySpriteBox(child, file, this.library, b.skillRingSize[0], b.skillRingSize[1]);
      child.getComponent(UITransform)!.hitTest = () => false;
    }
    ensureNode(skill, 'SkillIcon', b.skillIcon[0], b.skillIcon[1], b.skillIconSize[0], b.skillIconSize[1]);
    this.skillButtonLabel = ensureLabel(skill, 'Caption', '', b.skillCaption[0], b.skillCaption[1], b.skillCaptionFontSize);
    this.skillButtonLabel.node.getComponent(UITransform)?.setContentSize(b.skillCaptionSize[0], b.skillCaptionSize[1]);
    this.skillButtonLabel.node.setSiblingIndex(skill.children.length - 1);
    this.styleHudLabel(this.skillButtonLabel);
    this.heroAvatarLeft = this.mountAvatar(this.heroAvatarLeft, 'HeroAvatar_Left', b.avatarL[0], b.avatarL[1]);
    this.heroAvatarRight = this.mountAvatar(this.heroAvatarRight, 'HeroAvatar_Right', b.avatarR[0], b.avatarR[1]);
    this.settleOverlay = this.settleOverlay ?? root.getChildByName('Overlay_Settle');
    if (!this.settleOverlay) {
      this.settleOverlay = ensureNode(root, 'Overlay_Settle', 0, 20, 640, 720);
    }
    ensureNode(this.settleOverlay, 'SettlePanel', 0, 0, 640, 580);
    const settleTitle = ensureNode(this.settleOverlay, 'SettleTitle', b.settleTitle[0], b.settleTitle[1], 400, 96);
    const titleText =
      settleTitle.getChildByName('TitleText')?.getComponent(Label) ??
      ensureLabel(settleTitle, 'TitleText', '', 0, 0, 36);
    titleText.color = new Color().fromHEX('#5C3A1E');
    ensureLabel(this.settleOverlay, 'NarrativeLabel', '', 0, -255, 18);
    const dropNames = ['Drop_Exp', 'Drop_Shard', 'Drop_Wood', 'Drop_Ore'] as const;
    dropNames.forEach((name, index) => {
      const at = b.drops[index];
      if (!at || !this.settleOverlay) {
        return;
      }
      const drop = ensureNode(this.settleOverlay, name, at[0], at[1], 64, 64);
      const qty = drop.getChildByName('Qty')?.getComponent(Label) ?? ensureLabel(drop, 'Qty', '', 0, -48, 18);
      qty.color = new Color().fromHEX('#5C3A1E');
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
    node.setPosition(new Vec3(x, y, 0));
    ensureNode(node, 'Frame', 0, 20, 96, 120);
    ensureNode(node, 'Portrait', 0, 28, 88, 104);
    ensureNode(node, 'Badge', -28, 52, 28, 28);
    ensureLabel(node, 'Name', '', 0, -36, 16);
    ensureLabel(node, 'Rage', '', 0, -58, 14);
    ensureNode(node, 'RageTrack', 0, -76, 96, 12);
    ensureNode(node, 'RageBar', 0, -76, 72, 8);
    return node;
  }

  /** 暂停/技能皮必须在 library 就绪后挂，否则会落成纯色块+「暂停」字。 */
  private paintBattleChrome(): void {
    const root = this.node;
    const b = layout.battle;
    if (this.pauseButton) {
      applySpriteBox(this.pauseButton, P0_BATTLE_BTNS.pause, this.library, 96, 96);
      const pauseCap = this.pauseButton.getChildByName('Caption');
      if (pauseCap) {
        pauseCap.active = false;
      }
      this.pauseButton.getComponentsInChildren(Label).forEach((label) => {
        label.node.active = false;
      });
    }
    const skill = root.getChildByName('Btn_Skill');
    if (skill) {
      applySpriteBox(skill, P0_BATTLE_BTNS.skill, this.library, b.skillSize[0], b.skillSize[1]);
    }
    const movesBar = root.getChildByName('Bar_Moves');
    if (movesBar) {
      applySpriteBox(movesBar, P0_PILL_BG, this.library, 280, 40);
      movesBar.setPosition(new Vec3(b.moves[0], b.moves[1], 0));
    }
    const objectiveBar = root.getChildByName('Bar_Objective');
    if (objectiveBar) {
      applySpriteBox(objectiveBar, P0_BATTLE_OBJECTIVE.plate, this.library, b.objectivePlate[0], b.objectivePlate[1]);
      objectiveBar.setPosition(new Vec3(b.objective[0], b.objective[1], 0));
    }
  }

  private setBattleChromeVisible(visible: boolean): void {
    const root = this.node;
    ['Bar_Moves', 'Bar_Objective', 'LevelLabel', 'Btn_Pause', 'Btn_Skill', 'BossHpLabel'].forEach(
      (name) => {
        const node = root.getChildByName(name);
        if (node) {
          node.active = visible;
        }
      },
    );
    if (this.heroAvatarLeft) {
      this.heroAvatarLeft.active = visible;
    }
    if (this.heroAvatarRight) {
      this.heroAvatarRight.active = visible;
    }
    if (this.flameHint) this.flameHint.active = false;
    // Caption 随技能钮一并隐藏。
    const skillCap = root.getChildByName('Btn_Skill')?.getChildByName('Caption');
    if (skillCap) {
      skillCap.active = visible;
    }
  }

  private raiseHud(): void {
    ['HeroAvatar_Left', 'HeroAvatar_Right', 'Btn_Skill', 'Btn_Pause'].forEach((name) => {
      const node = this.node.getChildByName(name);
      node?.setSiblingIndex(Math.max(0, this.node.children.length - 1));
    });
  }
}
